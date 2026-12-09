/** 性能实验：小 / 中 / 大三档随机网络，堆优化 vs 朴素 Dijkstra */
import { api } from '../api.js';
import { esc, fmtInt, fmtNumber } from '../utils.js';
import { icon, hydrateIcons, toast, errorMessage, setBusy } from '../ui.js';

export const meta = { title: '性能实验', subtitle: '最小堆优化 Dijkstra 与朴素实现的规模对比', icon: 'cpu' };

const PRESETS = [
  { key: 'small', label: '小规模', desc: '1000 站 · 3000 线', vertices: 1000, edges: 3000 },
  { key: 'medium', label: '中规模', desc: '2000 站 · 6000 线', vertices: 2000, edges: 6000 },
  { key: 'large', label: '大规模', desc: '4000 站 · 12000 线', vertices: 4000, edges: 12000 },
];

let result = null;
let busy = false;

export async function render(view) {
  view.innerHTML = `<div class="page-stack rise">
    <div class="card">
      <div class="card-head">
        <div><h3>实验配置</h3><div class="sub">随机连通图：先建随机生成树保证连通，再随机补边</div></div>
        <div class="head-actions"><span class="badge neutral mono">性能计时 performance.now()</span></div>
      </div>
      <div class="card-body">
        <div class="bench-presets" id="bench-presets">
          ${PRESETS.map((p) => `<label class="bench-preset">
            <input type="checkbox" checked value="${p.key}">
            <div><strong>${p.label}</strong><span>${p.desc}</span></div>
          </label>`).join('')}
        </div>
        <div class="row wrap" style="margin-top:4px;gap:10px">
          <button class="btn primary" id="btn-run">${icon('cpu')}运行性能实验</button>
          <span class="muted" style="font-size:11.5px">含随机图构建与预热、5 轮计时，通常 1–2 秒完成</span>
        </div>
      </div>
    </div>
    <div id="bench-result">
      <div class="card result-empty">${icon('cpu')}<strong>还没有实验数据</strong><p>选择至少一种规模，点击「运行性能实验」，系统会为每个规模随机生成一张连通图并重复查询取平均。</p></div>
    </div>
  </div>`;

  hydrateIcons(view);
  view.querySelector('#btn-run').addEventListener('click', () => run(view));
  if (result) renderResult(view);
}

async function run(view) {
  if (busy) return;
  const button = view.querySelector('#btn-run');
  const checked = [...view.querySelectorAll('#bench-presets input:checked')].map((input) => input.value);
  if (!checked.length) {
    toast('请至少选择一种规模', 'warn');
    return;
  }
  const sizes = PRESETS.filter((p) => checked.includes(p.key)).map((p) => ({ vertices: p.vertices, edges: p.edges }));
  busy = true;
  setBusy(button, true, '计算中');
  const output = view.querySelector('#bench-result');
  output.innerHTML = `<div class="card"><div class="card-body"><div class="row" style="gap:12px;align-items:center"><span class="spinner"></span><div><strong style="font-size:13px">正在构建随机网络并计时…</strong><div class="muted" style="font-size:11.5px;margin-top:4px">${sizes.map((s) => `${s.vertices} 站`).join(' / ')}</div></div></div><div class="skeleton" style="height:220px;margin-top:18px"></div></div></div>`;
  try {
    result = await api.benchmark(sizes);
    renderResult(view);
    toast('实验完成', 'ok');
  } catch (error) {
    output.innerHTML = `<div class="card"><div class="empty">${icon('alert')}<strong>实验失败</strong><div>${esc(errorMessage(error))}</div></div></div>`;
    hydrateIcons(output);
  } finally {
    busy = false;
    setBusy(button, false);
  }
}

