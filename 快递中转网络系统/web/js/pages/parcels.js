/** 包裹中心：检索、筛选、收件、追踪、新增与删除 */
import { api } from '../api.js';
import { esc, fmtInt, fmtNumber, fmtTime, timeAgo, statusBadge, notifyChange, STATUS_META } from '../utils.js';
import { icon, hydrateIcons, toast, errorMessage, confirmDialog, openDrawer, openModal, setBusy, emptyState } from '../ui.js';
import { stationOptions, LEVEL_NAME } from '../common.js';

export const meta = { title: '包裹中心', subtitle: '链式队列驱动的收件与逐跳转运', icon: 'package' };

let state = { parcels: [], stations: [], status: 'all', keyword: '' };

export async function render(view) {
  view.innerHTML = `<div class="page-stack">
    <div class="stat-row cols-3">
      ${[1, 2, 3].map(() => '<div class="skeleton" style="height:118px"></div>').join('')}
    </div>
    <div class="card"><div class="card-body"><div class="skeleton" style="height:300px"></div></div></div>
  </div>`;

  try {
    [state.parcels, state.stations] = await Promise.all([api.parcels(), api.stations()]);
  } catch (error) {
    view.innerHTML = `<div class="card">${emptyState('数据加载失败', errorMessage(error), 'alert')}</div>`;
    return;
  }
  state.status = 'all';
  state.keyword = '';

  view.innerHTML = `<div class="page-stack rise">
    <div class="stat-row cols-3" id="parcel-stats"></div>
    <div class="card">
      <div class="card-head">
        <div><h3>包裹清单</h3><div class="sub" id="parcel-sub"></div></div>
        <div class="head-actions">
          <button class="btn ghost sm" data-refresh>${icon('refresh')}刷新</button>
          <button class="btn primary sm" data-create>${icon('plus')}新增包裹</button>
        </div>
      </div>
      <div class="card-body" style="padding-bottom:10px">
        <div class="toolbar">
          <div class="search-wrap">${icon('search')}<input class="input" id="parcel-search" placeholder="搜索编号 / 站点 / 备注"></div>
          <div class="chip-filter" id="parcel-filter"></div>
        </div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>编号</th><th>路线</th><th>状态</th><th>当前位置</th><th>已行驶</th><th>预计时效</th><th style="text-align:right">操作</th>
          </tr></thead>
          <tbody id="parcel-rows"></tbody>
        </table>
      </div>
    </div>
  </div>`;

  hydrateIcons(view);
  renderStats(view);
  renderFilter(view);
  renderRows(view);

  view.querySelector('#parcel-search').addEventListener('input', (event) => {
    state.keyword = event.target.value.trim().toLowerCase();
    renderRows(view);
  });
  view.querySelector('[data-refresh]').addEventListener('click', () => reload(view));
  view.querySelector('[data-create]').addEventListener('click', () => openCreate(view));
}

function renderStats(view) {
  const counts = { 0: 0, 1: 0, 3: 0, 9: 0 };
  state.parcels.forEach((p) => { counts[p.status] = (counts[p.status] || 0) + 1; });
  const delivered = counts[3] || 0;
  const rate = state.parcels.length ? Math.round((delivered / state.parcels.length) * 100) : 0;
  view.querySelector('#parcel-stats').innerHTML = `
    <div class="card stat-card">
      <div class="stat-top"><span class="stat-label">包裹总数</span><span class="stat-icon">${icon('package')}</span></div>
      <div class="stat-value">${fmtInt(state.parcels.length)}<small>件</small></div>
      <div class="stat-foot">覆盖 ${new Set(state.parcels.map((p) => p.from)).size} 个始发站</div>
    </div>
    <div class="card stat-card tone-mint">
      <div class="stat-top"><span class="stat-label">已送达</span><span class="stat-icon">${icon('check')}</span></div>
      <div class="stat-value">${fmtInt(delivered)}<small>件</small></div>
      <div class="stat-foot"><span class="up">●</span> 签收率 ${rate}%</div>
    </div>
    <div class="card stat-card tone-amber">
      <div class="stat-top"><span class="stat-label">待收件 / 待发运</span><span class="stat-icon">${icon('layers')}</span></div>
      <div class="stat-value">${fmtInt((counts[0] || 0) + (counts[1] || 0))}<small>件</small></div>
      <div class="stat-foot">异常 ${counts[9] || 0} 件 · 在途队列 ${counts[1] || 0} 件</div>
    </div>`;
  view.querySelector('#parcel-sub').textContent = `共 ${state.parcels.length} 件，按创建时间倒序展示`;
  hydrateIcons(view);
}

