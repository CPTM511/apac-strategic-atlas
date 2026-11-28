const corridorRules = "corridor-v1";
const corridorForecasts = new WeakMap();
const corridorOpeningImpacts = new WeakMap();
const corridorEventMeasures = new WeakMap();
const corridorActions = ["order", "cancel", "request", "withdraw", "advance"];
const corridorProjectYear = (scenario, order) => order.year + scenario.projects[order.id].years - 1;
const corridorOwner = (scenario, id) => scenario.nodes[scenario.projects[id].node].owner;
const corridorYear = (run) => run.completedYears + 1;
const corridorFinished = (run, scenario = corridorScenario) => run.completedYears >= scenario.years;
const corridorTie = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const corridorTotal = (items, value) => items.reduce((sum, item) => sum + value(item), 0);
const corridorZeros = (obj) => Object.fromEntries(Object.keys(obj).map((id) => [id, 0]));
const corridorRulesVersion = (scenario) => scenario.rulesetVersion ?? corridorRules;
function corridorYearEvent(scenario, run, year) {
  const event = scenario.events[year - 1];
  if (!event) return event;
  const scheduled = scenario.marketCycles ? corridorApplyMarketCycle(scenario, run, year, event) : event;
  return scenario.contractMarkets ? corridorApplyContractMarket(scenario, run, year, scheduled) : scheduled;
}
const corridorEdgeLimits = (edge) => [edge.limit, ...(edge.additionalLimits ?? [])];
const corridorRouteLimits = (scenario, route) => [...new Set(route.path.flatMap((id) => corridorEdgeLimits(scenario.edges[id])))];
const corridorRoutes = (scenario) => scenario.background?.route
  ? {...scenario.routes, [scenario.background.route.id]: scenario.background.route} : scenario.routes;
const corridorFlowRoutes = (flow) => flow.background?.route
  ? {[flow.background.route.id]: flow.background.route, ...flow.routes} : flow.routes;
const corridorNodeOpen = (scenario, id, year) => (scenario.nodes[id].opens ?? 1) <= year;
const corridorRouteOpen = (scenario, route, year) => !scenario.commissioning || route.path.every((id) => {
  const {from, to} = scenario.edges[id];
  return corridorNodeOpen(scenario, from, year) && corridorNodeOpen(scenario, to, year);
});

