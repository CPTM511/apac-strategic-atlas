const corridorRecipeInputs = (recipe) => recipe.inputs ? Object.entries(recipe.inputs) : [[undefined, recipe]];
const corridorSourcingChoices = (input) => ["auto", "local", ...input.suppliers];
const corridorSourceKey = ({product, input}) => input === undefined ? product : `${product}/${input}`;

function validateCorridorIndustry(scenario, {check, pair, points}) {
  const {industry, freight, limits} = scenario;
  const recipes = Object.entries(industry.recipes);
  check(recipes.length > 0 && pair(industry.label) && /^#[0-9a-f]{6}$/i.test(industry.color), "industry");
  if (industry.materials) check(pair(industry.materials.label) && /^#[0-9a-f]{6}$/i.test(industry.materials.color), "materials legend");
  const seen = new Set();
  const recipeFor = new Map();
  for (const [id, recipe] of recipes) {
    const output = freight[id];
    check(output && !output.buyer && pair(recipe.label), id + " recipe");
    if (recipe.sharedHandling) check(Object.hasOwn(limits, recipe.sharedHandling), id + " shared handling");
    const inputs = corridorRecipeInputs(recipe);
    check(!recipe.inputs || (inputs.length >= 2 && !recipe.local && !recipe.suppliers
      && inputs.every(([name, input]) => /^[a-z][a-z0-9-]*$/.test(name) && pair(input.label))), id + " inputs");
    recipeFor.set(id, id);
    for (const alias of recipe.additionalOutputs ?? []) {
      const cargo = freight[alias];
      check(!recipeFor.has(alias) && cargo?.buyer && cargo.owner === output.owner && cargo.origin === output.origin,
        alias + " production output");
      recipeFor.set(alias, id);
    }
    for (const [, input] of inputs) {
      check(Object.hasOwn(limits, input.local?.limit) && points(input.local.price) && (recipe.inputs || input.suppliers.length > 0), id + " input supply");
      for (const supplier of input.suppliers) {
        const cargo = freight[supplier];
        check(!seen.has(supplier) && !["auto", "local", "stock"].includes(supplier) && cargo?.buyer === output.owner
          && cargo.destination === output.origin, supplier + " component supply");
        seen.add(supplier);
      }
    }
  }
  check(Object.entries(freight).every(([id, cargo]) => !cargo.buyer || seen.has(id)), "unassigned component supplier");
  const visiting = new Set();
  const reviewed = new Set();
  function visit(id) {
    if (reviewed.has(id)) return;
    check(!visiting.has(id), id + " circular component supply");
    visiting.add(id);
    for (const [, ingredient] of corridorRecipeInputs(industry.recipes[id])) {
      for (const supplier of ingredient.suppliers) {
        const upstream = recipeFor.get(supplier);
        if (upstream) visit(upstream);
      }
    }
    visiting.delete(id);
    reviewed.add(id);
  }
  for (const [id] of recipes) visit(id);
}

function corridorSourcingReason(scenario, side, {product, choice, input}) {
  const recipe = Object.hasOwn(scenario.industry.recipes, product) && scenario.industry.recipes[product];
  if (!recipe) return "invalid-command";
  if (scenario.freight[product].owner !== side) return "ownership";
  const ingredient = recipe.inputs ? Object.hasOwn(recipe.inputs, input) && recipe.inputs[input] : input === undefined && recipe;
  return ingredient && corridorSourcingChoices(ingredient).includes(choice) ? null : "invalid-command";
}

function createCorridorManufacturing(scenario, sourcing, remaining, shipments, queues, preferredRoutes, stock, qualifications) {
  const {freight, industry} = scenario;
  const plans = {};
  const results = {};
  const qualifiedOrders = qualifications && Object.fromEntries(Object.entries(qualifications).map(([id, terms]) => [id, {...terms, lots: 0}]));
  const recipeFor = new Map();
  const warehouseFor = new Map(Object.entries(stock ?? {}).map(([id, row]) => [corridorSourceKey(scenario.warehouses[id]), {id, row}]));
  const restockOptions = new Map();
  for (const [id, recipe] of Object.entries(industry.recipes)) {
    const result = recipe.inputs ? {spend: 0, inputs: {}} : {};
    plans[id] = corridorRecipeInputs(recipe).map(([input, ingredient]) => {
      const key = corridorSourceKey({product: id, input});
      const preference = sourcing[key] ?? "auto";
      const {local, suppliers} = ingredient;
      const parts = [{id: "local", route: null, limits: [local.limit], price: local.price}];
      for (const supplier of suppliers) {
        for (const route of queues[supplier]) {
          parts.push({id: supplier, route, limits: route.limits, price: freight[supplier].sale + route.unitCost});
        }
      }
      for (const part of parts) part.priority = Number(part.id === preference);
      parts.sort((a, b) => b.priority - a.priority || a.price - b.price ||
        corridorTie(a.id, b.id) || corridorTie(a.route?.id ?? "", b.route?.id ?? ""));
      const totals = {preference, spend: 0, lots: {local: 0, ...Object.fromEntries(suppliers.map((supplier) => [supplier, 0]))}};
      const warehouse = warehouseFor.get(key);
      if (warehouse) {
        const {id: store, row} = warehouse;
        restockOptions.set(store, parts.slice());
        const stockLimit = "stock/" + store;
        remaining[stockLimit] = row.closing;
        totals.lots.stock = 0;
        if (row.closing) parts.push({id: "stock", store, limits: [stockLimit], price: 0, priority: 0,
          reservePreference: row.mode === "draw" ? 1 : -1});
      }
      if (result.inputs) result.inputs[input] = totals;
      else Object.assign(result, totals);
      return {input, parts};
    });
    results[id] = result;
    recipeFor.set(id, id);
    if (recipe.additionalOutputs?.length) {
      for (const output of recipe.additionalOutputs) recipeFor.set(output, id);
      results[id].outputs = Object.fromEntries([id, ...recipe.additionalOutputs].map((output) => [output, 0]));
    }
  }

  const fits = (limits, held) => limits.every((id) => remaining[id] > (held[id] ?? 0));
  const occupy = (held, limits) => {
    const taken = {...held};
    for (const id of limits) taken[id] = (taken[id] ?? 0) + 1;
    return taken;
  };

  function* planShipment(route, held) {
    if (route.capacity <= route.lots || !fits(route.limits, held)) return;
    const recipe = recipeFor.get(route.cargo);
    // Each leg counts towards the same gates, including when a later stage revisits a port.
    const occupied = occupy(held, route.limits);
    if (!recipe) {
      yield {route, occupied};
      return;
    }
    for (const plan of planInputs(plans[recipe], 0, occupied)) yield {route, recipe, ...plan};
  }

  function* planInputs(groups, index, held) {
    if (index === groups.length) {
      yield {materials: [], occupied: held, purchase: 0, priority: 0, reservePreference: 0};
      return;
    }
    const {input, parts} = groups[index];
    for (const part of parts) {
      const suppliers = part.route ? planShipment(part.route, held) : fits(part.limits, held) ? [null] : [];
      for (const shipment of suppliers) {
        const occupied = shipment ? shipment.occupied : occupy(held, part.limits);
        for (const rest of planInputs(groups, index + 1, occupied)) {
          yield {materials: [{input, part, shipment}, ...rest.materials], occupied: rest.occupied,
            purchase: part.price + rest.purchase, priority: part.priority + rest.priority,
            reservePreference: (part.reservePreference ?? 0) + (shipment?.reservePreference ?? 0) + rest.reservePreference};
        }
      }
    }
  }

  function match(outbound) {
    let best;
    for (const route of outbound) {
      const dispatchPriority = Number(preferredRoutes?.has(route.id) ?? false);
      const order = qualifiedOrders?.[route.cargo];
      const canQualify = order && order.lots < order.limit;
      for (const shipment of planShipment(route, {})) {
        const premium = canQualify && shipment.materials.some(({part}) => part.id === order.supplier) ? order.premium : 0;
        const cost = shipment.purchase + route.unitCost - premium;
        if (!best || (dispatchPriority - best.dispatchPriority || shipment.reservePreference - best.reservePreference
          || shipment.priority - best.priority || best.cost - cost) > 0) {
          best = {...shipment, cost, dispatchPriority, premium};
        }
        if (!canQualify && !stock && !industry.recipes[shipment.recipe].inputs) break;
      }
    }
    return best;
  }

  function commit(shipment, load) {
    const {route, recipe, materials} = shipment;
    if (materials) {
      const result = results[recipe];
      for (const {input, part, shipment: supplied} of materials) {
        if (supplied) commit(supplied, load);
        else remaining[part.limits[0]]--;
        if (part.store) {
          stock[part.store].drawn++;
          stock[part.store].closing--;
        }
        const material = result.inputs?.[input] ?? result;
        material.lots[part.id]++;
        material.spend += part.price;
        if (result.inputs) result.spend += part.price;
      }
      if (result.outputs) result.outputs[route.cargo]++;
      if (materials.length === 1 && materials[0].shipment?.materials?.length === 1) {
        const stages = [];
        for (let step = shipment; step?.materials?.length === 1; step = step.materials[0].shipment) {
          const {part, shipment: supplied} = step.materials[0];
          stages.unshift({product: step.route.cargo, source: part.id, route: supplied?.route.id ?? null});
        }
        const chains = result.chains ??= [];
        const existing = chains.find((entry) => entry.stages.length === stages.length && entry.stages.every((step, index) =>
          step.product === stages[index].product && step.source === stages[index].source && step.route === stages[index].route));
        if (existing) existing.lots++;
        else chains.push({stages, lots: 1});
      }
    }
    if (freight[route.cargo].buyer) {
      shipments[route.cargo].orders++;
      shipments[route.cargo].unmet++;
    }
    return load(route, 1);
  }

  function deliver(id, outbound, requested, load) {
    let delivered = 0;
    while (delivered < requested && shipments[id].unmet) {
      const choice = match(outbound);
      if (!choice) break;
      const moved = commit(choice, load);
      if (!moved) break;
      if (choice.premium) qualifiedOrders[id].lots += moved;
      delivered += moved;
    }
    return delivered;
  }

  function shortage(id, outbound) {
    // The final allocation pass found no feasible lot. Check each export route with spare capacity.
    const exits = outbound.flatMap((route) => {
      const spare = Math.min(route.capacity - route.lots, ...route.limits.map((limit) => remaining[limit]));
      if (spare <= 0) return [];
      const held = occupy({}, route.limits);
      const missing = plans[id].filter(({parts}) => !parts.some((part) => part.route
        ? !planShipment(part.route, held).next().done : fits(part.limits, held))).map(({input}) => input ?? null);
      return [{route: route.id, spare, missing}];
    });
    if (!exits.length) return null;
    const missing = exits[0].missing.filter((input) => exits.every((exit) => exit.missing.includes(input)));
    const best = exits.reduce((a, b) => a.spare >= b.spare ? a : b);
    return {route: best.route, spare: best.spare, missing};
  }

  function replenish(funds, load, year) {
    const ids = Object.keys(stock).sort(corridorTie);
    // Added facilities must not change the existing warehouses' turns for competing supply.
    const rotating = ids.filter((id) => !scenario.warehouses[id].rule);
    const added = ids.filter((id) => scenario.warehouses[id].rule && stock[id].target > 0);
    const offset = rotating.length ? (year - 1) % rotating.length : 0;
    const turn = [...rotating.slice(offset), ...rotating.slice(0, offset), ...added];
    let moved;
    do {
      moved = false;
      for (const id of turn) {
        const row = stock[id];
        if (row.closing >= row.target) continue;
        for (const part of restockOptions.get(id)) {
          if (part.price > funds[row.owner] || !fits(part.limits, {})) continue;
          const shipment = part.route && planShipment(part.route, {}).next().value;
          if (part.route && !shipment) continue;
          if (shipment) {
            commit(shipment, load);
            row.routes[part.route.id] = (row.routes[part.route.id] ?? 0) + 1;
          } else remaining[part.limits[0]]--;
          row.purchases[part.id] = (row.purchases[part.id] ?? 0) + 1;
          funds[row.owner] -= part.price;
          row.spend += part.price;
          row.received++;
          row.closing++;
          moved = true;
          break;
        }
      }
    } while (moved);
  }

  return {deliver, shortage, results, replenish, qualifiedOrders};
}
