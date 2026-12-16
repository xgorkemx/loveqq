// DOM overlay screens + scene routing + G.uiPointer. See PLAN.md §3 C.
import { bus } from '../events.js';
import { pauseGame, setScene } from '../game.js';
import { Native } from '../platform/native.js';
import { h, feedback, refreshGold } from './dom.js';
import { writeSave } from './save.js';
import { createMenu } from './screens/menu.js';
import { createCharSelect } from './screens/charselect.js';
import { createShop } from './screens/shop.js';
import { createLevelUp } from './screens/levelup.js';
import { createChest } from './screens/chest.js';
import { createPaused } from './screens/paused.js';
import { createGameOver } from './screens/gameover.js';
import { createResults } from './screens/results.js';
import { createSettings, closeSettings, isSettingsOpen } from './screens/settings.js';

const screens = Object.create(null);
let root = null;
let current = null;

function showScene(name) {
  for (const k in screens) {
    const s = screens[k];
    const on = k === name;
    if (on) {
      if (s.show) s.show();
      s.el.classList.add('on');
    } else s.el.classList.remove('on');
  }
  current = screens[name] || null;
  root.classList.toggle('has-screen', !!current);
  root.dataset.scene = name;
}

export function initUI(G) {
  root = document.getElementById('ui');
  if (!root) {
    root = h('div');
    root.id = 'ui';
    document.body.appendChild(root);
  }
  root.classList.add('ui-root');

  const list = [createMenu(), createCharSelect(), createShop(), createLevelUp(), createChest(),
    createPaused(), createGameOver(), createResults()];
  for (const s of list) {
    screens[s.scene] = s;
    root.appendChild(s.el);
  }
  root.appendChild(createSettings());

  bus.on('scene', (name) => {
    closeSettings();
    showScene(name);
  });
  // Multiple pending level-ups: game re-rolls while already in 'levelup' (no 'scene' event).
  bus.on('player:levelup', () => { if (G.scene === 'levelup') screens.levelup.refresh(); });
  bus.on('chest:open', (result) => { if (screens.chest) screens.chest.open(result); });
  bus.on('ads:changed', (removed) => {
    if (G.save) {
      G.save.ads.removed = !!removed;
      writeSave(G.save);
    }
    if (current && current.refresh) current.refresh();
  });
  bus.on('ui:back', onBack);

  // Keep keyboard focus off buttons so Space/Enter don't re-trigger them during play.
  root.addEventListener('pointerup', () => {
    const a = document.activeElement;
    if (a && a.blur && a.tagName === 'BUTTON') a.blur();
  });

  G.uiPointer = (type, x, y) => {
    if (type !== 'down' || G.scene !== 'playing') return false;
    const p = G.layout && G.layout.pauseBtn;
    if (!p) return false;
    const pad = 8;
    if (x >= p.x - pad && x <= p.x + p.w + pad && y >= p.y - pad && y <= p.y + p.h + pad) {
      feedback();
      pauseGame();
      return true;
    }
    return false;
  };

  refreshGold();
  showScene(G.scene);
}

function onBack(scene) {
  if (isSettingsOpen()) { closeSettings(); bus.emit('ui:click'); return; }
  switch (scene) {
    case 'charselect':
    case 'shop':
      setScene('menu');
      break;
    case 'menu':
      try { Native.exitApp(); } catch (e) { /* ignore */ }
      break;
    default:
      break; // levelup / chest / gameover / results: ignore
  }
}
