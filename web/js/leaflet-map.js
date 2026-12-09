/* web/js/leaflet-map.js */
export class LeafletMap {
  constructor(containerId, options = {}) {
    this.containerId = containerId;
    this.options = options;
    this.map = null;
    this.stationMarkers = new Map();
    this.edges = [];
    this.stations = [];
    this.highlightLayer = null;
    this.basePolylineGroup = null;
  }

  init() {
    if (this.map) return;
    // 初始化地图，中心点在中国，缩放级别 4
    this.map = L.map(this.containerId, {
      zoomControl: true,
      attributionControl: false
    }).setView([34.0, 108.0], 4);
    
    // 使用 CartoDB 提供的亮色底图，极其契合“象牙纸底”的 UI 风格
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd',
      maxZoom: 19
    }).addTo(this.map);

    this.basePolylineGroup = L.layerGroup().addTo(this.map);
  }

  setData({ nodes = [], edges = [] }) {
    this.init();
    this.stations = nodes;
    this.edges = edges;
    this.render();
  }

  render() {
    if (!this.map) return;
    this.basePolylineGroup.clearLayers();
    this.stationMarkers.forEach(m => m.remove());
    this.stationMarkers.clear();

    // 1. 画连线
    for (const edge of this.edges) {
      const from = this.stations.find(s => s.id === edge.from);
      const to = this.stations.find(s => s.id === edge.to);
      if (from && to && from.lat && to.lat) {
        const line = L.polyline([[from.lat, from.lng], [to.lat, to.lng]], {
          color: edge.status === 'fault' ? '#d35400' : '#a0aec0',
          weight: 2,
          dashArray: edge.status === 'fault' ? '5, 5' : null,
          opacity: 0.6
        });
        line.bindTooltip(`线路: ${edge.weight} km`);
        line.on('click', () => this.options.onEdgeSelect?.(edge.key));
        this.basePolylineGroup.addLayer(line);
      }
    }

    // 2. 画站点
    for (const node of this.stations) {
      if (!node.lat || !node.lng) continue;
      
      const level = node.level || 3;
      // 使用你们设计系统中的色值
      const color = level === 1 ? '#0f5c4d' : (level === 2 ? '#9c7a45' : '#e2e8f0');
      
      const marker = L.circleMarker([node.lat, node.lng], {
        radius: level === 1 ? 8 : (level === 2 ? 6 : 4),
        fillColor: color,
        color: '#fff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9
      }).addTo(this.map);

      marker.bindTooltip(`${node.name} (负载: ${node.queueLength || 0})`, { direction: 'top' });
      
      marker.on('click', () => {
        this.options.onNodeSelect?.(node.id);
      });

      this.stationMarkers.set(node.id, marker);
    }
  }

  setHighlight(path = [], legs = []) {
    if (!this.map) return;
    if (this.highlightLayer) this.map.removeLayer(this.highlightLayer);
    
    if (!path || path.length < 2) return;

    const latlngs = [];
    path.forEach(id => {
      const station = this.stations.find(s => s.id === id);
      if (station && station.lat) latlngs.push([station.lat, station.lng]);
    });

    if (latlngs.length > 1) {
      // 用高亮红色画出 Dijkstra 算出的完整路线
      this.highlightLayer = L.polyline(latlngs, {
        color: '#e74c3c',
        weight: 5,
        opacity: 0.9,
        lineJoin: 'round'
      }).addTo(this.map);
      
      // 把地图视野自动缩放移动到这条路径上
      this.map.fitBounds(this.highlightLayer.getBounds(), { padding: [50, 50] });
    }
  }

  setSelected(id) {
    if (!this.map) return;
    const station = this.stations.find(s => s.id === id);
    if (station && station.lat) {
      this.map.setView([station.lat, station.lng], Math.max(this.map.getZoom(), 6));
    }
  }

  // 当从隐藏状态切换为显示状态时，必须调用此方法重绘，否则 Leaflet 会白屏
  invalidateSize() {
    if (this.map) {
      this.map.invalidateSize();
    }
  }

  destroy() {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }
}