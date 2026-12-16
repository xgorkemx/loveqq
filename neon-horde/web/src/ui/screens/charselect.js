// Character select.
import { G } from '../../state.js';
import { setScene, startRun } from '../../game.js';
import { h, add, clear, btn, tap, iconCanvas, goldBadge, refreshGold, fmtInt, values, lookup, save } from '../dom.js';
import { unlockCharacter } from './shop.js';

export function createCharSelect() {
  const el = h('section', 'screen screen-full screen-chars');
  el.dataset.scene = 'charselect';

  const head = add(h('div', 'topbar'),
    btn('‹ GERİ', 'ghost', () => setScene('menu'), 'btn-sm btn-back'),
    h('h2', 'screen-title', 'KARAKTER SEÇ'),
    goldBadge());
  const cards = h('div', 'char-cards');
  const start = btn('BAŞLA', 'cyan', () => {
    const s = G.save;
    if (s.chars.unlocked.indexOf(sel) < 0) return;
    s.chars.selected = sel;
    save();
    startRun(sel);
  }, 'btn-lg btn-start');
  const foot = add(h('div', 'bottombar center'), start);
  add(el, head, add(h('div', 'char-wrap'), cards), foot);

  let sel = null;

  function card(c) {
    const s = G.save;
    const unlocked = s.chars.unlocked.indexOf(c.id) >= 0;
    const el2 = h('div', 'char-card' + (unlocked ? '' : ' locked') + (c.id === sel ? ' sel' : ''));
    el2.style.setProperty('--c', c.color || '#00f0ff');
    const w = lookup(G.content.weapons, c.startWeapon);
    const port = add(h('div', 'char-portrait'), iconCanvas({ shape: c.shape || 'player', color: c.color }, 64));
    const body = add(h('div', 'char-body'),
      h('div', 'char-name', c.name),
      h('div', 'char-title', c.title || ''),
      h('div', 'char-desc', c.desc || ''),
      add(h('div', 'char-weapon'), h('span', 'lbl', 'SİLAH '), h('span', null, w ? w.name : (c.startWeapon || '-'))));
    add(el2, port, body);
    if (!unlocked) {
      const lock = h('div', 'char-lock');
      const b = btn(null, 'green', () => {
        if (unlockCharacter(c.id)) { sel = c.id; render(); }
      }, 'btn-sm btn-unlock');
      add(b, h('span', null, 'AÇ  '), iconCanvas({ shape: 'coin', color: '#ffe14d' }, 16), h('span', null, ' ' + fmtInt(c.unlockCost || 0)));
      if (s.gold < (c.unlockCost || 0)) b.classList.add('disabled');
      add(lock, h('div', 'lock-ico'), b);
      el2.appendChild(lock);
    }
    tap(el2, () => { sel = c.id; render(); });
    return el2;
  }

  function render() {
    clear(cards);
    const list = values(G.content.characters);
    if (!sel || !list.some((c) => c.id === sel)) sel = G.save.chars.selected || (list[0] && list[0].id);
    for (const c of list) cards.appendChild(card(c));
    const ok = G.save.chars.unlocked.indexOf(sel) >= 0;
    start.classList.toggle('disabled', !ok);
    refreshGold();
  }

  return { scene: 'charselect', el, show() { sel = null; render(); }, refresh: render };
}
