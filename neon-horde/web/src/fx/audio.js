// Procedural audio (Agent D): WebAudio SFX + light synthwave music.
// No audio files. AudioContext is created lazily on the first user gesture.
//
// API: initAudio(G); playSfx(name, a) (optional direct trigger, same names as
// the bus events below); getAudioContext() (debug).
//
// Routing: voices -> sfxGain ┐
//          music -> musicFilter -> musicGain ┴-> master -> compressor -> destination
import { bus } from '../events.js';

const MAX_VOICES = 24;
const MUSIC_SCENES = { playing: 1, levelup: 1, chest: 1, paused: 1 };
const MENU_SCENES = { menu: 1, charselect: 1, shop: 1 };

let G = null;
let ctx = null;
let master = null, comp = null, sfxGain = null, musicGain = null, musicFilter = null;
let noiseBuf = null;
let hidden = false;
let sfxOn = true, musicOn = true, sfxVol = 1, musicVol = 1;
const voiceEnd = new Float64Array(MAX_VOICES);

// per-sound throttle
const lastT = Object.create(null);
function throttle(name, minGap) {
  const t = ctx.currentTime;
  const l = lastT[name];
  if (l !== undefined && t - l < minGap) return false;
  lastT[name] = t;
  return true;
}

export function getAudioContext() { return ctx; }

// ---------------------------------------------------------------------------
function readSettings() {
  const s = G && G.save && G.save.settings;
  sfxOn = true; musicOn = true; sfxVol = 1; musicVol = 1;
  if (s) {
    if (typeof s.sfx === 'number') { sfxVol = clamp01(s.sfx); sfxOn = sfxVol > 0; }
    else sfxOn = s.sfx !== false;
    if (typeof s.music === 'number') { musicVol = clamp01(s.music); musicOn = musicVol > 0; }
    else musicOn = s.music !== false;
    if (typeof s.sfxVolume === 'number') sfxVol = clamp01(s.sfxVolume);
    if (typeof s.musicVolume === 'number') musicVol = clamp01(s.musicVolume);
    if (typeof s.volume === 'number') { const v = clamp01(s.volume); sfxVol *= v; musicVol *= v; }
  }
  applyGains();
}
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

function applyGains() {
  if (!ctx) return;
  const t = ctx.currentTime;
  sfxGain.gain.setTargetAtTime(sfxOn ? 0.9 * sfxVol : 0, t, 0.03);
  updateMusicMix();
}

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { return null; } }
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 10;
  comp.ratio.value = 5;
  comp.attack.value = 0.004;
  comp.release.value = 0.18;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(comp);
  sfxGain = ctx.createGain();
  sfxGain.connect(master);
  musicFilter = ctx.createBiquadFilter();
  musicFilter.type = 'lowpass';
  musicFilter.frequency.value = 16000;
  musicFilter.Q.value = 0.7;
  musicGain = ctx.createGain();
  musicGain.gain.value = 0;
  musicFilter.connect(musicGain);
  musicGain.connect(master);
  // 1 s white noise, created once
  const len = ctx.sampleRate;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  readSettings();
  startScheduler();
  return ctx;
}

function unlock() {
  if (!ensureCtx()) return;
  if (ctx.state !== 'running' && !hidden && G.scene !== 'paused') {
    const p = ctx.resume();
    if (p && p.catch) p.catch(noop);
  }
  if (!unlocked) {
    unlocked = true;
    // iOS/WebView: play a 1-sample silent buffer inside the gesture
    const b = ctx.createBufferSource();
    b.buffer = ctx.createBuffer(1, 1, 22050);
    b.connect(ctx.destination);
    b.start(0);
  }
}
let unlocked = false;
function noop() {}

// ---- voices ----------------------------------------------------------------
function claimVoice(dur, prio) {
  const now = ctx.currentTime;
  let best = -1, bestEnd = Infinity;
  for (let i = 0; i < MAX_VOICES; i++) {
    if (voiceEnd[i] <= now) { voiceEnd[i] = now + dur; return true; }
    if (voiceEnd[i] < bestEnd) { bestEnd = voiceEnd[i]; best = i; }
  }
  if (prio && best >= 0) { voiceEnd[best] = now + dur; return true; }
  return false;
}

function canPlay() {
  return ctx && sfxOn && ctx.state === 'running';
}