function validateCorridorScenario(scenario) {
  const {regions, limits, nodes, edges, routes, rates, cargo, background, booking} = scenario;
  const destination = scenario.freight ? scenario.destination : cargo.destination;
  const pair = (label) => Array.isArray(label) && label.length === 2 && label.every((value) => typeof value === "string" && value.length);
  const points = (value) => Number.isSafeInteger(value) && value >= 0;
  const year = (value) => points(value) && value > 0 && value <= scenario.years;
  const deltas = (fields, valid) => Object.entries(fields ?? {}).every(([id, value]) => Object.hasOwn(valid, id) && Number.isSafeInteger(value));
  const check = (condition, subject) => { if (!condition) throw new Error("Invalid corridor configuration: " + subject); };
  function validateRoute(id, route, origin, end = destination) {
    let node = origin;
    check(route.path.length > 0, id + " path");
    for (const edgeId of route.path) {
      check(edges[edgeId]?.from === node, id + " path");
      node = edges[edgeId].to;
    }
    check(node === end && pair(route.label) && route.rates.every((rate) => Object.hasOwn(rates, rate)), id);
  }
  check(scenario.events.length === scenario.years && scenario.goals.fromYear <= scenario.years, "calendar");
  if (scenario.calendarStart !== undefined) {
    check(points(scenario.calendarStart) && scenario.baselineYear === scenario.calendarStart, "calendar start");
  }
  for (const entry of scenario.commissioning ?? []) {
    check(year(entry.year) && pair(entry.label) && Object.hasOwn(scenario.sources, entry.source)
      && deltas(entry.limits, limits) && Object.values(entry.limits ?? {}).every(points), "commissioning");
  }
  check(Object.hasOwn(nodes, destination), "destination");
  if (!scenario.freight) {
    check(Object.hasOwn(regions, cargo.owner) && Object.hasOwn(nodes, cargo.origin)
      && points(cargo.sale) && points(cargo.productionCost), "cargo");
    check(Object.hasOwn(regions, background.owner) && Object.hasOwn(limits, background.limit)
      && points(background.revenue) && points(background.cost), "background");
    check(Object.hasOwn(routes, booking.route) && Object.hasOwn(regions, booking.buyer)
      && Object.hasOwn(regions, booking.seller) && booking.buyer !== booking.seller
      && points(booking.lots) && booking.lots > 0 && points(booking.fee), "booking");
  }
  for (const [id, region] of Object.entries(regions)) {
    const opening = scenario.openings[id];
    check(opening && Object.keys(limits).every((key) => points(opening[key])) && pair(region.label) && pair(region.intro)
      && (region.focus === undefined || Object.hasOwn(scenario.focusAreas ?? {}, region.focus))
      && points(region.opening) && points(region.income) && points(region.overhead), id);
    check(region.first.every((project) => Object.hasOwn(scenario.projects, project) && corridorOwner(scenario, project) === id), id + " first projects");
  }
  if (scenario.theaters) {
    const groups = Object.values(scenario.theaters);
    const grouped = groups.flatMap((group) => group.regions);
    check(Object.hasOwn(scenario.theaters, scenario.openingTheater) && groups.every(({label, bounds, regions: sides}) =>
      pair(label) && bounds?.length === 2 && bounds.every((point) => point.length === 2 && point.every(Number.isFinite))
      && sides.length > 0) && grouped.length === Object.keys(regions).length
      && new Set(grouped).size === grouped.length && grouped.every((id) => Object.hasOwn(regions, id)), "regional groups");
  }
  for (const [id, node] of Object.entries(nodes)) {
    if (id === destination) continue;
    check((node.owner === null || Object.hasOwn(regions, node.owner)) && Object.hasOwn(limits, node.limit) && pair(node.label)
      && node.point?.length === 2 && node.point.every(Number.isFinite)
      && (node.type === undefined || Object.hasOwn(developmentTypes, node.type))
      && (node.opens === undefined || (scenario.commissioning && year(node.opens))), id);
  }
  for (const [id, edge] of Object.entries(edges)) {
    check(Object.hasOwn(nodes, edge.from) && Object.hasOwn(nodes, edge.to) && corridorEdgeLimits(edge).every((key) => Object.hasOwn(limits, key)), id);
  }
  if (scenario.freight) validateCorridorNetwork(scenario, {check, pair, points, validateRoute});
  else {
    for (const [id, route] of Object.entries(routes)) validateRoute(id, route, cargo.origin);
    if (background.route) {
      const {id, origin} = background.route;
      check(typeof id === "string" && id && !Object.hasOwn(routes, id) && nodes[origin]?.owner === background.owner, "secondary freight origin");
      validateRoute(id, background.route, origin);
      check(corridorRouteLimits(scenario, background.route).includes(background.limit), id + " shared limit");
    }
  }
  for (const [id, rate] of Object.entries(rates)) {
    check(points(rate.points) && (rate.recipient == null || Object.hasOwn(regions, rate.recipient)), id);
  }
  for (const [id, p] of Object.entries(scenario.projects)) {
    check(nodes[p.node]?.owner && p.plot && points(p.cost) && points(p.years) && p.years > 0
      && points(p.upkeep) && pair(p.label) && pair(p.detail)
      && (nodes[p.node].opens === undefined || (year(p.available) && p.available >= nodes[p.node].opens))
      && deltas(p.limits, limits) && deltas(p.rates, rates), id);
    if (p.requiresProject !== undefined) {
      const prerequisite = Object.hasOwn(scenario.projects, p.requiresProject) && scenario.projects[p.requiresProject];
      check(prerequisite && nodes[prerequisite.node]?.owner === nodes[p.node].owner
        && p.available > prerequisite.available + prerequisite.years - 1, id + " prerequisite");
    }
    if (p.relief !== undefined) {
      check(scenario.strategy && deltas(p.relief, limits)
        && Object.values(p.relief).every((amount) => amount > 0), id + " disruption protection");
    }
  }
  if (scenario.developmentPaths) {
    for (const side of Object.keys(regions)) {
      const paths = scenario.developmentPaths[side];
      check(Array.isArray(paths) && paths.length === 2 && new Set(paths.map(({id}) => id)).size === 2, side + " development paths");
      const foundations = [];
      for (const path of paths) {
        check(pair(path.label) && path.projects.length === 2
          && path.projects.every((id) => Object.hasOwn(scenario.projects, id) && corridorOwner(scenario, id) === side), side + " path projects");
        const [foundation, expansion] = path.projects.map((id) => scenario.projects[id]);
        check(foundation.available === 1 && expansion.requiresProject === path.projects[0]
          && foundation.node === expansion.node, side + " path progression");
        foundations.push(foundation);
      }
      check(new Set(paths.flatMap(({projects}) => projects)).size === 4
        && foundations[0].node === foundations[1].node && foundations[0].plot === foundations[1].plot, side + " shared development site");
    }
  }
  const externalFreight = scenario.freight && Object.keys(scenario.freight).filter((id) => !scenario.freight[id].buyer);
  for (const event of scenario.events) {
    const orders = externalFreight ? Object.keys(event.orders).length === externalFreight.length
      && externalFreight.every((id) => points(event.orders[id])) : points(event.orders) && points(event.background);
    check(orders && deltas(event.limits, limits) && pair(event.label), "event");
  }
  if (scenario.strategy) validateCorridorLong(scenario, {check, pair, points});
  if (scenario.power) validateCorridorPower(scenario, {check, pair, points});
  if (scenario.warehouses) validateCorridorWarehouses(scenario, {check, pair, points});
  if (scenario.cooperation) validateCorridorCooperation(scenario, {check, pair, points, year});
  if (scenario.marketCycles) validateCorridorMarketCycles(scenario, {check, pair, year});
  if (scenario.contractMarkets) validateCorridorContracts(scenario, {check, pair, points});
  if (scenario.saveRevisions) {
    const revisions = scenario.saveRevisions;
    check(Array.isArray(revisions) && revisions.length > 1, "save revisions");
    const last = revisions.at(-1);
    check(last.scenarioVersion === scenario.version && last.rulesetVersion === corridorRulesVersion(scenario) &&
      new Set(revisions.map(({scenarioVersion}) => scenarioVersion)).size === revisions.length &&
      new Set(revisions.map(({rulesetVersion}) => rulesetVersion)).size === revisions.length &&
      revisions.every(({scenarioVersion, rulesetVersion}) => typeof scenarioVersion === "string" && scenarioVersion &&
        typeof rulesetVersion === "string" && rulesetVersion), "save revisions");
    check(!revisions[0].type && !revisions[0].offers && !revisions[0].field, "base save revision");
    const introduced = new Set();
    const offersByType = {request: scenario.agreements, "co-invest": scenario.cooperation?.projects};
    for (const {type, offers, field} of revisions.slice(1)) {
      if (type === "order" && field === "followup") {
        check(!offers && !introduced.has(field), "save revision follow-up");
        introduced.add(field);
        continue;
      }
      check(!field && Object.hasOwn(offersByType, type) && Array.isArray(offers) && offers.length > 0, "save revision commands");
      for (const id of offers) {
        const key = type + "/" + id;
        check(Object.hasOwn(offersByType[type] ?? {}, id) && !introduced.has(key), "save revision offer");
        introduced.add(key);
      }
    }
  }
  return scenario;
}

function corridorDraft(scenario) {
  const draft = scenario.strategy ? corridorLongDraft() : {project: null, booking: false};
  if (scenario.cooperation) draft.joint = null;
  if (scenario.dispatch) draft.dispatch = null;
  return draft;
}

