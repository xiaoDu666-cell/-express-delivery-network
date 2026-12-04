/** 队列模拟：链式队列 FIFO 出队 → 逐跳转运 → 签收 */
import { api } from '../api.js';
import { esc, fmtInt, fmtNumber, fmtTime, notifyChange } from '../utils.js';
import { icon, hydrateIcons, toast, errorMessage, confirmDialog, emptyState } from '../ui.js';
import { LEVEL_NAME } from '../common.js';

export const meta = { title: '队列模拟', subtitle: '链式队列驱动的时间片调度与逐跳转运', icon: 'play' };

let state = {
  capacity: 2,
  timer: null,
  playing: false,
  sessionMoved: 0,
  sessionDelivered: 0,
  events: [],
  startTick: null,
  rows: [],
  overview: null,
  busy: false,
};

export function dispose() {
  stopAuto();
  state.events = [];
  state.sessionMoved = 0;
  state.sessionDelivered = 0;
  state.startTick = null;
}

export async function render(view) {
  dispose();
  state.capacity = 2;
  view.innerHTML = `<div class="page-stack">
    <div class="card"><div class="card-body"><div class="skeleton" style="height:120px"></div></div></div>
  </div>`;

  try {
    const [overview, rank] = await Promise.all([api.overview(), api.loadRank()]);
    state.overview = overview;
    state.rows = rank.rows;
    state.startTick = overview.meta.tick;
  } catch (error) {
    view.innerHTML = `<div class="card">${emptyState('模拟数据加载失败', errorMessage(error), 'alert')}</div>`;
    return;
  }

  view.innerHTML = `<div class="page-stack rise">
    <div class="card sim-console">
      <div class="sim-clock">
        <div class="sim-tick"><span>当前轮次</span><strong id="sim-tick">${state.overview.meta.tick}</strong><small>tick</small></div>
        <div class="sim-meta">
          <div><span>模拟时钟</span><b id="sim-hours">${fmtNumber(state.overview.meta.tick * 2, 0)} h</b></div>
          <div><span>每轮时长</span><b>2 h</b></div>
          <div><span>队列入列总数</span><b id="sim-queued">${state.overview.parcels.queued}</b></div>
        </div>
      </div>
      <div class="sim-actions">
        <div class="field" style="margin:0">
          <label>每站派发容量</label>
          <div class="segmented" id="cap-seg">
            ${[1, 2, 3, 5].map((n) => `<button data-cap="${n}" class="${n === 2 ? 'active' : ''}">${n} 件</button>`).join('')}
          </div>
        </div>
        <button class="btn primary" id="btn-step">${icon('step')}单步推进</button>
        <button class="btn ghost" id="btn-play">${icon('play')}自动播放</button>
        <button class="btn ghost danger-text" id="btn-reset-sim">${icon('refresh')}轮次归零</button>
      </div>
    </div>

    <div class="stat-row" id="sim-stats"></div>

    <div class="grid-2-1 sim-main">
      <div class="card">
        <div class="card-head">
          <div><h3>站点队列看板</h3><div class="sub">每个站点一条链式队列，队头先出；同一轮内各站并行处理</div></div>
          <div class="head-actions"><span class="badge info mono" id="sim-active">0 站有积压</span></div>
        </div>
        <div class="card-body">
          <div class="sim-board" id="sim-board"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>调度事件</h3><div class="sub">本步出队与转运结果</div></div>
          <div class="head-actions"><button class="icon-btn" id="btn-clear-log" title="清空">${icon('trash')}</button></div>
        </div>
        <div class="card-body sim-log-body">
          <div class="sim-log" id="sim-log"></div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>调度机理</h3><div class="sub">为什么用链式队列而不是数组</div></div></div>
      <div class="card-body">
        <div class="mech-grid">
          <div class="mech-item"><span class="mech-no">01</span><h4>入队 O(1)</h4><p>包裹收件时 <code>enqueue</code> 挂到队尾，只需修改尾指针，无需搬移数据。</p></div>
          <div class="mech-item"><span class="mech-no">02</span><h4>出队 O(1)</h4><p>每个时间片从队头 <code>dequeue</code> 至多 capacity 件，队头指针后移，天然保证先到先发。</p></div>
          <div class="mech-item"><span class="mech-no">03</span><h4>逐跳推进</h4><p>出队后重新用 Dijkstra 求到目的地的最短路，取第二跳作为下一站，再次入队。</p></div>
          <div class="mech-item"><span class="mech-no">04</span><h4>异常拦截</h4><p>若下一站不可达，包裹直接置为异常状态并写入轨迹，避免在队列中反复空转。</p></div>
        </div>
      </div>
    </div>
  </div>`;

  hydrateIcons(view);
  renderStats(view);
  renderBoard(view);
  renderLog(view);

  view.querySelector('#cap-seg').addEventListener('click', (event) => {
    const button = event.target.closest('[data-cap]');
    if (!button) return;
    state.capacity = Number(button.dataset.cap);
    view.querySelectorAll('#cap-seg button').forEach((b) => b.classList.toggle('active', b === button));
    syncCapacity();
  });
  view.querySelector('#btn-step').addEventListener('click', () => step(view, false));
  view.querySelector('#btn-play').addEventListener('click', () => togglePlay(view));
  view.querySelector('#btn-reset-sim').addEventListener('click', () => resetSim(view));
  view.querySelector('#btn-clear-log').addEventListener('click', () => {
    state.events = [];
    renderLog(view);
  });
}

