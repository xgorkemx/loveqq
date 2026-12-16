// Game-feel effects (Agent D): particles, rings, damage numbers, screen shake,
// screen flashes and vignettes — all driven by bus events.
//
// API: initFx(G), updateFx(G, dt), renderFxWorld(ctx, G), renderFxScreen(ctx, G),
//      burst(x, y, color, n), shake(amount), flash(color, alpha)
//   shake(amount): adds "trauma" (0..1; 0.15 = tap, 0.4 = big hit, 0.8 = boss death).
//   Offset = MAX_SHAKE * trauma^2 (world units), written to G.shake.x/y in updateFx.
import { bus } from '../events.js';
import {
  dotId, ringId, emitBurst, spawnParticle, spawnRing, spawnAfterimage, updateParticles,
  renderParticles, renderRings, renderAfterimages, clearParticles,
} from './particles.js';
import { spawnNumber, updateNumbers, renderNumbers, clearNumbers } from './numbers.js';

const MAX_SHAKE = 6;
const REALTIME_SCENES = { levelup: 1, chest: 1, gameover: 1, results: 1 };

let G = null;
let trauma = 0;
let sparkBudget = 0, deathBudget = 0;
let gemSparkT = 0, goldSparkT = 0, dashGhostT = 0, dashGhostEvery = 0;
let simTime = 0;

// screen-space state (decays in real time)
let lastNow = 0, rdt = 0;
let flashA = 0, flashDecay = 3, flashColor = '#ffffff';
let hurtA = 0, healA = 0, bossWarnT = 0, pulseT = 0;
let vig = null, vigW = 0, vigH = 0;
let healVig = null;

// colour sprite ids
let D_WHITE = 0, D_CYAN = 0, D_GOLD = 0, D_GREEN = 0, D_RED = 0, D_PINK = 0, D_VIOLET = 0;
let R_WHITE = 0, R_CYAN = 0, R_GOLD = 0, R_GREEN = 0, R_RED = 0;

function shakeEnabled() {
  const s = G && G.save && G.save.settings;
  return !s || s.shake !== false;
}
function numbersEnabled() {
  const s = G && G.save && G.save.settings;
  return !s || s.damageNumbers !== false;
}

export function shake(amount) {
  trauma += amount;
  if (trauma > 1) trauma = 1;
}

export function flash(color, alpha, decay) {
  if (alpha >= flashA) { flashColor = color || '#ffffff'; }
  if (alpha > flashA) flashA = alpha;
  flashDecay = decay || 3;
}

// Generic coloured burst (for other modules). Do not call with a fresh colour
// string per frame (it is cached per colour; first use allocates a sprite).
export function burst(x, y, color, n) {
  const id = dotId(color || '#ffffff');
  emitBurst(x, y, id, n || 12, 40, 220, 0.25, 0.6, 3, 6, 4);
}

function playerPos() { return G.player; }

export function initFx(g) {
  G = g;
  D_WHITE = dotId('#ffffff'); D_CYAN = dotId('#00f0ff'); D_GOLD = dotId('#ffe14d');
  D_GREEN = dotId('#39ff88'); D_RED = dotId('#ff2a2a'); D_PINK = dotId('#ff3df0');
  D_VIOLET = dotId('#a06bff');
  R_WHITE = ringId('#ffffff'); R_CYAN = ringId('#00f0ff'); R_GOLD = ringId('#ffe14d');
  R_GREEN = ringId('#39ff88'); R_RED = ringId('#ff2a2a');
  lastNow = performance.now();

  bus.on('run:start', onRunStart);
  bus.on('enemy:hit', onEnemyHit);
  bus.on('enemy:die', onEnemyDie);
  bus.on('boss:die', onBossDie);
  bus.on('boss:spawn', onBossSpawn);
  bus.on('player:hurt', onPlayerHurt);
  bus.on('player:die', onPlayerDie);
  bus.on('player:dash', onDash);
  bus.on('player:super', onSuper);
  bus.on('player:levelup', onLevelUp);
  bus.on('evolve', onEvolve);
  bus.on('chest:open', onChest);
  bus.on('gem:pickup', onGem);
  bus.on('gold:pickup', onGold);
  bus.on('heal:pickup', onHeal);
}

