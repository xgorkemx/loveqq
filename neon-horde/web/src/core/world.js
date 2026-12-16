// World entities: enemies, player projectiles, enemy shots, gems, pickups.
// Everything is pooled; update loops allocate nothing.
import { Pool } from './pool.js';
import { SpatialHash } from './spatialHash.js';
import { bus } from '../events.js';
import { getSprite } from '../fx/sprites.js';
import { updateEnemyAI, onEnemyDeath } from '../content/ai.js';
import { viewHalfW, viewHalfH, ellipsePoint } from './camera.js';

const ENEMY_CAP = 520;
const PROJ_CAP = 1200;
const SHOT_CAP = 400;
const GEM_CAP = 900;
const PICKUP_CAP = 64;

const SEP_NEIGHBORS = 8;      // separation: max neighbours checked
const KNOCK_DECAY = 0.85;     // per fixed step
const HEAL_AMOUNT = 30;
const HEAL_CHANCE = 0.004;
const MAGNET_CHANCE = 0.0015;

const ELITE_DEFAULT = { hpMult: 8, dmgMult: 1.5, rMult: 1.35, xpMult: 6, speedMult: 1.1, chestChance: 0.3, goldChance: 0.5 };
const ECONOMY_DEFAULT = { coinValue: 5 };

// ---- scratch (module level, reused) ----------------------------------------
const qBuf = new Array(640).fill(null);        // general queries
const sepBuf = new Array(SEP_NEIGHBORS).fill(null);
const tmpPt = { x: 0, y: 0 };

let nextEnemyId = 1;
let liveBosses = 0;
let gemMergeCursor = 0;

// ---- factories --------------------------------------------------------------
const enemyFactory = {
  create() {
    return {
      active: false, _pi: -1, id: 0, def: null,
      x: 0, y: 0, vx: 0, vy: 0, r: 10, hp: 1, maxHp: 1, speed: 0, dmg: 0, xp: 0,
      elite: false, boss: false, flash: 0, kx: 0, ky: 0, t: 0, state: 0, cd: 0,
      aiA: 0, aiB: 0, sprite: null, slow: 0, hitCd: 0,
      // extras
      mass: 1, ring: null,          // ring = elite aura sprite (or null)
      dirX: 0, dirY: 0,             // fixed travel dir (swarm events); 0,0 = chase
      _dying: false,
    };
  },
  reset(e) {
    e.id = 0; e.def = null; e.x = e.y = e.vx = e.vy = 0; e.r = 10;
    e.hp = e.maxHp = 1; e.speed = e.dmg = e.xp = 0;
    e.elite = false; e.boss = false; e.flash = 0; e.kx = e.ky = 0; e.t = 0;
    e.state = 0; e.cd = 0; e.aiA = 0; e.aiB = 0; e.sprite = null; e.slow = 0; e.hitCd = 0;
    e.mass = 1; e.ring = null; e.dirX = 0; e.dirY = 0; e._dying = false;
  },
};

const projFactory = {
  create() {
    return {
      active: false, _pi: -1,
      x: 0, y: 0, vx: 0, vy: 0, r: 6, dmg: 1, pierce: 0, life: 1, weaponId: '',
      sprite: null, knock: 0, hits: new Int32Array(16), nHits: 0,
      update: null, onHit: null, data0: 0, data1: 0, data2: 0, owner: null,
      // extras
      collide: true,   // false: never hit-tested (visual / custom logic only)
      crit: false,     // passed to damageEnemy
      rot: 0,          // draw rotation in radians (0 = unrotated)
      t: 0,            // age in seconds
    };
  },
  reset(p) {
    p.x = p.y = p.vx = p.vy = 0; p.r = 6; p.dmg = 1; p.pierce = 0; p.life = 1;
    p.weaponId = ''; p.sprite = null; p.knock = 0; p.nHits = 0;
    p.update = null; p.onHit = null; p.data0 = p.data1 = p.data2 = 0; p.owner = null;
    p.collide = true; p.crit = false; p.rot = 0; p.t = 0;
  },
};

const shotFactory = {
  create() { return { active: false, _pi: -1, x: 0, y: 0, vx: 0, vy: 0, r: 5, dmg: 1, life: 4, sprite: null }; },
  reset(s) { s.x = s.y = s.vx = s.vy = 0; s.r = 5; s.dmg = 1; s.life = 4; s.sprite = null; },
};

