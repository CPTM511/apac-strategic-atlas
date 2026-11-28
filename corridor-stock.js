const corridorStockModes = {
  standby: ["按需动用", "Use in a shortage"],
  buffer: ["保持半仓", "Keep half full"],
  fill: ["尽量补满", "Fill to capacity"],
  draw: ["优先动用", "Use stock first"],
};

function validateCorridorWarehouses(scenario, {check, pair, points}) {
  const {warehouses, industry, freight, nodes, limits, openings} = scenario;
  check(industry && Object.keys(warehouses).length > 0, "warehouses");
  const inputs = new Set();
  const spaces = new Set();
  for (const [id, store] of Object.entries(warehouses)) {
    const {product, input, node, limit, label, initial, aiMode} = store;
    const recipe = industry.recipes[product];
    const key = corridorSourceKey(store);
    check(/^[a-z][a-z0-9-]*$/.test(id) && recipe && corridorRecipeInputs(recipe).some(([name]) => name === input)
      && !inputs.has(key) && nodes[node]?.owner === freight[product].owner && Object.hasOwn(limits, limit)
      && !spaces.has(limit) && pair(label) && points(initial) && Object.hasOwn(corridorStockModes, aiMode)
      && Object.values(openings).every((opening) => opening[limit] >= initial), id + " warehouse");
    inputs.add(key);
    spaces.add(limit);
  }
}

function corridorStockCommand(scenario, run, {warehouse, choice}) {
  const store = Object.hasOwn(scenario.warehouses, warehouse) && scenario.warehouses[warehouse];
  if (!store || !Object.hasOwn(corridorStockModes, choice)) return {reason: "invalid-command"};
  if (scenario.freight[store.product].owner !== run.side) return {reason: "ownership"};
  return {stockPlans: {...run.stockPlans, [warehouse]: choice}};
}

function corridorStockState(scenario, run, limits, year) {
  const prior = year === corridorYear(run) ? run.history.at(-1)?.flow.stock
    : run.stockProjection?.year === year ? run.stockProjection.stock : null;
  return Object.fromEntries(Object.entries(scenario.warehouses).map(([id, store]) => {
    const owner = scenario.freight[store.product].owner;
    const mode = owner === run.side ? run.stockPlans?.[id] ?? "standby" : store.aiMode;
    const opening = prior?.[id]?.closing ?? (year === 1 ? store.initial : 0);
    const capacity = limits[store.limit];
    const lost = Math.max(0, opening - capacity);
    const target = year === scenario.years ? 0 : mode === "fill" ? capacity : mode === "buffer" ? Math.ceil(capacity / 2) : 0;
    return [id, {owner, mode, capacity, target, opening, lost, drawn: 0, received: 0, closing: opening - lost,
      spend: 0, purchases: {}, routes: {}}];
  }));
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