// oscillator tone with exp envelope and freq glide
function tone(type, f0, f1, dur, vol, delay, attack, prio, dest) {
  if (!delay) delay = 0;
  if (!claimVoice(dur + delay, prio)) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const a = attack || 0.004;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(dest || sfxGain);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// filtered noise burst with filter sweep
function noise(dur, vol, ftype, f0, f1, q, delay, attack, prio) {
  if (!claimVoice(dur + (delay || 0), prio)) return;
  const t = ctx.currentTime + (delay || 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = ftype;
  f.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  f.Q.value = q || 1;
  const g = ctx.createGain();
  const a = attack || 0.003;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(sfxGain);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

function rnd(a, b) { return a + Math.random() * (b - a); }

// ---- weapon timbres --------------------------------------------------------
const lastFire = Object.create(null);
let evoBase = null; // evolved weapon id -> base weapon id (built once)
function buildEvoMap() {
  evoBase = Object.create(null);
  const ev = G && G.content && G.content.evolutions;
  if (!ev) return;
  const list = Array.isArray(ev) ? ev : Object.values(ev);
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e || typeof e !== 'object') continue;
    const base = e.weapon || e.base || e.from;
    const res = e.result || e.into || e.evolved || e.to || e.id;
    if (typeof base === 'string' && typeof res === 'string') evoBase[res] = base;
  }
  const ws = G.content.weapons;
  if (ws) {
    for (const k in ws) {
      const w = ws[k];
      if (w && typeof w === 'object') {
        const b = w.evolvedFrom || w.base || w.evolvesFrom;
        if (typeof b === 'string') evoBase[k] = b;
      }
    }
  }
}

function weaponSound(id) {
  if (!evoBase) buildEvoMap();
  let base = id, evolved = false;
  if (evoBase[id]) { base = evoBase[id]; evolved = true; }
  const now = ctx.currentTime;
  const lf = lastFire[id];
  if (lf !== undefined && now - lf < (base === 'aura' ? 0.35 : 0.07)) return;
  lastFire[id] = now;
  const p = evolved ? 0.75 : 1; // evolved weapons: lower, fatter
  const v = evolved ? 1.25 : 1;
  switch (base) {
    case 'bolt':
      tone('square', 1300 * p * rnd(0.95, 1.05), 260 * p, 0.09, 0.07 * v);
      if (evolved) tone('sawtooth', 700, 120, 0.12, 0.05);
      break;
    case 'orbit':
      tone('sine', 380 * p, 620 * p, 0.16, 0.06 * v, 0, 0.03);
      break;
    case 'nova':
      tone('sine', 190 * p, 50, 0.32, 0.2 * v);
      noise(0.3, 0.1 * v, 'lowpass', 1600, 200, 1);
      break;
    case 'chain':
      noise(0.12, 0.09 * v, 'bandpass', 4200, 1600, 3);
      tone('sawtooth', 1500 * p, 180, 0.08, 0.05 * v);
      break;
    case 'laser':
      tone('sawtooth', 1800 * p, 900 * p, 0.22, 0.05 * v, 0, 0.01);
      tone('square', 905 * p, 450 * p, 0.22, 0.03 * v, 0, 0.01);
      break;
    case 'boomerang':
      tone('triangle', 420 * p, 840 * p, 0.12, 0.08 * v);
      tone('triangle', 840 * p, 420 * p, 0.12, 0.06 * v, 0.1);
      break;
    case 'mine':
      tone('square', 1500 * p, 1500 * p, 0.04, 0.05 * v);
      tone('square', 1000 * p, 1000 * p, 0.04, 0.04 * v, 0.05);
      break;
    case 'aura':
      tone('sine', 140 * p, 220 * p, 0.3, 0.06 * v, 0, 0.08);
      break;
    default:
      tone('square', 900 * rnd(0.9, 1.1), 300, 0.08, 0.06);
      break;
  }
}

// ---- sfx -------------------------------------------------------------------
let gemStreak = 0, gemLastT = -10;
const N_LEVELUP = [523.25, 659.25, 783.99, 1046.5];
const N_CHEST = [659.25, 783.99, 987.77, 1318.5, 1567.98];
const N_EVOLVE = [261.63, 329.63, 392, 493.88, 523.25];
const N_WIN = [523.25, 659.25, 783.99, 1046.5, 1318.5];
const N_LOSE = [392, 349.23, 311.13, 261.63];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];

