// Bosses — pure data (PLAN §7). Spawned via spawnEnemy (hp NOT multiplied by
// wave hpMult). `pattern` holds all AI tunables used by content/ai.js.
// Boss chests are dropped by core/world.js killEnemy.

export const bosses = {
  warden: {
    id: 'warden', name: 'Gardiyan', boss: true, final: false,
    hp: 6000, speed: 72, dmg: 22, xp: 150, r: 38, mass: 50,
    shape: 'skull', color: '#ff3b3b', ai: 'boss_warden',
    pattern: {
      chaseTime: 2.6,      // s chasing between dashes
      telegraph: 0.85,     // s standing still with a warning line
      dashTime: 0.55, dashSpeed: 560,
      recover: 0.9,        // s after dash (ring fired at its start)
      ringCount: 16, shotSpeed: 165, shotDmg: 12, shotR: 7, shotColor: '#ff5c5c',
      enrageAt: 0.5,       // hp ratio: chained dashes + double rings below this
      enrageDashes: 2, enrageChase: 1.6,
      teleColor: '#ff3b3b',
    },
  },
  hydra: {
    id: 'hydra', name: 'Hidra', boss: true, final: false,
    hp: 22000, speed: 95, dmg: 24, xp: 300, r: 44, mass: 50,
    shape: 'hex', color: '#39ff14', ai: 'boss_hydra',
    pattern: {
      orbitDist: 230,                  // keeps circling the player at this distance
      spiralInterval: 0.14, arms: 3, spiralStep: 0.23,
      shotSpeed: 150, shotDmg: 12, shotR: 6, shotColor: '#9dff6a',
      summonEvery: 7, summonCount: 8, summon: 'runner',
      fanEvery: 3.4, fanCount: 5, fanSpread: 0.6, fanSpeed: 220,
      enrageAt: 0.5, enrageArms: 5, enrageRate: 0.75, enrageSummon: 'splitter',
    },
  },
  overmind: {
    id: 'overmind', name: 'Üst Zihin', boss: true, final: true,
    hp: 75000, speed: 62, dmg: 30, xp: 0, r: 54, mass: 50,
    shape: 'star', color: '#b66bff', ai: 'boss_overmind',
    pattern: {
      keepDist: 200,
      phase2: 0.66, phase3: 0.33,      // hp ratios where phases change
      shotDmg: 14, shotR: 7, shotColor: '#d68bff',
      // phase 1: bullet rings + swarm summons
      ringEvery: 1.8, ringCount: 18, ringSpeed: 150,
      summonEvery: 9, summonCount: 10, summon: 'swarm',
      // phase 2: telegraphed beam (dense bullet stream) followed by an aimed fan
      beamEvery: 3.2, beamDur: 1.7, beamTele: 0.7, streamInterval: 0.05, streamSpeed: 320,
      fanCount: 7, fanSpread: 0.9, fanSpeed: 230, beamColor: '#ff3df0',
      // phase 3: spiral + rings + summons, faster movement
      spiralInterval: 0.11, arms: 3, spiralStep: 0.19, spiralSpeed: 160,
      ring3Every: 2.6, summon3Every: 10, summon3: 'runner', speed3Mult: 1.4,
      phaseSummonCount: 12,
    },
  },
};
