/** 网络地图：拓扑可视化 + 真实地图 + 站点线路详情 + 路径高亮 + CURD + 骨干网动画 */
import { api } from "../api.js";
import { esc, fmtInt, fmtNumber, notifyChange } from "../utils.js";
import {
  icon,
  hydrateIcons,
  toast,
  errorMessage,
  confirmDialog,
} from "../ui.js";
import { NetworkMap } from "../map.js";
import { RealMap } from "../RealMap.js";
import { LEVEL_NAME } from "../common.js";

const MST_COLORS = [
  { hex: "#22d3ee", glow: "rgba(34, 211, 238, 0.9)" }, // 青蓝
  { hex: "#f39c12", glow: "rgba(243, 156, 18, 0.9)" }, // 橙色
  { hex: "#9b59b6", glow: "rgba(155, 89, 182, 0.9)" }, // 紫色
  { hex: "#2ecc71", glow: "rgba(46, 204, 113, 0.9)" }, // 绿色
];

// 内置常用城市经纬度字典（当用户输入名称时自动补全）
const CITY_COORDS = {
  北京: { lng: 116.407, lat: 39.904 },
  上海: { lng: 121.473, lat: 31.23 },
  广州: { lng: 113.264, lat: 23.129 },
  深圳: { lng: 114.057, lat: 22.543 },
  成都: { lng: 104.066, lat: 30.572 },
  重庆: { lng: 106.551, lat: 29.563 },
  杭州: { lng: 120.155, lat: 30.274 },
  武汉: { lng: 114.305, lat: 30.593 },
  西安: { lng: 108.94, lat: 34.341 },
  苏州: { lng: 120.585, lat: 31.299 },
  南京: { lng: 118.796, lat: 32.06 },
  天津: { lng: 117.2, lat: 39.084 },
  郑州: { lng: 113.625, lat: 34.746 },
  长沙: { lng: 112.938, lat: 28.228 },
  青岛: { lng: 120.382, lat: 36.067 },
  沈阳: { lng: 123.431, lat: 41.805 },
  大连: { lng: 121.614, lat: 38.914 },
  厦门: { lng: 118.089, lat: 24.479 },
  福州: { lng: 119.296, lat: 26.074 },
  济南: { lng: 117.12, lat: 36.651 },
  合肥: { lng: 117.283, lat: 31.861 },
  昆明: { lng: 102.832, lat: 24.88 },
  哈尔滨: { lng: 126.534, lat: 45.803 },
  长春: { lng: 125.323, lat: 43.817 },
  石家庄: { lng: 114.514, lat: 38.042 },
  太原: { lng: 112.548, lat: 37.87 },
  南昌: { lng: 115.858, lat: 28.682 },
  贵阳: { lng: 106.63, lat: 26.647 },
  南宁: { lng: 108.366, lat: 22.817 },
  兰州: { lng: 103.834, lat: 36.061 },
  徐州: { lng: 117.184, lat: 34.261 },
  无锡: { lng: 120.311, lat: 31.491 },
  常州: { lng: 119.974, lat: 31.811 },
  南通: { lng: 120.894, lat: 31.98 },
  乌鲁木齐: { lng: 87.616, lat: 43.825 },
  拉萨: { lng: 91.132, lat: 29.66 },
  海口: { lng: 110.199, lat: 20.044 },
};

export const meta = {
  title: "网络地图",
  subtitle: "双视图切换 · 拖拽调整 · 点击查看详情",
  icon: "network",
};

let map = null;
let realMap = null;
let stations = [];
let graph = null;
let selectedId = null;
let positionTimer = null;
let routeInfo = null;
let currentViewMode = "svg";

let mstEdges = null;
let isMstMode = false;
let isMstGenerating = false;
let mstAnimTimer = null;

