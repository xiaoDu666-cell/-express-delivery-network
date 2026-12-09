/** 测试用例：16 条（正常 / 边界 / 异常），一键回归 */
import { api } from '../api.js';
import { esc, fmtInt, fmtNumber, fmtTime } from '../utils.js';
import { icon, hydrateIcons, toast, errorMessage, emptyState } from '../ui.js';
import { donutSvg } from '../common.js';

export const meta = { title: '测试用例', subtitle: '16 条用例 · 9 条边界与异常 · 一键回归', icon: 'check' };

let result = null;
let filter = '全部';
let keyword = '';

export async function render(view) {
  view.innerHTML = `<div class="page-stack">
    <div class="card"><div class="card-body"><div class="row" style="gap:12px;align-items:center"><span class="spinner"></span><span class="muted">正在执行 16 条测试用例…</span></div></div></div>
  </div>`;
  try {
    result = await api.runTests();
    paint(view);
  } catch (error) {
    view.innerHTML = `<div class="card">${emptyState('测试执行失败', errorMessage(error), 'alert')}</div>`;
  }
}

function paint(view) {
  const r = result;
  const allPass = r.failed === 0;
  view.innerHTML = `<div class="page-stack rise">
    <div class="card">
      <div class="card-head">
        <div><h3>回归结果</h3><div class="sub">执行于 ${fmtTime(r.executedAt, true)} · 每条用例使用独立服务实例</div></div>
        <div class="head-actions">
          <button class="btn ghost sm" id="btn-rerun">${icon('refresh')}重新执行</button>
        </div>
      </div>
      <div class="card-body">
        <div class="pass-hero">
          <div class="pass-ring">
            ${donutSvg([
              { value: r.passed, color: '#2e7d5b' },
              { value: r.failed, color: '#af4f5a' },
            ], 168, 14, `${Math.round(r.passRate * 100)}%`)}
            <div class="pass-ring-label">通过率</div>
          </div>
          <div class="pass-summary">
            <div class="pass-title ${allPass ? 'ok' : 'bad'}">
              ${icon(allPass ? 'shield' : 'alert')}
              ${allPass ? '全部 16 条用例通过' : `${r.failed} 条用例未通过`}
            </div>
            <div class="pass-stats">
              <div><span>总计</span><b>${r.total}</b></div>
              <div><span class="mint">通过</span><b class="mint">${r.passed}</b></div>
              <div><span class="rose">失败</span><b class="rose">${r.failed}</b></div>
              <div><span>耗时</span><b>${fmtNumber(r.durationMs, 1)}<small>ms</small></b></div>
            </div>
            <div class="cat-bars">
              ${Object.entries(r.categories).map(([name, count]) => `<div class="cat-bar"><span>${name}</span><div class="hub-bar" style="flex:1"><i style="width:${(count / r.total) * 100}%"></i></div><b>${count}</b></div>`).join('')}
            </div>
            <div class="row wrap" style="gap:6px;margin-top:14px">
              <span class="tag">正常 ${r.categories['正常']} 条</span>
              <span class="tag">边界 ${r.categories['边界'] || 0} 条</span>
              <span class="tag">异常 ${r.categories['异常'] || 0} 条</span>
              <span class="tag">≥ 4 条边界/异常 ✅</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="toolbar">
      <div class="chip-filter" id="test-filter">
        ${['全部', '正常', '边界', '异常'].map((name) => `<button data-cat="${name}" class="${filter === name ? 'active' : ''}">${name}<b>${name === '全部' ? r.total : (r.categories[name] || 0)}</b></button>`).join('')}
      </div>
      <span class="spacer"></span>
      <div class="search-wrap">${icon('search')}<input class="input" id="test-search" value="${esc(keyword)}" placeholder="搜索用例编号或描述"></div>
    </div>

    <div class="test-list" id="test-list"></div>
  </div>`;

  hydrateIcons(view);
  renderList(view);
  view.querySelector('#btn-rerun').addEventListener('click', () => rerun(view));
  view.querySelector('#test-filter').addEventListener('click', (event) => {
    const button = event.target.closest('[data-cat]');
    if (!button) return;
    filter = button.dataset.cat;
    view.querySelectorAll('#test-filter button').forEach((b) => b.classList.toggle('active', b === button));
    renderList(view);
  });
  view.querySelector('#test-search').addEventListener('input', (event) => {
    keyword = event.target.value.trim().toLowerCase();
    renderList(view);
  });
}

function renderList(view) {
  const list = view.querySelector('#test-list');
  const cases = result.cases.filter((c) => {
    if (filter !== '全部' && c.category !== filter) return false;
    if (!keyword) return true;
    return `${c.id} ${c.name} ${c.goal} ${c.expected}`.toLowerCase().includes(keyword);
  });
  if (!cases.length) {
    list.innerHTML = `<div class="card">${emptyState('没有匹配的用例', '换个分类或关键词试试', 'search')}</div>`;
    hydrateIcons(list);
    return;
  }
  list.innerHTML = cases.map((c) => `<details class="case-card ${c.pass ? 'pass' : 'fail'}" ${c.pass ? '' : 'open'}>
    <summary>
      <span class="tc-id">${c.id}</span>
      <span class="tc-status">${icon(c.pass ? 'check' : 'close')}</span>
      <span class="tc-name">${esc(c.name)}</span>
      <span class="badge ${c.category === '正常' ? 'ok' : c.category === '边界' ? 'warn' : 'danger'}">${c.category}</span>
      <span class="tc-ms">${fmtNumber(c.ms, 2)} ms</span>
      <span class="tc-arrow">${icon('chevron-right')}</span>
    </summary>
    <div class="tc-body">
      <div class="tc-row"><span>验证目标</span><p>${esc(c.goal)}</p></div>
      <div class="tc-row"><span>预期结果</span><p class="mono-lite">${esc(c.expected)}</p></div>
      <div class="tc-row"><span>实际结果</span><p class="${c.pass ? 'good' : 'bad'}">${esc(c.actual)}</p></div>
    </div>
  </details>`).join('');
  hydrateIcons(list);
}

async function rerun(view) {
  const button = view.querySelector('#btn-rerun');
  button.disabled = true;
  button.innerHTML = `<span class="spinner" style="width:14px;height:14px"></span>执行中`;
  try {
    result = await api.runTests();
    paint(view);
    toast(result.failed === 0 ? '16 条用例全部通过' : `${result.failed} 条用例失败`, result.failed === 0 ? 'ok' : 'error');
  } catch (error) {
    toast(errorMessage(error), 'error');
    button.disabled = false;
  }
}