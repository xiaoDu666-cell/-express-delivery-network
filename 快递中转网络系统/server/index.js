import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NetworkService } from './services/networkService.js';
import { loadState, saveState } from './services/persistence.js';
import { runBenchmark } from './services/benchmark.js';
import { runTestSuite } from './services/testSuite.js';
import { AppError } from './core/AppError.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WEB_ROOT = path.join(ROOT, 'web');
const STATE_FILE = path.join(ROOT, 'data', 'state.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

const saved = loadState(STATE_FILE);
const service = new NetworkService(saved);
let saveTimer = null;

function scheduleSave() {
  if (!service.dirty) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      saveState(STATE_FILE, service.toSnapshot());
      service.markClean();
    } catch (error) {
      console.error('[persist] 保存失败：', error.message);
    }
  }, 250);
}

function flushSave() {
  if (!service.dirty) return;
  try {
    saveState(STATE_FILE, service.toSnapshot());
    service.markClean();
  } catch (error) {
    console.error('[persist] 保存失败：', error.message);
  }
}

function sendJSON(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function ok(res, data, extra = {}) {
  sendJSON(res, 200, { ok: true, data, ...extra });
}

function fail(res, error) {
  const status = error instanceof AppError ? error.status : 500;
  if (!(error instanceof AppError)) console.error('[api] 未处理异常：', error);
  sendJSON(res, status, {
    ok: false,
    error: {
      code: error.code || 'INTERNAL_ERROR',
      message: error.message || '服务器内部错误',
      details: error.details || {},
    },
  });
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) {
        reject(new AppError('BODY_TOO_LARGE', '请求体过大', 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text.trim() ? JSON.parse(text) : {});
      } catch {
        reject(new AppError('INVALID_JSON', '请求体不是合法的 JSON', 400));
      }
    });
    req.on('error', reject);
  });
}

function toBool(value, fallback = true) {
  if (value === undefined || value === null || value === '') return fallback;
  return !(value === 'false' || value === '0' || value === false);
}

/** REST 路由表 */
async function handleApi(req, res, url) {
  const segments = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const resource = segments[1];
  const id = segments[2] ? decodeURIComponent(segments[2]) : null;
  const action = segments[3] || null;
  const method = req.method;
  const query = url.searchParams;

  if (resource === 'health') return ok(res, { status: 'up', time: new Date().toISOString() });

  if (resource === 'overview' && method === 'GET') return ok(res, service.overview());
  if (resource === 'graph' && method === 'GET') return ok(res, service.graphData());
  if (resource === 'log' && method === 'GET') return ok(res, service.meta.log);

  if (resource === 'stations') {
    if (!id) {
      if (method === 'GET') return ok(res, service.listStations());
      if (method === 'POST') return ok(res, service.createStation(await readBody(req)));
    } else if (!action) {
      if (method === 'GET') return ok(res, service.stationDetail(Number(id)));
      if (method === 'PATCH' || method === 'PUT') return ok(res, service.updateStation(Number(id), await readBody(req)));
      if (method === 'DELETE') return ok(res, service.deleteStation(Number(id)));
    } else if (action === 'dispatch' && method === 'POST') {
      const body = await readBody(req);
      return ok(res, service.dispatchStation(Number(id), body.capacity));
    }
  }

  if (resource === 'roads') {
    if (!id) {
      if (method === 'GET') return ok(res, service.listRoads());
      if (method === 'POST') return ok(res, service.createRoad(await readBody(req)));
    } else {
      if (method === 'PATCH' || method === 'PUT') return ok(res, service.updateRoad(id, await readBody(req)));
      if (method === 'DELETE') return ok(res, service.deleteRoad(id));
    }
  }

  if (resource === 'parcels') {
    if (!id) {
      if (method === 'GET') return ok(res, service.listParcels());
      if (method === 'POST') return ok(res, service.createParcel(await readBody(req)));
    } else if (!action) {
      if (method === 'GET') return ok(res, service.parcelDetail(Number(id)));
      if (method === 'DELETE') return ok(res, service.deleteParcel(Number(id)));
    } else if (action === 'pickup' && method === 'POST') {
      return ok(res, service.pickupParcel(Number(id)));
    }
  }

  if (resource === 'route' && method === 'GET') {
    return ok(
      res,
      service.queryRoute(Number(query.get('from')), Number(query.get('to')), {
        mode: query.get('mode') || 'distance',
        skipFault: toBool(query.get('skipFault'), true),
      }),
    );
  }
  if (resource === 'reachability' && method === 'GET') {
    return ok(res, service.reachability(Number(query.get('from'))));
  }
  if (resource === 'load-rank' && method === 'GET') return ok(res, service.loadRank());
  if (resource === 'abnormal' && method === 'GET') return ok(res, service.abnormalParcels());
  if (resource === 'mst' && method === 'GET') return ok(res, service.minimumSpanningTree());
  if (resource === 'structures' && method === 'GET') return ok(res, service.structureStats());

  if (resource === 'simulate') {
    if (id === 'step' && method === 'POST') return ok(res, service.simulateStep(await readBody(req)));
    if (id === 'reset' && method === 'POST') return ok(res, service.resetSimulation());
  }

  if (resource === 'benchmark' && method === 'POST') {
    const body = await readBody(req);
    return ok(res, runBenchmark(body));
  }

  if (resource === 'tests' && method === 'POST' && id === 'run') {
    return ok(res, runTestSuite());
  }

  if (resource === 'reset' && method === 'POST') {
    const result = service.reset();
    scheduleSave();
    return ok(res, result);
  }

  if (resource === 'export' && method === 'GET') {
    const body = JSON.stringify(service.toSnapshot(), null, 2);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="express-network-export.json"',
      'Content-Length': Buffer.byteLength(body),
    });
    return res.end(body);
  }

  throw new AppError('NOT_FOUND', `接口 ${req.method} ${url.pathname} 不存在`, 404);
}

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  const filePath = path.join(WEB_ROOT, path.normalize(pathname).replace(/^([.][.][/\\])+/, ''));
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(WEB_ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.stat(resolved, (error, stat) => {
    if (error || !stat.isFile()) {
      // 前端使用 hash 路由，未知路径回退到 index.html
      if (!path.extname(pathname)) {
        const indexFile = path.join(WEB_ROOT, 'index.html');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return fs.createReadStream(indexFile).pipe(res);
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(resolved).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(resolved).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const started = performance.now();
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      return res.end();
    }
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      scheduleSave();
      const ms = (performance.now() - started).toFixed(1);
      if (!url.pathname.startsWith('/api/health')) {
        console.log(`${req.method} ${url.pathname} ${res.statusCode} ${ms}ms`);
      }
      return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    fail(res, error);
  }
});

const basePort = Number(process.env.PORT) || 4580;
let attempt = 0;

function listen(port) {
  server.listen(port, '127.0.0.1', () => {
    console.log('');
    console.log('  快递中转网络与配送路线 · 调度中心');
    console.log('  --------------------------------------------------');
    console.log(`  已启动:  http://127.0.0.1:${port}`);
    console.log(`  状态文件: ${path.relative(ROOT, STATE_FILE)}`);
    console.log('  按 Ctrl+C 停止服务');
    console.log('');
  });
}

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && attempt < 12) {
    attempt += 1;
    console.warn(`端口 ${basePort + attempt - 1} 已被占用，尝试 ${basePort + attempt} ...`);
    setTimeout(() => listen(basePort + attempt), 120);
  } else {
    console.error('服务启动失败：', error.message);
    process.exit(1);
  }
});

listen(basePort + attempt);

function shutdown() {
  flushSave();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 800);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
