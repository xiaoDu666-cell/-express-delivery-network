/**
 * 自研链式队列（先进先出）
 * ------------------------------------------------------------
 * 对应原始 C++ 源码中的 Queue<T>：单链表 + 头尾指针。
 *   - 入队 enqueue：O(1)
 *   - 出队 dequeue：O(1)
 *   - 队首 front：O(1)
 * 用于 BFS 的逐层扩展，以及站点收件队列的调度模拟。
 */
export class LinkedQueue {
  constructor() {
    this._head = null;
    this._tail = null;
    this._size = 0;
  }

  /** O(1) */
  enqueue(value) {
    const node = { value, next: null };
    if (this._head === null) {
      this._head = node;
      this._tail = node;
    } else {
      this._tail.next = node;
      this._tail = node;
    }
    this._size += 1;
    return this._size;
  }

  /** O(1)，空队列返回 undefined */
  dequeue() {
    if (this._head === null) return undefined;
    const node = this._head;
    this._head = node.next;
    if (this._head === null) this._tail = null;
    this._size -= 1;
    return node.value;
  }

  /** O(1) */
  front() {
    return this._head === null ? undefined : this._head.value;
  }

  /** O(1) */
  get size() {
    return this._size;
  }

  isEmpty() {
    return this._size === 0;
  }

  /** O(n)，用于快照输出 */
  toArray() {
    const out = [];
    for (let p = this._head; p !== null; p = p.next) out.push(p.value);
    return out;
  }

  /** O(n) */
  clear() {
    this._head = null;
    this._tail = null;
    this._size = 0;
  }
}