function renderResult(view) {
  const output = view.querySelector('#bench-result');
  if (!output || !result) return;
  const rows = result.rows;
  const maxMs = Math.max(...rows.flatMap((r) => [r.heapDijkstraMs, r.naiveDijkstraMs || 0]), 0.001);
  const hasNaive = rows.some((r) => r.naiveDijkstraMs !== null);
  const avgSpeedup = rows.filter((r) => r.speedup).map((r) => r.speedup);

  output.innerHTML = `<div class="page-stack">
    <div class="stat-row cols-3">
      <div class="card stat-card tone-violet">
        <div class="stat-top"><span class="stat-label">实验规模</span><span class="stat-icon">${icon('database')}</span></div>
        <div class="stat-value">${rows.length}<small>档</small></div>
        <div class="stat-foot">${rows.map((r) => `${r.vertices} 站`).join(' · ')}</div>
      </div>
      <div class="card stat-card tone-mint">
        <div class="stat-top"><span class="stat-label">总耗时</span><span class="stat-icon">${icon('clock')}</span></div>
        <div class="stat-value">${fmtNumber(result.totalMs, 0)}<small>ms</small></div>
        <div class="stat-foot">含随机图构建与多轮查询</div>
      </div>
      <div class="card stat-card tone-amber">
        <div class="stat-top"><span class="stat-label">堆优化加速比</span><span class="stat-icon">${icon('zap')}</span></div>
        <div class="stat-value">${avgSpeedup.length ? fmtNumber(avgSpeedup.reduce((a, b) => a + b, 0) / avgSpeedup.length, 2) : '—'}<small>x</small></div>
        <div class="stat-foot">${hasNaive ? '相对朴素 O(V²) 实现' : '本轮未启用朴素对照'}</div>
      </div>
    </div>

    <div class="grid-1-2">
      <div class="card">
        <div class="card-head"><div><h3>单次查询耗时</h3><div class="sub">柱高按本轮最大值等比缩放</div></div></div>
        <div class="card-body">
          <div class="bench-legend"><span><i class="lg-heap"></i>堆优化 Dijkstra</span><span><i class="lg-naive"></i>朴素 Dijkstra</span><span><i class="lg-bfs"></i>BFS 参照</span></div>
          <div class="bench-chart">
            ${rows.map((row) => `<div class="bench-group">
              <div class="bench-bars">
                <div class="bench-bar heap" style="height:${Math.max(3, (row.heapDijkstraMs / maxMs) * 100)}%" title="${fmtNumber(row.heapDijkstraMs, 3)} ms"><b>${fmtNumber(row.heapDijkstraMs, 2)}</b></div>
                <div class="bench-bar naive" style="height:${Math.max(3, ((row.naiveDijkstraMs || 0) / maxMs) * 100)}%" title="${row.naiveDijkstraMs === null ? '规模过大未测' : `${fmtNumber(row.naiveDijkstraMs, 2)} ms`}"><b>${row.naiveDijkstraMs === null ? '—' : fmtNumber(row.naiveDijkstraMs, 1)}</b></div>
                <div class="bench-bar bfs" style="height:${Math.max(3, (row.bfsMs / maxMs) * 100)}%" title="${fmtNumber(row.bfsMs, 3)} ms"><b>${fmtNumber(row.bfsMs, 2)}</b></div>
              </div>
              <div class="bench-label">${row.vertices} 站<small>${row.edges} 边</small></div>
            </div>`).join('')}
          </div>
          <div class="muted" style="font-size:10.5px;margin-top:10px">单位 ms · 每档取 ${rows[0]?.queries || 1} 次随机源查询、5 轮计时的最小值</div>
          <div class="bench-note">堆实现额外保留 prev / hops 供路径恢复，常数开销更大；随着 V 增大，朴素实现 O(V²) 的二次增长被迅速拉开，堆优化 O((V+E) log V) 的优势才充分体现。</div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>运行环境与复杂度</h3><div class="sub">实测数据由 Node 运行时直接计时</div></div></div>
        <div class="card-body">
          <div class="env-list">
            <div><span>Node</span><b>${esc(result.environment.node)}</b></div>
            <div><span>平台</span><b>${esc(result.environment.platform)}</b></div>
            <div><span>CPU</span><b style="font-size:11px">${esc(result.environment.cpu)}</b></div>
            <div><span>常驻内存</span><b>${result.environment.memoryMb} MB</b></div>
          </div>
          <div class="section-gap">
            <div class="section-label">复杂度对照</div>
            <div class="complexity-list">
              <div><span class="badge ok mono">堆优化</span><code>${esc(result.complexity.heapDijkstra)}</code><p>最小堆取最近节点，懒删除跳过过期堆顶</p></div>
              <div><span class="badge warn mono">朴素</span><code>${esc(result.complexity.naiveDijkstra)}</code><p>每轮线性扫描未确定集合，小图上常数小而接近</p></div>
              <div><span class="badge info mono">BFS</span><code>${esc(result.complexity.bfs)}</code><p>只求跳数，不考虑权重</p></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>明细数据</h3><div class="sub">每档规模的堆操作与松弛次数</div></div></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>规模</th><th>顶点 V</th><th>边 E</th><th style="text-align:right">堆 Dijkstra</th><th style="text-align:right">朴素 Dijkstra</th><th style="text-align:right">加速比</th><th style="text-align:right">BFS</th><th style="text-align:right">每查询松弛</th><th style="text-align:right">每查询堆操作</th></tr></thead>
          <tbody>
            ${rows.map((row) => `<tr>
              <td class="strong">${row.vertices} 站</td>
              <td class="num">${fmtInt(row.vertices)}</td>
              <td class="num">${fmtInt(row.edges)}</td>
              <td class="num" style="text-align:right;color:var(--accent)">${fmtNumber(row.heapDijkstraMs, 3)} ms</td>
              <td class="num" style="text-align:right">${row.naiveDijkstraMs === null ? '<span class="dim">规模跳过</span>' : `${fmtNumber(row.naiveDijkstraMs, 3)} ms`}</td>
              <td class="num" style="text-align:right">${row.speedup ? `<span class="badge ${row.speedup >= 2 ? 'ok' : row.speedup >= 1 ? 'info' : 'warn'}">${row.speedup}×</span>` : '—'}</td>
              <td class="num" style="text-align:right">${fmtNumber(row.bfsMs, 3)} ms</td>
              <td class="num" style="text-align:right">${fmtInt(row.relaxationsPerQuery)}</td>
              <td class="num" style="text-align:right">${fmtInt(row.heapOpsPerQuery)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  </div>`;
  hydrateIcons(output);
}
