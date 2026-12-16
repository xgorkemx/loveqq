#!/usr/bin/env node
// NEON HORDE — procedural launcher icon + Play Store art generator.
//
// Draws everything on an HTML canvas inside headless Chromium (Playwright, real
// shadowBlur glow) and writes PNGs into the Android res/ folders and android/store/.
//
//   node android/tools/make-icons.mjs        (works from any directory)
//
// Outputs
//   app/src/main/res/mipmap-<dpi>/ic_launcher_foreground.png   108dp adaptive fg (art inside 66dp safe zone)
//   app/src/main/res/mipmap-<dpi>/ic_launcher_background.png   108dp adaptive bg (dark + subtle grid)
//   app/src/main/res/mipmap-<dpi>/ic_launcher_monochrome.png   108dp Android 13 themed-icon layer
//   app/src/main/res/mipmap-<dpi>/ic_launcher.png              legacy 48dp (rounded square)
//   app/src/main/res/mipmap-<dpi>/ic_launcher_round.png        legacy 48dp (circle)
//   store/icon-512.png                                         Play Store hi-res icon (32-bit PNG)
//   store/feature-graphic-1024x500.png                         Play Store feature graphic (opaque)
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const ANDROID = join(here, '..');
const RES = join(ANDROID, 'app', 'src', 'main', 'res');
const STORE = join(ANDROID, 'store');

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

