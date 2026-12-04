/**
 * 自研散列表（链地址法）
 * ------------------------------------------------------------
 * 对应原始 C++ 源码中的 HashTable：用于"实体编号 -> 内部下标"的索引。
 *   - 桶数组容量取质数（默认 257），装填因子 alpha = n / capacity
 *   - 插入 / 查找 / 删除平均 O(1 + alpha)
 *   - 冲突以单链表挂接，删除需要维护前驱指针
 *
 * 相比 JS Map 的意义：显式实现散列函数、冲突链与装填因子统计，
 * 便于在界面上展示"查找探测次数"和负载情况。
 */
export class HashTable {
  /**
   * @param {number} capacity 桶数量（建议质数）
   */
  constructor(capacity = 257) {
    this._cap = Math.max(3, capacity | 0);
    this._buckets = new Array(this._cap);
    for (let i = 0; i < this._cap; i += 1) this._buckets[i] = null;
    this._size = 0;
    this._collisions = 0; // 发生冲突的插入次数
    this._probes = 0; // 累计链上比较次数（统计用）
    this._ops = 0; // 累计查找/插入操作次数
  }

  /** 乘法散列：先做 32 位整数混合，再对桶数取模 */
  _hash(key) {
    const k = Math.trunc(Number(key));
    const mixed = Math.imul(k ^ (k >>> 16), 0x45d9f3b);
    const mixed2 = Math.imul(mixed ^ (mixed >>> 16), 0x45d9f3b);
    const h = (mixed2 ^ (mixed2 >>> 16)) >>> 0;
    return h % this._cap;
  }

  /** 平均 O(1)，返回布尔值表示是否插入成功（重复键返回 false） */
  insert(key, value) {
    this._ops += 1;
    const bucket = this._hash(key);
    let probes = 0;
    for (let p = this._buckets[bucket]; p !== null; p = p.next) {
      probes += 1;
      if (p.key === key) {
        this._probes += probes;
        return false;
      }
    }
    if (this._buckets[bucket] !== null) this._collisions += 1;
    this._buckets[bucket] = { key, value, next: this._buckets[bucket] };
    this._size += 1;
    this._probes += probes;
    return true;
  }

  /** 平均 O(1)，未找到返回 undefined（以 has 区分） */
  get(key) {
    this._ops += 1;
    const bucket = this._hash(key);
    let probes = 0;
    for (let p = this._buckets[bucket]; p !== null; p = p.next) {
      probes += 1;
      if (p.key === key) {
        this._probes += probes;
        return p.value;
      }
    }
    this._probes += probes;
    return undefined;
  }

  has(key) {
    return this.get(key) !== undefined;
  }

  /** 平均 O(1) */
  remove(key) {
    const bucket = this._hash(key);
    let prev = null;
    for (let p = this._buckets[bucket]; p !== null; p = p.next) {
      if (p.key === key) {
        if (prev === null) this._buckets[bucket] = p.next;
        else prev.next = p.next;
        this._size -= 1;
        return true;
      }
      prev = p;
    }
    return false;
  }

  /** 覆盖写入（等价于删除后插入） */
  set(key, value) {
    const bucket = this._hash(key);
    for (let p = this._buckets[bucket]; p !== null; p = p.next) {
      if (p.key === key) {
        p.value = value;
        return true;
      }
    }
    return this.insert(key, value);
  }

  get size() {
    return this._size;
  }

  /** 装填因子 alpha */
  get loadFactor() {
    return this._size / this._cap;
  }

  /** 统计信息（展示在"性能/设计说明"页面） */
  get stats() {
    return {
      capacity: this._cap,
      size: this._size,
      loadFactor: Number(this.loadFactor.toFixed(4)),
      collisions: this._collisions,
      probes: this._probes,
      operations: this._ops,
      avgProbe: this._ops === 0 ? 0 : Number((this._probes / this._ops).toFixed(3)),
    };
  }

  /** 按桶顺序输出（用于调试 / 可视化） */
  entries() {
    const out = [];
    for (let i = 0; i < this._cap; i += 1) {
      for (let p = this._buckets[i]; p !== null; p = p.next) out.push([p.key, p.value]);
    }
    return out;
  }

  clear() {
    for (let i = 0; i < this._cap; i += 1) this._buckets[i] = null;
    this._size = 0;
    this._collisions = 0;
    this._probes = 0;
    this._ops = 0;
  }
}
