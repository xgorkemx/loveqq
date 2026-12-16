// Global game context. One object, created once. See PLAN.md §2.2.
import { CONTENT } from './content/index.js';
import { xpForLevel } from './content/upgrades.js';

export const VIEW_WORLD_HEIGHT = 460; // world units visible vertically
export const RUN_LENGTH = 900;        // 15 minutes
export const FIXED_DT = 1 / 60;

export const G = {
  canvas: null,
  ctx: null,
  dpr: 1,
  viewW: 0,
  viewH: 0,
  scene: 'boot',
  time: 0,
  timeScale: 1,
  frame: 0,
  run: null,
  player: null,
  enemies: null,
  projectiles: null,
  enemyShots: null,
  gems: null,
  pickups: null,
  hash: null,
  camera: { x: 0, y: 0, zoom: 1 },
  shake: { x: 0, y: 0 },
  input: { mx: 0, my: 0, dash: false, superBtn: false, joy: { active: false, bx: 0, by: 0, kx: 0, ky: 0 } },
  layout: {},
  uiPointer: null,
  save: null,
  perf: { frameMs: new Float32Array(240), idx: 0, updateMs: 0, renderMs: 0, steps: 0 },
  debug: { god: false, noSpawn: false },
  content: CONTENT,
};

const runTemplateChoices = [];

export function createRun(charId) {
  return {
    charId,
    level: 1,
    xp: 0,
    xpNext: xpForLevel(1),
    kills: 0,
    gold: 0,
    weapons: [],
    passives: [],
    maxWeapons: 6,
    maxPassives: 6,
    revived: false,
    superCharge: 0,
    pendingLevelUps: 0,
    bossesSpawned: 0,
    bossesKilled: 0,
    finalBossDead: false,
    victory: false,
    evolutions: [],
    choices: runTemplateChoices,
    rewardGold: 0,
    rewardDoubled: false,
  };
}