function onRunStart() {
  clearParticles();
  clearNumbers();
  trauma = 0; flashA = 0; hurtA = 0; healA = 0; bossWarnT = 0;
  if (G.shake) { G.shake.x = 0; G.shake.y = 0; }
}

function onEnemyHit(e, dmg, crit) {
  if (!e) return;
  e.flash = 0.08;
  if (sparkBudget > 0) {
    const n = crit ? 4 : 2;
    sparkBudget -= n;
    emitBurst(e.x, e.y, crit ? D_GOLD : D_WHITE, n, 70, 190, 0.1, 0.22, 2.2, 3.6, 7);
  }
  if (dmg > 0 && numbersEnabled()) spawnNumber(e.x, e.y - (e.r || 10) - 4, dmg, crit, e);
}

function enemyColorId(e) {
  const c = e.def && e.def.color;
  return c ? dotId(c) : D_PINK;
}

function onEnemyDie(e) {
  if (!e) return;
  const id = enemyColorId(e);
  const r = e.r || 10;
  if (e.boss) {
    emitBurst(e.x, e.y, id, 110, 80, 520, 0.5, 1.3, 5, 11, 2.2);
    emitBurst(e.x, e.y, D_WHITE, 50, 40, 340, 0.3, 0.9, 4, 8, 2.5);
    const c = e.def && e.def.color;
    const rid = c ? ringId(c) : R_WHITE;
    spawnRing(e.x, e.y, r * 0.5, r * 6, 0.7, rid, 1, false);
    spawnRing(e.x, e.y, r * 0.3, r * 3.5, 0.5, R_WHITE, 0.9, false);
    shake(0.85);
    flash('#ffffff', 0.55, 1.6);
    return;
  }
  if (deathBudget <= 0) {
    emitBurst(e.x, e.y, id, 2, 40, 140, 0.15, 0.3, 3, 5, 5);
    return;
  }
  if (e.elite) {
    deathBudget -= 34;
    emitBurst(e.x, e.y, id, 24, 60, 300, 0.35, 0.8, 4, 8, 3);
    emitBurst(e.x, e.y, D_WHITE, 10, 40, 200, 0.2, 0.5, 3, 6, 4);
    const c = e.def && e.def.color;
    spawnRing(e.x, e.y, r * 0.4, r * 3.2, 0.4, c ? ringId(c) : R_WHITE, 0.9, false);
    shake(0.18);
  } else {
    const n = r > 14 ? 10 : 7;
    deathBudget -= n + 2;
    emitBurst(e.x, e.y, id, n, 50, 210, 0.22, 0.5, 2.8, 5.5, 4);
    emitBurst(e.x, e.y, D_WHITE, 2, 30, 120, 0.1, 0.22, 3, 5, 6);
  }
}

function onBossDie() {
  shake(0.6);
  flash('#ffffff', 0.5, 1.4);
}

function onBossSpawn(e) {
  bossWarnT = 2.2;
  shake(0.45);
  flash('#ff2a2a', 0.22, 2);
  if (e) spawnRing(e.x, e.y, 10, (e.r || 40) * 5, 0.9, R_RED, 0.9, false);
}

function onPlayerHurt(amount) {
  const a = amount > 0 ? amount : 5;
  shake(0.2 + Math.min(0.25, a / 80));
  hurtA = Math.min(0.85, hurtA + 0.45 + Math.min(0.3, a / 60));
  const p = playerPos();
  if (p) emitBurst(p.x, p.y, D_RED, 8, 60, 220, 0.2, 0.45, 3, 5, 5);
}

function onPlayerDie() {
  const p = playerPos();
  shake(0.9);
  flash('#ff2a2a', 0.45, 1.2);
  if (!p) return;
  const c = p.charDef && p.charDef.color;
  const id = c ? dotId(c) : D_CYAN;
  emitBurst(p.x, p.y, id, 90, 60, 420, 0.5, 1.4, 4, 9, 2);
  emitBurst(p.x, p.y, D_WHITE, 40, 40, 260, 0.4, 1.0, 3, 7, 2.5);
  spawnRing(p.x, p.y, 8, 160, 0.8, c ? ringId(c) : R_CYAN, 1, false);
}

function onDash() {
  dashGhostT = 0.2;
  dashGhostEvery = 0;
  const p = playerPos();
  if (!p) return;
  emitBurst(p.x, p.y, D_CYAN, 10, 40, 160, 0.15, 0.35, 2.5, 4.5, 6);
}

