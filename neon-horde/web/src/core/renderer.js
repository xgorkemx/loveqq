// World rendering (camera transform already applied). drawImage only;
// sprites come from fx/sprites.js and are drawn at s.size (they are 2x res).
import { viewHalfW, viewHalfH } from './camera.js';
import { TRAIL_N } from './player.js';

const TILE = 128;        // world units per background tile (2 grid cells)
const TILE_RES = 3;      // tile canvas pixels per world unit (crisp when zoomed)
const TRAIL_LIFE = 0.22; // seconds an afterimage stays visible

let bgPattern = null;
let bgTile = null;

// View bounds in world units (updated once per frame).
let minX = 0, maxX = 0, minY = 0, maxY = 0;

function makeTile() {
  const px = TILE * TILE_RES;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  g.fillStyle = '#05040d';
  g.fillRect(0, 0, px, px);
  g.scale(TILE_RES, TILE_RES);
  // Minor grid (every 32 units): faint purple.
  g.strokeStyle = 'rgba(140, 60, 255, 0.10)';
  g.lineWidth = 1;
  g.beginPath();
  for (let v = 32; v < TILE; v += 64) {
    g.moveTo(v, 0); g.lineTo(v, TILE);
    g.moveTo(0, v); g.lineTo(TILE, v);
  }
  g.stroke();
  // Major grid (every 64 units): cyan with a soft glow.
  g.shadowColor = 'rgba(0, 240, 255, 0.6)';
  g.shadowBlur = 6;
  g.strokeStyle = 'rgba(0, 220, 255, 0.16)';
  g.lineWidth = 1.2;
  g.beginPath();
  for (let v = 0; v <= TILE; v += 64) {
    g.moveTo(v, 0); g.lineTo(v, TILE);
    g.moveTo(0, v); g.lineTo(TILE, v);
  }
  g.stroke();
  g.shadowBlur = 0;
  // Faint dots at minor intersections + a few random specks.
  g.fillStyle = 'rgba(255, 61, 240, 0.25)';
  for (let y = 32; y < TILE; y += 64) for (let x = 32; x < TILE; x += 64) g.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
  g.fillStyle = 'rgba(160, 200, 255, 0.10)';
  for (let i = 0; i < 10; i++) g.fillRect(Math.random() * TILE, Math.random() * TILE, 1, 1);
  return c;
}

export function initRenderer(G) {
  bgTile = makeTile();
  const ctx = G.ctx || bgTile.getContext('2d');
  bgPattern = ctx.createPattern(bgTile, 'repeat');
  if (bgPattern && bgPattern.setTransform && typeof DOMMatrix !== 'undefined') {
    bgPattern.setTransform(new DOMMatrix().scaleSelf(1 / TILE_RES, 1 / TILE_RES));
  } else {
    // No pattern transforms: use the plain line-grid fallback.
    bgTile = null;
  }
}

function drawBackground(ctx, G) {
  if (bgPattern && bgTile) {
    ctx.fillStyle = bgPattern;
    ctx.fillRect(minX - 64, minY - 64, maxX - minX + 128, maxY - minY + 128);
    return;
  }
  // Fallback: simple grid lines.
  ctx.strokeStyle = 'rgba(0, 220, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const x0 = Math.floor(minX / 64) * 64, y0 = Math.floor(minY / 64) * 64;
  for (let x = x0; x <= maxX; x += 64) { ctx.moveTo(x, minY); ctx.lineTo(x, maxY); }
  for (let y = y0; y <= maxY; y += 64) { ctx.moveTo(minX, y); ctx.lineTo(maxX, y); }
  ctx.stroke();
}

function updateBounds(G) {
  const cam = G.camera;
  // The shake offset shifts what is visible; pad generously instead of tracking it.
  const hw = viewHalfW(G) + 24, hh = viewHalfH(G) + 24;
  minX = cam.x - G.shake.x - hw; maxX = cam.x - G.shake.x + hw;
  minY = cam.y - G.shake.y - hh; maxY = cam.y - G.shake.y + hh;
}

function visible(x, y, h) {
  return x + h > minX && x - h < maxX && y + h > minY && y - h < maxY;
}

