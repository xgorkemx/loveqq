// Fixed-capacity object pool. All objects are created up front.
// Active objects live densely in list[0..count-1]; release() swap-removes
// using obj._pi, so iterate backwards: for (i = count - 1; i >= 0; i--).
export class Pool {
  constructor(factory, capacity) {
    this.factory = factory;
    this.capacity = capacity;
    this.list = new Array(capacity);
    this.count = 0;
    for (let i = 0; i < capacity; i++) {
      const o = factory.create();
      o.active = false;
      o._pi = i;
      this.list[i] = o;
    }
  }

  // Returns a reset, active object or null when the pool is full.
  alloc() {
    if (this.count >= this.capacity) return null;
    const o = this.list[this.count];
    o._pi = this.count;
    this.count++;
    this.factory.reset(o);
    o.active = true;
    return o;
  }

  release(o) {
    if (!o.active) return;
    o.active = false;
    const i = o._pi;
    const lastIdx = this.count - 1;
    const last = this.list[lastIdx];
    this.list[i] = last;
    last._pi = i;
    this.list[lastIdx] = o;
    o._pi = lastIdx;
    this.count = lastIdx;
  }

  clear() {
    for (let i = 0; i < this.count; i++) this.list[i].active = false;
    this.count = 0;
  }
}
