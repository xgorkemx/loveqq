// Pause overlay with current build.
import { G } from '../../state.js';
import { resumeGame, quitToMenu } from '../../game.js';
import { h, add, clear, btn, iconCanvas, lookup, iconOf, fmtTime } from '../dom.js';
import { openSettings } from './settings.js';

export function createPaused() {
  const el = h('section', 'screen screen-dim screen-paused');
  el.dataset.scene = 'paused';
  const info = h('div', 'pause-info');
  const left = add(h('div', 'pause-left'),
    h('h2', 'big-title t-cyan', 'DURAKLATILDI'),
    info,
    btn('DEVAM', 'cyan', () => resumeGame(), 'btn-lg'),
    btn('AYARLAR', 'mag', () => openSettings(), 'btn-md'),
    btn('ANA MENÜ', 'ghost', () => quitToMenu(), 'btn-md'));
  const wList = h('div', 'build-list');
  const pList = h('div', 'build-list');
  const right = add(h('div', 'panel pause-build'),
    h('div', 'build-title', 'SİLAHLAR'), wList,
    h('div', 'build-title', 'PASİFLER'), pList);
  add(el, add(h('div', 'pause-wrap'), left, right));

  function row(def, id, level, fallbackColor) {
    const r = h('div', 'build-item');
    const icon = iconOf(def, fallbackColor);
    r.style.setProperty('--c', icon.color);
    const max = def && def.maxLevel;
    add(r, iconCanvas(icon, 28),
      h('span', 'build-name', (def && def.name) || id),
      h('span', 'build-lv', 'Sv ' + level + (max && level >= max ? ' MAKS' : '')));
    return r;
  }

  function render() {
    const run = G.run;
    clear(wList); clear(pList);
    if (!run) return;
    const C = G.content;
    info.textContent = fmtTime(G.time) + '  ·  SV ' + run.level + '  ·  ' + run.kills + ' LEŞ';
    for (const w of run.weapons) {
      if (!w) continue;
      const def = w.def || lookup(C.weapons, w.id) || lookup(C.evolutions, w.id);
      wList.appendChild(row(def, w.id, w.level, '#00f0ff'));
    }
    for (const p of run.passives) {
      if (!p) continue;
      pList.appendChild(row(lookup(C.passives, p.id), p.id, p.level, '#39ff88'));
    }
    if (!run.weapons.length) wList.appendChild(h('div', 'build-empty', '—'));
    if (!run.passives.length) pList.appendChild(h('div', 'build-empty', '—'));
  }

  return { scene: 'paused', el, show: render };
}
