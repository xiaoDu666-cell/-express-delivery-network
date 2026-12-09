import { runBenchmark } from '../server/services/benchmark.js';
for (let i = 0; i < 2; i += 1) {
  const res = runBenchmark({ sizes: [{ vertices: 500, edges: 1500 }, { vertices: 1500, edges: 4500 }, { vertices: 4000, edges: 12000 }] });
  console.log(res.rows.map((r) => [r.vertices, r.heapDijkstraMs, r.naiveDijkstraMs, r.speedup, r.bfsMs].join(' | ')).join('\n'));
  console.log('total', res.totalMs);
}