export async function render(view, params = new URLSearchParams()) {
  currentViewMode = "svg";
  routeInfo = null;
  isMstMode = false;
  mstEdges = null;
  map = null;
  realMap = null;

  view.innerHTML = `<div class="map-layout">
    <div class="card map-panel" style="position: relative;">
      <div style="position: absolute; top: 16px; right: 16px; z-index: 9999; display: flex; background: rgba(255,255,255,0.9); border-radius: 8px; padding: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); backdrop-filter: blur(4px);">
        <button id="btn-view-svg" style="padding: 6px 16px; border: none; border-radius: 6px; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.1); cursor: pointer; font-weight: bold; color: #0f5c4d;">网络拓扑</button>
        <button id="btn-view-real" style="padding: 6px 16px; border: none; border-radius: 6px; background: transparent; cursor: pointer; margin-left: 4px; color: #5e7488;">真实地图</button>
      </div>
      
      <div class="map-canvas" id="map-canvas" style="height: 100%; min-height: 600px; position: relative;">
        <div class="skeleton" style="position:absolute;inset:0"></div>
      </div>
    </div>
    <div class="map-side"><div class="card"><div class="card-body"><div class="skeleton" style="height:220px"></div></div></div></div>
  </div>`;

  try {
    [graph, stations] = await Promise.all([api.graph(), api.stations()]);
  } catch (error) {
    view.querySelector("#map-canvas").innerHTML =
      `<div class="empty">${icon("alert")}<strong>地图加载失败</strong><div>${esc(errorMessage(error))}</div></div>`;
    return;
  }

  const canvas = view.querySelector("#map-canvas");
  canvas.innerHTML = "";

  map = new NetworkMap(canvas, {
    onNodeSelect: (id) => selectStation(id, true),
    onNodeMove: (id, x, y) => queuePositionSave(id, x, y),
    onEdgeSelect: (key) => showEdge(key),
    onBlankClick: () => {
      selectedId = null;
      map.setSelected(null);
      renderSummary();
    },
  });
  map.setData({ nodes: graph.nodes, edges: graph.links });
  requestAnimationFrame(() => map.fit());

  const btnSvg = view.querySelector("#btn-view-svg");
  const btnReal = view.querySelector("#btn-view-real");

  btnSvg.addEventListener("click", () => {
    if (currentViewMode === "svg") return;
    currentViewMode = "svg";
    resetMstState();
    if (map) map.setHighlight([], []);
    routeInfo = null;
    document.querySelector('[data-zoom="clear"]')?.classList.add("hide");

    btnSvg.style.background = "#fff";
    btnSvg.style.boxShadow = "0 1px 3px rgba(0,0,0,0.1)";
    btnSvg.style.fontWeight = "bold";
    btnSvg.style.color = "#0f5c4d";
    btnReal.style.background = "transparent";
    btnReal.style.boxShadow = "none";
    btnReal.style.fontWeight = "normal";
    btnReal.style.color = "#5e7488";

    if (map) {
      map.svg.style.display = "block";
      map.setData({ nodes: graph.nodes, edges: graph.links });
      map.fit();
    }

    if (realMap && realMap.mapContainer)
      realMap.mapContainer.style.display = "none";

    document.querySelector('[data-act="relayout"]').style.display =
      "inline-flex";
    document.querySelector('[data-act="labels"]').style.display = "inline-flex";

    renderSummary();
  });

  btnReal.addEventListener("click", () => {
    if (currentViewMode === "real") return;
    currentViewMode = "real";
    resetMstState();

    btnReal.style.background = "#fff";
    btnReal.style.boxShadow = "0 1px 3px rgba(0,0,0,0.1)";
    btnReal.style.fontWeight = "bold";
    btnReal.style.color = "#0f5c4d";
    btnSvg.style.background = "transparent";
    btnSvg.style.boxShadow = "none";
    btnSvg.style.fontWeight = "normal";
    btnSvg.style.color = "#5e7488";

    if (map && map.svg) map.svg.style.display = "none";
    document.querySelector('[data-act="relayout"]').style.display = "none";
    document.querySelector('[data-act="labels"]').style.display = "none";

    if (!realMap) {
      realMap = new RealMap(canvas, {
        onNodeSelect: (id) => selectStation(id, true),
        onEdgeSelect: (key) => showEdge(key),
        onMapClick: (lat, lng) => {
          showAddStationForm(lat, lng);
        },
      });
    }

    if (realMap.mapContainer) realMap.mapContainer.style.display = "block";

    realMap.setData({ nodes: graph.nodes, edges: graph.links });

    const refreshMap = () => {
      if (realMap && realMap.map) {
        realMap.map.invalidateSize();
        if (routeInfo) {
          realMap.setHighlight(routeInfo.path.map((p) => p.id));
        }
      }
    };
    requestAnimationFrame(refreshMap);
    setTimeout(refreshMap, 100);
    setTimeout(refreshMap, 350);

    renderSummary();
    toast("提示：您可以在地图上任意空白处点击，快速添加站点", "info");
  });

  view.querySelector(".map-side").innerHTML = `
    <div style="display: flex; flex-direction: column; height: 100%; gap: 16px;">
      <div class="card" style="flex: 1; display: flex; flex-direction: column; overflow: hidden; min-height: 0;">
        <div class="card-head">
          <div><h3>网络摘要</h3><div class="sub">24 座站点 · 36 条干线</div></div>
          <div style="display: flex; gap: 4px;">
            <button class="btn ghost sm" id="btn-add-station" title="添加站点" style="padding: 4px 8px;">+ 站点</button>
            <button class="btn ghost sm" id="btn-add-road" title="添加线路" style="padding: 4px 8px;">+ 线路</button>
          </div>
        </div>
        <div class="card-body" id="side-body" style="flex: 1; overflow-y: auto; padding-bottom: 24px;"></div>
      </div>

      <div class="card" style="flex-shrink: 0;">
        <div class="card-body" style="padding: 12px;">
          <div style="font-size: 12px; font-weight: bold; color: var(--dim); margin-bottom: 8px;">图例</div>
          <div class="legend" style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px;">
            <div class="legend-item"><span class="legend-node" style="background:#0f5c4d"></span>一级枢纽</div>
            <div class="legend-item"><span class="legend-node" style="background:#5e7488"></span>区域转运</div>
            <div class="legend-item"><span class="legend-node" style="background:#a7b0a8"></span>末端网点</div>
            <div class="legend-item"><span class="legend-node" style="background:#9c7a45"></span>待发包裹</div>
          </div>
        </div>
      </div>
    </div>`;

  view
    .querySelector("#btn-add-station")
    .addEventListener("click", () => showAddStationForm());
  view
    .querySelector("#btn-add-road")
    .addEventListener("click", () => showAddRoadForm());

  buildToolbar(view, canvas);
  renderSummary();
  hydrateIcons(view);

  const from = params.get("from");
  const to = params.get("to");
  const mode = params.get("mode") || "distance"; // 接收模式参数
  if (from && to) {
    await applyRoute(Number(from), Number(to), mode, view);
  }
} // <--- 修复点：补上了 render 的闭合大括号

