import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = 'C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\shots';
const BASE = 'http://127.0.0.1:4580';
mkdirSync(OUT, { recursive: true });

const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--remote-debugging-port=9224',
  '--user-data-dir=C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\edge-flow',
  '--window-size=1500,1000', 'about:blank'], { stdio: 'ignore' });

async function target() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
      const p = list.find((t) => t.type === 'page');
      if (p) return p;
    } catch {}
    await sleep(250);
  }
  throw new Error('no target');
}
const page = await target();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const errors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('CONSOLE ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
};
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });

async function go(route) {
  await send('Page.navigate', { url: BASE + '/#/' + route });
  for (let i = 0; i < 50; i += 1) {
    await sleep(250);
    const kids = await evaluate("document.getElementById('view')?.children.length||0");
    if (kids > 0) break;
  }
  await sleep(600);
}
const EXPAND = "document.querySelectorAll('.view, .main, .app, body, html').forEach((el) => { el.style.setProperty('height','auto','important'); el.style.setProperty('overflow','visible','important'); }); true;";
async function shot(name, full = true) {
  if (full) {
    await evaluate(EXPAND);
    await sleep(300);
    const h = JSON.parse(await evaluate('JSON.stringify({h: document.documentElement.scrollHeight})')).h;
    await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: Math.min(Math.max(h + 20, 1000), 6000), deviceScaleFactor: 1, mobile: false });
    await sleep(500);
  }
  const shotData = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(OUT + '\\' + name + '.png', Buffer.from(shotData.data, 'base64'));
  console.log('shot', name);
  await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
}
async function poll(expr, timeout = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(expr)) return true;
    await sleep(300);
  }
  return false;
}

// 1) route planning with real result
await go('route');
await evaluate(`(() => {
  const f = document.querySelector('#route-from'), t = document.querySelector('#route-to');
  f.value = '1'; t.value = '16';
  f.dispatchEvent(new Event('change', { bubbles: true }));
  t.dispatchEvent(new Event('change', { bubbles: true }));
  document.querySelector('#btn-plan').click();
  return true;
})()`);
await poll("!!document.querySelector('.path-chain')");
await sleep(700);
await shot('route-result');

// 2) benchmark run
await go('benchmark');
await evaluate("document.querySelector('#btn-run').click(); true");
const ok = await poll("!!document.querySelector('.bench-chart')", 120000);
console.log('bench chart ready:', ok);
await sleep(600);
await shot('benchmark-result');

// 3) map node detail
await go('map');
await poll("document.querySelectorAll('.gnode').length > 20");
await evaluate(`(() => {
  const node = document.querySelector('.gnode[data-id="1"] .node-core');
  const r = node.getBoundingClientRect();
  const opts = { bubbles: true, pointerId: 1, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
  try { node.dispatchEvent(new PointerEvent('pointerdown', opts)); } catch (e) {}
  try { node.dispatchEvent(new PointerEvent('pointerup', opts)); } catch (e) {}
  return true;
})()`);
await sleep(900);
await shot('map-detail', false);

// 4) simulation two steps
await go('simulate');
await evaluate("document.querySelector('#btn-step').click(); true");
await sleep(1500);
await evaluate("document.querySelector('#btn-step').click(); true");
await sleep(1500);
await shot('simulate-step');

// 5) parcel drawer
await go('parcels');
await evaluate("document.querySelector('[data-detail]').click(); true");
await sleep(900);
await shot('parcel-detail', false);

writeFileSync(OUT + '\\flow-errors.json', JSON.stringify([...new Set(errors)], null, 2));
console.log('errors:', JSON.stringify([...new Set(errors)]));
ws.close(); child.kill();
