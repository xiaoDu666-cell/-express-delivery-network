import { runBenchmark } from '../server/services/benchmark.js';
const res = runBenchmark({ sizes: [{ vertices: 100, edges: 300 }, { vertices: 500, edges: 1500 }, { vertices: 1200, edges: 3600 }] });
console.log(JSON.stringify(res.rows, null, 2));
const res2 = runBenchmark({ sizes: [{ vertices: 1200, edges: 3600 }] });
console.log(JSON.stringify(res2.rows, null, 2));