function newCorridor(side, runId, seed, scenario = corridorScenario) {
  return {
    side, runId, seed, completedYears: 0, revision: 0,
    cash: Object.fromEntries(Object.entries(scenario.regions).map(([id, r]) => [id, r.opening])),
    projects: [], history: [], commands: [],
    draft: corridorDraft(scenario), reservation: null,
    ...(scenario.strategy ? {research: []} : {}),
    ...(scenario.industry ? {sourcing: {}} : {}),
    ...(scenario.power ? {powerPlan: null} : {}),
    ...(scenario.warehouses ? {stockPlans: {}} : {}),
    ...(scenario.cooperation ? {jointProjects: []} : {}),
  };
}

function corridorAvailable(run, owner, scenario = corridorScenario) {
  const held = run.reservation?.buyer === owner ? run.reservation.held : 0;
  const staged = run.side === owner && run.draft.project ? scenario.projects[run.draft.project].cost : 0;
  const strategy = scenario.strategy && run.side === owner ? corridorLongDraftCost(scenario, run) : 0;
  return run.cash[owner] - held - staged - strategy;
}

function corridorProjectReason(run, owner, id, scenario = corridorScenario) {
  const p = Object.hasOwn(scenario.projects, id) && scenario.projects[id];
  if (!p || corridorOwner(scenario, id) !== owner) return "ownership";
  const year = corridorYear(run);
  if (year > scenario.years) return "completed";
  if (p.available > year) return "locked";
  if (year + p.years - 1 > scenario.years) return "late";
  if (run.projects.some((order) => {
    const other = scenario.projects[order.id];
    return other.node === p.node && other.plot === p.plot;
  })) return "plot";
  if (p.requiresProject && !run.projects.some((order) => order.id === p.requiresProject &&
      corridorProjectYear(scenario, order) < year)) return "project-prerequisite";
  if (owner === run.side && run.draft.project) return "year-limit";
  if (run.projects.filter((order) => corridorOwner(scenario, order.id) === owner &&
      corridorProjectYear(scenario, order) >= year).length >= scenario.maxConstruction) return "construction";
  if (p.cost > corridorAvailable(run, owner, scenario)) return "budget";
  return null;
}

function corridorEnvironment(scenario, run, projects, year, event = corridorYearEvent(scenario, run, year), omitReliefOwner) {
  const limits = {...scenario.openings[run.side]};
  const rates = Object.fromEntries(Object.entries(scenario.rates).map(([id, rate]) => [id, rate.points]));
  const projectRelief = {};
  for (const entry of scenario.commissioning ?? []) {
    if (entry.year > year) continue;
    for (const [id, amount] of Object.entries(entry.limits ?? {})) limits[id] += amount;
  }
  for (const order of projects) {
    if (corridorProjectYear(scenario, order) > year) continue;
    const project = scenario.projects[order.id];
    for (const [id, delta] of Object.entries(project.limits ?? {})) limits[id] += delta;
    for (const [id, delta] of Object.entries(project.rates ?? {})) rates[id] += delta;
    if (project.relief && order.owner !== omitReliefOwner) for (const [id, amount] of Object.entries(project.relief)) {
      projectRelief[id] = (projectRelief[id] ?? 0) + amount;
    }
  }
  const jointOrders = run.jointProjects ?? [];
  for (const order of jointOrders) {
    if (corridorJointOpening(scenario, order) > year) continue;
    for (const [id, amount] of Object.entries(scenario.cooperation.projects[order.id].gains)) limits[id] += amount;
  }
  const relief = scenario.strategy ? corridorLongEffects(scenario, run, year, limits, rates) : null;
  for (const [id, delta] of Object.entries(event.limits ?? {})) {
    limits[id] += delta < 0 ? Math.min(0, delta + (relief?.[id] ?? 0) + (projectRelief[id] ?? 0)) : delta;
  }
  if (scenario.cooperation?.connections) {
    for (const [id, {limit}] of Object.entries(scenario.cooperation.connections)) {
      const opens = corridorConnectionOpening(scenario, jointOrders, id);
      if (opens === null || opens > year) limits[limit] = 0;
    }
  }
  for (const id of Object.keys(limits)) limits[id] = Math.max(0, limits[id]);
  for (const id of Object.keys(rates)) rates[id] = Math.max(0, rates[id]);
  return {event, limits, rates};
}

function corridorDevelopmentRelief(scenario, run, projects, year, event) {
  if (!event.limits) return [];
  const live = projects.filter((order) => order.owner === run.side && corridorProjectYear(scenario, order) <= year);
  const affected = new Set(live.flatMap(({id}) => Object.keys(scenario.projects[id].relief ?? {})).filter((id) => event.limits[id] < 0));
  if (!affected.size) return [];
  const base = corridorEnvironment(scenario, run, projects, year, event, run.side).limits;
  const protectedLimits = corridorEnvironment(scenario, run, projects, year, event).limits;
  return [...affected].map((id) => ({id, amount: protectedLimits[id] - base[id]})).filter(({amount}) => amount > 0);
}

function corridorAllocate(scenario, environment, reservation) {
  const {event, limits, rates} = environment;
  const remaining = {...limits};
  const routeRows = Object.entries(scenario.routes).map(([id, route]) => ({
    id, limits: corridorRouteLimits(scenario, route),
    unitCost: corridorTotal(route.rates, (rate) => rates[rate]), lots: 0, reserved: 0,
  }));
  const routes = Object.fromEntries(routeRows.map((route) => [route.id, route]));
  let unmet = event.orders;

  function allocate(route, requested) {
    const lots = Math.min(requested, unmet, ...route.limits.map((id) => remaining[id]));
    for (const id of route.limits) remaining[id] -= lots;
    route.lots += lots;
    unmet -= lots;
    return lots;
  }

  if (reservation) {
    const route = routes[reservation.route];
    route.reserved = allocate(route, reservation.lots);
  }
  const secondaryRoute = scenario.background.route;
  const backgroundLimits = secondaryRoute ? corridorRouteLimits(scenario, secondaryRoute) : [scenario.background.limit];
  const backgroundCapacity = Math.min(...backgroundLimits.map((id) => remaining[id]));
  const background = Math.min(event.background, backgroundCapacity);
  for (const id of backgroundLimits) remaining[id] -= background;
  routeRows.sort((a, b) => a.unitCost - b.unitCost || corridorTie(a.id, b.id));

  for (const route of routeRows) {
    route.capacity = Math.min(...route.limits.map((id) => limits[id] - (backgroundLimits.includes(id) ? background : 0)));
    allocate(route, unmet);
    route.cost = route.lots * route.unitCost + route.reserved * (reservation?.fee ?? 0);
  }
  const used = Object.fromEntries(Object.keys(limits).map((id) => [id, limits[id] - remaining[id]]));
  for (const route of routeRows) route.blockers = route.limits.filter((id) => remaining[id] === 0);
  const otherFreight = {demand: event.background, delivered: background, unmet: event.background - background};
  if (secondaryRoute) {
    const unitCost = corridorTotal(secondaryRoute.rates, (id) => rates[id]);
    otherFreight.route = {id: secondaryRoute.id, limits: backgroundLimits, unitCost, lots: background, reserved: 0,
      capacity: backgroundCapacity, cost: unitCost * background,
      blockers: backgroundLimits.filter((id) => used[id] === limits[id])};
  }
  return {
    orders: event.orders, delivered: event.orders - unmet, unmet, limits, used, routes,
    freightCost: corridorTotal(routeRows, (route) => route.cost),
    background: otherFreight,
  };
}

