// Shop: permanent upgrades (G.content.meta), character unlocks, remove-ads IAP.
import { G } from '../../state.js';
import { setScene } from '../../game.js';
import { Native } from '../../platform/native.js';
import { h, add, clear, btn, iconCanvas, goldBadge, refreshGold, fmtInt, values, save, toast, adsRemoved } from '../dom.js';

let busy = false;

export function buyRemoveAds(done) {
  if (busy || adsRemoved()) return;
  busy = true;
  try {
    Native.purchaseRemoveAds((ok) => {
      busy = false;
      if (ok) {
        G.save.ads.removed = true;
        save();
        toast('REKLAMLAR KALDIRILDI');
      }
      if (done) done();
    });
  } catch (e) { busy = false; }
}

export function restorePurchases(done) {
  if (busy) return;
  busy = true;
  try {
    Native.restorePurchases((removed) => {
      busy = false;
      if (removed) {
        G.save.ads.removed = true;
        save();
        toast('SATIN ALIMLAR GERİ YÜKLENDİ');
      } else toast('GERİ YÜKLENECEK SATIN ALIM YOK');
      if (done) done();
    });
  } catch (e) { busy = false; }
}

export function unlockCharacter(id) {
  const c = G.content.characters[id] || values(G.content.characters).find((x) => x.id === id);
  const s = G.save;
  if (!c || s.chars.unlocked.indexOf(id) >= 0) return false;
  const cost = c.unlockCost || 0;
  if (s.gold < cost) { toast('YETERLİ ALTIN YOK'); return false; }
  s.gold -= cost;
  s.chars.unlocked.push(id);
  s.chars.selected = id;
  save();
  return true;
}

function coinPrice(n) {
  return add(h('span', 'price'), iconCanvas({ shape: 'coin', color: '#ffe14d' }, 16), h('span', null, fmtInt(n)));
}

export function createShop() {
  const el = h('section', 'screen screen-full screen-shop');
  el.dataset.scene = 'shop';

  const head = add(h('div', 'topbar'),
    btn('‹ GERİ', 'ghost', () => setScene('menu'), 'btn-sm btn-back'),
    h('h2', 'screen-title', 'DÜKKÂN'),
    goldBadge());
  const grid = h('div', 'shop-grid');
  const scroller = add(h('div', 'scroll'), grid);

  const adsBtn = btn('REKLAMLARI KALDIR', 'yel', () => buyRemoveAds(render), 'btn-sm');
  const adsDone = h('span', 'ads-done', '✓ REKLAMLAR KALDIRILDI');
  const restore = btn('SATIN ALIMLARI GERİ YÜKLE', 'ghost', () => restorePurchases(render), 'btn-sm');
  const foot = add(h('div', 'bottombar'), adsBtn, adsDone, h('div', 'spacer'), restore);

  add(el, head, scroller, foot);

  function metaItem(m) {
    const s = G.save;
    const rank = s.meta[m.id] | 0;
    const max = m.maxRank || (m.costs ? m.costs.length : 1);
    const maxed = rank >= max;
    const cost = maxed ? 0 : (m.costs ? m.costs[Math.min(rank, m.costs.length - 1)] : 0);
    const color = (m.icon && m.icon.color) || '#00f0ff';
    const item = h('div', 'shop-item' + (maxed ? ' maxed' : ''));
    item.style.setProperty('--c', color);
    const pips = h('div', 'pips');
    for (let i = 0; i < max; i++) pips.appendChild(h('i', i < rank ? 'on' : ''));
    const info = add(h('div', 'shop-info'),
      add(h('div', 'shop-name'), h('span', null, m.name || m.id)),
      h('div', 'shop-desc', m.desc || ''),
      pips);
    let action;
    if (maxed) action = h('div', 'shop-max', 'MAKS');
    else {
      action = btn(null, 'yel', () => {
        const sv = G.save;
        const r = sv.meta[m.id] | 0;
        if (r >= max || sv.gold < cost) return;
        sv.gold -= cost;
        sv.meta[m.id] = r + 1;
        save();
        render();
      }, 'btn-buy');
      action.appendChild(coinPrice(cost));
      if (s.gold < cost) action.classList.add('disabled');
    }
    add(item, iconCanvas(m.icon || { shape: 'star', color }, 38), info, action);
    return item;
  }

  function charItem(c) {
    const s = G.save;
    const item = h('div', 'shop-item char-item');
    item.style.setProperty('--c', c.color || '#00f0ff');
    const info = add(h('div', 'shop-info'),
      h('div', 'shop-name', c.name),
      h('div', 'shop-desc', 'KARAKTER · ' + (c.title || '')));
    const b = btn(null, 'green', () => { if (unlockCharacter(c.id)) render(); }, 'btn-buy');
    b.appendChild(add(h('span', 'price'), h('span', null, 'AÇ '), coinPrice(c.unlockCost || 0)));
    if (s.gold < (c.unlockCost || 0)) b.classList.add('disabled');
    add(item, iconCanvas({ shape: c.shape || 'player', color: c.color }, 38), info, b);
    return item;
  }

  function render() {
    clear(grid);
    const metas = values(G.content.meta);
    for (const m of metas) grid.appendChild(metaItem(m));
    const locked = values(G.content.characters).filter((c) => G.save.chars.unlocked.indexOf(c.id) < 0);
    for (const c of locked) grid.appendChild(charItem(c));
    const removed = adsRemoved();
    adsBtn.style.display = removed ? 'none' : '';
    adsDone.style.display = removed ? '' : 'none';
    refreshGold();
  }

  return { scene: 'shop', el, show: render, refresh: render };
}
