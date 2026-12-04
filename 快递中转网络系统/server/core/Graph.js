import { Vector } from './Vector.js';
import { HashTable } from './HashTable.js';
import { LinkedQueue } from './LinkedQueue.js';

/**
 * 带权无向图（邻接表）
 * ------------------------------------------------------------
 * 对应原始 C++ 源码中的 Station.adj + stations 顺序表：
 *   - 站点保存在 Vector 中，内部下标 0..n-1 供算法直接寻址
 *   - 站点编号 -> 内部下标 的映射由自研 HashTable 维护
 *   - 每条线路在两端站点的邻接表中各有一条记录，共享同一个 edge 对象
 *   - 站点被删除后，其槽位进入 freeSlots 复用，保证其余站点下标稳定
 */
export class Graph {
  constructor() {
    /** @type {Vector<object|null>} 站点槽位，null 表示空槽 */
    this.stations = new Vector();
    /** @type {HashTable} 站点编号 -> 内部下标 */
    this.index = new HashTable(1009);
    /** @type {number[]} 可复用的空槽下标 */
    this.freeSlots = [];
    /** @type {Map<string, object>} 线路键 -> 边对象（仅用于整体遍历） */
    this.edges = new Map();
    this._edgeSeq = 0;
  }

  /** 有向邻接记录总数 = 2 * 边数 */
  get directedEdgeCount() {
    return this.edges.size * 2;
  }

  get stationCount() {
    return this.index.size;
  }

  get edgeCount() {
    return this.edges.size;
  }

  /**
   * 新增站点（不含业务校验）
   * @param {{id:number,name:string,city?:string,x?:number,y?:number,lng?:number,lat?:number,remark?:string}} data
   */
  addStation(data) {
    const station = {
      id: data.id,
      name: data.name,
      city: data.city || '',
      x: Number.isFinite(data.x) ? data.x : null,
      y: Number.isFinite(data.y) ? data.y : null,
      lng: Number.isFinite(data.lng) ? data.lng : null, // 兼容真实地图经纬度
      lat: Number.isFinite(data.lat) ? data.lat : null, // 兼容真实地图经纬度
      remark: data.remark || '',
      /** @type {Vector<{to:number, weight:number, edge:object}>} 邻接表 */
      adj: new Vector(),
      /** @type {LinkedQueue<number>} 待发运包裹队列（队首 = 最先到达） */
      parcels: new LinkedQueue(),
      createdAt: data.createdAt || new Date().toISOString(),
    };
    let idx;
    if (this.freeSlots.length > 0) {
      idx = this.freeSlots.pop();
      this.stations.set(idx, station);
    } else {
      idx = this.stations.push_back(station);
    }
    station.internalIndex = idx;
    this.index.insert(station.id, idx);
    return station;
  }

  /** 按编号取站点对象，不存在返回 null */
  findStation(id) {
    const idx = this.index.get(id);
    if (idx === undefined) return null;
    return this.stations.get(idx) || null;
  }

  /** 按编号取内部下标，不存在返回 -1 */
  indexOf(id) {
    const idx = this.index.get(id);
    return idx === undefined ? -1 : idx;
  }

  /** 按内部下标取站点，空槽返回 null */
  at(idx) {
    return this.stations.get(idx) || null;
  }

  /**
   * 删除站点，并清理所有关联线路
   * @returns {{station:object, removedEdges:object[], queuedParcels:number[]}|null}
   */
  removeStation(id) {
    const idx = this.indexOf(id);
    if (idx === -1) return null;
    const station = this.at(idx);
    const removedEdges = [];
    for (const edge of Array.from(this.edges.values())) {
      if (edge.a === idx || edge.b === idx) {
        this._dropEdge(edge);
        removedEdges.push(edge);
      }
    }
    const queuedParcels = station.parcels.toArray();
    this.stations.set(idx, null);
    this.freeSlots.push(idx);
    this.index.remove(id);
    return { station, removedEdges, queuedParcels };
  }

  /** 线路键：无序编号对，保证无向边唯一 */
  static edgeKey(aId, bId) {
    return aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
  }

  /** 取边对象，不存在返回 null */
  findEdge(aId, bId) {
    return this.edges.get(Graph.edgeKey(aId, bId)) || null;
  }

  /**
   * 新增无向边（不含业务校验），两端各插入一条邻接记录
   * @returns {object} edge
   */
  addEdge(aId, bId, weight, meta = {}) {
    const a = this.indexOf(aId);
    const b = this.indexOf(bId);
    const edge = {
      key: Graph.edgeKey(aId, bId),
      id: `R${(this._edgeSeq += 1)}`,
      aId,
      bId,
      a,
      b,
      weight,
      type: meta.type || '干线',
      status: meta.status === 'fault' ? 'fault' : 'normal',
      remark: meta.remark || '',
      createdAt: new Date().toISOString(),
    };
    this.edges.set(edge.key, edge);
    this.at(a).adj.push_back({ to: b, weight, edge });
    this.at(b).adj.push_back({ to: a, weight, edge });
    return edge;
  }

  /** 从邻接表与边集合中移除（内部使用） */
  _dropEdge(edge) {
    const a = this.at(edge.a);
    const b = this.at(edge.b);
    if (a) this._removeAdjEntry(a, edge.b);
    if (b) this._removeAdjEntry(b, edge.a);
    this.edges.delete(edge.key);
  }

  _removeAdjEntry(station, toIdx) {
    const adj = station.adj;
    const pos = adj.findIndex((entry) => entry.to === toIdx);
    if (pos >= 0) adj.removeAt(pos);
  }

  /** 删除无向边 */
  removeEdge(aId, bId) {
    const edge = this.findEdge(aId, bId);
    if (!edge) return null;
    this._dropEdge(edge);
    return edge;
  }

  /** 修改权值，两端邻接记录同步更新 */
  updateEdgeWeight(edge, weight) {
    edge.weight = weight;
    const a = this.at(edge.a);
    const b = this.at(edge.b);
    for (const entry of a.adj) if (entry.to === edge.b) entry.weight = weight;
    for (const entry of b.adj) if (entry.to === edge.a) entry.weight = weight;
  }

  /** 修改线路状态（normal / fault） */
  setEdgeStatus(edge, status) {
    edge.status = status === 'fault' ? 'fault' : 'normal';
    return edge;
  }

  /** 站点度（邻接表长度） O(1) */
  degree(id) {
    const station = this.findStation(id);
    return station ? station.adj.size : 0;
  }

  /** 全部有效站点（按内部下标） */
  stationList() {
    const list = [];
    for (let i = 0; i < this.stations.size; i += 1) {
      const s = this.stations.get(i);
      if (s) list.push(s);
    }
    return list;
  }

  /** 全部有效边 */
  edgeList() {
    return Array.from(this.edges.values());
  }

  /** 清空图 */
  clear() {
    this.stations = new Vector();
    this.index = new HashTable(1009);
    this.freeSlots = [];
    this.edges = new Map();
    this._edgeSeq = 0;
  }
}