function corridorTrade(scenario, environment, flow, reservation) {
  const lines = [];
  const add = (kind, from, to, points, reference) => {
    if (points > 0) lines.push({kind, from, to, points, reference});
  };
  const freight = (owner, route, row) => {
    for (const rate of route.rates) {
      add("freight", owner, scenario.rates[rate].recipient ?? null, row.lots * environment.rates[rate], row.id);
    }
  };
  const {cargo, background} = scenario;
  add("sales", null, cargo.owner, flow.delivered * cargo.sale);
  add("production", cargo.owner, null, flow.delivered * cargo.productionCost);
  for (const [id, route] of Object.entries(scenario.routes)) freight(cargo.owner, route, flow.routes[id]);
  if (background.route) {
    add("sales", null, background.owner, flow.background.delivered * background.revenue, background.route.id);
    add("production", background.owner, null, flow.background.delivered * background.cost, background.route.id);
    freight(background.owner, background.route, flow.background.route);
  } else {
    add("background", null, background.owner, flow.background.delivered * background.revenue);
    add("handling", background.owner, null, flow.background.delivered * background.cost);
  }
  if (reservation) {
    const lots = flow.routes[reservation.route].reserved;
    add("booking", reservation.buyer, reservation.seller, lots * reservation.fee, reservation.route);
  }
  return lines;
}

function corridorBook(opening, entries) {
  const closing = {...opening};
  for (const entry of entries) {
    if (entry.from !== null) closing[entry.from] -= entry.points;
    if (entry.to !== null) closing[entry.to] += entry.points;
  }
  return closing;
}

function corridorMarket(scenario, run, projects, year, reservation, event, stockFunds) {
  const base = corridorEnvironment(scenario, run, projects, year, event);
  const power = scenario.power && allocateCorridorPower(scenario, run, base, year);
  const environment = power ? {...base, limits: power.limits} : base;
  if (scenario.freight) {
    const dispatch = scenario.dispatch ? corridorDispatch(scenario, run, year) : null;
    const stock = scenario.warehouses ? {stock: corridorStockState(scenario, run, environment.limits, year),
      funds: stockFunds && (power ? corridorBook(stockFunds, power.entries) : stockFunds)} : null;
    const flow = allocateCorridorNetwork(scenario, environment, reservation, year, run.sourcing, dispatch, stock);
    const entries = corridorNetworkTrade(scenario, environment, flow, reservation);
    if (power) {
      flow.power = power.report;
      entries.push(...power.entries);
    }
    return {flow, entries};
  }
  const flow = corridorAllocate(scenario, environment, reservation);
  const entries = corridorTrade(scenario, environment, flow, reservation);
  return {flow, entries};
}

function corridorOtherOrder(scenario, run, year) {
  const previous = run.history.at(-1);
  if (!previous) return [];
  const options = new Map();
  const baselines = new Map();
  const priorOrders = previous.flow.shipments
    ? {orders: Object.fromEntries(Object.entries(previous.flow.shipments).filter(([id]) => !scenario.freight[id].buyer)
      .map(([id, row]) => [id, row.orders]))}
    : {orders: previous.flow.orders, background: previous.flow.background.demand};
  for (const [id, project] of Object.entries(scenario.projects)) {
    const owner = corridorOwner(scenario, id);
    if (owner === run.side || corridorProjectReason(run, owner, id, scenario)) continue;
    const order = {id, owner, year};
    const due = corridorProjectYear(scenario, order);
    const announced = corridorYearEvent(scenario, run, due);
    const event = scenario.marketCycles ? announced : {...announced, ...priorOrders};
    const booked = due === year ? run.reservation : null;
    if (!baselines.has(due)) baselines.set(due, corridorMarket(scenario, run, run.projects, due, booked, event));
    const base = baselines.get(due);
    const plan = corridorMarket(scenario, run, [...run.projects, order], due, booked, event);
    const balance = corridorZeros(scenario.regions);
    const cashDelta = corridorBook(balance, plan.entries)[owner] - corridorBook(balance, base.entries)[owner] - project.upkeep;
    let score, basis;
    if (scenario.freight) ({score, ...basis} = corridorNetworkInvestment(scenario, owner, base, plan, cashDelta, project.years));
    else {
      const more = plan.flow.delivered - base.flow.delivered;
      const background = owner === scenario.background.owner ? plan.flow.background.delivered - base.flow.background.delivered : 0;
      const savings = owner === scenario.cargo.owner ? base.flow.freightCost - plan.flow.freightCost : 0;
      const ownFreight = scenario.background.route && owner === scenario.background.owner;
      score = (ownFreight ? 0 : more * 8) + background * 4 + savings + cashDelta - project.years;
      basis = {more, background, savings, cashDelta};
    }
    const best = options.get(owner);
    if (score > 0 && (!best || score > best.score || score === best.score && corridorTie(id, best.order.id) < 0)) {
      options.set(owner, {order, score, basis: {year: scenario.marketCycles ? due : previous.year, ...basis}});
    }
  }
  return [...options.values()].sort((a, b) => corridorTie(a.order.owner, b.order.owner));
}

