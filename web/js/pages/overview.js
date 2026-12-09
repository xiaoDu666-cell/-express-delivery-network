/** 总览：网络态势、包裹结构、枢纽与动态 */
import { api } from '../api.js';
import { esc, fmtInt, fmtNumber, timeAgo, statusBadge } from '../utils.js';
import { icon, hydrateIcons, toast, errorMessage } from '../ui.js';
import { donutSvg } from '../common.js';

export const meta = { title: '总览', subtitle: '全国快递中转网络运行态势', icon: 'grid' };

function statCard({ label, value, unit, foot, iconName, tone }) {
  return `<div class="card stat-card ${tone || ''}">
    <div class="stat-top">
      <span class="stat-label">${esc(label)}</span>
      <span class="stat-icon">${icon(iconName)}</span>
    </div>
    <div class="stat-value">${value}${unit ? `<small>${unit}</small>` : ''}</div>
    <div class="stat-foot">${foot}</div>
  </div>`;
}

export async function render(view) {
  view.innerHTML = `<div class="page-stack"><div class="skeleton" style="height:190px"></div>
    <div class="stat-row">${'<div class="skeleton" style="height:132px"></div>'.repeat(4)}</div>
    <div class="skeleton" style="height:320px"></div></div>`;

  let data;
  try {
    data = await api.overview();
  } catch (error) {
    view.innerHTML = `<div class="card"><div class="empty">${icon('alert')}<strong>数据加载失败</strong><div>${esc(errorMessage(error))}</div>
      <button class="btn ghost" style="margin-top:14px" data-retry>重新加载</button></div></div>`;
    view.querySelector('[data-retry]')?.addEventListener('click', () => render(view));
    return;
  }

  const { stats, parcels, hubs, log, meta: info } = data;
  const recentLog = (log || []).slice(0, 6);
  const deliveredRate = Math.round((parcels.deliveredRate || 0) * 100);
  const pending = parcels.pending + parcels.queued;
  const circle = 2 * Math.PI * 68;
  const dash = (deliveredRate / 100) * circle;
  const maxDegree = Math.max(1, ...hubs.map((h) => h.degree));

  view.innerHTML = `<div class="page-stack rise">
    <section class="hero">
      <div class="hero-main">
        <div class="hero-copy">
          <div class="hero-eyebrow"><span class="live-dot"></span> NETWORK ONLINE · 第 ${info.tick} 轮</div>
          <h2>全国快递中转网络<span class="hero-dot">·</span><em>智能调度中心</em></h2>
          <p>以带权无向图刻画 ${stats.stations} 座中转站与 ${stats.roads} 条干线，Dijkstra 求解最少里程、BFS 探测连通性、
          链式队列驱动包裹流转。当前网络 ${stats.components === 1 ? '完全连通' : `分为 ${stats.components} 个连通分量`}，
          最小生成树冗余率 ${(stats.mstRedundancy * 100).toFixed(1)}%。</p>
          <div class="hero-actions">
            <a class="btn primary" href="#/route">${icon('route')}规划一条路线</a>
            <a class="btn ghost" href="#/map">${icon('network')}打开网络地图</a>
            <a class="btn ghost" href="#/simulate">${icon('play')}推演一轮调度</a>
          </div>
        </div>
        <div class="hero-ring">
          <svg viewBox="0 0 160 160" width="160" height="160">
            <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#0f5c4d"/><stop offset="1" stop-color="#9c7a45"/>
            </linearGradient></defs>
            <circle cx="80" cy="80" r="68" fill="none" stroke="rgba(26,38,32,0.09)" stroke-width="9"/>
            <circle cx="80" cy="80" r="68" fill="none" stroke="url(#ringGrad)" stroke-width="9" stroke-linecap="round"
              stroke-dasharray="${dash.toFixed(1)} ${(circle - dash).toFixed(1)}"/>
          </svg>
          <div class="ring-center"><strong>${deliveredRate}%</strong><span>签收率</span></div>
        </div>
      </div>
    </section>

    <div class="stat-row">
      ${statCard({ label: '中转站点', value: fmtInt(stats.stations), unit: '座', iconName: 'map-pin', tone: '', foot: `<span class="up">●</span> ${stats.isolated} 个孤立站点` })}
      ${statCard({ label: '运输干线', value: fmtInt(stats.roads), unit: '条', iconName: 'link', tone: 'tone-mint', foot: `平均度 ${fmtNumber(stats.avgDegree, 2)} · 密度 ${fmtNumber(stats.density, 4)}` })}
      ${statCard({ label: '待处理包裹', value: fmtInt(pending), unit: '件', iconName: 'package', tone: 'tone-amber', foot: `待收件 ${parcels.pending} · 在途队列 ${parcels.queued}` })}
      ${statCard({ label: '网络总里程', value: fmtInt(stats.totalLength), unit: 'km', iconName: 'route', tone: 'tone-violet', foot: `平均最短 ${fmtNumber(stats.avgShortestKm, 1)} km` })}
    </div>

    <div class="grid-2-1">
      <div class="card">
        <div class="card-head"><div><h3>网络健康度</h3><div class="sub">由连通分量、平均最短路径与最小生成树推算</div></div>
          <div class="head-actions"><span class="badge ${stats.components === 1 ? 'ok' : 'warn'}">${stats.components === 1 ? '全连通' : `${stats.components} 个分量`}</span></div>
        </div>
        <div class="card-body">
          <div class="metric-list">
            ${metric('网络直径', '任意两站之间最远的捷径距离', fmtInt(stats.diameterKm) + ' km', 'target')}
            ${metric('平均最短距离', `${stats.stations} 座站点两两配对的均值`, fmtNumber(stats.avgShortestKm, 1) + ' km', 'activity')}
            ${metric('最小生成树', `${stats.stations - 1} 条骨干线路承载全网络`, fmtInt(stats.mstKm) + ' km', 'layers')}
            ${metric('冗余率', '冗余线路 = 1 − MST / 总里程', (stats.mstRedundancy * 100).toFixed(1) + ' %', 'shield')}
          </div>
          <div class="section-gap">
            <div class="section-label">MST 骨架占比</div>
            <div class="hub-bar" style="width:100%;height:8px;margin-top:10px">
              <i style="width:${((1 - stats.mstRedundancy) * 100).toFixed(1)}%"></i>
            </div>
            <div class="row between" style="margin-top:8px;font-size:10.5px;color:var(--dim)">
              <span>骨干 ${fmtInt(stats.mstKm)} km</span><span>冗余 ${fmtInt(stats.totalLength - stats.mstKm)} km</span>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>包裹状态分布</h3><div class="sub">共 ${fmtInt(parcels.total)} 件包裹在网</div></div></div>
        <div class="card-body">
          <div class="donut-wrap">
            <div class="donut">
              ${donutSvg([
                { value: parcels.delivered, color: '#2e7d5b' },
                { value: parcels.queued, color: '#5e7488' },
                { value: parcels.pending, color: '#c9bda6' },
                { value: parcels.abnormal, color: '#af4f5a' },
              ])}
              <div class="donut-center"><strong>${fmtInt(parcels.total)}</strong><span>总包裹</span></div>
            </div>
            <div class="legend">
              ${legend('已送达', parcels.delivered, '#2e7d5b')}
              ${legend('待发运', parcels.queued, '#5e7488')}
              ${legend('待收件', parcels.pending, '#c9bda6')}
              ${legend('异常', parcels.abnormal, '#af4f5a')}
            </div>
          </div>
          <div class="compare section-gap">
            <h4>${icon('info')}状态机</h4>
            <p>待收件 →（收件入队）→ 待发运 →（逐跳转运）→ 已送达；线路中断导致不可达时自动标记异常。</p>
          </div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><div><h3>核心枢纽</h3><div class="sub">按节点度（连接干线数）排序</div></div>
          <div class="head-actions"><a class="btn ghost sm" href="#/analytics">负载分析${icon('chevron-right')}</a></div>
        </div>
        <div class="card-body" style="padding-top:8px">
          ${hubs.map((h, i) => `<div class="hub-row">
            <span class="hub-rank">${i + 1}</span>
            <span class="hub-name">${esc(h.name)}${h.level === 1 ? ' <span class="badge info" style="height:18px;font-size:9px">枢纽</span>' : ''}</span>
            <span class="hub-meta">${h.degree} 条干线 · 队列 ${h.queueLength}</span>
            <span class="hub-bar"><i style="width:${Math.round((h.degree / maxDegree) * 100)}%"></i></span>
          </div>`).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>最近动态</h3><div class="sub">最近 ${recentLog.length} 条调度事件</div></div>
          <div class="head-actions"><span class="badge neutral mono">v${info.version}</span></div>
        </div>
        <div class="card-body">
          <div class="timeline">
            ${recentLog.length ? recentLog.map((item) => `<div class="timeline-item">
              <span class="tl-dot ${item.type === 'fault' ? 'rose' : item.type === 'parcel' ? 'mint' : item.type === 'station' ? 'amber' : ''}"></span>
              <div class="tl-body"><p>${esc(item.text)}</p><time>${timeAgo(item.time)}</time></div>
            </div>`).join('') : `<div class="empty">${icon('clock')}<strong>暂无动态</strong><div>操作站点、线路或包裹后会出现在这里</div></div>`}
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>底层数据结构</h3><div class="sub">全部手写实现，未使用 STL 容器替代核心结构</div></div>
        <div class="head-actions"><a class="btn ghost sm" href="#/about">设计说明${icon('chevron-right')}</a></div>
      </div>
      <div class="card-body">
        <div class="arch-diagram">
          <div class="arch-layer">
            ${archChip('顺序表 Vector', '站点表 · 包裹表', `容量 ${stats.vectorCapacity} / ${stats.stations} 站`, 'database')}
            ${archChip('链式队列', '站点收发队列', `${stats.stations} 条独立队列`, 'layers')}
            ${archChip('散列表', '编号 → 下标', `${stats.hash.stations.capacity} 桶 · 装载 ${(stats.hash.stations.loadFactor * 100).toFixed(1)}%`, 'zap')}
            ${archChip('邻接表图', '无向带权', `${stats.stations} 点 · ${stats.roads * 2} 弧`, 'network')}
            ${archChip('最小堆', 'Dijkstra 优先队列', 'O(log n) 取最小', 'cpu')}
          </div>
        </div>
        <div class="quick-grid section-gap">
          <a class="quick-card" href="#/parcels"><span class="qi">${icon('package')}</span><strong>包裹中心</strong><span>新增、收件、追踪、删除</span></a>
          <a class="quick-card" href="#/tests"><span class="qi">${icon('check')}</span><strong>运行测试</strong><span>16 条用例一键验证</span></a>
          <a class="quick-card" href="#/benchmark"><span class="qi">${icon('cpu')}</span><strong>性能实验</strong><span>小 / 中 / 大三档规模</span></a>
          <a class="quick-card" href="#/about"><span class="qi">${icon('book')}</span><strong>课程设计说明</strong><span>结构、算法与复杂度</span></a>
        </div>
      </div>
    </div>
  </div>`;

  hydrateIcons(view);
  if (parcels.abnormal > 0) {
    toast(`检测到 ${parcels.abnormal} 件异常包裹，可前往负载与异常页处理`, 'warn', 4000);
  }
}

function metric(title, sub, value, ico) {
  return `<div class="metric-item">
    <span class="mi-icon">${icon(ico)}</span>
    <div class="mi-body"><strong>${esc(title)}</strong><span>${esc(sub)}</span></div>
    <span class="mi-value">${value}</span>
  </div>`;
}

function legend(label, value, color) {
  return `<div class="legend-item"><span class="swatch" style="background:${color}"></span>${label}<b>${fmtInt(value)}</b></div>`;
}

function archChip(name, sub, value, ico) {
  return `<div class="arch-chip"><b>${icon(ico)} ${esc(name)}</b>${esc(sub)} · ${esc(value)}</div>`;
}
