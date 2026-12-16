// Native platform bridge (Android WebView) + browser mock. See PLAN.md §3 E.
//
// Android side: window.AndroidBridge (Kotlin NativeBridge, @JavascriptInterface).
//   Async results arrive via window.__nativeCallback(id, json)
//   Lifecycle/events arrive via window.__nativeEvent(name, json)
//     'pause'  -> bus 'app:pause'      'resume' -> bus 'app:resume'
//     'back'   -> bus 'app:back'       'insets' -> bus 'insets' ({l,t,r,b})
//     'ads'    -> bus 'ads:changed' (removed)
//
// Browser mock (no bridge): ads show a "TEST REKLAM" overlay. URL params:
//   ?mockAds=fail    -> rewarded returns false (no reward)
//   ?mockAds=instant -> no overlay / no delay (automated tests)
import { bus } from '../events.js';

const bridge = (typeof window !== 'undefined' && window.AndroidBridge) || null;
const MOCK_REMOVED_KEY = 'neonhorde.mock.adsRemoved';

let G_ = null;
let nextId = 1;
const callbacks = new Map();
const safe = { l: 0, t: 0, r: 0, b: 0 };
let adsRemoved = false;

function parseJson(v) {
  if (v == null) return null;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch (e) { return null; }
}

function register(fn) {
  const id = 'cb' + (nextId++);
  callbacks.set(id, fn);
  return id;
}

function setSafe(d) {
  if (!d) return;
  safe.l = +d.l || 0;
  safe.t = +d.t || 0;
  safe.r = +d.r || 0;
  safe.b = +d.b || 0;
}

function setAdsRemoved(removed) {
  removed = !!removed;
  const changed = removed !== adsRemoved;
  adsRemoved = removed;
  if (G_ && G_.save && G_.save.ads) G_.save.ads.removed = removed;
  if (changed) bus.emit('ads:changed', removed);
}

function mockParam() {
  try { return new URLSearchParams(window.location.search).get('mockAds') || ''; } catch (e) { return ''; }
}

function mockStorageGet() {
  try { return window.localStorage.getItem(MOCK_REMOVED_KEY) === '1'; } catch (e) { return false; }
}

// ------------------------------------------------------------------ mock ad overlay
let styleInjected = false;
function injectStyle() {
  if (styleInjected) return;
  styleInjected = true;
  const st = document.createElement('style');
  st.textContent = `
.nh-mockad{position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:18px;background:rgba(5,4,13,.94);
  color:#fff;font:700 22px/1.3 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  letter-spacing:.06em;text-align:center;user-select:none;-webkit-user-select:none;touch-action:none}
.nh-mockad__tag{padding:8px 18px;border:2px solid #ff2bd6;border-radius:10px;color:#ff7af0;
  box-shadow:0 0 18px #ff2bd6,inset 0 0 12px rgba(255,43,214,.4);text-shadow:0 0 10px #ff2bd6}
.nh-mockad__sub{font-size:15px;color:#9ff;opacity:.85}
.nh-mockad__bar{width:min(60vw,420px);height:6px;border-radius:3px;background:rgba(0,240,255,.15);overflow:hidden}
.nh-mockad__fill{height:100%;width:0;background:#00f0ff;box-shadow:0 0 10px #00f0ff;
  animation:nhMockAdFill var(--nh-dur,1.2s) linear forwards}
@keyframes nhMockAdFill{to{width:100%}}`;
  document.head.appendChild(st);
}

function mockOverlay(title, sub, ms, done) {
  if (mockParam() === 'instant' || typeof document === 'undefined' || !document.body) {
    setTimeout(done, 0);
    return;
  }
  injectStyle();
  const el = document.createElement('div');
  el.className = 'nh-mockad';
  el.innerHTML = '<div class="nh-mockad__tag"></div><div class="nh-mockad__sub"></div>' +
    '<div class="nh-mockad__bar"><div class="nh-mockad__fill"></div></div>';
  el.children[0].textContent = title;
  el.children[1].textContent = sub;
  el.style.setProperty('--nh-dur', (ms / 1000) + 's');
  // Swallow input so the game underneath doesn't react.
  const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
  el.addEventListener('pointerdown', stop);
  el.addEventListener('touchstart', stop, { passive: false });
  document.body.appendChild(el);
  setTimeout(() => {
    el.remove();
    done();
  }, ms);
}

