// Boot: canvas, resize, module init, loop.
import { bus } from './events.js';
import { G } from './state.js';
import * as game from './game.js';
import { createLoop } from './core/loop.js';
import { initInput } from './core/input.js';
import { initSprites } from './fx/sprites.js';
import { initFx } from './fx/fx.js';
import { initAudio } from './fx/audio.js';
import { initUI } from './ui/ui.js';
import { computeLayout } from './ui/layout.js';
import { loadSave } from './ui/save.js';
import { initNative } from './platform/native.js';
import { installDebug } from './debug.js';

function resize() {
  const c = G.canvas;
  G.dpr = Math.min(window.devicePixelRatio || 1, 2);
  G.viewW = window.innerWidth;
  G.viewH = window.innerHeight;
  c.width = Math.round(G.viewW * G.dpr);
  c.height = Math.round(G.viewH * G.dpr);
  c.style.width = G.viewW + 'px';
  c.style.height = G.viewH + 'px';
  computeLayout(G);
}

function boot() {
  G.canvas = document.getElementById('game');
  G.ctx = G.canvas.getContext('2d', { alpha: false });
  G.save = loadSave();

  initNative(G);
  resize();
  window.addEventListener('resize', resize);
  bus.on('insets', () => computeLayout(G));

  initSprites();
  game.initGame();
  initInput(G);
  initFx(G);
  initAudio(G);
  initUI(G);

  document.addEventListener('visibilitychange', () => {
    bus.emit(document.hidden ? 'app:pause' : 'app:resume');
  });

  const loop = createLoop({ update: game.update, render: game.render, G });
  installDebug(G, game, loop);
  loop.start();
  game.setScene('menu');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
