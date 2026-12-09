/** 负载与异常：插入排序排行 · 异常包裹扫描 · BFS 可达性 · Prim 最小生成树 */
import { api } from '../api.js';
import { esc, fmtInt, fmtNumber, fmtTime, statusBadge, notifyChange } from '../utils.js';
import { icon, hydrateIcons, toast, errorMessage, emptyState } from '../ui.js';
import { stationOptions, LEVEL_NAME } from '../common.js';

export const meta = { title: '负载与异常', subtitle: '插入排序 · 异常扫描 · BFS 可达性 · Prim 最小生成树', icon: 'chart' };

let state = { rank: null, abnormal: [], mst: null, stations: [], reach: null, reachFrom: null };

export async function render(view) {
  view.innerHTML = `<div class="page-stack">
    <div class="card"><div class="card-body"><div class="skeleton" style="height:180px"></div></div></div>
    <div class="grid-2"><div class="card"><div class="card-body"><div class="skeleton" style="height:200px"></div></div></div><div class="card"><div class="card-body"><div class="skeleton" style="height:200px"></div></div></div></div>
  </div>`;

  try {
    [state.rank, state.abnormal, state.mst, state.stations] = await Promise.all([
      api.loadRank(), api.abnormal(), api.mst(), api.stations(),
    ]);
    state.reachFrom = state.stations[0]?.id ?? null;
    if (state.reachFrom != null) state.reach = await api.reachability(state.reachFrom);
  } catch (error) {
    view.innerHTML = `<div class="card">${emptyState('分析数据加载失败', errorMessage(error), 'alert')}</div>`;
    return;
  }

  view.innerHTML = `<div class="page-stack rise">
    <div class="card">
      <div class="card-head">
        <div><h3>站点负载排行</h3><div class="sub">以队列长度为主键的直接插入排序，稳定且原地</div></div>
        <div class="head-actions">
          <span class="badge violet mono">${esc(state.rank.algorithm.name)}</span>
          <span class="badge neutral mono">${state.rank.algorithm.time} · 空间 ${state.rank.algorithm.space}</span>
        </div>
      </div>
      <div class="card-body" style="padding-bottom:6px">
        <div class="rank-stats">
          <div><span>排序比较</span><b>${fmtInt(state.rank.stats.comparisons)}</b></div>
          <div><span>元素移动</span><b>${fmtInt(state.rank.stats.moves)}</b></div>
          <div><span>队列总量</span><b>${fmtInt(state.rank.stats.totalQueue)}</b></div>
          <div><span>最大队列</span><b>${state.rank.stats.maxQueue}</b></div>
          <div><span>平均队列</span><b>${fmtNumber(state.rank.stats.avgQueue, 2)}</b></div>
        </div>
      </div>
      <div class="table-wrap rank-scroll">
        <table class="table">
          <thead><tr><th>排名</th><th>站点</th><th>层级</th><th>队列长度</th><th>已处理</th><th>连接度</th><th>状态</th></tr></thead>
          <tbody>
            ${state.rank.rows.map((row, i) => `<tr>
              <td><span class="rank-no ${i < 3 ? 'top' : ''}">${String(i + 1).padStart(2, '0')}</span></td>
              <td class="strong">${esc(row.name)}</td>
              <td class="muted" style="font-size:11px">${LEVEL_NAME[row.level]}</td>
              <td><div class="row" style="gap:8px"><span class="hub-bar" style="width:90px"><i style="width:${Math.min(100, row.queueLength * 12)}%"></i></span><span class="num">${row.queueLength}</span></div></td>
              <td class="num">${fmtInt(row.processed)}</td>
              <td class="num">${row.degree}</td>
              <td>${row.backlog ? '<span class="badge warn"><i class="dot"></i>积压</span>' : row.queueLength ? '<span class="badge info">在队</span>' : '<span class="badge ok">空闲</span>'}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <div><h3>异常包裹</h3><div class="sub">逐件校验当前站点到目的地是否仍可达</div></div>
          <div class="head-actions"><span class="badge ${state.abnormal.length ? 'danger' : 'ok'}">${state.abnormal.length ? `${state.abnormal.length} 件待处理` : '全部正常'}</span></div>
        </div>
        <div class="card-body">
          ${state.abnormal.length ? `<div class="abnormal-list">
            ${state.abnormal.map((item) => `<div class="abnormal-item">
              <div class="row between"><span class="parcel-id">#${item.id}</span>${statusBadge(item.status)}</div>
              <div class="route-cell" style="margin-top:8px"><span>${esc(item.fromName)}</span><span class="arr">→</span><span class="strong">${esc(item.toName)}</span></div>
              <p class="abnormal-reason">${esc(item.reason)}</p>
              <p class="abnormal-fix">${icon('info')}<span>${esc(item.suggestion)}</span></p>
            </div>`).join('')}
          </div>` : `<div class="empty" style="padding:36px 12px">${icon('shield')}<strong>没有异常包裹</strong><div>所有未签收包裹的剩余路径均连通</div></div>`}
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>BFS 可达性</h3><div class="sub">按层遍历，得到以起点为中心的最少跳数分层</div></div>
          <div class="head-actions">
            <select class="select sm" id="reach-from" style="height:30px;font-size:12px">${stationOptions(state.stations, state.reachFrom)}</select>
          </div>
        </div>
        <div class="card-body" id="reach-body"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div><h3>最小生成树（Prim）</h3><div class="sub">在保证全网连通的前提下求总里程最短的骨干线路</div></div>
        <div class="head-actions">
          <span class="badge ok mono">${state.mst.total} 条骨干边</span>
          <span class="badge neutral mono">冗余 ${(state.mst.redundancy * 100).toFixed(1)}%</span>
        </div>
      </div>
      <div class="card-body" style="padding-bottom:8px">
        <div class="rank-stats">
          <div><span>MST 总里程</span><b>${fmtInt(state.mst.total)} km</b></div>
          <div><span>全网线路里程</span><b>${fmtInt(state.mst.totalLength)} km</b></div>
          <div><span>连通分量</span><b>${state.mst.components}</b></div>
          <div><span>可裁撤冗余</span><b>${fmtInt(state.mst.totalLength - state.mst.total)} km</b></div>
        </div>
      </div>
      <div class="table-wrap" style="max-height:330px;overflow-y:auto">
        <table class="table">
          <thead><tr><th>#</th><th>骨干线路</th><th style="text-align:right">里程</th><th>类型</th></tr></thead>
          <tbody>
            ${state.mst.edges.map((edge, i) => `<tr>
              <td class="num dim">${String(i + 1).padStart(2, '0')}</td>
              <td>${esc(edge.fromName)} <span class="dim">→</span> ${esc(edge.toName)}</td>
              <td class="num" style="text-align:right">${fmtInt(edge.weight)} km</td>
              <td><span class="badge neutral">${esc(edge.type || '干线')}</span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  </div>`;

  hydrateIcons(view);
  renderReach(view);
  view.querySelector('#reach-from').addEventListener('change', async (event) => {
    const id = Number(event.target.value);
    try {
      state.reachFrom = id;
      state.reach = await api.reachability(id);
      renderReach(view);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });
}

function renderReach(view) {
  const body = view.querySelector('#reach-body');
  if (!state.reach) {
    body.innerHTML = emptyState('暂无数据', '请先选择起点', 'alert');
    hydrateIcons(body);
    return;
  }
  const reach = state.reach;
  const groups = new Map();
  reach.order.forEach((item) => {
    if (!groups.has(item.depth)) groups.set(item.depth, []);
    groups.get(item.depth).push(item);
  });
  const depths = [...groups.keys()].sort((a, b) => a - b);
  const maxDepth = depths.length ? depths[depths.length - 1] : 0;
  body.innerHTML = `
    <div class="reach-head">
      <div><span>起点</span><strong>${esc(reach.from.name)}</strong></div>
      <div><span>可达</span><strong class="mint">${reach.reachableCount}<small>站</small></strong></div>
      <div><span>不可达</span><strong class="${reach.unreachableCount ? 'rose' : ''}">${reach.unreachableCount}<small>站</small></strong></div>
      <div><span>最大跳数</span><strong>${maxDepth}</strong></div>
    </div>
    <div class="reach-layers">
      ${depths.map((depth) => `<div class="reach-layer">
        <span class="reach-depth">${depth === 0 ? '起点' : `${depth} 跳`}</span>
        <div class="reach-chips">
          ${groups.get(depth).map((item) => `<a class="neighbor-chip" href="#/map?focus=${item.id}" title="在地图上定位">${esc(item.name)}</a>`).join('')}
        </div>
      </div>`).join('')}
    </div>
    ${reach.unreachable.length ? `<div class="compare" style="margin-top:14px;border-color:rgba(175,79,90,.25);background:#fdf6f6">
      <h4 style="color:var(--rose)">${icon('alert')}不可达站点</h4>
      <p>${reach.unreachable.map((s) => esc(s.name)).join('、')}</p>
    </div>` : '<div class="row" style="margin-top:14px;gap:6px;font-size:11.5px;color:var(--mint)"><span class="live-dot"></span>全网连通，任意站点均可到达</div>'}
  `;
  hydrateIcons(body);
}
