// Scene flow + fixed-step update order + render order. See PLAN.md §2.3.
import { bus } from './events.js';
import { G, createRun, RUN_LENGTH } from './state.js';

import { updateInput } from './core/input.js';
import { updateCamera, applyCamera } from './core/camera.js';
import { initWorld, resetWorld, updateEnemies, updateProjectiles, updatePickups,
         clearEnemyShots, queryEnemies } from './core/world.js';
import { createPlayer, updatePlayer } from './core/player.js';
import { resetSpawner, updateSpawner } from './core/spawner.js';
import { initRenderer, renderWorldUnder, renderEnemies, renderWorldOver } from './core/renderer.js';

import { computePlayerStats } from './content/stats.js';
import { xpForLevel, rollLevelUpChoices, applyChoice, openChest, addWeapon, runRewardGold } from './content/upgrades.js';
import { initWeapons, resetWeapons, updateWeapons, renderWeaponsUnder, renderWeaponsOver, triggerSuper } from './content/weaponSystem.js';

import { renderHUD } from './ui/hud.js';
import { writeSave } from './ui/save.js';
import { updateFx, renderFxWorld, renderFxScreen } from './fx/fx.js';
import { Native } from './platform/native.js';

const HUD_SCENES = { playing: 1, levelup: 1, chest: 1, paused: 1, gameover: 1 };
const reviveQuery = new Array(512);

let victoryTimer = -1;
let lastChest = null;

export function setScene(name) {
  const old = G.scene;
  if (old === name) return;
  G.scene = name;
  bus.emit('scene', name, old);
}

export function initGame() {
  initWorld(G);
  initRenderer(G);
  initWeapons(G);

  bus.on('player:die', onPlayerDie);
  bus.on('boss:die', onBossDie);
  bus.on('chest:pickup', onChestPickup);
  bus.on('app:pause', () => { if (G.scene === 'playing') pauseGame(); });
  bus.on('app:back', onBack);
}

export function startRun(charId) {
  const chars = G.content.characters;
  const charDef = chars[charId] || chars[Object.keys(chars)[0]];
  G.time = 0;
  victoryTimer = -1;
  resetWorld(G);
  G.run = createRun(charDef.id);
  G.player = createPlayer(G, charDef);
  resetWeapons(G);
  addWeapon(G, charDef.startWeapon);
  computePlayerStats(G);
  G.player.hp = G.player.maxHp = G.player.stats.maxHp;
  resetSpawner(G);
  G.camera.x = G.player.x;
  G.camera.y = G.player.y;
  if (G.save) { G.save.chars.selected = charDef.id; }
  setScene('playing');
  bus.emit('run:start');
}

export function pauseGame() {
  if (G.scene === 'playing') setScene('paused');
}

export function resumeGame() {
  if (G.scene === 'paused') setScene('playing');
}

export function chooseUpgrade(index) {
  if (G.scene !== 'levelup') return;
  const c = G.run.choices[index];
  if (!c) return;
  applyChoice(G, c);
  computePlayerStats(G);
  G.run.pendingLevelUps--;
  if (G.run.pendingLevelUps > 0) {
    openLevelUp();
  } else {
    setScene('playing');
  }
}

export function closeChest() {
  if (G.scene !== 'chest') return;
  computePlayerStats(G);
  lastChest = null;
  setScene('playing'); // pending level-ups are opened by update()
}

export function revive() {
  if (G.scene !== 'gameover' || G.run.revived) return;
  const p = G.player;
  G.run.revived = true;
  p.alive = true;
  p.hp = p.maxHp;
  p.iframes = 3;
  clearEnemyShots(G);
  // Push nearby enemies away so the player gets breathing room.
  const n = queryEnemies(G, p.x, p.y, 220, reviveQuery);
  for (let i = 0; i < n; i++) {
    const e = reviveQuery[i];
    if (e.boss) continue;
    const dx = e.x - p.x, dy = e.y - p.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    e.x = p.x + (dx / d) * 240;
    e.y = p.y + (dy / d) * 240;
  }
  setScene('playing');
}

export function declineRevive() {
  if (G.scene !== 'gameover') return;
  endRun(false);
}

