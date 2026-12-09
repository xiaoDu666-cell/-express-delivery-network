/** 基础 UI：图标、提示、弹窗、抽屉、确认框 */
import { esc } from './utils.js';

const ICONS = {
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/>',
  network: '<circle cx="12" cy="4.5" r="2.2"/><circle cx="4.6" cy="18.5" r="2.2"/><circle cx="19.4" cy="18.5" r="2.2"/><path d="M12 6.7 5.9 16.4M12 6.7l6.1 9.7M6.8 18.5h10.4"/>',
  route: '<circle cx="5.5" cy="18.5" r="2.3"/><circle cx="18.5" cy="5.5" r="2.3"/><path d="M5.5 16.2V9.4a3 3 0 0 1 3-3h4.2"/><path d="m15.6 4 2.9 1.5L15.6 7"/>',
  package: '<path d="M12 2.8 20 7v10l-8 4.2L4 17V7l8-4.2Z"/><path d="M4 7l8 4.2L20 7M12 11.2v10"/><path d="m8 4.9 8 4.1"/>',
  play: '<path d="M7.5 4.6 19 12 7.5 19.4V4.6Z"/>',
  pause: '<path d="M9 4.5v15M15 4.5v15"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.2 2.7 2.8L16.2 9"/>',
  book: '<path d="M4 4.5h6a3 3 0 0 1 3 3V21a2.4 2.4 0 0 0-2.4-2.4H4V4.5Z"/><path d="M20 4.5h-4.6A3 3 0 0 0 13 7.5V21a2.4 2.4 0 0 1 2.4-2.4H20V4.5Z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.2V12l3.4 2"/>',
  download: '<path d="M12 3.5v11M7.6 10.4 12 14.8l4.4-4.4"/><path d="M4 17.5v1.6A2.4 2.4 0 0 0 6.4 21.5h11.2A2.4 2.4 0 0 0 20 19.1v-1.6"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.4"/><path d="m15.6 15.6 4.4 4.4"/>',
  trash: '<path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.9 12.2A2 2 0 0 0 9.4 21h5.2a2 2 0 0 0 2-1.8L17.5 7"/><path d="M10 11v6M14 11v6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  alert: '<path d="M12 3.8 21 19.4H3L12 3.8Z"/><path d="M12 9.5v4.6M12 17.2v.2"/>',
  'arrow-right': '<path d="M4 12h15M13.5 6.5 19.5 12l-6 5.5"/>',
  link: '<path d="M10.5 13.5a4.2 4.2 0 0 0 6 0l2.6-2.6a4.2 4.2 0 0 0-6-6l-1.6 1.6"/><path d="M13.5 10.5a4.2 4.2 0 0 0-6 0L4.9 13a4.2 4.2 0 0 0 6 6l1.6-1.6"/>',
  step: '<path d="M5 4.5 15 12 5 19.5v-15Z"/><path d="M19 4.5v15"/>',
  'zoom-in': '<circle cx="10.8" cy="10.8" r="6.4"/><path d="m15.6 15.6 4.4 4.4M8.4 10.8h4.8M10.8 8.4v4.8"/>',
  'zoom-out': '<circle cx="10.8" cy="10.8" r="6.4"/><path d="m15.6 15.6 4.4 4.4M8.4 10.8h4.8"/>',
  maximize: '<path d="M8.5 3.5h-5v5M15.5 3.5h5v5M20.5 15.5v5h-5M8.5 20.5h-5v-5"/>',
  edit: '<path d="M4 20h4.2L20 8.2a2.3 2.3 0 0 0-3.2-3.2L5 16.8V20Z"/><path d="m15.4 6.6 2 2"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.4M12 7.8v.2"/>',
  zap: '<path d="M13.2 2.5 5 13.4h6L10.8 21.5 19 10.6h-6l.2-8.1Z"/>',
  truck: '<path d="M2.5 5.5h10.8v10.8H2.5zM13.3 9h4l3.2 3.3v4H13.3z"/><circle cx="6.6" cy="18.4" r="1.9"/><circle cx="17.4" cy="18.4" r="1.9"/>',
  activity: '<path d="M2.5 12h4.2l2.5-7 4.2 14 2.6-7h5.5"/>',
  database: '<ellipse cx="12" cy="5.6" rx="7.6" ry="3"/><path d="M4.4 5.6v12.8c0 1.7 3.4 3 7.6 3s7.6-1.3 7.6-3V5.6"/><path d="M4.4 12c0 1.7 3.4 3 7.6 3s7.6-1.3 7.6-3"/>',
  layers: '<path d="m12 3 8.4 4.5L12 12 3.6 7.5 12 3Z"/><path d="m4.5 12.2 7.5 4 7.5-4M4.5 16.7l7.5 4 7.5-4"/>',
  'map-pin': '<path d="M12 21.2S5 14.8 5 9.8a7 7 0 0 1 14 0c0 5-7 11.4-7 11.4Z"/><circle cx="12" cy="9.7" r="2.6"/>',
  filter: '<path d="M3.5 5h17l-6.6 7.8v6.2L10 17v-4.2L3.5 5Z"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18.5 14v5.4a1.6 1.6 0 0 1-1.6 1.6H4.6A1.6 1.6 0 0 1 3 19.4V7.1a1.6 1.6 0 0 1 1.6-1.6H10"/>',
  'chevron-right': '<path d="m9 5 7 7-7 7"/>',
  target: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r="1"/>',
  shield: '<path d="M12 2.8 20 6v6.2c0 4.6-3.3 7.8-8 9-4.7-1.2-8-4.4-8-9V6l8-3.2Z"/><path d="m8.6 12 2.4 2.4 4.4-4.6"/>',
  users: '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20c.4-3.4 2.9-5.4 6.2-5.4s5.8 2 6.2 5.4"/><path d="M16 4.8a3.4 3.4 0 0 1 0 6.4M17.6 14.7c2.2.6 3.6 2.3 3.9 5.1"/>',
  'file-text': '<path d="M6 2.8h7.2L19 8.6v12.6H6V2.8Z"/><path d="M13 3v6h6M9 12.6h6M9 16.4h6"/>',
  'arrow-left': '<path d="M20 12H5M10.5 6.5 4.5 12l6 5.5"/>',
  save: '<path d="M5 3.5h11L20.5 8v12.5h-15V3.5Z"/><path d="M8 3.5v5h7v-5M8 20.5v-6h8v6"/>',
  radio: '<circle cx="12" cy="12" r="2.4"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
  printer: '<path d="M7 8.5V3.5h10v5"/><rect x="4" y="8.5" width="16" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/>',
};

