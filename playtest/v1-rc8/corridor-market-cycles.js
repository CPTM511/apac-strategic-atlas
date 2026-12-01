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
    const draw = corridorSeedDraw(seed, index);
    const [condition] = remaining.splice(draw % remaining.length, 1);
    return {first, last: (starts[index + 1] ?? (scenario.years + 1)) - 1, condition};
  });
}

function corridorUpcomingMarket(scenario, run) {
  if (!scenario.marketCycles) return null;
  const year = corridorYear(run);
  return corridorMarketSchedule(scenario, run.seed).find(({first}) => first > year) ?? null;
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

function validateCorridorOrderWindows(scenario, {check, pair, year}) {
  for (const [key, windows] of Object.entries(scenario.marketRulesets)) {
    check(scenario.marketCycles && scenario.saveRevisions?.some(({marketRules}) => marketRules === key) &&
      Array.isArray(windows) && windows.length > 0 &&
      new Set(windows.map(({id}) => id)).size === windows.length, "order windows");
    for (const {id, label, first, last, orders, focus} of windows) {
      check(typeof id === "string" && /^[a-z][a-z-]*$/.test(id) && pair(label) && year(first) && year(last) && first <= last &&
        Object.hasOwn(scenario.theaters, focus) && orders && Object.keys(orders).length > 0 &&
        Object.entries(orders).every(([cargo, lots]) => Object.hasOwn(scenario.freight, cargo) && !scenario.freight[cargo].buyer &&
          Number.isSafeInteger(lots) && lots > 0), id + " order window");
    }
  }
}

function corridorOrderWindows(scenario, run) {
  return scenario.marketRulesets?.[run.marketRules] ?? [];
}

function corridorApplyOrderWindows(scenario, run, year, event) {
  const windows = corridorOrderWindows(scenario, run).filter(({first, last}) => year >= first && year <= last);
  if (!windows.length) return event;
  const orders = {...event.orders};
  for (const window of windows) {
    for (const [id, lots] of Object.entries(window.orders)) orders[id] += lots;
  }
  return {...event, orders};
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

function corridorOrderReviewWindow(scenario, side, year) {
  if (!scenario.contractMarkets || year < 1 || year >= scenario.years) return null;
  const {first, last} = corridorContractPeriod(scenario, year);
  if (last >= scenario.years) return null;
  const cargos = Object.values(scenario.contractMarkets.groups).flatMap(group => group.cargos)
    .filter(cargo => scenario.freight[cargo].owner === side);
  const award = last + 1;
  return cargos.length ? {first, last, award, serviceEnd: corridorContractPeriod(scenario, award).last, cargos} : null;
}

function corridorBookingReviewWindow(scenario, run, offer) {
  if (!scenario.contractMarkets || !offer) return null;
  const first = corridorYear(run);
  if (corridorNetworkOfferReason(scenario, run, first, offer)) return null;
  const agreement = scenario.agreements[offer.id];
  const cargo = scenario.routes[agreement.route].cargo;
  const market = Object.entries(scenario.contractMarkets.groups).find(([, group]) => group.cargos.includes(cargo))?.[0];
  const renewal = corridorExpiringBooking(scenario, run)?.id === offer.id;
  const ending = corridorClosingWindow(scenario, run);
  if (!market && !renewal && !ending) return null;
  const end = first + (offer.duration ?? 1);
  const reviews = new Set();
  if (market) {
    for (let year = first + 1; year <= end; year++) {
      const review = corridorContractPeriod(scenario, year).last + 1;
      if (review <= scenario.years) reviews.add(review);
    }
  }
  if (!reviews.size && !renewal && !ending) return null;
  return {market, cargo, first, end, years: [...reviews], last: ending ? scenario.years : Math.max(end, ...reviews),
    ...(renewal ? {renewal: true} : {}), ...(ending ? {ending: true} : {})};
}

function corridorReviewThresholds(orders, rival, lead) {
  if (!orders || !rival.orders) return null;
  const denominator = 100 * rival.orders;
  const rivalScore = 100 * rival.delivered;
  const margin = lead * rival.orders;
  return {
    hold: Math.floor(orders * (rivalScore - margin) / denominator) + 1,
    gain: Math.ceil(orders * (rivalScore + margin) / denominator),
  };
}

function corridorOrderReviewRows(scenario, side, report) {
  const review = report.nextReview;
  if (review?.phase !== "reviewed") return [];
  return review.markets.flatMap(({id, rows}) => {
    const ours = rows.find(({cargo}) => scenario.freight[cargo].owner === side);
    if (!ours) return [];
    const rival = rows.find((row) => row !== ours);
    return [{id, year: review.first, ours, rival}];
  });
}

function corridorOrderTargets(scenario, side, report) {
  return corridorOrderReviewRows(scenario, side, report).flatMap((row) => {
    const {ours, rival} = row;
    const {lead} = scenario.contractMarkets;
    const minimum = corridorReviewThresholds(ours.record.orders, rival.record, lead);
    if (!minimum) return [];
    const current = report.flow.shipments[ours.cargo];
    const alreadyDelivered = ours.record.delivered - current.delivered;
    return [{...row, current, rivalCurrent: report.flow.shipments[rival.cargo],
      hold: ours.base ? Math.max(0, minimum.hold - alreadyDelivered) : 0,
      gain: rival.base ? Math.max(0, minimum.gain - alreadyDelivered) : null}];
  });
}

function corridorCapacityOrderReview(scenario, run, report, impact) {
  const actual = report.nextReview;
  if (actual?.phase !== "reviewed" || !impact.routes.length) return [];
  const rows = actual.markets.flatMap(({rows}) => rows);
  const shipments = Object.fromEntries(rows.map(({cargo}) => [cargo, {...report.flow.shipments[cargo]}]));
  for (const {id, before, after} of impact.routes) {
    const shipment = shipments[report.flow.routes[id]?.cargo];
    // A lot allocated to a delivery route increments that cargo's shipment by the same amount.
    if (shipment) shipment.delivered += before - after;
  }
  const groups = actual.markets.filter(({rows}) => rows.some(({cargo}) => scenario.freight[cargo].owner === run.side)
    && rows.some(({cargo}) => shipments[cargo].delivered !== report.flow.shipments[cargo].delivered));
  if (!groups.length) return [];
  const orders = Object.fromEntries(rows.map(({cargo, base}) => [cargo, base]));
  const reference = corridorObserveDeliveries(scenario, run, report.year, {shipments});
  const baseline = corridorApplyContractMarket(scenario, reference, actual.first, {orders}).contractReview;
  if (baseline.phase !== "reviewed") return [];
  return groups.map(({id, rows}) => {
    const previous = baseline.markets.find(market => market.id === id).rows;
    return {id, year: actual.first, rows: rows.map(({cargo, base, change}, index) => ({
      cargo, owner: scenario.freight[cargo].owner,
      deliveries: [shipments[cargo].delivered, report.flow.shipments[cargo].delivered],
      orders: [previous[index].base + previous[index].change, base + change],
    })).sort((a, b) => Number(b.owner === run.side) - Number(a.owner === run.side))};
  });
}

function corridorRecordedOrderReviews(scenario, run, year) {
  const interval = scenario.contractMarkets?.interval;
  if (!interval || !Number.isInteger(year) || year <= interval || year > scenario.years) return [];
  const applied = run.history[year - 1];
  const last = run.history[year - 2];
  const award = applied ? applied.event.contractReview : last?.nextReview;
  if (!last || award?.first !== year || award.phase !== "reviewed") return [];
  const sample = run.history.slice(year - interval - 1, year - 1);
  if (sample.length !== interval) return [];
  return corridorOrderTargets(scenario, run.side, {nextReview: award, flow: last.flow}).map(({id, ours, rival, hold, gain}) => {
    const delivery = ({flow}, {cargo}) => {
      const {delivered, orders} = flow.shipments[cargo];
      return {delivered, orders};
    };
    return {id, year, last: last.year, applied: Boolean(applied), ours, rival, hold, gain,
      sample: sample.map(report => ({year: report.year, local: delivery(report, ours), other: delivery(report, rival)}))};
  });
}

function corridorRecordedOrderServices(scenario, run, year) {
  if (!scenario.contractMarkets || !Number.isInteger(year)) return [];
  const report = run.history[year - 1];
  const award = report?.event.contractReview;
  if (award?.phase !== "reviewed" || year < award.first || year > award.last) return [];
  const {first, last} = award;
  const preparation = corridorContractPeriod(scenario, first - 1).first;
  const settled = run.history.slice(first - 1, year);
  return corridorOrderReviewRows(scenario, run.side, {nextReview: award}).map(({id, ours}) => {
    const {cargo} = ours;
    const {delivered, orders} = report.flow.shipments[cargo];
    return {id, cargo, first, last, preparation, current: {delivered, orders}, total: {
      delivered: corridorTotal(settled, ({flow}) => flow.shipments[cargo].delivered),
      orders: corridorTotal(settled, ({flow}) => flow.shipments[cargo].orders),
    }};
  });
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
    if (ready) {
      const [a, b] = rows;
      const minimum = corridorReviewThresholds(a.record.orders, b.record, lead);
      const winner = minimum && (a.record.delivered >= minimum.gain ? a
        : a.record.delivered < minimum.hold ? b : null);
      if (winner) {
        const other = winner === a ? b : a;
        const volume = Math.min(maxTransfer, other.base);
        if (volume) {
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

function corridorContractResponseOptions(scenario, owner, cargo) {
  const dispatch = scenario.dispatch?.[owner];
  const directions = dispatch?.cargo === cargo ? Object.entries(dispatch.options).filter(([, {routes}]) =>
    routes.every(id => !scenario.routes[id].dispatchOnly)).map(([id, {routes}]) => ({type: "dispatch", id, cargo, routes})) : [];
  const recipe = scenario.industry?.recipes[cargo];
  if (!recipe) return directions;
  const suppliers = corridorRecipeInputs(recipe).flatMap(([input, ingredient]) =>
    corridorSourcingChoices(ingredient).filter(choice => choice !== "auto").map(choice =>
      ({type: "source", product: cargo, choice, ...(input === undefined ? {} : {input})})));
  return [...directions, ...suppliers];
}

function corridorWithContractResponses(run, year, choices) {
  return choices.length ? {...run, activeContractResponses: {year, choices}} : run;
}

function corridorChooseContractResponses(scenario, run, year, ordinary, funds, settle) {
  const rules = scenario.contractResponses;
  if (!rules || run.contractResponseRules !== rules.id || year < rules.firstYear || year >= scenario.years ||
      corridorContractPeriod(scenario, year).last !== year) return null;
  const review = market => corridorYearEvent(scenario, corridorObserveDeliveries(scenario, run, year, market.flow), year + 1).contractReview;
  const awards = row => row.base + row.change;
  const starting = review(ordinary);
  const decisions = [];
  const selected = [];
  let market = ordinary;
  let current = starting;
  for (const {id} of starting.markets) {
    const {rows} = current.markets.find(group => group.id === id);
    const beforeCash = corridorBook(funds ?? run.cash, market.entries);
    let best;
    for (const before of rows) {
      const {cargo} = before;
      const {owner} = scenario.freight[cargo];
      if (owner === run.side || before.change > 0) continue;
      for (const action of corridorContractResponseOptions(scenario, owner, cargo)) {
        const trial = settle(corridorWithContractResponses(run, year, [...selected, action]));
        const projection = review(trial);
        const after = projection.markets.find(group => group.id === id).rows.find(row => row.cargo === cargo);
        const gain = awards(after) - awards(before);
        if (gain <= 0) continue;
        const balance = corridorBook(funds ?? run.cash, trial.entries)[owner];
        const net = balance - beforeCash[owner];
        if (balance < 0 || (best && (gain < best.gain || (gain === best.gain && net <= best.net)))) continue;
        best = {action, owner, cargo, gain, net, trial, projection};
      }
    }
    if (!best) continue;
    selected.push(best.action);
    decisions.push({market: id, owner: best.owner, cargo: best.cargo, action: best.action});
    market = best.trial;
    current = best.projection;
  }
  if (!decisions.length) return null;
  // The comparison holds investments, reservations and the player's orders fixed.
  const changes = corridorCapacityImpact(scenario, ordinary, market);
  return {market, input: corridorWithContractResponses(run, year, selected), changes, decisions: decisions.map(decision => {
    const {market: id, owner, cargo} = decision;
    const row = review => review.markets.find(group => group.id === id).rows.find(entry => entry.cargo === cargo);
    const routes = changes.routes.filter(({id}) => {
      const product = scenario.freight[scenario.routes[id].cargo];
      return product.owner === owner || product.buyer === owner;
    });
    return {...decision, orders: [awards(row(starting)), awards(row(current))],
      delivered: [ordinary, market].map(({flow}) => flow.shipments[cargo].delivered), net: changes.cash[owner], routes};
  })};
}

function* corridorContractComparisonInputs(scenario, run, year) {
  if (!Number.isInteger(year) || year < 1 || year > Math.min(scenario.years, corridorYear(run))) return null;
  const settled = year <= run.completedYears;
  const report = settled ? run.history[year - 1] : corridorResolve(run, scenario);
  const record = settled ? corridorRecord({...run, branch: undefined, commands: run.commands.filter((command) =>
    command.year < year || (command.year === year && command.type !== "advance"))}, scenario) : null;
  const opening = record ? yield* restoreCorridorSteps(record, scenario) : run;
  if (!opening || corridorYear(opening) !== year) return null;
  return corridorComparisonMarket(scenario, opening, report);
}

function corridorComparisonMarket(scenario, opening, report) {
  const {year, event, projects, ordered} = report;
  const {marketRun: operating, stockFunds} = corridorOperatingInputs(scenario, opening, year, projects, ordered);
  const reservation = report.booking;
  const marketRun = {...operating, reservation};
  const payments = report.ledger.filter(({kind}) => kind === "booking-adjustment" || kind === "hazard-aid");
  const funds = stockFunds && (payments.length ? corridorBook(stockFunds, payments) : stockFunds);
  const inspectOwner = scenario.contractMarkets && scenario.industry?.compareSourcing ? opening.side : null;
  const clear = (input, assumptions = event, works = projects) =>
    corridorMarket(scenario, input, works, year, reservation, assumptions, funds, inspectOwner);
  return {marketRun, report, clear};
}

function corridorContractImpactFlows(scenario, original, adjusted) {
  const {limits, routes, cash} = corridorCapacityImpact(scenario, original, adjusted);
  const before = original.flow.shipments;
  const after = adjusted.flow.shipments;
  const purchases = Object.entries(scenario.freight).filter(([id, cargo]) => cargo.buyer &&
    before[id].delivered !== after[id].delivered).map(([cargo]) => ({cargo, before: before[cargo].delivered, after: after[cargo].delivered}));
  return {purchases, limits, routes, cash, delivered: [original.flow.delivered, adjusted.flow.delivered]};
}

function* corridorContractImpactForecast(scenario, run, year, group) {
  if (!Object.hasOwn(scenario.contractMarkets?.groups ?? {}, group)) return null;
  const inputs = yield* corridorContractComparisonInputs(scenario, run, year);
  const review = inputs?.report.event.contractReview?.markets.find(({id}) => id === group);
  if (!review?.rows.some(({change}) => change)) return null;
  const {marketRun, report, clear} = inputs;
  const {event} = report;
  const operating = corridorWithContractResponses(marketRun, year, report.contractResponses?.map(({action}) => action) ?? []);
  const originalOrders = {...event.orders};
  for (const {cargo, base} of review.rows) originalOrders[cargo] = base;
  const original = clear(operating, {...event, orders: originalOrders});
  const awarded = clear(operating);
  const before = original.flow.shipments;
  const after = awarded.flow.shipments;
  const products = review.rows.map(({cargo}) => ({cargo,
    orders: [before[cargo].orders, after[cargo].orders], delivered: [before[cargo].delivered, after[cargo].delivered]}));
  return {year, group, products, ...corridorContractImpactFlows(scenario, original, awarded)};
}

function* corridorContractResponseImpactForecast(scenario, run, year) {
  if (!scenario.contractResponses) return null;
  const inputs = yield* corridorContractComparisonInputs(scenario, run, year);
  const responses = inputs?.report.contractResponses;
  if (!responses?.length) return null;
  const {marketRun, report, clear} = inputs;
  const before = clear(marketRun);
  const after = clear(corridorWithContractResponses(marketRun, year, responses.map(({action}) => action)));
  const review = corridorYearEvent(scenario, corridorObserveDeliveries(scenario, marketRun, year, before.flow), year + 1).contractReview;
  const affected = new Set(responses.map(({market}) => market));
  const orders = ({base, change}) => base + change;
  const products = report.nextReview.markets.flatMap(({id, rows}, groupIndex) => {
    const original = review.markets[groupIndex].rows;
    if (!affected.has(id) && rows.every((row, index) => orders(row) === orders(original[index]))) return [];
    return rows.map((row, index) => ({cargo: row.cargo, orders: [orders(original[index]), orders(row)],
      delivered: [before, after].map(({flow}) => flow.shipments[row.cargo].delivered)}));
  });
  const ownProducts = products.filter(({cargo}) => scenario.freight[cargo].owner === run.side);
  const local = ownProducts.length ? [0, 1].map(index => corridorTotal(ownProducts, row => row.delivered[index]))
    : [before, after].map(market => corridorLongMeasure(scenario.strategy, run.side, "trade", market));
  return {year, reviewYear: report.nextReview.first, responses, products, before: before.flow, after: after.flow,
    local, ...corridorContractImpactFlows(scenario, before, after)};
}

function corridorTransitResponseWindow(scenario, run) {
  const role = scenario.strategy?.roles[run.side];
  const year = corridorYear(run);
  if (role?.measure !== null || year >= scenario.years || !run.contractResponseRules) return null;
  const {contractResponses, nextReview} = corridorResolve(run, scenario);
  if (!contractResponses?.length || !nextReview) return null;
  return {year, award: nextReview.first, last: nextReview.last, limit: role.primary,
    markets: [...new Set(contractResponses.map(({market}) => market))]};
}

function* corridorCommissioningImpactForecast(scenario, run, year, project) {
  if (!scenario.freight || !scenario.strategy || !Object.hasOwn(scenario.projects, project)) return null;
  const inputs = yield* corridorContractComparisonInputs(scenario, run, year);
  const order = inputs?.report.opened.find(({id, owner}) => id === project && owner !== run.side);
  if (!order) return null;
  const {report} = inputs;
  const ordered = order.year === year ? report : run.history[order.year - 1];
  const basis = ordered?.decisions.find(({order: choice}) => choice.id === project)?.basis;
  return {...corridorProjectImpact(scenario, run.side, order, report, corridorProjectComparison(inputs, project)), basis};
}

function corridorProjectComparison({marketRun, report, clear}, project) {
  const {year} = report;
  const operating = corridorWithContractResponses(marketRun, year, report.contractResponses?.map(({action}) => action) ?? []);
  return {before: clear(operating, report.event, report.projects.filter(({id}) => id !== project)), after: clear(operating)};
}

function corridorProjectImpact(scenario, side, order, report, {before, after}) {
  const products = Object.entries(scenario.freight).flatMap(([cargo, {owner, buyer}]) => {
    if (buyer) return [];
    const rows = [before, after].map(({flow}) => flow.shipments[cargo]);
    if (owner !== side && owner !== order.owner && rows[0].delivered === rows[1].delivered) return [];
    return [{cargo, orders: rows.map(({orders}) => orders), delivered: rows.map(({delivered}) => delivered)}];
  });
  return {year: report.year, order, products, before: before.flow, after: after.flow,
    local: [before, after].map(market => corridorLongMeasure(scenario.strategy, side, "trade", market)),
    transactions: corridorOpeningTransactions(before.entries, after.entries),
    ...corridorContractImpactFlows(scenario, before, after)};
}

function corridorOperatingProject(scenario, run, year, project) {
  if (!scenario.freight || !scenario.strategy || !Number.isInteger(year) || year > run.completedYears) return null;
  const report = run.history[year - 1];
  const order = report?.projects.find(({id, owner}) => id === project && owner === run.side);
  return order && corridorProjectYear(scenario, order) <= year ? order : null;
}

function* corridorProjectYearForecast(scenario, run, year, project) {
  const order = corridorOperatingProject(scenario, run, year, project);
  if (!order) return null;
  const inputs = yield* corridorContractComparisonInputs(scenario, run, year);
  return inputs && corridorProjectImpact(scenario, run.side, order, inputs.report, corridorProjectComparison(inputs, project));
}

function* corridorProjectPerformanceForecast(scenario, run, through, project) {
  const order = corridorOperatingProject(scenario, run, through, project);
  if (!order) return null;
  const opens = corridorProjectYear(scenario, order);
  const {side} = run;
  const net = ({entries}) => corridorTotal(entries, ({from, to, points}) =>
    (to === side ? points : 0) - (from === side ? points : 0));
  const volume = market => corridorLongMeasure(scenario.strategy, side, "trade", market);
  const record = corridorRecord({...run, branch: undefined, commands: run.commands.filter(({year}) => year <= through)}, scenario);
  const years = [];
  let impact;
  let balance = 0;
  for (const opening of restoreCorridorSteps(record, scenario)) {
    const year = corridorYear(opening);
    const report = run.history[year - 1];
    if (year < order.year) {
      yield;
      continue;
    }
    const paid = kind => corridorTotal(report.ledger, entry =>
      entry.kind === kind && entry.from === side && entry.reference === project ? entry.points : 0);
    const cost = paid("investment");
    const upkeep = paid("maintenance");
    const markets = year >= opens ? corridorProjectComparison(corridorComparisonMarket(scenario, opening, report), project) : null;
    const operating = markets ? net(markets.after) - net(markets.before) : 0;
    const lots = markets ? volume(markets.after) - volume(markets.before) : 0;
    balance += operating - cost - upkeep;
    years.push({year, lots, operating, cost, upkeep, balance});
    if (year === through) impact = corridorProjectImpact(scenario, side, order, report, markets);
    yield;
  }
  return impact && years.length === through - order.year + 1 ? {impact, review: {through, opens, years, balance,
    operating: corridorTotal(years, row => row.operating), cost: corridorTotal(years, row => row.cost),
    upkeep: corridorTotal(years, row => row.upkeep)}} : null;
}

function corridorContractImpactCalculation(scenario, run, {year, group, kind}) {
  if (kind === "project") return corridorProjectPerformanceForecast(scenario, run, year, group);
  if (kind === "project-year") return corridorProjectYearForecast(scenario, run, year, group);
  if (kind === "investment") return corridorCommissioningImpactForecast(scenario, run, year, group);
  if (kind === "response") return corridorContractResponseImpactForecast(scenario, run, year);
  return corridorContractImpactForecast(scenario, run, year, group);
}