const gemFactory = {
  create() { return { active: false, _pi: -1, x: 0, y: 0, value: 1, sprite: null, magnet: false, sp: 0 }; },
  reset(g) { g.x = g.y = 0; g.value = 1; g.sprite = null; g.magnet = false; g.sp = 0; },
};

const pickupFactory = {
  create() { return { active: false, _pi: -1, x: 0, y: 0, kind: '', sprite: null, t: 0, magnet: false, sp: 0 }; },
  reset(k) { k.x = k.y = 0; k.kind = ''; k.sprite = null; k.t = 0; k.magnet = false; k.sp = 0; },
};

// ---- cached sprites (lazy: sprites module is initialised before first use) --
let gemSprites = null; // [small, medium, large]
const pickupSprites = Object.create(null);
const shotSprites = Object.create(null);

function gemSprite(value) {
  if (!gemSprites) {
    gemSprites = [
      getSprite('gem', '#00f0ff', 5),
      getSprite('gem', '#39ff7a', 6.5),
      getSprite('gem', '#ff3df0', 8),
    ];
  }
  return value < 3 ? gemSprites[0] : value < 10 ? gemSprites[1] : gemSprites[2];
}

function pickupSprite(kind) {
  let s = pickupSprites[kind];
  if (s) return s;
  switch (kind) {
    case 'chest': s = getSprite('chest', '#ffd84a', 13); break;
    case 'heal': s = getSprite('heart', '#ff4d6d', 10); break;
    case 'magnet': s = getSprite('ring', '#7df9ff', 10); break;
    case 'gold': s = getSprite('coin', '#ffd84a', 7); break;
    case 'bomb': s = getSprite('skull', '#ff8a3d', 10); break;
    default: s = getSprite('orb', '#ffffff', 8); break;
  }
  pickupSprites[kind] = s;
  return s;
}

// color -> array indexed by integer radius (no string keys built at runtime)
function shotSprite(color, r) {
  let byR = shotSprites[color];
  if (!byR) byR = shotSprites[color] = [];
  const ri = r | 0;
  return byR[ri] || (byR[ri] = getSprite('orb', color, r));
}

// ---- init / reset ------------------------------------------------------------
export function initWorld(G) {
  G.enemies = new Pool(enemyFactory, ENEMY_CAP);
  G.projectiles = new Pool(projFactory, PROJ_CAP);
  G.enemyShots = new Pool(shotFactory, SHOT_CAP);
  G.gems = new Pool(gemFactory, GEM_CAP);
  G.pickups = new Pool(pickupFactory, PICKUP_CAP);
  G.hash = new SpatialHash(64, 1024);
  G.spawnHpMult = 1;
}

export function resetWorld(G) {
  G.enemies.clear();
  G.projectiles.clear();
  G.enemyShots.clear();
  G.gems.clear();
  G.pickups.clear();
  G.hash.clear(0, 0);
  G.spawnHpMult = 1;
  liveBosses = 0;
  gemMergeCursor = 0;
}

// Non-boss enemies alive (spawner caps use this).
export function enemyCount(G) {
  return G.enemies.count - liveBosses;
}

function maxEnemies(G) {
  const w = G.content && G.content.waves;
  const m = w && w.maxEnemies;
  return m > 0 ? Math.min(m, ENEMY_CAP) : 450;
}

function eliteMults(G) {
  return (G.content && G.content.elite) || ELITE_DEFAULT;
}

function releaseEnemy(G, e) {
  if (!e.active) return;
  if (e.boss) liveBosses--;
  G.enemies.release(e);
}

// ---- enemies ---------------------------------------------------------------
export function spawnEnemy(G, def, x, y, elite) {
  if (!def) return null;
  const isBoss = !!def.boss;
  if (!isBoss && G.enemies.count - liveBosses >= maxEnemies(G)) return null;
  const e = G.enemies.alloc();
  if (!e) return null;
  const el = elite && !isBoss ? eliteMults(G) : null;
  const hpMult = isBoss ? 1 : (G.spawnHpMult || 1);

  e.id = nextEnemyId++;
  if (nextEnemyId > 0x7fffffff) nextEnemyId = 1;
  e.def = def;
  e.x = x; e.y = y;
  e.boss = isBoss;
  e.elite = !!el;
  e.hp = e.maxHp = (def.hp || 1) * hpMult * (el ? el.hpMult : 1);
  e.speed = (def.speed || 0) * (el ? el.speedMult : 1);
  e.dmg = (def.dmg || 0) * (el ? el.dmgMult : 1);
  e.r = (def.r || 10) * (el ? el.rMult : 1);
  e.xp = (def.xp || 0) * (el ? el.xpMult : 1);
  e.mass = (def.mass || 1) * (el ? 3 : 1);
  if (el) {
    e.sprite = def._eliteSprite || (def._eliteSprite = getSprite(def.shape, def.color, e.r));
    e.ring = def._eliteRing || (def._eliteRing = getSprite('ring', '#ffd84a', e.r * 1.4));
  } else {
    e.sprite = def._sprite || (def._sprite = getSprite(def.shape, def.color, def.r || 10));
  }
  if (isBoss) liveBosses++;
  return e;
}