// ------------------------------------------------------------------ public API
export const Native = {
  isNative: !!bridge,

  /** cb(ok:boolean) — ok only if the reward was earned. */
  showRewarded(placement, cb) {
    const fn = typeof cb === 'function' ? cb : () => {};
    if (bridge) {
      const id = register((d) => fn(!!(d && d.ok)));
      try { bridge.showRewarded(id, String(placement || '')); } catch (e) { callbacks.delete(id); fn(false); }
      return;
    }
    const fail = mockParam() === 'fail';
    mockOverlay('TEST REKLAM — ödül 1.2 sn', String(placement || 'rewarded'), 1200, () => fn(!fail));
  },

  /** cb() — always called (after dismiss / failure / suppressed). */
  showInterstitial(cb) {
    const fn = typeof cb === 'function' ? cb : () => {};
    if (Native.isAdsRemoved()) { setTimeout(fn, 0); return; }
    if (bridge) {
      const id = register(() => fn());
      try { bridge.showInterstitial(id); } catch (e) { callbacks.delete(id); fn(); }
      return;
    }
    mockOverlay('TEST REKLAM', 'geçiş reklamı', 1200, () => fn());
  },

  /** cb(ok:boolean) */
  purchaseRemoveAds(cb) {
    const fn = typeof cb === 'function' ? cb : () => {};
    if (bridge) {
      const id = register((d) => {
        const ok = !!(d && d.ok);
        if (ok) setAdsRemoved(true);
        fn(ok);
      });
      try { bridge.purchaseRemoveAds(id); } catch (e) { callbacks.delete(id); fn(false); }
      return;
    }
    try { window.localStorage.setItem(MOCK_REMOVED_KEY, '1'); } catch (e) { /* ignore */ }
    setAdsRemoved(true);
    setTimeout(() => fn(true), 0);
  },

  /** cb(removed:boolean) */
  restorePurchases(cb) {
    const fn = typeof cb === 'function' ? cb : () => {};
    if (bridge) {
      const id = register((d) => {
        if (d && d.ok) setAdsRemoved(!!d.removed);
        fn(Native.isAdsRemoved());
      });
      try { bridge.restorePurchases(id); } catch (e) { callbacks.delete(id); fn(Native.isAdsRemoved()); }
      return;
    }
    setAdsRemoved(mockStorageGet());
    setTimeout(() => fn(adsRemoved), 0);
  },

  isAdsRemoved() {
    if (bridge) {
      try { adsRemoved = !!bridge.isAdsRemoved(); } catch (e) { /* keep cached */ }
      return adsRemoved;
    }
    return mockStorageGet();
  },

  /** {l,t,r,b} in CSS px. Returns a cached object (do not mutate). */
  getSafeArea() {
    if (bridge) {
      try { setSafe(parseJson(bridge.getSafeArea())); } catch (e) { /* keep cached */ }
    }
    return safe;
  },

  vibrate(ms) {
    ms = Math.max(1, Math.min(1000, (ms | 0) || 20));
    if (G_ && G_.save && G_.save.settings && G_.save.settings.vibration === false) return;
    if (bridge) { try { bridge.vibrate(ms); } catch (e) { /* ignore */ } return; }
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ }
  },

  exitApp() {
    if (bridge) { try { bridge.exitApp(); } catch (e) { /* ignore */ } return; }
    console.log('[Native] exitApp (no-op in browser)');
  },

  log(msg) {
    if (bridge) { try { bridge.log(String(msg)); } catch (e) { /* ignore */ } return; }
    console.log('[Native]', msg);
  },
};

// Native -> JS entry points (installed at module load so nothing is missed).
if (typeof window !== 'undefined') {
  window.Native = Native;

  window.__nativeCallback = (id, data) => {
    const fn = callbacks.get(id);
    if (!fn) return;
    callbacks.delete(id);
    try { fn(parseJson(data)); } catch (e) { console.error('[Native] callback error', e); }
  };

  window.__nativeEvent = (name, data) => {
    const d = parseJson(data);
    switch (name) {
      case 'pause': bus.emit('app:pause'); break;
      case 'resume': bus.emit('app:resume'); break;
      case 'back': bus.emit('app:back'); break;
      case 'insets': setSafe(d); bus.emit('insets', safe); break;
      case 'ads': setAdsRemoved(!!(d && d.removed)); break;
      default: break;
    }
  };
}

export function initNative(G) {
  G_ = G;
  adsRemoved = Native.isAdsRemoved();
  if (G.save && G.save.ads) {
    // Native/IAP state is authoritative; a stale save flag can't grant ad removal on its own
    // in native builds. In the browser, a saved flag is mirrored into the mock store.
    if (bridge) G.save.ads.removed = adsRemoved;
    else if (G.save.ads.removed && !adsRemoved) {
      try { window.localStorage.setItem(MOCK_REMOVED_KEY, '1'); } catch (e) { /* ignore */ }
      adsRemoved = true;
    } else G.save.ads.removed = adsRemoved;
  }
  if (bridge) Native.getSafeArea();
  return Native;
}

export default Native;
