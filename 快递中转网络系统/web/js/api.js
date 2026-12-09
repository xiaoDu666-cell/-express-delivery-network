/** REST 客户端：统一错误封装 */
export class ApiError extends Error {
  constructor(message, code, status, details) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (error) {
    throw new ApiError('无法连接服务器，请确认服务已启动', 'NETWORK_ERROR', 0);
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(`服务器返回了非法响应（HTTP ${response.status}）`, 'BAD_RESPONSE', response.status);
  }
  if (!response.ok || !payload.ok) {
    const err = payload?.error || {};
    throw new ApiError(err.message || '请求失败', err.code || 'UNKNOWN', response.status, err.details);
  }
  return payload.data;
}

const get = (path) => request(path);
const post = (path, body) => request(path, { method: 'POST', body });
const patch = (path, body) => request(path, { method: 'PATCH', body });
const del = (path) => request(path, { method: 'DELETE' });

export const api = {
  overview: () => get('/overview'),
  graph: () => get('/graph'),
  stations: () => get('/stations'),
  station: (id) => get(`/stations/${id}`),
  createStation: (body) => post('/stations', body),
  updateStation: (id, body) => patch(`/stations/${id}`, body),
  deleteStation: (id) => del(`/stations/${id}`),
  dispatch: (id, capacity = 1) => post(`/stations/${id}/dispatch`, { capacity }),

  roads: () => get('/roads'),
  createRoad: (body) => post('/roads', body),
  updateRoad: (key, body) => patch(`/roads/${encodeURIComponent(key)}`, body),
  deleteRoad: (key) => del(`/roads/${encodeURIComponent(key)}`),

  parcels: () => get('/parcels'),
  parcel: (id) => get(`/parcels/${id}`),
  createParcel: (body) => post('/parcels', body),
  deleteParcel: (id) => del(`/parcels/${id}`),
  pickup: (id) => post(`/parcels/${id}/pickup`),

  route: (from, to, mode = 'distance', skipFault = true) =>
    get(`/route?from=${from}&to=${to}&mode=${mode}&skipFault=${skipFault}`),
  reachability: (from) => get(`/reachability?from=${from}`),
  loadRank: () => get('/load-rank'),
  abnormal: () => get('/abnormal'),
  mst: () => get('/mst'),
  structures: () => get('/structures'),

  simulateStep: (capacity) => post('/simulate/step', { capacity }),
  resetSimulation: () => post('/simulate/reset'),
  benchmark: (sizes) => post('/benchmark', { sizes }),
  runTests: () => post('/tests/run'),
  resetAll: () => post('/reset'),
  exportUrl: '/api/export',
};
