/** 路径规划：Dijkstra / 最少中转 + 路径恢复可视化 */
import { api } from "../api.js";
import { esc, fmtInt, fmtNumber, fmtDuration, notifyChange } from "../utils.js";
import {
  icon,
  hydrateIcons,
  toast,
  errorMessage,
  openModal,
  setBusy,
} from "../ui.js";
import { stationOptions } from "../common.js";

export const meta = {
  title: "路径规划",
  subtitle: "Dijkstra 最少里程 · BFS 最少中转 · 父子指针回溯路径",
  icon: "route",
};

let stations = [];

export async function render(view, params = new URLSearchParams()) {
  try {
    stations = await api.stations();
  } catch (error) {
    view.innerHTML = `<div class="card"><div class="empty">${icon("alert")}<strong>站点加载失败</strong><div>${esc(errorMessage(error))}</div></div></div>`;
    return;
  }
  const from = params.get("from") || stations[0]?.id || 1;
  const to = params.get("to") || stations[stations.length - 1]?.id || 16;

  view.innerHTML = `<div class="page-stack">
    <div class="card route-form rise">
      <div class="field">
        <label for="route-from">起点站</label>
        <select class="select" id="route-from">${stationOptions(stations, from)}</select>
      </div>
      <div class="field">
        <label for="route-to">终点站</label>
        <select class="select" id="route-to">${stationOptions(stations, to)}</select>
      </div>
      <div class="field" style="min-width:160px">
        <label>&nbsp;</label>
        <button class="btn primary" id="btn-plan">${icon("route")}生成最优路线</button>
      </div>
      <div class="route-options">
        <div class="segmented" id="mode-seg">
          <button data-mode="distance" class="active">${icon("target")}最少里程</button>
          <button data-mode="hops">${icon("link")}最少中转</button>
        </div>
        <label class="switch"><input type="checkbox" id="skip-fault" checked><span class="track"></span>自动绕开停运线路</label>
        <button class="btn ghost sm" id="btn-swap">${icon("refresh")}交换起终点</button>
        <span class="spacer"></span>
        <span class="badge neutral mono">${stations.length} 个候选站点</span>
      </div>
    </div>
    <div id="route-output">
      <div class="card result-empty">${icon("route")}<strong>选择起终点，生成第一条路线</strong>
        <p>系统会调用最小堆优化的 Dijkstra，并在 relax 过程中记录父节点以恢复完整路径。</p></div>
    </div>
  </div>`;

  hydrateIcons(view);
  let mode = "distance";
  const seg = view.querySelector("#mode-seg");
  seg.addEventListener("click", (event) => {
    const button = event.target.closest("[data-mode]");
    if (!button) return;
    mode = button.dataset.mode;
    seg
      .querySelectorAll("button")
      .forEach((b) => b.classList.toggle("active", b === button));
  });

  view.querySelector("#btn-swap").addEventListener("click", () => {
    const a = view.querySelector("#route-from");
    const b = view.querySelector("#route-to");
    [a.value, b.value] = [b.value, a.value];
  });

  const plan = () => {
    const fromId = Number(view.querySelector("#route-from").value);
    const toId = Number(view.querySelector("#route-to").value);
    const skipFault = view.querySelector("#skip-fault").checked;
    runPlan(view, fromId, toId, mode, skipFault);
  };
  view.querySelector("#btn-plan").addEventListener("click", plan);
  view.querySelector("#route-to").addEventListener("change", plan);

  plan();
}

async function runPlan(view, fromId, toId, mode, skipFault) {
  const output = view.querySelector("#route-output");
  const button = view.querySelector("#btn-plan");
  output.innerHTML = `<div class="card"><div class="card-body"><div class="skeleton" style="height:180px"></div></div></div>`;
  setBusy(button, true, "计算中");
  try {
    const result = await api.route(fromId, toId, mode, skipFault);
    if (!result.found || !result.route) {
      output.innerHTML = `<div class="card result-empty">${icon("alert")}<strong>两站之间不可达</strong>
        <p>${esc(result.message || "网络被故障线路切断")}</p>
        <div class="row" style="justify-content:center;margin-top:16px"><a class="btn ghost sm" href="#/map">${icon("network")}查看网络地图</a></div></div>`;
      return;
    }
    renderResult(output, result, stations);
  } catch (error) {
    output.innerHTML = `<div class="card result-empty">${icon("alert")}<strong>规划失败</strong><p>${esc(errorMessage(error))}</p></div>`;
  } finally {
    setBusy(button, false);
  }
}

