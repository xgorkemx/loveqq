// Screen layout: safe area + on-screen button geometry (CSS px). Called on resize / insets.
import { Native } from '../platform/native.js';

let probe = null;

function measureCssSafeArea(out) {
  out.l = out.t = out.r = out.b = 0;
  if (typeof document === 'undefined' || !document.body) return out;
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-left:env(safe-area-inset-left,0px);padding-top:env(safe-area-inset-top,0px);' +
      'padding-right:env(safe-area-inset-right,0px);padding-bottom:env(safe-area-inset-bottom,0px);';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  out.l = parseFloat(cs.paddingLeft) || 0;
  out.t = parseFloat(cs.paddingTop) || 0;
  out.r = parseFloat(cs.paddingRight) || 0;
  out.b = parseFloat(cs.paddingBottom) || 0;
  return out;
}

const cssSafe = { l: 0, t: 0, r: 0, b: 0 };

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

export function computeLayout(G) {
  const L = G.layout || (G.layout = {});
  if (!L.safe) {
    L.safe = { l: 0, t: 0, r: 0, b: 0 };
    L.dashBtn = { x: 0, y: 0, r: 40 };
    L.superBtn = { x: 0, y: 0, r: 36 };
    L.pauseBtn = { x: 0, y: 0, w: 40, h: 40 };
    L.scale = 1;
    L.ver = 0;
  }
  const W = G.viewW || (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const H = G.viewH || (typeof window !== 'undefined' ? window.innerHeight : 720);

  measureCssSafeArea(cssSafe);
  let n = null;
  try { n = Native && Native.getSafeArea ? Native.getSafeArea() : null; } catch (e) { n = null; }
  const s = L.safe;
  s.l = Math.max(cssSafe.l, (n && +n.l) || 0);
  s.t = Math.max(cssSafe.t, (n && +n.t) || 0);
  s.r = Math.max(cssSafe.r, (n && +n.r) || 0);
  s.b = Math.max(cssSafe.b, (n && +n.b) || 0);

  const scale = clamp(H / 411, 0.85, 1.45);
  L.scale = scale;

  // Thumb buttons, bottom-right.
  const r = clamp(H * 0.1, 38, 46);
  const margin = 14 * scale;
  const d = L.dashBtn;
  d.r = r;
  d.x = W - s.r - margin - r;
  d.y = H - s.b - margin - r;
  const sp = L.superBtn;
  sp.r = Math.round(r * 0.9);
  sp.x = d.x - r * 2.05;
  sp.y = d.y - r * 1.15;

  // Pause button, top-right under the XP bar.
  const p = L.pauseBtn;
  p.w = p.h = Math.round(38 * scale);
  p.x = W - s.r - 10 - p.w;
  p.y = s.t + Math.round(18 * scale);

  L.ver = (L.ver | 0) + 1;

  if (typeof document !== 'undefined') {
    const st = document.documentElement.style;
    st.setProperty('--safe-l', s.l + 'px');
    st.setProperty('--safe-t', s.t + 'px');
    st.setProperty('--safe-r', s.r + 'px');
    st.setProperty('--safe-b', s.b + 'px');
  }
  return L;
}
