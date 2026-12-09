/** 设计说明：题目要求对照、数据结构、算法复杂度与架构 */
import { esc } from '../utils.js';
import { icon, hydrateIcons } from '../ui.js';

export const meta = { title: '设计说明', subtitle: '题目要求对照 · 核心结构 · 算法复杂度 · 系统架构', icon: 'book' };

const STRUCTURES = [
  { name: '顺序表 Vector', file: 'server/core/Vector.js', use: '站点槽位、邻接表、包裹表', detail: '自研动态数组，容量按 1.5 倍扩容，空槽位用 freeSlots 复用；支持 push / get / set / removeAt / 归并排序。', op: '随机访问 O(1) · 尾部插入均摊 O(1)', tone: 'cyan' },
  { name: '链式队列 LinkedQueue', file: 'server/core/LinkedQueue.js', use: '站点收件队列、出站 FIFO 调度', detail: 'head / tail 双指针 + size 计数，入队出队均为常数时间；模拟时每站每轮从队头取至多 capacity 件。', op: '入队 O(1) · 出队 O(1)', tone: 'mint' },
  { name: '散列表 HashTable', file: 'server/core/HashTable.js', use: '站点编号 → 下标索引、包裹编号索引', detail: '257 个桶 + 链地址法解决冲突，记录冲突数、探测次数与装载因子，站点查找不必线性扫描。', op: '平均查找 O(1) · 最坏 O(n)', tone: 'violet' },
  { name: '最小堆 MinHeap', file: 'server/core/MinHeap.js', use: 'Dijkstra 优先队列', detail: '二叉堆上浮 / 下沉维护堆序，配合 done 数组做懒删除，堆顶过期元素直接弹出。', op: 'push O(log n) · pop O(log n)', tone: 'amber' },
  { name: '邻接表图 Graph', file: 'server/core/Graph.js', use: '无向带权中转网络', detail: '每个站点挂一条边表，addEdge 双向插入并保证权值一致；边以 min|max 为键存放，删除与查重 O(1)。', op: '加边 O(1) · 遍历 O(V+E)', tone: 'rose' },
];

const ALGOS = [
  { name: 'Dijkstra 最短路', file: 'server/algorithms/graphAlgorithms.js', time: 'O((V+E) log V)', space: 'O(V+E)', use: '最少里程路径规划', detail: '堆优化选点 + 松弛，prev 记录父节点，终点弹出后沿父指针回溯得到完整路径与逐段明细。' },
  { name: 'BFS 广度优先', file: 'server/algorithms/graphAlgorithms.js', time: 'O(V+E)', space: 'O(V)', use: '最少中转路径、可达性分层', detail: '链式队列逐层扩展，depth 记录跳数；也可判定故障后哪些站点仍然可达。' },
  { name: 'Prim 最小生成树', file: 'server/algorithms/graphAlgorithms.js', time: 'O(E log V)', space: 'O(V+E)', use: '骨干线路冗余分析', detail: '从任一站点出发不断选取连接已选集合的最小边，得到总里程最短的连通骨干网。' },
  { name: '直接插入排序', file: 'server/algorithms/graphAlgorithms.js', time: 'O(n²)', space: 'O(1)', use: '站点负载排行', detail: '稳定、原地排序；对近乎有序的队列长度序列效率较高，统计比较与移动次数。' },
];

const REQS = [
  ['核心数据结构不少于 3 种，且至少 1 种树 / 图', '顺序表、链式队列、散列表、最小堆、邻接表图，共 5 种', true],
  ['核心算法不少于 2 类，并给出时间复杂度', 'Dijkstra、BFS、Prim、插入排序 4 类，逐项标注复杂度', true],
  ['不得直接调用 STL / 标准库容器替代核心结构', 'Vector / Queue / HashTable / MinHeap / Graph 全部手写，仅用 Map 作边索引', true],
  ['支持新输入，非法输入给出明确异常', '统一 AppError + 错误码；站点 / 线路 / 包裹均支持增删改与前端表单校验', true],
  ['模块化设计，接口清晰', 'core / algorithms / services / http 四层，前端按页面模块拆分', true],
  ['测试用例不少于 12 条，其中边界异常不少于 4 条', '16 条用例（9 条边界 / 异常），页面内可一键回归', true],
  ['小 / 中 / 大三档规模性能实验', '1000 / 2000 / 4000 站三档，堆优化与朴素 Dijkstra 对比', true],
  ['源码包含 README、src、data、tests', 'README.md + server（源码）+ data（快照）+ tests（用例与实验）', true],
];

