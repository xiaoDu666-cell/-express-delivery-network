import { Graph } from '../server/core/Graph.js';
import { dijkstra } from '../server/algorithms/graphAlgorithms.js';

function buildRandomGraph(n, m) {
  const graph = new Graph();
  for (let i = 1; i <= n; i += 1) graph.addStation({ id: i, name: 'S' + i, level: 2 });
  const used = new Set();
  for (let i = 2; i <= n; i += 1) {
    const parent = 1 + Math.floor(Math.random() * (i - 1));
    const a = Math.min(parent, i), b = Math.max(parent, i);
    used.add(a + '|' + b);
    graph.addEdge(a, b, 1 + Math.floor(Math.random() * 1000), { type: '随机' });
  }
  let guard = 0;
  while (used.size < m && guard < m * 20) {
    guard += 1;
    const a = 1 + Math.floor(Math.random() * n), b = 1 + Math.floor(Math.random() * n);
    if (a === b) continue;
    const key = a < b ? a + '|' + b : b + '|' + a;
    if (used.has(key)) continue;
    used.add(key);
    graph.addEdge(a, b, 1 + Math.floor(Math.random() * 1000), { type: '随机' });
  }
  return graph;
}

function naive(graph, sourceId, withMap) {
  const n = graph.stations.size;
  const dist = new Array(n).fill(Infinity);
  const done = new Uint8Array(n);
  const src = graph.indexOf(sourceId);
  dist[src] = 0;
  for (let step = 0; step < n; step += 1) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i += 1) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u === -1) break;
    done[u] = 1;
    const st = graph.at(u);
    for (const e of st.adj) { const nd = dist[u] + e.weight; if (nd < dist[e.to]) dist[e.to] = nd; }
  }
  if (withMap) { const m = new Map(); for (let i = 0; i < n; i += 1) if (Number.isFinite(dist[i])) m.set(graph.at(i).id, dist[i]); return m; }
  let sum = 0; for (let i = 0; i < n; i += 1) if (Number.isFinite(dist[i])) sum += dist[i];
  return sum;
}

for (const [v, e] of [[1000, 3000], [2000, 6000], [4000, 12000], [8000, 24000]]) {
  const g = buildRandomGraph(v, e);
  const src = 1;
  let heapMin = Infinity, naiveMin = Infinity, naiveMapMin = Infinity;
  for (let r = 0; r < 3; r += 1) {
    const t0 = performance.now(); const res = dijkstra(g, src, { skipFault: true }); heapMin = Math.min(heapMin, performance.now() - t0);
    const t1 = performance.now(); naive(g, src, false); naiveMin = Math.min(naiveMin, performance.now() - t1);
    const t2 = performance.now(); naive(g, src, true); naiveMapMin = Math.min(naiveMapMin, performance.now() - t2);
    if (r === 0) console.log('  check', v, res.stats.stale, res.stats.heapPushes);
  }
  console.log(v, 'edges', e, 'heap', heapMin.toFixed(2), 'naive', naiveMin.toFixed(2), 'naive+map', naiveMapMin.toFixed(2), 'speedup', (naiveMin / heapMin).toFixed(2));
}