function corridorQuote(scenario, run, projects, closing, year) {
  if (scenario.freight) return run.draft.booking
    ? corridorNetworkQuote(scenario, run, projects, closing, year, run.draft.booking) : {eligible: false};
  const {booking} = scenario;
  if (run.side !== booking.buyer && run.side !== booking.seller) return {reason: "ownership", eligible: false};
  if (year < booking.opens) return {reason: "locked", eligible: false};
  if (year >= scenario.years) return {reason: "late", eligible: false};
  const next = {...booking, year: year + 1, held: booking.fee * booking.lots};
  const base = corridorMarket(scenario, run, projects, next.year, null);
  const plan = corridorMarket(scenario, run, projects, next.year, next);
  const zero = corridorZeros(scenario.regions);
  const without = corridorBook(zero, base.entries);
  const withBooking = corridorBook(zero, plan.entries);
  const delta = Object.fromEntries(Object.keys(zero).map((id) => [id, withBooking[id] - without[id]]));
  const lots = plan.flow.routes[next.route].reserved;
  const other = run.side === booking.buyer ? booking.seller : booking.buyer;
  const displaced = base.flow.background.delivered - plan.flow.background.delivered;
  const reason = closing[booking.buyer] < next.held ? "budget"
    : lots === 0 ? "capacity" : delta[other] < 0 ? "partner-loss" : null;
  return {eligible: true, reason, next, delta, lots, displaced, delivered: plan.flow.delivered - base.flow.delivered};
}

function corridorFixedEntries(scenario, run, projects, ordered, operations, year) {
  const entries = [];
  for (const [id, region] of Object.entries(scenario.regions)) {
    if (region.income) entries.push({kind: "income", from: null, to: id, points: region.income});
    if (region.overhead) entries.push({kind: "overhead", from: id, to: null, points: region.overhead});
  }
  for (const p of ordered) {
    entries.push({kind: "investment", from: p.owner, to: null, points: scenario.projects[p.id].cost, reference: p.id});
  }
  for (const p of projects) {
    const points = scenario.projects[p.id].upkeep;
    if (points && corridorProjectYear(scenario, p) <= year) {
      entries.push({kind: "maintenance", from: p.owner, to: null, points, reference: p.id});
    }
  }
  if (operations) entries.push(...operations.entries);
  if (scenario.cooperation) entries.push(...corridorJointUpkeep(scenario, run, year));
  return entries;
}

function corridorOperatingInputs(scenario, run, year, projects, ordered) {
  const operations = scenario.strategy ? corridorLongOperations(scenario, run, ordered, year) : null;
  const marketRun = operations ? {...run, research: operations.research, activePolicy: operations.policy} : run;
  const carry = scenario.strategy ? corridorAgreementRemainder(run.reservation) : null;
  const fixed = corridorFixedEntries(scenario, marketRun, projects, ordered, operations, year);
  const stockFunds = scenario.warehouses ? corridorBook(run.cash, fixed) : null;
  if (stockFunds && carry) stockFunds[carry.buyer] -= carry.held;
  return {operations, marketRun, carry, fixed, stockFunds};
}

const corridorObserveDeliveries = (scenario, run, year, flow) =>
  scenario.contractMarkets ? {...run, contractObservation: {year, flow}} : run;

function corridorNextBookingRun(run, year, flow, jointProjects) {
  if (!jointProjects && !flow.stock) return run;
  return {...run, ...(jointProjects ? {jointProjects} : {}),
    ...(flow.stock ? {stockProjection: {year: year + 1, stock: flow.stock}} : {})};
}