// Returns true if the enemy died.
export function damageEnemy(G, e, amount, kx, ky, weaponId, crit) {
  if (!e.active || e.hp <= 0) return false;
  e.hp -= amount;
  const m = e.mass > 0 ? e.mass : 1;
  e.kx += kx / m;
  e.ky += ky / m;
  e.flash = 0.1;
  bus.emit('enemy:hit', e, amount, crit);
  if (e.hp <= 0 && e.active) {
    killEnemy(G, e);
    return true;
  }
  return false;
}

export function killEnemy(G, e) {
  if (!e.active || e._dying) return;
  e._dying = true;
  const run = G.run;
  const def = e.def;
  const p = G.player;
  const luck = p && p.stats ? p.stats.luck : 1;
  if (e.hp > 0) e.hp = 0;
  if (run) run.kills++;

  if (e.xp > 0) spawnGem(G, e.x, e.y, e.xp);

  if (e.boss) {
    spawnPickup(G, 'chest', e.x, e.y);
    if (run) run.bossesKilled++;
    bus.emit('boss:die', e);
  } else {
    const el = e.elite ? eliteMults(G) : null;
    const gc = el ? el.goldChance : (def.goldChance || 0);
    if (gc > 0 && Math.random() < gc * luck) spawnPickup(G, 'gold', e.x + 6, e.y - 4);
    if (el && Math.random() < el.chestChance * luck) spawnPickup(G, 'chest', e.x - 6, e.y + 4);
    const r = Math.random();
    if (r < HEAL_CHANCE * luck) spawnPickup(G, 'heal', e.x, e.y + 8);
    else if (r < (HEAL_CHANCE + MAGNET_CHANCE) * luck) spawnPickup(G, 'magnet', e.x, e.y + 8);
  }

  onEnemyDeath(G, e);
  bus.emit('enemy:die', e);
  e._dying = false;
  releaseEnemy(G, e);
}

export function updateEnemies(G, dt) {
  const pool = G.enemies;
  const list = pool.list;
  const hash = G.hash;
  const p = G.player;
  const px = p.x, py = p.y;

  // Hash for separation (pre-move positions).
  hash.clear(px, py);
  for (let i = pool.count - 1; i >= 0; i--) hash.insert(list[i]);

  const hw = viewHalfW(G), hh = viewHalfH(G);
  const far = Math.sqrt(hw * hw + hh * hh) * 1.6 + 60;
  const far2 = far * far;

  for (let i = pool.count - 1; i >= 0; i--) {
    const e = list[i];
    if (!e.active) continue;
    e.t += dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.hitCd > 0) e.hitCd -= dt;
    if (e.slow > 0) e.slow -= dt;

    // Default desired velocity: fixed direction (swarm) or chase.
    let dx = px - e.x, dy = py - e.y;
    const d2 = dx * dx + dy * dy;
    if (e.dirX !== 0 || e.dirY !== 0) {
      e.vx = e.dirX * e.speed;
      e.vy = e.dirY * e.speed;
    } else if (d2 > 1) {
      const inv = e.speed / Math.sqrt(d2);
      e.vx = dx * inv;
      e.vy = dy * inv;
    } else {
      e.vx = e.vy = 0;
    }
    // AI (B) overwrites e.vx / e.vy with its desired velocity.
    updateEnemyAI(G, e, dt);
    if (!e.active) continue; // AI may have removed it

    const sm = e.slow > 0 ? 0.5 : 1;
    let nx = e.x + (e.vx * sm + e.kx) * dt;
    let ny = e.y + (e.vy * sm + e.ky) * dt;
    e.kx *= KNOCK_DECAY;
    e.ky *= KNOCK_DECAY;

    // Separation from nearby enemies (cheap, capped).
    if (!e.boss) {
      const n = hash.query(e.x, e.y, e.r, sepBuf);
      let sx = 0, sy = 0;
      for (let k = 0; k < n; k++) {
        const o = sepBuf[k];
        if (o === e) continue;
        let ox = e.x - o.x, oy = e.y - o.y;
        let od2 = ox * ox + oy * oy;
        const rr = e.r + o.r;
        if (od2 >= rr * rr) continue;
        if (od2 < 0.0001) { ox = (e.id & 1) ? 1 : -1; oy = (e.id & 2) ? 1 : -1; od2 = 2; }
        const od = Math.sqrt(od2);
        // Heavier neighbours push harder (bosses shove the crowd).
        const w = o.boss ? 1 : 0.5;
        const push = (rr - od) / od * w;
        sx += ox * push;
        sy += oy * push;
      }
      const sl = sx * sx + sy * sy;
      if (sl > 0) {
        const cap = 3; // max correction per step (world units)
        if (sl > cap * cap) { const s = cap / Math.sqrt(sl); sx *= s; sy *= s; }
        nx += sx;
        ny += sy;
      }
    }
    e.x = nx;
    e.y = ny;
    for (let k = 0; k < SEP_NEIGHBORS; k++) sepBuf[k] = null;

    // Contact damage (player i-frames prevent spam).
    dx = px - e.x; dy = py - e.y;
    const cd2 = dx * dx + dy * dy;
    if (p.alive && e.dmg > 0) {
      const rr = p.r + e.r * 0.85;
      if (cd2 < rr * rr) damagePlayer(G, e.dmg);
    }

    // Left far behind: relocate to the opposite side's spawn ring.
    if (!e.boss && cd2 > far2) {
      const ang = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.6;
      ellipsePoint(G, ang, 40 + e.r, tmpPt);
      e.x = tmpPt.x;
      e.y = tmpPt.y;
      e.kx = e.ky = 0;
      e.dirX = e.dirY = 0; // swarm members become chasers after crossing
    }
  }

  // Rebuild with post-move positions for weapons / projectiles this step.
  hash.clear(px, py);
  for (let i = pool.count - 1; i >= 0; i--) hash.insert(list[i]);
}

