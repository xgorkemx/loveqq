// Level-up card choice (G.run.choices).
import { G } from '../../state.js';
import { chooseUpgrade } from '../../game.js';
import { h, add, clear, tap, iconCanvas } from '../dom.js';

const KIND = { weapon: 'SİLAH', passive: 'PASİF', gold: 'ALTIN', heal: 'CAN' };
const LOCK_MS = 250;

export function createLevelUp() {
  const el = h('section', 'screen screen-dim screen-levelup');
  el.dataset.scene = 'levelup';
  const title = h('h2', 'big-title t-yel', 'SEVİYE ATLADIN!');
  const sub = h('div', 'sub-title');
  const cards = h('div', 'lv-cards');
  add(el, add(h('div', 'lv-head'), title, sub), cards);

  let lockUntil = 0;
  let picked = false;

  function card(c, i) {
    const color = (c.icon && c.icon.color) || '#00f0ff';
    const k = h('button', 'lv-card kind-' + (c.kind || 'x'));
    k.type = 'button';
    k.style.setProperty('--c', color);
    k.style.animationDelay = (i * 70) + 'ms';
    let badge = null;
    if (c.kind === 'weapon' || c.kind === 'passive') {
      badge = c.isNew ? h('span', 'badge badge-new', 'YENİ') : h('span', 'badge', 'Sv ' + (c.level || 1));
    }
    add(k,
      add(h('div', 'lv-top'), h('span', 'lv-kind', KIND[c.kind] || ''), badge),
      add(h('div', 'lv-icon'), iconCanvas(c.icon, 52)),
      h('div', 'lv-name', c.name || ''),
      h('div', 'lv-desc', c.desc || ''));
    tap(k, () => {
      if (picked || performance.now() < lockUntil) return;
      picked = true;
      k.classList.add('picked');
      chooseUpgrade(i);
    });
    return k;
  }

  function render() {
    clear(cards);
    picked = false;
    lockUntil = performance.now() + LOCK_MS;
    el.classList.remove('ready');
    setTimeout(() => el.classList.add('ready'), LOCK_MS);
    const run = G.run;
    if (!run) return;
    const ch = run.choices || [];
    for (let i = 0; i < ch.length; i++) if (ch[i]) cards.appendChild(card(ch[i], i));
    sub.textContent = 'SEVİYE ' + run.level + (run.pendingLevelUps > 1 ? '  ·  +' + (run.pendingLevelUps - 1) + ' BEKLİYOR' : '');
  }

  return { scene: 'levelup', el, show: render, refresh: render };
}
