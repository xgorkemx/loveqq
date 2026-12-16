// Chest reveal (bus 'chest:open'(result)).
import { closeChest } from '../../game.js';
import { h, add, clear, btn, iconCanvas, fmtInt } from '../dom.js';

const OPEN_MS = 900;

export function createChest() {
  const el = h('section', 'screen screen-dim screen-chest');
  el.dataset.scene = 'chest';
  const panel = h('div', 'chest-panel');
  const stage = h('div', 'chest-stage');
  const box = add(h('div', 'chest-box'), h('div', 'chest-lid'), h('div', 'chest-body'), h('div', 'chest-rays'));
  const reveal = h('div', 'chest-reveal');
  const cont = btn('DEVAM', 'cyan', () => closeChest(), 'btn-lg');
  add(stage, box, reveal);
  add(panel, stage, add(h('div', 'panel-actions'), cont));
  add(el, panel);

  let timer = 0;

  function reset() {
    clearTimeout(timer);
    el.classList.remove('opened', 'evo');
    clear(reveal);
    cont.classList.add('disabled');
  }

  function open(result) {
    reset();
    if (!result) { cont.classList.remove('disabled'); return; }
    const color = (result.icon && result.icon.color) || '#ffe14d';
    panel.style.setProperty('--c', color);
    const evo = result.kind === 'evolution';
    el.classList.toggle('evo', evo);
    let head = 'GÜÇLENDİRME';
    if (evo) head = 'EVRİM!';
    else if (result.kind === 'gold') head = 'ALTIN!';
    const name = result.kind === 'gold' && result.amount ? '+' + fmtInt(result.amount) + ' ALTIN' : (result.name || '');
    add(reveal,
      h('div', 'chest-head' + (evo ? ' t-evo' : ''), head),
      add(h('div', 'chest-item'), iconCanvas(result.icon || { shape: 'coin', color }, 72)),
      h('div', 'chest-name', name),
      h('div', 'chest-desc', result.desc || ''));
    timer = setTimeout(() => {
      el.classList.add('opened');
      cont.classList.remove('disabled');
    }, OPEN_MS);
  }

  return { scene: 'chest', el, show: reset, open };
}
