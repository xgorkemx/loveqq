// Neon sprite factory (Agent D). Every sprite is pre-rendered ONCE into an
// offscreen canvas (glow baked with shadowBlur) and cached.
//
//   getSprite(shape, color, radius) -> { img, flash, half, size, radius }
//
// DRAW CONTRACT — callers MUST use the 5-argument drawImage with s.size:
//     ctx.drawImage(s.img, x - s.half, y - s.half, s.size, s.size);
// (`img` is rendered at SCALE x internal resolution, so the 3-arg form would
//  draw it twice as large.) `flash` is the same silhouette in white, drawn the
//  same way, for hit flashes. `size` includes the glow padding; the shape's
//  visible radius is `radius` (world units).
//
// Do NOT call getSprite inside per-frame loops: it builds a string key. Fetch at
// spawn/def time and keep the returned object.

import { buildDigitAtlas } from './numbers.js';

export const SPRITE_SCALE = 2;
const cache = new Map();

export const PALETTE = ['#00f0ff', '#ff3df0', '#ffe14d', '#39ff88', '#ff5577', '#ffffff',
  '#ff8a00', '#a06bff', '#4d7cff', '#ff2a2a'];

let parseCtx = null;
function parseColor(str) {
  if (!parseCtx) parseCtx = document.createElement('canvas').getContext('2d');
  parseCtx.fillStyle = '#ffffff';
  parseCtx.fillStyle = str || '#ffffff';
  const s = parseCtx.fillStyle; // normalized: #rrggbb or rgba(...)
  if (s[0] === '#') {
    return { r: parseInt(s.slice(1, 3), 16), g: parseInt(s.slice(3, 5), 16), b: parseInt(s.slice(5, 7), 16) };
  }
  const m = s.match(/[\d.]+/g);
  return m ? { r: +m[0], g: +m[1], b: +m[2] } : { r: 255, g: 255, b: 255 };
}

function rgba(c, a) { return 'rgba(' + (c.r | 0) + ',' + (c.g | 0) + ',' + (c.b | 0) + ',' + a + ')'; }
function mix(c, d, t) { return { r: c.r + (d.r - c.r) * t, g: c.g + (d.g - c.g) * t, b: c.b + (d.b - c.b) * t }; }
const WHITE = { r: 255, g: 255, b: 255 };
const BLACK = { r: 0, g: 0, b: 0 };

export function initSprites() {
  for (let i = 0; i < PALETTE.length; i++) {
    getSprite('dot', PALETTE[i], 8);
    getSprite('ring', PALETTE[i], 48);
  }
  buildDigitAtlas();
}

export function getSprite(shape, color, radius) {
  if (!(radius > 0)) radius = 8;
  const key = shape + '|' + color + '|' + radius;
  let s = cache.get(key);
  if (!s) {
    s = buildSprite(shape, color, radius);
    cache.set(key, s);
  }
  return s;
}

function buildSprite(shape, color, r) {
  const pad = shape === 'dot' ? 0 : Math.ceil(r * 0.9 + 6);
  const size = Math.ceil((r + pad) * 2);
  const c = parseColor(color);
  const img = makeCanvas(size);
  drawShape(img.getContext('2d'), shape, c, r, size, false);
  let flash = img;
  if (shape !== 'dot') {
    flash = makeCanvas(size);
    drawShape(flash.getContext('2d'), shape, c, r, size, true);
  }
  return { img, flash, half: size / 2, size, radius: r };
}

function makeCanvas(size) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(size * SPRITE_SCALE);
  return cv;
}

