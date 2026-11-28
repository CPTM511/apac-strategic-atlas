function validateCorridorMarketCycles(scenario, {check, pair, year}) {
  const {starts, conditions} = scenario.marketCycles;
  check(scenario.freight && scenario.theaters && starts.length >= 2 && starts[0] === 1 &&
    starts.every((start, index) => year(start) && (!index || start > starts[index - 1])) &&
    conditions.length >= starts.length && new Set(conditions.map(({id}) => id)).size === conditions.length,
  "market cycle schedule");
  const change = (amount) => Number.isSafeInteger(amount) && amount !== 0;
  for (const {id, label, description, focus, orders, limits} of conditions) {
    check(typeof id === "string" && /^[a-z][a-z-]*$/.test(id) && pair(label) && pair(description) &&
      Object.hasOwn(scenario.theaters, focus) && Object.keys(orders).length > 0 &&
      Object.entries(orders).every(([cargo, delta]) => Object.hasOwn(scenario.freight, cargo) &&
        !scenario.freight[cargo].buyer && change(delta)) &&
      Object.entries(limits).every(([limit, delta]) => Object.hasOwn(scenario.limits, limit) && change(delta)),
    id + " market cycle");
  }
}

function corridorMarketSchedule(scenario, seed) {
  const {starts, conditions} = scenario.marketCycles;
  const remaining = [...conditions];
  return starts.map((first, index) => {
    // Mix the saved seed before taking a small modulus, then draw without replacement.
    let draw = (seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
    draw = Math.imul(draw ^ (draw >>> 16), 0x85ebca6b);
    draw = Math.imul(draw ^ (draw >>> 13), 0xc2b2ae35);
    draw = (draw ^ (draw >>> 16)) >>> 0;
    const [condition] = remaining.splice(draw % remaining.length, 1);
    return {first, last: (starts[index + 1] ?? (scenario.years + 1)) - 1, condition};
  });
}

function corridorApplyMarketCycle(scenario, run, year, event) {
  const {first, last, condition} = corridorMarketSchedule(scenario, run.seed)
    .find(({last}) => year <= last);
  const orders = {...event.orders};
  for (const [id, delta] of Object.entries(condition.orders)) orders[id] = Math.max(0, orders[id] + delta);
  const limits = {...event.limits};
  for (const [id, delta] of Object.entries(condition.limits)) limits[id] = (limits[id] ?? 0) + delta;
  return {...event, orders, limits, market: {id: condition.id, first, last}};
}

function validateCorridorContracts(scenario, {check, pair, points}) {
  const {interval, lead, groups} = scenario.contractMarkets;
  check(scenario.freight && scenario.marketCycles && points(interval) && interval >= 2 &&
    interval * 2 <= scenario.years && points(lead) && lead > 0 && lead <= 100 &&
    groups && Object.keys(groups).length > 0, "contract reviews");
  const seen = new Set();
  for (const [id, {label, cargos, maxTransfer}] of Object.entries(groups)) {
    check(/^[a-z][a-z-]*$/.test(id) && pair(label) && points(maxTransfer) && maxTransfer > 0 &&
      Array.isArray(cargos) && cargos.length === 2 && new Set(cargos).size === cargos.length &&
      cargos.every((cargo) => Object.hasOwn(scenario.freight, cargo) && !scenario.freight[cargo].buyer && !seen.has(cargo)) &&
      new Set(cargos.map((cargo) => scenario.freight[cargo].owner)).size === cargos.length, id + " contract market");
    for (const cargo of cargos) seen.add(cargo);
  }
}

function corridorContractPeriod(scenario, year) {
  const {interval} = scenario.contractMarkets;
  const first = year - (year - 1) % interval;
  return {first, last: Math.min(first + interval - 1, scenario.years)};
}

function corridorBookingReviewWindow(scenario, run, offer) {
  if (!scenario.contractMarkets || !offer) return null;
  const first = corridorYear(run);
  if (corridorNetworkOfferReason(scenario, run, first, offer)) return null;
  const agreement = scenario.agreements[offer.id];
  const cargo = scenario.routes[agreement.route].cargo;
  const market = Object.entries(scenario.contractMarkets.groups).find(([, group]) => group.cargos.includes(cargo))?.[0];
  if (!market) return null;
  const end = first + (offer.duration ?? 1);
  const reviews = new Set();
  for (let year = first + 1; year <= end; year++) {
    const review = corridorContractPeriod(scenario, year).last + 1;
    if (review <= scenario.years) reviews.add(review);
  }
  return reviews.size ? {market, cargo, first, end, years: [...reviews], last: Math.max(end, ...reviews)} : null;
}

function corridorApplyContractMarket(scenario, run, year, event) {
  const {interval, lead, groups} = scenario.contractMarkets;
  const {first, last} = corridorContractPeriod(scenario, year);
  const opening = first === 1;
  const sample = opening ? [] : Array.from({length: interval}, (_, index) => {
    const date = first - interval + index;
    return run.contractObservation?.year === date ? run.contractObservation : run.history[date - 1];
  });
  const ready = !opening && sample.every(Boolean);
  const orders = {...event.orders};
  const markets = Object.entries(groups).map(([id, {cargos, maxTransfer}]) => {
    const rows = cargos.map((cargo) => ({cargo, base: event.orders[cargo], change: 0, record: ready ? {
      orders: corridorTotal(sample, ({flow}) => flow.shipments[cargo].orders),
      delivered: corridorTotal(sample, ({flow}) => flow.shipments[cargo].delivered),
    } : null}));
    if (ready && rows.every(({record}) => record.orders > 0)) {
      const [a, b] = rows.map(({record}) => record);
      const difference = a.delivered * b.orders - b.delivered * a.orders;
      if (Math.abs(difference) * 100 >= lead * a.orders * b.orders) {
        const [winner, other] = difference > 0 ? rows : [...rows].reverse();
        const volume = Math.min(maxTransfer, other.base);
        if (volume > 0) {
          winner.change = volume;
          other.change = -volume;
        }
      }
    }
    for (const row of rows) orders[row.cargo] = row.base + row.change;
    return {id, rows};
  });
  const contractReview = {first, last, phase: opening ? "opening" : ready ? "reviewed" : "pending", markets};
  return {...event, orders, contractReview};
}

function* corridorContractImpactForecast(scenario, run, year, group) {
  if (!Object.hasOwn(scenario.contractMarkets?.groups ?? {}, group) ||
    !Number.isInteger(year) || year < 1 || year > Math.min(scenario.years, corridorYear(run))) return null;
  const settled = year <= run.completedYears;
  const report = settled ? run.history[year - 1] : corridorResolve(run, scenario);
  const {event, projects, ordered} = report;
  const review = event.contractReview?.markets.find(({id}) => id === group);
  if (!review?.rows.some(({change}) => change)) return null;
  const record = settled ? corridorRecord({...run, branch: undefined, commands: run.commands.filter((command) =>
    command.year < year || (command.year === year && command.type !== "advance"))}, scenario) : null;
  const opening = record ? yield* restoreCorridorSteps(record, scenario) : run;
  if (!opening || corridorYear(opening) !== year) return null;

  const {marketRun, stockFunds} = corridorOperatingInputs(scenario, opening, year, projects, ordered);
  const originalOrders = {...event.orders};
  for (const {cargo, base} of review.rows) originalOrders[cargo] = base;
  const clear = (event) => corridorMarket(scenario, marketRun, projects, year, opening.reservation, event, stockFunds);
  const original = clear({...event, orders: originalOrders});
  const awarded = clear(event);
  const {routes, cash} = corridorCapacityImpact(scenario, original, awarded);
  const before = original.flow.shipments;
  const after = awarded.flow.shipments;
  const products = review.rows.map(({cargo}) => ({cargo,
    orders: [before[cargo].orders, after[cargo].orders], delivered: [before[cargo].delivered, after[cargo].delivered]}));
  const purchases = Object.entries(scenario.freight).filter(([id, cargo]) => cargo.buyer &&
    before[id].delivered !== after[id].delivered).map(([cargo]) => ({cargo, before: before[cargo].delivered, after: after[cargo].delivered}));
  return {year, group, products, purchases, routes, cash, delivered: [original.flow.delivered, awarded.flow.delivered]};
}
