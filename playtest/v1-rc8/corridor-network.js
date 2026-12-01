function validateCorridorNetwork(scenario, {check, pair, points, validateRoute}) {
  const {freight, routes, regions, nodes, edges, agreements, limits} = scenario;
  check(Object.keys(freight).length > 1 && Object.hasOwn(limits, scenario.hubLimit), "network freight and hub");
  if (scenario.formats) {
    check(Object.keys(scenario.formats).length > 1 && Object.values(scenario.formats).every(({label, color}) =>
      pair(label) && /^#[0-9a-f]{6}$/i.test(color)), "freight formats");
  }
  for (const [id, cargo] of Object.entries(freight)) {
    check(Object.hasOwn(regions, cargo.owner) && nodes[cargo.origin]?.owner === cargo.owner
      && pair(cargo.label) && points(cargo.sale) && points(cargo.productionCost)
      && (cargo.buyer === undefined || (scenario.industry && cargo.owner !== cargo.buyer
        && Object.hasOwn(regions, cargo.buyer) && nodes[cargo.destination]?.owner === cargo.buyer))
      && (!scenario.formats || Object.hasOwn(scenario.formats, cargo.format)), id + " freight");
    check(Object.values(routes).some((route) => route.cargo === id), id + " routes");
  }
  for (const [id, route] of Object.entries(routes)) {
    check(Object.hasOwn(freight, route.cargo), id + " cargo");
    const cargo = freight[route.cargo];
    validateRoute(id, route, cargo.origin, cargo.buyer ? cargo.destination : scenario.destination);
    if (route.dispatchOnly) {
      check(route.since && corridorProjectRulesInclude(scenario, scenario.saveRevisions?.at(-1)?.projectRules, route.since) &&
        Object.values(scenario.dispatch?.[cargo.owner]?.options ?? {}).some(option =>
          option.since === route.since && option.routes.includes(id)), id + " dispatch-only route");
    }
  }
  for (const [id, agreement] of Object.entries(agreements)) {
    const route = routes[agreement.route];
    const lotChoices = Array.isArray(agreement.lots) ? agreement.lots : [agreement.lots];
    check(route && !route.dispatchOnly && !freight[route.cargo].buyer && freight[route.cargo].owner === agreement.buyer && agreement.buyer !== agreement.seller
      && Object.hasOwn(regions, agreement.seller) && lotChoices.length > 0 && new Set(lotChoices).size === lotChoices.length
      && lotChoices.every((lots) => points(lots) && lots > 0)
      && points(agreement.opens) && agreement.opens > 0 && agreement.opens < scenario.years
      && agreement.fees.length > 0 && agreement.fees.every(points) && new Set(agreement.fees).size === agreement.fees.length
      && route.path.some((edgeId) => nodes[edges[edgeId].from].owner === agreement.seller), id + " agreement");
    if (agreement.connection !== undefined) {
      const connection = scenario.cooperation?.connections?.[agreement.connection];
      const project = scenario.cooperation?.projects?.[agreement.connection];
      check(connection?.routes.includes(agreement.route) && project?.partners.includes(agreement.buyer) &&
        project.partners.includes(agreement.seller) && lotChoices.every((lots) => lots <= project.gains[connection.limit]), id + " feeder agreement");
    }
  }
  for (const [owner, dispatch] of Object.entries(scenario.dispatch ?? {})) {
    check(freight[dispatch.cargo]?.owner === owner && !freight[dispatch.cargo].buyer &&
      Object.keys(dispatch.options).length > 0, owner + " dispatch");
    for (const [id, option] of Object.entries(dispatch.options)) {
      check(id && id !== "auto" && pair(option.label) && option.routes.length > 0 &&
        new Set(option.routes).size === option.routes.length &&
        corridorProjectRulesInclude(scenario, scenario.saveRevisions?.at(-1)?.projectRules, option.since) &&
        option.routes.every((route) => routes[route]?.cargo === dispatch.cargo &&
          (!routes[route].since || routes[route].since === option.since)), id + " dispatch");
    }
  }
  if (scenario.industry) validateCorridorIndustry(scenario, {check, pair, points});
}

function corridorDispatch(scenario, run, year) {
  const id = run.draft.dispatch;
  if (!id || year !== corridorYear(run)) return null;
  const policy = scenario.dispatch[run.side];
  return {id, cargo: policy.cargo, routes: policy.options[id].routes};
}

const corridorProductionConstraints = new WeakMap();

function allocateCorridorNetwork(scenario, environment, reservation, year, sourcing = {}, dispatch = null, stockContext = null, responses = [], inspectOwner = null) {
  const {event, limits, rates, qualifications, projectRules} = environment;
  const remaining = {...limits};
  const shipments = Object.fromEntries(Object.keys(scenario.freight).map((id) => [id, {
    orders: event.orders[id] ?? 0, delivered: 0, unmet: event.orders[id] ?? 0, freightCost: 0,
  }]));
  const definitions = Object.entries(scenario.routes).filter(([, route]) => corridorProjectRulesInclude(scenario, projectRules, route.since));
  const routes = Object.fromEntries(definitions.map(([id, route]) => {
    const routeLimits = corridorRouteLimits(scenario, route);
    const available = (!route.dispatchOnly || dispatch?.routes.includes(id)) && corridorRouteOpen(scenario, route, year);
    return [id, {id, cargo: route.cargo, limits: routeLimits, unitCost: corridorTotal(route.rates, (key) => rates[key]),
      capacity: available ? Math.min(...routeLimits.map((key) => limits[key])) : 0, lots: 0, reserved: 0}];
  }));
  const queues = Object.fromEntries(Object.keys(shipments).map((id) => [id, []]));
  for (const route of Object.values(routes)) queues[route.cargo].push(route);
  const byCost = (a, b) => a.unitCost - b.unitCost || corridorTie(a.id, b.id);
  for (const queue of Object.values(queues)) queue.sort(byCost);
  const preferences = dispatch ? [dispatch, ...responses] : responses;
  const preferred = preferences.length ? new Set(preferences.flatMap(({routes}) => routes)) : null;
  for (const {cargo} of preferences) {
    queues[cargo].sort((a, b) => Number(preferred.has(b.id)) - Number(preferred.has(a.id)) || byCost(a, b));
  }
  const stock = stockContext?.stock;
  const manufacturing = scenario.industry && createCorridorManufacturing(scenario, sourcing, remaining, shipments, queues, preferred, stock, qualifications);
  const qualifiedOrders = manufacturing?.qualifiedOrders;
  const possible = (route) => route.capacity > route.lots && route.limits.every((id) => remaining[id] > 0);

  function load(route, requested) {
    const shipment = shipments[route.cargo];
    const lots = Math.min(requested, shipment.unmet, route.capacity - route.lots, ...route.limits.map((id) => remaining[id]));
    for (const id of route.limits) remaining[id] -= lots;
    route.lots += lots;
    shipment.delivered += lots;
    shipment.unmet -= lots;
    return lots;
  }
  function deliver(id, outbound, requested) {
    if (manufacturing && Object.hasOwn(scenario.industry.recipes, id)) {
      return manufacturing.deliver(id, outbound, requested, load);
    }
    const route = outbound.find(possible);
    return route ? load(route, requested) : 0;
  }
  if (reservation) {
    const route = routes[reservation.route];
    route.reserved = deliver(route.cargo, [route], reservation.lots);
  }

  // Rotate the first allocation slot each year. Each shipper then takes one lot per pass.
  const shippers = Object.keys(shipments).filter((id) => !scenario.freight[id].buyer).sort(corridorTie);
  const offset = (year - 1) % shippers.length;
  const order = [...shippers.slice(offset), ...shippers.slice(0, offset)];
  let moved;
  do {
    moved = 0;
    for (const id of order) {
      if (!shipments[id].unmet) continue;
      moved += deliver(id, queues[id], 1);
    }
  } while (moved > 0);

  // Store purchases use spare capacity after the last production lot.
  const shortages = inspectOwner && manufacturing ? new Map() : null;
  if (shortages) {
    for (const id of Object.keys(scenario.industry.recipes)) {
      if (scenario.freight[id].owner !== inspectOwner || !shipments[id].unmet) continue;
      const shortage = manufacturing.shortage(id, queues[id]);
      if (shortage) shortages.set(id, shortage);
    }
  }

  if (stockContext?.funds && Object.values(stock).some(({closing, target}) => closing < target)) {
    const settled = corridorNetworkTrade(scenario, environment, {shipments, routes, manufacturing: manufacturing.results, qualifiedOrders}, reservation);
    manufacturing.replenish(corridorBook(stockContext.funds, settled), load, year);
  }

  for (const route of Object.values(routes)) {
    route.cost = route.unitCost * route.lots + route.reserved * (reservation?.fee ?? 0);
    route.blockers = route.limits.filter((id) => remaining[id] === 0);
    shipments[route.cargo].freightCost += route.cost;
  }
  const rows = shippers.map((id) => shipments[id]);
  const flow = {
    orders: corridorTotal(rows, (row) => row.orders), delivered: corridorTotal(rows, (row) => row.delivered),
    unmet: corridorTotal(rows, (row) => row.unmet), freightCost: corridorTotal(Object.values(shipments), (row) => row.freightCost),
    limits, used: Object.fromEntries(Object.keys(limits).map((id) => [id, limits[id] - remaining[id]])), routes, shipments,
    ...(manufacturing ? {manufacturing: manufacturing.results} : {}),
    ...(qualifiedOrders ? {qualifiedOrders} : {}),
    ...(stock ? {stock} : {}),
  };
  if (shortages?.size) corridorProductionConstraints.set(flow, shortages);
  return flow;
}

function corridorNetworkTrade(scenario, environment, flow, reservation) {
  const entries = [];
  const add = (kind, from, to, points, reference) => {
    if (points > 0) entries.push({kind, from, to, points, reference});
  };
  const stored = flow.stock ? corridorStockReceipts(flow.stock) : {};
  for (const [id, cargo] of Object.entries(scenario.freight)) {
    const lots = flow.shipments[id].delivered;
    const forStorage = stored[id] ?? 0;
    add(cargo.buyer ? "components" : "sales", cargo.buyer ?? null, cargo.owner, (lots - forStorage) * cargo.sale, id);
    const qualified = flow.qualifiedOrders?.[id];
    if (qualified) add("qualified-sales", null, cargo.owner, qualified.lots * qualified.premium, id);
    add("stock-import", cargo.buyer ?? null, cargo.owner, forStorage * cargo.sale, id);
    add("production", cargo.owner, null, lots * cargo.productionCost, id);
  }
  for (const [id, result] of Object.entries(flow.manufacturing ?? {})) {
    for (const [input, ingredient] of corridorRecipeInputs(scenario.industry.recipes[id])) {
      const row = result.inputs?.[input] ?? result;
      add("components-local", scenario.freight[id].owner, null, row.lots.local * ingredient.local.price,
        corridorSourceKey({product: id, input}));
    }
  }
  for (const [id, row] of Object.entries(flow.stock ?? {})) {
    const {product, input} = scenario.warehouses[id];
    const recipe = scenario.industry.recipes[product];
    const local = input === undefined ? recipe.local : recipe.inputs[input].local;
    add("stock-local", row.owner, null, (row.purchases.local ?? 0) * local.price, id);
  }
  for (const [id, {lots}] of Object.entries(flow.routes)) {
    const route = scenario.routes[id];
    const {owner, buyer} = scenario.freight[route.cargo];
    for (const rate of route.rates) {
      add("freight", buyer ?? owner, scenario.rates[rate].recipient ?? null, lots * environment.rates[rate], id);
    }
  }
  if (reservation) {
    add("booking", reservation.buyer, reservation.seller, flow.routes[reservation.route].reserved * reservation.fee, reservation.route);
  }
  return entries;
}

function corridorCanOfferTwoYears(scenario, run, year, {buyer, seller}) {
  if (corridorCompletedTech(scenario, run, run.side, "recognition", year - 1)) return true;
  const track = scenario.cooperation?.trackRecord;
  return Boolean(track && corridorTrackRecord(scenario, run.history, [buyer, seller], year).years.length >= track.termYears);
}

function corridorExpiringBooking(scenario, run) {
  const {reservation, side} = run;
  const year = corridorYear(run);
  if (!reservation || reservation.year !== year || year >= scenario.years || reservation.remainingYears > 1 ||
      side !== reservation.buyer && side !== reservation.seller) return null;
  return reservation;
}

const corridorBookingAdjustmentActions = ["adjust-booking", "withdraw-booking-adjustment"];

function corridorAdjustableBooking(scenario, run) {
  const {reservation, side} = run;
  if (!scenario.bookingAdjustments || reservation?.remainingYears !== 1 ||
      reservation.year !== corridorYear(run) || ![reservation.buyer, reservation.seller].includes(side)) return null;
  return corridorCalendarSupports(scenario, run, "adjust-booking", reservation.id) ? reservation : null;
}

function corridorBookingAdjustmentPrices(reservation, lots) {
  const value = reservation.fee * lots;
  return [...new Set([0, Math.floor(value / 2), value, value * 2])];
}

function corridorBookingAdjustmentPlan(scenario, run, {type, offer}) {
  const {bookingAdjustment, ...draft} = run.draft;
  if (type === "withdraw-booking-adjustment") return bookingAdjustment ? {draft} : {reason: "invalid-command"};
  const reservation = corridorAdjustableBooking(scenario, run);
  if (!reservation || reservation.id !== offer.id || offer.lots < 1 || offer.lots > reservation.lots ||
      !corridorBookingAdjustmentPrices(reservation, offer.lots).includes(offer.contribution)) {
    return {reason: "booking-adjustment-unavailable"};
  }
  if (bookingAdjustment?.lots === offer.lots && bookingAdjustment.contribution === offer.contribution) {
    return {reason: "invalid-command"};
  }
  return {draft: {...draft, bookingAdjustment: offer}};
}

function corridorBookingAdjustmentSettlement(scenario, run, funds, baseline, settleMarket) {
  const original = corridorAdjustableBooking(scenario, run);
  if (!original) return null;
  const {id, route, buyer, seller, fee} = original;
  const proposer = run.side;
  const partner = proposer === buyer ? seller : buyer;
  const {lots, contribution} = run.draft.bookingAdjustment;
  const kept = original.lots - lots;
  const reservation = kept ? {...original, lots: kept, held: kept * fee} : null;
  const quote = {id, route, buyer, seller, proposer, partner, offered: {lots, contribution},
    kept: original.lots, released: 0, unlocked: 0, paid: 0, reason: null};
  const refused = (reason) => ({quote: {...quote, reason}});
  if (contribution + corridorBookingHold(reservation, proposer) > funds[proposer]) return refused("budget");
  const entries = contribution ? [{kind: "booking-adjustment", from: proposer, to: partner, points: contribution, reference: route}] : [];
  const settlement = settleMarket(reservation, corridorBook(funds, entries));
  const expected = corridorBook(settlement.stockFunds, settlement.market.entries);
  if (expected[proposer] < 0) return refused("budget");
  const partnerNet = expected[partner] - corridorBook(baseline.stockFunds, baseline.market.entries)[partner];
  if (partnerNet < 0) return refused("partner-loss");
  return {reservation, settlement, entries, quote: {...quote, kept, released: lots, unlocked: lots * fee, paid: contribution}};
}

function corridorNetworkOfferReason(scenario, run, year, offer) {
  const agreement = offer && Object.hasOwn(scenario.agreements, offer.id) && scenario.agreements[offer.id];
  if (!agreement || !agreement.fees.includes(offer.fee)) return "invalid-command";
  if (Array.isArray(agreement.lots) && !agreement.lots.includes(offer.lots)) return "invalid-command";
  if (run.side !== agreement.buyer && run.side !== agreement.seller) return "ownership";
  if (year < agreement.opens) return "locked";
  if (year >= scenario.years) return "late";
  if (agreement.connection) {
    const opens = corridorConnectionOpening(scenario, run.jointProjects, agreement.connection);
    if (opens === null || opens > year + 1) return "booking-connection";
  }
  if (scenario.strategy) {
    if (![1, 2].includes(offer.duration)) return "invalid-command";
    if (run.reservation?.remainingYears > 1) return "agreement-active";
    if (year + offer.duration > scenario.years) return "late";
    if (offer.duration > 1 && !corridorCanOfferTwoYears(scenario, run, year, agreement)) {
      return scenario.cooperation?.trackRecord ? "long-agreement-record" : "long-agreement";
    }
  }
  return null;
}

function corridorNetworkQuote(scenario, run, projects, closing, year, offer) {
  const reason = corridorNetworkOfferReason(scenario, run, year, offer);
  if (reason) return {eligible: false, reason};
  const {buyer, seller, lots: configuredLots, route, connection} = scenario.agreements[offer.id];
  const lots = Array.isArray(configuredLots) ? offer.lots : configuredLots;
  const duration = scenario.strategy ? offer.duration : 1;
  const next = {id: offer.id, buyer, seller, lots, route, fee: offer.fee, held: offer.fee * lots * duration, year: year + 1,
    ...(duration > 1 ? {remainingYears: duration} : {})};
  const partner = run.side === buyer ? seller : buyer;
  const cargo = scenario.routes[route].cargo;
  const delta = corridorZeros(scenario.regions);
  const periods = Array.from({length: duration}, (_, offset) => {
    const projectionYear = next.year + offset;
    const base = corridorMarket(scenario, run, projects, projectionYear, null);
    const plan = corridorMarket(scenario, run, projects, projectionYear, next);
    const comparison = corridorCapacityImpact(scenario, base, plan);
    for (const [id, points] of Object.entries(comparison.cash)) delta[id] += points;
    return {year: projectionYear, lots: plan.flow.routes[next.route].reserved,
      delivered: plan.flow.shipments[cargo].delivered - base.flow.shipments[cargo].delivered,
      displaced: corridorNetworkDisplacement(scenario, base.flow, plan.flow, route),
      ...(connection ? {connection: corridorBookingConnectionImpact(scenario, connection, base.flow, plan.flow)} : {})};
  });
  const fulfilled = corridorTotal(periods, (period) => period.lots);
  const verdict = closing[buyer] < next.held ? "budget" : fulfilled === 0 ? "capacity" : delta[partner] < 0 ? "partner-loss" : null;
  return {eligible: true, reason: verdict, next, delta, lots: fulfilled, displaced: corridorTotal(periods, (period) => period.displaced),
    delivered: corridorTotal(periods, (period) => period.delivered), ...(duration > 1 || connection ? {periods} : {})};
}

function corridorBookingConnectionImpact(scenario, connection, baseline, actual) {
  const {limit, routes} = scenario.cooperation.connections[connection];
  return {id: connection, capacity: actual.limits[limit], routes: routes.map((id) => ({
    id, before: baseline.routes[id].lots, after: actual.routes[id].lots, reserved: actual.routes[id].reserved,
  }))};
}

function corridorNetworkDisplacement(scenario, baseline, actual, reservedRoute) {
  const booked = scenario.routes[reservedRoute].cargo;
  return corridorTotal(Object.entries(baseline.shipments), ([id, row]) =>
    id === booked || scenario.freight[id].buyer ? 0 : Math.max(0, row.delivered - actual.shipments[id].delivered));
}

function corridorFormatTotals(scenario, flow, owner) {
  const totals = Object.fromEntries(Object.keys(scenario.formats).map((id) => [id, {orders: 0, delivered: 0}]));
  for (const [id, cargo] of Object.entries(scenario.freight)) {
    if (owner && cargo.owner !== owner) continue;
    const {orders, delivered} = flow.shipments[id];
    totals[cargo.format].orders += orders;
    totals[cargo.format].delivered += delivered;
  }
  return totals;
}

function corridorNetworkInvestment(scenario, owner, base, plan, cashDelta, years) {
  const difference = plan.flow.delivered - base.flow.delivered;
  const local = corridorTotal(Object.entries(scenario.freight), ([id, cargo]) => cargo.owner === owner && !cargo.buyer
    ? plan.flow.shipments[id].delivered - base.flow.shipments[id].delivered : 0);
  return {score: local * 6 + difference * 2 + cashDelta - years, more: difference, background: 0, savings: 0, local, cashDelta};
}