function buildToolbar(view, canvas) {
  if (!document.getElementById("mst-btn-style")) {
    const style = document.createElement("style");
    style.id = "mst-btn-style";
    style.innerHTML = `
      .btn-scan-active {
        position: relative; overflow: hidden;
        background: #0f5c4d !important; color: #ecfeff !important;
        border-color: #22d3ee !important; box-shadow: 0 0 10px rgba(34, 211, 238, 0.4);
      }
      .btn-scan-active::after {
        content: ''; position: absolute; top: 0; left: -100%; width: 50%; height: 100%;
        background: linear-gradient(90deg, transparent, rgba(34, 211, 238, 0.8), transparent);
        animation: scanLight 1.5s infinite linear;
      }
      @keyframes scanLight { 0% { left: -100%; } 100% { left: 200%; } }
    `;
    document.head.appendChild(style);
  }

  const toolbar = document.createElement("div");
  toolbar.className = "map-toolbar";
  toolbar.style.zIndex = "9999";
  toolbar.innerHTML = `
    <button class="glass-btn" data-act="relayout" ${currentViewMode === "real" ? 'style="display:none"' : ""}>${icon("refresh")}重新布局</button>
    <button class="glass-btn active" data-act="labels" ${currentViewMode === "real" ? 'style="display:none"' : ""}>${icon("layers")}里程</button>
    <button class="glass-btn" data-act="mst" id="btn-mst">${icon("network")}显示骨干网</button>
    <button class="glass-btn" data-act="fit">${icon("maximize")}适应窗口</button>`;
  canvas.appendChild(toolbar);

  const zoom = document.createElement("div");
  zoom.className = "map-zoom";
  zoom.style.zIndex = "9999";
  zoom.innerHTML = `
    <button class="zoom-btn" data-zoom="in" title="放大">${icon("zoom-in")}</button>
    <button class="zoom-btn" data-zoom="out" title="缩小">${icon("zoom-out")}</button>
    <button class="zoom-btn" data-zoom="fit" title="适应窗口">${icon("maximize")}</button>
    <button class="zoom-btn hide" data-zoom="clear" title="清除高亮">${icon("close")}</button>`;
  canvas.appendChild(zoom);

  const legend = document.createElement("div");
  legend.className = "map-legend";
  legend.style.zIndex = "9999";
  legend.innerHTML = `
    <div class="legend-line"><i class="hot"></i>最短路径</div>
    <div class="legend-line"><i></i>正常干线</div>
    <div class="legend-line"><i class="fault"></i>故障停运</div>
    <div class="legend-line" style="color:var(--dim)">滚轮缩放 · 拖拽平移</div>`;
  canvas.appendChild(legend);

  zoom.addEventListener("click", (event) => {
    const act = event.target.closest("[data-zoom]")?.dataset.zoom;

    if (act === "clear") {
      if (currentViewMode === "svg" && map) map.setHighlight([], []);
      if (currentViewMode === "real" && realMap) realMap.setHighlight([], []);
      routeInfo = null;
      zoom.querySelector('[data-zoom="clear"]').classList.add("hide");
      renderSummary();
      toast("已清除路径高亮", "info");
      return;
    }

    if (currentViewMode === "svg" && map) {
      if (act === "in") map.zoomBy(1.25);
      if (act === "out") map.zoomBy(0.8);
      if (act === "fit") map.fit();
    } else if (currentViewMode === "real" && realMap) {
      if (act === "in") realMap.map.zoomIn();
      if (act === "out") realMap.map.zoomOut();
      if (act === "fit" && realMap.markers.size > 0) {
        const bounds = L.latLngBounds(
          Array.from(realMap.markers.values()).map((m) => m.getLatLng()),
        );
        realMap.map.fitBounds(bounds, { padding: [30, 30] });
      }
    }
  });

  toolbar.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const act = button.dataset.act;

    if (act === "labels" && currentViewMode === "svg") {
      const next = !map.showLabels;
      button.classList.toggle("active", next);
      map.setLabelsVisible(next);
    } else if (act === "fit") {
      if (currentViewMode === "svg" && map) map.fit();
      if (currentViewMode === "real" && realMap && realMap.markers.size > 0) {
        const bounds = L.latLngBounds(
          Array.from(realMap.markers.values()).map((m) => m.getLatLng()),
        );
        realMap.map.fitBounds(bounds, { padding: [30, 30] });
      }
    } else if (act === "relayout" && currentViewMode === "svg" && map) {
      button.disabled = true;
      map.relayout();
      const updates = stations.map((s) => {
        const p = map.positions.get(s.id);
        return api
          .updateStation(s.id, { x: Math.round(p.x), y: Math.round(p.y) })
          .catch(() => null);
      });
      await Promise.all(updates);
      button.disabled = false;
      toast("已按力导向重新排布并保存坐标", "ok");
      notifyChange();
    } else if (act === "mst") {
      isMstMode = !isMstMode;
      button.classList.toggle("btn-scan-active", isMstMode);

      if (isMstMode) {
        button.innerHTML = `${icon("refresh")}停止扫描 / 还原`;
        await playMstAnimation();
      } else {
        clearInterval(mstAnimTimer);
        button.innerHTML = `${icon("network")}显示骨干网`;
        if (map) map.setData({ nodes: graph.nodes, edges: graph.links });
        if (realMap)
          realMap.setData({ nodes: graph.nodes, edges: graph.links });
        if (map) map.setHighlight([], []);
        if (realMap) realMap.setHighlight([], []);
      }
    }
  });
}

