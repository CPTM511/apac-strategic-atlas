function corridorOpeningCalendars(scenario, firstSeed = crypto.getRandomValues(new Uint32Array(1))[0]) {
  const catalog = new Map();
  for (let offset = 0; offset < 1024 && catalog.size < scenario.marketCycles.conditions.length; offset++) {
    const seed = (firstSeed + offset) >>> 0;
    const calendar = corridorMarketSchedule(scenario, seed);
    const id = calendar[0].condition.id;
    if (!catalog.has(id)) catalog.set(id, {seed, calendar});
  }
  return catalog;
}

function corridorOpeningMetrics(scenario, side, report) {
  const {primary} = scenario.strategy.roles[side];
  const grid = report.flow.power?.grids[side];
  const shipments = Object.entries(report.flow.shipments).filter(([id]) => {
    const freight = scenario.freight[id];
    return freight.owner === side && !freight.buyer;
  });
  return {
    activity: corridorLongMeasure(scenario.strategy, side, "trade", report),
    local: corridorTotal(shipments, ([, row]) => row.delivered),
    orders: corridorTotal(shipments, ([, row]) => row.orders),
    primary: [report.flow.used[primary], report.flow.limits[primary]],
    industryPower: grid?.industry ?? null,
    imports: grid?.imports ?? null,
    network: report.flow.delivered,
    freight: corridorFreightPaid(report, side),
    receipts: corridorTransitReceipts(report, side),
    cash: report.closing[side],
  };
}

function corridorOpeningRoutes(scenario, side, a, b) {
  const routes = Object.entries(scenario.routes).filter(([, route]) => {
    if (scenario.freight[route.cargo].owner === side) return true;
    return route.path.some((id) => {
      const {from, to} = scenario.edges[id];
      return scenario.nodes[from].owner === side || scenario.nodes[to].owner === side;
    });
  }).map(([id]) => ({id, a: a.flow.routes[id]?.lots ?? 0, b: b.flow.routes[id]?.lots ?? 0}))
    .filter(({a, b}) => a || b);
  const largestChangeFirst = (x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a) ||
    Math.max(y.a, y.b) - Math.max(x.a, x.b) || corridorTie(x.id, y.id);
  return routes.sort(largestChangeFirst).slice(0, 3);
}

function* corridorOpeningForecast(scenario, side, seed, extended = true) {
  const run = newCorridor(side, "opening-preview", seed, scenario);
  const [a, b] = scenario.regions[side].first.map((id) => "build/" + id);
  const comparison = yield* corridorPlanForecast(scenario, run, a, b, extended);
  if (!comparison) return null;
  const {first, last} = comparison;
  return Object.fromEntries([...new Set([first, last])].map((year) => {
    const left = comparison.a.reports[year - first];
    const right = comparison.b.reports[year - first];
    return [year, {
      a: corridorOpeningMetrics(scenario, side, left),
      b: corridorOpeningMetrics(scenario, side, right),
      routes: corridorOpeningRoutes(scenario, side, left, right),
    }];
  }));
}

function* corridorOpeningPairForecast(scenario, sides, seed, extended) {
  const results = {};
  for (const side of sides) {
    const result = yield* corridorOpeningForecast(scenario, side, seed, extended);
    if (!result) return null;
    results[side] = result;
  }
  return results;
}