export function doubleReward() {
  const r = G.run;
  if (!r || r.rewardDoubled || G.scene !== 'results') return;
  r.rewardDoubled = true;
  G.save.gold += r.rewardGold;
  writeSave(G.save);
}

export function finishResults() {
  const s = G.save;
  s.ads.runsSinceInterstitial++;
  const showAd = !s.ads.removed && !Native.isAdsRemoved() && s.ads.runsSinceInterstitial >= 3;
  if (showAd) {
    s.ads.runsSinceInterstitial = 0;
    writeSave(s);
    Native.showInterstitial(() => quitToMenu());
  } else {
    writeSave(s);
    quitToMenu();
  }
}

export function quitToMenu() {
  if (G.run && (G.scene === 'paused')) {
    // Quitting mid-run still pays out (gold is earned even when dying / leaving).
    endRun(false, true);
  }
  G.run = null;
  setScene('menu');
}

function endRun(victory, silent) {
  const r = G.run;
  if (!r || r.ended) return;
  r.ended = true;
  r.victory = victory;
  r.rewardGold = runRewardGold(G);
  const s = G.save;
  s.gold += r.rewardGold;
  s.stats.runs++;
  if (victory) s.stats.wins++;
  s.stats.totalKills += r.kills;
  if (G.time > s.stats.bestTime) s.stats.bestTime = G.time;
  if (r.level > s.stats.bestLevel) s.stats.bestLevel = r.level;
  writeSave(s);
  if (!silent) {
    setScene('results');
    bus.emit('run:end', victory);
  }
}

function openLevelUp() {
  rollLevelUpChoices(G);
  setScene('levelup');
  bus.emit('player:levelup', G.run.level);
}

function onPlayerDie() {
  if (G.scene !== 'playing') return;
  setScene('gameover');
}

function onBossDie(e) {
  if (e && e.def && e.def.final) {
    G.run.finalBossDead = true;
    victoryTimer = 2.0;
  }
}

function onChestPickup() {
  if (!G.run) return;
  lastChest = openChest(G);
  computePlayerStats(G);
  setScene('chest');
  bus.emit('chest:open', lastChest);
}

function onBack() {
  switch (G.scene) {
    case 'playing': pauseGame(); break;
    case 'paused': resumeGame(); break;
    default: bus.emit('ui:back', G.scene); break;
  }
}

// ---- fixed step ----------------------------------------------------------
export function update(dt) {
  if (G.scene !== 'playing') return;
  const run = G.run;
  G.time += dt;
  G.frame++;

  updateInput(G);
  updatePlayer(G, dt);
  if (G.input.superBtn) {
    G.input.superBtn = false;
    if (run.superCharge >= 1) triggerSuper(G);
  }
  updateSpawner(G, dt);
  updateEnemies(G, dt);
  updateWeapons(G, dt);
  updateProjectiles(G, dt);
  updatePickups(G, dt);
  updateFx(G, dt);
  updateCamera(G, dt);

  if (G.scene !== 'playing') return; // something above changed the scene (death, chest)

  while (run.xp >= run.xpNext) {
    run.xp -= run.xpNext;
    run.level++;
    run.xpNext = xpForLevel(run.level);
    run.pendingLevelUps++;
  }
  if (victoryTimer > 0) {
    victoryTimer -= dt;
    if (victoryTimer <= 0) { endRun(true); return; }
  }
  if (run.pendingLevelUps > 0) openLevelUp();
}

// ---- render ----------------------------------------------------------------
export function render() {
  const ctx = G.ctx;
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  ctx.fillStyle = '#05040d';
  ctx.fillRect(0, 0, G.viewW, G.viewH);
  if (!G.run || !G.player) return;

  ctx.save();
  applyCamera(ctx, G);
  renderWorldUnder(ctx, G);
  renderWeaponsUnder(ctx, G);
  renderEnemies(ctx, G);
  renderWorldOver(ctx, G);
  renderWeaponsOver(ctx, G);
  renderFxWorld(ctx, G);
  ctx.restore();

  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  renderFxScreen(ctx, G);
  if (HUD_SCENES[G.scene]) renderHUD(ctx, G);
}

export { RUN_LENGTH };
