/**
 * 自研顺序表（动态数组）
 * ------------------------------------------------------------
 * 对应原始 C++ 源码中的 Vector<T>：
 *   - 连续内存 + 容量倍增，push_back 分摊 O(1)
 *   - 支持按下标随机访问 O(1)
 *   - 插入 / 删除需要搬移元素，O(n)
 *
 * 课程设计要求核心结构自行实现，因此这里没有直接使用 JS 数组的
 * 全部能力，只保留顺序表应有的接口，并在内部维护 capacity / length。
 */
export class Vector {
  /**
   * @param {number} initialCapacity 初始容量
   */
  constructor(initialCapacity = 4) {
    this._data = new Array(Math.max(1, initialCapacity));
    this._len = 0;
    this._cap = this._data.length;
  }

  /** 当前元素个数 O(1) */
  get size() {
    return this._len;
  }

  /** 是否为空 O(1) */
  isEmpty() {
    return this._len === 0;
  }

  /** 当前容量 O(1) */
  get capacity() {
    return this._cap;
  }

  /** 扩容到至少 n，容量倍增策略，分摊 O(1) */
  reserve(n) {
    if (n <= this._cap) return;
    let cap = this._cap;
    while (cap < n) cap *= 2;
    const next = new Array(cap);
    for (let i = 0; i < this._len; i += 1) next[i] = this._data[i];
    this._data = next;
    this._cap = cap;
  }

  /** 尾部追加 O(1) 分摊 */
  push_back(value) {
    if (this._len === this._cap) this.reserve(this._cap * 2);
    this._data[this._len] = value;
    this._len += 1;
    return this._len - 1;
  }

  /** 随机访问 O(1)，越界返回 undefined */
  get(index) {
    if (index < 0 || index >= this._len) return undefined;
    return this._data[index];
  }

  /** 下标赋值 O(1) */
  set(index, value) {
    if (index < 0 || index >= this._len) return false;
    this._data[index] = value;
    return true;
  }

  /** 在 index 处插入，搬移 O(n) */
  insertAt(index, value) {
    if (index < 0 || index > this._len) return false;
    if (this._len === this._cap) this.reserve(this._cap * 2);
    for (let i = this._len; i > index; i -= 1) this._data[i] = this._data[i - 1];
    this._data[index] = value;
    this._len += 1;
    return true;
  }

  /** 删除下标元素，搬移 O(n) */
  removeAt(index) {
    if (index < 0 || index >= this._len) return undefined;
    const removed = this._data[index];
    for (let i = index; i < this._len - 1; i += 1) this._data[i] = this._data[i + 1];
    this._len -= 1;
    this._data[this._len] = undefined;
    return removed;
  }

  /** 线性查找 O(n) */
  findIndex(predicate) {
    for (let i = 0; i < this._len; i += 1) {
      if (predicate(this._data[i], i)) return i;
    }
    return -1;
  }

  /** 原地清空，O(1)（容量保留） */
  clear() {
    this._len = 0;
  }

  /** 转普通数组（只读副本，供输出/序列化） */
  toArray() {
    const out = new Array(this._len);
    for (let i = 0; i < this._len; i += 1) out[i] = this._data[i];
    return out;
  }

  /** 支持 for...of 遍历 */
  *[Symbol.iterator]() {
    for (let i = 0; i < this._len; i += 1) yield this._data[i];
  }

  /** 归并排序视图：返回按比较器排序的副本，不改变原表 */
  sortedCopy(compare) {
    const copy = this.toArray();
    mergeSort(copy, compare);
    return copy;
  }
}

/**
 * 归并排序（辅助工具，用于"按距离排序"等结果输出）
 * 时间 O(n log n)，空间 O(n)，稳定排序。
 */
export function mergeSort(array, compare) {
  if (array.length <= 1) return array;
  const mid = array.length >> 1;
  const left = mergeSort(array.slice(0, mid), compare);
  const right = mergeSort(array.slice(mid), compare);
  let i = 0;
  let j = 0;
  let k = 0;
  while (i < left.length && j < right.length) {
    if (compare(left[i], right[j]) <= 0) array[k++] = left[i++];
    else array[k++] = right[j++];
  }
  while (i < left.length) array[k++] = left[i++];
  while (j < right.length) array[k++] = right[j++];
  return array;
}
