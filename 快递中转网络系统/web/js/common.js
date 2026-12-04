/** 页面共用的小工具 */
import { esc, fmtInt } from './utils.js';

export const LEVEL_NAME = { 1: '一级枢纽', 2: '区域转运', 3: '末端网点' };

export function stationOptions(stations, selected) {
  const list = [...stations].sort((a, b) => a.id - b.id);
  return list
    .map((s) => `<option value="${s.id}" ${Number(selected) === s.id ? 'selected' : ''}>${String(s.id).padStart(2, '0')} · ${esc(s.name)}${s.level === 1 ? '（枢纽）' : ''}</option>`)
    .join('');
}

export function stationName(stations, id) {
  const found = stations.find((s) => s.id === Number(id));
  return found ? found.name : `#${id}`;
}

export function statCard({ label, value, unit = '', foot = '', icon = 'database', tone = '' }) {
  return `<div class="card stat-card ${tone}">
    <div class="stat-top"><span class="stat-label">${esc(label)}</span><span class="stat-icon">${''}</span></div>
    <div class="stat-value">${value}${unit ? `<small>${unit}</small>` : ''}</div>
    <div class="stat-foot">${foot}</div>
  </div>`;
}

/** 把数字格式化成带千分位的字符串（页面上常用） */
export const num = (v) => fmtInt(Math.round(Number(v) || 0));

export function donutSvg(segments, size = 160, width = 16, label = '') {
  const radius = (size - width) / 2 - 2;
  const c = 2 * Math.PI * radius;
  let offset = 0;
  const circles = segments
    .filter((s) => s.value > 0)
    .map((s) => {
      const length = (s.value / Math.max(1, segments.reduce((sum, x) => sum + x.value, 0))) * c;
      const dash = `${length} ${c - length}`;
      const el = `<circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke="${s.color}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-dashoffset="${-offset}" stroke-linecap="butt"/>`;
      offset += length;
      return el;
    })
    .join('');
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke="rgba(26,38,32,0.08)" stroke-width="${width}"/>
    <g transform="rotate(-90 ${size / 2} ${size / 2})">${circles}</g>
    ${label ? `<text x="${size / 2}" y="${size / 2 + 4}" text-anchor="middle" fill="#1b2721" font-size="19" font-weight="600" font-family="Georgia, 'Songti SC', serif">${label}</text>` : ''}
  </svg>`;
}
