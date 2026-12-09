# 快递中转网络与配送路线

> 数据结构课程设计 · 题目五（中高难度）· 4 人
> 带权无向图 + 链式队列 + 散列表 + 最小堆，零第三方依赖的 Node.js 全栈实现。

把原始 C++ 命令行程序重构为「浏览器可视化调度中心」：左侧 9 个功能页，覆盖网络地图、路径规划、包裹流转、队列仿真、排序与可达性分析、性能实验与 16 条自动化用例。后端只用 Node.js 内置模块（`node:http` / `node:fs`），前端为原生 ES Modules + SVG，**不需要 npm install，也不需要构建**。

界面采用 **象牙纸底 + 深墨绿 + 黄铜细线 + 衬线标题** 的亮色主题：浅色纸纹、细腻描边与衬线数字构成克制的编辑排版质感，打开即是完整仪表盘，没有登录与多余配置。

---

## 一、快速开始

环境要求：**Node.js ≥ 18**（开发环境 Node v24.21.0），现代浏览器（Edge / Chrome）。

```bat
:: Windows：双击 start.bat，或
node server/index.jsv
```

打开 <http://127.0.0.1:4580>。若 4580 被占用，服务会自动顺延到 4581、4582……以控制台打印的地址为准。

```bash
npm start        # 等价于 node server/index.js
npm test         # 命令行跑 16 条用例
npm run bench    # 命令行跑三档性能实验
```

> 首次启动会用 `server/data/seed.js` 生成 24 个站点、36 条干线、12 个包裹，并写入 `data/state.json`；之后的修改在 250 ms 防抖后持久化。

---

## 二、功能页面

| 页面 | 路由 | 主要内容 |
| --- | --- | --- |
| 总览 | `#/overview` | 网络健康度、签收率、包裹状态分布、核心枢纽、实时动态 |
| 网络地图 | `#/map` | **双视图无缝切换**：抽象拓扑（SVG 中国地图状拓扑，支持力导向重排、拖拽）与 真实地图（基于 Leaflet + 高德底图，支持动态物流轨迹仿真） 均支持缩放/拖拽；站点与线路详情、故障切换 |
| 路径规划 | `#/route` | 最少里程（Dijkstra）与最少中转（BFS）双策略、路径链、松弛/堆操作统计 |
| 包裹中心 | `#/parcels` | 新建、收件、删除、状态筛选、物流轨迹抽屉、路线进度 |
| 队列模拟 | `#/simulate` | 按时间片推进，站点链式队列看板、逐跳转运事件流、单步/自动播放 |
| 负载与异常 | `#/analytics` | 插入排序负载排行、异常包裹扫描、BFS 可达性分层、Prim 最小生成树 |
| 性能实验 | `#/benchmark` | 1000/2000/4000 三档随机图，堆优化 vs 朴素 Dijkstra vs BFS，5 轮计时 |
| 测试用例 | `#/tests` | 16 条用例一键回归，分类筛选、通过率环、失败详情 |
| 设计说明 | `#/about` | 题目要求对照、数据结构/算法复杂度、分层架构、运行说明 |

顶栏支持**导出快照**（`GET /api/export`）与**复原数据**（回到种子状态）；右上角轮次徽标随每次变更刷新。

### 部分功能设计说明
#### 地图可视化设计（双核视图）

为了兼顾“算法过程直观展示”与“真实业务场景落地”，系统提供了无缝切换的双地图视图：

1. **抽象拓扑图（SVG 原生实现）**：
   - 用于演示图算法（Dijkstra、BFS、Prim）的计算过程。
   - 支持力导向自动布局、滚轮缩放、节点拖拽并持久化保存坐标。
   - 核心价值：剥离了真实地理信息的干扰，让调度员一眼看清“节点度”、“里程权重”和“连线状态（故障/正常）”。

2. **真实在线地图（Leaflet + 高德底图）**：
   - 用于展示包裹流转在真实中国地图上的宏观位置。
   - **高亮联动**：查询路径时，两个视图同步高亮。
   - **动态轨迹仿真**：模拟电商平台的快递物流，包裹查询路径后，地图上会生成一个带气泡的“运输车”，沿着高亮路线平滑巡航。
   - **精准交互**：对光标进行了精细定制（空白处十字准星、站点处小手、拖拽时抓手），提升后台调度系统的专业感。

---

## 三、目录结构