async function playMstAnimation() {
  try {
    isMstGenerating = true;
    const mstData = await api.mst();

    const mstGraphLinks = mstData.edges
      .map((mstEdge) => {
        const fullEdge = graph.links.find((l) => l.key === mstEdge.key);
        if (fullEdge) fullEdge.compId = mstEdge.compId || 1;
        return fullEdge;
      })
      .filter(Boolean);

    const colors = ["#22d3ee", "#f39c12", "#9b59b6", "#2ecc71"];

    if (map) {
      map.setData({ nodes: graph.nodes, edges: [] });
      clearInterval(mstAnimTimer);
      let i = 0;

      mstAnimTimer = setInterval(() => {
        if (!isMstGenerating || i >= mstGraphLinks.length) {
          clearInterval(mstAnimTimer);
          return;
        }

        const currentLinks = mstGraphLinks.slice(0, i + 1);
        map.setData({ nodes: graph.nodes, edges: currentLinks });

        const latestEdge = mstGraphLinks[i];
        const colorHex = colors[((latestEdge.compId || 1) - 1) % colors.length];

        setTimeout(() => {
          const edgeHit = map.svg.querySelector(
            `.g-edge-hit[data-key="${latestEdge.key}"]`,
          );
          if (edgeHit && edgeHit.previousElementSibling) {
            const edgeEl = edgeHit.previousElementSibling;
            edgeEl.style.setProperty("stroke", colorHex, "important");
            edgeEl.style.setProperty("stroke-width", "4px", "important");
            edgeEl.style.setProperty(
              "filter",
              `drop-shadow(0 0 8px ${colorHex})`,
              "important",
            );
            edgeEl.style.setProperty("animation", "none", "important");
            void edgeEl.offsetWidth;
            edgeEl.style.setProperty(
              "animation",
              "drawSvgLine 0.6s ease-out forwards",
              "important",
            );
          }
        }, 10);

        i++;
      }, 600);
    }

    if (realMap) {
      realMap.animateMST({ nodes: graph.nodes, mstLinks: mstGraphLinks });
    }

    setTimeout(
      () => {
        const btn = document.getElementById("btn-mst");
        if (btn && isMstMode) {
          btn.classList.remove("btn-scan-active");
          btn.style.background = "#0f5c4d";
          btn.style.color = "#ecfeff";
          btn.style.borderColor = "#22d3ee";
        }
      },
      mstGraphLinks.length * 600 + 500,
    );

    toast("正在动态展示 Prim 骨干网生长过程...", "ok");
  } catch (error) {
    toast("获取骨干网数据失败", "error");
  }
}

function showAddStationForm(prefillLat = null, prefillLng = null) {
  const body = document.getElementById("side-body");

  if (prefillLat instanceof Event) {
    prefillLat = null;
    prefillLng = null;
  }

  const lngVal = prefillLng ? Number(prefillLng).toFixed(5) : "";
  const latVal = prefillLat ? Number(prefillLat).toFixed(5) : "";

  body.innerHTML = `
    <div class="detail-title"><h3>添加新站点</h3></div>
    <div style="margin-top: 16px; padding-bottom: 24px;">
      <div class="form-group" style="margin-bottom: 12px;">
        <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">站点编号 (数字)</label>
        <input type="number" id="f-st-id" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;" placeholder="例如: 26">
      </div>
      <div class="form-group" style="margin-bottom: 12px;">
        <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">站点名称</label>
        <input type="text" id="f-st-name" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;" placeholder="例如: 拉萨">
      </div>
      <div class="form-group" style="margin-bottom: 12px;">
        <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">层级</label>
        <select id="f-st-level" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;">
          <option value="1">1 - 一级枢纽</option>
          <option value="2" selected>2 - 区域转运</option>
          <option value="3">3 - 末端网点</option>
        </select>
      </div>
      <div class="form-group" style="margin-bottom: 16px; display: flex; gap: 8px;">
        <div style="flex:1">
          <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">经度 (lng)</label>
          <input type="number" step="0.01" id="f-st-lng" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;" placeholder="输入名称自动填" value="${lngVal}">
        </div>
        <div style="flex:1">
          <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">纬度 (lat)</label>
          <input type="number" step="0.01" id="f-st-lat" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;" placeholder="输入名称自动填" value="${latVal}">
        </div>
      </div>
      <div class="row" style="gap: 8px;">
        <button class="btn primary grow" id="btn-save-station">保存</button>
        <button class="btn ghost" id="btn-cancel-form">取消</button>
      </div>
    </div>
  `;

  const nameInput = document.getElementById("f-st-name");
  nameInput.addEventListener("blur", () => {
    const name = nameInput.value.trim();
    if (
      CITY_COORDS[name] &&
      (!document.getElementById("f-st-lng").value ||
        !document.getElementById("f-st-lat").value)
    ) {
      document.getElementById("f-st-lng").value = CITY_COORDS[name].lng;
      document.getElementById("f-st-lat").value = CITY_COORDS[name].lat;
      toast(`已根据城市名自动定位：${name}`, "info");
    }
  });

  document.getElementById("btn-cancel-form").onclick = renderSummary;
  document.getElementById("btn-save-station").onclick = async () => {
    const id = Number(document.getElementById("f-st-id").value);
    const name = nameInput.value;
    const level = Number(document.getElementById("f-st-level").value);
    const lng = Number(document.getElementById("f-st-lng").value);
    const lat = Number(document.getElementById("f-st-lat").value);

    if (!id || !name) return toast("编号和名称不能为空", "error");
    if (!lng || !lat)
      return toast("经纬度不能为空，请输入已知城市或手动填写", "error");

    try {
      await api.createStation({ id, name, level, lng, lat });
      toast("站点添加成功", "ok");
      notifyChange();
      await refreshGraph();
      renderSummary();
    } catch (error) {
      toast(errorMessage(error), "error");
    }
  };
}

