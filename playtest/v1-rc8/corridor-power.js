const corridorPowerPlans = {
  local: ["本地优先", "Local first"],
  regional: ["跨区优先", "Regional first"],
  reserve: ["保留后备", "Keep a reserve"],
};

function validateCorridorPower(scenario, {check, pair, points}) {
  const {grids, links} = scenario.power;
  const {regions, nodes, limits, strategy} = scenario;
  check(scenario.freight && strategy && Object.keys(grids).length > 1, "power market");
  const generation = new Set();
  const gates = new Set();
  for (const [id, grid] of Object.entries(grids)) {
    check(regions[id] && nodes[grid.node]?.owner === id && Object.hasOwn(limits, grid.gate) && !gates.has(grid.gate)
      && points(grid.essential) && grid.essential > 0 && points(grid.reserve) && points(grid.target)
      && Object.hasOwn(corridorPowerPlans, grid.plan) && grid.plants.length > 0, id + " grid");
    gates.add(grid.gate);
    for (const {limit, cost, price} of grid.plants) {
      check(Object.hasOwn(limits, limit) && !generation.has(limit) && points(cost) && points(price) && price >= cost, id + " generation");
      generation.add(limit);
    }
  }
  const lineLimits = new Set();
  for (const [id, link] of Object.entries(links)) {
    check(Object.hasOwn(grids, link.from) && Object.hasOwn(grids, link.to) && link.from !== link.to
      && Object.hasOwn(limits, link.limit) && !lineLimits.has(link.limit) && [link.from, link.to].includes(link.operator)
      && pair(link.label) && points(link.fee), id + " power link");
    lineLimits.add(link.limit);
  }
  check([...gates].every((id) => !generation.has(id) && !lineLimits.has(id))
    && [...generation].every((id) => !lineLimits.has(id)), "distinct power limits");
  const count = Object.keys(grids).length;
  const paths = corridorPowerPaths(scenario.power);
  check(Object.keys(links).length === count - 1 && Object.values(paths).every((routes) => Object.keys(routes).length === count),
    "one connected path for each power trade");
  for (const event of scenario.events) {
    check(Object.entries(event.powerLoads ?? {}).every(([id, load]) => Object.hasOwn(grids, id) && points(load)), "power loads");
  }
}

const corridorPowerRoutes = new WeakMap();

function corridorPowerPaths(config) {
  if (corridorPowerRoutes.has(config)) return corridorPowerRoutes.get(config);
  const neighbours = Object.fromEntries(Object.keys(config.grids).map((id) => [id, []]));
  for (const [id, link] of Object.entries(config.links)) {
    neighbours[link.from].push({side: link.to, id, forward: true});
    neighbours[link.to].push({side: link.from, id, forward: false});
  }
  const paths = Object.fromEntries(Object.keys(neighbours).map((origin) => {
    const paths = {[origin]: []};
    const pending = [origin];
    for (const side of pending) {
      for (const step of neighbours[side]) {
        if (Object.hasOwn(paths, step.side)) continue;
        paths[step.side] = [...paths[side], step];
        pending.push(step.side);
      }
    }
    return [origin, paths];
  }));
  corridorPowerRoutes.set(config, paths);
  return paths;
}

