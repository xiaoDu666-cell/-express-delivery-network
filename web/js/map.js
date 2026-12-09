/** SVG 网络地图：力导向重排、缩放拖拽、节点选中、路径高亮 */
const NS = 'http://www.w3.org/2000/svg';

const el = (tag, attrs = {}) => {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== null && value !== undefined) node.setAttribute(key, String(value));
  }
  return node;
};

export class NetworkMap {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options;
    this.nodes = [];
    this.edges = [];
    this.positions = new Map();
    this.view = { x: 0, y: 0, k: 1 };
    this.selectedId = null;
    this.highlightPath = [];
    this.highlightLegs = [];
    this.showLabels = true;
    this.edgeEls = new Map();
    this.dragState = null;
    this.moved = false;

    // 注入强优先级的样式，避免被 light.css 等覆盖
    if (!document.getElementById('svg-map-style')) {
      const style = document.createElement('style');
      style.id = 'svg-map-style';
      style.innerHTML = `
        .map-svg .gnode text { 
          font-size: 13px !important; 
          font-weight: 600 !important; 
          stroke-width: 4px !important;
        }
        .map-svg .gnode.l1 text { 
          font-size: 15px !important; 
          font-weight: 700 !important; 
        }
        .map-svg .g-edge { 
          stroke-width: 2.2px !important; 
        }
        .map-svg .glabel text {
          font-size: 10px !important;
          font-weight: 600 !important;
        }
      `;
      document.head.appendChild(style);
    }
    // 不使用 viewBox：SVG 用户坐标 = CSS 像素，节点半径/字号/线宽都按 CSS 设计值渲染
    this.svg = el('svg', { class: 'map-svg', width: '100%', height: '100%' });
    this.svg.innerHTML = `
      <defs>
        <linearGradient id="routeGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#0f5c4d"/><stop offset="1" stop-color="#9c7a45"/>
        </linearGradient>
        <radialGradient id="nodeGlow"><stop offset="0" stop-color="#0f5c4d" stop-opacity="0.3"/><stop offset="1" stop-color="#0f5c4d" stop-opacity="0"/></radialGradient>
      </defs>
      <g class="world">
        <g class="layer-edges"></g>
        <g class="layer-labels"></g>
        <g class="layer-nodes"></g>
      </g>`;
    this.world = this.svg.querySelector('.world');
    this.layerEdges = this.svg.querySelector('.layer-edges');
    this.layerLabels = this.svg.querySelector('.layer-labels');
    this.layerNodes = this.svg.querySelector('.layer-nodes');

