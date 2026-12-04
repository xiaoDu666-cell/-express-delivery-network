# 快递中转网络与配送路线调度中心

![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-339933?style=flat-square&logo=node.js&logoColor=white)
![Vanilla JS](https://img.shields.io/badge/Frontend-Vanilla_JS_/_SVG-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Leaflet](https://img.shields.io/badge/Map-Leaflet_/_AMap-199900?style=flat-square&logo=leaflet&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

> **数据结构课程设计 · T05** | 核心结构全手写实现，未使用任何第三方图算法库。

本项目将真实的物流业务场景（中转网络维护、路由规划、包裹流转）与底层数据结构完美结合。摒弃控制台的枯燥输出，利用原生 SVG 与 Leaflet 构建了动态可视化的调度指挥中心。

### ✨ 核心亮点
*   **底层自研**：纯手写 `Vector`（顺序表）、`LinkedQueue`（链式队列）、`HashTable`（散列索引）、`MinHeap`（二叉最小堆）与 `Graph`（邻接表图）。
*   **双视图联动**：支持 **抽象拓扑图**（力导向布局、支持拖拽）与 **真实物理地图**（接入高德底图）的无缝切换。
*   **算法动态可视**：现场演示 Prim 最小生成树（森林）的逐条生长过程，Dijkstra 最短路径的发光流动效果。
*   **电商级物流仿真**：包裹查询路径后，真实地图上会生成带有气泡的运输车，沿高亮路线平滑巡航。
*   **真实业务模型**：支持 Haversine 球面物理距离自动计算、故障线路动态过滤重算、多目标（距离优先 vs 中转优先）路径对比。