export async function render(view) {
  view.innerHTML = `<div class="page-stack rise">
    <div class="card doc-hero">
      <div>
        <div class="hero-eyebrow">${icon('book')}数据结构课程设计 · 题目五</div>
        <h2>快递中转网络与配送路线</h2>
        <p>以带权无向图描述城市之间的干线网络，用散列表做站点索引、链式队列驱动收件与调度、最小堆加速最短路计算，
        在前端以可交互地图、路径链、队列看板与性能图表呈现整套数据结构的行为。</p>
        <div class="row wrap" style="gap:8px;margin-top:18px">
          <span class="badge info mono">难度：中高</span>
          <span class="badge neutral mono">建议 4 人</span>
          <span class="badge ok mono">零第三方依赖</span>
          <span class="badge violet mono">Node + 原生 ES Modules</span>
        </div>
      </div>
      <div class="doc-hero-stats">
        <div><b>5</b><span>核心结构</span></div>
        <div><b>4</b><span>核心算法</span></div>
        <div><b>16</b><span>测试用例</span></div>
        <div><b>9</b><span>功能页面</span></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>题目要求对照</h3><div class="sub">逐条对照课程设计说明中的统一要求与题目五要求</div></div>
        <div class="head-actions"><span class="badge ok">${REQS.length} / ${REQS.length} 项覆盖</span></div>
      </div>
      <div class="table-wrap">
        <table class="table req-table">
          <thead><tr><th style="width:46%">要求</th><th>本系统实现</th><th style="width:70px;text-align:right">状态</th></tr></thead>
          <tbody>
            ${REQS.map(([req, impl]) => `<tr><td>${esc(req)}</td><td class="muted">${esc(impl)}</td><td style="text-align:right"><span class="badge ok"><i class="dot"></i>已满足</span></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="section-label">核心数据结构</div>
    <div class="doc-grid">
      ${STRUCTURES.map((s) => `<div class="card doc-card ${s.tone}">
        <div class="doc-card-head"><h3>${esc(s.name)}</h3><span class="badge neutral mono">${esc(s.op)}</span></div>
        <p class="doc-use">用于：${esc(s.use)}</p>
        <p class="doc-detail">${esc(s.detail)}</p>
        <code class="doc-file">${esc(s.file)}</code>
      </div>`).join('')}
    </div>

    <div class="section-label">核心算法与复杂度</div>
    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>算法</th><th>用途</th><th>时间复杂度</th><th>空间复杂度</th><th>实现要点</th></tr></thead>
          <tbody>
            ${ALGOS.map((a) => `<tr>
              <td class="strong">${esc(a.name)}<div class="mono-lite" style="font-size:10px;margin-top:3px">${esc(a.file)}</div></td>
              <td class="muted">${esc(a.use)}</td>
              <td><span class="badge info mono">${esc(a.time)}</span></td>
              <td><span class="badge neutral mono">${esc(a.space)}</span></td>
              <td class="muted" style="font-size:11.5px">${esc(a.detail)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><div><h3>系统架构</h3><div class="sub">前后端分层，核心结构不依赖任何第三方库</div></div></div>
        <div class="card-body">
          <div class="arch-layers">
            <div class="arch-layer"><span class="arch-tag">表现层</span><div><b>web/</b><p>原生 ES Modules 单页应用：hash 路由 + 9 个页面模块，SVG 网络地图与图表全部手绘</p></div></div>
            <div class="arch-arrow">↓ HTTP / JSON</div>
            <div class="arch-layer"><span class="arch-tag">接口层</span><div><b>server/index.js</b><p>零依赖 http 服务，REST 路由、参数校验、静态资源与快照导出</p></div></div>
            <div class="arch-arrow">↓ 调用</div>
            <div class="arch-layer"><span class="arch-tag">业务层</span><div><b>server/services/</b><p>networkService 组织图与包裹状态，persistence 原子落盘，benchmark / testSuite 提供实验与回归</p></div></div>
            <div class="arch-arrow">↓ 依赖</div>
            <div class="arch-layer"><span class="arch-tag">核心层</span><div><b>server/core · algorithms</b><p>Vector、LinkedQueue、HashTable、MinHeap、Graph 与 Dijkstra / BFS / Prim / 插入排序</p></div></div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>运行与数据</h3><div class="sub">本地一条命令启动，数据自动持久化</div></div></div>
        <div class="card-body">
          <div class="run-step"><span>01</span><div><b>启动服务</b><code>start.bat</code> 或 <code>node server/index.js</code></div></div>
          <div class="run-step"><span>02</span><div><b>访问界面</b><code>http://127.0.0.1:4580</code>（端口占用自动顺延）</div></div>
          <div class="run-step"><span>03</span><div><b>持久化</b>变更后 250 ms 防抖写入 <code>data/state.json</code>，采用临时文件 + rename 原子替换</div></div>
          <div class="run-step"><span>04</span><div><b>初始数据</b><code>server/data/seed.js</code>：24 个站点、36 条线路、12 件包裹</div></div>
          <div class="run-step"><span>05</span><div><b>一键复原</b>顶栏「复原数据」调用 <code>POST /api/reset</code> 回到种子状态</div></div>
          <div class="compare" style="margin-top:16px">
            <h4>${icon('info')}关于「不用 STL」</h4>
            <p>JavaScript 没有 STL，本系统因此把顺序表、链式队列、散列表、二叉堆、邻接表全部手写实现，
            并在界面上直接暴露它们的容量、冲突、堆操作等运行时指标，便于答辩演示。</p>
          </div>
        </div>
      </div>
    </div>
  </div>`;
  hydrateIcons(view);
}
