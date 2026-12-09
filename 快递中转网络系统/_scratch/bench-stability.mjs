
import { runBenchmark } from '../server/services/benchmark.js';
for (let i=0;i<4;i++) {
  const r = runBenchmark({ sizes: [{vertices:500,edges:1500},{vertices:1000,edges:3000},{vertices:2000,edges:6000}] });
  console.log(r.rows.map(x=>x.vertices+': heap '+x.heapDijkstraMs+' naive '+x.naiveDijkstraMs+' x'+x.speedup).join(' | '));
}
