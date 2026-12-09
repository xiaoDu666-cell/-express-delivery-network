import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = 'C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\shots';
const BASE = 'http://127.0.0.1:4580';
mkdirSync(OUT, { recursive: true });

const pages = process.argv.slice(2);
const routes = pages.length ? pages : ['overview', 'map', 'route', 'parcels', 'simulate', 'analytics', 'benchmark', 'tests', 'about'];

const child = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--remote-debugging-port=9222',
  '--user-data-dir=C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\edge-profile',
  '--window-size=1500,1000', 'about:blank',
], { stdio: 'ignore' });

async function target() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(250);
  }
  throw new Error('no devtools target');
}

const page = await target();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let seq = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    errors.push('EXCEPTION ' + (d.exception?.description || d.text));
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push('CONSOLE ' + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    errors.push('LOG ' + msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
  }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');

const EXPAND = `
  document.querySelectorAll('.view, .main, .app, body, html').forEach((el) => {
    el.style.setProperty('height', 'auto', 'important');
    el.style.setProperty('overflow', 'visible', 'important');
  });
  true;
`;

const report = {};
for (const route of routes) {
  errors.length = 0;
  await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/#' + '/' + route });
  await sleep(700);
  let state = '';
  for (let i = 0; i < 40; i += 1) {
    const r = await send('Runtime.evaluate', {
      expression: "JSON.stringify({kids: document.getElementById('view')?.children.length||0, skeletons: document.querySelectorAll('.skeleton').length, title: document.getElementById('page-title')?.textContent||''})",
      returnByValue: true,
    });
    state = r.result.value;
    const info = JSON.parse(state);
    if (info.kids > 0 && info.skeletons === 0) break;
    await sleep(300);
  }
  await sleep(700);
  await send('Runtime.evaluate', { expression: EXPAND });
  await sleep(400);
  const metrics = await send('Runtime.evaluate', { expression: 'JSON.stringify({h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth})', returnByValue: true });
  const { h } = JSON.parse(metrics.result.value);
  const full = Math.min(Math.max(h + 20, 1000), 5000);
  await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: full, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(OUT + '\\' + route + '.png', Buffer.from(shot.data, 'base64'));
  report[route] = { state: JSON.parse(state), height: full, errors: [...new Set(errors)] };
  console.log(route, JSON.stringify(report[route]));
}
writeFileSync(OUT + '\\report.json', JSON.stringify(report, null, 2));
ws.close();
child.kill();
