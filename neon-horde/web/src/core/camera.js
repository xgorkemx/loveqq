// Camera: follows the player; zoom keeps VIEW_WORLD_HEIGHT world units visible.
import { VIEW_WORLD_HEIGHT } from '../state.js';

function zoomOf(G) {
  return G.viewH > 0 ? G.viewH / VIEW_WORLD_HEIGHT : 1;
}

export function updateCamera(G, dt) {
  const cam = G.camera;
  cam.zoom = zoomOf(G);
  const p = G.player;
  if (!p) return;
  const k = Math.min(1, dt * 9);
  cam.x += (p.x - cam.x) * k;
  cam.y += (p.y - cam.y) * k;
}

// Expects the dpr transform already set on ctx (game.js render).
export function applyCamera(ctx, G) {
  const cam = G.camera;
  const z = (cam.zoom = zoomOf(G));
  ctx.translate(G.viewW * 0.5, G.viewH * 0.5);
  ctx.scale(z, z);
  ctx.translate(-cam.x + G.shake.x, -cam.y + G.shake.y);
}

export function viewHalfW(G) {
  return (G.viewW * 0.5) / zoomOf(G);
}

export function viewHalfH(G) {
  return (G.viewH * 0.5) / zoomOf(G);
}

export function isOnScreen(G, x, y, margin) {
  const z = zoomOf(G);
  const m = margin || 0;
  const cam = G.camera;
  return Math.abs(x - cam.x) < (G.viewW * 0.5) / z + m &&
         Math.abs(y - cam.y) < (G.viewH * 0.5) / z + m;
}

// Point just outside the visible screen in direction `ang` from the camera
// centre: the ray hits the screen rectangle, then is pushed out by `margin`.
// (A plain ellipse through the edge midpoints would put diagonal spawns
// inside the screen corners; this ring is wide horizontally, short vertically.)
// Writes into out.x / out.y (no allocation).
export function ellipsePoint(G, ang, margin, out) {
  const cam = G.camera;
  const c = Math.cos(ang), s = Math.sin(ang);
  const hw = viewHalfW(G), hh = viewHalfH(G);
  const tx = Math.abs(c) > 1e-4 ? hw / Math.abs(c) : 1e9;
  const ty = Math.abs(s) > 1e-4 ? hh / Math.abs(s) : 1e9;
  const t = (tx < ty ? tx : ty) + margin;
  out.x = cam.x + c * t;
  out.y = cam.y + s * t;
  return out;
}
