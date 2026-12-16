// Enemies — pure data (PLAN §7). hp is multiplied by the wave segment hpMult.
// ai: chase | runner | ranged | swarm (chase is world.js default movement).

export const enemies = {
  grunt: {
    id: 'grunt', name: 'Drone', hp: 10, speed: 62, dmg: 8, xp: 1, r: 11, mass: 1,
    shape: 'circle', color: '#ff3df0', ai: 'chase', goldChance: 0.02,
  },
  runner: {
    id: 'runner', name: 'Koşucu', hp: 7, speed: 108, dmg: 6, xp: 1, r: 9, mass: 0.7,
    shape: 'triangle', color: '#ffe600', ai: 'runner', wobble: 0.55, wobbleFreq: 5, goldChance: 0.02,
  },
  tank: {
    id: 'tank', name: 'Zırhlı', hp: 70, speed: 40, dmg: 16, xp: 4, r: 20, mass: 4,
    shape: 'hex', color: '#ff6a00', ai: 'chase', goldChance: 0.08,
  },
  shooter: {
    id: 'shooter', name: 'Nişancı', hp: 18, speed: 58, dmg: 8, xp: 2, r: 12, mass: 1,
    shape: 'diamond', color: '#7dff5c', ai: 'ranged',
    range: 240, fireCd: 2.6, shotSpeed: 150, shotDmg: 9, shotR: 5, shotColor: '#9dff6a', goldChance: 0.04,
  },
  splitter: {
    id: 'splitter', name: 'Bölünen', hp: 26, speed: 55, dmg: 10, xp: 2, r: 15, mass: 1.5,
    shape: 'square', color: '#00c3ff', ai: 'chase', splitInto: 'mini', splitCount: 3, splitSpread: 14,
    goldChance: 0.03,
  },
  mini: {
    id: 'mini', name: 'Parça', hp: 6, speed: 88, dmg: 5, xp: 1, r: 7, mass: 0.5,
    shape: 'square', color: '#7fe3ff', ai: 'chase', goldChance: 0,
  },
  swarm: {
    id: 'swarm', name: 'Sürü', hp: 4, speed: 120, dmg: 5, xp: 1, r: 7, mass: 0.5,
    shape: 'triangle', color: '#ff2a6d', ai: 'swarm', heading: 0.25, goldChance: 0.01,
  },
};

export const elite = { hpMult: 8, dmgMult: 1.5, rMult: 1.35, xpMult: 6, speedMult: 1.1, chestChance: 0.3, goldChance: 0.5 };
