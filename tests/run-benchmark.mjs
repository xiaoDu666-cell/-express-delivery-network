/**
 * 命令行性能实验：三档随机网络，堆优化 Dijkstra vs 朴素 O(V²) vs BFS。
 * 用法：node tests/run-benchmark.mjs
 */
import { runBenchmark } from '../server/services/benchmark.js';

const result = runBenchmark();

console.log('\n快递中转网络 · 性能实验（每档取 5 轮最快值）');
console.log('='.repeat(78));
console.log('规模'.padEnd(12) + '边数'.padEnd(10) + '堆 Dijkstra'.padEnd(16) + '朴素 Dijkstra'.padEnd(16) + '加速比');
for (const row of result.rows) {
  console.log(
    `${row.vertices} 站`.padEnd(12)
    + String(row.edges).padEnd(10)
    + `${row.heapDijkstraMs} ms`.padEnd(16)
    + `${row.naiveDijkstraMs ?? '—'} ms`.padEnd(16)
    + `${row.speedup ?? '—'}×`,
  );
}
console.log('='.repeat(78));
console.log(`总耗时 ${result.totalMs} ms | Node ${result.environment.node} | ${result.environment.cpu}`);
console.log('复杂度：堆 O((V+E) log V)，朴素 O(V² + E)，BFS O(V+E)');
