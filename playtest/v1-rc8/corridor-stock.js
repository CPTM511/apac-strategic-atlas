const corridorStockModes = {
  standby: ["按需动用", "Use in a shortage"],
  buffer: ["保持半仓", "Keep half full"],
  fill: ["尽量补满", "Fill to capacity"],
  draw: ["优先动用", "Use stock first"],
};

const corridorWarehouseOpen = (store, run) => !store.rule || store.rule === run.stockRules;

function validateCorridorWarehouses(scenario, {check, pair, points}) {
  const {warehouses, industry, freight, nodes, limits, openings} = scenario;
  check(industry && Object.keys(warehouses).length > 0, "warehouses");
  const inputs = new Set();
  const spaces = new Set();
  for (const [id, store] of Object.entries(warehouses)) {
    const {product, input, node, limit, capacity, label, initial, aiMode, rule} = store;
    const recipe = industry.recipes[product];
    const key = corridorSourceKey(store);
    const space = limit === undefined ? points(capacity) && capacity >= initial
      : capacity === undefined && Object.hasOwn(limits, limit) && !spaces.has(limit) &&
        Object.values(openings).every((opening) => opening[limit] >= initial);
    check(/^[a-z][a-z0-9-]*$/.test(id) && recipe && corridorRecipeInputs(recipe).some(([name]) => name === input)
      && !inputs.has(key) && nodes[node]?.owner === freight[product].owner && space && pair(label) && points(initial)
      && Object.hasOwn(corridorStockModes, aiMode)
      && (rule === undefined || scenario.saveRevisions?.some(({stockRules}) => stockRules === rule)), id + " warehouse");
    inputs.add(key);
    spaces.add(limit);
  }
}

function corridorStockCommand(scenario, run, {warehouse, choice}) {
  const store = Object.hasOwn(scenario.warehouses, warehouse) && scenario.warehouses[warehouse];
  const emergency = corridorStockDrawChoices.includes(choice);
  if (!store || !corridorWarehouseOpen(store, run) || (!emergency && !Object.hasOwn(corridorStockModes, choice))) {
    return {reason: "invalid-command"};
  }
  if (scenario.freight[store.product].owner !== run.side) return {reason: "ownership"};
  if (emergency) {
    const {stockDraw, ...draft} = run.draft;
    const {[warehouse]: scheduled, ...remaining} = stockDraw ?? {};
    if (choice === "cancel-draw") {
      if (!scheduled) return {reason: "invalid-command"};
      return {draft: Object.keys(remaining).length ? {...draft, stockDraw: remaining} : draft};
    }
    const available = corridorOpeningStock(store, run.history.at(-1)?.flow.stock, warehouse, corridorYear(run));
    if (scheduled || !available) return {reason: "invalid-command"};
    return {draft: {...draft, stockDraw: {...remaining, [warehouse]: true}}};
  }
  return {stockPlans: {...run.stockPlans, [warehouse]: choice}};
}

function corridorOpeningStock(store, prior, id, year) {
  return prior?.[id]?.closing ?? (year === 1 ? store.initial : 0);
}

function corridorStockDrawOption(run, warehouse, available) {
  const scheduled = run.draft.stockDraw?.[warehouse];
  if (!scheduled && (available <= 0 || run.stockPlans[warehouse] === "draw")) return null;
  const choice = scheduled ? "cancel-draw" : "draw-this-year";
  return {key: `stock/${warehouse}/${choice}`, type: "stock", stock: {warehouse, choice}, due: corridorYear(run)};
}

function corridorStockState(scenario, run, limits, year) {
  const currentYear = year === corridorYear(run);
  const prior = currentYear ? run.history.at(-1)?.flow.stock
    : run.stockProjection?.year === year ? run.stockProjection.stock : null;
  return Object.fromEntries(Object.entries(scenario.warehouses).flatMap(([id, store]) => {
    if (!corridorWarehouseOpen(store, run)) return [];
    const owner = scenario.freight[store.product].owner;
    const emergencyDraw = owner === run.side && currentYear && run.draft.stockDraw?.[id];
    const mode = emergencyDraw ? "draw" : owner === run.side ? run.stockPlans?.[id] ?? "standby" : store.aiMode;
    const opening = corridorOpeningStock(store, prior, id, year);
    const capacity = store.capacity ?? limits[store.limit];
    const lost = Math.max(0, opening - capacity);
    const target = year === scenario.years ? 0 : mode === "fill" ? capacity : mode === "buffer" ? Math.ceil(capacity / 2) : 0;
    return [[id, {owner, mode, capacity, target, opening, lost, drawn: 0, received: 0, closing: opening - lost,
      spend: 0, purchases: {}, routes: {}, ...(emergencyDraw ? {emergencyDraw: true} : {})}]];
  }));
}

function corridorReserveWatch(scenario, run, year) {
  const next = scenario.events[year];
  if (!next?.limits || !scenario.warehouses) return [];
  const current = scenario.events[year - 1].limits ?? {};
  const cuts = Object.entries(next.limits).filter(([id, change]) => change < Math.min(0, current[id] ?? 0));
  if (!cuts.length) return [];
  return Object.entries(scenario.warehouses).flatMap(([warehouse, store]) => {
    const {product, input} = store;
    if (scenario.freight[product].owner !== run.side || !corridorWarehouseOpen(store, run)) return [];
    const recipe = scenario.industry.recipes[product];
    const ingredient = recipe.inputs?.[input] ?? recipe;
    const supply = new Set([ingredient.local.limit]);
    for (const route of Object.values(scenario.routes)) {
      if (!ingredient.suppliers.includes(route.cargo) || !corridorRouteOpen(scenario, route, year + 1)) continue;
      for (const limit of corridorRouteLimits(scenario, route)) supply.add(limit);
    }
    const affected = cuts.filter(([id]) => supply.has(id)).map(([id, change]) => [id, change - (current[id] ?? 0)]);
    return affected.length ? [{warehouse, year: year + 1, affected}] : [];
  });
}

function corridorStockReceipts(stock) {
  const total = {};
  for (const {purchases} of Object.values(stock ?? {})) {
    for (const [id, units] of Object.entries(purchases)) {
      if (id !== "local") total[id] = (total[id] ?? 0) + units;
    }
  }
  return total;
}