function showAddRoadForm() {
  const options = graph.nodes
    .map((n) => `<option value="${n.id}">${esc(n.name)}</option>`)
    .join("");
  const body = document.getElementById("side-body");
  body.innerHTML = `
    <div class="detail-title"><h3>添加新线路</h3></div>
    <div style="margin-top: 16px; padding-bottom: 24px;">
      <div class="form-group" style="margin-bottom: 12px;">
        <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">起点站点</label>
        <select id="f-rd-from" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;">${options}</select>
      </div>
      <div class="form-group" style="margin-bottom: 12px;">
        <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">终点站点</label>
        <select id="f-rd-to" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;">${options}</select>
      </div>
      <div class="form-group" style="margin-bottom: 12px;">
        <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">线路里程 (km)</label>
        <input type="number" id="f-rd-weight" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;" placeholder="系统自动计算，也可手动修改">
        <div style="font-size: 10px; color: #999; margin-top: 4px;">* 系统会优先使用您手动填写的数值</div>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">自动判定类型</label>
        <input type="text" id="f-rd-type" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc; background:#f5f5f5;" readonly value="干线">
      </div>
      <div class="row" style="gap: 8px;">
        <button class="btn primary grow" id="btn-save-road">保存</button>
        <button class="btn ghost" id="btn-cancel-form">取消</button>
      </div>
    </div>
  `;

  const calcDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  const updateForm = () => {
    const fromId = Number(document.getElementById("f-rd-from").value);
    const toId = Number(document.getElementById("f-rd-to").value);
    if (fromId && toId && fromId !== toId) {
      const n1 = graph.nodes.find((n) => n.id === fromId);
      const n2 = graph.nodes.find((n) => n.id === toId);

      if (n1 && n2) {
        if (n1.lat && n2.lat) {
          document.getElementById("f-rd-weight").value = calcDistance(
            n1.lat,
            n1.lng,
            n2.lat,
            n2.lng,
          );
        }
        let autoType = "城际";
        if (n1.level === 3 || n2.level === 3) autoType = "支线";
        else if (n1.level === 1 && n2.level === 1) autoType = "干线";
        else autoType = "干线";
        document.getElementById("f-rd-type").value = autoType;
      }
    }
  };

  document.getElementById("f-rd-from").addEventListener("change", updateForm);
  document.getElementById("f-rd-to").addEventListener("change", updateForm);
  updateForm();

  document.getElementById("btn-cancel-form").onclick = renderSummary;
  document.getElementById("btn-save-road").onclick = async () => {
    const from = Number(document.getElementById("f-rd-from").value);
    const to = Number(document.getElementById("f-rd-to").value);
    const weight = Number(document.getElementById("f-rd-weight").value);
    const type = document.getElementById("f-rd-type").value;

    if (!weight || weight <= 0) return toast("请填写有效里程", "error");
    if (from === to) return toast("起点和终点不能相同", "error");

    try {
      await api.createRoad({ from, to, weight, type });
      toast("线路添加成功", "ok");
      notifyChange();
      await refreshGraph();
      renderSummary();
    } catch (error) {
      toast(errorMessage(error), "error");
    }
  };
}

async function applyRoute(from, to, mode, view) {
  try {
    const result = await api.route(from, to, mode, true);

    if (!result.found || !result.route) {
      toast(result.message || "两站之间不可达", "error");
      return;
    }
    const route = result.route;
    const pathIds = route.path.map((p) => p.id);
    const legsKeys = route.legs.map((l) => l.key);

    if (map) map.setHighlight(pathIds, legsKeys);
    if (realMap) {
      realMap.setHighlight(pathIds);
      if (currentViewMode === "real") {
        setTimeout(() => {
          if (realMap && realMap.map) realMap.map.invalidateSize();
        }, 100);
      }
    }

    routeInfo = route;
    document.querySelector('[data-zoom="clear"]')?.classList.remove("hide");

    renderRouteCard(route, mode);
  } catch (error) {
    toast(errorMessage(error), "error");
  }
}

