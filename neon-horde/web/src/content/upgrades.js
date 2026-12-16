// Level-up cards, chests, evolutions, run reward.
// Only imports data-free modules (events.js) so state.js can import it without
// pulling core/fx; behavior state for weapon instances is created lazily by
// weaponSystem.js (w.inited === false until the first update).
import { bus } from '../events.js';

// ---- XP curve -----------------------------------------------------------------
// XP needed to go from `level` to `level + 1`. 5 at L1; ~6.6k cumulative to L50,
// ~10k to L60.
export function xpForLevel(level) {
  const k = level > 1 ? level - 1 : 0;
  return Math.round(5 + 3.2 * k + 0.06 * k * k);
}

// ---- weapon / passive instances -----------------------------------------------------
function findWeapon(run, id) {
  const ws = run.weapons;
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (w.id === id || w.baseId === id) return w;
  }
  return null;
}

function findPassive(run, id) {
  const ps = run.passives;
  for (let i = 0; i < ps.length; i++) if (ps[i].id === id) return ps[i];
  return null;
}

function makeWeapon(def, evolved, baseId) {
  return {
    id: def.id,
    baseId: baseId,
    level: 1,
    def: def,
    st: evolved ? def.stats : def.levels[0],
    evolved: evolved,
    t: 0.35,          // first fire shortly after acquiring
    lastFire: -1,
    inited: false,    // behavior state allocated by weaponSystem on first update
  };
}

// Adds weapon `id` (base weapon or evolution id). Returns the instance.
export function addWeapon(G, id) {
  const run = G.run;
  const C = G.content;
  const existing = findWeapon(run, id);
  if (existing) return existing;
  let w = null;
  if (C.weapons[id]) w = makeWeapon(C.weapons[id], false, id);
  else if (C.evolutions[id]) {
    const evo = C.evolutions[id];
    w = makeWeapon(evo, true, evo.from);
    if (run.evolutions.indexOf(id) < 0) run.evolutions.push(id);
  }
  if (!w) return null;
  run.weapons.push(w);
  return w;
}

function levelWeapon(w) {
  if (w.evolved || w.level >= w.def.maxLevel) return false;
  w.level++;
  w.st = w.def.levels[w.level - 1];
  return true;
}

function addPassive(G, id) {
  const run = G.run;
  const def = G.content.passives[id];
  if (!def) return null;
  let p = findPassive(run, id);
  if (p) { if (p.level < def.maxLevel) p.level++; return p; }
  p = { id, level: 1, def };
  run.passives.push(p);
  return p;
}

// ---- level-up cards ----------------------------------------------------------------
const MAX_CAND = 48;
const cand = [];
for (let i = 0; i < MAX_CAND; i++) cand.push({ kind: '', id: '', level: 0, isNew: false, w: 0 });
let nCand = 0;

const cards = [];
for (let i = 0; i < 3; i++) cards.push({ kind: '', id: '', level: 0, isNew: false, name: '', desc: '', icon: null, amount: 0 });

const W_WEAPON_UP = 1.3, W_WEAPON_NEW = 1.0, W_PASSIVE_UP = 1.0, W_PASSIVE_NEW = 0.9, W_EVO_HINT = 1.6;
const ICON_GOLD = { shape: 'coin', color: '#ffd84a' };
const ICON_HEAL = { shape: 'heart', color: '#ff4d6d' };

function pushCand(kind, id, level, isNew, w) {
  if (nCand >= MAX_CAND) return;
  const c = cand[nCand++];
  c.kind = kind; c.id = id; c.level = level; c.isNew = isNew; c.w = w;
}

// Is passive `pid` the evolution partner of a weapon the player owns?
function isEvoPartner(run, pid) {
  const ws = run.weapons;
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (!w.evolved && w.def.evolvesWith === pid) return true;
  }
  return false;
}

function fillCard(card, C, c) {
  card.kind = c.kind; card.id = c.id; card.level = c.level; card.isNew = c.isNew; card.amount = 0;
  const def = c.kind === 'weapon' ? C.weapons[c.id] : C.passives[c.id];
  card.name = def.name;
  card.icon = def.icon;
  if (c.kind === 'weapon') card.desc = def.levels[c.level - 1].desc;
  else card.desc = def.levelDesc[c.level - 1];
}

function fillFiller(card, G, kind) {
  const eco = G.content.economy;
  card.kind = kind; card.level = 0; card.isNew = false;
  if (kind === 'gold') {
    card.id = 'gold'; card.name = 'Altın Kesesi'; card.icon = ICON_GOLD;
    card.amount = eco.levelUpGold;
    card.desc = '+' + eco.levelUpGold + ' altın.';
  } else {
    card.id = 'heal'; card.name = 'Enerji Hücresi'; card.icon = ICON_HEAL;
    card.amount = eco.levelUpHealPct;
    card.desc = 'Canının %' + Math.round(eco.levelUpHealPct * 100) + "'unu yeniler.";
  }
}