function corridorResolve(run, scenario = corridorScenario) {
  const regionalReview = scenario.cooperation?.regionalReview;
  const cached = regionalReview && corridorForecasts.get(run);
  if (cached?.scenario === scenario) return cached.report;
  const year = corridorYear(run);
  const decisions = corridorOtherOrder(scenario, run, year);
  const player = run.draft.project ? [{id: run.draft.project, owner: run.side, year}] : [];
  const ordered = [...player, ...decisions.map(({order}) => order)];
  const projects = [...run.projects, ...ordered];
  const opened = projects.filter((p) => corridorProjectYear(scenario, p) === year);
  const active = run.reservation;
  const {operations, marketRun: operating, carry, fixed, stockFunds} = corridorOperatingInputs(scenario, run, year, projects, ordered);
  const event = corridorYearEvent(scenario, run, year);
  const market = corridorMarket(scenario, operating, projects, year, active, event, stockFunds);
  const {flow} = market;
  // Negotiations for the following turn can use deliveries already determined in this settlement.
  const marketRun = corridorObserveDeliveries(scenario, operating, year, flow);
  const dispatch = scenario.dispatch && corridorDispatch(scenario, run, year);
  const entries = [...market.entries];
  const joint = scenario.cooperation ? corridorJointYear(scenario, marketRun, projects, year, market, stockFunds) : null;
  const eventBasis = (scenario.freight || scenario.background?.route) && event.limits
    ? corridorMarket(scenario, marketRun, projects, year, active, {...event, limits: {}}, stockFunds) : null;
  const eventImpact = eventBasis && corridorCapacityImpact(scenario, eventBasis, {flow, entries});
  const developmentRelief = scenario.developmentPaths ? corridorDevelopmentRelief(scenario, marketRun, projects, year, event) : null;
  const pledged = active ? flow.routes[active.route].reserved : 0;

  entries.push(...fixed);
  const beforeFunding = corridorBook(run.cash, entries);
  const regional = regionalReview && corridorRegionalReviewYear(scenario, year);
  const regionalOffers = scenario.cooperation?.regionalOffers;
  const negotiation = regional && regionalOffers;
  const rival = negotiation ? corridorRegionalInvestment(scenario, marketRun, projects, beforeFunding, year, carry) : null;
  const invitation = negotiation ? corridorRegionalInvitation(scenario, marketRun, projects, beforeFunding, year, carry, rival) : null;
  const jointQuote = joint && run.draft.joint ? corridorJointQuote(scenario, marketRun, projects, beforeFunding, year, run.draft.joint, carry, rival) : null;
  const accepted = jointQuote?.order && !jointQuote.reason ? jointQuote.order : null;
  const funding = accepted ? corridorJointEntries("joint-funding", accepted.contributions, accepted.id) : [];
  entries.push(...funding);
  const afterPlayerFunding = accepted ? corridorBook(beforeFunding, funding) : beforeFunding;
  const jointRun = accepted ? {...marketRun, jointProjects: [...run.jointProjects, accepted]} : marketRun;
  const committedPartner = negotiation && accepted ? jointQuote.partner : undefined;
  const initiative = !regional ? null : negotiation && !accepted ? rival
    : corridorRegionalInvestment(scenario, jointRun, projects, afterPlayerFunding, year, carry, committedPartner);
  const regionalFunding = initiative ? corridorJointEntries("joint-funding", initiative.order.contributions, initiative.order.id) : [];
  entries.push(...regionalFunding);
  const closing = initiative ? corridorBook(afterPlayerFunding, regionalFunding) : afterPlayerFunding;
  const jointProjects = initiative ? [...jointRun.jointProjects, initiative.order] : jointRun.jointProjects;
  const bookingRun = corridorNextBookingRun(marketRun, year, flow, accepted || initiative ? jointProjects : null);
  const quote = corridorQuote(scenario, bookingRun, projects, closing, year);
  const signed = run.draft.booking && quote.eligible && !quote.reason ? quote.next : null;
  const playerOpening = new Set(opened.filter(({owner}) => owner === run.side).map(({id}) => id));
  const before = playerOpening.size
    ? corridorMarket(scenario, marketRun, projects.filter(({id}) => !playerOpening.has(id)), year, active, event, stockFunds) : {flow, entries};
  const withoutBooking = active ? corridorMarket(scenario, marketRun, projects, year, null, event, stockFunds).flow : flow;
  const impact = {
    freightCost: flow.freightCost - before.flow.freightCost,
    delivered: flow.delivered - before.flow.delivered,
    transferred: corridorTotal(entries, ({kind, to, points}) => kind === "freight" && to !== null ? points : 0)
      - corridorTotal(before.entries, ({kind, to, points}) => kind === "freight" && to !== null ? points : 0),
  };
  if (scenario.formats && playerOpening.size) {
    const baseFormats = corridorFormatTotals(scenario, before.flow);
    const newFormats = corridorFormatTotals(scenario, flow);
    impact.formats = Object.fromEntries(Object.keys(scenario.formats).map((id) =>
      [id, newFormats[id].delivered - baseFormats[id].delivered]));
    impact.capacity = Object.keys(flow.limits).filter((id) => flow.limits[id] !== before.flow.limits[id])
      .map((id) => ({id, before: before.flow.limits[id], after: flow.limits[id]}));
  }
  const bookedConnection = active && scenario.agreements?.[active.id]?.connection;
  const booking = active ? {...active, used: pledged, paid: pledged * active.fee, released: active.held - pledged * active.fee - (carry?.held ?? 0),
    displaced: scenario.freight ? corridorNetworkDisplacement(scenario, withoutBooking, flow, active.route)
      : withoutBooking.background.delivered - flow.background.delivered, ...(carry ? {heldNext: carry.held} : {}),
    ...(bookedConnection ? {connection: corridorBookingConnectionImpact(scenario, bookedConnection, withoutBooking, flow)} : {})} : null;
  const nextReview = scenario.contractMarkets && year < scenario.years && year % scenario.contractMarkets.interval === 0
    ? corridorYearEvent(scenario, marketRun, year + 1).contractReview : null;
  const report = {
    year, event, flow, opening: {...run.cash}, closing, projects, ordered, opened, decisions, impact,
    ledger: entries.map((entry, index) => ({id: year + "/" + (index + 1), ...entry})),
    booking, request: run.draft.booking ? {accepted: Boolean(signed), reason: quote.reason} : null,
    ...(dispatch ? {dispatch: {id: dispatch.id, cargo: dispatch.cargo,
      preferred: corridorTotal(dispatch.routes, (id) => flow.routes[id].lots),
      total: flow.shipments[dispatch.cargo].delivered}} : {}),
    ...(eventImpact ? {eventImpact} : {}),
    ...(nextReview ? {nextReview} : {}),
    ...(developmentRelief?.length ? {developmentRelief} : {}),
    ...(operations ? {operations} : {}),
    ...(joint ? {cooperation: {jointProjects, effects: joint.effects, beforeFunding, quote: jointQuote, accepted,
      ...(regionalReview ? {initiative} : {}), ...(regionalOffers ? {invitation, rival} : {})}} : {}),
    nextReservation: carry ?? signed, quote,
  };
  if (scenario.developmentPaths && playerOpening.size) {
    // Rebuild the display comparison alongside settlement and save replay.
    const openingImpact = corridorCapacityImpact(scenario, before, market);
    openingImpact.routes.sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || corridorTie(a.id, b.id));
    corridorOpeningImpacts.set(report, openingImpact);
  }
  if (eventBasis && scenario.strategy) {
    const local = (snapshot) => corridorLongMeasure(scenario.strategy, run.side, "trade", snapshot);
    corridorEventMeasures.set(report, {local: [local(eventBasis), local(report)],
      network: [eventBasis.flow.delivered, flow.delivered]});
  }
  if (regionalReview) corridorForecasts.set(run, {scenario, report});
  return report;
}

function corridorCapacityImpact(scenario, baseline, actual) {
  const limits = Object.keys(actual.flow.limits).filter((id) => baseline.flow.limits[id] !== actual.flow.limits[id])
    .map((id) => ({id, before: baseline.flow.limits[id], after: actual.flow.limits[id]}));
  const previousRoutes = corridorFlowRoutes(baseline.flow);
  const routes = Object.values(corridorFlowRoutes(actual.flow)).filter((row) => row.lots !== previousRoutes[row.id].lots)
    .map(({id, lots}) => ({id, before: previousRoutes[id].lots, after: lots}));
  const zero = corridorZeros(scenario.regions);
  const before = corridorBook(zero, baseline.entries);
  const after = corridorBook(zero, actual.entries);
  const cash = Object.fromEntries(Object.keys(zero).map((id) => [id, after[id] - before[id]]));
  return {limits, routes, cash};
}

