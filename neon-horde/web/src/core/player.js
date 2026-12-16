// The player: one object, allocated once and reused between runs.
import { bus } from '../events.js';
import { getSprite } from '../fx/sprites.js';

const PLAYER_R = 13;
const DASH_TIME = 0.18;
const DASH_MULT = 3.2;
const DASH_CD = 2.2;
export const TRAIL_N = 8;       // dash afterimage ring buffer size
const TRAIL_EVERY = 0.025;      // seconds between afterimage samples

// Default stat values; B's computePlayerStats overwrites them in place.
const STAT_DEFAULTS = {
  might: 1, cooldown: 1, area: 1, projSpeed: 1, moveSpeed: 150, magnet: 60,
  maxHp: 100, regen: 0, armor: 0, amount: 0, duration: 1, luck: 1, greed: 1, xpMult: 1,
};

const player = {
  x: 0, y: 0, vx: 0, vy: 0, r: PLAYER_R,
  hp: 100, maxHp: 100,
  iframes: 0,
  dashT: 0, dashCd: 0, dashCdMax: DASH_CD,
  dashX: 1, dashY: 0,            // current dash direction
  facing: 1,                     // horizontal facing sign: 1 right, -1 left
  faceX: 1, faceY: 0,            // last non-zero move direction (unit vector)
  alive: true,
  stats: Object.assign({}, STAT_DEFAULTS),
  charDef: null,
  sprite: null,
  t: 0,                          // time alive this run (render blink etc.)
  // dash afterimages: positions + timestamps (p.t when sampled)
  trailX: new Float32Array(TRAIL_N),
  trailY: new Float32Array(TRAIL_N),
  trailT: new Float32Array(TRAIL_N).fill(-99),
  trailI: 0,
  trailAcc: 0,
};

export function createPlayer(G, charDef) {
  const p = player;
  const s = p.stats;
  for (const k in STAT_DEFAULTS) s[k] = STAT_DEFAULTS[k];
  const base = charDef && charDef.base;
  if (base) for (const k in base) if (k in s) s[k] = base[k];

  p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.r = PLAYER_R;
  p.maxHp = s.maxHp; p.hp = s.maxHp;
  p.iframes = 0;
  p.dashT = 0; p.dashCd = 0; p.dashCdMax = DASH_CD;
  p.dashX = 1; p.dashY = 0;
  p.facing = 1; p.faceX = 1; p.faceY = 0;
  p.alive = true;
  p.charDef = charDef;
  p.sprite = getSprite((charDef && charDef.shape) || 'player', (charDef && charDef.color) || '#00f0ff', PLAYER_R);
  p.t = 0;
  p.trailT.fill(-99);
  p.trailI = 0;
  p.trailAcc = 0;
  return p;
}

export function updatePlayer(G, dt) {
  const p = G.player;
  if (!p) return;
  const s = p.stats;
  const inp = G.input;
  p.t += dt;

  // maxHp changes (passives / chest): raise hp by the gained amount.
  if (s.maxHp !== p.maxHp) {
    const diff = s.maxHp - p.maxHp;
    p.maxHp = s.maxHp;
    if (diff > 0 && p.alive) p.hp += diff;
    if (p.hp > p.maxHp) p.hp = p.maxHp;
  }

  if (p.iframes > 0) p.iframes -= dt;
  if (p.dashCd > 0) p.dashCd -= dt;

  if (!p.alive) {
    p.vx = p.vy = 0;
    inp.dash = false;
    return;
  }

  const mx = inp.mx, my = inp.my;
  const moving = mx !== 0 || my !== 0;
  if (moving) {
    const l = Math.sqrt(mx * mx + my * my);
    p.faceX = mx / l;
    p.faceY = my / l;
    if (mx > 0.05) p.facing = 1;
    else if (mx < -0.05) p.facing = -1;
  }

  // Dash (edge-triggered; dropped if on cooldown).
  if (inp.dash) {
    inp.dash = false;
    if (p.dashCd <= 0 && p.dashT <= 0) {
      p.dashT = DASH_TIME;
      p.dashCd = p.dashCdMax;
      p.dashX = p.faceX;
      p.dashY = p.faceY;
      if (p.iframes < DASH_TIME + 0.06) p.iframes = DASH_TIME + 0.06;
      p.trailAcc = TRAIL_EVERY; // sample immediately
      bus.emit('player:dash');
    }
  }

  const speed = s.moveSpeed;
  if (p.dashT > 0) {
    p.dashT -= dt;
    const ds = speed * DASH_MULT;
    p.vx = p.dashX * ds;
    p.vy = p.dashY * ds;
    p.trailAcc += dt;
    if (p.trailAcc >= TRAIL_EVERY) {
      p.trailAcc = 0;
      const i = p.trailI;
      p.trailX[i] = p.x;
      p.trailY[i] = p.y;
      p.trailT[i] = p.t;
      p.trailI = (i + 1) % TRAIL_N;
    }
  } else {
    // Light acceleration smoothing toward the target velocity.
    const k = Math.min(1, dt * 18);
    p.vx += (mx * speed - p.vx) * k;
    p.vy += (my * speed - p.vy) * k;
    if (!moving && p.vx * p.vx + p.vy * p.vy < 1) p.vx = p.vy = 0;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  if (s.regen > 0 && p.hp < p.maxHp) {
    p.hp += s.regen * dt;
    if (p.hp > p.maxHp) p.hp = p.maxHp;
  }
}