// ---- player damage -----------------------------------------------------------
export function damagePlayer(G, amount) {
  const p = G.player;
  if (!p || !p.alive || p.iframes > 0 || G.debug.god) return;
  const armor = p.stats ? p.stats.armor : 0;
  amount = Math.max(1, amount - armor);
  p.hp -= amount;
  p.iframes = 0.4;
  bus.emit('player:hurt', amount);
  if (p.hp <= 0) {
    p.hp = 0;
    p.alive = false;
    bus.emit('player:die');
  }
}

// ---- projectiles -------------------------------------------------------------
// Returns a pooled projectile with defaults; caller fills the fields.
export function spawnProjectile(G) {
  const p = G.projectiles.alloc();
  if (p && G.player) { p.x = G.player.x; p.y = G.player.y; }
  return p;
}

function hasHit(p, id) {
  const n = p.nHits < 16 ? p.nHits : 16;
  const h = p.hits;
  for (let i = 0; i < n; i++) if (h[i] === id) return true;
  return false;
}

export function updateProjectiles(G, dt) {
  const pool = G.projectiles;
  const list = pool.list;
  const pl = G.player;
  const hw = viewHalfW(G), hh = viewHalfH(G);
  const farX = hw * 2 + 200, farY = hh * 2 + 200;
  const cx = G.camera.x, cy = G.camera.y;

  for (let i = pool.count - 1; i >= 0; i--) {
    const p = list[i];
    if (!p.active) continue;
    p.t += dt;
    if (p.update !== null) {
      if (p.update(G, p, dt) === false) { pool.release(p); continue; }
      if (!p.active) continue;
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) { pool.release(p); continue; }
    }
    if (Math.abs(p.x - cx) > farX || Math.abs(p.y - cy) > farY) { pool.release(p); continue; }
    if (p.collide === false || p.dmg <= 0) continue;

    const n = G.hash.query(p.x, p.y, p.r, qBuf);
    if (n === 0) continue;
    const vl = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    for (let k = 0; k < n; k++) {
      const e = qBuf[k];
      if (!e.active || e.hp <= 0 || hasHit(p, e.id)) continue;
      p.hits[p.nHits & 15] = e.id;
      p.nHits++;
      let kx, ky;
      if (vl > 0.001) { kx = p.vx / vl; ky = p.vy / vl; }
      else {
        kx = e.x - p.x; ky = e.y - p.y;
        const l = Math.sqrt(kx * kx + ky * ky) || 1;
        kx /= l; ky /= l;
      }
      damageEnemy(G, e, p.dmg, kx * p.knock, ky * p.knock, p.weaponId, p.crit);
      if (p.onHit !== null) p.onHit(G, p, e);
      if (!p.active) break;
      p.pierce--;
      if (p.pierce < 0) { pool.release(p); break; }
    }
    for (let k = 0; k < n; k++) qBuf[k] = null;
  }

  // Enemy shots.
  const sp = G.enemyShots;
  const sl = sp.list;
  for (let i = sp.count - 1; i >= 0; i--) {
    const s = sl[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0 || Math.abs(s.x - cx) > farX || Math.abs(s.y - cy) > farY) { sp.release(s); continue; }
    if (pl && pl.alive) {
      const dx = pl.x - s.x, dy = pl.y - s.y, rr = pl.r * 0.8 + s.r;
      if (dx * dx + dy * dy < rr * rr) {
        damagePlayer(G, s.dmg);
        sp.release(s);
      }
    }
  }
}