export function playSfx(name, a) {
  if (!canPlay()) return;
  switch (name) {
    case 'weapon:fire': weaponSound(a); break;
    case 'enemy:hit':
      if (!throttle(name, 0.05)) return;
      tone('square', rnd(1800, 2400), 900, 0.025, 0.025);
      break;
    case 'enemy:die': {
      const big = a && (a.elite || a.boss);
      if (!throttle(big ? 'edie2' : name, big ? 0.05 : 0.035)) return;
      if (big) {
        noise(0.35, 0.2, 'lowpass', 2400, 120, 1);
        tone('sine', 220, 50, 0.3, 0.18);
      } else {
        tone('triangle', rnd(500, 700), 90, 0.09, 0.09);
        noise(0.07, 0.05, 'highpass', 3000, 1200, 1);
      }
      break;
    }
    case 'player:hurt':
      if (!throttle(name, 0.14)) return;
      tone('sawtooth', 220, 70, 0.2, 0.16, 0, 0.003, true);
      noise(0.16, 0.14, 'lowpass', 1800, 300, 1, 0, 0.002, true);
      break;
    case 'player:dash':
      if (!throttle(name, 0.08)) return;
      noise(0.24, 0.16, 'bandpass', 600, 4200, 2.5, 0, 0.03, true);
      break;
    case 'player:super':
      noise(0.7, 0.22, 'bandpass', 300, 6000, 1.5, 0, 0.05, true);
      tone('sawtooth', 110, 880, 0.45, 0.12, 0, 0.02, true);
      tone('sine', 160, 40, 0.8, 0.35, 0.35, 0.005, true);
      noise(0.8, 0.25, 'lowpass', 3000, 100, 1, 0.35, 0.004, true);
      break;
    case 'player:levelup': {
      const n = N_LEVELUP;
      for (let i = 0; i < 4; i++) {
        tone('square', n[i], n[i], 0.16, 0.06, i * 0.07, 0.005, true);
        tone('triangle', n[i] * 2, n[i] * 2, 0.2, 0.04, i * 0.07, 0.005, true);
      }
      break;
    }
    case 'gem:pickup': {
      if (!throttle(name, 0.035)) return;
      const t = ctx.currentTime;
      gemStreak = t - gemLastT < 0.4 ? gemStreak + 1 : 0;
      gemLastT = t;
      const semi = PENTA[gemStreak < PENTA.length ? gemStreak : PENTA.length - 1];
      const f = 880 * Math.pow(2, semi / 12);
      tone('sine', f, f * 1.02, 0.07, 0.07);
      tone('triangle', f * 2, f * 2, 0.04, 0.025);
      break;
    }
    case 'gold:pickup':
      if (!throttle(name, 0.06)) return;
      tone('square', 987.77, 987.77, 0.06, 0.05);
      tone('square', 1318.5, 1318.5, 0.18, 0.05, 0.06);
      break;
    case 'heal:pickup':
      tone('sine', 440, 660, 0.3, 0.1, 0, 0.02, true);
      tone('sine', 554, 830, 0.3, 0.08, 0.06, 0.02, true);
      tone('sine', 660, 990, 0.35, 0.07, 0.12, 0.02, true);
      break;
    case 'chest:open': {
      noise(0.15, 0.12, 'lowpass', 900, 200, 1, 0, 0.005, true);
      const n = N_CHEST;
      for (let i = 0; i < 5; i++) tone('triangle', n[i], n[i], 0.35, 0.07, 0.1 + i * 0.06, 0.005, true);
      break;
    }
    case 'evolve': {
      const n = N_EVOLVE;
      for (let i = 0; i < 5; i++) {
        tone('sawtooth', n[i], n[i] * 1.003, 1.1, 0.05, 0, 0.04, true);
        tone('square', n[i] * 2, n[i] * 2, 0.25, 0.03, 0.08 * i, 0.005, true);
      }
      noise(1.0, 0.12, 'bandpass', 1000, 8000, 2, 0, 0.1, true);
      break;
    }
    case 'boss:spawn':
      for (let i = 0; i < 3; i++) {
        tone('square', 440, 440, 0.18, 0.08, i * 0.4, 0.005, true);
        tone('square', 330, 330, 0.18, 0.08, i * 0.4 + 0.2, 0.005, true);
      }
      tone('sawtooth', 55, 40, 1.4, 0.2, 0, 0.2, true);
      noise(1.4, 0.15, 'lowpass', 200, 80, 2, 0, 0.3, true);
      break;
    case 'boss:die':
      noise(1.4, 0.35, 'lowpass', 5000, 60, 0.8, 0, 0.004, true);
      tone('sine', 140, 30, 1.2, 0.4, 0, 0.004, true);
      tone('sawtooth', 600, 60, 0.9, 0.1, 0.05, 0.004, true);
      break;
    case 'player:die':
      tone('sawtooth', 440, 55, 1.1, 0.15, 0, 0.005, true);
      tone('square', 330, 41, 1.2, 0.08, 0.05, 0.005, true);
      noise(0.9, 0.22, 'lowpass', 3000, 80, 1, 0, 0.004, true);
      break;
    case 'ui:click':
      if (!throttle(name, 0.04)) return;
      tone('square', 1200, 1600, 0.035, 0.05, 0, 0.002, true);
      break;
    case 'run:end':
      if (a) {
        const n = N_WIN;
        for (let i = 0; i < 5; i++) tone('square', n[i], n[i], i === 4 ? 0.8 : 0.18, 0.07, i * 0.13, 0.005, true);
        tone('sawtooth', 261.63, 261.63, 1.4, 0.05, 0.5, 0.05, true);
      } else {
        const n = N_LOSE;
        for (let i = 0; i < 4; i++) tone('triangle', n[i], n[i] * 0.99, i === 3 ? 0.9 : 0.25, 0.1, i * 0.22, 0.01, true);
      }
      break;
    default: break;
  }
}