function renderFilter(view) {
  const counts = { all: state.parcels.length };
  state.parcels.forEach((p) => { counts[p.status] = (counts[p.status] || 0) + 1; });
  const items = [
    ['all', '全部'], [0, '待收件'], [1, '待发运'], [3, '已送达'], [9, '异常'],
  ];
  view.querySelector('#parcel-filter').innerHTML = items
    .map(([key, label]) => `<button data-status="${key}" class="${state.status === key ? 'active' : ''}">${label}<b>${counts[key] || 0}</b></button>`)
    .join('');
  view.querySelector('#parcel-filter').onclick = (event) => {
    const button = event.target.closest('[data-status]');
    if (!button) return;
    state.status = button.dataset.status;
    renderFilter(view);
    renderRows(view);
  };
}

function filtered() {
  return state.parcels.filter((p) => {
    if (state.status !== 'all' && String(p.status) !== String(state.status)) return false;
    if (!state.keyword) return true;
    const haystack = [p.id, p.fromName, p.toName, p.atName, p.remark, p.priority].join(' ').toLowerCase();
    return haystack.includes(state.keyword);
  });
}

function renderRows(view) {
  const rows = filtered();
  const body = view.querySelector('#parcel-rows');
  if (!rows.length) {
    body.innerHTML = `<tr><td colspan="7">${emptyState('没有符合条件的包裹', '试试切换筛选条件或清空搜索关键词')}</td></tr>`;
    hydrateIcons(body);
    return;
  }
  body.innerHTML = rows.map((p) => {
    const progress = p.remaining === null ? null : p.distance + p.remaining;
    const pct = progress ? Math.min(100, Math.round((p.distance / progress) * 100)) : 0;
    return `<tr data-id="${p.id}">
      <td><span class="parcel-id">#${p.id}</span>${p.priority === '加急' ? '<span class="badge warn" style="height:18px;font-size:9px;margin-left:6px">加急</span>' : ''}</td>
      <td><div class="route-cell"><span>${esc(p.fromName)}</span><span class="arr">→</span><span class="strong">${esc(p.toName)}</span></div>
        ${pct > 0
          ? `<div class="row" style="margin-top:5px;gap:6px">
              <span class="hub-bar" style="width:64px;height:3px"><i style="width:${pct}%"></i></span>
              <span class="muted" style="font-size:9.5px">${pct}%</span>
            </div>`
          : '<div class="muted" style="font-size:9.5px;margin-top:5px">尚未启程</div>'}
      </td>
      <td>${statusBadge(p.status)}</td>
      <td>${esc(p.atName)}${p.status === 1 ? '<span class="badge info" style="height:18px;font-size:9px;margin-left:6px">队列中</span>' : ''}</td>
      <td class="num">${fmtInt(p.distance)} km</td>
      <td class="eta">${p.etaHours === null ? '<span class="muted">不可达</span>' : `${fmtNumber(p.etaHours, 1)} h`}</td>
      <td style="text-align:right;white-space:nowrap">
        ${p.status === 0 ? `<button class="btn ghost sm" data-pickup="${p.id}">${icon('truck')}收件</button>` : ''}
        <button class="btn ghost sm" data-detail="${p.id}">详情</button>
        <button class="btn ghost sm danger-text" data-del="${p.id}" title="删除">${icon('trash')}</button>
      </td>
    </tr>`;
  }).join('');
  hydrateIcons(body);

  body.querySelectorAll('[data-pickup]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      const id = Number(button.dataset.pickup);
      button.disabled = true;
      try {
        await api.pickup(id);
        toast(`包裹 #${id} 已收入始发站队列`, 'ok');
        notifyChange();
        await reload(view);
      } catch (error) {
        toast(errorMessage(error), 'error');
        button.disabled = false;
      }
    });
  });
  body.querySelectorAll('[data-del]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      const id = Number(button.dataset.del);
      const ok = await confirmDialog({ title: `删除包裹 #${id}`, message: '删除后不可恢复，若包裹在站点队列中也会同步移除。', confirmText: '删除', danger: true });
      if (!ok) return;
      try {
        await api.deleteParcel(id);
        toast(`包裹 #${id} 已删除`, 'ok');
        notifyChange();
        await reload(view);
      } catch (error) {
        toast(errorMessage(error), 'error');
      }
    });
  });
  body.querySelectorAll('[data-detail]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      await openDetail(Number(button.dataset.detail));
    });
  });
  body.querySelectorAll('tr[data-id]').forEach((row) => {
    row.addEventListener('click', () => openDetail(Number(row.dataset.id)));
  });
}

