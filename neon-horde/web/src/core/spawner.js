// Wave spawner: reads G.content.waves (segments, events, bosses).
import { bus } from '../events.js';
import { spawnEnemy, enemyCount } from './world.js';
import { ellipsePoint, viewHalfH } from './camera.js';

const SIDE_BIAS = 0.7;    // share of spawns coming from left/right
const SIDE_SPREAD = 0.7;  // +- radians around 0 / PI
const MARGIN = 36;        // world units outside the screen edge

let acc = 0;
let segIdx = 0;
let eventIdx = 0;
let bossIdx = 0;
let finalSpawned = false;
// Precomputed per-segment weight tables (built in resetSpawner).
let tables = [];          // [{ defs: [def], cum: Float32Array, total }]
let sortedEvents = [];
let sortedBosses = [];
const pt = { x: 0, y: 0 };

function waves(G) {
  return G.content && G.content.waves;
}

export function resetSpawner(G) {
  acc = 0;
  segIdx = 0;
  eventIdx = 0;
  bossIdx = 0;
  finalSpawned = false;
  G.spawnHpMult = 1;
  const w = waves(G);
  const enemies = (G.content && G.content.enemies) || {};
  tables = [];
  sortedEvents = [];
  sortedBosses = [];
  if (!w) return;
  const segs = w.segments || [];
  for (let i = 0; i < segs.length; i++) {
    const mix = segs[i].mix || {};
    const defs = [];
    const ws = [];
    for (const id in mix) {
      const def = enemies[id];
      if (def && mix[id] > 0) { defs.push(def); ws.push(mix[id]); }
    }
    const cum = new Float32Array(ws.length);
    let total = 0;
    for (let k = 0; k < ws.length; k++) { total += ws[k]; cum[k] = total; }
    tables.push({ defs, cum, total });
  }
  sortedEvents = (w.events || []).slice().sort((a, b) => a.at - b.at);
  sortedBosses = (w.bosses || []).slice().sort((a, b) => a.at - b.at);
}

function pickDef(tab) {
  const n = tab.defs.length;
  if (n === 0) return null;
  const r = Math.random() * tab.total;
  const cum = tab.cum;
  for (let k = 0; k < n; k++) if (r < cum[k]) return tab.defs[k];
  return tab.defs[n - 1];
}

// Angle biased toward the left and right sides of the (landscape) screen.
function spawnAngle() {
  if (Math.random() < SIDE_BIAS) {
    const base = Math.random() < 0.5 ? 0 : Math.PI;
    return base + (Math.random() * 2 - 1) * SIDE_SPREAD;
  }
  return Math.random() * Math.PI * 2;
}

function spawnBatch(G, seg, tab, count) {
  const ang = spawnAngle();
  const elite = seg.eliteChance || 0;
  for (let i = 0; i < count; i++) {
    const def = pickDef(tab);
    if (!def) return;
    // Small cluster around one point on the ring.
    ellipsePoint(G, ang + (Math.random() - 0.5) * 0.25, MARGIN + (def.r || 10) + Math.random() * 30, pt);
    if (!spawnEnemy(G, def, pt.x, pt.y, elite > 0 && Math.random() < elite)) return;
  }
}

function runEvent(G, ev) {
  const def = G.content.enemies[ev.enemy];
  if (!def) return;
  const count = ev.count || 20;
  const r = def.r || 10;
  if (ev.type === 'ring') {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      ellipsePoint(G, a, MARGIN + r, pt);
      spawnEnemy(G, def, pt.x, pt.y, false);
    }
  } else {
    // 'swarm': a dense block entering from one side and crossing the screen.
    const dir = Math.random() < 0.5 ? 1 : -1;      // +1: moves right (enters from left)
    const hh = viewHalfH(G);
    ellipsePoint(G, dir > 0 ? Math.PI : 0, MARGIN + r, pt);
    const x0 = pt.x, cy = G.camera.y;
    const cols = Math.max(1, Math.ceil(count / 10));
    const rows = Math.ceil(count / cols);
    const gapY = Math.min((hh * 1.6) / rows, r * 3);
    for (let i = 0; i < count; i++) {
      const c = (i / rows) | 0, row = i % rows;
      const x = x0 - dir * c * r * 2.6 + (Math.random() - 0.5) * r;
      const y = cy + (row - (rows - 1) / 2) * gapY + (Math.random() - 0.5) * r;
      const e = spawnEnemy(G, def, x, y, false);
      if (!e) break;
      e.dirX = dir;      // world.js default movement follows dirX/dirY
      e.dirY = 0;
    }
  }
}

function spawnBoss(G, id) {
  const def = G.content.bosses && G.content.bosses[id];
  if (!def) return;
  ellipsePoint(G, spawnAngle(), MARGIN + (def.r || 40), pt);
  const e = spawnEnemy(G, def, pt.x, pt.y, false);
  if (!e) return;
  if (G.run) G.run.bossesSpawned++;
  if (def.final) finalSpawned = true;
  bus.emit('boss:spawn', e);
}

export function updateSpawner(G, dt) {
  const w = waves(G);
  if (!w || !G.run || G.debug.noSpawn) return;
  const t = G.time;

  while (bossIdx < sortedBosses.length && t >= sortedBosses[bossIdx].at) {
    spawnBoss(G, sortedBosses[bossIdx].id);
    bossIdx++;
  }
  while (eventIdx < sortedEvents.length && t >= sortedEvents[eventIdx].at) {
    runEvent(G, sortedEvents[eventIdx]);
    eventIdx++;
  }

  const segs = w.segments;
  if (!segs || segs.length === 0) return;
  while (segIdx < segs.length - 1 && t >= segs[segIdx].to) segIdx++;
  const seg = segs[segIdx];
  const tab = tables[segIdx];
  G.spawnHpMult = seg.hpMult || 1;

  let rate = seg.rate || 0;
  if (finalSpawned && w.afterFinal) rate *= w.afterFinal.rateMult;
  acc += rate * dt;
  if (acc > 4) acc = 4; // no huge bursts after a cap stall

  let cap = seg.cap || w.maxEnemies || 450;
  const maxE = w.maxEnemies || 450;
  if (cap > maxE) cap = maxE;
  const batch = seg.batch || 1;
  while (acc >= 1) {
    acc -= 1;
    const room = cap - enemyCount(G);
    if (room <= 0) { acc = 0; break; }
    spawnBatch(G, seg, tab, batch < room ? batch : room);
  }
}
