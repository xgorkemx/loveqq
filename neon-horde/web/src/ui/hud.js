// In-run HUD drawn on the game canvas (ctx already has the dpr transform; coords = CSS px).
// All glow is pre-rendered once into offscreen canvases (rebuilt only on layout / dpr change);
// per frame we only drawImage / fillRect / fillText. Strings are rebuilt only when values change.
import { bus } from '../events.js';
import { getSprite } from '../fx/sprites.js';

const CYAN = '#00f0ff', MAG = '#ff3df0', YEL = '#ffe14d', GREEN = '#39ff88', RED = '#ff3d6e';
const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;

// ---- cached state ----------------------------------------------------------
let builtVer = -1, builtDpr = 0, builtW = 0, builtH = 0;
let xpFrame = null, hpFrame = null, bossFrame = null;
let dashImg = null, superImg = null, superGlow = null, pauseImg = null, joyBase = null, joyKnob = null;
let coinSpr = null, skullSpr = null;

// geometry (CSS px)
let S = 1;
let xpX = 0, xpY = 0, xpW = 0, xpH = 0;
let hpX = 0, hpY = 0, hpW = 0, hpH = 0;
let timerY = 0, bossY = 0, bossW = 0, bossH = 0;
let iconR = 8;
let fontTimer = '', fontMid = '', fontSmall = '', fontTiny = '';

// cached strings
let lastSec = -1, timeStr = '00:00';
let lastGold = -1, goldStr = '0', goldW = 0;
let lastKills = -1, killStr = '0', killW = 0;
let lastLevel = -1, lvlStr = 'SV 1';
let fpsStr = '', fpsTimer = 0, lastNow = 0;
let pulseT = 0;

// bosses (fixed slots, no allocation per frame)
const bossSlots = [null, null, null, null];
const bossNames = ['', '', '', ''];

bus.on('boss:spawn', (e) => {
  if (!e) return;
  let slot = -1;
  for (let i = 0; i < bossSlots.length; i++) {
    const b = bossSlots[i];
    if (b === e) return;
    if (slot < 0 && (!b || !b.active || !b.boss)) slot = i;
  }
  if (slot < 0) slot = 0;
  bossSlots[slot] = e;
  bossNames[slot] = ((e.def && e.def.name) || 'BOSS').toLocaleUpperCase('tr-TR');
});
bus.on('run:start', () => {
  for (let i = 0; i < bossSlots.length; i++) bossSlots[i] = null;
  lastSec = lastGold = lastKills = lastLevel = -1;
});

// ---- helpers ---------------------------------------------------------------
function makeCanvas(w, h, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * dpr));
  c.height = Math.max(1, Math.ceil(h * dpr));
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  return { c, x, w, h };
}