export function rollLevelUpChoices(G) {
  const run = G.run;
  const C = G.content;
  nCand = 0;

  // Owned weapons → level up.
  const ws = run.weapons;
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (!w.evolved && w.level < w.def.maxLevel) pushCand('weapon', w.id, w.level + 1, false, W_WEAPON_UP);
  }
  // New weapons.
  if (ws.length < run.maxWeapons) {
    for (const id in C.weapons) if (!findWeapon(run, id)) pushCand('weapon', id, 1, true, W_WEAPON_NEW);
  }
  // Passives.
  const ps = run.passives;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (p.level < p.def.maxLevel) pushCand('passive', p.id, p.level + 1, false, W_PASSIVE_UP);
  }
  if (ps.length < run.maxPassives) {
    for (const id in C.passives) {
      if (findPassive(run, id)) continue;
      pushCand('passive', id, 1, true, isEvoPartner(run, id) ? W_PASSIVE_NEW * W_EVO_HINT : W_PASSIVE_NEW);
    }
  }

  const out = run.choices;
  out.length = 0;
  for (let k = 0; k < 3 && nCand > 0; k++) {
    let total = 0;
    for (let i = 0; i < nCand; i++) total += cand[i].w;
    let r = Math.random() * total;
    let pick = nCand - 1;
    for (let i = 0; i < nCand; i++) { r -= cand[i].w; if (r <= 0) { pick = i; break; } }
    fillCard(cards[k], C, cand[pick]);
    out.push(cards[k]);
    // remove picked (swap with last; candidate objects are reused)
    const tmp = cand[pick]; cand[pick] = cand[nCand - 1]; cand[nCand - 1] = tmp;
    nCand--;
  }
  // Fillers when nothing (or too little) is left.
  if (out.length < 3) { fillFiller(cards[out.length], G, 'gold'); out.push(cards[out.length]); }
  if (out.length < 3) { fillFiller(cards[out.length], G, 'heal'); out.push(cards[out.length]); }
  return out;
}

export function applyChoice(G, choice) {
  const run = G.run;
  switch (choice.kind) {
    case 'weapon': {
      const w = findWeapon(run, choice.id);
      if (w) levelWeapon(w);
      else addWeapon(G, choice.id);
      break;
    }
    case 'passive':
      addPassive(G, choice.id);
      break;
    case 'gold':
      run.gold += choice.amount || G.content.economy.levelUpGold;
      break;
    case 'heal': {
      const p = G.player;
      if (p) {
        p.hp += p.maxHp * (choice.amount || G.content.economy.levelUpHealPct);
        if (p.hp > p.maxHp) p.hp = p.maxHp;
      }
      break;
    }
  }
}

// ---- chests ------------------------------------------------------------------------
const chestResult = { kind: '', id: '', level: 0, isNew: false, name: '', desc: '', icon: null, amount: 0 };

function evolveWeapon(G, w) {
  const C = G.content;
  const evo = C.evolutions[w.def.evolution];
  if (!evo) return null;
  const run = G.run;
  const nw = makeWeapon(evo, true, w.id);
  const idx = run.weapons.indexOf(w);
  run.weapons[idx] = nw;
  if (run.evolutions.indexOf(evo.id) < 0) run.evolutions.push(evo.id);
  bus.emit('evolve', evo.id);
  return evo;
}

export function openChest(G) {
  const run = G.run;
  const C = G.content;
  const R = chestResult;
  R.level = 0; R.isNew = false; R.amount = 0;

  // 1) Evolution: max-level weapon + its partner passive owned.
  const ws = run.weapons;
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (w.evolved || w.level < w.def.maxLevel || !w.def.evolution) continue;
    if (!findPassive(run, w.def.evolvesWith)) continue;
    const evo = evolveWeapon(G, w);
    if (!evo) continue;
    R.kind = 'evolution'; R.id = evo.id; R.name = evo.name; R.desc = evo.desc; R.icon = evo.icon; R.level = 1;
    return R;
  }

  // 2) Upgrade a random upgradable weapon / passive.
  nCand = 0;
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (!w.evolved && w.level < w.def.maxLevel) pushCand('weapon', w.id, w.level + 1, false, 1);
  }
  const ps = run.passives;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (p.level < p.def.maxLevel) pushCand('passive', p.id, p.level + 1, false, 1);
  }
  if (nCand > 0) {
    const c = cand[(Math.random() * nCand) | 0];
    fillCard(R, C, c);
    R.kind = 'upgrade';
    if (c.kind === 'weapon') levelWeapon(findWeapon(run, c.id));
    else addPassive(G, c.id);
    return R;
  }

  // 3) Gold.
  const eco = C.economy;
  const amount = Math.round(eco.chestGoldMin + Math.random() * (eco.chestGoldMax - eco.chestGoldMin));
  run.gold += amount;
  R.kind = 'gold'; R.id = 'gold'; R.name = 'Altın Sandığı'; R.icon = ICON_GOLD; R.amount = amount;
  R.desc = '+' + amount + ' altın.';
  return R;
}

// ---- reward ------------------------------------------------------------------------
export function runRewardGold(G) {
  const run = G.run;
  if (!run) return 0;
  const eco = G.content.economy;
  const greed = G.player && G.player.stats ? G.player.stats.greed : 1;
  // Collected coins already include greed (core/world.js collectGold).
  let bonus = run.kills * eco.goldPerKill + (G.time / 60) * eco.goldPerMinute;
  if (run.victory) bonus += eco.victoryBonus;
  return Math.max(0, Math.floor(run.gold + bonus * greed));
}