// ---------------------------------------------------------------------------
// Drawing code — runs in the browser. Every function takes a 2D context and a
// size in px and draws in a resolution-independent way.
// ---------------------------------------------------------------------------
const DRAW_LIB = String.raw`
const BG = '#05040d';
const MAG = '#ff2bd6';
const CYAN = '#00f0ff';
const VIOLET = '#8a5bff';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Dark background with a subtle neon grid + violet core haze. (x,y,w,h) region.
function drawBackground(ctx, w, h, opts = {}) {
  ctx.save();
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);
  const s = Math.min(w, h);
  const cx = opts.cx ?? w / 2, cy = opts.cy ?? h / 2;
  // haze
  let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.75);
  g.addColorStop(0, 'rgba(110, 40, 200, 0.42)');
  g.addColorStop(0.45, 'rgba(60, 20, 120, 0.20)');
  g.addColorStop(1, 'rgba(5, 4, 13, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // grid
  const step = opts.grid ?? s / 9;
  ctx.lineWidth = Math.max(1, s / 360);
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.10)';
  ctx.beginPath();
  for (let x = (cx % step); x <= w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = (cy % step); y <= h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  // vignette
  g = ctx.createRadialGradient(cx, cy, s * 0.3, cx, cy, Math.max(w, h) * 0.8);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function hexPath(ctx, cx, cy, r, rot = Math.PI / 6) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + i * Math.PI / 3;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// Stroke a path several times with decreasing blur for a rich neon glow.
function glowStroke(ctx, pathFn, color, width, blur) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  const passes = [[blur * 1.6, width * 1.0, 0.55], [blur * 0.8, width, 0.9], [blur * 0.3, width, 1]];
  for (const [b, lw, a] of passes) {
    ctx.globalAlpha = a;
    ctx.shadowBlur = b;
    ctx.lineWidth = lw;
    pathFn(); ctx.stroke();
  }
  // white-hot core
  ctx.globalAlpha = 0.85;
  ctx.shadowBlur = blur * 0.2;
  ctx.shadowColor = '#ffffff';
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(1, width * 0.32);
  pathFn(); ctx.stroke();
  ctx.restore();
}

function glowDot(ctx, x, y, r, color, blur) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = blur * 0.3;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function triangle(ctx, x, y, r, rot, color, blur) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.shadowColor = color; ctx.shadowBlur = blur;
  ctx.strokeStyle = color; ctx.lineWidth = r * 0.38; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + i * 2 * Math.PI / 3;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.stroke();
  ctx.restore();
}

// The emblem: hex "horde core" ring + neon N + a ring of horde drones.
// (cx, cy) centre, R = emblem radius (everything stays inside R).
function drawEmblem(ctx, cx, cy, R, opts = {}) {
  const mono = !!opts.mono;
  const c1 = mono ? '#ffffff' : MAG;
  const c2 = mono ? '#ffffff' : CYAN;
  const blur = mono ? 0 : R * 0.22;

  // inner glow disc
  if (!mono) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.8);
    g.addColorStop(0, 'rgba(255, 43, 214, 0.28)');
    g.addColorStop(0.6, 'rgba(138, 91, 255, 0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.8, 0, Math.PI * 2); ctx.fill();
  }

  // outer hex (cyan) and inner hex (violet)
  const hexR = R * 0.80;
  glowStroke(ctx, () => hexPath(ctx, cx, cy, hexR), c2, R * 0.065, blur);
  if (!mono) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    glowStroke(ctx, () => hexPath(ctx, cx, cy, hexR * 0.86), VIOLET, R * 0.022, blur * 0.5);
    ctx.restore();
  }

  // horde: drones on an outer orbit, at the hex vertices + between
  const orbit = R * 0.93;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 3 + Math.PI / 6;
    const x = cx + Math.cos(a) * orbit * 0.995, y = cy + Math.sin(a) * orbit * 0.995;
    if (mono) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, R * 0.062, 0, Math.PI * 2); ctx.fill();
    } else {
      glowDot(ctx, x, y, R * 0.058, i % 2 ? CYAN : MAG, R * 0.16);
    }
  }

  // the N — magenta→cyan gradient stroke
  const nw = R * 0.62, nh = R * 0.78;
  const x0 = cx - nw / 2, x1 = cx + nw / 2, y0 = cy - nh / 2, y1 = cy + nh / 2;
  const nPath = () => { ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x1, y0); };
  const lw = R * 0.17;
  if (mono) {
    ctx.save();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    nPath(); ctx.stroke();
    ctx.restore();
    return;
  }
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, MAG);
  grad.addColorStop(1, CYAN);
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // colored glow layers (shadow tinted per side)
  ctx.strokeStyle = grad;
  ctx.lineWidth = lw;
  ctx.shadowColor = MAG; ctx.shadowBlur = blur * 1.5; nPath(); ctx.stroke();
  ctx.shadowColor = CYAN; ctx.shadowBlur = blur * 0.9; nPath(); ctx.stroke();
  ctx.shadowBlur = 0; nPath(); ctx.stroke();
  // white-hot centre line
  ctx.shadowColor = '#ffffff'; ctx.shadowBlur = blur * 0.25;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = lw * 0.34;
  nPath(); ctx.stroke();
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- public renderers: return PNG data URLs ----
const R = {
  // 108dp foreground: safe zone = central 66dp circle → radius 33/108 of size.
  foreground(px) {
    const c = canvas(px, px), ctx = c.getContext('2d');
    drawEmblem(ctx, px / 2, px / 2, px * (31 / 108));
    return c.toDataURL('image/png');
  },
  background(px) {
    const c = canvas(px, px), ctx = c.getContext('2d');
    drawBackground(ctx, px, px, { grid: px / 9 });
    return c.toDataURL('image/png');
  },
  monochrome(px) {
    const c = canvas(px, px), ctx = c.getContext('2d');
    drawEmblem(ctx, px / 2, px / 2, px * (31 / 108), { mono: true });
    return c.toDataURL('image/png');
  },
  // Legacy launcher: full art clipped to a rounded square / circle.
  legacy(px, round) {
    const c = canvas(px, px), ctx = c.getContext('2d');
    const m = px * 0.04; // small margin like the platform template
    ctx.save();
    if (round) { ctx.beginPath(); ctx.arc(px / 2, px / 2, px / 2 - m, 0, Math.PI * 2); }
    else roundRectPath(ctx, m, m, px - 2 * m, px - 2 * m, px * 0.2);
    ctx.clip();
    drawBackground(ctx, px, px, { grid: px / 6 });
    drawEmblem(ctx, px / 2, px / 2, px * (round ? 0.36 : 0.38));
    ctx.restore();
    // thin neon rim
    ctx.save();
    ctx.strokeStyle = 'rgba(0,240,255,0.35)'; ctx.lineWidth = Math.max(1, px / 96);
    if (round) { ctx.beginPath(); ctx.arc(px / 2, px / 2, px / 2 - m, 0, Math.PI * 2); }
    else roundRectPath(ctx, m, m, px - 2 * m, px - 2 * m, px * 0.2);
    ctx.stroke();
    ctx.restore();
    return c.toDataURL('image/png');
  },
  // Play Store icon: full-bleed square (Play applies its own mask).
  store(px) {
    const c = canvas(px, px), ctx = c.getContext('2d');
    drawBackground(ctx, px, px, { grid: px / 8 });
    drawEmblem(ctx, px / 2, px / 2, px * 0.40);
    return c.toDataURL('image/png');
  },
  feature(w, h) {
    const c = canvas(w, h), ctx = c.getContext('2d');
    // backdrop
    ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);
    let g = ctx.createRadialGradient(w * 0.24, h * 0.5, 0, w * 0.24, h * 0.5, h * 0.9);
    g.addColorStop(0, 'rgba(120, 40, 210, 0.45)');
    g.addColorStop(1, 'rgba(5,4,13,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    g = ctx.createRadialGradient(w * 0.7, h * 0.45, 0, w * 0.7, h * 0.45, w * 0.5);
    g.addColorStop(0, 'rgba(0, 160, 255, 0.16)');
    g.addColorStop(1, 'rgba(5,4,13,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    // perspective floor grid
    ctx.save();
    const horizon = h * 0.60;
    ctx.beginPath(); ctx.rect(0, horizon, w, h - horizon); ctx.clip();
    ctx.strokeStyle = 'rgba(255, 43, 214, 0.35)';
    ctx.shadowColor = MAG; ctx.shadowBlur = 8;
    ctx.lineWidth = 1.5;
    const vx = w * 0.62;
    for (let i = -24; i <= 24; i++) {
      ctx.beginPath(); ctx.moveTo(vx + i * 14, horizon); ctx.lineTo(vx + i * 150, h + 40); ctx.stroke();
    }
    for (let k = 0; k < 9; k++) {
      const t = Math.pow(k / 8, 1.9);
      const y = horizon + t * (h - horizon);
      ctx.globalAlpha = 0.25 + 0.75 * (k / 8);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.restore();
    // horizon glow line
    ctx.save();
    ctx.strokeStyle = CYAN; ctx.shadowColor = CYAN; ctx.shadowBlur = 18; ctx.lineWidth = 2;
    ctx.globalAlpha = 0.8;
    ctx.beginPath(); ctx.moveTo(0, horizon); ctx.lineTo(w, horizon); ctx.stroke();
    ctx.restore();
    // fade bottom of floor
    g = ctx.createLinearGradient(0, horizon, 0, h);
    g.addColorStop(0, 'rgba(5,4,13,0.55)'); g.addColorStop(1, 'rgba(5,4,13,0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, horizon, w, h - horizon);

    // the horde: drones swarming in from the right (deterministic pseudo-random)
    let seed = 1337;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
      const x = w * (0.42 + rnd() * 0.58);
      const y = h * (0.08 + rnd() * 0.86);
      const r = 3 + rnd() * 6;
      const pick = rnd();
      const col = pick < 0.45 ? MAG : pick < 0.8 ? CYAN : VIOLET;
      const behindTitle = x > w * 0.48 && y > h * 0.2 && y < h * 0.92;
      ctx.globalAlpha = (0.35 + rnd() * 0.5) * (behindTitle ? 0.35 : 1);
      if (rnd() < 0.3) triangle(ctx, x, y, r * 1.4, rnd() * 6.28, col, 14);
      else glowDot(ctx, x, y, r, col, 16);
    }
    ctx.globalAlpha = 1;

    // emblem on the left
    const ex = h * 0.52, ey = h * 0.5;
    drawEmblem(ctx, ex, ey, h * 0.36);

    // title
    const tx = h * 1.02;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 118px "DejaVu Sans", "Liberation Sans", Arial, sans-serif';
    const title1 = 'NEON', title2 = 'HORDE';
    const y1 = h * 0.46, y2 = h * 0.74;
    const tg = ctx.createLinearGradient(tx, 0, tx + 520, 0);
    tg.addColorStop(0, MAG); tg.addColorStop(1, '#ff7af0');
    const tg2 = ctx.createLinearGradient(tx, 0, tx + 560, 0);
    tg2.addColorStop(0, CYAN); tg2.addColorStop(1, '#7af7ff');
    const neonText = (txt, y, grad, glow) => {
      ctx.fillStyle = grad; ctx.shadowColor = glow;
      ctx.shadowBlur = 40; ctx.fillText(txt, tx, y);
      ctx.shadowBlur = 16; ctx.fillText(txt, tx, y);
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.strokeText(txt, tx, y);
    };
    neonText(title1, y1, tg, MAG);
    neonText(title2, y2, tg2, CYAN);
    // tagline
    ctx.font = '700 26px "DejaVu Sans", "Liberation Sans", Arial, sans-serif';
    ctx.fillStyle = 'rgba(230, 220, 255, 0.85)';
    ctx.shadowColor = VIOLET; ctx.shadowBlur = 12;
    ctx.fillText('15 DAKİKA HAYATTA KAL', tx + 4, h * 0.87);
    ctx.restore();
    return c.toDataURL('image/png');
  },
};
window.__R = R;
`;

