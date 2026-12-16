// Waves — pure data (PLAN §7). 15-minute run; segments are contiguous 60 s slices.
//   rate = spawn groups per second, batch = enemies per group,
//   cap = max simultaneous (non-boss) enemies in that segment,
//   hpMult = enemy hp multiplier, eliteChance = per-spawn elite probability.
// Events: 'swarm' = dense block from one side, 'ring' = full ring around the player.

export const waves = {
  maxEnemies: 450,
  segments: [
    { from: 0,   to: 60,  rate: 1.0, batch: 2, cap: 30,  hpMult: 1.0,  mix: { grunt: 1 }, eliteChance: 0 },
    { from: 60,  to: 120, rate: 1.2, batch: 2, cap: 50,  hpMult: 1.05, mix: { grunt: 3, runner: 1 }, eliteChance: 0 },
    { from: 120, to: 180, rate: 1.4, batch: 3, cap: 70,  hpMult: 1.15, mix: { grunt: 3, runner: 2, swarm: 1 }, eliteChance: 0.002 },
    { from: 180, to: 240, rate: 1.6, batch: 3, cap: 95,  hpMult: 1.25, mix: { grunt: 3, runner: 2, shooter: 1 }, eliteChance: 0.004 },
    { from: 240, to: 300, rate: 1.8, batch: 3, cap: 115, hpMult: 1.4,  mix: { grunt: 3, runner: 2, tank: 1, shooter: 1 }, eliteChance: 0.005 },
    { from: 300, to: 360, rate: 1.6, batch: 3, cap: 120, hpMult: 1.55, mix: { grunt: 3, runner: 2, tank: 1, shooter: 1 }, eliteChance: 0.005 },
    { from: 360, to: 420, rate: 2.0, batch: 4, cap: 165, hpMult: 1.75, mix: { grunt: 3, runner: 2, tank: 1, shooter: 1, splitter: 1 }, eliteChance: 0.006 },
    { from: 420, to: 480, rate: 2.2, batch: 4, cap: 205, hpMult: 1.95, mix: { grunt: 2, runner: 3, tank: 1, shooter: 1, splitter: 2 }, eliteChance: 0.006 },
    { from: 480, to: 540, rate: 2.4, batch: 4, cap: 245, hpMult: 2.15, mix: { grunt: 2, runner: 3, tank: 2, shooter: 2, splitter: 2, swarm: 1 }, eliteChance: 0.007 },
    { from: 540, to: 600, rate: 2.6, batch: 5, cap: 285, hpMult: 2.4,  mix: { grunt: 3, runner: 3, tank: 2, shooter: 2, splitter: 2, swarm: 2 }, eliteChance: 0.007 },
    { from: 600, to: 660, rate: 2.4, batch: 5, cap: 300, hpMult: 2.65, mix: { grunt: 3, runner: 3, tank: 2, shooter: 2, splitter: 2, swarm: 2 }, eliteChance: 0.007 },
    { from: 660, to: 720, rate: 2.8, batch: 5, cap: 350, hpMult: 2.95, mix: { grunt: 3, runner: 3, tank: 3, shooter: 2, splitter: 3, swarm: 2 }, eliteChance: 0.008 },
    { from: 720, to: 780, rate: 3.0, batch: 6, cap: 390, hpMult: 3.25, mix: { grunt: 3, runner: 4, tank: 3, shooter: 3, splitter: 3, swarm: 3 }, eliteChance: 0.008 },
    { from: 780, to: 840, rate: 3.2, batch: 6, cap: 420, hpMult: 3.6,  mix: { grunt: 3, runner: 4, tank: 4, shooter: 3, splitter: 3, swarm: 3 }, eliteChance: 0.009 },
    { from: 840, to: 900, rate: 3.4, batch: 6, cap: 450, hpMult: 4.0,  mix: { grunt: 3, runner: 4, tank: 4, shooter: 3, splitter: 4, swarm: 4 }, eliteChance: 0.009 },
  ],
  events: [
    { at: 150, type: 'swarm', enemy: 'swarm', count: 30 },
    { at: 270, type: 'ring', enemy: 'grunt', count: 24 },
    { at: 390, type: 'swarm', enemy: 'swarm', count: 50 },
    { at: 480, type: 'ring', enemy: 'tank', count: 20 },
    { at: 540, type: 'swarm', enemy: 'swarm', count: 60 },
    { at: 690, type: 'ring', enemy: 'shooter', count: 24 },
    { at: 750, type: 'swarm', enemy: 'swarm', count: 80 },
    { at: 820, type: 'ring', enemy: 'tank', count: 30 },
    { at: 870, type: 'swarm', enemy: 'swarm', count: 100 },
  ],
  bosses: [
    { at: 300, id: 'warden' },
    { at: 600, id: 'hydra' },
    { at: 900, id: 'overmind' },
  ],
  afterFinal: { rateMult: 0.25 },
  superPerKill: 0.012,
  superTimeScale: 240,   // per-kill charge × 1 / (1 + time / superTimeScale)
  superEliteMult: 8,     // elites charge this many kills' worth
  superBossCharge: 0.5,  // flat charge for a boss kill
};
