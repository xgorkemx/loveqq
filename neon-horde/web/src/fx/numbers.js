// Floating damage numbers (Agent D). Pooled fixed slots, drawn from a
// pre-rendered digit atlas (glow baked) — no fillText / toString per frame.

const CAP = 150;
const CELL_W = 34, CELL_H = 50, FONT_PX = 38; // atlas pixels per glyph cell
const ROWS = 2; // 0 = normal (white), 1 = crit (yellow)

let atlas = null;
const adv = new Float32Array(10); // advance width per digit, atlas px

// slot data
const nx = new Float32Array(CAP), ny = new Float32Array(CAP), nvy = new Float32Array(CAP);
const nlife = new Float32Array(CAP), nmax = new Float32Array(CAP), nval = new Float64Array(CAP);
const ncrit = new Uint8Array(CAP), nact = new Uint8Array(CAP), npop = new Float32Array(CAP);
const nref = new Array(CAP).fill(null);
let cursor = 0;
let active = 0;
const digits = new Uint8Array(8);

export function buildDigitAtlas() {
  if (atlas) return atlas;
  atlas = document.createElement('canvas');
  atlas.width = CELL_W * 10;
  atlas.height = CELL_H * ROWS;
  const c = atlas.getContext('2d');
  c.font = '900 ' + FONT_PX + 'px "Arial Black", "Segoe UI", Roboto, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  for (let row = 0; row < ROWS; row++) {
    const glow = row === 0 ? '#9ff6ff' : '#ffb21a';
    const fill = row === 0 ? '#ffffff' : '#fff27a';
    for (let d = 0; d < 10; d++) {
      const ch = String(d);
      const x = d * CELL_W + CELL_W / 2, y = row * CELL_H + CELL_H / 2 + 1;
      if (row === 0) adv[d] = Math.min(CELL_W - 4, c.measureText(ch).width + 1);
      c.shadowColor = glow;
      c.shadowBlur = 7;
      c.lineWidth = 5;
      c.strokeStyle = row === 0 ? 'rgba(0,40,60,0.9)' : 'rgba(80,20,0,0.9)';
      c.strokeText(ch, x, y);
      c.shadowBlur = 3;
      c.fillStyle = fill;
      c.fillText(ch, x, y);
    }
  }
  return atlas;
}

export function clearNumbers() {
  for (let i = 0; i < CAP; i++) { nact[i] = 0; nref[i] = null; }
  active = 0;
}

// value: damage (any number); ref: enemy (used to merge rapid hits).
export function spawnNumber(x, y, value, crit, ref) {
  if (!atlas) return;
  const v = value < 1 ? 1 : Math.round(value);
  // merge with a recent number on the same enemy (scan last few slots)
  if (ref) {
    for (let k = 1; k <= 12; k++) {
      const i = (cursor - k + CAP) % CAP;
      if (nact[i] && nref[i] === ref && nmax[i] - nlife[i] < 0.18) {
        nval[i] += v;
        if (crit) ncrit[i] = 1;
        nlife[i] = nmax[i] - 0.02;
        npop[i] = 1;
        return;
      }
    }
  }
  // when crowded, drop small non-crit hits
  if (active > CAP * 0.8 && !crit) return;
  let i = cursor;
  cursor = (cursor + 1) % CAP;
  if (!nact[i]) active++;
  nact[i] = 1;
  nx[i] = x + (Math.random() - 0.5) * 8;
  ny[i] = y;
  nvy[i] = crit ? -62 : -48;
  nmax[i] = nlife[i] = crit ? 0.9 : 0.7;
  nval[i] = v;
  ncrit[i] = crit ? 1 : 0;
  npop[i] = 1;
  nref[i] = ref || null;
}

export function updateNumbers(dt) {
  for (let i = 0; i < CAP; i++) {
    if (!nact[i]) continue;
    nlife[i] -= dt;
    if (nlife[i] <= 0) { nact[i] = 0; nref[i] = null; active--; continue; }
    ny[i] += nvy[i] * dt;
    nvy[i] *= 1 - 3.2 * dt;
    if (npop[i] > 0) { npop[i] -= dt * 7; if (npop[i] < 0) npop[i] = 0; }
  }
}

export function renderNumbers(ctx) {
  if (!active || !atlas) return;
  for (let i = 0; i < CAP; i++) {
    if (!nact[i]) continue;
    const t = nlife[i] / nmax[i];
    const crit = ncrit[i];
    const h = (crit ? 15 : 10) * (1 + npop[i] * (crit ? 0.55 : 0.3)); // world units
    const s = h / CELL_H;
    ctx.globalAlpha = t > 0.35 ? 1 : t / 0.35;
    // extract digits (least significant first)
    let v = nval[i], n = 0;
    if (v > 9999999) v = 9999999;
    do { digits[n++] = v % 10; v = Math.floor(v / 10); } while (v > 0 && n < 8);
    let w = 0;
    for (let k = 0; k < n; k++) w += adv[digits[k]];
    let x = nx[i] - (w * s) / 2;
    const y = ny[i] - h / 2;
    const sy = crit * CELL_H;
    for (let k = n - 1; k >= 0; k--) {
      const d = digits[k];
      const a = adv[d];
      ctx.drawImage(atlas, d * CELL_W, sy, CELL_W, CELL_H,
        x - ((CELL_W - a) / 2) * s, y, CELL_W * s, h);
      x += a * s;
    }
  }
  ctx.globalAlpha = 1;
}

export function numbersActive() { return active; }
