/** 应用外壳：hash 路由、导航状态、顶栏指标、全局操作 */
import { api } from './api.js';
import { icon, hydrateIcons, toast, confirmDialog, errorMessage } from './ui.js';
import { debounce, fmtInt } from './utils.js';

const PAGES = {
  overview: { load: () => import('./pages/overview.js') },
  map: { load: () => import('./pages/mapPage.js') },
  route: { load: () => import('./pages/route.js') },
  parcels: { load: () => import('./pages/parcels.js') },
  simulate: { load: () => import('./pages/simulation.js') },
  analytics: { load: () => import('./pages/analytics.js') },
  benchmark: { load: () => import('./pages/benchmark.js') },
  tests: { load: () => import('./pages/tests.js') },
  about: { load: () => import('./pages/about.js') },
};

const view = document.getElementById('view');
const nav = document.getElementById('nav');
const sidebar = document.getElementById('sidebar');
const titleEl = document.getElementById('page-title');
const subtitleEl = document.getElementById('page-subtitle');
const tickEl = document.getElementById('tick-value');
const footStatus = document.getElementById('foot-status');
const footVersion = document.getElementById('foot-version');

let current = null;
let token = 0;
let shellInfo = null;

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const page = PAGES[pathPart] ? pathPart : 'overview';
  return { page, params: new URLSearchParams(queryPart) };
}

async function navigate() {
  const { page, params } = parseHash();
  const id = ++token;

  if (current?.page === page && params.toString() === current.params.toString()) return;

  if (typeof current?.module?.dispose === 'function') {
    try { current.module.dispose(); } catch (error) { console.warn('[dispose]', error); }
  }
  current = { page, params, module: null };

  nav.querySelectorAll('[data-page]').forEach((link) => {
    link.classList.toggle('active', link.dataset.page === page);
  });
  sidebar.classList.remove('open');
  window.scrollTo({ top: 0 });

  let module;
  try {
    module = await PAGES[page].load();
  } catch (error) {
    view.innerHTML = `<div class="card"><div class="empty">${icon('alert')}<strong>页面模块加载失败</strong><div>${errorMessage(error)}</div></div></div>`;
    hydrateIcons(view);
    return;
  }
  if (id !== token) return;
  current.module = module;

  titleEl.textContent = module.meta?.title || '总览';
  subtitleEl.textContent = module.meta?.subtitle || '';
  document.title = `${module.meta?.title || '总览'} · 快递中转网络调度中心`;

  view.innerHTML = '';
  try {
    await module.render(view, params);
  } catch (error) {
    console.error(error);
    view.innerHTML = `<div class="card"><div class="empty">${icon('alert')}<strong>页面渲染失败</strong><div>${errorMessage(error)}</div></div>
      <div style="text-align:center;padding-bottom:26px"><button class="btn ghost sm" onclick="location.reload()">${icon('refresh')}重新加载</button></div></div>`;
    hydrateIcons(view);
  }

  refreshShell();
}

async function refreshShell() {
  try {
    const overview = await api.overview();
    shellInfo = overview;
    tickEl.textContent = overview.meta.tick;
    footStatus.textContent = `${overview.stats.stations} 站点 · ${overview.stats.roads} 线路 · ${overview.parcels.total} 包裹`;
    footVersion.textContent = 'v1.0 · r' + (overview.meta.version ?? 1);
  } catch (error) {
    footStatus.textContent = '服务未连接';
  }
}

const refreshShellDebounced = debounce(refreshShell, 600);
document.addEventListener('data-changed', refreshShellDebounced);

document.getElementById('menu-btn').addEventListener('click', () => {
  sidebar.classList.toggle('open');
});

view.addEventListener('click', (event) => {
  if (event.target.closest('a[href^="#/"]') && window.innerWidth <= 960) sidebar.classList.remove('open');
});

document.getElementById('btn-export').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = api.exportUrl;
  link.download = `express-network-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  toast('已导出当前网络快照', 'ok');
});

document.getElementById('btn-reset').addEventListener('click', async () => {
  const ok = await confirmDialog({
    title: '复原为初始数据',
    message: '将清空当前所有站点、线路、包裹的修改，并重置模拟轮次。此操作不可撤销。',
    confirmText: '确认复原',
    danger: true,
  });
  if (!ok) return;
  try {
    await api.resetAll();
    toast('已恢复到种子数据', 'ok');
    current = null;
    await navigate();
    refreshShell();
  } catch (error) {
    toast(errorMessage(error), 'error');
  }
});

window.addEventListener('hashchange', navigate);
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    sidebar.classList.remove('open');
    document.querySelector('.drawer-mask')?.click();
    document.querySelector('.overlay')?.dispatchEvent(new MouseEvent('mousedown'));
  }
});

hydrateIcons(document);
if (!location.hash) location.hash = '#/overview';
navigate();
refreshShell();