function rr(ctx, x, y, w, h, r) {
  if (r > h / 2) r = h / 2;
  if (r > w / 2) r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  ctx.lineTo(x + w, y + h - r);
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function barFrame(w, h, color, dpr) {
  const pad = 10;
  const o = makeCanvas(w + pad * 2, h + pad * 2, dpr);
  const x = o.x;
  rr(x, pad, pad, w, h, h / 2);
  x.fillStyle = 'rgba(5,4,13,0.72)';
  x.fill();
  x.shadowColor = color;
  x.shadowBlur = 9;
  x.strokeStyle = color;
  x.lineWidth = 1.6;
  x.stroke();
  x.shadowBlur = 0;
  x.strokeStyle = hexA(color, 0.9);
  x.lineWidth = 1;
  x.stroke();
  o.pad = pad;
  return o;
}

function circleButton(r, color, icon, bright, dpr) {
  const pad = bright ? 26 : 16;
  const size = r * 2 + pad * 2;
  const o = makeCanvas(size, size, dpr);
  const x = o.x;
  const c = size / 2;
  const g = x.createRadialGradient(c, c, r * 0.2, c, c, r);
  g.addColorStop(0, hexA(color, bright ? 0.45 : 0.08));
  g.addColorStop(1, hexA(color, bright ? 0.25 : 0.22));
  x.beginPath();
  x.arc(c, c, r, 0, TAU);
  x.fillStyle = g;
  x.fill();
  x.shadowColor = color;
  x.shadowBlur = bright ? 26 : 12;
  x.strokeStyle = color;
  x.lineWidth = bright ? 3.5 : 2.5;
  x.stroke();
  if (bright) x.stroke();
  // icon
  x.lineWidth = Math.max(3, r * 0.12);
  x.lineJoin = 'round';
  x.lineCap = 'round';
  x.strokeStyle = bright ? '#ffffff' : color;
  x.fillStyle = bright ? '#ffffff' : color;
  x.shadowBlur = 10;
  if (icon === 'dash') {
    const s = r * 0.26;
    for (let k = -1; k <= 1; k += 2) {
      const ox = c + k * s * 0.75;
      x.beginPath();
      x.moveTo(ox - s * 0.6, c - s);
      x.lineTo(ox + s * 0.5, c);
      x.lineTo(ox - s * 0.6, c + s);
      x.stroke();
    }
  } else if (icon === 'super') {
    const ro = r * 0.46, ri = r * 0.2;
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? ri : ro;
      const px = c + Math.cos(a) * rad, py = c + Math.sin(a) * rad;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath();
    if (bright) x.fill(); else x.stroke();
  }
  o.half = size / 2;
  return o;
}

function pauseButton(w, h, dpr) {
  const pad = 10;
  const o = makeCanvas(w + pad * 2, h + pad * 2, dpr);
  const x = o.x;
  rr(x, pad, pad, w, h, 8);
  x.fillStyle = 'rgba(5,4,13,0.6)';
  x.fill();
  x.shadowColor = CYAN;
  x.shadowBlur = 10;
  x.strokeStyle = CYAN;
  x.lineWidth = 2;
  x.stroke();
  x.fillStyle = CYAN;
  const bw = w * 0.16, bh = h * 0.46;
  x.fillRect(pad + w * 0.32, pad + (h - bh) / 2, bw, bh);
  x.fillRect(pad + w * 0.68 - bw, pad + (h - bh) / 2, bw, bh);
  o.pad = pad;
  return o;
}

function joyImage(R, knob, dpr) {
  const pad = 14;
  const size = R * 2 + pad * 2;
  const o = makeCanvas(size, size, dpr);
  const x = o.x;
  const c = size / 2;
  x.beginPath();
  x.arc(c, c, R, 0, TAU);
  x.shadowColor = CYAN;
  x.shadowBlur = 12;
  if (knob) {
    x.fillStyle = hexA(CYAN, 0.55);
    x.fill();
    x.strokeStyle = '#bffcff';
    x.lineWidth = 2;
    x.stroke();
  } else {
    x.fillStyle = 'rgba(0,240,255,0.06)';
    x.fill();
    x.strokeStyle = hexA(CYAN, 0.55);
    x.lineWidth = 2.5;
    x.stroke();
  }
  o.half = size / 2;
  return o;
}

function safeSprite(shape, color, r) {
  try {
    const s = getSprite(shape, color, r);
    if (s && s.img) return s;
  } catch (e) { /* fx not ready */ }
  // fallback: plain disc
  const size = r * 2 + 8;
  const o = makeCanvas(size, size, 2);
  o.x.fillStyle = color;
  o.x.beginPath();
  o.x.arc(size / 2, size / 2, r, 0, TAU);
  o.x.fill();
  return { img: o.c, half: size / 2, size };
}

function build(G) {
  const L = G.layout;
  const dpr = G.dpr || 1;
  const W = G.viewW, H = G.viewH;
  const sa = L.safe;
  S = L.scale || 1;

  xpX = sa.l + 8;
  xpY = sa.t + 5;
  xpW = Math.max(40, W - sa.l - sa.r - 16);
  xpH = Math.max(6, Math.round(8 * S));

  const fsTimer = Math.round(21 * S);
  timerY = xpY + xpH + 4 + fsTimer * 0.55;
  hpX = sa.l + 12;
  hpY = xpY + xpH + Math.round(12 * S);
  hpW = Math.round(140 * S);
  hpH = Math.max(9, Math.round(12 * S));

  bossW = Math.round(Math.min(380 * S, W * 0.4));
  bossH = Math.max(8, Math.round(10 * S));
  bossY = timerY + fsTimer * 0.5 + Math.round(20 * S);

  iconR = Math.round(9 * S);

  fontTimer = '800 ' + fsTimer + 'px ' + FONT_STACK;
  fontMid = '800 ' + Math.round(16 * S) + 'px ' + FONT_STACK;
  fontSmall = '700 ' + Math.round(12 * S) + 'px ' + FONT_STACK;
  fontTiny = '600 ' + Math.round(10 * S) + 'px ' + FONT_STACK;

  xpFrame = barFrame(xpW, xpH, CYAN, dpr);
  hpFrame = barFrame(hpW, hpH, RED, dpr);
  bossFrame = barFrame(bossW, bossH, MAG, dpr);
  dashImg = circleButton(L.dashBtn.r, CYAN, 'dash', false, dpr);
  superImg = circleButton(L.superBtn.r, MAG, 'super', false, dpr);
  superGlow = circleButton(L.superBtn.r, MAG, 'super', true, dpr);
  pauseImg = pauseButton(L.pauseBtn.w, L.pauseBtn.h, dpr);
  joyBase = joyImage(60, false, dpr); // matches core/input.js JOY_R
  joyKnob = joyImage(Math.round(24 * S), true, dpr);
  coinSpr = safeSprite('coin', YEL, iconR);
  skullSpr = safeSprite('skull', '#e8e8ff', iconR);

  builtVer = L.ver;
  builtDpr = dpr;
  builtW = W;
  builtH = H;
  lastGold = lastKills = -1; // widths depend on font
}

function text(ctx, str, x, y, color) {
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function bar(ctx, frame, x, y, w, h, frac, color) {
  ctx.drawImage(frame.c, x - frame.pad, y - frame.pad, frame.w, frame.h);
  if (frac > 1) frac = 1;
  if (frac > 0.001) {
    const fw = (w - 4) * frac;
    ctx.fillStyle = color;
    rr(ctx, x + 2, y + 2, fw, h - 4, (h - 4) / 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x + 2 + Math.min(3, fw / 2), y + 2.5, Math.max(0, fw - 6), Math.max(1, (h - 4) * 0.3));
  }
}

function drawCentered(ctx, o, x, y) {
  ctx.drawImage(o.c, x - o.half, y - o.half, o.w, o.h);
}

function drawSprite(ctx, s, cx, cy) {
  ctx.drawImage(s.img, cx - s.half, cy - s.half, s.size, s.size);
}

// ---- main ------------------------------------------------------------------
export function renderHUD(ctx, G) {
  const L = G.layout;
  const run = G.run;
  if (!L || !L.safe || !run) return;
  if (builtVer !== L.ver || builtDpr !== (G.dpr || 1) || builtW !== G.viewW || builtH !== G.viewH) build(G);

  const now = performance.now();
  let dtR = lastNow ? (now - lastNow) / 1000 : 0;
  if (dtR > 0.25) dtR = 0.25;
  lastNow = now;
  pulseT += dtR;

  const W = G.viewW;
  const p = G.player;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 1;

  // --- XP bar (full top edge) ---
  const xpFrac = run.xpNext > 0 ? run.xp / run.xpNext : 0;
  bar(ctx, xpFrame, xpX, xpY, xpW, xpH, xpFrac, CYAN);

  // --- timer ---
  const sec = Math.floor(G.time);
  if (sec !== lastSec) {
    lastSec = sec;
    const m = Math.floor(sec / 60), s = sec % 60;
    timeStr = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  ctx.font = fontTimer;
  ctx.textAlign = 'center';
  text(ctx, timeStr, W / 2, timerY, '#ffffff');

  // --- HP + level (top-left) ---
  if (p) {
    const hpFrac = p.maxHp > 0 ? p.hp / p.maxHp : 0;
    const low = hpFrac < 0.3 && ((pulseT * 4) | 0) % 2 === 0;
    bar(ctx, hpFrame, hpX, hpY, hpW, hpH, hpFrac, low ? '#ffffff' : RED);
  }
  if (run.level !== lastLevel) { lastLevel = run.level; lvlStr = 'SV ' + run.level; }
  ctx.font = fontMid;
  ctx.textAlign = 'left';
  text(ctx, lvlStr, hpX + hpW + 10, hpY + hpH / 2 + 1, CYAN);

  // --- FPS ---
  if (G.save && G.save.settings && G.save.settings.showFps) {
    fpsTimer -= dtR;
    if (fpsTimer <= 0) {
      fpsTimer = 0.5;
      const f = G.perf.frameMs;
      let sum = 0, n = 0;
      let i = G.perf.idx;
      for (let k = 0; k < 30; k++) {
        i = (i - 1 + f.length) % f.length;
        if (f[i] > 0) { sum += f[i]; n++; }
      }
      const fps = n && sum > 0 ? Math.round((1000 * n) / sum) : 0;
      fpsStr = 'FPS ' + fps;
    }
    ctx.font = fontTiny;
    text(ctx, fpsStr, hpX, hpY + hpH + 12 * S, GREEN);
  }

  // --- pause / kills / gold (top-right) ---
  const pb = L.pauseBtn;
  ctx.drawImage(pauseImg.c, pb.x - pauseImg.pad, pb.y - pauseImg.pad, pauseImg.w, pauseImg.h);
  ctx.font = fontMid;
  if (run.kills !== lastKills) {
    lastKills = run.kills;
    killStr = '' + run.kills;
    killW = ctx.measureText(killStr).width;
  }
  if (run.gold !== lastGold) {
    lastGold = run.gold;
    goldStr = '' + Math.floor(run.gold);
    goldW = ctx.measureText(goldStr).width;
  }
  const rowY = pb.y + pb.h / 2;
  ctx.textAlign = 'right';
  let rx = pb.x - 12 * S;
  text(ctx, killStr, rx, rowY + 1, '#ffffff');
  rx -= killW + 5 * S + iconR;
  drawSprite(ctx, skullSpr, rx, rowY);
  rx -= iconR + 14 * S;
  text(ctx, goldStr, rx, rowY + 1, YEL);
  rx -= goldW + 5 * S + iconR;
  drawSprite(ctx, coinSpr, rx, rowY);

  // --- boss bars ---
  let by = bossY;
  for (let i = 0; i < bossSlots.length; i++) {
    const b = bossSlots[i];
    if (!b) continue;
    if (!b.active || !b.boss || b.hp <= 0) { bossSlots[i] = null; continue; }
    const bx = (W - bossW) / 2;
    ctx.font = fontSmall;
    ctx.textAlign = 'center';
    text(ctx, bossNames[i], W / 2, by, MAG);
    bar(ctx, bossFrame, bx, by + 9 * S, bossW, bossH, b.maxHp > 0 ? b.hp / b.maxHp : 0, MAG);
    by += bossH + 28 * S;
  }

  // --- joystick ---
  const joy = G.input && G.input.joy;
  if (joy && joy.active) {
    drawCentered(ctx, joyBase, joy.bx, joy.by);
    drawCentered(ctx, joyKnob, joy.kx, joy.ky);
  }

  // --- dash button ---
  const d = L.dashBtn;
  let cdFrac = 0;
  if (p && p.dashCdMax > 0 && p.dashCd > 0) cdFrac = p.dashCd / p.dashCdMax;
  if (cdFrac > 0) {
    ctx.globalAlpha = 0.45;
    drawCentered(ctx, dashImg, d.x, d.y);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.arc(d.x, d.y, d.r - 2, -Math.PI / 2, -Math.PI / 2 + TAU * (cdFrac > 1 ? 1 : cdFrac));
    ctx.closePath();
    ctx.fill();
  } else {
    drawCentered(ctx, dashImg, d.x, d.y);
  }

  // --- super button ---
  const sb = L.superBtn;
  const ch = run.superCharge > 1 ? 1 : run.superCharge > 0 ? run.superCharge : 0;
  if (ch >= 1) {
    const k = 0.5 + 0.5 * Math.sin(pulseT * 7);
    drawCentered(ctx, superImg, sb.x, sb.y);
    ctx.globalAlpha = 0.55 + 0.45 * k;
    const sc = 1 + 0.06 * k;
    const o = superGlow;
    ctx.drawImage(o.c, sb.x - o.half * sc, sb.y - o.half * sc, o.w * sc, o.h * sc);
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = 0.6;
    drawCentered(ctx, superImg, sb.x, sb.y);
    ctx.globalAlpha = 1;
    if (ch > 0) {
      ctx.strokeStyle = MAG;
      ctx.lineWidth = Math.max(3, 4 * S);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sb.x, sb.y, sb.r + 5, -Math.PI / 2, -Math.PI / 2 + TAU * ch);
      ctx.stroke();
    }
  }

  ctx.restore();
}