// ---- music -----------------------------------------------------------------
// 16th-note step sequencer, lookahead scheduler (setInterval 25 ms).
const BPM = 104;
const STEP = 60 / BPM / 4;
// i - VI - III - VII in A minor: Am F C G (root midi notes)
const PROG_ROOT = [45, 41, 48, 43];
const PROG_THIRD = [3, 4, 4, 4]; // minor/major third
const ARP = [0, 7, 12, 7, 3, 12, 15, 12]; // relative pattern (3 replaced by chord third)
let musicMode = 0; // 0 off, 1 menu pad, 2 game
let step = 0;
let nextTime = 0;
let timer = 0;
let bossAlive = 0;

function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

function startScheduler() {
  if (timer) return;
  timer = setInterval(schedule, 25);
}

function schedule() {
  if (!ctx || ctx.state !== 'running' || musicMode === 0 || !musicOn) {
    if (ctx) nextTime = ctx.currentTime + 0.05;
    return;
  }
  const ahead = ctx.currentTime + 0.12;
  if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.02; // resync after stall
  while (nextTime < ahead) {
    if (musicMode === 2) gameStep(step, nextTime);
    else menuStep(step, nextTime);
    step = (step + 1) & 255;
    nextTime += STEP;
  }
}

function mnote(type, freq, t, dur, vol, attack, release) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.setValueAtTime(vol, t + Math.max(attack, dur - release));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(musicFilter);
  o.start(t);
  o.stop(t + dur + 0.02);
  return o;
}

function mkick(t, vol) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(130, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.14);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g); g.connect(musicFilter);
  o.start(t); o.stop(t + 0.22);
}

function mhat(t, vol, dur) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 7000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(musicFilter);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.01);
}

function gameStep(s, t) {
  const bar = (s >> 4) & 3;
  const sub = s & 15;
  const root = PROG_ROOT[bar];
  const third = PROG_THIRD[bar];
  const boss = bossAlive > 0;
  // bass: 8ths, octave pump on offbeats
  if ((sub & 1) === 0) {
    const n = root - 12 + ((sub & 2) ? 12 : 0);
    mnote('sawtooth', midi(n), t, STEP * 1.8, boss ? 0.085 : 0.07, 0.005, 0.05);
  }
  // arp: 16ths (8ths when calm)
  if (boss || (sub & 1) === 0) {
    let rel = ARP[sub & 7];
    if (rel === 3) rel = third; else if (rel === 15) rel = 12 + third;
    const oct = boss && (sub & 8) ? 12 : 0;
    mnote('square', midi(root + 12 + rel + oct), t, STEP * 0.9, 0.022, 0.003, 0.04);
  }
  // pad on bar start
  if (sub === 0) {
    mnote('triangle', midi(root + 12), t, STEP * 15, 0.025, 0.25, 0.4);
    mnote('triangle', midi(root + 12 + third), t, STEP * 15, 0.02, 0.25, 0.4);
    mnote('triangle', midi(root + 19), t, STEP * 15, 0.02, 0.25, 0.4);
  }
  // drums
  if ((sub & 3) === 0 && (boss || sub === 0 || sub === 8)) mkick(t, boss ? 0.32 : 0.26);
  if ((sub & 3) === 2) mhat(t, 0.035, 0.05);
  if (boss && (sub & 1) === 1) mhat(t, 0.015, 0.03);
}

