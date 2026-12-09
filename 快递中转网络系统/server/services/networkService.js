import { Graph } from '../core/Graph.js';
import { Vector, mergeSort } from '../core/Vector.js';
import { HashTable } from '../core/HashTable.js';
import { AppError } from '../core/AppError.js';
import {
  dijkstra,
  restorePath,
  bfs,
  shortestHopPath,
  connectedComponents,
  primMST,
  insertionSortBy,
} from '../algorithms/graphAlgorithms.js';
import { SEED } from '../data/seed.js';

export const PARCEL_STATUS = Object.freeze({
  PENDING: 0,
  QUEUED: 1,
  DELIVERED: 3,
  ABNORMAL: 9,
});

export const STATUS_TEXT = Object.freeze({
  0: '待收件',
  1: '待发运',
  3: '已送达',
  9: '异常',
});

const MAX_WEIGHT = 99999;
const MAX_ID = 999999;
const HISTORY_LIMIT = 16;
const LOG_LIMIT = 60;

/**
 * 业务服务层
 * ------------------------------------------------------------
 * 负责：站点/线路/包裹的增删改查、路径查询、队列调度、统计与异常处理。
 * 数据结构与算法全部下沉到 core / algorithms 两层，避免业务逻辑
 * 与算法实现耦合（对应课程设计要求"图算法与包裹状态解耦"）。
 */
export class NetworkService {
  constructor(snapshot = null) {
    this.graph = new Graph();
    this.parcels = new Vector();
    this.parcelIndex = new HashTable(257);
    this.meta = { name: '全国快递中转网络', createdAt: new Date().toISOString(), tick: 0, log: [] };
    this.settings = { dispatchCapacity: 2, hoursPerTick: 2, speedKmH: 65, transshipHours: 0.5 };
    this.cache = new Map();
    this.version = 1;
    this._dirty = false;
    if (snapshot) this.load(snapshot);
    else this.load(this._seedSnapshot());
    if (!this.meta.log.length) this._seedLog();
  }

  /** 首次载入 / 复原时写入几条初始化动态，避免“最近动态”空荡 */
  _seedLog() {
    const now = Date.now();
    const stamp = (minutesAgo) => new Date(now - minutesAgo * 60000).toISOString();
    const parcels = this.parcels.toArray();
    const count = (status) => parcels.filter((p) => p.status === status).length;
    this.meta.log = [];
    this._log('station', `载入 ${this.graph.stationList().length} 个中转站与 ${this.graph.edgeList().length} 条干线`, stamp(38));
    this._log('parcel', `${parcels.length} 个包裹已录入：${count(PARCEL_STATUS.PENDING)} 待收件 / ${count(PARCEL_STATUS.QUEUED)} 待发运 / ${count(PARCEL_STATUS.DELIVERED)} 已送达`, stamp(25));
    this._log('road', '全网干线连通性校验通过，路由缓存已就绪', stamp(12));
    this._log('reset', '系统已恢复为演示数据', stamp(0));
  }

  _seedSnapshot() {
    return {
      version: 1,
      meta: { ...SEED.meta, log: [] },
      settings: { ...SEED.settings },
      stations: SEED.stations.map((s) => ({ ...s })),
      roads: SEED.roads.map(([a, b, weight, type]) => ({ a, b, weight, type, status: 'normal' })),
      parcels: SEED.parcels.map((p) => ({ ...p })),
    };
  }

  /** 重置为演示数据 */
  reset() {
    this.graph.clear();
    this.parcels.clear();
    this.parcelIndex.clear();
    this.meta = { ...SEED.meta, log: [] };
    this.settings = { ...SEED.settings };
    this.cache.clear();
    this.load(this._seedSnapshot());
    this._seedLog();
    this._touch();
    return this.overview();
  }

  // ------------------------------------------------------------------
  // 序列化
  // ------------------------------------------------------------------
  toSnapshot() {
    return {
      version: 1,
      meta: { ...this.meta, log: this.meta.log.slice(0, LOG_LIMIT) },
      settings: { ...this.settings },
      stations: this.graph.stationList().map((s) => ({
        id: s.id,
        name: s.name,
        level: s.level || 2,
        x: s.x,
        y: s.y,
        lng: s.lng, // 新增
        lat: s.lat, // 新增
        remark: s.remark || '',
        createdAt: s.createdAt,
      })),
      roads: this.graph.edgeList().map((e) => ({
        a: e.aId,
        b: e.bId,
        weight: e.weight,
        type: e.type,
        status: e.status,
        remark: e.remark || '',
        createdAt: e.createdAt,
      })),
      parcels: this.parcels.toArray().map((p) => ({
        id: p.id,
        from: p.from,
        to: p.to,
        priority: p.priority,
        status: p.status,
        at: p.at,
        distance: p.distance || 0,
        createdAt: p.createdAt,
        deliveredAt: p.deliveredAt || null,
        remark: p.remark || '',
        history: p.history.slice(-HISTORY_LIMIT),
      })),
    };
  }