function savePng(path, dataUrl) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('wrote', path.replace(ANDROID + '/', 'android/'));
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent('<!DOCTYPE html><html><body style="margin:0;background:#000"></body></html>');
  await page.addScriptTag({ content: DRAW_LIB });

  for (const [dpi, k] of Object.entries(DENSITIES)) {
    const dir = join(RES, `mipmap-${dpi}`);
    const layer = Math.round(108 * k);
    const legacy = Math.round(48 * k);
    savePng(join(dir, 'ic_launcher_foreground.png'), await page.evaluate((s) => window.__R.foreground(s), layer));
    savePng(join(dir, 'ic_launcher_background.png'), await page.evaluate((s) => window.__R.background(s), layer));
    savePng(join(dir, 'ic_launcher_monochrome.png'), await page.evaluate((s) => window.__R.monochrome(s), layer));
    savePng(join(dir, 'ic_launcher.png'), await page.evaluate((s) => window.__R.legacy(s, false), legacy));
    savePng(join(dir, 'ic_launcher_round.png'), await page.evaluate((s) => window.__R.legacy(s, true), legacy));
  }

  savePng(join(STORE, 'icon-512.png'), await page.evaluate(() => window.__R.store(512)));

  // Feature graphic must be opaque (24-bit): render via an element screenshot.
  const fgUrl = await page.evaluate(() => window.__R.feature(1024, 500));
  await page.setViewportSize({ width: 1024, height: 500 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:#05040d"><img id="f" src="${fgUrl}" style="display:block;width:1024px;height:500px"></body></html>`);
  await page.waitForFunction(() => document.getElementById('f').complete);
  const fgPath = join(STORE, 'feature-graphic-1024x500.png');
  mkdirSync(STORE, { recursive: true });
  await page.locator('#f').screenshot({ path: fgPath, omitBackground: false });
  console.log('wrote', fgPath.replace(ANDROID + '/', 'android/'));
} finally {
  await browser.close();
}