function menuStep(s, t) {
  // slow, calm pad: chord every bar (16 steps), a soft high bell on beat 3
  const bar = (s >> 4) & 3;
  const sub = s & 15;
  const root = PROG_ROOT[bar];
  const third = PROG_THIRD[bar];
  if (sub === 0) {
    const d = STEP * 17;
    mnote('triangle', midi(root), t, d, 0.04, 0.8, 0.9);
    mnote('sine', midi(root + 12 + third), t, d, 0.03, 0.9, 0.9);
    mnote('sine', midi(root + 19), t, d, 0.028, 1.0, 0.9);
  }
  if (sub === 8 || sub === 14) mnote('sine', midi(root + 24 + (sub === 8 ? 7 : third)), t, STEP * 6, 0.016, 0.01, 0.5);
}

function updateMusicMix() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const scene = G ? G.scene : 'boot';
  let mode = 0;
  if (MUSIC_SCENES[scene] === 1) mode = 2;
  else if (MENU_SCENES[scene] === 1) mode = 1;
  if (mode !== musicMode) {
    musicMode = mode;
    step = 0;
    nextTime = t + 0.08;
  }
  let vol = 0;
  if (musicOn && mode !== 0) vol = (mode === 1 ? 0.7 : 0.6) * musicVol;
  let cutoff = 16000;
  if (scene === 'paused' || scene === 'levelup' || scene === 'chest') { cutoff = 650; vol *= 0.6; }
  else if (mode === 1) cutoff = 3500;
  else if (bossAlive > 0) cutoff = 16000;
  else cutoff = 7000;
  musicGain.gain.setTargetAtTime(vol, t, 0.15);
  musicFilter.frequency.setTargetAtTime(cutoff, t, 0.12);
}

// ---- wiring ----------------------------------------------------------------
function on(name) { bus.on(name, (a) => playSfx(name, a)); }

export function initAudio(g) {
  G = g;
  const opts = { passive: true, capture: true };
  window.addEventListener('pointerdown', unlock, opts);
  window.addEventListener('touchend', unlock, opts);
  window.addEventListener('keydown', unlock, opts);

  const names = ['weapon:fire', 'enemy:hit', 'enemy:die', 'player:hurt', 'player:dash', 'player:super',
    'player:levelup', 'gem:pickup', 'gold:pickup', 'heal:pickup', 'chest:open', 'evolve',
    'boss:spawn', 'boss:die', 'player:die', 'ui:click', 'run:end'];
  for (let i = 0; i < names.length; i++) on(names[i]);

  bus.on('run:start', () => { bossAlive = 0; gemStreak = 0; updateMusicMix(); });
  bus.on('boss:spawn', () => { bossAlive++; updateMusicMix(); });
  bus.on('boss:die', () => { if (bossAlive > 0) bossAlive--; updateMusicMix(); });
  bus.on('scene', (scene) => {
    readSettings();
    if (ctx && !hidden && scene !== 'paused' && ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && p.catch) p.catch(noop);
    }
    if (scene === 'menu') bossAlive = 0;
  });
  bus.on('settings:changed', readSettings);
  bus.on('app:pause', () => {
    hidden = true;
    if (ctx && ctx.state === 'running') { const p = ctx.suspend(); if (p && p.catch) p.catch(noop); }
  });
  bus.on('app:resume', () => {
    hidden = false;
    if (!ctx || !G) return;
    const s = G.scene;
    if (s !== 'paused') { const p = ctx.resume(); if (p && p.catch) p.catch(noop); }
  });
}