export function icon(name, cls = '') {
  const path = ICONS[name] || ICONS.info;
  return `<span class="ico ${cls}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg></span>`;
}

/** 把页面上的 <i data-icon="xx"> 统一替换为 svg */
export function hydrateIcons(scope = document) {
  scope.querySelectorAll('[data-icon]').forEach((el) => {
    const name = el.dataset.icon;
    const path = ICONS[name] || ICONS.info;
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  });
}

const TOAST_ICON = { ok: 'check', error: 'alert', info: 'info', warn: 'alert' };

export function toast(message, type = 'info', timeout = 3200) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(TOAST_ICON[type] || 'info')}<span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  }, timeout);
}

function lockScroll(lock) {
  document.body.style.overflow = lock ? 'hidden' : '';
}

/** 通用弹窗。返回 { el, close } */
export function openModal({ title, subtitle = '', body = '', footer = '', wide = false, onClose } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-head">
        <div class="grow"><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
        <button class="icon-btn" data-close type="button" aria-label="关闭">${icon('close')}</button>
      </div>
      <div class="modal-body">${typeof body === 'string' ? body : ''}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    </div>`;
  if (typeof body !== 'string') overlay.querySelector('.modal-body').appendChild(body);

  const close = () => {
    if (!overlay.isConnected) return;
    overlay.remove();
    lockScroll(false);
    onClose?.();
  };
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  const onKey = (e) => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); } };
  document.addEventListener('keydown', onKey);

  document.body.appendChild(overlay);
  hydrateIcons(overlay);
  lockScroll(true);
  return { el: overlay, close };
}

/** 右侧抽屉，返回 { el, close, body } */
export function openDrawer({ title, subtitle = '', body = '' } = {}) {
  const mask = document.createElement('div');
  mask.className = 'drawer-mask';
  const drawer = document.createElement('aside');
  drawer.className = 'drawer';
  drawer.innerHTML = `
    <div class="drawer-head">
      <div class="grow"><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
      <button class="icon-btn" data-close type="button" aria-label="关闭">${icon('close')}</button>
    </div>
    <div class="drawer-body">${typeof body === 'string' ? body : ''}</div>`;
  if (typeof body !== 'string') drawer.querySelector('.drawer-body').appendChild(body);

  const close = () => {
    mask.remove();
    drawer.remove();
    lockScroll(false);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  mask.addEventListener('click', close);
  drawer.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  document.addEventListener('keydown', onKey);

  document.body.append(mask, drawer);
  hydrateIcons(drawer);
  lockScroll(true);
  return { el: drawer, body: drawer.querySelector('.drawer-body'), close };
}

/** 确认对话框（Promise<boolean>） */
export function confirmDialog({ title = '确认操作', message = '', confirmText = '确认', danger = false } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      modal.close();
      resolve(value);
    };
    const modal = openModal({
      title,
      body: `<p style="font-size:12.5px;color:var(--muted);line-height:1.7">${esc(message)}</p>`,
      footer: `<button class="btn ghost" data-cancel type="button">取消</button>
               <button class="btn ${danger ? 'danger' : 'primary'}" data-ok type="button">${esc(confirmText)}</button>`,
      onClose: () => done(false),
    });
    modal.el.querySelector('[data-ok]').addEventListener('click', () => done(true));
    modal.el.querySelector('[data-cancel]').addEventListener('click', () => done(false));
    modal.el.querySelector('[data-ok]').focus();
  });
}

export function emptyState(title, text = '', ico = 'package') {
  return `<div class="empty">${icon(ico)}<strong>${esc(title)}</strong>${text ? `<div>${esc(text)}</div>` : ''}</div>`;
}

export function skeleton(height = 120) {
  return `<div class="skeleton" style="height:${height}px"></div>`;
}

/** 按钮忙碌态 */
export function setBusy(button, busy, text) {
  if (!button) return;
  if (busy) {
    button.dataset.original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span>${text ? esc(text) : ''}`;
  } else {
    button.disabled = false;
    if (button.dataset.original) button.innerHTML = button.dataset.original;
    delete button.dataset.original;
  }
}

/** 读取 form 内的字段为对象 */
export function formValues(form) {
  const values = {};
  new FormData(form).forEach((value, key) => {
    values[key] = typeof value === 'string' ? value.trim() : value;
  });
  return values;
}

export function errorMessage(error) {
  if (!error) return '未知错误';
  return error.message || String(error);
}
