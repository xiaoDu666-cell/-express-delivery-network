import { runBenchmark } from '../server/services/benchmark.js';
for (let i = 0; i < 2; i += 1) {
  const res = runBenchmark({ sizes: [{ vertices: 300, edges: 900 }, { vertices: 1000, edges: 3000 }, { vertices: 3000, edges: 9000 }] });
  console.log(res.rows.map((r) => [r.vertices, r.heapDijkstraMs, r.naiveDijkstraMs, r.speedup, r.bfsMs].join(' | ')).join('\n'));
  console.log('total', res.totalMs);
}
