// Zero-allocation uniform grid for circle entities ({x, y, r}).
// The grid covers a moving window (GRID x GRID cells) centred on the point
// given to clear(cx, cy); entities outside the window are clamped into edge
// cells, so queries stay correct (only slower) far from the centre.
// Entities with a radius larger than half a cell (bosses) go into a small
// linear "big" list so ordinary queries don't need a wider cell range.
const GRID = 64; // 64 cells * 64 units = 4096 world units window

export class SpatialHash {
  constructor(cellSize = 64, capacity = 1024) {
    this.cell = cellSize;
    this.inv = 1 / cellSize;
    this.cols = GRID;
    this.rows = GRID;
    this.heads = new Int32Array(GRID * GRID).fill(-1);
    this.next = new Int32Array(capacity);
    this.items = new Array(capacity).fill(null);
    this.capacity = capacity;
    this.n = 0;
    this.big = new Array(64).fill(null);
    this.nBig = 0;
    this.ox = -(GRID * cellSize) / 2; // world x of the window's left edge
    this.oy = -(GRID * cellSize) / 2;
  }

  // Empties the grid and re-centres the window (centre optional).
  clear(cx, cy) {
    this.heads.fill(-1);
    for (let i = 0; i < this.n; i++) this.items[i] = null;
    for (let i = 0; i < this.nBig; i++) this.big[i] = null;
    this.n = 0;
    this.nBig = 0;
    if (cx !== undefined) {
      const half = (GRID * this.cell) / 2;
      this.ox = Math.floor((cx - half) * this.inv) * this.cell;
      this.oy = Math.floor((cy - half) * this.inv) * this.cell;
    }
  }

  _cx(x) {
    let c = Math.floor((x - this.ox) * this.inv);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  _cy(y) {
    let c = Math.floor((y - this.oy) * this.inv);
    return c < 0 ? 0 : c >= this.rows ? this.rows - 1 : c;
  }

  insert(e) {
    if (e.r > this.cell * 0.5 && this.nBig < this.big.length) {
      this.big[this.nBig++] = e;
      return;
    }
    if (this.n >= this.capacity) return;
    const c = this._cy(e.y) * this.cols + this._cx(e.x);
    const i = this.n++;
    this.items[i] = e;
    this.next[i] = this.heads[c];
    this.heads[c] = i;
  }

  // Writes entities whose circle overlaps (x, y, r) into out; returns count.
  // Stops when out is full (out.length).
  query(x, y, r, out) {
    const max = out.length;
    let n = 0;
    // Small entities have radius <= cell/2: pad the search by that.
    const pad = r + this.cell * 0.5;
    const x0 = this._cx(x - pad), x1 = this._cx(x + pad);
    const y0 = this._cy(y - pad), y1 = this._cy(y + pad);
    const heads = this.heads, next = this.next, items = this.items, cols = this.cols;
    for (let cy = y0; cy <= y1; cy++) {
      const row = cy * cols;
      for (let cx = x0; cx <= x1; cx++) {
        let i = heads[row + cx];
        while (i !== -1) {
          const e = items[i];
          i = next[i];
          if (e.active === false) continue; // released since insert
          const dx = e.x - x, dy = e.y - y, rr = r + e.r;
          if (dx * dx + dy * dy < rr * rr) {
            out[n++] = e;
            if (n >= max) return n;
          }
        }
      }
    }
    for (let k = 0; k < this.nBig; k++) {
      const e = this.big[k];
      if (e.active === false) continue;
      const dx = e.x - x, dy = e.y - y, rr = r + e.r;
      if (dx * dx + dy * dy < rr * rr) {
        out[n++] = e;
        if (n >= max) return n;
      }
    }
    return n;
  }
}