function allocateCorridorPower(scenario, run, {limits, event, efficientLots}, year) {
  const config = scenario.power;
  const paths = corridorPowerPaths(config);
  // A pair of handling lots on efficient equipment runs on one power unit.
  const savedAtCapacity = Object.fromEntries(Object.entries(efficientLots ?? {}).map(([side, lots]) =>
    [side, Math.floor(Math.min(lots, limits[config.grids[side].gate]) / 2)]));
  const grids = Object.fromEntries(Object.entries(config.grids).map(([id, grid]) => {
    const plants = grid.plants.map((plant) => ({...plant, remaining: limits[plant.limit], used: 0}));
    const preference = (id === run.side ? run.powerPlan : null) ?? grid.plan;
    return [id, {plants, preference, available: corridorTotal(plants, ({remaining}) => remaining),
      essentialDemand: event.powerLoads?.[id] ?? grid.essential, industryDemand: limits[grid.gate] - (savedAtCapacity[id] ?? 0),
      essential: 0, industry: 0, local: 0, imports: 0, exports: 0, spend: 0, revenue: 0, left: corridorTotal(plants, (p) => p.remaining)}];
  }));
  const links = Object.fromEntries(Object.entries(config.links).map(([id, link]) =>
    [id, {capacity: limits[link.limit], used: 0, forward: 0, reverse: 0}]));
  const transfers = new Map();
  const byPrice = (a, b) => a.price - b.price || corridorTie(a.seller, b.seller) || corridorTie(a.plant.limit, b.plant.limit);
  const sides = Object.keys(grids).sort(corridorTie);
  const localOffers = {};
  const imports = {};
  for (const buyer of sides) {
    localOffers[buyer] = grids[buyer].plants.map((plant) => ({seller: buyer, plant, price: plant.cost, path: []})).sort(byPrice);
    imports[buyer] = sides.filter((seller) => seller !== buyer && paths[seller][buyer]).flatMap((seller) => {
      const path = paths[seller][buyer];
      const fee = corridorTotal(path, ({id}) => config.links[id].operator === buyer ? 0 : config.links[id].fee);
      return grids[seller].plants.map((plant) => ({seller, plant, path, price: plant.price + fee}));
    }).sort(byPrice);
  }

  function take(buyer, offer, kind, amount) {
    const {seller, plant, path} = offer;
    const receiver = grids[buyer];
    const supplier = grids[seller];
    supplier.left -= amount;
    plant.remaining -= amount;
    plant.used += amount;
    receiver[kind] += amount;
    if (buyer === seller) {
      receiver.local += amount;
      receiver.spend += plant.cost * amount;
      return;
    }
    receiver.imports += amount;
    receiver.spend += offer.price * amount;
    supplier.exports += amount;
    supplier.revenue += plant.price * amount;
    for (const {id, forward} of path) {
      links[id].used += amount;
      links[id][forward ? "forward" : "reverse"] += amount;
      const {fee, operator} = config.links[id];
      if (operator !== buyer) grids[operator].revenue += fee * amount;
    }
    const key = buyer + "/" + plant.limit;
    const prior = transfers.get(key);
    if (prior) prior.units += amount;
    else transfers.set(key, {buyer, seller, plant: plant.limit, price: plant.price, cost: offer.price,
      path: path.map(({id}) => id), units: amount});
  }

  function dispatchLocal(side, kind, demand) {
    for (const offer of localOffers[side]) {
      const amount = Math.min(demand - grids[side][kind], offer.plant.remaining);
      if (amount > 0) take(side, offer, kind, amount);
    }
  }

  const offset = (year - 1) % sides.length;
  const rotation = [...sides.slice(offset), ...sides.slice(0, offset)];
  function dispatchNetwork(kind, demandKey, allowLocal) {
    let moved;
    do {
      moved = false;
      for (const buyer of rotation) {
        const receiver = grids[buyer];
        if (receiver[kind] >= receiver[demandKey]) continue;
        const offer = imports[buyer].find(({seller, plant, path}) => {
          const supplier = grids[seller];
          const margin = supplier.preference === "reserve" ? config.grids[seller].reserve : 0;
          const ownDemand = kind === "essential" ? supplier.essentialDemand - supplier.essential
            : supplier.industryDemand - supplier.industry;
          return plant.remaining > 0 && supplier.left > ownDemand + margin
            && path.every(({id}) => links[id].used < links[id].capacity);
        }) ?? (allowLocal ? localOffers[buyer].find(({plant}) => plant.remaining > 0) : null);
        if (offer) {
          take(buyer, offer, kind, 1);
          moved = true;
        }
      }
    } while (moved);
  }

  // Local basic load and critical imports clear before any factory draws power.
  for (const side of sides) dispatchLocal(side, "essential", grids[side].essentialDemand);
  dispatchNetwork("essential", "essentialDemand", false);
  for (const side of sides) {
    if (grids[side].preference !== "regional") dispatchLocal(side, "industry", grids[side].industryDemand);
  }
  dispatchNetwork("industry", "industryDemand", true);

  const entries = [];
  const record = (kind, from, to, points, reference) => {
    if (points > 0) entries.push({kind, from, to, points, reference});
  };
  const output = {};
  const poweredLimits = {...limits};
  for (const side of sides) {
    const {plants, left, ...grid} = grids[side];
    const saved = Math.min(grid.industry, savedAtCapacity[side] ?? 0);
    const powered = grid.industry + saved;
    poweredLimits[config.grids[side].gate] = powered;
    output[side] = {...grid, generated: grid.available - left, spare: left,
      ...(savedAtCapacity[side] ? {industryCapacity: powered, industryPowerSaving: saved} : {}),
      generation: Object.fromEntries(plants.map((plant) => [plant.limit, plant.used]))};
    for (const plant of plants) record("power-generation", side, null, plant.used * plant.cost, plant.limit);
  }
  for (const shipment of transfers.values()) {
    const {buyer, seller, units, price, path, plant} = shipment;
    record("power-import", buyer, seller, units * price, plant);
    for (const id of path) {
      const {fee, operator} = config.links[id];
      if (operator !== buyer) record("power-transit", buyer, operator, units * fee, id);
    }
  }
  return {limits: poweredLimits, entries, report: {grids: output, links, transfers: [...transfers.values()]}};
}

function corridorOpeningPowerProject(scenario, run, report) {
  const {side, history, draft} = run;
  if (run.completedYears !== 1 || report.year !== 2 || !history[0].ordered.some(({owner}) => owner === side)) return null;
  const grid = scenario.power?.grids[side];
  if (!grid) return null;
  const imports = report.flow.power.grids[side].imports;
  return Object.entries(scenario.projects).find(([id, project]) =>
    project.node === grid.node && project.years === 1 && grid.plants.some(({limit}) => project.limits?.[limit] > 0) &&
    (draft.project === id || imports > 0 && !corridorProjectReason(run, side, id, scenario)))?.[0] ?? null;
}

function corridorPowerAssessment(scenario, side, {year, flow}) {
  const grid = scenario.power?.grids[side];
  if (!grid) return null;
  const {essential, essentialDemand, industry} = flow.power.grids[side];
  return {year, essential, essentialDemand, industry, target: grid.target,
    met: essential === essentialDemand && industry >= grid.target};
}

function corridorPowerPreparationYears(scenario, run) {
  if (!scenario.power?.grids[run.side]) return [];
  const year = corridorYear(run);
  const checks = scenario.strategy.checkYears.filter((check) => check >= year).sort((a, b) => a - b);
  return checks[0] <= year + 3 ? checks : [];
}

function corridorPowerGoal(scenario, run) {
  const grid = scenario.power.grids[run.side];
  if (!grid) return null;
  const years = scenario.strategy.checkYears;
  const checks = run.history.filter(({year}) => years.includes(year)).map((report) => corridorPowerAssessment(scenario, run.side, report));
  const covered = checks.filter(({essential, essentialDemand}) => essential === essentialDemand).length;
  const value = checks.length ? Math.min(...checks.map(({industry}) => industry)) : null;
  return {value, target: grid.target, covered, years: years.length, checks,
    met: checks.length === years.length && checks.every(({met}) => met)};
}