// ---------------------------------------------------------------------------
function drawShape(ctx, shape, col, r, size, flash) {
  ctx.save();
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  ctx.translate(size / 2, size / 2);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (shape === 'dot') { drawDot(ctx, col, r, flash); ctx.restore(); return; }
  if (shape === 'orb') { drawOrb(ctx, col, r, flash); ctx.restore(); return; }

  const c = flash ? WHITE : col;
  const bright = rgba(c, 1);
  const hot = rgba(mix(c, WHITE, 0.78), 1);
  const lw = Math.max(1.3, Math.min(4.5, r * 0.15));
  const glow = (r * 0.5 + 5) * SPRITE_SCALE;
  const isRing = shape === 'ring';
  const fillA = shape === 'coin' ? 0.55 : 0.5;
  const fill = flash ? 'rgba(255,255,255,0.92)' : rgba(mix(c, BLACK, 0.72), fillA);

  // 1) glow halo + dark body
  ctx.shadowColor = bright;
  ctx.shadowBlur = glow;
  if (!isRing) {
    tracePath(ctx, shape, r, lw);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  tracePath(ctx, shape, r, lw);
  ctx.strokeStyle = bright;
  ctx.lineWidth = isRing ? lw * 1.4 : lw;
  ctx.stroke();

  // 2) additive second glow pass (stronger bloom)
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowBlur = glow * 0.5;
  ctx.globalAlpha = 0.55;
  tracePath(ctx, shape, r, lw);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 3) inner energy gradient
  if (!isRing && !flash) {
    ctx.shadowBlur = 0;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(c, 0.32));
    g.addColorStop(1, rgba(c, 0.0));
    tracePath(ctx, shape, r, lw);
    ctx.fillStyle = g;
    ctx.fill();
  }

  // 4) details (facets, seams, eyes...)
  ctx.shadowColor = bright;
  ctx.shadowBlur = 4 * SPRITE_SCALE;
  drawDetails(ctx, shape, c, r, lw, flash);

  // 5) white-hot core line
  ctx.shadowBlur = 2 * SPRITE_SCALE;
  ctx.shadowColor = hot;
  tracePath(ctx, shape, r, lw);
  ctx.strokeStyle = hot;
  ctx.lineWidth = Math.max(0.6, lw * (isRing ? 0.5 : 0.38));
  ctx.stroke();

  ctx.restore();
}

function poly(ctx, pts, r) {
  ctx.beginPath();
  ctx.moveTo(pts[0] * r, pts[1] * r);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i] * r, pts[i + 1] * r);
  ctx.closePath();
}

function regular(ctx, n, rad, rot) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
}

const P_DIAMOND = [0, -1, 0.72, 0, 0, 1, -0.72, 0];
const P_GEM = [-0.42, -0.72, 0.42, -0.72, 0.8, -0.22, 0, 0.98, -0.8, -0.22];
const P_BOLT = [0.3, -1, -0.52, 0.12, -0.04, 0.12, -0.3, 1, 0.55, -0.18, 0.06, -0.18];
const P_CROSS = [-0.3, -0.9, 0.3, -0.9, 0.3, -0.3, 0.9, -0.3, 0.9, 0.3, 0.3, 0.3,
  0.3, 0.9, -0.3, 0.9, -0.3, 0.3, -0.9, 0.3, -0.9, -0.3, -0.3, -0.3];
const P_CHEVRON = [0.55, -0.62, 1.0, 0, 0.55, 0.62];