export function spawnEnemyShot(G, x, y, vx, vy, r, dmg, color) {
  const s = G.enemyShots.alloc();
  if (!s) return null;
  s.x = x; s.y = y; s.vx = vx; s.vy = vy;
  s.r = r || 5;
  s.dmg = dmg || 1;
  s.life = 5;
  s.sprite = shotSprite(color || '#ff5a3d', s.r);
  return s;
}

export function clearEnemyShots(G) {
  G.enemyShots.clear();
}

// ---- gems & pickups --------------------------------------------------------
export function spawnGem(G, x, y, value) {
  const pool = G.gems;
  let g = pool.alloc();
  if (!g) {
    // Full: merge into the nearest of a small window of existing gems.
    const list = pool.list, n = pool.count;
    let best = null, bd = Infinity;
    for (let k = 0; k < 24; k++) {
      const c = list[(gemMergeCursor + k) % n];
      const dx = c.x - x, dy = c.y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = c; }
    }
    gemMergeCursor = (gemMergeCursor + 24) % n;
    best.value += value;
    best.sprite = gemSprite(best.value);
    return best;
  }
  g.x = x + (Math.random() - 0.5) * 6;
  g.y = y + (Math.random() - 0.5) * 6;
  g.value = value;
  g.sprite = gemSprite(value);
  return g;
}

export function spawnPickup(G, kind, x, y) {
  const pool = G.pickups;
  let k = pool.alloc();
  if (!k && kind !== 'gold') {
    // Make room for important drops by recycling a gold coin.
    for (let i = pool.count - 1; i >= 0; i--) {
      if (pool.list[i].kind === 'gold') { pool.release(pool.list[i]); break; }
    }
    k = pool.alloc();
  }
  if (!k) {
    if (kind === 'gold') collectGold(G); // pool full: just pay out
    return null;
  }
  k.kind = kind;
  k.x = x;
  k.y = y;
  k.t = Math.random() * 6;
  k.sprite = pickupSprite(kind);
  return k;
}

function collectGold(G) {
  if (!G.run) return;
  const eco = (G.content && G.content.economy) || ECONOMY_DEFAULT;
  const greed = G.player && G.player.stats ? G.player.stats.greed : 1;
  const amount = Math.max(1, Math.round((eco.coinValue || 5) * greed));
  G.run.gold += amount;
  bus.emit('gold:pickup', amount);
}

function bombBlast(G) {
  const pool = G.enemies;
  const cx = G.camera.x, cy = G.camera.y;
  const hw = viewHalfW(G) + 20, hh = viewHalfH(G) + 20;
  for (let i = pool.count - 1; i >= 0; i--) {
    const e = pool.list[i];
    if (!e.active || e.boss) continue;
    if (Math.abs(e.x - cx) < hw && Math.abs(e.y - cy) < hh) {
      damageEnemy(G, e, e.hp + 1, 0, 0, 'bomb', false);
    }
  }
}

