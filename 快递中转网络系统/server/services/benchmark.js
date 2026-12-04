import os from 'node:os';
import { Graph } from '../core/Graph.js';
import { dijkstra, bfs } from '../algorithms/graphAlgorithms.js';

/**
 * 随机连通图生成器
 * 先构造一棵随机生成树保证连通，再补足 m - (n-1) 条不重复的边。
 */
export function buildRandomGraph(n, m) {
  const graph = new Graph();
  for (let i = 1; i <= n; i += 1) graph.addStation({ id: i, name: `S${i}`, level: 2 });
  const used = new Set();
  for (let i = 2; i <= n; i += 1) {
    const parent = 1 + Math.floor(Math.random() * (i - 1));
    const a = Math.min(parent, i);
    const b = Math.max(parent, i);
    used.add(`${a}|${b}`);
    graph.addEdge(a, b, 1 + Math.floor(Math.random() * 1000), { type: '随机' });
  }
  let guard = 0;
  while (used.size < m && guard < m * 20) {
    guard += 1;
    const a = 1 + Math.floor(Math.random() * n);
    const b = 1 + Math.floor(Math.random() * n);
    if (a === b) continue;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (used.has(key)) continue;
    used.add(key);
    graph.addEdge(a, b, 1 + Math.floor(Math.random() * 1000), { type: '随机' });
  }
  return graph;
}

/** 朴素 O(V²) Dijkstra：每轮线性扫描未确定集合找最近点，同规模对比基线 */
function naiveDijkstra(graph, sourceId) {
  const n = graph.stations.size;
  const dist = new Array(n).fill(Number.POSITIVE_INFINITY);
  const done = new Uint8Array(n);
  const src = graph.indexOf(sourceId);
  dist[src] = 0;
  for (let step = 0; step < n; step += 1) {
    let u = -1;
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < n; i += 1) {
      if (!done[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u === -1) break;
    done[u] = 1;
    const station = graph.at(u);
    if (!station) continue;
    for (const entry of station.adj) {
      const nd = dist[u] + entry.weight;
      if (nd < dist[entry.to]) dist[entry.to] = nd;
    }
  }
  let sum = 0;
  for (let i = 0; i < n; i += 1) if (Number.isFinite(dist[i])) sum += dist[i];
  return sum;
}

/** 朴素实现最多跑到 4000 个站点（16M 次扫描，再大就会拖慢页面） */
const NAIVE_LIMIT = 4000;

/**
 * 性能实验：小 / 中 / 大三档随机网络
 * 返回每个规模下堆优化 Dijkstra、朴素 Dijkstra、BFS 的平均耗时。
 */
export function runBenchmark(options = {}) {
  const sizes = Array.isArray(options.sizes) && options.sizes.length > 0
    ? options.sizes
    : [
        { vertices: 1000, edges: 3000 },
        { vertices: 2000, edges: 6000 },
        { vertices: 4000, edges: 12000 },
      ];
  const rows = [];
  const totalStart = performance.now();

  for (const size of sizes) {
    const v = Math.max(10, Math.min(20000, Number(size.vertices) || 200));
    const e = Math.max(v - 1, Math.min(60000, Number(size.edges) || v * 3));
    const graph = buildRandomGraph(v, e);
    const queries = Math.max(1, Math.min(10, Math.round(3000 / v) || 1));
    const sources = Array.from({ length: queries }, () => 1 + Math.floor(Math.random() * v));

    // 预热两轮，排除首次调用与分支预测未稳定时的 JIT 开销
    for (let warm = 0; warm < 2; warm += 1) {
      for (const id of sources) {
        dijkstra(graph, id, { skipFault: true });
        bfs(graph, id, { skipFault: true });
        if (v <= NAIVE_LIMIT) naiveDijkstra(graph, id);
      }
    }

    // 三种实现同一轮内交替计时，5 轮各取最快一次，避免 GC 只砸中某一种实现
    const best = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    for (let round = 0; round < 5; round += 1) {
      const order = [0, 1, 2];
      if (round % 2 === 1) order.reverse();
      for (const which of order) {
        if (which === 2 && v > NAIVE_LIMIT) continue;
        const t0 = performance.now();
        for (const id of sources) {
          if (which === 0) dijkstra(graph, id, { skipFault: true });
          else if (which === 1) bfs(graph, id, { skipFault: true });
          else naiveDijkstra(graph, id);
        }
        best[which] = Math.min(best[which], performance.now() - t0);
      }
    }

    const heapMs = Number((best[0] / queries).toFixed(3));
    const bfsMs = Number((best[1] / queries).toFixed(3));
    const naiveMs = v <= NAIVE_LIMIT ? Number((best[2] / queries).toFixed(3)) : null;

    // 统计每查询的堆操作与松弛次数（不参与计时）
    let heapOps = 0;
    let relaxations = 0;
    for (const id of sources) {
      const result = dijkstra(graph, id, { skipFault: true });
      heapOps += result.stats.heapPushes + result.stats.heapPops;
      relaxations += result.stats.relaxations;
    }

    rows.push({
      vertices: v,
      edges: e,
      queries,
      heapDijkstraMs: heapMs,
      naiveDijkstraMs: naiveMs,
      bfsMs,
      speedup: naiveMs && heapMs > 0 ? Number((naiveMs / heapMs).toFixed(2)) : null,
      heapOpsPerQuery: Math.round(heapOps / queries),
      relaxationsPerQuery: Math.round(relaxations / queries),
    });
  }

  return {
    rows,
    totalMs: Number((performance.now() - totalStart).toFixed(1)),
    environment: {
      node: process.version,
      platform: `${process.platform} ${process.arch}`,
      cpu: os.cpus()[0]?.model || 'unknown',
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    },
    complexity: {
      heapDijkstra: 'O((V + E) log V)',
      naiveDijkstra: 'O(V² + E)',
      bfs: 'O(V + E)',
      build: 'O(V + E) 随机生成树 + 随机补边',
    },
  };
}