function tracePath(ctx, shape, r, lw) {
  const ri = r - lw * 0.5; // keep the stroke inside the nominal radius
  switch (shape) {
    case 'ring':
      ctx.beginPath(); ctx.arc(0, 0, ri, 0, Math.PI * 2); break;
    case 'triangle':
      regular(ctx, 3, ri * 1.08, -Math.PI / 2); break;
    case 'square':
      roundRect(ctx, -ri * 0.82, -ri * 0.82, ri * 1.64, ri * 1.64, ri * 0.22); break;
    case 'diamond':
      poly(ctx, P_DIAMOND, ri); break;
    case 'hex':
      regular(ctx, 6, ri, 0); break;
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const rr = i & 1 ? ri * 0.46 : ri;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      break;
    }
    case 'gem':
      poly(ctx, P_GEM, ri); break;
    case 'chest': {
      // body + domed lid as one outline
      const w = ri * 0.92;
      ctx.beginPath();
      ctx.moveTo(-w, -0.18 * ri);
      ctx.lineTo(-w, 0.72 * ri);
      ctx.lineTo(w, 0.72 * ri);
      ctx.lineTo(w, -0.18 * ri);
      ctx.lineTo(w, -0.42 * ri);
      ctx.quadraticCurveTo(w, -0.82 * ri, 0, -0.82 * ri);
      ctx.quadraticCurveTo(-w, -0.82 * ri, -w, -0.42 * ri);
      ctx.closePath();
      break;
    }
    case 'heart':
      ctx.beginPath();
      ctx.moveTo(0, 0.86 * ri);
      ctx.bezierCurveTo(-1.15 * ri, 0.05 * ri, -0.72 * ri, -1.0 * ri, 0, -0.42 * ri);
      ctx.bezierCurveTo(0.72 * ri, -1.0 * ri, 1.15 * ri, 0.05 * ri, 0, 0.86 * ri);
      ctx.closePath();
      break;
    case 'player':
      // circular hull core
      ctx.beginPath(); ctx.arc(-0.12 * ri, 0, ri * 0.7, 0, Math.PI * 2); break;
    case 'skull': {
      const cy = -0.14 * ri, cr = 0.8 * ri;
      ctx.beginPath();
      ctx.arc(0, cy, cr, Math.PI * 0.78, Math.PI * 0.22);
      ctx.lineTo(0.46 * ri, 0.5 * ri);
      ctx.lineTo(0.46 * ri, 0.88 * ri);
      ctx.lineTo(-0.46 * ri, 0.88 * ri);
      ctx.lineTo(-0.46 * ri, 0.5 * ri);
      ctx.closePath();
      break;
    }
    case 'cross':
      poly(ctx, P_CROSS, ri); break;
    case 'bolt':
      poly(ctx, P_BOLT, ri); break;
    case 'coin':
    case 'circle':
    default:
      ctx.beginPath(); ctx.arc(0, 0, ri, 0, Math.PI * 2); break;
  }
}

