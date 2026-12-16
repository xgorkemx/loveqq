// Main menu.
import { G } from '../../state.js';
import { setScene } from '../../game.js';
import { h, add, btn, goldBadge, refreshGold, fmtTime, adsRemoved } from '../dom.js';
import { buyRemoveAds } from './shop.js';
import { openSettings } from './settings.js';

export function createMenu() {
  const el = h('section', 'screen screen-full screen-menu');
  el.dataset.scene = 'menu';

  const top = add(h('div', 'topbar'), h('div', 'spacer'), goldBadge());
  const title = add(h('div', 'title-wrap'),
    h('h1', 'neon-title', 'NEON HORDE'),
    h('div', 'subtitle', 'SÜRÜDEN SAĞ ÇIK'));

  const play = btn('OYNA', 'cyan', () => setScene('charselect'), 'btn-xl');
  const shop = btn('DÜKKÂN', 'yel', () => setScene('shop'), 'btn-lg');
  const settings = btn('AYARLAR', 'mag', () => openSettings(), 'btn-lg');
  const row = add(h('div', 'menu-row'), shop, settings);
  const noAds = btn('REKLAMLARI KALDIR', 'ghost', () => buyRemoveAds(refresh), 'btn-sm');
  const buttons = add(h('div', 'menu-buttons'), play, row, noAds);

  const best = h('div', 'menu-best');
  const credit = h('div', 'credit', 'PIXEL NEON ENTERTAINMENT');

  add(el, top, add(h('div', 'menu-center'), title, buttons, best), credit);

  function refresh() {
    refreshGold();
    noAds.style.display = adsRemoved() ? 'none' : '';
    const st = G.save && G.save.stats;
    if (st && st.runs > 0) {
      best.textContent = 'EN İYİ: ' + fmtTime(st.bestTime) + '  ·  SV ' + st.bestLevel + '  ·  ' + st.wins + ' ZAFER';
      best.style.display = '';
    } else best.style.display = 'none';
  }

  return { scene: 'menu', el, show: refresh, refresh };
}
