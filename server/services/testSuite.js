import { NetworkService } from './networkService.js';
import { AppError } from '../core/AppError.js';

/**
 * 课程设计测试用例集（16 条，其中 9 条边界/异常用例）
 * 每条用例使用独立的服务实例，互不影响，可重复执行。
 */

function expectError(fn, code) {
  try {
    fn();
    return { pass: false, actual: '未抛出异常（预期应被拒绝）' };
  } catch (error) {
    const pass = error instanceof AppError && error.code === code;
    return {
      pass,
      actual: pass ? `${error.code}: ${error.message}` : `${error.name}: ${error.code || ''} ${error.message}`,
    };
  }
}

const CASES = [
  {
    id: 'T01',
    name: '站点编号经自研散列表索引后可 O(1) 命中',
    category: '正常',
    goal: '验证散列表 stationIndex 的插入与查找',
    expected: '新增站点 #101 后 findStation(101).name === "测试站"',
    run() {
      const svc = new NetworkService();
      svc.createStation({ id: 101, name: '测试站', level: 3 });
      const station = svc.graph.findStation(101);
      return {
        pass: Boolean(station) && station.name === '测试站' && svc.graph.index.size === 25,
        actual: station ? `命中站点 ${station.name}，散列表大小 ${svc.graph.index.size}` : '未命中',
      };
    },
  },
  {
    id: 'T02',
    name: '重复站点编号被拒绝',
    category: '异常',
    goal: '检查唯一性约束',
    expected: '再次添加 #1 抛出 DUPLICATE_STATION',
    run() {
      const svc = new NetworkService();
      return expectError(() => svc.createStation({ id: 1, name: '重复北京' }), 'DUPLICATE_STATION');
    },
  },
  {
    id: 'T03',
    name: '无向线路两端邻接表同步',
    category: '正常',
    goal: '验证邻接表双向插入与权值一致',
    expected: '新增 1↔5 后两端各可查到对方，权值均为 500',
    run() {
      const svc = new NetworkService();
      svc.createRoad({ from: 1, to: 5, weight: 500, type: '支线' });
      const edge = svc.graph.findEdge(5, 1);
      const a = svc.graph.findStation(1).adj.toArray().find((e) => e.to === svc.graph.indexOf(5));
      const b = svc.graph.findStation(5).adj.toArray().find((e) => e.to === svc.graph.indexOf(1));
      return {
        pass: Boolean(edge) && a?.weight === 500 && b?.weight === 500,
        actual: edge ? `edge=${edge.aId}↔${edge.bId}, w=${a.weight}/${b.weight}` : '未找到线路',
      };
    },
  },
  {
    id: 'T04',
    name: '自环线路被拒绝',
    category: '异常',
    goal: '检查图结构对自环的约束',
    expected: '添加 1↔1 抛出 SELF_LOOP',
    run() {
      const svc = new NetworkService();
      return expectError(() => svc.createRoad({ from: 1, to: 1, weight: 100 }), 'SELF_LOOP');
    },
  },
  {
    id: 'T05',
    name: '非正权值被拒绝',
    category: '异常',
    goal: 'Dijkstra 只适用于正权图，必须在入口拦截',
    expected: '权值 0 抛出 INVALID_INPUT',
    run() {
      const svc = new NetworkService();
      return expectError(() => svc.createRoad({ from: 1, to: 7, weight: 0 }), 'INVALID_INPUT');
    },
  },
  {
    id: 'T06',
    name: '重复线路被拒绝',
    category: '异常',
    goal: '检查无向边的唯一性（1|2 与 2|1 视为同一条）',
    expected: '再次添加 1↔2 抛出 DUPLICATE_ROAD',
    run() {
      const svc = new NetworkService();
      return expectError(() => svc.createRoad({ from: 2, to: 1, weight: 999 }), 'DUPLICATE_ROAD');
    },
  },
  {
    id: 'T07',
    name: 'Dijkstra 最短距离与路径恢复',
    category: '正常',
    goal: '验证路线查询返回的站点、跳数和距离与当前网络一致',
    expected: '北京→深圳路径首尾正确且无重复站点，每跳均有可用线路，总距离等于沿途边权之和',
    run() {
      const svc = new NetworkService();
      const result = svc.queryRoute(1, 16);
      if (!result.found) return { pass: false, actual: result.message };
      const { path, hops, distance } = result.route;
      const ids = path.map((station) => station.id);
      const edges = ids.slice(1).map((id, i) => svc.graph.findEdge(ids[i], id));
      const usable = edges.every((edge) => edge?.status === 'normal');
      const weightSum = usable ? edges.reduce((sum, edge) => sum + edge.weight, 0) : null;
      return {
        pass: ids[0] === 1 && ids.at(-1) === 16 && new Set(ids).size === ids.length
          && hops === edges.length && usable && distance === weightSum,
        actual: `${distance} km / ${hops} 跳 / ${path.map((p) => p.name).join(' → ')} / 边权和 ${weightSum ?? '不可用'}`,
      };
    },
  },
  {
    id: 'T08',
    name: '不可达站点返回明确提示',
    category: '边界',
    goal: '删除 8↔9 后乌鲁木齐成为孤岛',
    expected: '乌鲁木齐→厦门返回 found=false 且给出不可达提示',
    run() {
      const svc = new NetworkService();
      svc.deleteRoad('8|9');
      const result = svc.queryRoute(9, 24);
      return {
        pass: !result.found && /不可达|不存在可行路径/.test(result.message || ''),
        actual: result.found ? `错误地找到路径 ${result.route.distance} km` : result.message,
      };
    },
  },
  {
    id: 'T09',
    name: '故障线路下线后自动重算',
    category: '正常',
    goal: '验证 skipFault 与多路径重选（可选扩展）',
    expected: '停运 1↔6 后仍可达，改走其他线路且距离增加',
    run() {
      const svc = new NetworkService();
      const before = svc.queryRoute(1, 16).route.distance;
      svc.updateRoad('1|6', { status: 'fault' });
      const after = svc.queryRoute(1, 16);
      return {
        pass: after.found && after.route.distance > before
          && after.route.legs.every((leg) => leg.key !== '1|6'),
        actual: after.found ? `${before} → ${after.route.distance} km，改经 ${after.route.path[1].name}` : after.message,
      };
    },
  },
  {
    id: 'T10',
    name: 'BFS 可达性与不可达站点统计',
    category: '边界',
    goal: '验证链式队列驱动的逐层遍历',
    expected: '删除 8↔9 后，从乌鲁木齐出发仅可达 1 个站点，不可达 23 个',
    run() {
      const svc = new NetworkService();
      svc.deleteRoad('8|9');
      const result = svc.reachability(9);
      return {
        pass: result.reachableCount === 1 && result.unreachableCount === 23,
        actual: `可达 ${result.reachableCount} 个，不可达 ${result.unreachableCount} 个`,
      };
    },
  },
  {
    id: 'T11',
    name: '站点负载插入排序降序稳定',
    category: '正常',
    goal: '验证自研插入排序的比较/移动计数与排序结果',
    expected: '按队列长度降序，首位为北京（3 件），比较次数 > 0',
    run() {
      const svc = new NetworkService();
      // 北京当前只有 1 件待发，补齐两件构造 3 件的负载峰值
      svc.createParcel({ id: 9101, from: 1, to: 16, priority: '普通' });
      svc.createParcel({ id: 9102, from: 1, to: 23, priority: '加急' });
      svc.pickupParcel(1001);
      svc.pickupParcel(9101);
      svc.pickupParcel(9102);
      svc.pickupParcel(1003);
      svc.pickupParcel(1011);
      const rank = svc.loadRank();
      const descending = rank.rows.every((row, i) => i === 0 || rank.rows[i - 1].queueLength >= row.queueLength);
      return {
        pass: descending && rank.rows[0].name === '北京' && rank.rows[0].queueLength === 3 && rank.stats.comparisons > 0,
        actual: `首位 ${rank.rows[0].name}(${rank.rows[0].queueLength})，比较 ${rank.stats.comparisons} 次，移动 ${rank.stats.moves} 次`,
      };
    },
  },
  {
    id: 'T12',
    name: '空队列出站被拒绝',
    category: '边界',
    goal: '检查队列空状态的边界处理',
    expected: '福州站点无待发包裹，出站抛出 QUEUE_EMPTY',
    run() {
      const svc = new NetworkService();
      return expectError(() => svc.dispatchStation(23), 'QUEUE_EMPTY');
    },
  },
  {
    id: 'T13',
    name: '包裹重复收件被拒绝',
    category: '异常',
    goal: '验证包裹状态机：待收件 → 待发运 不可逆',
    expected: '对同一包裹连续收件两次，第二次抛出 ALREADY_QUEUED',
    run() {
      const svc = new NetworkService();
      svc.pickupParcel(1001);
      return expectError(() => svc.pickupParcel(1001), 'ALREADY_QUEUED');
    },
  },
  {
    id: 'T14',
    name: '删除站点后包裹进入异常清单',
    category: '异常',
    goal: '验证异常包裹的联动标记与原因说明',
    expected: '删除西安后，包裹 #1007（武汉→西安）出现在异常清单',
    run() {
      const svc = new NetworkService();
      svc.deleteStation(7);
      const abnormal = svc.abnormalParcels();
      const target = abnormal.find((p) => p.id === 1007);
      return {
        pass: abnormal.length >= 1 && Boolean(target) && target.status === 9,
        actual: target ? `#1007 异常：${target.reason}` : `异常包裹 ${abnormal.map((p) => p.id).join(',')}`,
      };
    },
  },
  {
    id: 'T15',
    name: '最小生成树覆盖全部站点',
    category: '正常',
    goal: '验证种子网络的生成树使用有效线路、覆盖所有站点且总权值正确',
    expected: '生成树连通全部站点，使用 N−1 条可用线路，总距离等于所选边权之和',
    run() {
      const svc = new NetworkService();
      const mst = svc.minimumSpanningTree();
      const stations = svc.graph.stationList();
      const neighbors = new Map(stations.map(({ id }) => [id, []]));
      let weightSum = 0;
      for (const { from, to, weight, key } of mst.edges) {
        const edge = svc.graph.findEdge(from, to);
        if (edge?.status !== 'normal' || edge.weight !== weight || edge.key !== key) {
          return { pass: false, actual: `生成树包含无效线路或权值不一致：${from}↔${to}` };
        }
        neighbors.get(from).push(to);
        neighbors.get(to).push(from);
        weightSum += edge.weight;
      }
      const first = stations[0].id;
      const reached = new Set([first]);
      const pending = [first];
      while (pending.length) {
        for (const next of neighbors.get(pending.pop())) {
          if (reached.has(next)) continue;
          reached.add(next);
          pending.push(next);
        }
      }
      return {
        pass: reached.size === stations.length && mst.edges.length === stations.length - 1
          && mst.components === 1 && mst.total === weightSum,
        actual: `覆盖 ${reached.size}/${stations.length} 站，${mst.edges.length} 条边，总距离 ${mst.total} km，边权和 ${weightSum} km，分量 ${mst.components}`,
      };
    },
  },
  {
    id: 'T16',
    name: '出站调度使包裹沿最短路前进并签收',
    category: '正常',
    goal: '验证队列出站 → 下一跳 → 送达的完整链路',
    expected: '广州→深圳包裹一次出站后在深圳签收，累计距离等于直达线路权值',
    run() {
      const svc = new NetworkService();
      const direct = svc.graph.findEdge(15, 16);
      svc.createParcel({ id: 9001, from: 15, to: 16, priority: '普通' });
      svc.pickupParcel(9001);
      const dispatch = svc.dispatchStation(15);
      const parcel = svc.parcelDetail(9001);
      const event = dispatch.events[0];
      return {
        pass: direct?.status === 'normal' && parcel.status === 3 && parcel.at === 16
          && dispatch.dispatched === 1 && event?.parcelId === 9001 && event.delivered
          && parcel.distance === direct.weight && event.distance === direct.weight,
        actual: `状态 ${parcel.statusText}，累计 ${parcel.distance} km，直达边权 ${direct?.weight ?? '缺失'}，事件：${event?.text || '无'}`,
      };
    },
  },
];

