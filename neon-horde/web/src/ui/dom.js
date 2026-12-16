// Small DOM helpers for the menu/overlay screens (not used in the frame loop).
import { bus } from '../events.js';
import { G } from '../state.js';
import { getSprite } from '../fx/sprites.js';
import { Native } from '../platform/native.js';
import { writeSave } from './save.js';

export function h(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

export function add(parent, ...kids) {
  for (const k of kids) if (k) parent.appendChild(k);
  return parent;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** Feedback for every UI press: click sound (audio agent) + optional haptic. */
export function feedback() {
  bus.emit('ui:click');
  const s = G.save;
  if (s && s.settings && s.settings.vibration) {
    try { Native.vibrate(15); } catch (e) { /* ignore */ }
  }
}

/** Neon button. variant: cyan | mag | yel | green | ghost. */
export function btn(label, variant, onTap, extraCls) {
  const b = h('button', 'btn btn-' + (variant || 'cyan') + (extraCls ? ' ' + extraCls : ''));
  b.type = 'button';
  if (label != null) b.textContent = label;
  if (onTap) tap(b, onTap);
  return b;
}

export function tap(el, fn) {
  el.addEventListener('click', (ev) => {
    if (el.disabled || el.classList.contains('disabled')) return;
    ev.stopPropagation();
    feedback();
    fn(ev);
  });
  return el;
}

/** Canvas icon from fx/sprites (falls back to a drawn disc). cssSize = box in CSS px. */
export function iconCanvas(icon, cssSize, cls) {
  const shape = (icon && icon.shape) || 'orb';
  const color = (icon && icon.color) || '#00f0ff';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const c = h('canvas', 'icon' + (cls ? ' ' + cls : ''));
  c.width = Math.round(cssSize * dpr);
  c.height = Math.round(cssSize * dpr);
  c.style.width = cssSize + 'px';
  c.style.height = cssSize + 'px';
  const x = c.getContext('2d');
  let s = null;
  try { s = getSprite(shape, color, Math.round(cssSize * 0.32)); } catch (e) { s = null; }
  if (s && s.img) {
    const size = s.size || (s.half ? s.half * 2 : s.img.width);
    // scale so the visible shape (s.radius) fills ~42% of the box; glow may be cropped a bit
    const d = s.radius > 0 ? Math.min(size * ((cssSize * 0.42) / s.radius), cssSize * 1.6) * dpr : cssSize * dpr;
    x.drawImage(s.img, (c.width - d) / 2, (c.height - d) / 2, d, d);
  } else {
    x.shadowColor = color;
    x.shadowBlur = 8 * dpr;
    x.fillStyle = color;
    x.beginPath();
    x.arc(c.width / 2, c.height / 2, c.width * 0.3, 0, Math.PI * 2);
    x.fill();
  }
  return c;
}

/** Gold badge with live-updating amount. */
const goldEls = [];
export function goldBadge(cls) {
  const wrap = h('div', 'gold-badge' + (cls ? ' ' + cls : ''));
  wrap.appendChild(iconCanvas({ shape: 'coin', color: '#ffe14d' }, 22));
  const span = h('span', 'gold-amt', fmtInt(G.save ? G.save.gold : 0));
  wrap.appendChild(span);
  goldEls.push(span);
  return wrap;
}
export function refreshGold() {
  const v = fmtInt(G.save ? G.save.gold : 0);
  for (let i = 0; i < goldEls.length; i++) goldEls[i].textContent = v;
}

export function fmtInt(n) {
  n = Math.floor(n || 0);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function fmtTime(t) {
  const sec = Math.max(0, Math.floor(t || 0));
  const m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

/** Content collections may be maps or arrays. */
export function values(coll) {
  if (!coll) return [];
  if (Array.isArray(coll)) return coll.slice();
  const out = [];
  for (const k in coll) {
    const v = coll[k];
    if (v && typeof v === 'object') { if (!v.id) v.id = k; out.push(v); }
  }
  return out;
}

export function lookup(coll, id) {
  if (!coll || id == null) return null;
  if (Array.isArray(coll)) { for (const v of coll) if (v && v.id === id) return v; return null; }
  return coll[id] || null;
}

export function iconOf(def, fallbackColor) {
  if (!def) return { shape: 'orb', color: fallbackColor || '#00f0ff' };
  if (def.icon && def.icon.shape) return def.icon;
  return { shape: def.shape || 'orb', color: def.color || fallbackColor || '#00f0ff' };
}

export function save() {
  writeSave(G.save);
  refreshGold();
}

let toastEl = null, toastTimer = 0;
export function toast(msg) {
  if (!toastEl) {
    toastEl = h('div', 'toast');
    document.getElementById('ui').appendChild(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 1800);
}

export function adsRemoved() {
  let n = false;
  try { n = !!Native.isAdsRemoved(); } catch (e) { n = false; }
  return !!(G.save && G.save.ads && G.save.ads.removed) || n;
}
