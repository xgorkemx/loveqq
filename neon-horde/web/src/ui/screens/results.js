// Run results with rewarded 2x gold.
import { G } from '../../state.js';
import { doubleReward, finishResults } from '../../game.js';
import { Native } from '../../platform/native.js';
import { h, add, clear, btn, iconCanvas, fmtInt, fmtTime, refreshGold } from '../dom.js';

export function createResults() {
  const el = h('section', 'screen screen-dim screen-results');
  el.dataset.scene = 'results';
  const title = h('h2', 'big-title');
  const stats = h('div', 'res-stats');
  const goldVal = h('span', 'res-gold-val');
  const goldMul = h('span', 'res-mul', '×2');
  const gold = add(h('div', 'res-gold'), iconCanvas({ shape: 'coin', color: '#ffe14d' }, 30), goldVal, goldMul);
  const dbl = btn('2× ALTIN (REKLAM)', 'yel', () => {
    if (waiting) return;
    waiting = true;
    dbl.classList.add('disabled');
    try {
      Native.showRewarded('double_gold', (ok) => {
        waiting = false;
        dbl.classList.remove('disabled');
        if (ok) { doubleReward(); render(); }
      });
    } catch (e) { waiting = false; dbl.classList.remove('disabled'); }
  }, 'btn-lg btn-ad');
  const cont = btn('DEVAM', 'cyan', () => { if (!waiting) finishResults(); }, 'btn-lg');
  add(el, add(h('div', 'panel res-panel'),
    title, stats, gold,
    add(h('div', 'res-actions'), dbl, cont)));

  let waiting = false;

  function stat(label, value) {
    return add(h('div', 'res-stat'), h('div', 'res-v', value), h('div', 'res-l', label));
  }

  function render() {
    const run = G.run;
    clear(stats);
    if (!run) return;
    const win = !!run.victory;
    title.textContent = win ? 'ZAFER!' : 'YENİLDİN';
    title.className = 'big-title ' + (win ? 't-green' : 't-mag');
    el.classList.toggle('win', win);
    add(stats,
      stat('SÜRE', fmtTime(G.time)),
      stat('SEVİYE', String(run.level)),
      stat('LEŞ', fmtInt(run.kills)));
    const doubled = !!run.rewardDoubled;
    goldVal.textContent = '+' + fmtInt((run.rewardGold || 0) * (doubled ? 2 : 1));
    goldMul.style.display = doubled ? '' : 'none';
    dbl.style.display = doubled || !(run.rewardGold > 0) ? 'none' : '';
    refreshGold();
  }

  return { scene: 'results', el, show() { waiting = false; dbl.classList.remove('disabled'); render(); } };
}