function onSuper() {
  const p = playerPos();
  const c = p && p.charDef && p.charDef.color;
  flash(c || '#00f0ff', 0.6, 2.2);
  shake(0.55);
  if (!p) return;
  const rid = c ? ringId(c) : R_CYAN;
  spawnRing(p.x, p.y, 10, 420, 0.7, rid, 1, true);
  spawnRing(p.x, p.y, 6, 300, 0.55, R_WHITE, 0.9, true);
  spawnRing(p.x, p.y, 4, 200, 0.45, rid, 0.8, true);
  emitBurst(p.x, p.y, c ? dotId(c) : D_CYAN, 70, 150, 520, 0.4, 0.9, 4, 8, 2);
  emitBurst(p.x, p.y, D_WHITE, 30, 100, 400, 0.3, 0.7, 3, 6, 2);
}

function onLevelUp() {
  const p = playerPos();
  flash('#00f0ff', 0.18, 2.5);
  if (!p) return;
  spawnRing(p.x, p.y, 6, 120, 0.6, R_CYAN, 1, true);
  spawnRing(p.x, p.y, 4, 80, 0.5, R_GOLD, 0.9, true);
  emitBurst(p.x, p.y, D_CYAN, 26, 80, 260, 0.4, 0.9, 3, 6, 3);
  emitBurst(p.x, p.y, D_GOLD, 14, 60, 200, 0.4, 0.9, 3, 5, 3);
}

function sparkle(x, y, idA, idB, n, rad) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * 6.2831853;
    const d = Math.random() * rad;
    const sp = 20 + Math.random() * 60;
    spawnParticle(x + Math.cos(a) * d, y + Math.sin(a) * d,
      Math.cos(a) * sp, Math.sin(a) * sp - 30,
      0.4 + Math.random() * 0.6, 2.5 + Math.random() * 3.5, 2.5, k & 1 ? idA : idB);
  }
}

function onEvolve() {
  const p = playerPos();
  flash('#ffe14d', 0.45, 1.6);
  shake(0.3);
  if (!p) return;
  spawnRing(p.x, p.y, 8, 220, 0.8, R_GOLD, 1, true);
  spawnRing(p.x, p.y, 4, 140, 0.6, R_WHITE, 0.8, true);
  sparkle(p.x, p.y, D_GOLD, D_WHITE, 60, 70);
  emitBurst(p.x, p.y, D_VIOLET, 20, 80, 260, 0.5, 1.0, 3, 6, 2.5);
}

function onChest() {
  const p = playerPos();
  flash('#ffe14d', 0.22, 2.5);
  if (!p) return;
  spawnRing(p.x, p.y, 6, 110, 0.55, R_GOLD, 0.9, true);
  sparkle(p.x, p.y, D_GOLD, D_WHITE, 40, 40);
}

function onGem() {
  if (gemSparkT > 0) return;
  gemSparkT = 0.06;
  const p = playerPos();
  if (p) sparkle(p.x, p.y, D_CYAN, D_WHITE, 2, 10);
}

function onGold() {
  if (goldSparkT > 0) return;
  goldSparkT = 0.05;
  const p = playerPos();
  if (p) sparkle(p.x, p.y, D_GOLD, D_WHITE, 5, 12);
}

function onHeal() {
  healA = 0.5;
  const p = playerPos();
  if (!p) return;
  spawnRing(p.x, p.y, 6, 70, 0.45, R_GREEN, 0.9, true);
  sparkle(p.x, p.y, D_GREEN, D_WHITE, 16, 22);
}

// ---------------------------------------------------------------------------
export function updateFx(g, dt) {
  simTime += dt;
  updateParticles(dt);
  updateNumbers(dt);
  sparkBudget = 40;
  deathBudget = 240;
  if (gemSparkT > 0) gemSparkT -= dt;
  if (goldSparkT > 0) goldSparkT -= dt;

  // dash afterimages
  if (dashGhostT > 0) {
    dashGhostT -= dt;
    dashGhostEvery -= dt;
    const p = g.player;
    if (p && dashGhostEvery <= 0) {
      dashGhostEvery = 0.03;
      spawnAfterimage(p.x, p.y, p.sprite, 0.22);
    }
  }

  // trauma shake
  trauma -= dt * 1.5;
  if (trauma < 0) trauma = 0;
  const sh = g.shake;
  if (trauma > 0 && shakeEnabled()) {
    const amp = MAX_SHAKE * trauma * trauma;
    sh.x = amp * (Math.random() * 2 - 1);
    sh.y = amp * (Math.random() * 2 - 1);
  } else {
    sh.x = 0; sh.y = 0;
  }
}

