/** 真实在线地图：基于 Leaflet */
export class RealMap {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options;
    this.map = null;
    this.markers = new Map();
    this.edges = [];
    this.highlightLine = null;
    this.truckMarker = null;

    this.initMap();
  }

  initMap() {
    this.mapContainer = document.createElement('div');
    this.mapContainer.style.width = '100%';
    this.mapContainer.style.height = '100%';
    this.mapContainer.style.position = 'absolute';
    this.mapContainer.style.top = '0';
    this.mapContainer.style.left = '0';
    this.mapContainer.style.zIndex = '1'; 
    this.container.appendChild(this.mapContainer);

    this.map = L.map(this.mapContainer, {
      zoomControl: false, 
      attributionControl: false
    }).setView([34.0, 108.0], 4);

    L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', {
      subdomains: ['1', '2', '3', '4'],
      maxZoom: 18
    }).addTo(this.map);
    
    setTimeout(() => {
      if (this.map) this.map.invalidateSize();
    }, 300);

    // === 新增：深度定制光标样式 ===
    if (!document.getElementById('map-cursor-style')) {
      const style = document.createElement('style');
      style.id = 'map-cursor-style';
      style.innerHTML = `
        /* 1. 拖拽地图时的抓取状（覆盖 body 上的类名） */
        body.leaflet-dragging .leaflet-container,
        .leaflet-container.leaflet-dragging {
          cursor: grabbing !important;
        }
        
        /* 2. 地图空白区域的默认状态（十字准星，更适合数据大屏） */
        .leaflet-container {
          cursor: crosshair !important;
        }
        
        /* 3. 鼠标悬停在站点（圆圈）上：小手 */
        .leaflet-interactive[fill-opacity] {
          cursor: pointer !important;
        }
        
        /* 4. 鼠标悬停在线路上：标准箭头（避免误触） */
        path.leaflet-interactive:not([fill-opacity]) {
          cursor: default !important;
        }
      `;
      document.head.appendChild(style);
    }

        if (!document.getElementById('mst-line-style')) {
      const style = document.createElement('style');
      style.id = 'mst-line-style';
      style.innerHTML = `
        .mst-glow-line {
          filter: drop-shadow(0 0 4px rgba(34, 211, 238, 0.8));
        }
        .mst-grow {
          animation: drawLine 0.5s ease-out forwards;
        }
        @keyframes drawLine {
          from { opacity: 0; transform: scale(0); }
          to { opacity: 1; transform: scale(1); }
        }
      `;
      document.head.appendChild(style);
    }
    // 监听地图点击事件
    this.map.on('click', (e) => {
      // 【核心修复】：只有点击地图底图本身（而不是线或节点）时，才触发添加站点
      // e.originalEvent.target 是底图容器时，说明点在了空白处
      const isMapClick = e.originalEvent.target.classList.contains('leaflet-container') || 
                         e.originalEvent.target.classList.contains('leaflet-tile');
      
      if (isMapClick && this.options.onMapClick) {
        this.options.onMapClick(e.latlng.lat, e.latlng.lng);
      }
    });
  }

  setData({ nodes = [], edges = [] }) {
    this.edges = edges;
    
    if (this.layerGroup) {
      this.map.removeLayer(this.layerGroup);
    }
    this.layerGroup = L.layerGroup().addTo(this.map);
    this.markers.clear();

    const nodeMap = new Map();

    // 1. 画连线（放在底层）
    edges.forEach(edge => {
      const fromNode = nodes.find(n => n.id === edge.from);
      const toNode = nodes.find(n => n.id === edge.to);
      
      if (fromNode && toNode && fromNode.lat && toNode.lat) {
        const isFault = edge.status === 'fault';
        const line = L.polyline([
          [fromNode.lat, fromNode.lng],
          [toNode.lat, toNode.lng]
        ], {
          color: isFault ? '#ff4d4f' : '#bdc3c7', 
          weight: isFault ? 4 : 3,
          opacity: isFault ? 1 : 0.8,
          dashArray: isFault ? '8, 6' : null,
          interactive: true
        }).addTo(this.layerGroup);

        line.bindTooltip(`${fromNode.name} ↔ ${toNode.name} : ${edge.weight} km`);
        line.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.options.onEdgeSelect?.(edge.key);
        });
      }
    });

    // 2. 画节点（放在顶层，覆盖线的点击）
    nodes.forEach(node => {
      if (node.lat && node.lng) {
        nodeMap.set(node.id, node);
        
        let color = '#3498db';
        if (node.level === 1) color = '#e74c3c';      
        else if (node.level === 2) color = '#f39c12'; 

        const marker = L.circleMarker([node.lat, node.lng], {
          radius: node.level === 1 ? 8 : 6,
          fillColor: color,
          color: '#fff',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.9,
          bubblingMouseEvents: false // 【关键】阻止事件冒泡给底图或线
        }).addTo(this.layerGroup);

        marker.bindPopup(`<b>${node.name}</b><br>级别：${node.level} 级<br>排队包裹：${node.queueLength || 0} 件`);
        
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e); // 【关键】强制阻断
          this.options.onNodeSelect?.(node.id);
        });

        this.markers.set(node.id, marker);
      }
    });
  }

  animateMST({ nodes = [], mstLinks = [] }) {
    if (this.layerGroup) this.map.removeLayer(this.layerGroup);
    this.layerGroup = L.layerGroup().addTo(this.map);
    this.markers.clear();

    if (this._mstTimers) this._mstTimers.forEach(t => clearTimeout(t));
    this._mstTimers = [];

    const nodeMap = new Map();
    const latlngs = [];

    nodes.forEach(node => {
      if (node.lat && node.lng) {
        nodeMap.set(node.id, node);
        latlngs.push([node.lat, node.lng]);
      }
    });

    if (latlngs.length > 0) {
      this.map.fitBounds(L.latLngBounds(latlngs), { padding: [30, 30] });
    }

    // 注入 CSS 动画
    if (!document.getElementById('mst-grow-style')) {
      const style = document.createElement('style');
      style.id = 'mst-grow-style';
      style.innerHTML = `
        .mst-draw-line {
          stroke-dasharray: 2000; 
          stroke-dashoffset: 2000;
          animation: drawLeafletLine 0.6s ease-out forwards;
        }
        @keyframes drawLeafletLine {
          to { stroke-dashoffset: 0; }
        }
      `;
      document.head.appendChild(style);
    }

    const colors = ['#22d3ee', '#f39c12', '#9b59b6', '#2ecc71'];

    mstLinks.forEach((edge, index) => {
      const timer = setTimeout(() => {
        const fromNode = nodeMap.get(edge.from);
        const toNode = nodeMap.get(edge.to);
        
        if (fromNode && toNode) {
          // 根据 compId 分配颜色
          const colorHex = colors[((edge.compId || 1) - 1) % colors.length];

          const line = L.polyline([
            [fromNode.lat, fromNode.lng],
            [toNode.lat, toNode.lng]
          ], {
            color: colorHex,
            weight: 4, 
            opacity: 1,
            className: 'mst-draw-line',
            interactive: true
          }).addTo(this.layerGroup);

          line.getElement().style.filter = `drop-shadow(0 0 8px ${colorHex})`;
          line.bindTooltip(`连通块 ${edge.compId}：${fromNode.name} ↔ ${toNode.name} : ${edge.weight} km`);
          line.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            this.options.onEdgeSelect?.(edge.key);
          });
        }
      }, index * 600); 
      
      this._mstTimers.push(timer);
    });

    // 给动画过程中的点重新挂载，防止被线遮挡
    nodes.forEach(node => {
      if (node.lat && node.lng) {
        let color = node.level === 1 ? '#e74c3c' : (node.level === 2 ? '#f39c12' : '#3498db'); 
        const marker = L.circleMarker([node.lat, node.lng], {
          radius: node.level === 1 ? 8 : 6,
          fillColor: color, color: '#fff', weight: 2, fillOpacity: 0.9,
          bubblingMouseEvents: false
        }).addTo(this.layerGroup);
        
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.options.onNodeSelect?.(node.id);
        });
        this.markers.set(node.id, marker);
      }
    });
  }

  setHighlight(path = [], legs = []) {
    // 清理旧的高亮线、发光线和卡车
    if (this.highlightLine) {
      this.map.removeLayer(this.highlightLine);
      this.highlightLine = null;
    }
    if (this.highlightGlow) {
      this.map.removeLayer(this.highlightGlow);
      this.highlightGlow = null;
    }
    if (this.truckMarker) {
      this.map.removeLayer(this.truckMarker);
      this.truckMarker = null;
      cancelAnimationFrame(this._truckRAF);
    }

    if (!path || path.length < 2) return;

    const latlngs = [];
    path.forEach(id => {
      const marker = this.markers.get(id);
      if (marker) {
        latlngs.push(marker.getLatLng());
      }
    });

    if (latlngs.length >= 2) {
      // 1. 注入与拓扑图完全一致的 CSS 样式
      if (!document.getElementById('leaflet-route-style')) {
        const style = document.createElement('style');
        style.id = 'leaflet-route-style';
        style.innerHTML = `
          /* 底层发光层 */
          .leaflet-route-glow {
            stroke: rgba(34, 211, 238, 0.4) !important;
            stroke-width: 9 !important;
            filter: drop-shadow(0 0 8px rgba(34, 211, 238, 0.8));
          }
          /* 顶层渐变主线（使用虚线流动动画） */
          .leaflet-route-main {
            stroke: url(#routeGradReal) !important;
            stroke-width: 4 !important;
            stroke-dasharray: 10 6;
            animation: dashFlowReal 1.6s linear infinite;
          }
          @keyframes dashFlowReal {
            to { stroke-dashoffset: -32; }
          }
          
          /* 卡车浮动动画 */
          @keyframes truckFloat {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-2px); }
          }
          .ecommerce-truck {
            background: white;
            border-radius: 50%;
            box-shadow: 0 2px 6px rgba(0,0,0,0.2);
            border: 1.5px solid #22d3ee;
            width: 24px;
            height: 24px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            animation: truckFloat 1.2s ease-in-out infinite;
            position: relative;
            transition: transform 0.3s ease-out;
          }
          .ecommerce-truck::after {
            content: '';
            position: absolute;
            bottom: -4px;
            left: 50%;
            transform: translateX(-50%);
            border-width: 4px 4px 0;
            border-style: solid;
            border-color: #22d3ee transparent transparent;
          }
        `;
        document.head.appendChild(style);
      }

      // 2. 注入 SVG 渐变定义 (仿拓扑图的 #routeGrad)
      setTimeout(() => {
        const svgs = document.querySelectorAll('.leaflet-overlay-pane svg');
        if (svgs.length > 0) {
          const svg = svgs[0];
          if (!svg.querySelector('#routeGradReal')) {
            const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
            defs.innerHTML = `
              <linearGradient id="routeGradReal" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#0f5c4d" />
                <stop offset="100%" stop-color="#9c7a45" />
              </linearGradient>
            `;
            svg.appendChild(defs);
          }
        }
      }, 50);

      // 3. 画底层发光带
      this.highlightGlow = L.polyline(latlngs, {
        className: 'leaflet-route-glow',
        interactive: false 
      }).addTo(this.map);

      // 4. 画顶层渐变流动带
      this.highlightLine = L.polyline(latlngs, {
        className: 'leaflet-route-main',
        interactive: false 
      }).addTo(this.map);

      // 5. 制作卡车 Icon
      const truckIcon = L.divIcon({
        className: 'custom-truck-icon',
        html: `<div class="ecommerce-truck">🚚</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      this.truckMarker = L.marker(latlngs[0], { icon: truckIcon, interactive: false }).addTo(this.map);

      // 6. 平滑移动逻辑
      const SPEED = 0.001; 
      let currentSegment = 0;
      let progress = 0;
      let lastTime = performance.now();

      const animate = (time) => {
        if (!this.truckMarker || latlngs.length < 2) return;
        
        const deltaTime = time - lastTime;
        lastTime = time;

        const start = latlngs[currentSegment];
        const end = latlngs[currentSegment + 1];
        const dLat = end.lat - start.lat;
        const dLng = end.lng - start.lng;
        const segmentLength = Math.sqrt(dLat * dLat + dLng * dLng) || 0.0001;

        progress += (SPEED / segmentLength) * deltaTime;

        if (progress >= 1) {
          progress = 0;
          currentSegment++;
          if (currentSegment >= latlngs.length - 1) {
            currentSegment = 0; 
          }
        }

        const currentLat = start.lat + dLat * progress;
        const currentLng = start.lng + dLng * progress;
        
        this.truckMarker.setLatLng([currentLat, currentLng]);

        // 车头朝向计算
        const angle = Math.atan2(dLng, dLat) * (180 / Math.PI);
        const el = this.truckMarker.getElement()?.querySelector('.ecommerce-truck');
        if (el) {
          el.style.transform = `rotate(${angle}deg)`;
        }

        this._truckRAF = requestAnimationFrame(animate);
      };

      this._truckRAF = requestAnimationFrame(animate);

      // 自动缩放视野
      setTimeout(() => {
        if (this.map && this.highlightLine) {
          this.map.invalidateSize();
          this.map.fitBounds(this.highlightLine.getBounds(), { padding: [50, 50] });
        }
      }, 150);
    }
  }

  focusNode(id) {
    const marker = this.markers.get(id);
    if (marker) {
      this.map.setView(marker.getLatLng(), 6);
      marker.openPopup();
    }
  }

  destroy() {
    clearInterval(this._truckTimer);
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }
}