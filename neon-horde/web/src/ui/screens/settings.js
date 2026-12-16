// Settings panel (modal, not a scene). Opened from menu or pause.
import { bus } from '../../events.js';
import { G } from '../../state.js';
import { h, add, btn, tap, save } from '../dom.js';

let el = null;
let open = false;
const rows = {};
const lastVol = { sfx: 1, music: 0.7 };

function settings() { return G.save.settings; }

function changed() {
  save();
  bus.emit('settings:changed', settings());
}

function toggle(onChange) {
  const t = h('button', 'toggle');
  t.type = 'button';
  add(t, h('span', 'knob'));
  tap(t, () => onChange(!t.classList.contains('on')));
  return t;
}

function volumeRow(key, label) {
  const row = h('div', 'set-row');
  const tg = toggle((on) => {
    const s = settings();
    if (on) s[key] = lastVol[key] > 0.05 ? lastVol[key] : 0.7;
    else { if (s[key] > 0) lastVol[key] = s[key]; s[key] = 0; }
    sync();
    changed();
  });
  const range = h('input', 'range');
  range.type = 'range';
  range.min = '0'; range.max = '100'; range.step = '5';
  range.addEventListener('input', () => {
    const v = (+range.value) / 100;
    settings()[key] = v;
    if (v > 0) lastVol[key] = v;
    tg.classList.toggle('on', v > 0);
  });
  range.addEventListener('change', () => { bus.emit('ui:click'); changed(); });
  add(row, h('span', 'set-label', label), range, tg);
  rows[key] = { tg, range };
  return row;
}

function boolRow(key, label) {
  const row = h('div', 'set-row');
  const tg = toggle((on) => { settings()[key] = on; sync(); changed(); });
  add(row, h('span', 'set-label', label), h('div', 'spacer'), tg);
  rows[key] = { tg };
  return row;
}

function sync() {
  const s = settings();
  for (const key of ['sfx', 'music']) {
    const v = typeof s[key] === 'number' ? s[key] : (s[key] ? 1 : 0);
    rows[key].tg.classList.toggle('on', v > 0);
    rows[key].range.value = String(Math.round(v * 100));
  }
  rows.vibration.tg.classList.toggle('on', !!s.vibration);
  rows.showFps.tg.classList.toggle('on', !!s.showFps);
}

export function createSettings() {
  el = h('section', 'modal settings');
  const panel = h('div', 'panel panel-mag settings-panel');
  add(panel,
    h('h2', 'panel-title', 'AYARLAR'),
    volumeRow('sfx', 'SES EFEKTLERİ'),
    volumeRow('music', 'MÜZİK'),
    boolRow('vibration', 'TİTREŞİM'),
    boolRow('showFps', 'FPS GÖSTER'),
    add(h('div', 'panel-actions'), btn('KAPAT', 'mag', closeSettings)));
  add(el, panel);
  el.addEventListener('click', (e) => { if (e.target === el) closeSettings(); });
  return el;
}

export function openSettings() {
  if (!el) return;
  const s = settings();
  if (s.sfx > 0) lastVol.sfx = s.sfx;
  if (s.music > 0) lastVol.music = s.music;
  sync();
  open = true;
  el.classList.add('on');
}

export function closeSettings() {
  if (!el) return;
  open = false;
  el.classList.remove('on');
}

export function isSettingsOpen() { return open; }
