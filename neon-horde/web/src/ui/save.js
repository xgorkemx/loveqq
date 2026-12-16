// Versioned save (localStorage). See PLAN.md §3 C.
// Schema v1: {v, gold, meta:{[id]:rank}, chars:{unlocked:[ids], selected},
//             settings:{sfx, music, vibration, showFps},
//             stats:{runs, wins, bestTime, totalKills, bestLevel},
//             ads:{removed, runsSinceInterstitial}}
// settings.sfx / settings.music are volumes 0..1 (0 = muted; truthy = on).
import { CONTENT } from '../content/index.js';

export const SAVE_KEY = 'neonhorde.save';
export const BACKUP_KEY = 'neonhorde.save.bak';
export const SAVE_VERSION = 1;

function eachValue(coll, fn) {
  if (!coll) return;
  if (Array.isArray(coll)) { for (let i = 0; i < coll.length; i++) fn(coll[i], coll[i] && coll[i].id); return; }
  for (const k in coll) fn(coll[k], (coll[k] && coll[k].id) || k);
}

/** Ids of characters that are free (unlockCost 0); first entry if none are free. */
function freeCharacters() {
  const out = [];
  let first = null;
  eachValue(CONTENT && CONTENT.characters, (c, id) => {
    if (!id) return;
    if (first === null) first = id;
    if (!c.unlockCost) out.push(id);
  });
  if (!out.length && first !== null) out.push(first);
  return out;
}

export function defaultSave() {
  const free = freeCharacters();
  const meta = {};
  eachValue(CONTENT && CONTENT.meta, (m, id) => { if (id) meta[id] = 0; });
  return {
    v: SAVE_VERSION,
    gold: 0,
    meta,
    chars: { unlocked: free.slice(), selected: free[0] || null },
    settings: { sfx: 1, music: 0.7, vibration: true, showFps: false },
    stats: { runs: 0, wins: 0, bestTime: 0, totalKills: 0, bestLevel: 0 },
    ads: { removed: false, runsSinceInterstitial: 0 },
  };
}

// migrations[n] upgrades a save of version n to version n+1 (mutates + returns).
const migrations = {
  // v0 = pre-release / unversioned saves. Accept a few plausible legacy shapes.
  0(s) {
    if (typeof s.coins === 'number' && typeof s.gold !== 'number') s.gold = s.coins;
    if (Array.isArray(s.unlocked) && !s.chars) s.chars = { unlocked: s.unlocked, selected: s.unlocked[0] };
    if (s.settings) {
      if (typeof s.settings.sfx === 'boolean') s.settings.sfx = s.settings.sfx ? 1 : 0;
      if (typeof s.settings.music === 'boolean') s.settings.music = s.settings.music ? 0.7 : 0;
    }
    delete s.coins; delete s.unlocked;
    s.v = 1;
    return s;
  },
};

function isPlainObject(o) { return o !== null && typeof o === 'object' && !Array.isArray(o); }

// Fill missing / wrongly-typed fields from defaults (recursively). Extra fields are kept.
function fill(target, def) {
  for (const k in def) {
    const dv = def[k];
    const tv = target[k];
    if (isPlainObject(dv)) {
      if (!isPlainObject(tv)) target[k] = JSON.parse(JSON.stringify(dv));
      else fill(tv, dv);
    } else if (Array.isArray(dv)) {
      if (!Array.isArray(tv)) target[k] = dv.slice();
    } else if (dv === null) {
      if (tv === undefined) target[k] = null;
    } else if (typeof tv !== typeof dv || (typeof dv === 'number' && !isFinite(tv))) {
      // booleans saved as numbers (or vice versa) are converted instead of reset
      if (typeof dv === 'boolean' && typeof tv === 'number') target[k] = tv !== 0;
      else if (typeof dv === 'number' && typeof tv === 'boolean') target[k] = tv ? 1 : 0;
      else target[k] = dv;
    }
  }
  return target;
}

export function migrate(raw) {
  const def = defaultSave();
  if (!isPlainObject(raw)) return def;
  let s = raw;
  let v = typeof s.v === 'number' && isFinite(s.v) ? Math.floor(s.v) : 0;
  while (v < SAVE_VERSION) {
    const m = migrations[v];
    if (m) s = m(s) || s;
    v++;
    s.v = v;
  }
  // v > SAVE_VERSION (future): keep as is, only fill missing fields.
  fill(s, def);

  // sanitize
  if (s.gold < 0) s.gold = 0;
  s.gold = Math.floor(s.gold);
  for (const k in s.meta) {
    const r = s.meta[k];
    s.meta[k] = typeof r === 'number' && isFinite(r) && r > 0 ? Math.floor(r) : 0;
  }
  const un = s.chars.unlocked.filter((id) => typeof id === 'string');
  const free = freeCharacters();
  for (let i = 0; i < free.length; i++) if (un.indexOf(free[i]) < 0) un.push(free[i]);
  s.chars.unlocked = un;
  if (un.indexOf(s.chars.selected) < 0) s.chars.selected = un[0] || null;
  const st = s.settings;
  if (typeof st.sfx === 'number') st.sfx = Math.max(0, Math.min(1, st.sfx));
  if (typeof st.music === 'number') st.music = Math.max(0, Math.min(1, st.music));
  if (s.ads.runsSinceInterstitial < 0) s.ads.runsSinceInterstitial = 0;
  return s;
}

function storage() {
  try { return window.localStorage || null; } catch (e) { return null; }
}

export function loadSave() {
  const ls = storage();
  if (!ls) return defaultSave();
  let text = null;
  try { text = ls.getItem(SAVE_KEY); } catch (e) { text = null; }
  if (text == null) {
    const s = defaultSave();
    writeSave(s);
    return s;
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    try { ls.setItem(BACKUP_KEY, text); } catch (e2) { /* ignore */ }
    const s = defaultSave();
    writeSave(s);
    return s;
  }
  if (!isPlainObject(raw)) {
    try { ls.setItem(BACKUP_KEY, text); } catch (e2) { /* ignore */ }
    raw = null;
  }
  const s = migrate(raw);
  writeSave(s);
  return s;
}

export function writeSave(save) {
  if (!save) return false;
  const ls = storage();
  if (!ls) return false;
  try {
    ls.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch (e) {
    // QuotaExceeded or storage disabled — game keeps running with in-memory save.
    if (typeof console !== 'undefined') console.warn('[save] write failed', e && e.name);
    return false;
  }
}
