// Touch (floating joystick + action buttons) and keyboard input.
import { bus } from '../events.js';

const JOY_R = 60;        // joystick radius, CSS px
const DEADZONE = 0.12;

let G_ = null;
let joyId = -1;          // pointerId driving the joystick (-1 none)
let joyX = 0, joyY = 0;  // joystick output in [-1, 1]
const keys = {
  left: false, right: false, up: false, down: false,
};

function isInteractive(t) {
  return !!(t && t.closest && t.closest('button, a, input, select, textarea, label, [data-noinput]'));
}

function resetJoy() {
  const j = G_.input.joy;
  j.active = false;
  joyId = -1;
  joyX = joyY = 0;
}

function hit(btn, x, y, scale) {
  if (!btn || !(btn.r > 0)) return false;
  const dx = x - btn.x, dy = y - btn.y, r = btn.r * scale;
  return dx * dx + dy * dy <= r * r;
}

function onDown(ev) {
  const G = G_;
  const x = ev.clientX, y = ev.clientY, id = ev.pointerId;
  if (G.uiPointer && G.uiPointer('down', x, y, id)) return;
  if (G.scene !== 'playing' || isInteractive(ev.target)) return;
  if (ev.cancelable) ev.preventDefault();

  const L = G.layout || {};
  // Buttons take priority wherever they are; then halves of the screen.
  if (hit(L.superBtn, x, y, 1.25)) { G.input.superBtn = true; return; }
  if (hit(L.dashBtn, x, y, 1.25)) { G.input.dash = true; return; }
  if (x < G.viewW * 0.5) {
    if (joyId !== -1) return;
    const j = G.input.joy;
    joyId = id;
    j.active = true;
    j.bx = j.kx = x;
    j.by = j.ky = y;
    joyX = joyY = 0;
  } else {
    G.input.dash = true; // generous fallback: tap anywhere on the right = dash
  }
}

function onMove(ev) {
  const G = G_;
  const x = ev.clientX, y = ev.clientY, id = ev.pointerId;
  if (G.uiPointer && G.uiPointer('move', x, y, id)) return;
  if (id !== joyId) return;
  if (ev.cancelable) ev.preventDefault();
  const j = G.input.joy;
  let dx = x - j.bx, dy = y - j.by;
  let d = Math.sqrt(dx * dx + dy * dy);
  // Floating base: drag it along when the finger goes well past the rim.
  const follow = JOY_R * 1.3;
  if (d > follow) {
    const k = (d - follow) / d;
    j.bx += dx * k;
    j.by += dy * k;
    dx = x - j.bx; dy = y - j.by;
    d = follow;
  }
  if (d > JOY_R) {
    j.kx = j.bx + (dx / d) * JOY_R;
    j.ky = j.by + (dy / d) * JOY_R;
  } else {
    j.kx = x;
    j.ky = y;
  }
  const m = Math.min(1, d / JOY_R);
  if (m < DEADZONE || d === 0) {
    joyX = joyY = 0;
  } else {
    const s = (m - DEADZONE) / (1 - DEADZONE) / d;
    joyX = dx * s;
    joyY = dy * s;
  }
}

function onUp(ev) {
  const G = G_;
  const id = ev.pointerId;
  // Always release our own tracking, even if the UI consumes the event.
  if (id === joyId) resetJoy();
  if (G.uiPointer) G.uiPointer('up', ev.clientX, ev.clientY, id);
}

function setKey(code, down) {
  switch (code) {
    case 'KeyA': case 'ArrowLeft': keys.left = down; return true;
    case 'KeyD': case 'ArrowRight': keys.right = down; return true;
    case 'KeyW': case 'ArrowUp': keys.up = down; return true;
    case 'KeyS': case 'ArrowDown': keys.down = down; return true;
  }
  return false;
}

function onKeyDown(ev) {
  if (isInteractive(ev.target) && ev.target.tagName !== 'BUTTON') return;
  const G = G_;
  const code = ev.code;
  if (setKey(code, true)) {
    if (G.scene === 'playing') ev.preventDefault();
    return;
  }
  if (ev.repeat) return;
  switch (code) {
    case 'Space':
      if (G.scene === 'playing') { G.input.dash = true; ev.preventDefault(); }
      break;
    case 'KeyE':
      if (G.scene === 'playing') G.input.superBtn = true;
      break;
    case 'Escape': case 'KeyP':
      bus.emit('app:back');
      break;
  }
}

function onKeyUp(ev) {
  setKey(ev.code, false);
}

function clearKeys() {
  keys.left = keys.right = keys.up = keys.down = false;
}

function onTouch(ev) {
  // Block scroll / pinch-zoom while playing (DOM controls stay usable).
  if (G_.scene === 'playing' && ev.cancelable && !isInteractive(ev.target)) ev.preventDefault();
}

export function initInput(G) {
  G_ = G;
  if (G.canvas) G.canvas.style.touchAction = 'none';
  window.addEventListener('pointerdown', onDown, { passive: false });
  window.addEventListener('pointermove', onMove, { passive: false });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('touchstart', onTouch, { passive: false });
  window.addEventListener('touchmove', onTouch, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { clearKeys(); resetJoy(); });
  bus.on('scene', () => {
    // Leaving / entering play: drop held sticks and stale edge triggers.
    resetJoy();
    clearKeys();
    G.input.dash = false;
    G.input.superBtn = false;
  });
}

// Merge keyboard + joystick into G.input.mx/my (called every fixed step).
export function updateInput(G) {
  let kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  let ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  if (kx !== 0 && ky !== 0) { kx *= Math.SQRT1_2; ky *= Math.SQRT1_2; }
  let mx = kx + joyX, my = ky + joyY;
  const l2 = mx * mx + my * my;
  if (l2 > 1) { const l = Math.sqrt(l2); mx /= l; my /= l; }
  G.input.mx = mx;
  G.input.my = my;
}