function renderStats(view) {
  const o = state.overview;
  const tick = o.meta.tick;
  const elapsed = Math.max(0, tick - (state.startTick ?? tick)) * 2;
  view.querySelector('#sim-stats').innerHTML = `
    ${simStat('本轮发出', state.sessionMoved, '件', '本次会话累计出队', 'truck', 'tone-violet')}
    ${simStat('本轮签收', state.sessionDelivered, '件', '完成配送并出网', 'check', 'tone-mint')}
    ${simStat('全网积压', o.parcels.queued, '件', '仍在队列中等待发运', 'layers', 'tone-amber')}
    ${simStat('已模拟时长', fmtNumber(elapsed, 0), 'h', `每轮 2 h · ${Math.max(0, tick - (state.startTick ?? tick))} 轮`, 'clock', '')}`;
  hydrateIcons(view.querySelector('#sim-stats'));
}

function simStat(label, value, unit, foot, ico, tone) {
  return `<div class="card stat-card ${tone}">
    <div class="stat-top"><span class="stat-label">${label}</span><span class="stat-icon">${icon(ico)}</span></div>
    <div class="stat-value">${fmtInt(value)}<small>${unit}</small></div>
    <div class="stat-foot">${esc(foot)}</div>
  </div>`;
}

function renderBoard(view) {
  const board = view.querySelector('#sim-board');
  if (!board) return;
  const rows = [...state.rows].sort((a, b) => b.queueLength - a.queueLength || a.id - b.id);
  const active = rows.filter((r) => r.queueLength > 0).length;
  const pill = view.querySelector('#sim-active');
  if (pill) pill.textContent = `${active} 站有积压`;
  board.innerHTML = rows.map((row) => `<div class="sim-station ${row.queueLength ? 'busy' : ''}">
    <div class="sim-station-head">
      <span class="sim-station-name">${esc(row.name)}</span>
      <span class="badge neutral lv">L${row.level}</span>
      <span class="grow"></span>
      <span class="sim-count ${row.queueLength > 0 ? 'hot' : ''}">${row.queueLength}</span>
    </div>
    <div class="sim-queue">
      ${row.queue && row.queue.length
        ? row.queue.slice(0, 8).map((id) => `<span class="qchip">#${id}</span>`).join('') + (row.queue.length > 8 ? `<span class="qchip more">+${row.queue.length - 8}</span>` : '')
        : '<span class="qempty">队列空闲</span>'}
    </div>
  </div>`).join('');
}

function renderLog(view) {
  const log = view.querySelector('#sim-log');
  if (!log) return;
  if (!state.events.length) {
    log.innerHTML = `<div class="empty" style="padding:34px 12px">${icon('play')}<strong>等待调度</strong><div>点击「单步推进」或「自动播放」，观察队列出队与包裹转运</div></div>`;
    hydrateIcons(log);
    return;
  }
  log.innerHTML = state.events.map((event) => `<div class="sim-event ${event.delivered ? 'done' : event.abnormal ? 'bad' : ''}">
      <span class="sim-event-tick">T${event.tick}</span>
      <span class="sim-event-ico">${icon(event.delivered ? 'check' : event.abnormal ? 'alert' : 'truck')}</span>
      <div class="sim-event-body"><p>${esc(event.text)}</p><span>${event.distance ? `+${event.distance} km` : '异常拦截'}</span></div>
    </div>`).join('');
  hydrateIcons(log);
}

async function step(view, auto) {
  if (state.busy) return;
  state.busy = true;
  const stepButton = view.querySelector('#btn-step');
  if (!auto) stepButton.disabled = true;
  try {
    const result = await api.simulateStep(state.capacity);
    state.overview = result.overview;
    state.sessionMoved += result.moved;
    state.sessionDelivered += result.delivered;
    state.events = [
      ...result.events.map((event) => ({ ...event, tick: result.tick })).reverse(),
      ...state.events,
    ].slice(0, 80);
    const rank = await api.loadRank();
    state.rows = rank.rows;
    const tickEl = view.querySelector('#sim-tick');
    if (tickEl) tickEl.textContent = result.tick;
    const hoursEl = view.querySelector('#sim-hours');
    if (hoursEl) hoursEl.textContent = `${fmtNumber(result.simulatedHours, 0)} h`;
    const queuedEl = view.querySelector('#sim-queued');
    if (queuedEl) queuedEl.textContent = result.queued;
    renderStats(view);
    renderBoard(view);
    renderLog(view);
    if (result.moved === 0 && result.events.length === 0) {
      toast('所有站点队列为空，请先为包裹收件或新增包裹', 'info');
      stopAuto(view);
    }
    notifyChange();
  } catch (error) {
    toast(errorMessage(error), 'error');
    stopAuto(view);
  } finally {
    state.busy = false;
    if (!auto) stepButton.disabled = false;
  }
}

function togglePlay(view) {
  if (state.playing) {
    stopAuto(view);
    return;
  }
  state.playing = true;
  const button = view.querySelector('#btn-play');
  button.classList.add('active');
  button.innerHTML = `${icon('pause')}暂停`;
  hydrateIcons(button);
  step(view, true);
  state.timer = setInterval(() => {
    if (!document.body.contains(view)) {
      stopAuto(view);
      return;
    }
    step(view, true);
  }, 1600);
}

function stopAuto(view) {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
  state.playing = false;
  const button = view?.querySelector?.('#btn-play');
  if (button) {
    button.classList.remove('active');
    button.innerHTML = `${icon('play')}自动播放`;
    hydrateIcons(button);
  }
}

async function resetSim(view) {
  const ok = await confirmDialog({ title: '轮次归零', message: '仅将模拟轮次计数器清零，包裹位置与队列内容保持不变。', confirmText: '归零' });
  if (!ok) return;
  try {
    stopAuto(view);
    await api.resetSimulation();
    const overview = await api.overview();
    state.overview = overview;
    state.startTick = overview.meta.tick;
    state.sessionMoved = 0;
    state.sessionDelivered = 0;
    state.events = [];
    const row = await api.loadRank();
    state.rows = row.rows;
    view.querySelector('#sim-tick').textContent = overview.meta.tick;
    view.querySelector('#sim-hours').textContent = '0 h';
    view.querySelector('#sim-queued').textContent = overview.parcels.queued;
    renderStats(view);
    renderBoard(view);
    renderLog(view);
    toast('模拟轮次已归零', 'ok');
    notifyChange();
  } catch (error) {
    toast(errorMessage(error), 'error');
  }
}

function syncCapacity() {
  const el = document.querySelector('#sim-cap-hint');
  if (el) el.textContent = `每站每轮 ${state.capacity} 件`;
}
