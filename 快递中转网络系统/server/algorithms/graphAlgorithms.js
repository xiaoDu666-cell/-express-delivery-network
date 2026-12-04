import { MinHeap } from '../core/MinHeap.js';
import { LinkedQueue } from '../core/LinkedQueue.js';

export const INF = Number.POSITIVE_INFINITY;

/**
 * Dijkstra 单源最短路（邻接表 + 自研最小堆）
 * ------------------------------------------------------------
 * 适用条件：所有线路权值为正数（本系统在录入时强制校验）。
 * 时间复杂度：O((V + E) log V)（懒删除堆，每个顶点可能多次入堆）
 * 空间复杂度：O(V + E)
 *
 * @param {import('../core/Graph.js').Graph} graph
 * @param {number} sourceId 起点站点编号
 * @param {{skipFault?:boolean}} options skipFault=true 时故障线路不参与计算
 * @returns {{
 *   sourceId:number, source:number,
 *   dist:Map<number,number>, prev:Map<number,number|null>,
 *   hops:Map<number,number>, finalized:number[],
 *   stats:{relaxations:number, heapPushes:number, heapPops:number, stale:number,
 *          vertices:number, edges:number, elapsedMs:number}
 * }}
 */
export function dijkstra(graph, sourceId, options = {}) {
  const skipFault = options.skipFault !== false;
  const startedAt = performance.now();
  const n = graph.stations.size;
  const source = graph.indexOf(sourceId);
  const dist = new Array(n).fill(INF);
  const prev = new Array(n).fill(-1);
  const hops = new Array(n).fill(-1);
  const done = new Uint8Array(n);
  const finalized = [];
  let relaxations = 0;
  let heapPushes = 0;
  let heapPops = 0;
  let stale = 0;

  const result = {
    sourceId,
    source,
    dist: new Map(),
    prev: new Map(),
    hops: new Map(),
    finalized: [],
    stats: { relaxations: 0, heapPushes: 0, heapPops: 0, stale: 0, vertices: 0, edges: 0, elapsedMs: 0 },
  };
  if (source === -1) return result;

  dist[source] = 0;
  hops[source] = 0;
  const heap = new MinHeap(Math.max(16, n));
  heap.push({ dist: 0, v: source });
  heapPushes += 1;

  while (!heap.isEmpty()) {
    const cur = heap.pop();
    heapPops += 1;
    if (done[cur.v]) {
      stale += 1;
      continue;
    }
    if (cur.dist > dist[cur.v]) {
      stale += 1;
      continue;
    }
    done[cur.v] = 1;
    finalized.push(cur.v);
    const station = graph.at(cur.v);
    if (!station) continue;
    for (const entry of station.adj) {
      if (skipFault && entry.edge.status === 'fault') continue;
      const next = entry.to;
      const nd = dist[cur.v] + entry.weight;
      relaxations += 1;
      if (nd < dist[next]) {
        dist[next] = nd;
        prev[next] = cur.v;
        hops[next] = hops[cur.v] + 1;
        heap.push({ dist: nd, v: next });
        heapPushes += 1;
      }
    }
  }

  for (let i = 0; i < n; i += 1) {
    const station = graph.at(i);
    if (!station) continue;
    if (dist[i] === INF) continue;
    result.dist.set(station.id, dist[i]);
    result.prev.set(station.id, prev[i] === -1 ? null : graph.at(prev[i]).id);
    result.hops.set(station.id, hops[i]);
  }
  result.finalized = finalized.map((i) => graph.at(i).id);
  result.stats = {
    relaxations,
    heapPushes,
    heapPops,
    stale,
    vertices: graph.stationCount,
    edges: graph.edgeCount,
    elapsedMs: Number((performance.now() - startedAt).toFixed(4)),
  };
  return result;
}

/**
 * 依据 Dijkstra 的 prev 数组恢复完整路径（从起点到终点）
 * @returns {{path:number[], distance:number, hops:number}|null} 不可达返回 null
 */
export function restorePath(graph, result, targetId) {
  if (!result.prev.has(targetId)) return null;
  const distance = result.dist.get(targetId);
  const path = [];
  let cur = targetId;
  const guard = new Set();
  while (cur !== null && cur !== undefined) {
    if (guard.has(cur)) break; // 防御性检查：prev 理论上无环
    guard.add(cur);
    path.push(cur);
    if (cur === result.sourceId) break;
    cur = result.prev.get(cur);
  }
  if (path[path.length - 1] !== result.sourceId) return null;
  path.reverse();
  return { path, distance, hops: result.hops.get(targetId) ?? path.length - 1 };
}

/**
 * BFS 广度优先遍历（自研链式队列）
 * 时间复杂度 O(V + E)，空间 O(V)
 * @returns {{order:number[], depth:Map<number,number>, prev:Map<number,number|null>}}
 */