function renderRouteCard(route, mode = "distance") {
  const body = document.getElementById("side-body");
  if (!body) return;

  const modeText = mode === "hops" ? "最少中转（BFS）" : "最少里程（Dijkstra）";

  body.innerHTML = `
    <div class="compare" style="border-style:solid;border-color:rgba(15,92,77,.22);background:#f8f2e4">
      <h4>${icon("route")}高亮路径 <span class="badge neutral" style="margin-left:8px">${modeText}</span></h4>
      <p style="color:var(--text);font-size:12.5px">${route.path.map((p) => esc(p.name)).join(" → ")}</p>
      <div class="row wrap" style="margin-top:10px;gap:8px">
        <span class="badge info mono">${fmtInt(route.distance)} km</span>
        <span class="badge violet mono">${route.hops} 跳</span>
        <span class="badge neutral mono">${fmtNumber(route.etaHours, 1)} h</span>
      </div>
    </div>
    <div class="row" style="margin-top:12px;gap:8px">
      <a class="btn ghost sm grow" href="#/route?from=${route.from.id}&to=${route.to.id}">${icon("route")}在规划页查看</a>
      <button class="btn ghost sm" data-clear-route>${icon("close")}清除</button>
    </div>`;
  hydrateIcons(body);
  body.querySelector("[data-clear-route]").addEventListener("click", () => {
    if (map) map.setHighlight([], []);
    if (realMap) realMap.setHighlight([], []);
    routeInfo = null;
    document.querySelector('[data-zoom="clear"]')?.classList.add("hide");
    renderSummary();
  });
}

function renderSummary() {
  const body = document.getElementById("side-body");
  if (!body || !graph) return;
  const faults = graph.links.filter((l) => l.status === "fault").length;
  const queued = graph.nodes.reduce((sum, n) => sum + (n.queueLength || 0), 0);
  body.innerHTML = `
    <div class="mini-stats">
      <div class="mini-stat"><span>中转站点</span><strong>${graph.nodes.length}</strong></div>
      <div class="mini-stat"><span>干线线路</span><strong>${graph.links.length}</strong></div>
      <div class="mini-stat"><span>在途包裹</span><strong>${queued}</strong></div>
      <div class="mini-stat"><span>故障线路</span><strong style="color:${faults ? "var(--rose)" : "var(--mint)"}">${faults}</strong></div>
    </div>
    <div class="compare" style="margin-top:14px">
      <h4>${icon("info")}操作提示</h4>
      <p>点击站点查看队列与邻居，拖拽节点可微调坐标（自动保存）；点击干线查看里程并切换停运状态。</p>
    </div>
    <div class="row wrap" style="margin-top:14px;gap:8px">
      <a class="btn ghost sm" href="#/route">${icon("route")}路径规划</a>
      <a class="btn ghost sm" href="#/parcels">${icon("package")}包裹中心</a>
    </div>`;
  hydrateIcons(body);
}

async function selectStation(id, focus) {
  selectedId = id;
  if (map) map.setSelected(id);
  if (focus) {
    if (currentViewMode === "svg" && map) map.focusNode(id);
    if (currentViewMode === "real" && realMap) realMap.focusNode(id);
  }
  const body = document.getElementById("side-body");
  body.innerHTML = `<div class="skeleton" style="height:200px"></div>`;
  try {
    const detail = await api.station(id);
    renderStation(detail);
  } catch (error) {
    body.innerHTML = `<div class="empty">${icon("alert")}<strong>加载失败</strong><div>${esc(errorMessage(error))}</div></div>`;
  }
}

