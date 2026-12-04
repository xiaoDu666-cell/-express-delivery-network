/** 通用工具：转义、格式化、DOM 辅助、事件总线 */

export const $ = (selector, scope = document) => scope.querySelector(selector);
export const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

/** HTML 转义，所有来自接口的文本都必须经过它 */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const fmtInt = (value) => new Intl.NumberFormat('zh-CN').format(Math.round(Number(value) || 0));

export function fmtNumber(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return Number(value).toLocaleString('zh-CN', { maximumFractionDigits: digits });
}

export function fmtKm(value) {
  if (value === null || value === undefined) return '—';
  return `${fmtInt(value)} <small>km</small>`;
}

export function fmtDuration(hours) {
  if (hours === null || hours === undefined) return '—';
  if (hours < 1) return `${Math.round(hours * 60)} 分钟`;
  if (hours < 24) return `${hours.toFixed(1)} 小时`;
  return `${(hours / 24).toFixed(1)} 天`;
}

export function fmtTime(iso, withSeconds = false) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = (n) => String(n).padStart(2, '0');
  const base = `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return withSeconds ? `${base}:${pad(date.getSeconds())}` : base;
}

export function timeAgo(iso) {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return '—';
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return `${Math.floor(diff / 86_400_000)} 天前`;
}

export const STATUS_META = {
  0: { text: '待收件', cls: 'neutral', dot: '#a89f8e' },
  1: { text: '待发运', cls: 'info', dot: '#5e7488' },
  3: { text: '已送达', cls: 'ok', dot: '#2e7d5b' },
  9: { text: '异常', cls: 'danger', dot: '#af4f5a' },
};

export function statusBadge(status) {
  const meta = STATUS_META[status] || { text: '未知', cls: 'neutral' };
  return `<span class="badge ${meta.cls}"><i class="dot"></i>${meta.text}</span>`;
}

export function levelBadge(level) {
  if (level === 1) return '<span class="badge info">一级枢纽</span>';
  if (level === 2) return '<span class="badge violet">区域转运</span>';
  return '<span class="badge neutral">末端网点</span>';
}

/** 事件总线：数据变更后通知外壳刷新 */
export function notifyChange() {
  document.dispatchEvent(new CustomEvent('data-changed'));
}

export function debounce(fn, wait = 250) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function download(url) {
  const a = document.createElement('a');
  a.href = url;
  a.download = '';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** 生成 SVG 折线路径（用于迷你图） */
export function sparkline(values, width = 100, height = 30) {
  if (!values || values.length < 2) return '';
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const step = width / (values.length - 1);
  return values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(2)},${(height - ((v - min) / range) * (height - 4) - 2).toFixed(2)}`)
    .join(' ');
}
