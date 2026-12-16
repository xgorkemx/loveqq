// Death screen with rewarded revive.
import { G } from '../../state.js';
import { revive, declineRevive } from '../../game.js';
import { Native } from '../../platform/native.js';
import { h, add, btn } from '../dom.js';

export function createGameOver() {
  const el = h('section', 'screen screen-dim screen-gameover');
  el.dataset.scene = 'gameover';
  const sub = h('div', 'sub-title');
  const reviveBtn = btn('REKLAMLA DİRİL', 'green', () => {
    if (waiting) return;
    waiting = true;
    reviveBtn.classList.add('disabled');
    try {
      Native.showRewarded('revive', (ok) => {
        waiting = false;
        reviveBtn.classList.remove('disabled');
        if (ok) revive();
      });
    } catch (e) { waiting = false; reviveBtn.classList.remove('disabled'); }
  }, 'btn-lg btn-ad');
  const giveUp = btn('VAZGEÇ', 'ghost', () => { if (!waiting) declineRevive(); }, 'btn-md');
  const cont = btn('DEVAM', 'cyan', () => declineRevive(), 'btn-lg');
  add(el, add(h('div', 'go-wrap'),
    h('h2', 'big-title t-mag glitch', 'YOK OLDUN'),
    sub,
    add(h('div', 'go-actions'), reviveBtn, giveUp, cont)));

  let waiting = false;

  function show() {
    waiting = false;
    reviveBtn.classList.remove('disabled');
    const run = G.run;
    const canRevive = run && !run.revived;
    reviveBtn.style.display = canRevive ? '' : 'none';
    giveUp.style.display = canRevive ? '' : 'none';
    cont.style.display = canRevive ? 'none' : '';
    sub.textContent = canRevive ? 'Bir şans daha? Kısa bir reklam izle, tam canla geri dön.' : 'Bu sefer olmadı.';
  }

  return { scene: 'gameover', el, show };
}