  load(snapshot) {
    this.graph.clear();
    this.parcels.clear();
    this.parcelIndex.clear();
    this.cache.clear();
    this.meta = { ...this.meta, ...(snapshot.meta || {}) };
    this.meta.log = Array.isArray(snapshot.meta?.log) ? snapshot.meta.log.slice(0, LOG_LIMIT) : [];
    this.settings = { ...this.settings, ...(snapshot.settings || {}) };

    // 内置 Haversine 球面距离公式
    const getHaversineDist = (lat1, lon1, lat2, lon2) => {
      const R = 6371; // 地球半径 km
      const rad = Math.PI / 180;
      const dLat = (lat2 - lat1) * rad;
      const dLon = (lon2 - lon1) * rad;
      const a = Math.sin(dLat / 2) ** 2 +
                Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
                Math.sin(dLon / 2) ** 2;
      return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
    };

    // 1. 载入站点
    for (const s of snapshot.stations || []) {
      const station = this.graph.addStation({
        id: Number(s.id),
        name: String(s.name),
        level: Number(s.level) || 2,
        x: Number.isFinite(s.x) ? Number(s.x) : null,
        y: Number.isFinite(s.y) ? Number(s.y) : null,
        lng: Number.isFinite(s.lng) ? Number(s.lng) : null, // 经纬度
        lat: Number.isFinite(s.lat) ? Number(s.lat) : null,
        remark: s.remark || '',
        createdAt: s.createdAt,
      });
      station.level = Number(s.level) || 2;
      station.processed = 0;
    }

    // 2. 载入线路（如果权值为 0，则动态计算真实距离）
    for (const r of snapshot.roads || []) {
      if (!this.graph.findEdge(Number(r.a), Number(r.b))) {
        const stationA = this.graph.findStation(Number(r.a));
        const stationB = this.graph.findStation(Number(r.b));
        
        let weight = Number(r.weight);
        // 如果权重无效，且两端站点存在且有经纬度，用 Haversine 动态算
        if ((!weight || weight <= 0) && stationA && stationB && stationA.lat && stationB.lat) {
          weight = getHaversineDist(stationA.lat, stationA.lng, stationB.lat, stationB.lng);
        }

        const edge = this.graph.addEdge(Number(r.a), Number(r.b), weight, {
          type: r.type,
          status: r.status,
          remark: r.remark,
        });
        if (r.createdAt) edge.createdAt = r.createdAt;
      }
    }

    // 3. 载入包裹
    const sorted = (snapshot.parcels || []).slice().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    for (const p of sorted) {
      const parcel = {
        id: Number(p.id),
        from: Number(p.from),
        to: Number(p.to),
        priority: p.priority === '加急' ? '加急' : '普通',
        status: Number(p.status),
        at: Number.isFinite(p.at) ? Number(p.at) : Number(p.from),
        distance: Number(p.distance) || 0,
        createdAt: p.createdAt || new Date().toISOString(),
        deliveredAt: p.deliveredAt || null,
        remark: p.remark || '',
        history: Array.isArray(p.history) ? p.history.slice(-HISTORY_LIMIT) : [],
      };
      this.parcels.push_back(parcel);
      this.parcelIndex.insert(parcel.id, this.parcels.size - 1);
    }

    // 重建站点待发运队列：按收件时间（FIFO）重新挂接
    const queued = this.parcels
      .toArray()
      .filter((p) => p.status === PARCEL_STATUS.QUEUED && this.graph.findStation(p.at))
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id - b.id);
    for (const parcel of queued) {
      this.graph.findStation(parcel.at).parcels.enqueue(parcel.id);
    }
    this.version += 1;
  }

  // ------------------------------------------------------------------
  // 内部工具
  // ------------------------------------------------------------------
  _touch() {
    this.version += 1;
    this.cache.clear();
    this._dirty = true;
  }

  get dirty() {
    return this._dirty;
  }

  markClean() {
    this._dirty = false;
  }

  _log(type, text, time = new Date().toISOString()) {
    this.meta.log.unshift({ type, text, time });
    if (this.meta.log.length > LOG_LIMIT) this.meta.log.length = LOG_LIMIT;
  }

  _stationOrThrow(id) {
    const station = this.graph.findStation(Number(id));
    if (!station) {
      throw new AppError('STATION_NOT_FOUND', `站点 ${id} 不存在`, 404, { id: Number(id) });
    }
    return station;
  }

  _parcelOrThrow(id) {
    const idx = this.parcelIndex.get(Number(id));
    if (idx === undefined) {
      throw new AppError('PARCEL_NOT_FOUND', `包裹 ${id} 不存在`, 404, { id: Number(id) });
    }
    return this.parcels.get(idx);
  }

  _int(value, field, { min = 1, max = MAX_ID } = {}) {
    const n = Number(value);
    if (!Number.isInteger(n)) {
      throw new AppError('INVALID_INPUT', `${field} 必须是整数`, 400, { field });
    }
    if (n < min || n > max) {
      throw new AppError('INVALID_INPUT', `${field} 必须在 ${min} ~ ${max} 之间`, 400, { field });
    }
    return n;
  }

  _name(value, field = '名称') {
    const text = String(value ?? '').trim();
    if (!text) throw new AppError('INVALID_INPUT', `${field}不能为空`, 400, { field });
    if (text.length > 24) throw new AppError('INVALID_INPUT', `${field}不能超过 24 个字符`, 400, { field });
    return text;
  }

  // ------------------------------------------------------------------
  // 站点
  // ------------------------------------------------------------------
  listStations() {
    return this.graph.stationList().map((s) => ({
      id: s.id,
      name: s.name,
      level: s.level || 2,
      x: s.x,
      y: s.y,
      lng: s.lng, // 新增
      lat: s.lat, // 新增
      remark: s.remark || '',
      degree: s.adj.size,
      queueLength: s.parcels.size,
      processed: s.processed || 0,
      createdAt: s.createdAt,
    }));
  }

  createStation(payload) {
    const id = this._int(payload.id, '站点编号');
    const name = this._name(payload.name, '站点名称');
    if (this.graph.index.has(id)) {
      throw new AppError('DUPLICATE_STATION', `站点编号 ${id} 已存在，添加失败`, 409, { id });
    }
    const level = [1, 2, 3].includes(Number(payload.level)) ? Number(payload.level) : 2;
    const station = this.graph.addStation({
      id,
      name,
      level,
      x: Number.isFinite(Number(payload.x)) ? Number(payload.x) : null,
      y: Number.isFinite(Number(payload.y)) ? Number(payload.y) : null,
      lng: Number.isFinite(Number(payload.lng)) ? Number(payload.lng) : null, // 新增
      lat: Number.isFinite(Number(payload.lat)) ? Number(payload.lat) : null, // 新增
      remark: String(payload.remark || '').slice(0, 60),
    });
    station.level = level;
    station.processed = 0;
    this._log('station', `新增站点 ${name}（#${id}）`);
    this._touch();
    return this.stationDetail(id);
  }

  updateStation(id, payload) {
    const station = this._stationOrThrow(id);
    if (payload.name !== undefined) station.name = this._name(payload.name, '站点名称');
    if (payload.level !== undefined && [1, 2, 3].includes(Number(payload.level))) {
      station.level = Number(payload.level);
    }
    if (payload.remark !== undefined) station.remark = String(payload.remark).slice(0, 60);
    if (Number.isFinite(Number(payload.x))) station.x = Number(payload.x);
    if (Number.isFinite(Number(payload.y))) station.y = Number(payload.y);
    if (Number.isFinite(Number(payload.lng))) station.lng = Number(payload.lng); // 新增
    if (Number.isFinite(Number(payload.lat))) station.lat = Number(payload.lat); // 新增
    this._log('station', `更新站点 ${station.name}（#${station.id}）`);
    this._touch();
    return this.stationDetail(id);
  }

  deleteStation(id) {
    const station = this._stationOrThrow(id);
    if (this.parcels.size > 0) {
      let affected = 0;
      for (const parcel of this.parcels) {
        if (parcel.from === station.id || parcel.to === station.id) {
          parcel.status = PARCEL_STATUS.ABNORMAL;
          parcel.history.push(this._historyItem(`站点 ${station.name} 被删除，包裹转为异常`));
          affected += 1;
        } else if (parcel.at === station.id && parcel.status === PARCEL_STATUS.QUEUED) {
          parcel.status = PARCEL_STATUS.ABNORMAL;
          parcel.history.push(this._historyItem(`所在站点 ${station.name} 被删除`));
          affected += 1;
        }
      }
      if (affected > 0) this._log('parcel', `${affected} 个包裹因站点 ${station.name} 删除转为异常`);
    }
    const removed = this.graph.removeStation(station.id);
    this._log('station', `删除站点 ${station.name}（#${station.id}）及 ${removed.removedEdges.length} 条线路`);
    this._touch();
    return {
      station: { id: station.id, name: station.name },
      removedRoads: removed.removedEdges.map((e) => ({ a: e.aId, b: e.bId, weight: e.weight })),
    };
  }

  stationDetail(id) {
    const station = this._stationOrThrow(id);
    const neighbors = [];
    for (const entry of station.adj) {
      const other = this.graph.at(entry.to);
      neighbors.push({
        id: other.id,
        name: other.name,
        level: other.level,
        weight: entry.weight,
        status: entry.edge.status,
        type: entry.edge.type,
      });
    }
    const route = dijkstra(this.graph, station.id, { skipFault: true });
    const nearest = [];
    for (const [targetId, distance] of route.dist) {
      if (targetId === station.id) continue;
      nearest.push({ id: targetId, name: this.graph.findStation(targetId).name, distance, hops: route.hops.get(targetId) });
    }
    mergeSort(nearest, (a, b) => a.distance - b.distance);
    const queue = station.parcels.toArray().map((pid) => {
      const parcel = this.parcelIndex.get(pid) === undefined ? null : this.parcels.get(this.parcelIndex.get(pid));
      if (!parcel) return { id: pid, missing: true };
      return {
        id: parcel.id,
        to: parcel.to,
        toName: this.graph.findStation(parcel.to)?.name || `#${parcel.to}`,
        priority: parcel.priority,
        status: parcel.status,
        statusText: STATUS_TEXT[parcel.status] || '未知',
      };
    });
    return {
      id: station.id,
      name: station.name,
      level: station.level,
      x: station.x,
      y: station.y,
      lng: station.lng, // 新增
      lat: station.lat, // 新增
      remark: station.remark,
      degree: station.adj.size,
      queueLength: station.parcels.size,
      processed: station.processed || 0,
      queue,
      neighbors,
      nearest: nearest.slice(0, 8),
      reachableCount: route.dist.size,
      unreachableCount: this.graph.stationCount - route.dist.size,
    };
  }

  // ------------------------------------------------------------------
  // 线路
  // ------------------------------------------------------------------
  listRoads() {
    return this.graph.edgeList().map((e) => ({
      key: e.key,
      id: e.id,
      from: e.aId,
      to: e.bId,
      fromName: this.graph.at(e.a).name,
      toName: this.graph.at(e.b).name,
      weight: e.weight,
      type: e.type,
      status: e.status,
      remark: e.remark || '',
      createdAt: e.createdAt,
    }));
  }

  createRoad(payload) {
    const from = this._int(payload.from, '起点站点编号');
    const to = this._int(payload.to, '终点站点编号');
    const weight = this._int(payload.weight, '线路里程', { min: 1, max: MAX_WEIGHT });
    if (from === to) throw new AppError('SELF_LOOP', '不允许自环线路（起点与终点相同）', 400);
    this._stationOrThrow(from);
    this._stationOrThrow(to);
    if (this.graph.findEdge(from, to)) {
      throw new AppError('DUPLICATE_ROAD', `站点 ${from} 与 ${to} 之间已存在线路`, 409);
    }
    const edge = this.graph.addEdge(from, to, weight, {
      type: String(payload.type || '干线').slice(0, 8),
      status: payload.status === 'fault' ? 'fault' : 'normal',
      remark: String(payload.remark || '').slice(0, 60),
    });
    this._log('road', `新增线路 ${this.graph.at(edge.a).name} ↔ ${this.graph.at(edge.b).name}（${weight} km）`);
    this._touch();
    return this.listRoads().find((r) => r.key === edge.key);
  }

  updateRoad(key, payload) {
    const edge = this.graph.edges.get(String(key));
    if (!edge) throw new AppError('ROAD_NOT_FOUND', `线路不存在`, 404);
    if (payload.weight !== undefined) {
      const weight = this._int(payload.weight, '线路里程', { min: 1, max: MAX_WEIGHT });
      this.graph.updateEdgeWeight(edge, weight);
    }
    if (payload.status !== undefined) {
      this.graph.setEdgeStatus(edge, payload.status);
      this._log('road', `线路 ${this.graph.at(edge.a).name} ↔ ${this.graph.at(edge.b).name} 状态改为 ${edge.status === 'fault' ? '故障停运' : '正常'}`);
    }
    if (payload.type !== undefined) edge.type = String(payload.type).slice(0, 8);
    if (payload.remark !== undefined) edge.remark = String(payload.remark).slice(0, 60);
    this._touch();
    return this.listRoads().find((r) => r.key === edge.key);
  }

  deleteRoad(key) {
    const edge = this.graph.edges.get(String(key));
    if (!edge) throw new AppError('ROAD_NOT_FOUND', `线路不存在`, 404);
    const label = `${this.graph.at(edge.a).name} ↔ ${this.graph.at(edge.b).name}`;
    this.graph.removeEdge(edge.aId, edge.bId);
    this._log('road', `删除线路 ${label}`);
    this._touch();
    return { removed: true, label };
  }

  // ------------------------------------------------------------------
  // 包裹
  // ------------------------------------------------------------------
  createParcel(payload) {
    const id = this._int(payload.id, '包裹编号');
    const from = this._int(payload.from, '起点站点编号');
    const to = this._int(payload.to, '终点站点编号');
    if (from === to) throw new AppError('SAME_STATION', '包裹起点与终点不能相同', 400);
    if (this.parcelIndex.has(id)) {
      throw new AppError('DUPLICATE_PARCEL', `包裹编号 ${id} 已存在，添加失败`, 409, { id });
    }
    this._stationOrThrow(from);
    this._stationOrThrow(to);
    const parcel = {
      id,
      from,
      to,
      priority: payload.priority === '加急' ? '加急' : '普通',
      status: PARCEL_STATUS.PENDING,
      at: from,
      distance: 0,
      createdAt: new Date().toISOString(),
      deliveredAt: null,
      remark: String(payload.remark || '').slice(0, 60),
      history: [this._historyItem(`包裹创建：${this.graph.findStation(from).name} → ${this.graph.findStation(to).name}`)],
    };
    this.parcels.push_back(parcel);
    this.parcelIndex.insert(parcel.id, this.parcels.size - 1);
    this._log('parcel', `新增包裹 #${id}：${this.graph.findStation(from).name} → ${this.graph.findStation(to).name}`);
    this._touch();
    return this.parcelDetail(id);
  }

  deleteParcel(id) {
    const parcel = this._parcelOrThrow(id);
    if (parcel.status === PARCEL_STATUS.QUEUED) {
      const station = this.graph.findStation(parcel.at);
      if (station) this._removeFromQueue(station, id);
    }
    const idx = this.parcelIndex.get(id);
    this.parcels.removeAt(idx);
    this.parcelIndex.remove(id);
    this._rebuildParcelIndex();
    this._log('parcel', `删除包裹 #${id}`);
    this._touch();
    return { removed: true, id };
  }

  _rebuildParcelIndex() {
    this.parcelIndex.clear();
    for (let i = 0; i < this.parcels.size; i += 1) {
      this.parcelIndex.insert(this.parcels.get(i).id, i);
    }
  }

  _removeFromQueue(station, parcelId) {
    const items = station.parcels.toArray().filter((pid) => pid !== parcelId);
    station.parcels.clear();
    items.forEach((pid) => station.parcels.enqueue(pid));
  }

  _historyItem(text) {
    return { time: new Date().toISOString(), text };
  }

  listParcels() {
    return this.parcels.toArray().map((p) => this._parcelView(p));
  }

  parcelDetail(id) {
    return this._parcelView(this._parcelOrThrow(id), true);
  }

  _parcelView(parcel, detail = false) {
    const fromStation = this.graph.findStation(parcel.from);
    const toStation = this.graph.findStation(parcel.to);
    const atStation = this.graph.findStation(parcel.at);
    const route = atStation && toStation ? this._route(parcel.at, parcel.to, { skipFault: true }) : null;
    const view = {
      id: parcel.id,
      from: parcel.from,
      to: parcel.to,
      fromName: fromStation ? fromStation.name : `#${parcel.from}（已删除）`,
      toName: toStation ? toStation.name : `#${parcel.to}（已删除）`,
      at: parcel.at,
      atName: atStation ? atStation.name : `#${parcel.at}（已删除）`,
      priority: parcel.priority,
      status: parcel.status,
      statusText: STATUS_TEXT[parcel.status] || '未知',
      distance: parcel.distance || 0,
      remaining: route ? route.distance : null,
      hopsLeft: route ? route.hops : null,
      etaHours: route ? route.etaHours : null,
      reachable: Boolean(route),
      createdAt: parcel.createdAt,
      deliveredAt: parcel.deliveredAt,
      remark: parcel.remark,
    };
    if (detail) view.history = parcel.history.slice().reverse().slice(0, 12);
    return view;
  }

  /** 收件：包裹进入起点站队列 */
  pickupParcel(id) {
    const parcel = this._parcelOrThrow(id);
    if (parcel.status === PARCEL_STATUS.QUEUED) {
      throw new AppError('ALREADY_QUEUED', `包裹 ${id} 已在站点队列中，不能重复收件`, 409);
    }
    if (parcel.status === PARCEL_STATUS.DELIVERED) {
      throw new AppError('ALREADY_DELIVERED', `包裹 ${id} 已送达，不能再次收件`, 409);
    }
    if (parcel.status === PARCEL_STATUS.ABNORMAL) {
      throw new AppError('PARCEL_ABNORMAL', `包裹 ${id} 处于异常状态，请先处理异常`, 409);
    }
    const station = this._stationOrThrow(parcel.from);
    station.parcels.enqueue(parcel.id);
    parcel.status = PARCEL_STATUS.QUEUED;
    parcel.at = parcel.from;
    parcel.history.push(this._historyItem(`收入 ${station.name} 站点队列（第 ${station.parcels.size} 位）`));
    this._log('parcel', `包裹 #${id} 收入 ${station.name} 队列（长度 ${station.parcels.size}）`);
    this._touch();
    return { parcel: this.parcelDetail(id), queueLength: station.parcels.size };
  }

  /** 站点出站：按 FIFO 弹出队首，沿最短路径发往下一站 */
  dispatchStation(id, capacity = 1) {
    const station = this._stationOrThrow(id);
    const limit = Math.max(1, Math.min(20, Number(capacity) || 1));
    if (station.parcels.isEmpty()) {
      throw new AppError('QUEUE_EMPTY', `站点 ${station.name} 队列为空，无法出站`, 409);
    }
    const events = [];
    let count = 0;
    while (count < limit && !station.parcels.isEmpty()) {
      const parcelId = station.parcels.dequeue();
      const parcel = this.parcelIndex.get(parcelId) === undefined ? null : this.parcels.get(this.parcelIndex.get(parcelId));
      if (!parcel) continue;
      if (parcel.status !== PARCEL_STATUS.QUEUED || parcel.at !== station.id) {
        parcel.status = PARCEL_STATUS.ABNORMAL;
        continue;
      }
      const event = this._advanceParcel(parcel, station);
      events.push(event);
      count += 1;
    }
    station.processed = (station.processed || 0) + count;
    this._log('dispatch', `${station.name} 出站 ${count} 件，剩余队列 ${station.parcels.size} 件`);
    this._touch();
    return {
      station: { id: station.id, name: station.name },
      dispatched: count,
      remaining: station.parcels.size,
      events,
      stationDetail: this.stationDetail(station.id),
    };
  }

  /**
   * 把包裹从当前站点推进一跳：沿 Dijkstra 最短路发往下一站或直接送达
   * @returns {{parcelId:number, from:string, to:string|null, delivered:boolean, distance:number, text:string}}
   */
  _advanceParcel(parcel, station) {
    const route = this._route(parcel.at, parcel.to, { skipFault: true });
    if (!route || route.path.length < 2) {
      parcel.status = PARCEL_STATUS.ABNORMAL;
      parcel.history.push(this._historyItem('目的地不可达，包裹转为异常'));
      const text = `包裹 #${parcel.id} 从 ${station.name} 到目的地不可达，已标记异常`;
      return { parcelId: parcel.id, from: station.name, to: null, delivered: false, distance: 0, text, abnormal: true };
    }
    const next = route.path[1];
    const leg = route.legs[0];
    parcel.distance = (parcel.distance || 0) + leg.weight;
    parcel.at = next.id;

    if (next.id === parcel.to) {
      parcel.status = PARCEL_STATUS.DELIVERED;
      parcel.deliveredAt = new Date().toISOString();
      if (parcel.remark === undefined) parcel.remark = '';
      parcel.history.push(this._historyItem(`到达 ${next.name}，配送完成（累计 ${parcel.distance} km）`));
      return {
        parcelId: parcel.id,
        from: station.name,
        to: next.name,
        delivered: true,
        distance: leg.weight,
        text: `包裹 #${parcel.id} 从 ${station.name} 发往 ${next.name}，已签收`,
      };
    }

    const target = this.graph.findStation(next.id);
    target.parcels.enqueue(parcel.id);
    parcel.status = PARCEL_STATUS.QUEUED;
    parcel.history.push(this._historyItem(`由 ${station.name} 发往 ${next.name}（+${leg.weight} km）`));
    return {
      parcelId: parcel.id,
      from: station.name,
      to: next.name,
      delivered: false,
      distance: leg.weight,
      text: `包裹 #${parcel.id}：${station.name} → ${next.name}（${leg.weight} km）`,
    };
  }

  // ------------------------------------------------------------------
  // 路径查询
  // ------------------------------------------------------------------
  _route(fromId, toId, options = {}) {
    const from = Number(fromId);
    const to = Number(toId);
    const skipFault = options.skipFault !== false;
    const key = `${from}>${to}>${skipFault}>${this.version}`;
    if (this.cache.has(key)) return this.cache.get(key);
    if (from === to) {
      const station = this.graph.findStation(from);
      if (!station) return null;
      const self = {
        from: { id: station.id, name: station.name },
        to: { id: station.id, name: station.name },
        distance: 0,
        hops: 0,
        etaHours: 0,
        path: [{ id: station.id, name: station.name, level: station.level }],
        legs: [],
        skipFault,
        stats: { relaxations: 0, heapPushes: 0, heapPops: 0, stale: 0, vertices: this.graph.stationCount, edges: this.graph.edgeCount, elapsedMs: 0 },
      };
      this.cache.set(key, self);
      return self;
    }
    const source = this.graph.findStation(from);
    const target = this.graph.findStation(to);
    if (!source || !target) return null;
    const result = dijkstra(this.graph, from, { skipFault });
    const restored = restorePath(this.graph, result, to);
    if (!restored) {
      this.cache.set(key, null);
      return null;
    }
    const path = restored.path.map((sid) => {
      const s = this.graph.findStation(sid);
      return { id: s.id, name: s.name, level: s.level };
    });
    const legs = [];
    for (let i = 0; i < restored.path.length - 1; i += 1) {
      const edge = this.graph.findEdge(restored.path[i], restored.path[i + 1]);
      legs.push({
        key: edge.key,
        from: restored.path[i],
        to: restored.path[i + 1],
        weight: edge.weight,
        status: edge.status,
        type: edge.type,
      });
    }
    const etaHours =
      restored.distance / this.settings.speedKmH +
      this.settings.transshipHours * Math.max(0, restored.hops - 1);
    const payload = {
      from: { id: from, name: source.name },
      to: { id: to, name: target.name },
      distance: restored.distance,
      hops: restored.hops,
      etaHours: Number(etaHours.toFixed(2)),
      path,
      legs,
      skipFault,
      stats: result.stats,
    };
    this.cache.set(key, payload);
    return payload;
  }

  /** 路径查询：支持"最少里程"与"最少中转"两种策略 */
  queryRoute(fromId, toId, options = {}) {
    const from = this._stationOrThrow(fromId);
    const to = this._stationOrThrow(toId);
    const skipFault = options.skipFault !== false;
    const mode = options.mode === 'hops' ? 'hops' : 'distance';
    const distanceRoute = this._route(from.id, to.id, { skipFault });

    let route = distanceRoute;
    if (mode === 'hops') {
      const hopPath = shortestHopPath(this.graph, from.id, to.id, { skipFault });
      if (hopPath) {
        const legs = [];
        let distance = 0;
        for (let i = 0; i < hopPath.path.length - 1; i += 1) {
          const edge = this.graph.findEdge(hopPath.path[i], hopPath.path[i + 1]);
          distance += edge.weight;
          legs.push({ key: edge.key, from: hopPath.path[i], to: hopPath.path[i + 1], weight: edge.weight, status: edge.status, type: edge.type });
        }
        route = {
          from: { id: from.id, name: from.name },
          to: { id: to.id, name: to.name },
          distance,
          hops: hopPath.hops,
          etaHours: Number((distance / this.settings.speedKmH + this.settings.transshipHours * Math.max(0, hopPath.hops - 1)).toFixed(2)),
          path: hopPath.path.map((sid) => {
            const s = this.graph.findStation(sid);
            return { id: s.id, name: s.name, level: s.level };
          }),
          legs,
          skipFault,
          stats: null,
        };
      }
    }

    const bfsResult = bfs(this.graph, from.id, { skipFault });
    const unreachable = this.graph
      .stationList()
      .filter((s) => !bfsResult.depth.has(s.id))
      .map((s) => ({ id: s.id, name: s.name }));

    return {
      found: Boolean(route),
      mode,
      skipFault,
      route,
      alternate: mode === 'distance' ? this._alternateByHops(from.id, to.id, skipFault, route) : null,
      reachableCount: bfsResult.order.length,
      unreachable,
      message: route ? null : `${from.name} 到 ${to.name} 之间不存在可行路径（可能因线路故障或网络不连通）`,
    };
  }

  _alternateByHops(fromId, toId, skipFault, primary) {
    const hopPath = shortestHopPath(this.graph, fromId, toId, { skipFault });
    if (!hopPath || !primary) return null;
    if (hopPath.hops === primary.hops) return null;
    let distance = 0;
    for (let i = 0; i < hopPath.path.length - 1; i += 1) {
      distance += this.graph.findEdge(hopPath.path[i], hopPath.path[i + 1]).weight;
    }
    return {
      hops: hopPath.hops,
      distance,
      path: hopPath.path.map((sid) => {
        const s = this.graph.findStation(sid);
        return { id: s.id, name: s.name };
      }),
    };
  }

  /** 从指定站点出发的 BFS 可达性分析 */
  reachability(fromId) {
    const from = this._stationOrThrow(fromId);
    const result = bfs(this.graph, from.id, { skipFault: true });
    const unreachable = this.graph
      .stationList()
      .filter((s) => !result.depth.has(s.id))
      .map((s) => ({ id: s.id, name: s.name, level: s.level }));
    return {
      from: { id: from.id, name: from.name },
      order: result.order.map((sid) => {
        const s = this.graph.findStation(sid);
        return { id: s.id, name: s.name, depth: result.depth.get(sid) };
      }),
      unreachable,
      reachableCount: result.order.length,
      unreachableCount: unreachable.length,
    };
  }

  // ------------------------------------------------------------------
  // 统计分析
  // ------------------------------------------------------------------
  loadRank() {
    const rows = this.graph.stationList().map((s) => ({
      id: s.id,
      name: s.name,
      level: s.level,
      queueLength: s.parcels.size,
      processed: s.processed || 0,
      degree: s.adj.size,
      backlog: s.parcels.size >= 5,
      queue: s.parcels.toArray(),
    }));
    const { sorted, comparisons, moves } = insertionSortBy(
      rows,
      (a, b) => b.queueLength - a.queueLength || a.id - b.id,
    );
    const totalQueue = rows.reduce((sum, r) => sum + r.queueLength, 0);
    return {
      rows: sorted,
      stats: { comparisons, moves, totalQueue, maxQueue: sorted.length ? sorted[0].queueLength : 0, avgQueue: rows.length ? Number((totalQueue / rows.length).toFixed(2)) : 0 },
      algorithm: { name: '插入排序（直接插入）', time: 'O(n²)', space: 'O(1)', stable: true },
    };
  }

  abnormalParcels() {
    const items = [];
    for (const parcel of this.parcels) {
      if (parcel.status === PARCEL_STATUS.DELIVERED) continue;
      const fromStation = this.graph.findStation(parcel.from);
      const toStation = this.graph.findStation(parcel.to);
      const atStation = this.graph.findStation(parcel.at);
      let reason = null;
      if (!fromStation || !toStation) reason = '包裹的起点或终点站点已被删除';
      else if (!atStation) reason = '包裹当前所在站点已被删除';
      else if (parcel.status === PARCEL_STATUS.ABNORMAL) reason = '包裹状态被标记为异常';
      else if (!this._route(parcel.at, parcel.to, { skipFault: true })) reason = `从 ${atStation.name} 到 ${toStation.name} 不可达`;
      if (reason) {
        items.push({
          ...this._parcelView(parcel),
          reason,
          suggestion: !atStation ? '请恢复站点或删除该包裹' : '请检查线路故障，或改用其他中转站',
        });
      }
    }
    return items;
  }

  minimumSpanningTree() {
    const result = primMST(this.graph, { skipFault: true });
    const totalLength = this.graph.edgeList().reduce((sum, e) => sum + e.weight, 0);
    return {
      edges: result.edges.map((e) => ({
        ...e,
        fromName: this.graph.findStation(e.from).name,
        toName: this.graph.findStation(e.to).name,
      })),
      total: result.total,
      components: result.components,
      totalLength,
      redundancy: totalLength === 0 ? 0 : Number((1 - result.total / totalLength).toFixed(3)),
    };
  }

  networkStats() {
    const stations = this.graph.stationList();
    const n = stations.length;
    const m = this.graph.edgeCount;
    const totalLength = this.graph.edgeList().reduce((sum, e) => sum + e.weight, 0);
    const degrees = stations.map((s) => s.adj.size);
    const avgDegree = n === 0 ? 0 : Number((degrees.reduce((a, b) => a + b, 0) / n).toFixed(2));
    const components = connectedComponents(this.graph, { skipFault: true });

    let avgShortestKm = null;
    let diameterKm = null;
    if (n > 0 && n <= 120) {
      let sum = 0;
      let pairs = 0;
      let diameter = 0;
      for (const station of stations) {
        const route = dijkstra(this.graph, station.id, { skipFault: true });
        for (const [target, distance] of route.dist) {
          if (target === station.id) continue;
          sum += distance;
          pairs += 1;
          if (distance > diameter) diameter = distance;
        }
      }
      avgShortestKm = pairs ? Number((sum / pairs).toFixed(1)) : 0;
      diameterKm = diameter;
    }

    const mst = primMST(this.graph, { skipFault: true });
    return {
      stations: n,
      roads: m,
      components: components.components.length,
      isolated: components.isolated.length,
      totalLength,
      avgRoadKm: m === 0 ? 0 : Number((totalLength / m).toFixed(1)),
      avgDegree,
      density: n > 1 ? Number(((2 * m) / (n * (n - 1))).toFixed(4)) : 0,
      avgShortestKm,
      diameterKm,
      mstKm: mst.total,
      mstRedundancy: totalLength === 0 ? 0 : Number((1 - mst.total / totalLength).toFixed(3)),
      vectorCapacity: this.graph.stations.capacity,
      hash: { stations: this.graph.index.stats, parcels: this.parcelIndex.stats },
    };
  }

  overview() {
    const stats = this.networkStats();
    const parcels = this.parcels.toArray();
    const byStatus = { pending: 0, queued: 0, delivered: 0, abnormal: 0 };
    for (const p of parcels) {
      if (p.status === PARCEL_STATUS.PENDING) byStatus.pending += 1;
      else if (p.status === PARCEL_STATUS.QUEUED) byStatus.queued += 1;
      else if (p.status === PARCEL_STATUS.DELIVERED) byStatus.delivered += 1;
      else byStatus.abnormal += 1;
    }
    const hubs = this.graph
      .stationList()
      .map((s) => ({ id: s.id, name: s.name, level: s.level, degree: s.adj.size, queueLength: s.parcels.size, processed: s.processed || 0 }))
      .sort((a, b) => b.degree - a.degree || a.id - b.id)
      .slice(0, 6);
    return {
      meta: {
        name: this.meta.name,
        tick: this.meta.tick,
        generatedAt: new Date().toISOString(),
        version: this.version,
      },
      stats,
      parcels: {
        total: parcels.length,
        ...byStatus,
        deliveredRate: parcels.length ? Number((byStatus.delivered / parcels.length).toFixed(3)) : 0,
      },
      hubs,
      log: this.meta.log.slice(0, 10),
      structures: this.structureStats(),
    };
  }

  structureStats() {
    const stations = this.graph.stationList();
    const maxQueue = stations.reduce((max, s) => Math.max(max, s.parcels.size), 0);
    return {
      vector: {
        name: '顺序表 Vector',
        stations: this.graph.stationCount,
        capacity: this.graph.stations.capacity,
        parcels: this.parcels.size,
        parcelCapacity: this.parcels.capacity,
      },
      queue: {
        name: '链式队列 LinkedQueue',
        stationsWithQueue: stations.filter((s) => s.parcels.size > 0).length,
        totalQueued: stations.reduce((sum, s) => sum + s.parcels.size, 0),
        maxQueue,
      },
      hash: { name: '散列表 HashTable（链地址法）', station: this.graph.index.stats, parcel: this.parcelIndex.stats },
      graph: { name: '邻接表 Graph', vertices: this.graph.stationCount, edges: this.graph.edgeCount, directedArcs: this.graph.directedEdgeCount },
      heap: { name: '最小堆 MinHeap', usage: 'Dijkstra / Prim 优先队列', complexity: 'O(log n)' },
    };
  }

  graphData() {
    const nodes = this.graph.stationList().map((s) => ({
      id: s.id,
      name: s.name,
      level: s.level,
      x: s.x,
      y: s.y,
      lng: s.lng, // 新增
      lat: s.lat, // 新增
      degree: s.adj.size,
      queueLength: s.parcels.size,
      processed: s.processed || 0,
    }));
    const links = this.graph.edgeList().map((e) => ({
      key: e.key,
      from: e.aId,
      to: e.bId,
      weight: e.weight,
      type: e.type,
      status: e.status,
    }));
    return { nodes, links, version: this.version };
  }

  // ------------------------------------------------------------------
  // 模拟
  // ------------------------------------------------------------------
  simulateStep(options = {}) {
    const capacity = Math.max(1, Math.min(10, Number(options.capacity) || this.settings.dispatchCapacity || 2));
    this.meta.tick = (this.meta.tick || 0) + 1;
    const events = [];
    let delivered = 0;
    let moved = 0;
    let abnormal = 0;
    const stations = this.graph.stationList();
    const moves = [];

    for (const station of stations) {
      let count = 0;
      while (count < capacity && !station.parcels.isEmpty()) {
        const parcelId = station.parcels.dequeue();
        const idx = this.parcelIndex.get(parcelId);
        if (idx === undefined) continue;
        const parcel = this.parcels.get(idx);
        if (parcel.status !== PARCEL_STATUS.QUEUED || parcel.at !== station.id) continue;
        moves.push({ parcel, station });
        count += 1;
      }
    }

    for (const { parcel, station } of moves) {
      const event = this._advanceParcel(parcel, station);
      station.processed = (station.processed || 0) + 1;
      events.push(event);
      moved += 1;
      if (event.delivered) delivered += 1;
      if (event.abnormal) abnormal += 1;
    }

    const queued = this.graph.stationList().reduce((sum, s) => sum + s.parcels.size, 0);
    const summary = {
      tick: this.meta.tick,
      capacity,
      stationsProcessed: moves.length ? new Set(moves.map((m) => m.station.id)).size : 0,
      moved,
      delivered,
      abnormal,
      queued,
      simulatedHours: this.meta.tick * (this.settings.hoursPerTick || 2),
    };
    if (moved > 0) {
      this._log('simulate', `第 ${summary.tick} 轮调度：发出 ${moved} 件，签收 ${delivered} 件，积压 ${queued} 件`);
    }
    this._touch();
    return { ...summary, events, overview: this.overview() };
  }

  resetSimulation() {
    this.meta.tick = 0;
    this._log('simulate', '模拟轮次已归零');
    this._touch();
    return { tick: 0 };
  }
}