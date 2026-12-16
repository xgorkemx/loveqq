// Permanent shop upgrades + economy — pure data (PLAN §7).
// Each rank adds `perRank` to the same stat bonus the passives use (stats.js);
// for 'cooldown' it is a reduction. costs.length === maxRank.

export const meta = {
  might: {
    id: 'might', name: 'Güç', desc: 'Kademe başına +%5 hasar.', icon: { shape: 'star', color: '#ff5577' },
    maxRank: 5, costs: [100, 200, 400, 700, 1100], stat: 'might', perRank: 0.05,
  },
  armor: {
    id: 'armor', name: 'Zırh', desc: 'Kademe başına alınan hasar -1.', icon: { shape: 'hex', color: '#8fa3ff' },
    maxRank: 3, costs: [200, 500, 1000], stat: 'armor', perRank: 1,
  },
  maxHp: {
    id: 'maxHp', name: 'Dayanıklılık', desc: 'Kademe başına +10 azami can.', icon: { shape: 'heart', color: '#ff3b3b' },
    maxRank: 5, costs: [80, 160, 320, 560, 900], stat: 'maxHp', perRank: 10,
  },
  regen: {
    id: 'regen', name: 'Yenilenme', desc: 'Kademe başına saniyede +0.1 can.', icon: { shape: 'cross', color: '#7dff5c' },
    maxRank: 5, costs: [150, 300, 550, 850, 1300], stat: 'regen', perRank: 0.1,
  },
  moveSpeed: {
    id: 'moveSpeed', name: 'Çeviklik', desc: 'Kademe başına +%3 hareket hızı.', icon: { shape: 'diamond', color: '#ffe600' },
    maxRank: 4, costs: [120, 260, 480, 800], stat: 'moveSpeed', perRank: 0.03,
  },
  magnet: {
    id: 'magnet', name: 'Çekim', desc: 'Kademe başına +%12 toplama menzili.', icon: { shape: 'gem', color: '#7dfcff' },
    maxRank: 4, costs: [80, 180, 340, 600], stat: 'magnet', perRank: 0.12,
  },
  cooldown: {
    id: 'cooldown', name: 'Soğutma', desc: 'Kademe başına -%2.5 bekleme süresi.', icon: { shape: 'cross', color: '#00f0ff' },
    maxRank: 4, costs: [250, 550, 950, 1500], stat: 'cooldown', perRank: 0.025,
  },
  area: {
    id: 'area', name: 'Menzil', desc: 'Kademe başına +%4 etki alanı.', icon: { shape: 'ring', color: '#b66bff' },
    maxRank: 3, costs: [200, 450, 850], stat: 'area', perRank: 0.04,
  },
  growth: {
    id: 'growth', name: 'Gelişim', desc: 'Kademe başına +%5 tecrübe.', icon: { shape: 'gem', color: '#39ff88' },
    maxRank: 5, costs: [150, 300, 500, 800, 1200], stat: 'xpMult', perRank: 0.05,
  },
  greed: {
    id: 'greed', name: 'Açgözlülük', desc: 'Kademe başına +%10 altın.', icon: { shape: 'coin', color: '#ffd84a' },
    maxRank: 5, costs: [100, 220, 400, 650, 1000], stat: 'greed', perRank: 0.1,
  },
  luck: {
    id: 'luck', name: 'Şans', desc: 'Kademe başına +%8 şans (kritik ve ganimet).', icon: { shape: 'star', color: '#39ff14' },
    maxRank: 3, costs: [300, 650, 1100], stat: 'luck', perRank: 0.08,
  },
};

export const economy = {
  goldPerKill: 0.12,
  goldPerMinute: 12,
  victoryBonus: 300,
  coinValue: 5,
  levelUpGold: 25,      // filler card when nothing is left to upgrade
  levelUpHealPct: 0.3,  // filler card: heal this share of max hp
  chestGoldMin: 40,
  chestGoldMax: 90,
};