export function updatePickups(G, dt) {
  const p = G.player;
  if (!p) return;
  const px = p.x, py = p.y;
  const stats = p.stats;
  const mag = stats.magnet;
  const mag2 = mag * mag;
  const xpMult = stats.xpMult;
  const run = G.run;

  // Gems.
  const gp = G.gems;
  const gl = gp.list;
  const grab = p.r + 8, grab2 = grab * grab;
  for (let i = gp.count - 1; i >= 0; i--) {
    const g = gl[i];
    let dx = px - g.x, dy = py - g.y;
    let d2 = dx * dx + dy * dy;
    if (!g.magnet && d2 < mag2) { g.magnet = true; g.sp = 60; }
    if (g.magnet && p.alive) {
      g.sp += 900 * dt;
      const d = Math.sqrt(d2);
      if (d > 0.001) {
        const step = Math.min(d, g.sp * dt);
        g.x += (dx / d) * step;
        g.y += (dy / d) * step;
        dx = px - g.x; dy = py - g.y;
        d2 = dx * dx + dy * dy;
      }
    }
    if (d2 < grab2 && p.alive) {
      const v = g.value;
      if (run) run.xp += v * xpMult;
      gp.release(g);
      bus.emit('gem:pickup', v);
    }
  }

  // Pickups.
  const kp = G.pickups;
  const kl = kp.list;
  for (let i = kp.count - 1; i >= 0; i--) {
    const k = kl[i];
    k.t += dt;
    if (!p.alive) continue;
    let dx = px - k.x, dy = py - k.y;
    let d2 = dx * dx + dy * dy;
    const isChest = k.kind === 'chest';
    // Coins / hearts / magnets are attracted inside the magnet radius; chests must be touched.
    if (!isChest && !k.magnet && d2 < mag2) { k.magnet = true; k.sp = 60; }
    if (k.magnet) {
      k.sp += 700 * dt;
      const d = Math.sqrt(d2);
      if (d > 0.001) {
        const step = Math.min(d, k.sp * dt);
        k.x += (dx / d) * step;
        k.y += (dy / d) * step;
        dx = px - k.x; dy = py - k.y;
        d2 = dx * dx + dy * dy;
      }
    }
    const rr = p.r + (isChest ? 14 : 9);
    if (d2 >= rr * rr) continue;

    const kind = k.kind;
    kp.release(k);
    switch (kind) {
      case 'gold':
        collectGold(G);
        break;
      case 'heal':
        p.hp = Math.min(p.maxHp, p.hp + HEAL_AMOUNT);
        bus.emit('heal:pickup', HEAL_AMOUNT);
        break;
      case 'magnet': {
        const n = gp.count;
        for (let j = 0; j < n; j++) { const g = gl[j]; if (!g.magnet) { g.magnet = true; g.sp = 120; } }
        bus.emit('magnet:pickup');
        break;
      }
      case 'bomb':
        bombBlast(G);
        bus.emit('bomb:pickup');
        break;
      case 'chest':
        bus.emit('chest:pickup');
        return; // one chest per step; game.js switches to the chest scene
    }
  }
}

// ---- queries -----------------------------------------------------------------
export function queryEnemies(G, x, y, r, out) {
  return G.hash.query(x, y, r, out);
}

const NEAR_RADII = [150, 400];

// Nearest active enemy (centre distance) within maxR (default: unlimited).
export function nearestEnemy(G, x, y, maxR) {
  const lim = maxR > 0 ? maxR : Infinity;
  for (let s = 0; s < NEAR_RADII.length; s++) {
    const rad = NEAR_RADII[s] < lim ? NEAR_RADII[s] : lim;
    const n = G.hash.query(x, y, rad, qBuf);
    let best = null, bd = Infinity;
    for (let k = 0; k < n; k++) {
      const e = qBuf[k];
      qBuf[k] = null;
      if (!e.active || e.hp <= 0) continue;
      const dx = e.x - x, dy = e.y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = e; }
    }
    // Every enemy with centre distance <= rad was returned, so this is exact.
    if (best && bd <= rad * rad) return best;
    if (rad >= lim) return best && bd <= lim * lim ? best : null;
  }
  // Linear fallback.
  const pool = G.enemies, list = pool.list;
  const lim2 = lim * lim;
  let best = null, bd = Infinity;
  for (let i = pool.count - 1; i >= 0; i--) {
    const e = list[i];
    if (e.hp <= 0) continue;
    const dx = e.x - x, dy = e.y - y, d = dx * dx + dy * dy;
    if (d < bd && d <= lim2) { bd = d; best = e; }
  }
  return best;
}

export function randomEnemyOnScreen(G) {
  const pool = G.enemies;
  const n = pool.count;
  if (n === 0) return null;
  const cx = G.camera.x, cy = G.camera.y;
  const hw = viewHalfW(G), hh = viewHalfH(G);
  const start = (Math.random() * n) | 0;
  for (let k = 0; k < n; k++) {
    const e = pool.list[(start + k) % n];
    if (e.hp > 0 && Math.abs(e.x - cx) < hw && Math.abs(e.y - cy) < hh) return e;
  }
  return null;
}
