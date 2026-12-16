// Fixed 60 Hz simulation with an accumulator; render once per rAF.
// G.timeScale speeds up the simulation (test fast-forward).
const DT = 1 / 60;
const MAX_DELTA = 0.25; // clamp long gaps (tab resume, debugger)

export function createLoop({ update, render, G }) {
  let running = false;
  let last = 0;
  let acc = 0;
  let rafId = 0;
  const perf = G.perf;

  function record(t0, t1, t2, steps) {
    perf.updateMs = t1 - t0;
    perf.renderMs = t2 - t1;
    perf.steps = steps;
    perf.frameMs[perf.idx] = t2 - t0;
    perf.idx = (perf.idx + 1) % perf.frameMs.length;
  }

  function rethrow(err) {
    // Surface the error (console / test harness) without killing rAF.
    setTimeout(() => { throw err; }, 0);
  }

  function frame(now) {
    if (!running) return;
    rafId = requestAnimationFrame(frame); // schedule first: an exception can't stop the loop
    let delta = (now - last) / 1000;
    last = now;
    if (!(delta > 0)) delta = 0;
    if (delta > MAX_DELTA) delta = MAX_DELTA;

    const ts = G.timeScale > 0 ? G.timeScale : 0;
    const maxSteps = Math.max(1, Math.ceil(5 * ts));
    acc += delta * ts;

    let steps = 0;
    const t0 = performance.now();
    try {
      while (acc >= DT && steps < maxSteps) {
        update(DT);
        acc -= DT;
        steps++;
      }
      if (acc >= DT) acc = acc % DT; // drop backlog we can't catch up on
      const t1 = performance.now();
      render(acc / DT);
      record(t0, t1, performance.now(), steps);
    } catch (err) {
      acc = 0;
      rethrow(err);
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      acc = 0;
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(rafId);
    },
    // Synchronously run n fixed steps + one render (tests / fast-forward).
    step(n) {
      n = n | 0;
      const t0 = performance.now();
      for (let i = 0; i < n; i++) update(DT);
      const t1 = performance.now();
      render(0);
      record(t0, t1, performance.now(), n);
    },
  };
}