function corridorCommand(run, id, type, project, offer) {
  return {id, type, actor: run.side, year: corridorYear(run), revision: run.revision,
    ...((type === "order" || type === "cancel") ? {project} : {}),
    ...((type === "research" || type === "policy" || type === "dispatch" || type === "power-plan") ? {choice: project} : {}),
    ...(type === "source" ? {product: project?.product, choice: project?.choice, ...(project?.input === undefined ? {} : {input: project.input})} : {}),
    ...(type === "stock" ? {warehouse: project?.warehouse, choice: project?.choice} : {}),
    ...(type === "co-invest" ? {offer: project} : {}),
    ...(type === "request" && offer ? {offer} : {})};
}

function applyCorridorCommand(run, input, scenario = corridorScenario) {
  if (!input || typeof input.id !== "string" || input.id.length < 1 || input.id.length > 128 ||
      !(corridorActions.includes(input.type) || (scenario.strategy && corridorLongActions.includes(input.type))
        || (scenario.industry && input.type === "source") || (scenario.cooperation && corridorJointActions.includes(input.type))
        || (scenario.dispatch && input.type === "dispatch") || (scenario.power && input.type === "power-plan")
        || (scenario.warehouses && input.type === "stock")) || input.actor !== run.side ||
      !Number.isInteger(input.year) || !Number.isInteger(input.revision)) return {reason: "invalid-command"};
  const command = {id: input.id, type: input.type, actor: input.actor, year: input.year, revision: input.revision};
  if (input.type === "order" || input.type === "cancel") {
    if (typeof input.project !== "string") return {reason: "invalid-command"};
    command.project = input.project;
  }
  if (Object.hasOwn(input, "followup")) {
    const next = input.followup;
    const first = Object.hasOwn(scenario.projects, input.project) && scenario.projects[input.project];
    const target = typeof next === "string" && Object.hasOwn(scenario.projects, next) && scenario.projects[next];
    if (input.type !== "order" || !scenario.saveRevisions?.some(({field}) => field === "followup") ||
        !first || !target || next === input.project || corridorOwner(scenario, next) !== run.side ||
        target.available > input.year + 1 || input.year + target.years > scenario.years ||
        (target.node === first.node && target.plot === first.plot)) return {reason: "invalid-command"};
    command.followup = next;
  }
  if (scenario.freight && input.type === "request") {
    if (typeof input.offer?.id !== "string" || !Number.isSafeInteger(input.offer.fee)) return {reason: "invalid-command"};
    command.offer = {id: input.offer.id, fee: input.offer.fee};
    if (scenario.strategy) {
      if (![1, 2].includes(input.offer.duration)) return {reason: "invalid-command"};
      command.offer.duration = input.offer.duration;
    }
    if (Array.isArray(scenario.agreements[input.offer.id]?.lots)) {
      if (!Number.isSafeInteger(input.offer.lots)) return {reason: "invalid-command"};
      command.offer.lots = input.offer.lots;
    }
  }
  if (input.type === "dispatch" || input.type === "power-plan" || (scenario.strategy && (input.type === "research" || input.type === "policy"))) {
    if (typeof input.choice !== "string") return {reason: "invalid-command"};
    command.choice = input.choice;
  }
  if (command.type === "source") {
    if (typeof input.product !== "string" || typeof input.choice !== "string") return {reason: "invalid-command"};
    command.product = input.product;
    command.choice = input.choice;
    if (input.input !== undefined) {
      if (typeof input.input !== "string") return {reason: "invalid-command"};
      command.input = input.input;
    }
  }
  if (command.type === "co-invest") {
    if (typeof input.offer?.id !== "string" || !Number.isSafeInteger(input.offer.contribution)) return {reason: "invalid-command"};
    command.offer = {id: input.offer.id, contribution: input.offer.contribution};
  }
  if (command.type === "stock") {
    if (typeof input.warehouse !== "string" || typeof input.choice !== "string") return {reason: "invalid-command"};
    command.warehouse = input.warehouse;
    command.choice = input.choice;
  }
  const prior = run.commands.find(({id}) => id === command.id);
  if (prior) return JSON.stringify(prior) === JSON.stringify(command) ? {game: run, repeated: true} : {reason: "conflict"};
  if (command.revision !== run.revision || command.year !== corridorYear(run)) return {reason: "conflict"};
  if (corridorFinished(run, scenario)) return {reason: "completed"};

  let update;
  if (command.type === "order") {
    const reason = corridorProjectReason(run, command.actor, command.project, scenario);
    if (reason) return {reason};
    update = {draft: {...run.draft, project: command.project}};
  } else if (command.type === "cancel") {
    if (!run.draft.project || run.draft.project !== command.project) return {reason: "invalid-command"};
    update = {draft: {...run.draft, project: null}};
  } else if (command.type === "request" || command.type === "withdraw") {
    const request = command.type === "request";
    if (scenario.freight) {
      if (request) {
        const reason = corridorNetworkOfferReason(scenario, run, command.year, command.offer);
        if (reason) return {reason};
      }
    } else {
      if (run.side !== scenario.booking.buyer && run.side !== scenario.booking.seller) return {reason: "ownership"};
      if (command.year < scenario.booking.opens) return {reason: "locked"};
      if (command.year >= scenario.years) return {reason: "late"};
    }
    if (request === Boolean(run.draft.booking)) return {reason: "invalid-command"};
    const booking = request ? (command.offer ?? true) : false;
    update = {draft: {...run.draft, booking}};
  } else if (scenario.strategy && corridorLongActions.includes(command.type)) {
    update = corridorLongPlan(scenario, run, command);
    if (update.reason) return update;
  } else if (command.type === "source") {
    const reason = corridorSourcingReason(scenario, command.actor, command);
    if (reason) return {reason};
    update = {sourcing: {...run.sourcing, [corridorSourceKey(command)]: command.choice}};
  } else if (command.type === "power-plan") {
    if (!Object.hasOwn(scenario.power.grids, command.actor)) return {reason: "ownership"};
    if (!Object.hasOwn(corridorPowerPlans, command.choice)) return {reason: "invalid-command"};
    update = {powerPlan: command.choice};
  } else if (command.type === "stock") {
    update = corridorStockCommand(scenario, run, command);
    if (update.reason) return update;
  } else if (command.type === "dispatch") {
    const dispatch = scenario.dispatch[command.actor];
    if (!dispatch) return {reason: "ownership"};
    if (command.choice !== "auto" && !Object.hasOwn(dispatch.options, command.choice)) return {reason: "invalid-command"};
    update = {draft: {...run.draft, dispatch: command.choice === "auto" ? null : command.choice}};
  } else if (scenario.cooperation && corridorJointActions.includes(command.type)) {
    update = corridorJointPlan(scenario, run, command);
    if (update.reason) return update;
  } else {
    const report = corridorResolve(run, scenario);
    update = {completedYears: report.year, projects: report.projects, history: [...run.history, report],
      cash: report.closing, reservation: report.nextReservation,
      draft: corridorDraft(scenario),
      ...(report.operations ? {research: report.operations.research} : {}),
      ...(report.cooperation ? {jointProjects: report.cooperation.jointProjects} : {})};
  }
  return {game: {...run, ...update, revision: run.revision + 1, commands: [...run.commands, command]}};
}

