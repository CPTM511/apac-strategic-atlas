function corridorOpeningCalendars(scenario) {
  const catalog = new Map();
  for (let seed = 0; seed < 1024 && catalog.size < scenario.marketCycles.conditions.length; seed++) {
    const calendar = corridorMarketSchedule(scenario, seed);
    const id = calendar[0].condition.id;
    if (!catalog.has(id)) catalog.set(id, {seed, calendar});
  }
  return catalog;
}

function corridorOpeningMetrics(scenario, side, report) {
  const shipments = Object.entries(report.flow.shipments).filter(([id]) => {
    const freight = scenario.freight[id];
    return freight.owner === side && !freight.buyer;
  });
  return {
    local: corridorTotal(shipments, ([, row]) => row.delivered),
    orders: corridorTotal(shipments, ([, row]) => row.orders),
    network: report.flow.delivered,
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
  }).map(([id]) => ({id, a: a.flow.routes[id].lots, b: b.flow.routes[id].lots}))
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