export function renderFxWorld(ctx, g) {
  const now = performance.now();
  rdt = (now - lastNow) / 1000;
  if (rdt > 0.05) rdt = 0.05;
  if (rdt < 0) rdt = 0;
  lastNow = now;
  // keep effects alive behind modal screens (level-up, chest, game over)
  if (REALTIME_SCENES[g.scene] === 1) {
    updateParticles(rdt);
    updateNumbers(rdt);
  }

  const cam = g.camera;
  const z = cam.zoom > 0 ? cam.zoom : 1;
  const hw = g.viewW * 0.5 / z + 60, hh = g.viewH * 0.5 / z + 60;
  const p = g.player;
  const fx = p ? p.x : 0, fy = p ? p.y : 0;

  ctx.globalCompositeOperation = 'lighter';
  renderAfterimages(ctx);
  renderParticles(ctx, cam.x - hw, cam.y - hh, cam.x + hw, cam.y + hh);
  renderRings(ctx, fx, fy);
  ctx.globalCompositeOperation = 'source-over';
  renderNumbers(ctx);
  ctx.globalAlpha = 1;
}

function buildVignette(w, h) {
  vigW = w; vigH = h;
  vig = makeVignette(w, h, '255,30,60');
  healVig = makeVignette(w, h, '57,255,136');
}

function makeVignette(w, h, rgb) {
  const cw = Math.max(32, Math.round(w / 4)), ch = Math.max(32, Math.round(h / 4));
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d');
  // elliptical gradient: draw a circle gradient scaled to the aspect
  c.save();
  c.translate(cw / 2, ch / 2);
  c.scale(cw / ch, 1);
  const R = ch * 0.5 * Math.SQRT2;
  const gr = c.createRadialGradient(0, 0, R * 0.45, 0, 0, R);
  gr.addColorStop(0, 'rgba(' + rgb + ',0)');
  gr.addColorStop(0.55, 'rgba(' + rgb + ',0.25)');
  gr.addColorStop(1, 'rgba(' + rgb + ',0.95)');
  c.fillStyle = gr;
  c.fillRect(-R * 2, -R, R * 4, R * 2);
  c.restore();
  return cv;
}

export function renderFxScreen(ctx, g) {
  const w = g.viewW, h = g.viewH;
  if (w !== vigW || h !== vigH) buildVignette(w, h);
  const dt = rdt;
  pulseT += dt;

  if (hurtA > 0) { hurtA -= dt * 2.2; if (hurtA < 0) hurtA = 0; }
  if (healA > 0) { healA -= dt * 1.6; if (healA < 0) healA = 0; }
  if (bossWarnT > 0) { bossWarnT -= dt; if (bossWarnT < 0) bossWarnT = 0; }
  if (flashA > 0) { flashA -= dt * flashDecay; if (flashA < 0) flashA = 0; }

  // red vignette: hurt + boss warning pulse + low-hp heartbeat
  let va = hurtA;
  if (bossWarnT > 0) {
    const pa = 0.35 + 0.35 * Math.sin(pulseT * 12);
    if (pa * Math.min(1, bossWarnT) > va) va = pa * Math.min(1, bossWarnT);
  }
  const p = g.player;
  if (p && p.alive && g.scene === 'playing' && p.maxHp > 0 && p.hp / p.maxHp < 0.3) {
    const beat = 0.16 + 0.12 * Math.sin(pulseT * 6.5);
    if (beat > va) va = beat;
  }
  if (va > 0.01) {
    ctx.globalAlpha = va > 1 ? 1 : va;
    ctx.drawImage(vig, 0, 0, w, h);
  }
  if (healA > 0.01) {
    ctx.globalAlpha = healA;
    ctx.drawImage(healVig, 0, 0, w, h);
  }
  if (flashA > 0.005) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = flashA;
    ctx.fillStyle = flashColor;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}