async function openDetail(id) {
  let detail;
  try {
    detail = await api.parcel(id);
  } catch (error) {
    toast(errorMessage(error), 'error');
    return;
  }
  const drawer = openDrawer({
    title: `包裹 #${detail.id}`,
    subtitle: `${detail.fromName} → ${detail.toName} · 创建于 ${fmtTime(detail.createdAt)}`,
    body: `<div class="section-gap" style="margin-top:0">
        <div class="row wrap" style="gap:8px">${statusBadge(detail.status)}
          <span class="badge ${detail.priority === '加急' ? 'warn' : 'neutral'}">${esc(detail.priority)}</span>
          ${detail.reachable ? '<span class="badge ok">可达</span>' : '<span class="badge danger">不可达</span>'}
        </div>
      </div>
      <div class="kv-grid">
        <div class="kv"><span>当前位置</span><strong style="font-size:13px">${esc(detail.atName)}</strong></div>
        <div class="kv"><span>剩余里程</span><strong>${detail.remaining === null ? '—' : fmtInt(detail.remaining)}<small>km</small></strong></div>
        <div class="kv"><span>已行驶</span><strong>${fmtInt(detail.distance)}<small>km</small></strong></div>
        <div class="kv"><span>剩余中转</span><strong>${detail.hopsLeft ?? '—'}<small>跳</small></strong></div>
        <div class="kv"><span>预计时效</span><strong>${detail.etaHours === null ? '—' : fmtNumber(detail.etaHours, 1)}<small>h</small></strong></div>
        <div class="kv"><span>签收时间</span><strong style="font-size:12px">${detail.deliveredAt ? fmtTime(detail.deliveredAt) : '未签收'}</strong></div>
      </div>
      ${detail.remark ? `<div class="compare"><h4>${icon('info')}备注</h4><p>${esc(detail.remark)}</p></div>` : ''}
      <div class="drawer-section">
        <h4>物流轨迹</h4>
        <div class="tl-history">
          ${(detail.history || []).map((item, i) => `<div class="timeline-item">
            <span class="tl-dot ${i === 0 ? 'mint' : ''}"></span>
            <div class="tl-body"><p>${esc(item.text)}</p><time>${fmtTime(item.time, true)}</time></div>
          </div>`).join('') || `<div class="qempty">${detail.status === 3 ? '该包裹由种子数据直接标记为已签收，未记录逐跳轨迹' : '暂无轨迹'}</div>`}
        </div>
      </div>
      <div class="row" style="gap:8px">
        ${detail.status === 0 ? `<button class="btn primary sm grow" data-pickup-drawer>${icon('truck')}收入队列</button>` : ''}
        <a class="btn ghost sm grow" href="#/route?from=${detail.status === 3 ? detail.from : detail.at}&to=${detail.to}">${icon('route')}${detail.status === 3 ? '回看完整线路' : '规划剩余路线'}</a>
      </div>`,
  });
  hydrateIcons(drawer.el);
  drawer.body.querySelector('[data-pickup-drawer]')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    try {
      await api.pickup(detail.id);
      toast(`包裹 #${detail.id} 已收入队列`, 'ok');
      notifyChange();
      drawer.close();
      const view = document.getElementById('view');
      await reload(view);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });
}

function openCreate(view) {
  const nextId = 1000 + Math.floor(Math.random() * 8000);
  const modal = openModal({
    title: '新增包裹',
    subtitle: '创建后状态为「待收件」，收件即进入始发站链式队列',
    wide: false,
    body: `<form class="form-grid" id="create-form">
      <div class="field"><label>包裹编号</label><input class="input" name="id" type="number" min="1" value="${nextId}" required></div>
      <div class="field"><label>优先级</label><select class="select" name="priority"><option>普通</option><option>加急</option></select></div>
      <div class="field"><label>起点站</label><select class="select" name="from">${stationOptions(state.stations, state.stations[0]?.id)}</select></div>
      <div class="field"><label>终点站</label><select class="select" name="to">${stationOptions(state.stations, state.stations[1]?.id)}</select></div>
      <div class="field full"><label>备注</label><input class="input" name="remark" maxlength="40" placeholder="选填，例如：冷链、易碎、文件"></div>
    </form>`,
    footer: `<button class="btn ghost" data-cancel>取消</button><button class="btn primary" data-submit>${icon('plus')}创建</button>`,
  });
  hydrateIcons(modal.el);
  modal.el.querySelector('[data-cancel]').addEventListener('click', modal.close);
  const submit = modal.el.querySelector('[data-submit]');
  submit.addEventListener('click', async () => {
    const form = modal.el.querySelector('#create-form');
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form).entries());
    if (data.from === data.to) {
      toast('起点与终点不能相同', 'error');
      return;
    }
    setBusy(submit, true, '创建中');
    try {
      await api.createParcel({ id: Number(data.id), from: Number(data.from), to: Number(data.to), priority: data.priority, remark: data.remark });
      toast(`包裹 #${data.id} 创建成功`, 'ok');
      notifyChange();
      modal.close();
      await reload(view);
    } catch (error) {
      toast(errorMessage(error), 'error');
      setBusy(submit, false);
    }
  });
}

async function reload(view) {
  try {
    [state.parcels, state.stations] = await Promise.all([api.parcels(), api.stations()]);
    renderStats(view);
    renderFilter(view);
    renderRows(view);
  } catch (error) {
    toast(errorMessage(error), 'error');
  }
}