/** 执行全部用例，返回结构化结果 */
export function runTestSuite() {
  return runCases(CASES);
}

export function runCases(cases) {
  const started = performance.now();
  const results = cases.map((testCase) => {
    const t0 = performance.now();
    let outcome;
    try {
      outcome = testCase.run();
    } catch (error) {
      outcome = { pass: false, actual: `未捕获异常：${error.message}` };
    }
    return {
      id: testCase.id,
      name: testCase.name,
      category: testCase.category,
      goal: testCase.goal,
      expected: testCase.expected,
      actual: outcome.actual,
      pass: Boolean(outcome.pass),
      skipped: Boolean(outcome.skipped),
      ms: Number((performance.now() - t0).toFixed(2)),
    };
  });
  const passed = results.filter((r) => r.pass).length;
  const skipped = results.filter((r) => r.skipped).length;
  const executed = results.length - skipped;
  return {
    total: results.length,
    passed,
    failed: executed - passed,
    skipped,
    passRate: executed ? Number((passed / executed).toFixed(3)) : 0,
    durationMs: Number((performance.now() - started).toFixed(1)),
    categories: {
      正常: results.filter((r) => r.category === '正常').length,
      边界: results.filter((r) => r.category === '边界').length,
      异常: results.filter((r) => r.category === '异常').length,
    },
    cases: results,
    executedAt: new Date().toISOString(),
  };
}