function renderStation(detail) {
  const body = document.getElementById("side-body");
  if (!body) return;
  const levelCls =
    detail.level === 1 ? "info" : detail.level === 2 ? "violet" : "neutral";
  body.innerHTML = `
    <div class="detail-title">
      <h3>${esc(detail.name)}</h3>
      <span class="badge ${levelCls}">${LEVEL_NAME[detail.level] || "站点"}</span>
    </div>
    <div class="detail-sub">ID ${String(detail.id).padStart(2, "0")} · 度 ${detail.degree} · 已处理 ${detail.processed} 件</div>
    <div class="kv-grid section-gap">
      <div class="kv"><span>队列长度</span><strong>${detail.queueLength} <small>件</small></strong></div>
      <div class="kv"><span>可达站点</span><strong>${detail.reachableCount} <small>座</small></strong></div>
    </div>
    <div class="section-gap">
      <div class="section-label">待发队列（链式队列）</div>
      <div class="queue-list" style="margin-top:10px">
        ${
          detail.queue.length
            ? detail.queue
                .map(
                  (q, i) => `<div class="queue-item">
          <span class="head-mark">${i === 0 ? "HEAD" : String(i + 1).padStart(2, "0")}</span>
          <span class="grow mono">#${q.id}</span>
          <span class="dest">→ ${esc(q.toName)}</span>
        </div>`,
                )
                .join("")
            : '<div class="qempty">队列为空，所有包裹已发出</div>'
        }
      </div>
    </div>
    <div class="section-gap">
      <div class="section-label">相邻站点</div>
      <div style="margin-top:10px">
        ${detail.neighbors.map((n) => `<span class="neighbor-chip">${icon("link")}${esc(n.name)} <b>${n.weight}km</b>${n.status === "fault" ? ' <span style="color:var(--rose)">停运</span>' : ""}</span>`).join("")}
      </div>
    </div>
    <div class="section-gap">
      <div class="section-label">最近站点（Dijkstra）</div>
      <div style="margin-top:8px">
        ${detail.nearest
          .slice(0, 5)
          .map(
            (n) => `<div class="hub-row" style="padding:7px 0">
          <span class="hub-name">${esc(n.name)}</span>
          <span class="hub-meta">${fmtInt(n.distance)} km · ${n.hops} 跳</span>
        </div>`,
          )
          .join("")}
      </div>
    </div>
    <div class="row" style="margin-top:16px;gap:8px">
      <a class="btn primary sm grow" href="#/route?from=${detail.id}">${icon("route")}以此为起点</a>
      <button class="btn ghost sm" data-dispatch>${icon("truck")}派发</button>
    </div>
    <div class="row" style="margin-top:8px;gap:8px">
      <button class="btn ghost sm grow" data-edit-station>${icon("edit")}编辑</button>
      <button class="btn ghost sm danger-text" data-delete-station>${icon("trash")}删除</button>
    </div>`;
  hydrateIcons(body);

  body
    .querySelector("[data-dispatch]")
    .addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const result = await api.dispatch(detail.id, 1);
        toast(
          `已从 ${detail.name} 发运 ${result.moved ?? result.dispatched ?? 1} 件包裹`,
          "ok",
        );
        notifyChange();
        await refreshGraph();
        const fresh = await api.station(detail.id);
        renderStation(fresh);
      } catch (error) {
        toast(errorMessage(error), "error");
      } finally {
        button.disabled = false;
      }
    });

  body
    .querySelector("[data-delete-station]")
    .addEventListener("click", async () => {
      const confirmed = await confirmDialog({
        title: "删除站点",
        message: `确定要删除【${detail.name}】吗？与之相连的所有线路将被级联删除！`,
        confirmText: "确认删除",
        danger: true,
      });
      if (!confirmed) return;
      try {
        await api.deleteStation(detail.id);
        toast("站点已删除", "ok");
        notifyChange();
        await refreshGraph();
        renderSummary();
        if (map) map.setSelected(null);
      } catch (error) {
        toast(errorMessage(error), "error");
      }
    });

  body.querySelector("[data-edit-station]").addEventListener("click", () => {
    body.innerHTML = `
      <div class="detail-title"><h3>编辑站点: ${esc(detail.name)}</h3></div>
      <div style="margin-top: 16px;">
        <div class="form-group" style="margin-bottom: 12px;">
          <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">站点名称</label>
          <input type="text" id="f-ed-name" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;" value="${esc(detail.name)}">
        </div>
        <div class="form-group" style="margin-bottom: 12px;">
          <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">层级</label>
          <select id="f-ed-level" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;">
            <option value="1" ${detail.level === 1 ? "selected" : ""}>1 - 一级枢纽</option>
            <option value="2" ${detail.level === 2 ? "selected" : ""}>2 - 区域转运</option>
            <option value="3" ${detail.level === 3 ? "selected" : ""}>3 - 末端网点</option>
          </select>
        </div>
        <div class="row" style="gap: 8px; margin-top:16px;">
          <button class="btn primary grow" id="btn-update-station">保存修改</button>
          <button class="btn ghost" id="btn-cancel-edit">取消</button>
        </div>
      </div>
    `;
    document.getElementById("btn-cancel-edit").onclick = () =>
      renderStation(detail);
    document.getElementById("btn-update-station").onclick = async () => {
      const name = document.getElementById("f-ed-name").value;
      const level = Number(document.getElementById("f-ed-level").value);
      if (!name) return toast("名称不能为空", "error");
      try {
        await api.updateStation(detail.id, { name, level });
        toast("站点修改成功", "ok");
        notifyChange();
        await refreshGraph();
        const fresh = await api.station(detail.id);
        renderStation(fresh);
      } catch (error) {
        toast(errorMessage(error), "error");
      }
    };
  });
}

