// Test hooks: window.__NH (used by the Playwright bot). Harmless in production.
export function installDebug(G, game, loop) {
  window.__NH = {
    G,
    game,
    loop,
    step(n) { loop.step(n); },
    setTimeScale(k) { G.timeScale = k; },
    setGod(b) { G.debug.god = !!b; },
    startRun(id) { game.startRun(id); },
    choose(i) { game.chooseUpgrade(i); },
    stats() {
      const f = G.perf.frameMs;
      let sum = 0, max = 0, n = 0;
      for (let i = 0; i < f.length; i++) { if (f[i] > 0) { sum += f[i]; n++; if (f[i] > max) max = f[i]; } }
      return {
        scene: G.scene, time: G.time,
        enemies: G.enemies ? G.enemies.count : 0,
        projectiles: G.projectiles ? G.projectiles.count : 0,
        level: G.run ? G.run.level : 0,
        kills: G.run ? G.run.kills : 0,
        bossesSpawned: G.run ? G.run.bossesSpawned : 0,
        bossesKilled: G.run ? G.run.bossesKilled : 0,
        evolutions: G.run ? G.run.evolutions.slice() : [],
        avgFrameMs: n ? sum / n : 0, maxFrameMs: max,
        updateMs: G.perf.updateMs, renderMs: G.perf.renderMs,
      };
    },
  };
}