export function bfs(graph, sourceId, options = {}) {
  const skipFault = options.skipFault !== false;
  const order = [];
  const depth = new Map();
  const prev = new Map();
  const visited = new Set();
  const source = graph.findStation(sourceId);
  if (!source) return { order, depth, prev };
  const queue = new LinkedQueue();
  queue.enqueue(source.id);
  visited.add(source.id);
  depth.set(source.id, 0);
  prev.set(source.id, null);

  while (!queue.isEmpty()) {
    const id = queue.dequeue();
    order.push(id);
    const station = graph.findStation(id);
    if (!station) continue;
    for (const entry of station.adj) {
      if (skipFault && entry.edge.status === 'fault') continue;
      const neighbor = graph.at(entry.to);
      if (!neighbor || visited.has(neighbor.id)) continue;
      visited.add(neighbor.id);
      depth.set(neighbor.id, depth.get(id) + 1);
      prev.set(neighbor.id, id);
      queue.enqueue(neighbor.id);
    }
  }
  return { order, depth, prev };
}

/**
 * BFS 最少中转次数路径（与 Dijkstra 的"最短里程"形成对比）
 */
export function shortestHopPath(graph, sourceId, targetId, options = {}) {
  const result = bfs(graph, sourceId, options);
  if (!result.depth.has(targetId)) return null;
  const path = [];
  let cur = targetId;
  while (cur !== null && cur !== undefined) {
    path.push(cur);
    if (cur === sourceId) break;
    cur = result.prev.get(cur);
  }
  path.reverse();
  return { path, hops: result.depth.get(targetId) };
}

/**
 * 连通分量分析（多次 BFS）
 * @returns {{components:number[][], isolated:number[], reachableCount:number}}
 */
export function connectedComponents(graph, options = {}) {
  const visited = new Set();
  const components = [];
  for (const station of graph.stationList()) {
    if (visited.has(station.id)) continue;
    const { order } = bfs(graph, station.id, options);
    order.forEach((id) => visited.add(id));
    components.push(order);
  }
  const isolated = components.filter((c) => c.length === 1).flat();
  return { components, isolated, reachableCount: visited.size };
}

/**
 * Prim 最小生成树（可选扩展）
 * 以最小堆维护"候选边"，时间复杂度 O(E log E)，空间 O(V + E)。
 * 图不连通时返回最小生成森林，并在结果中标记。
 */
export function primMST(graph, options = {}) {
  const skipFault = options.skipFault !== false;
  const stations = graph.stationList();
  const edges = [];
  let total = 0;
  let components = 0;
  const inTree = new Set();
  const heap = new MinHeap(64);
  const componentMap = new Map(); // 记录每个点属于哪个连通块

  for (const start of stations) {
    if (inTree.has(start.id)) continue;
    components += 1; // 新的连通块
    const currentCompId = components;
    
    inTree.add(start.id);
    componentMap.set(start.id, currentCompId);

    for (const entry of start.adj) {
      if (skipFault && entry.edge.status === 'fault') continue;
      heap.push({ dist: entry.weight, from: start.id, to: graph.at(entry.to).id, key: entry.edge.key });
    }
    
    while (!heap.isEmpty()) {
      const cur = heap.pop();
      if (inTree.has(cur.to)) continue;
      inTree.add(cur.to);
      componentMap.set(cur.to, currentCompId); // 标记属于当前块
      
      // 【核心修改】：把 compId 加到返回的边里
      edges.push({ from: cur.from, to: cur.to, weight: cur.dist, key: cur.key, compId: currentCompId });
      
      total += cur.dist;
      const station = graph.findStation(cur.to);
      for (const entry of station.adj) {
        if (skipFault && entry.edge.status === 'fault') continue;
        const neighbor = graph.at(entry.to);
        if (inTree.has(neighbor.id)) continue;
        heap.push({ dist: entry.weight, from: station.id, to: neighbor.id, key: entry.edge.key });
      }
    }
  }
  return { edges, total, components };
}

/**
 * 插入排序（按关键字降序）
 * 时间 O(n^2)，空间 O(1)，稳定；用于站点负载排行。
 * @returns {{sorted:T[], comparisons:number, moves:number}}
 */
export function insertionSortBy(items, compare) {
  const arr = items.slice();
  let comparisons = 0;
  let moves = 0;
  for (let i = 1; i < arr.length; i += 1) {
    const key = arr[i];
    let j = i - 1;
    while (j >= 0) {
      comparisons += 1;
      if (compare(arr[j], key) <= 0) break;
      arr[j + 1] = arr[j];
      moves += 1;
      j -= 1;
    }
    arr[j + 1] = key;
    if (j + 1 !== i) moves += 1;
  }
  return { sorted: arr, comparisons, moves };
}