function showEdge(key) {
  if (!graph) return;
  const edge = graph.links.find((l) => l.key === key);
  if (!edge) return;
  const from = graph.nodes.find((n) => n.id === edge.from);
  const to = graph.nodes.find((n) => n.id === edge.to);
  const body = document.getElementById("side-body");
  const cls = edge.status === "fault" ? "danger" : "ok";
  body.innerHTML = `
    <div class="detail-title"><h3>${esc(from.name)} ↔ ${esc(to.name)}</h3>
      <span class="badge ${cls}">${edge.status === "fault" ? "故障停运" : "正常"}</span></div>
    <div class="detail-sub mono">KEY ${esc(edge.key)} · ${esc(edge.type || "干线")}</div>
    <div class="kv-grid section-gap">
      <div class="kv"><span>线路里程</span><strong>${fmtInt(edge.weight)} <small>km</small></strong></div>
      <div class="kv"><span>预计行驶</span><strong>${fmtNumber(edge.weight / 65, 1)} <small>h</small></strong></div>
    </div>
    <div class="compare" style="margin-top:14px">
      <h4>${icon("info")}影响说明</h4>
      <p>${
        edge.status === "fault"
          ? "该线路已停运，Dijkstra 会在 skipFault 模式下绕行，路径里程与跳数可能增加。"
          : "线路正常。点击“设为停运”可模拟干线中断，用于观察算法绕行与不可达判定。"
      }</p>
    </div>
    <div class="row" style="margin-top:14px;gap:8px">
      <button class="btn ${edge.status === "fault" ? "ghost" : "danger"} sm grow" data-toggle>
        ${icon(edge.status === "fault" ? "refresh" : "alert")}${edge.status === "fault" ? "恢复通行" : "设为停运"}</button>
      <button class="btn ghost sm" data-edit-road>${icon("edit")}改里程</button>
    </div>
    <div class="row" style="margin-top:8px;gap:8px">
      <a class="btn ghost sm grow" href="#/route?from=${edge.from}&to=${edge.to}">${icon("route")}规划路线</a>
      <button class="btn ghost sm danger-text" data-delete>${icon("trash")}删除</button>
    </div>`;
  hydrateIcons(body);

  body
    .querySelector("[data-toggle]")
    .addEventListener("click", async (event) => {
      event.currentTarget.disabled = true;
      try {
        await api.updateRoad(edge.key, {
          status: edge.status === "fault" ? "normal" : "fault",
        });
        toast(
          edge.status === "fault" ? "线路已恢复通行" : "线路已设为停运",
          "ok",
        );
        notifyChange();
        await refreshGraph();
        showEdge(key);
        if (routeInfo)
          await applyRoute(
            routeInfo.from.id,
            routeInfo.to.id,
            routeInfo.mode || "distance",
            document.getElementById("view"),
          );
      } catch (error) {
        toast(errorMessage(error), "error");
      }
    });

  body.querySelector("[data-edit-road]").addEventListener("click", () => {
    body.innerHTML = `
      <div class="detail-title"><h3>修改里程</h3></div>
      <div class="detail-sub">${esc(from.name)} ↔ ${esc(to.name)}</div>
      <div style="margin-top: 16px;">
        <div class="form-group" style="margin-bottom: 12px;">
          <label style="display:block; font-size:12px; color:var(--dim); margin-bottom:4px;">线路里程 (km)</label>
          <input type="number" id="f-ed-weight" class="input" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ccc;" value="${edge.weight}">
        </div>
        <div class="row" style="gap: 8px; margin-top:16px;">
          <button class="btn primary grow" id="btn-update-road">保存修改</button>
          <button class="btn ghost" id="btn-cancel-edit">取消</button>
        </div>
      </div>
    `;
    document.getElementById("btn-cancel-edit").onclick = () => showEdge(key);
    document.getElementById("btn-update-road").onclick = async () => {
      const weight = Number(document.getElementById("f-ed-weight").value);
      if (!weight || weight <= 0) return toast("里程必须为正数", "error");
      try {
        await api.updateRoad(edge.key, { weight });
        toast("里程修改成功", "ok");
        notifyChange();
        await refreshGraph();
        showEdge(key);
      } catch (error) {
        toast(errorMessage(error), "error");
      }
    };
  });

  body.querySelector("[data-delete]").addEventListener("click", async () => {
    const confirmed = await confirmDialog({
      title: "删除线路",
      message: `确定删除 ${from.name} ↔ ${to.name} 这条 ${edge.weight} km 的干线吗？`,
      confirmText: "删除",
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.deleteRoad(edge.key);
      toast("线路已删除", "ok");
      notifyChange();
      await refreshGraph();
      renderSummary();
    } catch (error) {
      toast(errorMessage(error), "error");
    }
  });
}

function queuePositionSave(id, x, y) {
  const station = stations.find((s) => s.id === id);
  if (station) {
    station.x = x;
    station.y = y;
  }
  clearTimeout(positionTimer);
  positionTimer = setTimeout(async () => {
    try {
      await api.updateStation(id, { x, y });
    } catch {
      /* 坐标保存失败不打断交互 */
    }
  }, 450);
}

async function refreshGraph() {
  try {
    graph = await api.graph();
    stations = await api.stations();
    if (map) map.setData({ nodes: graph.nodes, edges: graph.links });
    if (currentViewMode === "real" && realMap) {
      realMap.setData({ nodes: graph.nodes, edges: graph.links });
    }
    if (selectedId != null && map) map.setSelected(selectedId);
  } catch {
    /* 忽略刷新失败 */
  }
}

function resetMstState() {
  isMstMode = false;
  isMstGenerating = false;
  clearInterval(mstAnimTimer);

  const btn = document.getElementById("btn-mst");
  if (btn) {
    btn.classList.remove("btn-scan-active");
    btn.style.background = "";
    btn.style.color = "";
    btn.style.borderColor = "";
    btn.innerHTML = `${icon("network")}显示骨干网`;
  }

  if (realMap && realMap._mstTimers) {
    realMap._mstTimers.forEach((t) => clearTimeout(t));
    realMap._mstTimers = [];
  }
}