```text
快递中转网络系统/
├─ start.bat                  # Windows 一键启动
├─ package.json               # npm start / test / bench 脚本
├─ README.md
├─ server/                    # 后端源码（对应作业要求的 src）
│  ├─ index.js                # 零依赖 HTTP 服务 + REST 路由 + 静态托管
│  ├─ core/                   # 手写核心数据结构
│  │  ├─ Vector.js            # 顺序表（动态数组）
│  │  ├─ LinkedQueue.js       # 链式队列（head/tail 双指针）
│  │  ├─ HashTable.js         # 链地址法散列表（257 桶）
│  │  ├─ MinHeap.js           # 二叉最小堆（懒删除）
│  │  ├─ Graph.js             # 邻接表无向图
│  │  └─ AppError.js          # 统一业务异常
│  ├─ algorithms/
│  │  └─ graphAlgorithms.js   # Dijkstra / BFS / Prim / 插入排序
│  ├─ services/
│  │  ├─ networkService.js    # 业务编排、仿真、缓存、快照
│  │  ├─ persistence.js       # JSON 原子写（tmp + rename）
│  │  ├─ benchmark.js         # 随机图 + 堆/朴素计时
│  │  └─ testSuite.js         # 16 条课程设计用例
│  └─ data/seed.js            # 24 站点 / 36 线路 / 12 包裹
├─ web/                       # 前端源码
│  ├─ index.html
│  ├─ css/                    # 基础系统 style.css；亮色主题 light.css + light-refine.css；布局 views.css / pages.css
│  └─ js/
│     ├─ app.js               # hash 路由 + 外壳
│     ├─ api.js  utils.js  ui.js  common.js
│     ├─ map.js               # SVG 网络地图（缩放/拖拽/力导向）
│     ├─ RealMap.js           # Leaflet 真实地图（高德底图、行车轨迹、气泡动画）
│     └─ pages/               # 9 个页面模块（mapPage.js 等）
├─ tests/
│  ├─ run-tests.mjs           # 命令行测试入口
│  └─ run-benchmark.mjs       # 命令行性能实验
├─ data/state.json            # 运行时状态（可删除，重启自动重建）
├─ reference/                 # original.cpp（原始 C++，GBK）与课程设计说明.docx，仅作对照
└─ _scratch/                  # 开发期临时脚本与截图，非交付内容，可整目录删除
```

> 实验报告与源码文件夹同级：`快递中转网络系统_实验报告.docx`。

---

## 四、核心数据结构（全部手写，未用第三方容器替代）

| 结构 | 源码 | 用途 | 关键点 | 复杂度 |
| --- | --- | --- | --- | --- |
| 顺序表 Vector | `server/core/Vector.js` | 站点槽位、邻接表、包裹表 | 容量 1.5 倍扩容、空槽 freeSlots 复用 | 尾部插入 O(1) 均摊，插入/删除 O(n) |
| 链式队列 LinkedQueue | `server/core/LinkedQueue.js` | 站点收件队列、出站 FIFO | head/tail 双指针 + size 计数 | 入队/出队 O(1) |
| 散列表 HashTable | `server/core/HashTable.js` | 站点编号 → 下标、包裹编号 → 索引 | 链地址法、257 桶、冲突/探测统计 | 平均 O(1)，最坏 O(n) |
| 最小堆 MinHeap | `server/core/MinHeap.js` | Dijkstra 优先队列 | 数组存完全二叉树，懒删除跳过过期堆顶 | push/pop O(log n) |
| 邻接表 Graph | `server/core/Graph.js` | 无向带权中转网络 | 每条边存两端邻接项，`min\|max` 键保证唯一 | 加边 O(1)，查询邻接 O(degree) |

> 说明：JavaScript 的 `Map` 只用于邻接边索引和算法内部的 `dist/prev` 映射（与 C++ 的辅助数组等价），五种核心结构均为自行实现；散列表的桶数、冲突次数、平均探测长度可在「总览 → 底层数据结构」中查看。

---

## 五、核心算法

| 算法 | 源码 | 用途 | 时间复杂度 | 空间 |
| --- | --- | --- | --- | --- |
| Dijkstra（最小堆 + 懒删除） | `server/algorithms/graphAlgorithms.js` | 最少里程路径、最近站点、ETA | O((V+E) log V) | O(V+E) |
| BFS | 同上 | 最少中转路径、可达性分层、连通分量 | O(V+E) | O(V) |
| Prim | 同上 | 最小生成树、干线冗余分析 | O(E log V) | O(V+E) |
| 直接插入排序 | 同上 | 站点队列负载排行（稳定、原地） | O(n²) | O(1) |
| 路径恢复 | 同上 | 依据 prev 父指针从终点回溯 | O(L)，L 为跳数 | O(L) |

Dijkstra 在松弛成功后记录 `prev[to] = from`，终点出堆即停止；`stats` 同时返回松弛次数、堆 push/pop、过期堆顶数量与耗时，前端「算法执行」卡片直接展示这些指标。哈希路径缓存以状态版本号（`version`）失效，避免每次查询都重算。

---

## 六、REST 接口