function renderResult(output, result, stations) {
  const route = result.route;
  const legs = route.legs || [];
  const stats = route.stats;
  const nodeById = new Map(stations.map((s) => [s.id, s]));
  const transit = route.path.slice(1, -1);
  const hubs = transit.filter((n) => n.level === 1).map((n) => esc(n.name));
  const hubText = hubs.length
    ? `其中 <b>${hubs.join("、")}</b> 为一级枢纽，`
    : "";
  const avgLeg = route.hops ? route.distance / route.hops : 0;

  output.innerHTML = `<div class="page-stack">
    <div class="card route-hero">
      <div class="row between wrap" style="gap:16px">
        <div class="route-endpoints">
          <div class="endpoint"><span class="dot start"></span><div><strong>${esc(route.from.name)}</strong><span>起点 · #${String(route.from.id).padStart(2, "0")}</span></div></div>
          <span class="route-arrow">——▶</span>
          <div class="endpoint"><span class="dot end"></span><div><strong>${esc(route.to.name)}</strong><span>终点 · #${String(route.to.id).padStart(2, "0")}</span></div></div>
        </div>
        <div class="row" style="gap:8px">
          <span class="badge ${result.skipFault ? "info" : "warn"}">${result.skipFault ? "已绕开停运线路" : "允许经过停运线路"}</span>
          <span class="badge neutral">${result.mode === "hops" ? "最少中转策略" : "最少里程策略"}</span>
        </div>
      </div>
      <div class="route-metrics">
        <div class="rmetric accent"><span>总里程</span><strong>${fmtInt(route.distance)}<small>km</small></strong></div>
        <div class="rmetric"><span>中转跳数</span><strong>${route.hops}<small>跳</small></strong></div>
        <div class="rmetric"><span>预计时效</span><strong>${fmtNumber(route.etaHours, 1)}<small>小时</small></strong></div>
      </div>
      <div class="row wrap" style="margin-top:16px;gap:8px">
        <a class="btn primary sm" href="#/map?from=${route.from.id}&to=${route.to.id}&mode=${result.mode}">${icon("network")}在地图上高亮</a>
        <button class="btn ghost sm" data-create-parcel>${icon("package")}按此路线寄件</button>
        <span class="grow"></span>
        <span class="pill mono">BFS 可达 ${result.reachableCount} 站</span>
      </div>
    </div>

    <div class="grid-2-1">
      <div class="card">
        <div class="card-head"><div><h3>完整路径</h3><div class="sub">父节点指针逐级回溯得到 ${route.path.length} 个节点</div></div>
          <div class="head-actions"><span class="badge ok mono">${route.hops} 段运输</span></div>
        </div>
        <div class="card-body">
          <div class="path-chain">
            ${route.path
              .map((node, i) => {
                const isLast = i === route.path.length - 1;
                const leg = legs[i];
                return `<div class="path-node ${i === 0 ? "pn-start" : isLast ? "pn-end" : ""}" title="${esc(node.name)}">
                  <span class="pn-dot">${String(node.id).padStart(2, "0")}</span>
                  <span>${esc(node.name)}</span>
                </div>${leg ? `<div class="path-link"><span class="pl-line"></span><b>${leg.weight} km</b></div>` : ""}`;
              })
              .join("")}
          </div>
          <div class="route-note">
            <div class="section-label">路径解读</div>
            <p>全程经过 <b>${transit.length}</b> 个中转节点，${hubText}平均每段 <b>${fmtInt(avgLeg)}</b> km。${
              stats
                ? `Dijkstra 执行 <b>${fmtInt(stats.relaxations)}</b> 次松弛、<b>${fmtInt(stats.heapPops)}</b> 次堆弹出后收敛。`
                : `BFS 逐层扩展 <b>${route.hops}</b> 层后抵达终点，队列顺序保证最少中转。`
            }</p>
          </div>
          <div class="leg-bars">
            <div class="section-label">分段里程</div>
            <div class="leg-bar">
              ${legs.map((leg) => `<span style="flex:${leg.weight} 1 0" title="${esc(nodeById.get(leg.from)?.name || leg.from)} → ${esc(nodeById.get(leg.to)?.name || leg.to)} · ${leg.weight} km"></span>`).join("")}
            </div>
            <div class="leg-bar-foot"><span>线段宽度 = 该段里程占比</span><span>平均 ${fmtInt(avgLeg)} km / 段</span></div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>算法执行</h3><div class="sub">最小堆 + 松弛操作统计</div></div></div>
        <div class="card-body">
          <div class="metric-list">
            ${
              stats
                ? `
              ${metric("松弛次数", "每条可优化边触发一次 relax", fmtInt(stats.relaxations), "zap")}
              ${metric("堆操作", "push / pop 次数", `${stats.heapPushes} / ${stats.heapPops}`, "cpu")}
              ${metric("过期节点", "懒删除跳过的堆顶元素", fmtInt(stats.stale), "layers")}
              ${metric("计算耗时", "单次查询（含路径恢复）", `${fmtNumber(stats.elapsedMs, 2)} ms`, "clock")}
            `
                : `<div class="empty" style="padding:20px">${icon("info")}<div>最少中转模式使用逐层 BFS，不统计堆操作</div></div>`
            }
          </div>
          <div class="tag-row">
            <span class="tag">O((V+E) log V)</span><span class="tag">空间 O(V+E)</span><span class="tag">父指针回溯</span>
          </div>
        </div>
      </div>
    </div>

    <div class="grid-2-1 align-start">
      <div class="card">
        <div class="card-head"><div><h3>分段明细</h3><div class="sub">逐段里程与线路状态</div></div></div>
        <div class="table-wrap">
          <table class="table leg-table">
            <thead><tr><th>#</th><th>区段</th><th style="text-align:right">里程</th><th>类型</th><th>状态</th></tr></thead>
            <tbody>
              ${legs
                .map(
                  (leg, i) => `<tr>
                <td class="num dim">${String(i + 1).padStart(2, "0")}</td>
                <td><span class="leg-dot"></span>${esc(nodeById.get(leg.from)?.name || leg.from)} → ${esc(nodeById.get(leg.to)?.name || leg.to)}</td>
                <td class="num" style="text-align:right">${fmtInt(leg.weight)} km</td>
                <td><span class="badge neutral">${esc(leg.type || "干线")}</span></td>
                <td>${leg.status === "fault" ? '<span class="badge danger">停运</span>' : '<span class="badge ok">正常</span>'}</td>
              </tr>`,
                )
                .join("")}
              ${legs.length === 0 ? '<tr><td colspan="5" class="dim" style="text-align:center;padding:22px">起点与终点相同，无需运输</td></tr>' : ""}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>对照与提示</h3></div></div>
        <div class="card-body">
          ${
            result.alternate
              ? `<div class="compare">
            <h4>${icon("link")}最少中转方案</h4>
            <p>若以跳数优先：${result.alternate.path.map((p) => esc(p.name)).join(" → ")}，
            共 <b style="color:var(--accent-2)">${result.alternate.hops} 跳 / ${fmtInt(result.alternate.distance)} km</b>。
            里程比当前方案${result.alternate.distance > route.distance ? "多" : "少"} ${fmtInt(Math.abs(result.alternate.distance - route.distance))} km。</p>
            <button class="btn ghost sm" style="margin-top:10px" data-switch-hops>切换到最少中转</button>
          </div>`
              : `<div class="compare">
            <h4>${icon("info")}当前已是最优</h4>
            <p>该起终点组合下，最少里程与最少中转两种策略结果一致（或未找到更少跳数的替代路径）。</p>
          </div>`
          }
          ${
            result.unreachable?.length
              ? `<div class="compare" style="margin-top:12px;border-color:rgba(175,79,90,.25);background:#fdf6f6">
            <h4 style="color:var(--rose)">${icon("alert")}不可达站点 ${result.unreachable.length} 个</h4>
            <p>${result.unreachable.map((s) => esc(s.name)).join("、")}</p>
          </div>`
              : ""
          }
          <div class="section-gap">
            <div class="section-label">时效构成</div>
            <div style="font-size:11.5px;color:var(--muted);line-height:1.8;margin-top:8px">
              行驶 ${fmtNumber(route.distance / 65, 1)} h（65 km/h）+
              中转 ${fmtNumber(Math.max(0, route.hops - 1) * 0.5, 1)} h（0.5 h/次）=
              <b style="color:var(--text)">${fmtNumber(route.etaHours, 1)} h</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  hydrateIcons(output);
  output.querySelector("[data-switch-hops]")?.addEventListener("click", () => {
    document.querySelector('[data-mode="hops"]')?.click();
    document.querySelector("#btn-plan")?.click();
  });
  output
    .querySelector("[data-create-parcel]")
    ?.addEventListener("click", () => openParcelModal(route));
}

function openParcelModal(route) {
  const nextId = 1000 + Math.floor(Math.random() * 8000);
  const modal = openModal({
    title: "按此路线寄件",
    subtitle: `${route.from.name} → ${route.to.name} · ${fmtInt(route.distance)} km`,
    body: `<form class="form-grid" id="route-parcel-form">
      <div class="field"><label>包裹编号</label><input class="input" name="id" type="number" value="${nextId}" required></div>
      <div class="field"><label>优先级</label><select class="select" name="priority"><option>普通</option><option>加急</option></select></div>
      <div class="field full"><label>备注</label><input class="input" name="remark" maxlength="40" placeholder="例如：冷链、易碎"></div>
      <input type="hidden" name="from" value="${route.from.id}"><input type="hidden" name="to" value="${route.to.id}">
    </form>`,
    footer: `<button class="btn ghost" data-cancel>取消</button><button class="btn primary" data-submit>创建包裹</button>`,
  });

  modal.el
    .querySelector("[data-cancel]")
    .addEventListener("click", modal.close);
  const submit = modal.el.querySelector("[data-submit]");
  submit.addEventListener("click", async () => {
    const form = modal.el.querySelector("#route-parcel-form");
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form).entries());
    setBusy(submit, true, "创建中");
    try {
      await api.createParcel({
        id: Number(data.id),
        from: route.from.id,
        to: route.to.id,
        priority: data.priority,
        remark: data.remark,
      });
      toast(`包裹 #${data.id} 已创建，前往包裹中心收件`, "ok");
      notifyChange();
      modal.close();
    } catch (error) {
      toast(errorMessage(error), "error");
      setBusy(submit, false);
    }
  });
}

function metric(title, sub, value, ico) {
  return `<div class="metric-item">
    <span class="mi-icon">${icon(ico)}</span>
    <div class="mi-body"><strong>${esc(title)}</strong><span>${esc(sub)}</span></div>
    <span class="mi-value">${value}</span>
  </div>`;
}