function roundRect(ctx, x, y, w, h, rr) {
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawDetails(ctx, shape, c, r, lw, flash) {
  const bright = rgba(c, 1);
  const hot = rgba(mix(c, WHITE, 0.85), 1);
  const dark = flash ? 'rgba(255,255,255,1)' : rgba(mix(c, BLACK, 0.85), 0.95);
  const thin = Math.max(0.7, lw * 0.55);
  ctx.globalCompositeOperation = 'source-over';
  switch (shape) {
    case 'circle': {
      // hot core
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.45);
      g.addColorStop(0, rgba(mix(c, WHITE, 0.9), flash ? 1 : 0.9));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'gem': {
      ctx.strokeStyle = hot; ctx.lineWidth = thin;
      ctx.beginPath();
      ctx.moveTo(-0.8 * r, -0.22 * r); ctx.lineTo(0.8 * r, -0.22 * r);
      ctx.moveTo(-0.42 * r, -0.72 * r); ctx.lineTo(-0.2 * r, -0.22 * r); ctx.lineTo(0, 0.98 * r);
      ctx.moveTo(0.42 * r, -0.72 * r); ctx.lineTo(0.2 * r, -0.22 * r); ctx.lineTo(0, 0.98 * r);
      ctx.moveTo(-0.2 * r, -0.22 * r); ctx.lineTo(0, -0.72 * r); ctx.lineTo(0.2 * r, -0.22 * r);
      ctx.stroke();
      // sparkle highlight
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(-0.32 * r, -0.48 * r, Math.max(0.8, r * 0.09), 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'chest': {
      const w = r * 0.92;
      // glowing seam
      ctx.shadowBlur = 8 * SPRITE_SCALE;
      ctx.shadowColor = flash ? '#fff' : bright;
      ctx.strokeStyle = hot; ctx.lineWidth = lw * 1.1;
      ctx.beginPath(); ctx.moveTo(-w, -0.18 * r); ctx.lineTo(w, -0.18 * r); ctx.stroke();
      // bands
      ctx.shadowBlur = 3 * SPRITE_SCALE;
      ctx.strokeStyle = bright; ctx.lineWidth = thin;
      ctx.beginPath();
      ctx.moveTo(-0.5 * w, -0.78 * r); ctx.lineTo(-0.5 * w, 0.72 * r);
      ctx.moveTo(0.5 * w, -0.78 * r); ctx.lineTo(0.5 * w, 0.72 * r);
      ctx.stroke();
      // lock
      ctx.fillStyle = hot;
      ctx.fillRect(-0.14 * r, -0.3 * r, 0.28 * r, 0.3 * r);
      break;
    }
    case 'coin': {
      ctx.strokeStyle = hot; ctx.lineWidth = thin;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = Math.max(1, lw * 0.9);
      ctx.beginPath(); ctx.moveTo(0, -0.32 * r); ctx.lineTo(0, 0.32 * r); ctx.stroke();
      break;
    }
    case 'player': {
      // chevron (nose) pointing +x, then white-hot core
      ctx.strokeStyle = bright; ctx.lineWidth = lw * 1.1;
      ctx.shadowBlur = 6 * SPRITE_SCALE;
      ctx.beginPath();
      ctx.moveTo(P_CHEVRON[0] * r, P_CHEVRON[1] * r);
      ctx.lineTo(P_CHEVRON[2] * r, P_CHEVRON[3] * r);
      ctx.lineTo(P_CHEVRON[4] * r, P_CHEVRON[5] * r);
      ctx.stroke();
      ctx.strokeStyle = hot; ctx.lineWidth = lw * 0.45;
      ctx.stroke();
      // tail fins
      ctx.strokeStyle = bright; ctx.lineWidth = thin;
      ctx.beginPath();
      ctx.moveTo(-0.7 * r, -0.42 * r); ctx.lineTo(-1.0 * r, -0.62 * r);
      ctx.moveTo(-0.7 * r, 0.42 * r); ctx.lineTo(-1.0 * r, 0.62 * r);
      ctx.stroke();
      const g = ctx.createRadialGradient(-0.12 * r, 0, 0, -0.12 * r, 0, r * 0.42);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.45, rgba(mix(c, WHITE, 0.6), 0.95));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(-0.12 * r, 0, r * 0.42, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'skull': {
      ctx.shadowBlur = 5 * SPRITE_SCALE;
      ctx.fillStyle = dark;
      ctx.strokeStyle = hot; ctx.lineWidth = thin;
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.arc(s * 0.32 * r, -0.12 * r, 0.21 * r, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, 0.12 * r); ctx.lineTo(-0.1 * r, 0.32 * r); ctx.lineTo(0.1 * r, 0.32 * r); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-0.15 * r, 0.56 * r); ctx.lineTo(-0.15 * r, 0.86 * r);
      ctx.moveTo(0.15 * r, 0.56 * r); ctx.lineTo(0.15 * r, 0.86 * r);
      ctx.stroke();
      break;
    }
    case 'heart': {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(-0.36 * r, -0.36 * r, r * 0.14, r * 0.09, -0.7, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'hex':
    case 'square':
    case 'diamond':
    case 'triangle': {
      // small bright nucleus
      ctx.fillStyle = hot;
      ctx.beginPath(); ctx.arc(0, shape === 'triangle' ? r * 0.08 : 0, Math.max(1, r * 0.16), 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'star': {
      ctx.fillStyle = hot;
      ctx.beginPath(); ctx.arc(0, 0, Math.max(1, r * 0.14), 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: break;
  }
}

function drawOrb(ctx, col, r, flash) {
  const c = flash ? WHITE : col;
  ctx.shadowColor = rgba(c, 1);
  ctx.shadowBlur = (r * 0.8 + 6) * SPRITE_SCALE;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, rgba(mix(c, WHITE, 0.55), 1));
  g.addColorStop(0.62, rgba(c, 0.85));
  g.addColorStop(1, rgba(c, 0.0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowBlur = 0;
  ctx.strokeStyle = rgba(mix(c, WHITE, 0.4), 0.6);
  ctx.lineWidth = Math.max(0.8, r * 0.08);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
}

// Soft additive particle dot: fills the whole canvas, no padding.
function drawDot(ctx, col, r, flash) {
  const c = flash ? WHITE : col;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, rgba(mix(c, WHITE, 0.5), 1));
  g.addColorStop(0.42, rgba(c, 0.55));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
}
