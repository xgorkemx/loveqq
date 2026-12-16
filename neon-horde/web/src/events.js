// Event bus — positional args, no per-emit allocation.
const listeners = Object.create(null);

export const bus = {
  on(name, fn) {
    (listeners[name] || (listeners[name] = [])).push(fn);
    return fn;
  },
  off(name, fn) {
    const l = listeners[name];
    if (!l) return;
    const i = l.indexOf(fn);
    if (i >= 0) l.splice(i, 1);
  },
  emit(name, a, b, c, d) {
    const l = listeners[name];
    if (!l) return;
    for (let i = 0; i < l.length; i++) l[i](a, b, c, d);
  },
};
