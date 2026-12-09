/**
 * 命令行测试入口：直接运行 16 条课程设计用例，便于批改与回归。
 * 用法：node tests/run-tests.mjs
 */
import { runTestSuite } from '../server/services/testSuite.js';

const suite = runTestSuite();

console.log('\n快递中转网络 · 课程设计测试用例');
console.log('='.repeat(72));
for (const item of suite.cases) {
  const mark = item.pass ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${item.id}  ${item.name}  (${item.category}, ${item.ms} ms)`);
  if (!item.pass) {
    console.log(`       预期：${item.expected}`);
    console.log(`       实际：${item.actual}`);
  }
}
console.log('='.repeat(72));
const edgeCases = suite.categories['边界'] + suite.categories['异常'];
console.log(`通过 ${suite.passed}/${suite.total}，耗时 ${suite.durationMs} ms，其中边界/异常 ${edgeCases} 条`);
process.exit(suite.passed === suite.total ? 0 : 1);
