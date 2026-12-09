/**
 * 自研最小堆（二叉堆）
 * ------------------------------------------------------------
 * 对应原始 C++ 源码中的 MinHeap：Dijkstra 的优先队列。
 *   - 以 dist 为关键字的小根堆，数组存储
 *   - push：上浮 up，O(log n)
 *   - pop：堆顶出堆后下沉 down，O(log n)
 *   - top：O(1)
 * Dijkstra 采用"懒删除"：同一节点可能被多次入堆，弹出时用 done 数组跳过。
 */
export class MinHeap {
  /** @param {number} initialCapacity */
  constructor(initialCapacity = 16) {
    this._a = new Array(Math.max(1, initialCapacity));
    this._len = 0;
    this._cap = this._a.length;
  }

  _reserve(n) {
    if (n <= this._cap) return;
    let cap = this._cap;
    while (cap < n) cap *= 2;
    const next = new Array(cap);
    for (let i = 0; i < this._len; i += 1) next[i] = this._a[i];
    this._a = next;
    this._cap = cap;
  }

  _swap(i, j) {
    const t = this._a[i];
    this._a[i] = this._a[j];
    this._a[j] = t;
  }

  _up(i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this._a[parent].dist <= this._a[i].dist) break;
      this._swap(parent, i);
      i = parent;
    }
  }

  _down(i) {
    for (;;) {
      const left = 2 * i + 1;
      const right = left + 1;
      let min = i;
      if (left < this._len && this._a[left].dist < this._a[min].dist) min = left;
      if (right < this._len && this._a[right].dist < this._a[min].dist) min = right;
      if (min === i) break;
      this._swap(i, min);
      i = min;
    }
  }

  push(node) {
    if (this._len === this._cap) this._reserve(this._cap * 2);
    this._a[this._len] = node;
    this._up(this._len);
    this._len += 1;
  }

  pop() {
    if (this._len === 0) return undefined;
    const top = this._a[0];
    this._len -= 1;
    if (this._len > 0) {
      this._a[0] = this._a[this._len];
      this._down(0);
    }
    this._a[this._len] = undefined;
    return top;
  }

  top() {
    return this._len === 0 ? undefined : this._a[0];
  }

  isEmpty() {
    return this._len === 0;
  }

  get size() {
    return this._len;
  }

  /** 堆数组快照（用于教学展示堆结构） */
  toArray() {
    return this._a.slice(0, this._len);
  }
}