export function renderWorldUnder(ctx, G) {
  updateBounds(G);
  drawBackground(ctx, G);

  // Gems.
  const gp = G.gems, gl = gp.list;
  for (let i = gp.count - 1; i >= 0; i--) {
    const g = gl[i];
    const s = g.sprite;
    if (!s || !visible(g.x, g.y, s.half)) continue;
    ctx.drawImage(s.img, g.x - s.half, g.y - s.half, s.size, s.size);
  }

  // Pickups (bob + chest pulse).
  const kp = G.pickups, kl = kp.list;
  for (let i = kp.count - 1; i >= 0; i--) {
    const k = kl[i];
    const s = k.sprite;
    if (!s || !visible(k.x, k.y, s.half + 4)) continue;
    const y = k.y + Math.sin(k.t * 3) * 2;
    if (k.kind === 'chest') {
      const sz = s.size * (1 + 0.08 * Math.sin(k.t * 5));
      ctx.drawImage(s.img, k.x - sz * 0.5, y - sz * 0.5, sz, sz);
    } else {
      ctx.drawImage(s.img, k.x - s.half, y - s.half, s.size, s.size);
    }
  }
}

export function renderEnemies(ctx, G) {
  const pool = G.enemies, list = pool.list;
  for (let i = pool.count - 1; i >= 0; i--) {
    const e = list[i];
    const s = e.sprite;
    if (!s) continue;
    const ring = e.ring;
    const h = ring ? ring.half : s.half;
    if (!visible(e.x, e.y, h * 1.2)) continue;
    if (ring) {
      // Slowly pulsing aura under elites.
      const rs = ring.size * (1 + 0.06 * Math.sin(e.t * 6));
      ctx.drawImage(ring.img, e.x - rs * 0.5, e.y - rs * 0.5, rs, rs);
    }
    const img = e.flash > 0 ? s.flash : s.img;
    if (e.boss) {
      const sz = s.size * (1 + 0.05 * Math.sin(e.t * 4));
      ctx.drawImage(img, e.x - sz * 0.5, e.y - sz * 0.5, sz, sz);
    } else {
      ctx.drawImage(img, e.x - s.half, e.y - s.half, s.size, s.size);
    }
  }
}

export function renderWorldOver(ctx, G) {
  // Player projectiles.
  const pp = G.projectiles, pl = pp.list;
  for (let i = pp.count - 1; i >= 0; i--) {
    const p = pl[i];
    const s = p.sprite;
    if (!s || !visible(p.x, p.y, s.half)) continue;
    if (p.rot !== 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.drawImage(s.img, -s.half, -s.half, s.size, s.size);
      ctx.restore();
    } else {
      ctx.drawImage(s.img, p.x - s.half, p.y - s.half, s.size, s.size);
    }
  }

  // Enemy shots.
  const sp = G.enemyShots, sl = sp.list;
  for (let i = sp.count - 1; i >= 0; i--) {
    const b = sl[i];
    const s = b.sprite;
    if (!s || !visible(b.x, b.y, s.half)) continue;
    ctx.drawImage(s.img, b.x - s.half, b.y - s.half, s.size, s.size);
  }

  // Player.
  const p = G.player;
  if (!p || !p.sprite) return;
  const s = p.sprite;
  const prevAlpha = ctx.globalAlpha;

  // Dash afterimages.
  for (let k = 0; k < TRAIL_N; k++) {
    const age = p.t - p.trailT[k];
    if (age < 0 || age > TRAIL_LIFE) continue;
    ctx.globalAlpha = 0.45 * (1 - age / TRAIL_LIFE);
    ctx.drawImage(s.img, p.trailX[k] - s.half, p.trailY[k] - s.half, s.size, s.size);
  }

  let a = 1;
  if (!p.alive) a = 0.35;
  else if (p.iframes > 0 && p.dashT <= 0 && ((p.t * 16) | 0) % 2 === 0) a = 0.3;
  ctx.globalAlpha = a;
  ctx.drawImage(s.img, p.x - s.half, p.y - s.half, s.size, s.size);
  ctx.globalAlpha = prevAlpha;
}