所有响应统一为 `{ "ok": true, "data": ... }` 或 `{ "ok": false, "error": { "code", "message", "details" } }`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| GET | `/api/overview` | 总览：统计、枢纽、动态、结构指标 |
| GET | `/api/graph` | 地图节点与线路 |
| GET | `/api/log` | 最近操作日志 |
| GET / POST | `/api/stations` | 站点列表 / 新建 |
| GET / PATCH / DELETE | `/api/stations/:id` | 详情 / 修改（名称、层级、坐标等）/ 删除 |
| POST | `/api/stations/:id/dispatch` | 出站调度，body `{ capacity }` |
| GET / POST | `/api/roads` | 线路列表 / 新建 |
| PATCH / DELETE | `/api/roads/:key` | 修改里程、停运/恢复 / 删除 |
| GET / POST | `/api/parcels` | 包裹列表 / 新建 |
| GET / DELETE | `/api/parcels/:id` | 详情（含轨迹）/ 删除 |
| POST | `/api/parcels/:id/pickup` | 收件入队 |
| GET | `/api/route?from&to&mode=distance\|hops&skipFault=1` | 最短路径规划 |
| GET | `/api/reachability?from` | BFS 可达性与分层 |
| GET | `/api/load-rank` | 插入排序负载排行 |
| GET | `/api/abnormal` | 异常包裹清单 |
| GET | `/api/mst` | 最小生成树 |
| GET | `/api/structures` | 五种结构运行指标 |
| POST | `/api/simulate/step` | 推进一个时间片，body `{ capacity }` |
| POST | `/api/simulate/reset` | 重置轮次与队列 |
| POST | `/api/benchmark` | 性能实验，body `{ sizes:[{vertices,edges}] }` |
| POST | `/api/tests/run` | 运行 16 条用例 |
| POST | `/api/reset` | 恢复种子数据 |
| GET | `/api/export` | 下载完整状态快照 JSON |

---

## 七、测试

```bash
npm test
# 通过 16/16，耗时 ~23 ms，其中边界/异常 9 条
```

16 条用例（T01–T16）覆盖：散列表命中、唯一性/自环/非正权/重复边四类非法输入、Dijkstra 距离与路径恢复、不可达提示、故障重算、BFS 可达性、插入排序稳定性、空队列、重复收件、删站异常、MST 覆盖、出站签收。每条用例使用独立的 `NetworkService` 实例，可重复执行。

页面「测试用例」会调用 `POST /api/tests/run` 并以通过率环、分类条和失败详情展示，结果不写入持久化状态。

---

## 八、性能实验

```bash
npm run bench
```

方法：每档随机生成连通图（先随机生成树保证连通，再补边），预热两轮后三种实现交替计时，共 5 轮各取最快值，再除以查询数。默认三档（E = 3V）：

| 规模 | 边数 | 堆优化 Dijkstra | 朴素 O(V²) | 加速比 |
| --- | --- | --- | --- | --- |
| 1000 站 | 3000 | 0.58 ms | 1.33 ms | 2.31× |
| 2000 站 | 6000 | 1.93 ms | 5.50 ms | 2.86× |
| 4000 站 | 12000 | 5.22 ms | 20.42 ms | 3.91× |

（数据来自开发机 AMD Ryzen 7 7735HS / Node v24.21.0，绝对值随机器波动，趋势稳定。）

结论：小规模时堆的建堆与懒删除常数开销占比高，两者接近；规模增大后朴素实现的 O(V²) 二次增长迅速拉开差距，堆优化的 O((V+E) log V) 优势显现。计时不含随机图构建，也不含结果 Map 物化以外的额外统计。

---

## 九、数据与持久化

- 种子数据：24 站点（6 个一级枢纽、9 个区域转运、9 个末端网点）、36 条线路、12 个包裹；总里程 18 690 km，MST 23 条边 / 10 630 km，冗余率 43.1%。
- 修改经 250 ms 防抖后写入 `data/state.json`，采用临时文件 + `rename` 原子替换，降低半写风险。
- 删除 `data/state.json` 或点击顶栏「复原」即可回到种子状态；`POST /api/reset` 等价。

---

## 十、课程要求对照

| 要求 | 实现 |
| --- | --- |
| 核心数据结构 ≥ 3 种，至少 1 种树/图 | 顺序表、链式队列、散列表、最小堆、邻接表图，共 5 种 |
| 核心算法 ≥ 2 类并给出复杂度 | Dijkstra、BFS、Prim、直接插入排序，页面与文档均标注 |
| 不得直接用 STL/标准容器替代核心结构 | 五种结构全部手写；`Map` 仅作辅助索引 |
| 支持新输入、异常输入处理 | 统一 `AppError` + 校验层；前后端双重校验，非法输入有明确提示 |
| 模块化设计 | core / algorithms / services / http 四层；前端按页面模块拆分 |
| 测试用例 ≥ 12 条，边界异常 ≥ 4 条 | 16 条，其中 9 条边界/异常 |
| 小/中/大三档性能实验 | 1000 / 2000 / 4000 站，堆优化与朴素对比 |
| 源码含 README、src、data、tests | 本 README、`server/`+`web/`（src）、`data/`、`tests/` |

---

## 十一、临时文件

开发期的截图脚本、CDP 驱动、Edge 临时配置与测试快照全部集中在 `_scratch/`，**不属于交付内容**，可直接删除；服务运行只依赖 `server/`、`web/`、`data/`。

---

## 十二、已知限制

- 单进程内存状态 + JSON 文件持久化，定位是课程演示而非生产级并发服务。
- 地图采用力导向布局近似中国地理形状，节点可拖拽调整并保存坐标，不是 GIS 投影。
- 浏览器需支持 ES Modules 与 SVG；不支持 IE。
- 性能数字受 CPU、Node 版本与后台负载影响，比较趋势比绝对值更有意义。
