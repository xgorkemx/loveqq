// Pooled particles, shockwave rings and afterimages (Agent D).
// Struct-of-arrays, swap-remove, drawn additively with pre-rendered soft dots.
import { getSprite } from './sprites.js';

export const PCAP = 1500;
const DOT_R = 8;     // dot sprite radius (world units at size 1)
const RING_R = 48;   // ring sprite nominal radius

const px = new Float32Array(PCAP), py = new Float32Array(PCAP);
const pvx = new Float32Array(PCAP), pvy = new Float32Array(PCAP);
const plife = new Float32Array(PCAP), pmax = new Float32Array(PCAP);
const psize = new Float32Array(PCAP), pdrag = new Float32Array(PCAP);
const pspr = new Uint16Array(PCAP);
let pcount = 0;

// colour -> sprite index (registered once per colour, never per frame)
const dotImgs = [];
const dotIndex = new Map();
const ringImgs = [];
const ringSize = [];
const ringIndex = new Map();

export function dotId(color) {
  let i = dotIndex.get(color);
  if (i === undefined) {
    i = dotImgs.length;
    dotImgs.push(getSprite('dot', color, DOT_R).img);
    dotIndex.set(color, i);
  }
  return i;
}

export function ringId(color) {
  let i = ringIndex.get(color);
  if (i === undefined) {
    i = ringImgs.length;
    const s = getSprite('ring', color, RING_R);
    ringImgs.push(s.img);
    ringSize.push(s.size);
    ringIndex.set(color, i);
  }
  return i;
}

export function particleCount() { return pcount; }

export function clearParticles() { pcount = 0; rcount = 0; acount = 0; }

export function spawnParticle(x, y, vx, vy, life, size, drag, spr) {
  if (pcount >= PCAP) return;
  const i = pcount++;
  px[i] = x; py[i] = y; pvx[i] = vx; pvy[i] = vy;
  plife[i] = pmax[i] = life; psize[i] = size; pdrag[i] = drag; pspr[i] = spr;
}

// Radial burst. speeds in world units/s, life in s, size = glow radius in world units.
export function emitBurst(x, y, spr, n, spMin, spMax, lifeMin, lifeMax, szMin, szMax, drag) {
  const room = PCAP - pcount;
  if (n > room) n = room;
  for (let k = 0; k < n; k++) {
    const a = Math.random() * 6.2831853;
    const sp = spMin + Math.random() * (spMax - spMin);
    spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp,
      lifeMin + Math.random() * (lifeMax - lifeMin),
      szMin + Math.random() * (szMax - szMin), drag, spr);
  }
}

export function updateParticles(dt) {
  for (let i = pcount - 1; i >= 0; i--) {
    const l = plife[i] - dt;
    if (l <= 0) {
      const j = --pcount;
      if (i !== j) {
        px[i] = px[j]; py[i] = py[j]; pvx[i] = pvx[j]; pvy[i] = pvy[j];
        plife[i] = plife[j]; pmax[i] = pmax[j]; psize[i] = psize[j];
        pdrag[i] = pdrag[j]; pspr[i] = pspr[j];
      }
      continue;
    }
    plife[i] = l;
    let f = 1 - pdrag[i] * dt;
    if (f < 0) f = 0;
    pvx[i] *= f; pvy[i] *= f;
    px[i] += pvx[i] * dt; py[i] += pvy[i] * dt;
  }
  updateRings(dt);
  updateAfter(dt);
}

// view bounds in world units (set by caller each frame before render)
export function renderParticles(ctx, x0, y0, x1, y1) {
  if (pcount === 0) return;
  for (let i = 0; i < pcount; i++) {
    const x = px[i], y = py[i];
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const t = plife[i] / pmax[i];
    const s = psize[i] * (0.3 + 0.7 * t);
    ctx.globalAlpha = t < 0.5 ? t * 2 : 1;
    ctx.drawImage(dotImgs[pspr[i]], x - s, y - s, s * 2, s * 2);
  }
  ctx.globalAlpha = 1;
}

// ---- shockwave rings -------------------------------------------------------
const RCAP = 48;
const rx = new Float32Array(RCAP), ry = new Float32Array(RCAP);
const rr0 = new Float32Array(RCAP), rr1 = new Float32Array(RCAP);
const rlife = new Float32Array(RCAP), rmax = new Float32Array(RCAP);
const rspr = new Uint16Array(RCAP), ralpha = new Float32Array(RCAP);
const rfollow = new Uint8Array(RCAP);
let rcount = 0;

export function spawnRing(x, y, r0, r1, life, spr, alpha, follow) {
  if (rcount >= RCAP) return;
  const i = rcount++;
  rx[i] = x; ry[i] = y; rr0[i] = r0; rr1[i] = r1; rlife[i] = rmax[i] = life;
  rspr[i] = spr; ralpha[i] = alpha; rfollow[i] = follow ? 1 : 0;
}

function updateRings(dt) {
  for (let i = rcount - 1; i >= 0; i--) {
    rlife[i] -= dt;
    if (rlife[i] <= 0) {
      const j = --rcount;
      if (i !== j) {
        rx[i] = rx[j]; ry[i] = ry[j]; rr0[i] = rr0[j]; rr1[i] = rr1[j];
        rlife[i] = rlife[j]; rmax[i] = rmax[j]; rspr[i] = rspr[j];
        ralpha[i] = ralpha[j]; rfollow[i] = rfollow[j];
      }
    }
  }
}

export function renderRings(ctx, fx, fy) {
  for (let i = 0; i < rcount; i++) {
    const t = 1 - rlife[i] / rmax[i];
    const e = 1 - (1 - t) * (1 - t) * (1 - t);
    const r = rr0[i] + (rr1[i] - rr0[i]) * e;
    const k = r / RING_R;
    const sz = ringSize[rspr[i]] * k;
    const x = rfollow[i] ? fx : rx[i], y = rfollow[i] ? fy : ry[i];
    ctx.globalAlpha = ralpha[i] * (1 - t);
    ctx.drawImage(ringImgs[rspr[i]], x - sz / 2, y - sz / 2, sz, sz);
  }
  ctx.globalAlpha = 1;
}

// ---- afterimages (dash ghosts) ---------------------------------------------
const ACAP = 24;
const ax = new Float32Array(ACAP), ay = new Float32Array(ACAP);
const alife = new Float32Array(ACAP), amax = new Float32Array(ACAP);
const aspr = new Array(ACAP).fill(null);
let acount = 0;

export function spawnAfterimage(x, y, sprite, life) {
  if (!sprite || !sprite.img) return;
  let i;
  if (acount < ACAP) i = acount++;
  else i = 0;
  ax[i] = x; ay[i] = y; alife[i] = amax[i] = life; aspr[i] = sprite;
}

function updateAfter(dt) {
  for (let i = acount - 1; i >= 0; i--) {
    alife[i] -= dt;
    if (alife[i] <= 0) {
      const j = --acount;
      ax[i] = ax[j]; ay[i] = ay[j]; alife[i] = alife[j]; amax[i] = amax[j]; aspr[i] = aspr[j];
      aspr[j] = null;
    }
  }
}

export function renderAfterimages(ctx) {
  for (let i = 0; i < acount; i++) {
    const s = aspr[i];
    ctx.globalAlpha = 0.45 * (alife[i] / amax[i]);
    ctx.drawImage(s.img, ax[i] - s.half, ay[i] - s.half, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}