    container.appendChild(this.svg);
    this.bindEvents();
  }

  /* ----------------------------- 数据 ----------------------------- */
  setData({ nodes = [], edges = [] }) {
    this.nodes = nodes;
    this.edges = edges;
    for (const node of nodes) {
      const hasLocal = this.positions.has(node.id);
      if (!hasLocal || (typeof node.x === 'number' && !this.dragState)) {
        this.positions.set(node.id, {
          x: typeof node.x === 'number' ? node.x : 200 + Math.random() * 600,
          y: typeof node.y === 'number' ? node.y : 120 + Math.random() * 440,
        });
      }
    }
    for (const id of Array.from(this.positions.keys())) {
      if (!nodes.some((n) => n.id === id)) this.positions.delete(id);
    }
    this.render();
  }

  setHighlight(path = [], legs = []) {
    this.highlightPath = path.map(Number);
    this.highlightLegs = legs.map(String);
    this.applyHighlight();
  }

  setSelected(id) {
    this.selectedId = id;
    this.svg.querySelectorAll('.gnode').forEach((g) => {
      g.classList.toggle('selected', Number(g.dataset.id) === Number(id));
    });
  }

  setLabelsVisible(visible) {
    this.showLabels = visible;
    this.render();
  }

  /* ----------------------------- 渲染 ----------------------------- */
  render() {
    const fragEdges = document.createDocumentFragment();
    const fragLabels = document.createDocumentFragment();
    const fragNodes = document.createDocumentFragment();
    this.edgeEls.clear();

    const pos = (id) => this.positions.get(id) || { x: 0, y: 0 };

    for (const edge of this.edges) {
      const a = pos(edge.from);
      const b = pos(edge.to);
      const line = el('line', {
        class: `g-edge${edge.status === 'fault' ? ' fault' : ''}`,
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      });
      const hit = el('line', {
        class: 'g-edge-hit',
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        'data-key': edge.key,
      });
      fragEdges.append(line, hit);
      this.edgeEls.set(edge.key, { line, hit, label: null, edge });
    }

    for (const edge of this.edges) {
      const a = pos(edge.from);
      const b = pos(edge.to);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const text = String(edge.weight);
      const width = 13 + text.length * 5.4;
      const label = el('g', {
        class: `glabel${edge.status === 'fault' ? ' fault' : ''}`,
        transform: `translate(${midX}, ${midY})`,
        'data-key': edge.key,
        opacity: this.showLabels && this.view.k > 0.55 ? 0.95 : 0,
      });
      label.append(
        el('rect', { x: -width / 2, y: -7, width, height: 14, rx: 4 }),
        (() => { const t = el('text', { 'text-anchor': 'middle', y: 3, 'font-size': 8.4 }); t.textContent = text; return t; })(),
      );
      fragLabels.appendChild(label);
      const record = this.edgeEls.get(edge.key);
      if (record) record.label = label;
    }

    const maxQueue = Math.max(1, ...this.nodes.map((n) => n.queueLength || 0));
    for (const node of this.nodes) {
      const p = pos(node.id);
      const level = node.level || 3;
      const radius = level === 1 ? 11 : level === 2 ? 8.6 : 6.8;
      const g = el('g', {
        class: `gnode l${level}`,
        transform: `translate(${p.x}, ${p.y})`,
        'data-id': node.id,
      });
      g.append(el('circle', { class: 'node-halo', r: radius + 7 }));
      g.append(el('circle', { class: 'node-core', r: radius }));
      const label = el('text', { y: radius + 13.5 });
      // 拼接编号和名字
      label.textContent = `${node.name} (${String(node.id).padStart(2, '0')})`;
      g.append(label);
      if (node.queueLength > 0) {
        const badge = el('g', { transform: `translate(${radius + 1}, ${-radius - 3})` });
        badge.append(el('circle', { class: 'node-badge', r: node.queueLength > 9 ? 6.6 : 5.8 }));
        const t = el('text', { class: 'node-badge-text', y: 2.6 });
        t.textContent = node.queueLength > 9 ? '9+' : String(node.queueLength);
        badge.append(t);
        g.append(badge);
      }
      fragNodes.appendChild(g);
    }

    this.layerEdges.replaceChildren(fragEdges);
    this.layerLabels.replaceChildren(fragLabels);
    this.layerNodes.replaceChildren(fragNodes);
    this.applyHighlight();
    if (this.selectedId != null) this.setSelected(this.selectedId);
    void maxQueue;
  }

  applyHighlight() {
    const hasPath = this.highlightPath.length > 1;
    const nodeSet = new Set(this.highlightPath);
    const legSet = new Set(this.highlightLegs);
    this.svg.querySelectorAll('.gnode').forEach((g) => {
      const id = Number(g.dataset.id);
      g.classList.toggle('on-route', hasPath && nodeSet.has(id));
    });
    for (const [key, record] of this.edgeEls) {
      const hot = hasPath && legSet.has(key);
      record.line.classList.toggle('highlight', hot);
      record.line.classList.toggle('dimmed', hasPath && !hot);
      if (record.label) record.label.classList.toggle('hot', hot);
    }
  }

  /* ----------------------------- 交互 ----------------------------- */
  applyView() {
    this.world.setAttribute('transform', `translate(${this.view.x}, ${this.view.y}) scale(${this.view.k})`);
    const visible = this.showLabels && this.view.k > 0.55;
    this.svg.querySelectorAll('.glabel').forEach((label) => label.setAttribute('opacity', visible ? 0.95 : 0));
  }

  toWorld(clientX, clientY) {
    const rect = this.svg.getBoundingClientRect();
    const x = (clientX - rect.left - this.view.x) / this.view.k;
    const y = (clientY - rect.top - this.view.y) / this.view.k;
    return { x, y };
  }

  bindEvents() {
    this.svg.addEventListener('wheel', (event) => {
      event.preventDefault();
      const rect = this.svg.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const factor = Math.exp(-event.deltaY * 0.0015);
      const next = Math.min(3.6, Math.max(0.35, this.view.k * factor));
      const ratio = next / this.view.k;
      this.view.x = px - (px - this.view.x) * ratio;
      this.view.y = py - (py - this.view.y) * ratio;
      this.view.k = next;
      this.applyView();
    }, { passive: false });

    this.svg.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const nodeEl = event.target.closest('.gnode');
      const edgeEl = event.target.closest('.g-edge-hit');
      if (nodeEl) {
        const id = Number(nodeEl.dataset.id);
        const node = this.nodes.find((n) => n.id === id);
        const p = this.positions.get(id);
        this.dragState = { type: 'node', id, startX: event.clientX, startY: event.clientY, ox: p.x, oy: p.y, moved: false };
        this.svg.setPointerCapture(event.pointerId);
        this.moved = false;
        return;
      }
      if (edgeEl) return;
      this.dragState = { type: 'pan', startX: event.clientX, startY: event.clientY, ox: this.view.x, oy: this.view.y };
      this.svg.classList.add('dragging');
      this.svg.setPointerCapture(event.pointerId);
    });

    this.svg.addEventListener('pointermove', (event) => {
      const state = this.dragState;
      if (!state) return;
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) state.moved = true;
      if (state.type === 'pan') {
        this.view.x = state.ox + dx;
        this.view.y = state.oy + dy;
        this.applyView();
      } else if (state.type === 'node') {
        if (!state.moved) return;
        const p = this.positions.get(state.id);
        p.x = state.ox + dx / this.view.k;
        p.y = state.oy + dy / this.view.k;
        this.updateNodePosition(state.id);
      }
    });

    const finish = (event) => {
      const state = this.dragState;
      this.dragState = null;
      this.svg.classList.remove('dragging');
      if (!state) return;
      if (state.type === 'node') {
        if (state.moved) {
          const p = this.positions.get(state.id);
          this.options.onNodeMove?.(state.id, Math.round(p.x), Math.round(p.y));
        } else {
          this.options.onNodeSelect?.(state.id);
        }
      }
      if (this.svg.hasPointerCapture?.(event.pointerId)) this.svg.releasePointerCapture(event.pointerId);
    };
    this.svg.addEventListener('pointerup', finish);
    this.svg.addEventListener('pointercancel', finish);

    this.svg.addEventListener('click', (event) => {
      const edgeEl = event.target.closest('.g-edge-hit');
      if (edgeEl) {
        this.options.onEdgeSelect?.(edgeEl.dataset.key);
        return;
      }
      if (!event.target.closest('.gnode')) this.options.onBlankClick?.();
    });

    this.svg.addEventListener('dblclick', (event) => {
      if (!event.target.closest('.gnode')) this.fit();
    });

    this.resizeObserver = new ResizeObserver(() => this.applyView());
    this.resizeObserver.observe(this.container);
  }

  updateNodePosition(id) {
    const p = this.positions.get(id);
    const nodeEl = this.svg.querySelector(`.gnode[data-id="${id}"]`);
    if (nodeEl && p) nodeEl.setAttribute('transform', `translate(${p.x}, ${p.y})`);
    for (const [key, record] of this.edgeEls) {
      if (record.edge.from !== id && record.edge.to !== id) continue;
      const a = this.positions.get(record.edge.from);
      const b = this.positions.get(record.edge.to);
      if (!a || !b) continue;
      for (const target of [record.line, record.hit]) {
        target.setAttribute('x1', a.x); target.setAttribute('y1', a.y);
        target.setAttribute('x2', b.x); target.setAttribute('y2', b.y);
      }
      if (record.label) record.label.setAttribute('transform', `translate(${(a.x + b.x) / 2}, ${(a.y + b.y) / 2})`);
    }
  }

  /* ----------------------------- 视图控制 ----------------------------- */
  fit(padding = 70) {
    if (!this.nodes.length) return;
    const rect = this.container.getBoundingClientRect();
    const width = rect.width || 800;
    const height = rect.height || 600;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const node of this.nodes) {
      const p = this.positions.get(node.id);
      if (!p) continue;
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    if (!Number.isFinite(minX)) return;
    const bw = Math.max(maxX - minX, 120);
    const bh = Math.max(maxY - minY, 120);
    const k = Math.min((width - padding * 2) / bw, (height - padding * 2) / bh, 1.6);
    this.view.k = Math.max(0.35, k);
    this.view.x = width / 2 - ((minX + maxX) / 2) * this.view.k;
    this.view.y = height / 2 - ((minY + maxY) / 2) * this.view.k;
    this.applyView();
  }

  zoomBy(factor) {
    const rect = this.container.getBoundingClientRect();
    const cx = (rect.width || 800) / 2;
    const cy = (rect.height || 600) / 2;
    const next = Math.min(3.6, Math.max(0.35, this.view.k * factor));
    const ratio = next / this.view.k;
    this.view.x = cx - (cx - this.view.x) * ratio;
    this.view.y = cy - (cy - this.view.y) * ratio;
    this.view.k = next;
    this.applyView();
  }

  focusNode(id) {
    const p = this.positions.get(id);
    if (!p) return;
    const rect = this.container.getBoundingClientRect();
    this.view.k = Math.max(this.view.k, 1.15);
    this.view.x = (rect.width || 800) / 2 - p.x * this.view.k;
    this.view.y = (rect.height || 600) / 2 - p.y * this.view.k;
    this.applyView();
  }

  /** 力导向重排：斥力 + 弹簧 + 向心，输出 1000x700 世界坐标 */
  relayout(width = 1000, height = 700) {
    const nodes = this.nodes;
    if (!nodes.length) return;
    const pos = nodes.map((n) => {
      const p = this.positions.get(n.id) || { x: width / 2, y: height / 2 };
      return { id: n.id, x: p.x, y: p.y };
    });
    const index = new Map(pos.map((p, i) => [p.id, i]));
    const links = this.edges
      .map((e) => ({ a: index.get(e.from), b: index.get(e.to), w: e.weight || 100 }))
      .filter((l) => l.a !== undefined && l.b !== undefined);

    const area = width * height;
    const ideal = Math.sqrt(area / nodes.length) * 0.72;
    const iterations = 320;
    for (let step = 0; step < iterations; step += 1) {
      const temperature = 1 - step / iterations;
      const fx = new Array(pos.length).fill(0);
      const fy = new Array(pos.length).fill(0);

      for (let i = 0; i < pos.length; i += 1) {
        for (let j = i + 1; j < pos.length; j += 1) {
          let dx = pos[i].x - pos[j].x;
          let dy = pos[i].y - pos[j].y;
          let dist2 = dx * dx + dy * dy;
          if (dist2 < 1) { dx = (Math.random() - 0.5) * 2; dy = (Math.random() - 0.5) * 2; dist2 = 4; }
          const dist = Math.sqrt(dist2);
          const force = (ideal * ideal) / dist2;
          fx[i] += (dx / dist) * force; fy[i] += (dy / dist) * force;
          fx[j] -= (dx / dist) * force; fy[j] -= (dy / dist) * force;
        }
      }

      for (const link of links) {
        const a = pos[link.a];
        const b = pos[link.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const rest = ideal * (0.55 + Math.min(link.w, 700) / 1400);
        const force = (dist - rest) * 0.055;
        const ux = dx / dist; const uy = dy / dist;
        fx[link.a] += ux * force; fy[link.a] += uy * force;
        fx[link.b] -= ux * force; fy[link.b] -= uy * force;
      }

      for (let i = 0; i < pos.length; i += 1) {
        fx[i] += (width / 2 - pos[i].x) * 0.012;
        fy[i] += (height / 2 - pos[i].y) * 0.012;
        const limit = 18 * temperature + 1.5;
        const mag = Math.hypot(fx[i], fy[i]) || 1;
        const scale = Math.min(mag, limit) / mag;
        pos[i].x = Math.min(width - 40, Math.max(40, pos[i].x + fx[i] * scale));
        pos[i].y = Math.min(height - 40, Math.max(40, pos[i].y + fy[i] * scale));
      }
    }
    for (const p of pos) this.positions.set(p.id, { x: Math.round(p.x), y: Math.round(p.y) });
    this.render();
    this.fit();
  }

  destroy() {
    this.resizeObserver?.disconnect();
    this.svg.remove();
  }
}