const corridorValidRunId = (value) => typeof value === "string" && value.length > 0 && value.length <= 128;
const corridorValidBranchId = (value) => typeof value === "string" && /^[a-f0-9]{32}$/.test(value);

function corridorBranchMetadata(value, scenario) {
  if (!scenario.branchSaves || !value) return null;
  const {id, sourceRunId, year, createdAt} = value;
  if (!corridorValidBranchId(id) || !corridorValidRunId(sourceRunId) || !Number.isInteger(year) || year < 1 || year > scenario.years ||
      !Number.isSafeInteger(createdAt) || createdAt < 0 || createdAt > 8640000000000000) return null;
  return {id, sourceRunId, year, createdAt};
}

function corridorRecordRevision(scenario, commands) {
  return scenario.saveRevisions?.slice().reverse().find(({type, offers, field}) => !type || commands.some((command) =>
    command?.type === type && (field ? Object.hasOwn(command, field) : offers.includes(command.offer?.id))));
}

function corridorRecordMatches(record, scenario) {
  if (record?.schemaVersion !== 1 || record.scenarioId !== scenario.id || record.mapDataVersion !== scenario.mapVersion) return false;
  if (record.scenarioVersion === scenario.version && record.rulesetVersion === corridorRulesVersion(scenario)) return true;
  if (!scenario.saveRevisions || !Array.isArray(record.commands)) return false;
  const revision = corridorRecordRevision(scenario, record.commands);
  return scenario.saveRevisions.slice(scenario.saveRevisions.indexOf(revision)).some(({scenarioVersion, rulesetVersion}) =>
    record.scenarioVersion === scenarioVersion && record.rulesetVersion === rulesetVersion);
}

function corridorRecord(run, scenario = corridorScenario) {
  const {side, runId, seed, commands, branch} = run;
  const {scenarioVersion, rulesetVersion} = corridorRecordRevision(scenario, commands)
    ?? {scenarioVersion: scenario.version, rulesetVersion: corridorRulesVersion(scenario)};
  return {schemaVersion: 1, rulesetVersion, scenarioId: scenario.id, scenarioVersion,
    mapDataVersion: scenario.mapVersion, side, runId, seed, commands, ...(branch ? {branch} : {})};
}

function* restoreCorridorSteps(record, scenario = corridorScenario) {
  if (!corridorRecordMatches(record, scenario) ||
      !Object.hasOwn(scenario.regions, record.side) || !corridorValidRunId(record.runId) ||
      !Number.isInteger(record.seed) || record.seed < 0 || record.seed > 0xffffffff || !Array.isArray(record.commands)) return null;
  const branch = record.branch === undefined ? null : corridorBranchMetadata(record.branch, scenario);
  if (record.branch !== undefined && (!branch || branch.sourceRunId === record.runId)) return null;
  let run = newCorridor(record.side, record.runId, record.seed, scenario);
  for (const command of record.commands) {
    const result = applyCorridorCommand(run, command, scenario);
    if (!result.game || result.repeated) return null;
    run = result.game;
    if (command.type === "advance") yield;
  }
  if (branch && run.completedYears < branch.year - 1) return null;
  return branch ? {...run, branch} : run;
}

function restoreCorridor(record, scenario = corridorScenario) {
  const steps = restoreCorridorSteps(record, scenario);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

function corridorBranchStart(run, branch, runId, scenario) {
  const commands = run.commands.filter(({year}) => year < branch.year);
  const copy = restoreCorridor(corridorRecord({...run, runId, commands, branch}, scenario), scenario);
  return copy?.completedYears === branch.year - 1 ? copy : null;
}

function forkCorridor(run, year, runId, createdAt, scenario) {
  if (!Number.isInteger(year) || year < 1 || year > run.completedYears) return null;
  const branch = {id: runId, sourceRunId: run.runId, year, createdAt};
  return corridorBranchStart(run, branch, runId, scenario);
}

function corridorOutcome(run, scenario = corridorScenario) {
  const recent = run.history.filter(({year}) => year >= scenario.goals.fromYear);
  const orders = corridorTotal(recent, ({flow}) => flow.orders + (flow.background?.route ? flow.background.demand : 0));
  const delivered = corridorTotal(recent, ({flow}) => flow.delivered + (flow.background?.route ? flow.background.delivered : 0));
  const delivery = orders ? delivered * 100 / orders : null;
  const balanced = Object.values(run.cash).every((points) => points >= 0);
  const network = {orders, delivered, delivery, balanced, met: balanced && delivery !== null && delivery >= scenario.goals.deliveryPercent};
  return scenario.strategy ? corridorLongOutcome(scenario, run, network) : network;
}
