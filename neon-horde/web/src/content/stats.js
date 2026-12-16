// computePlayerStats(G): character base × passives × permanent (meta) ranks,
// written in place into G.player.stats. Called on run start / level-up / chest
// (not per frame), but still allocation-free.

const DEFAULTS = {
  might: 1, cooldown: 1, area: 1, projSpeed: 1, moveSpeed: 150, magnet: 60,
  maxHp: 100, regen: 0, armor: 0, amount: 0, duration: 1, luck: 1, greed: 1, xpMult: 1,
};
const KEYS = Object.keys(DEFAULTS);
const COOLDOWN_FLOOR = 0.4;

const bonus = {};
for (let i = 0; i < KEYS.length; i++) bonus[KEYS[i]] = 0;

function baseOf(base, k) {
  return base && typeof base[k] === 'number' ? base[k] : DEFAULTS[k];
}

export function computePlayerStats(G) {
  const p = G.player;
  if (!p) return null;
  if (!p.stats) p.stats = Object.assign({}, DEFAULTS); // createPlayer normally preallocates
  const s = p.stats;
  const C = G.content;
  const charDef = p.charDef || (G.run && C.characters[G.run.charId]) || null;
  const base = charDef && charDef.base;

  for (let i = 0; i < KEYS.length; i++) bonus[KEYS[i]] = 0;

  // Passives.
  const run = G.run;
  if (run) {
    const ps = run.passives;
    for (let i = 0; i < ps.length; i++) {
      const pa = ps[i];
      const def = pa.def || C.passives[pa.id];
      if (!def || !(def.stat in bonus)) continue;
      bonus[def.stat] += def.perLevel * pa.level;
    }
  }

  // Permanent upgrades (G.save.meta[id] = rank; missing → 0).
  const saveMeta = G.save && G.save.meta;
  if (saveMeta) {
    const M = C.meta;
    for (const id in M) {
      const m = M[id];
      let rank = saveMeta[id] | 0;
      if (rank <= 0 || !(m.stat in bonus)) continue;
      if (rank > m.maxRank) rank = m.maxRank;
      bonus[m.stat] += m.perRank * rank;
    }
  }

  s.might = baseOf(base, 'might') * (1 + bonus.might);
  let cd = baseOf(base, 'cooldown') * (1 - bonus.cooldown);
  s.cooldown = cd < COOLDOWN_FLOOR ? COOLDOWN_FLOOR : cd;
  s.area = baseOf(base, 'area') * (1 + bonus.area);
  s.projSpeed = baseOf(base, 'projSpeed') * (1 + bonus.projSpeed);
  s.duration = baseOf(base, 'duration') * (1 + bonus.duration);
  s.luck = baseOf(base, 'luck') * (1 + bonus.luck);
  s.greed = baseOf(base, 'greed') * (1 + bonus.greed);
  s.xpMult = baseOf(base, 'xpMult') * (1 + bonus.xpMult);
  s.moveSpeed = baseOf(base, 'moveSpeed') * (1 + bonus.moveSpeed);
  s.magnet = baseOf(base, 'magnet') * (1 + bonus.magnet);
  s.maxHp = Math.round(baseOf(base, 'maxHp') + bonus.maxHp);
  s.regen = baseOf(base, 'regen') + bonus.regen;
  s.armor = baseOf(base, 'armor') + bonus.armor;
  s.amount = Math.round(baseOf(base, 'amount') + bonus.amount);

  // Max HP: gaining max hp also grants that hp (no full heal); clamp on loss.
  const oldMax = p.maxHp > 0 ? p.maxHp : s.maxHp;
  if (s.maxHp !== oldMax) {
    const diff = s.maxHp - oldMax;
    p.maxHp = s.maxHp;
    if (diff > 0 && p.alive !== false) p.hp += diff;
  } else {
    p.maxHp = s.maxHp;
  }
  if (p.hp > p.maxHp) p.hp = p.maxHp;
  return s;
}
