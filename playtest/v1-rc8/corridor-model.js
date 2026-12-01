const corridorRules = "corridor-v1";
const corridorForecasts = new WeakMap();
const corridorOpeningImpacts = new WeakMap();
const corridorEventMeasures = new WeakMap();
const corridorPortResponseEffects = new WeakMap();
const corridorSettledStates = new WeakMap();
const corridorActions = ["order", "cancel", "request", "withdraw", "advance"];
const corridorStockDrawChoices = ["draw-this-year", "cancel-draw"];
const corridorContributionActions = ["co-invest", "renew-supply", "hazard-aid", "adjust-booking", "pause-feeder"];
const corridorProjectYear = (scenario, order) => order.year + scenario.projects[order.id].years - 1;
const corridorOwner = (scenario, id) => scenario.nodes[scenario.projects[id].node].owner;
const corridorYear = (run) => run.completedYears + 1;
const corridorFinished = (run, scenario = corridorScenario) => run.completedYears >= scenario.years;
const corridorTie = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const corridorTotal = (items, value) => items.reduce((sum, item) => sum + value(item), 0);
const corridorZeros = (obj) => Object.fromEntries(Object.keys(obj).map((id) => [id, 0]));
const corridorRulesVersion = (scenario) => scenario.rulesetVersion ?? corridorRules;

function corridorFreightPaid(report, side) {
  return corridorTotal(report.ledger, ({kind, from, to, points}) => kind === "freight" && from === side && to !== side ? points : 0);
}

function corridorTransitReceipts({ledger}, side) {
  return corridorTotal(ledger, ({kind, to, points}) => kind === "freight" && to === side ? points : 0);
}

function corridorProject(scenario, id, rules = scenario.saveRevisions?.at(-1)) {
  const base = scenario.projects[id];
  const variant = scenario.projectRulesets?.[rules?.projectRules]?.[id];
  return variant ? {...base, ...variant} : base;
}

function corridorProjectRulesInclude(scenario, active, since) {
  if (!since) return true;
  const revisions = scenario.saveRevisions ?? [];
  const introduced = revisions.findIndex(({projectRules}) => projectRules === since);
  return introduced >= 0 && revisions.findLastIndex(({projectRules}) => projectRules === active) >= introduced;
}

function corridorDispatchOptions(scenario, run) {
  const options = scenario.dispatch?.[run.side]?.options;
  return options && Object.fromEntries(Object.entries(options).filter(([, {since}]) =>
    corridorProjectRulesInclude(scenario, run.projectRules, since)));
}

function corridorPathLabel(scenario, {projects: [id], label}, rules = scenario.saveRevisions?.at(-1)) {
  return scenario.projectRulesets?.[rules?.projectRules]?.[id]?.label ?? label;
}

function corridorSeedDraw(seed, index) {
  let draw = (seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  draw = Math.imul(draw ^ (draw >>> 16), 0x85ebca6b);
  draw = Math.imul(draw ^ (draw >>> 13), 0xc2b2ae35);
  return (draw ^ (draw >>> 16)) >>> 0;
}

function corridorYearEvent(scenario, run, year) {
  const event = scenario.events[year - 1];
  if (!event) return event;
  const demand = run.marketRules ? corridorApplyOrderWindows(scenario, run, year, event) : event;
  const scheduled = scenario.marketCycles ? corridorApplyMarketCycle(scenario, run, year, demand) : demand;
  const reviewed = scenario.contractMarkets ? corridorApplyContractMarket(scenario, run, year, scheduled) : scheduled;
  const hazard = run.hazardRules && corridorHazardYear(scenario, run, year);
  return hazard ? {...reviewed, hazard} : reviewed;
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
  const validEfficiency = (effect, id) => effect === undefined || (effect !== null &&
    points(effect.lots) && effect.lots >= 2 && scenario.power?.grids[corridorOwner(scenario, id)] &&
    effect.requiresProject !== id && Object.hasOwn(scenario.projects, effect.requiresProject) &&
    corridorOwner(scenario, effect.requiresProject) === corridorOwner(scenario, id));
  for (const [id, p] of Object.entries(scenario.projects)) {
    check(nodes[p.node]?.owner && p.plot && points(p.cost) && points(p.years) && p.years > 0
      && points(p.upkeep) && pair(p.label) && pair(p.detail)
      && (nodes[p.node].opens === undefined || (year(p.available) && p.available >= nodes[p.node].opens))
      && deltas(p.limits, limits) && deltas(p.rates, rates) && validEfficiency(p.powerEfficiency, id), id);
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
  if (scenario.marketRulesets) validateCorridorOrderWindows(scenario, {check, pair, year});
  if (scenario.contractMarkets) validateCorridorContracts(scenario, {check, pair, points});
  if (scenario.contractResponses) {
    const {id, firstYear} = scenario.contractResponses;
    check(typeof id === "string" && id && scenario.contractMarkets && year(firstYear) && scenario.saveRevisions?.at(-1).contractResponseRules === id,
      "contract response rules");
  }
  if (scenario.naturalHazards) validateCorridorHazards(scenario, {check, points, year});
  for (const [rules, projects] of Object.entries(scenario.projectRulesets ?? {})) {
    check(rules && scenario.saveRevisions?.some(({projectRules}) => projectRules === rules) &&
      Object.keys(projects).length > 0, "project rules");
    for (const [id, variant] of Object.entries(projects)) {
      check(Object.hasOwn(scenario.projects, id) && pair(variant.label) && pair(variant.detail) &&
        deltas(variant.limits, limits) && deltas(variant.rates, rates) &&
        (variant.relief === undefined || scenario.strategy && deltas(variant.relief, limits) &&
          Object.values(variant.relief).every((amount) => amount > 0)) &&
        validEfficiency(variant.powerEfficiency, id) &&
        Object.keys(variant).every((field) => ["label", "detail", "limits", "rates", "relief", "powerEfficiency"].includes(field)), id + " project variant");
    }
  }
  if (scenario.saveRevisions) {
    const revisions = scenario.saveRevisions;
    check(Array.isArray(revisions) && revisions.length > 1, "save revisions");
    const last = revisions.at(-1);
    check(last.scenarioVersion === scenario.version && last.rulesetVersion === corridorRulesVersion(scenario) &&
      new Set(revisions.map(({scenarioVersion}) => scenarioVersion)).size === revisions.length &&
      new Set(revisions.map(({rulesetVersion}) => rulesetVersion)).size === revisions.length &&
      revisions.every(({scenarioVersion, rulesetVersion}) => typeof scenarioVersion === "string" && scenarioVersion &&
        typeof rulesetVersion === "string" && rulesetVersion), "save revisions");
    check(!revisions[0].type && !revisions[0].offers && !revisions[0].field && !revisions[0].hazardRules &&
      !revisions[0].contractResponseRules && !revisions[0].stockRules && !revisions[0].projectRules &&
      !revisions[0].marketRules, "base save revision");
    const introduced = new Set();
    const offersByType = {request: scenario.agreements, "co-invest": scenario.cooperation?.projects};
    const stockRulesets = new Set(Object.values(scenario.warehouses ?? {}).map(({rule}) => rule).filter(Boolean));
    for (const {type, offers, field, hazardRules, contractResponseRules, stockRules, projectRules, marketRules} of revisions.slice(1)) {
      const rules = JSON.stringify([hazardRules, contractResponseRules, stockRules, projectRules, marketRules]);
      if (type === "project-operation") {
        check(introduced.has(rules) && scenario.developmentPaths && field === "choice" && !offers &&
          !introduced.has(type), "project operation revision");
        introduced.add(type);
        continue;
      }
      if (type === "schedule-dispatch") {
        check(introduced.has(rules) && scenario.dispatch && scenario.strategy && field === "schedule" && !offers &&
          !introduced.has(type), "dispatch schedule revision");
        introduced.add(type);
        continue;
      }
      const campaignRules = hazardRules || contractResponseRules || stockRules || projectRules || marketRules;
      if (type === "order" && field === "bookingPlan") {
        check(introduced.has(rules) && scenario.strategy && scenario.agreements && !offers &&
          !introduced.has(field), "booking plan revision");
        introduced.add(field);
        continue;
      }
      const campaignOffer = type === "co-invest" && Boolean(campaignRules);
      if (["renew-supply", "adjust-booking", "pause-feeder"].includes(type) || campaignOffer) {
        const renewal = type === "renew-supply";
        const pause = type === "pause-feeder";
        const label = campaignOffer ? "campaign investment" : renewal ? "supply renewal" : pause ? "feeder pause" : "booking adjustment";
        check(introduced.has(rules) && !field && Array.isArray(offers) && offers.length > 0, label + " revision");
        for (const id of offers) {
          const key = type + "/" + id;
          const valid = campaignOffer ? Object.hasOwn(scenario.cooperation?.projects ?? {}, id)
            : renewal ? Object.hasOwn(scenario.cooperation?.projects ?? {}, id) &&
            scenario.cooperation.projects[id].qualification?.renewal
            : pause ? Object.hasOwn(scenario.cooperation?.connections ?? {}, id) && scenario.cooperation.connections[id].pauseFees
              : scenario.bookingAdjustments === true && scenario.strategy && Object.hasOwn(scenario.agreements ?? {}, id);
          check(valid && !introduced.has(key), label + " offer");
          introduced.add(key);
        }
        continue;
      }
      if (campaignRules) {
        check((!hazardRules || Object.hasOwn(scenario.naturalHazards ?? {}, hazardRules)) &&
          (!contractResponseRules || scenario.contractResponses?.id === contractResponseRules) && !type && !offers &&
          (!stockRules || stockRulesets.has(stockRules)) &&
          (!projectRules || Object.hasOwn(scenario.projectRulesets ?? {}, projectRules)) &&
          (!marketRules || Object.hasOwn(scenario.marketRulesets ?? {}, marketRules)) &&
          !field && !introduced.has(rules), "save revision campaign rules");
        introduced.add(rules);
        continue;
      }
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

function newCorridor(side, runId, seed, scenario = corridorScenario, rules, responses, stock, paths) {
  const positional = rules === undefined || rules === null || typeof rules !== "object";
  if (rules === undefined) {
    const latest = scenario.saveRevisions?.at(-1) ?? {};
    rules = responses === undefined && stock === undefined && paths === undefined ? latest : {
      hazardRules: latest.hazardRules,
      contractResponseRules: responses === undefined ? latest.contractResponseRules : responses,
      stockRules: stock === undefined ? latest.stockRules : stock,
      projectRules: paths === undefined ? latest.projectRules : paths,
    };
  } else if (!rules || typeof rules !== "object") {
    rules = {hazardRules: rules, contractResponseRules: responses, stockRules: stock, projectRules: paths};
  }
  const {hazardRules, contractResponseRules, stockRules, projectRules} = rules;
  // Older positional calls identify a revision using the rules that existed before market overlays.
  const marketRules = rules.marketRules ?? (positional ? scenario.saveRevisions?.find(revision =>
    revision.hazardRules === hazardRules && revision.contractResponseRules === contractResponseRules &&
    revision.stockRules === stockRules && revision.projectRules === projectRules)?.marketRules : undefined);
  return {
    side, runId, seed, completedYears: 0, revision: 0,
    cash: Object.fromEntries(Object.entries(scenario.regions).map(([id, r]) => [id, r.opening])),
    projects: [], history: [], commands: [],
    draft: corridorDraft(scenario), reservation: null,
    ...(hazardRules ? {hazardRules} : {}),
    ...(contractResponseRules ? {contractResponseRules} : {}),
    ...(stockRules ? {stockRules} : {}),
    ...(projectRules ? {projectRules} : {}),
    ...(marketRules ? {marketRules} : {}),
    ...(scenario.strategy ? {research: []} : {}),
    ...(scenario.industry ? {sourcing: {}} : {}),
    ...(scenario.power ? {powerPlan: null} : {}),
    ...(scenario.warehouses ? {stockPlans: {}} : {}),
    ...(scenario.cooperation ? {jointProjects: []} : {}),
  };
}

const corridorBookingHold = (reservation, owner) => reservation && reservation.buyer === owner ? reservation.held : 0;

function corridorCashPosition(report, side) {
  const closing = report.closing[side];
  const held = corridorBookingHold(report.nextReservation, side);
  return {closing, held, available: closing - held};
}

function corridorAvailable(run, owner, scenario = corridorScenario) {
  const held = corridorBookingHold(run.reservation, owner);
  const staged = run.side === owner && run.draft.project ? scenario.projects[run.draft.project].cost : 0;
  const strategy = scenario.strategy && run.side === owner ? corridorLongDraftCost(scenario, run) : 0;
  return run.cash[owner] - held - staged - strategy;
}

function corridorConstructionOrders(run, owner, scenario, year) {
  return run.projects.filter((order) => corridorOwner(scenario, order.id) === owner &&
    corridorProjectYear(scenario, order) >= year);
}

function corridorOperableExpansion(scenario, run) {
  const paths = scenario.developmentPaths?.[run.side];
  if (!paths || corridorFinished(run, scenario) || !corridorCalendarSupports(scenario, run, "project-operation")) return null;
  return run.projects.find(order => order.owner === run.side && paths.some(({projects}) => projects[1] === order.id) &&
    corridorProjectYear(scenario, order) <= run.completedYears) ?? null;
}

function corridorProjectReason(run, owner, id, scenario = corridorScenario) {
  const p = Object.hasOwn(scenario.projects, id) && scenario.projects[id];
  if (!p || corridorOwner(scenario, id) !== owner) return "ownership";
  const year = corridorYear(run);
  if (year > scenario.years) return "completed";
  if (p.available > year) return "locked";
  if (year + p.years - 1 > scenario.years) return "late";
  if (p.hazard) {
    const reason = corridorHazardProjectReason(scenario, run, id, year);
    if (reason) return reason;
  }
  if (run.projects.some((order) => {
    const other = scenario.projects[order.id];
    return other.node === p.node && other.plot === p.plot;
  })) return "plot";
  if (p.requiresProject && !run.projects.some((order) => order.id === p.requiresProject &&
      corridorProjectYear(scenario, order) < year)) return "project-prerequisite";
  if (owner === run.side && run.draft.project) return "year-limit";
  if (corridorConstructionOrders(run, owner, scenario, year).length >= scenario.maxConstruction) return "construction";
  if (p.cost > corridorAvailable(run, owner, scenario)) return "budget";
  return null;
}

function corridorExpansionDates(scenario, id, foundationOpening) {
  const project = scenario.projects[id];
  const firstStart = Math.max(project.available, foundationOpening + 1);
  const lastStart = scenario.years - project.years + 1;
  return firstStart <= lastStart ? {id, firstStart, lastStart} : null;
}

function corridorExpansionWindow(scenario, run) {
  for (const {projects: [foundation, id]} of scenario.developmentPaths?.[run.side] ?? []) {
    const order = run.projects.find((order) => order.id === foundation);
    if (!order || run.projects.some((order) => order.id === id)) continue;
    const dates = corridorExpansionDates(scenario, id, corridorProjectYear(scenario, order));
    if (dates) return dates;
  }
  return null;
}

function corridorExpansionOpportunity(scenario, run) {
  const schedule = corridorExpansionWindow(scenario, run);
  if (!schedule) return null;
  const {id, firstStart, lastStart} = schedule;
  const year = corridorYear(run);
  if (year < firstStart || year > lastStart) return null;
  const staged = run.draft.project === id;
  const reason = staged ? null : corridorProjectReason(run, run.side, id, scenario);
  if (reason && (!["year-limit", "construction", "budget"].includes(reason) || year === lastStart)) return null;
  return {...schedule, year, staged, canStart: !staged && !reason};
}

function corridorExpansionRetry(scenario, run, goal, assessment) {
  if (!scenario.branchSaves || !corridorFinished(run, scenario) || !assessment || assessment.met ||
      !["reserve", "power"].includes(goal)) return null;
  const {side} = run;
  const projects = run.projects.filter(({owner}) => owner === side);
  const path = scenario.developmentPaths?.[side]?.find(({projects: [id]}) => projects.some(order => order.id === id));
  if (!path) return null;
  const [foundationId, id] = path.projects;
  const order = projects.find(order => order.id === id);
  const opened = order ? corridorProjectYear(scenario, order) : null;
  if (opened !== null && opened <= assessment.year) return null;
  const project = corridorProject(scenario, id, run);
  if (goal === "power" && !scenario.power?.grids[side]?.plants.some(({limit}) =>
    project.limits?.[limit] > 0 || project.relief?.[limit] > 0)) return null;
  const foundation = projects.find(order => order.id === foundationId);
  const dates = corridorExpansionDates(scenario, id, corridorProjectYear(scenario, foundation));
  if (!dates) return null;
  const deadline = Math.min(dates.lastStart, assessment.year - project.years + 1);
  for (let year = deadline; year >= dates.firstStart; year--) {
    const report = run.history[year - 1];
    if (!report) continue;
    // A branch starts before the player's orders for this year.
    const previous = run.history[year - 2];
    const opening = {side, completedYears: year - 1, cash: report.opening, draft: corridorDraft(scenario),
      projects: previous?.projects ?? [], reservation: previous?.nextReservation ?? null};
    if (!corridorProjectReason(opening, side, id, scenario)) {
      return {year, assessment: assessment.year, opened, project: id, goal};
    }
  }
  return null;
}

function corridorOpeningPlan(scenario, run) {
  const paths = scenario.developmentPaths?.[run.side];
  if (!paths) return null;
  const foundation = run.projects.find(({owner, id}) =>
    owner === run.side && paths.some(({projects}) => projects[0] === id));
  const id = foundation?.id ?? run.draft.project;
  const path = paths.find(({projects}) => projects[0] === id);
  if (!path) return null;
  const year = foundation?.year ?? corridorYear(run);
  const saved = run.commands.findLast(order => order.type === "order" && order.project === id && order.year === year)?.pathPlan;
  const phaseTwo = path.projects[1];
  const revision = foundation && run.commands.findLast(order => order.type === "plan-expansion" && order.project === phaseTwo);
  if (!saved && !revision) return null;
  const phaseTwoYear = revision ? revision.phaseTwoYear : saved.phaseTwoYear;
  const research = saved?.research ?? null;
  const expansion = run.projects.find(({id, owner}) => id === phaseTwo && owner === run.side);
  const ownStudies = run.research.filter(({owner}) => owner === run.side);
  const technologies = scenario.strategy.technologies;
  const specialization = research && ownStudies.find(({id}) => technologies[id].specialization);
  const pending = !specialization && corridorPathStudies(scenario, research)
    .find(id => !ownStudies.some(order => order.id === id));
  const prerequisites = pending && ownStudies.filter(({id}) => technologies[pending].requires?.includes(id));
  const nextStudy = pending ? {id: pending, year: Math.max(technologies[pending].opens,
    ...prerequisites.map(order => corridorResearchEnd(scenario, order) + 1))} : null;
  return {foundation: id, phaseTwo, phaseTwoYear, expansion, research, specialization, nextStudy};
}

function corridorOpeningPlanDue(scenario, run, year) {
  const plan = corridorOpeningPlan(scenario, run);
  if (!plan) return false;
  return (!plan.expansion && plan.phaseTwoYear === year && run.draft.project !== plan.phaseTwo) ||
    (plan.nextStudy?.year === year && run.draft.technology !== plan.nextStudy.id);
}

function corridorFollowupOrder(scenario, run) {
  if (!run || corridorFinished(run, scenario)) return null;
  const year = corridorYear(run);
  const first = run.projects.find(({owner, year: started}) => owner === run.side && started === year - 1);
  const order = (project, when) => project && run.commands.findLast((command) =>
    command.type === "order" && command.project === project && command.year === when);
  const draft = order(run.draft.project, year);
  if (draft?.followup) return draft;
  const previous = order(first?.id, year - 1);
  return previous?.followup ? previous : null;
}

function corridorFollowupDue(scenario, run, year = corridorYear(run)) {
  const order = corridorFollowupOrder(scenario, run);
  return order && order.year + 1 === year && run.draft.project !== order.followup ? order.followup : null;
}

function corridorBuildBookingPlan(scenario, run, project, plan, start = corridorYear(run)) {
  const {year, offer} = plan ?? {};
  const agreement = typeof offer?.id === "string" && Object.hasOwn(scenario.agreements ?? {}, offer.id) && scenario.agreements[offer.id];
  if (!Object.hasOwn(scenario.projects, project) || !agreement || ![agreement.buyer, agreement.seller].includes(run.side) ||
      !Number.isInteger(year) || year <= start || year < agreement.opens ||
      ![1, 2].includes(offer.duration) || year + offer.duration > scenario.years ||
      year + 1 < corridorProjectYear(scenario, {id: project, year: start}) || !agreement.fees.includes(offer.fee) ||
      !corridorCalendarSupports(scenario, run, "order", undefined, "bookingPlan")) return null;
  const {id, fee, duration, lots} = offer;
  const variable = Array.isArray(agreement.lots);
  if (variable && !agreement.lots.includes(lots)) return null;
  return {year, offer: {id, fee, duration, ...(variable ? {lots} : {})}};
}

function corridorPlannedBookings(scenario, run) {
  if (corridorFinished(run, scenario) || !run.commands.some(({bookingPlan}) => bookingPlan)) return [];
  const year = corridorYear(run);
  const projects = run.projects.filter(({owner}) => owner === run.side);
  if (run.draft.project) projects.push({id: run.draft.project, year});
  return projects.flatMap(({id, year: started}) => {
    const order = run.commands.findLast(command => command.type === "order" && command.project === id && command.year === started);
    return order?.bookingPlan?.year >= year ? [{project: id, ...order.bookingPlan}] : [];
  }).sort((a, b) => a.year - b.year);
}

function corridorPlannedBookingDue(scenario, run, year = corridorYear(run)) {
  return !run.draft.booking && corridorPlannedBookings(scenario, run).find(plan => plan.year === year);
}

function corridorEnvironment(scenario, run, projects, year, event = corridorYearEvent(scenario, run, year), omitReliefOwner) {
  const limits = {...scenario.openings[run.side]};
  const rates = Object.fromEntries(Object.entries(scenario.rates).map(([id, rate]) => [id, rate.points]));
  const standby = year === corridorYear(run) && run.draft?.standby;
  const operating = standby ? projects.filter(({id}) => id !== standby) : projects;
  const projectRelief = {};
  let efficientLots;
  for (const entry of scenario.commissioning ?? []) {
    if (entry.year > year) continue;
    for (const [id, amount] of Object.entries(entry.limits ?? {})) limits[id] += amount;
  }
  for (const order of operating) {
    if (corridorProjectYear(scenario, order) > year) continue;
    const project = corridorProject(scenario, order.id, run);
    for (const [id, delta] of Object.entries(project.limits ?? {})) limits[id] += delta;
    for (const [id, delta] of Object.entries(project.rates ?? {})) rates[id] += delta;
    const efficiency = project.powerEfficiency;
    if (efficiency && operating.some(work => work.id === efficiency.requiresProject && corridorProjectYear(scenario, work) <= year)) {
      efficientLots ??= {};
      efficientLots[order.owner] = (efficientLots[order.owner] ?? 0) + efficiency.lots;
    }
    if (project.relief && order.owner !== omitReliefOwner) for (const [id, amount] of Object.entries(project.relief)) {
      projectRelief[id] = (projectRelief[id] ?? 0) + amount;
    }
  }
  const jointOrders = run.jointProjects ?? [];
  let qualifications;
  for (const order of jointOrders) {
    if (!corridorJointOperating(scenario, order, year)) continue;
    const {gains, qualification} = scenario.cooperation.projects[order.id];
    for (const [id, amount] of Object.entries(gains)) limits[id] += amount;
    if (qualification) {
      const {product, supplier, lots, premium, marketLots, supplierExpansion} = qualification;
      const expanded = supplierExpansion && operating.some((work) => supplierExpansion.projects.includes(work.id) &&
        corridorProjectYear(scenario, work) <= year);
      const limit = Math.min(event.orders[product], (marketLots?.[event.market?.id] ?? lots) + (expanded ? supplierExpansion.extraLots : 0));
      (qualifications ??= {})[product] = {project: order.id, supplier, limit, premium};
    }
  }
  const relief = scenario.strategy ? corridorLongEffects(scenario, run, year, limits, rates) : null;
  const protectHazard = event.hazard && corridorHazardUsesProjectRelief(scenario, run);
  for (const [id, delta] of Object.entries(event.limits ?? {})) {
    if (delta >= 0) {
      limits[id] += delta;
      continue;
    }
    const loss = Math.max(0, -delta - (relief?.[id] ?? 0));
    const backup = projectRelief[id] ?? 0;
    limits[id] -= Math.max(0, loss - backup);
    // A facility has one pool of reserve equipment for disruptions in the same turn.
    if (protectHazard && backup) projectRelief[id] = Math.max(0, backup - loss);
  }
  if (event.hazard) {
    const {losses} = corridorHazardEffects(scenario, event.hazard, operating, year, event.hazardAid);
    for (const [id, lost] of Object.entries(losses)) {
      limits[id] -= protectHazard ? Math.max(0, lost - (projectRelief[id] ?? 0)) : lost;
    }
  }
  if (scenario.cooperation?.connections) {
    for (const [id, {limit}] of Object.entries(scenario.cooperation.connections)) {
      const opens = corridorConnectionOpening(scenario, jointOrders, id);
      if (opens === null || opens > year || corridorFeederPaused(run, id, year)) limits[limit] = 0;
    }
  }
  for (const id of Object.keys(limits)) limits[id] = Math.max(0, limits[id]);
  for (const id of Object.keys(rates)) rates[id] = Math.max(0, rates[id]);
  return {event, limits, rates, projectRules: run.projectRules, ...(qualifications ? {qualifications} : {}),
    ...(efficientLots ? {efficientLots} : {})};
}

function corridorDevelopmentRelief(scenario, run, projects, year, event) {
  const incident = event.hazard;
  const hazardLimits = incident && year >= incident.onset && year < incident.recovery &&
    corridorHazardUsesProjectRelief(scenario, run) ? scenario.naturalHazards[incident.rules].sites[incident.id].loss : null;
  if (!event.limits && !hazardLimits) return [];
  const live = projects.filter((order) => order.owner === run.side && corridorProjectYear(scenario, order) <= year);
  const affected = new Set(live.flatMap(({id}) => Object.keys(corridorProject(scenario, id, run).relief ?? {}))
    .filter((id) => event.limits?.[id] < 0 || hazardLimits?.[id] > 0));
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

function corridorMarket(scenario, run, projects, year, reservation, event, stockFunds, inspectOwner) {
  const base = corridorEnvironment(scenario, run, projects, year, event);
  const power = scenario.power && allocateCorridorPower(scenario, run, base, year);
  const environment = power ? {...base, limits: power.limits} : base;
  if (scenario.freight) {
    const dispatch = scenario.dispatch ? corridorDispatch(scenario, run, year) : null;
    const responses = run.activeContractResponses?.year === year ? run.activeContractResponses.choices : [];
    const regionalDispatch = responses.filter(({type}) => type === "dispatch");
    const sourcing = responses.length ? {...run.sourcing, ...Object.fromEntries(responses.filter(({type}) => type === "source")
      .map(action => [corridorSourceKey(action), action.choice]))} : run.sourcing;
    const stock = scenario.warehouses ? {stock: corridorStockState(scenario, run, environment.limits, year),
      funds: stockFunds && (power ? corridorBook(stockFunds, power.entries) : stockFunds)} : null;
    const flow = allocateCorridorNetwork(scenario, environment, reservation, year, sourcing, dispatch, stock, regionalDispatch, inspectOwner);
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
    const opens = corridorProjectYear(scenario, order);
    const warning = project.hazard && corridorHazardYear(scenario, run, year);
    const due = warning && warning.id === project.hazard && year < warning.onset ? warning.onset : opens;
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
  const stockFunds = scenario.warehouses || run.draft.hazardAid || run.draft.bookingAdjustment || run.draft.feederPause
    ? corridorBook(run.cash, fixed) : null;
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

function cachedCorridorForecast(run, scenario) {
  const cached = corridorForecasts.get(run);
  return cached?.scenario === scenario ? cached.report : null;
}

function corridorReportSnapshot(scenario, report) {
  return {report, openingImpact: corridorOpeningImpacts.get(report), eventMeasures: corridorEventMeasures.get(report),
    portResponse: corridorPortResponseEffects.get(report),
    productionConstraints: scenario.freight ? corridorProductionConstraints.get(report.flow) : undefined};
}

function restoreCorridorReportSnapshot(scenario, snapshot) {
  const {report, openingImpact, eventMeasures, portResponse, productionConstraints} = snapshot;
  if (openingImpact) corridorOpeningImpacts.set(report, openingImpact);
  if (eventMeasures) corridorEventMeasures.set(report, eventMeasures);
  if (portResponse) corridorPortResponseEffects.set(report, portResponse);
  if (scenario.freight && productionConstraints) corridorProductionConstraints.set(report.flow, productionConstraints);
  return report;
}

function corridorForecastSnapshot(scenario, run) {
  return corridorReportSnapshot(scenario, corridorResolve(run, scenario));
}

function rememberCorridorForecast(scenario, run, snapshot) {
  const cached = cachedCorridorForecast(run, scenario);
  if (cached) return cached;
  if (!scenario.cooperation?.regionalReview || snapshot?.report?.year !== corridorYear(run)) return null;
  const report = restoreCorridorReportSnapshot(scenario, snapshot);
  corridorForecasts.set(run, {scenario, report});
  return report;
}

function corridorResolve(run, scenario = corridorScenario, projectedAgreement = null) {
  const regionalReview = scenario.cooperation?.regionalReview;
  const cached = regionalReview && !projectedAgreement && cachedCorridorForecast(run, scenario);
  if (cached) return cached;
  const year = corridorYear(run);
  const decisions = corridorOtherOrder(scenario, run, year);
  const player = run.draft.project ? [{id: run.draft.project, owner: run.side, year}] : [];
  const ordered = [...player, ...decisions.map(({order}) => order)];
  const projects = [...run.projects, ...ordered];
  const opened = projects.filter((p) => corridorProjectYear(scenario, p) === year);
  const {operations, marketRun: operating, carry, fixed, stockFunds: funds} = corridorOperatingInputs(scenario, run, year, projects, ordered);
  const ordinaryEvent = corridorYearEvent(scenario, run, year);
  const inspectOwner = scenario.contractMarkets && scenario.industry?.compareSourcing ? run.side : null;
  const clearTurn = (reservation, budget, feederSuspension) => {
    const turn = reservation === run.reservation && !feederSuspension ? operating
      : {...operating, reservation, ...(feederSuspension ? {feederSuspension} : {})};
    const clear = (event, available) => {
      const allocate = input => corridorMarket(scenario, input, projects, year, reservation, event, available, inspectOwner);
      const ordinary = allocate(turn);
      const response = run.contractResponseRules ? corridorChooseContractResponses(scenario, turn, year, ordinary, available, allocate) : null;
      return {response, market: response?.market ?? ordinary, marketInput: response?.input ?? turn};
    };
    const baseline = clear(ordinaryEvent, budget);
    const aid = run.draft.hazardAid ? corridorHazardAidSettlement(scenario, run, ordinaryEvent, budget, baseline, clear) : null;
    return {...(aid?.trial ?? baseline), aid, event: aid?.event ?? ordinaryEvent, stockFunds: aid?.funds ?? budget};
  };
  const settleMarket = (reservation, budget) => {
    const ordinary = clearTurn(reservation, budget);
    if (!run.draft.feederPause) return ordinary;
    const pause = corridorFeederPauseSettlement(scenario, run, budget, ordinary,
      (suspension, funds) => clearTurn(reservation, funds, suspension));
    return {...(pause.trial ?? ordinary), pause};
  };
  const baseline = settleMarket(run.reservation, funds);
  const adjustment = run.draft.bookingAdjustment ? corridorBookingAdjustmentSettlement(scenario, run, funds, baseline, settleMarket) : null;
  const active = adjustment?.settlement ? adjustment.reservation : run.reservation;
  const {response, market, marketInput, aid, event, stockFunds, pause} = adjustment?.settlement ?? baseline;
  const {flow} = market;
  // Negotiations for the following turn can use deliveries already determined in this settlement.
  const marketRun = corridorObserveDeliveries(scenario, marketInput, year, flow);
  const dispatch = scenario.dispatch && corridorDispatch(scenario, run, year);
  const entries = [...market.entries];
  const joint = scenario.cooperation ? corridorJointYear(scenario, marketRun, projects, year, market, stockFunds) : null;
  const eventBasis = (scenario.freight || scenario.background?.route) && event.limits
    ? corridorMarket(scenario, marketRun, projects, year, active, {...event, limits: {}}, stockFunds) : null;
  const eventImpact = eventBasis && corridorCapacityImpact(scenario, eventBasis, {flow, entries});
  const hazard = event.hazard ? corridorHazardReport(scenario, projects, year, event, market, () =>
    corridorMarket(scenario, marketInput, projects, year, active, {...event, hazard: null}, stockFunds)) : null;
  if (aid) hazard.aid = aid.quote;
  const developmentRelief = scenario.developmentPaths ? corridorDevelopmentRelief(scenario, marketRun, projects, year, event) : null;
  const pledged = active ? flow.routes[active.route].reserved : 0;

  const operatingCosts = pause?.trial ? fixed.filter(({kind, reference}) => kind !== "joint-upkeep" || reference !== pause.quote.id) : fixed;
  entries.push(...operatingCosts, ...(aid?.entries ?? []), ...(adjustment?.entries ?? []), ...(pause?.entries ?? []));
  const beforeFunding = corridorBook(run.cash, entries);
  const regional = regionalReview && corridorRegionalReviewYear(scenario, year);
  const regionalOffers = scenario.cooperation?.regionalOffers;
  const negotiation = regional && regionalOffers;
  const rival = negotiation ? corridorRegionalInvestment(scenario, marketRun, projects, beforeFunding, year, carry) : null;
  const invitation = negotiation ? corridorRegionalInvitation(scenario, marketRun, projects, beforeFunding, year, carry, rival) : null;
  const jointQuote = projectedAgreement ?? (joint && run.draft.joint
    ? corridorJointQuote(scenario, marketRun, projects, beforeFunding, year, run.draft.joint, carry, rival, run) : null);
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
    ...(run.draft.standby ? {projectStandby: run.draft.standby} : {}),
    ...(adjustment ? {bookingAdjustment: adjustment.quote} : {}),
    ...(dispatch ? {dispatch: {id: dispatch.id, cargo: dispatch.cargo,
      preferred: corridorTotal(dispatch.routes, (id) => flow.routes[id].lots),
      total: flow.shipments[dispatch.cargo].delivered}} : {}),
    ...(eventImpact ? {eventImpact} : {}),
    ...(hazard ? {hazard} : {}),
    ...(nextReview ? {nextReview} : {}),
    ...(response ? {contractResponses: response.decisions} : {}),
    ...(developmentRelief?.length ? {developmentRelief} : {}),
    ...(operations ? {operations} : {}),
    ...(joint ? {cooperation: {jointProjects, effects: joint.effects, beforeFunding, quote: jointQuote, accepted,
      ...(pause ? {feederPause: pause.quote} : {}),
      ...(regionalReview ? {initiative} : {}), ...(regionalOffers ? {invitation, rival} : {})}} : {}),
    nextReservation: carry ?? signed, quote,
  };
  if (scenario.developmentPaths && playerOpening.size) {
    // Rebuild the display comparison alongside settlement and save replay.
    const openingImpact = corridorCapacityImpact(scenario, before, market);
    openingImpact.routes.sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || corridorTie(a.id, b.id));
    openingImpact.transactions = corridorOpeningTransactions(before.entries, market.entries);
    if (year === 1 && scenario.strategy) {
      openingImpact.localBefore = corridorLongMeasure(scenario.strategy, run.side, "trade", before);
      openingImpact.beforeFlow = before.flow;
    }
    corridorOpeningImpacts.set(report, openingImpact);
  }
  if (eventBasis && scenario.strategy) {
    const local = (snapshot) => corridorLongMeasure(scenario.strategy, run.side, "trade", snapshot);
    corridorEventMeasures.set(report, {local: [local(eventBasis), local(report)],
      network: [eventBasis.flow.delivered, flow.delivered]});
  }
  const role = scenario.strategy?.roles[run.side];
  if (response && role?.measure === null) {
    const after = flow.used[role.primary];
    const before = response.changes.usedBefore[role.primary] ?? after;
    corridorPortResponseEffects.set(report, {before, after, cash: response.changes.cash[run.side]});
  }
  if (regionalReview && !projectedAgreement) corridorForecasts.set(run, {scenario, report});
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
  const usedBefore = Object.fromEntries(Object.entries(baseline.flow.used).filter(([id, used]) => used !== actual.flow.used[id]));
  return {limits, routes, cash, usedBefore};
}

function corridorCapacityImpactFlows(after, impact) {
  // Both cases describe the same year and use the same route paths.
  const limits = {...after.limits, ...Object.fromEntries(impact.limits.map(({id, before}) => [id, before]))};
  const changed = new Map(impact.routes.map(({id, before}) => [id, before]));
  const routes = Object.fromEntries(Object.entries(corridorFlowRoutes(after)).map(([id, row]) =>
    [id, changed.has(id) ? {...row, lots: changed.get(id)} : row]));
  return {before: {used: {...after.used, ...impact.usedBefore}, limits, routes}, after};
}

function corridorCapacityUseComparison({before, after}, limit) {
  const used = [before.used[limit], after.used[limit]];
  const capacity = [before.limits[limit], after.limits[limit]];
  if (![...used, ...capacity].every(Number.isFinite)) return null;
  const previous = corridorFlowRoutes(before);
  const current = corridorFlowRoutes(after);
  const ids = new Set([...Object.keys(current), ...Object.keys(previous)]);
  const lotsAtLimit = (row) => row?.limits.includes(limit) ? row.lots : 0;
  const routes = [...ids].flatMap((id) => {
    const earlier = lotsAtLimit(previous[id]);
    const later = lotsAtLimit(current[id]);
    return earlier || later ? [{id, before: earlier, after: later}] : [];
  });
  const other = [used[0] - corridorTotal(routes, ({before}) => before), used[1] - corridorTotal(routes, ({after}) => after)];
  return {used, capacity, routes, other};
}

function corridorOpeningTransactions(baseline, actual) {
  const totals = new Map();
  for (const [period, entries] of [["before", baseline], ["after", actual]]) {
    for (const {kind, from, to, reference, points} of entries) {
      if (from === to) continue;
      const key = JSON.stringify([kind, from, to, reference]);
      if (!totals.has(key)) totals.set(key, {kind, from, to, reference, before: 0, after: 0});
      totals.get(key)[period] += points;
    }
  }
  return [...totals.values()].filter(({before, after}) => before !== after);
}

function corridorSettlementUpdate(run, report, scenario) {
  const draft = corridorDraft(scenario);
  let dispatchSchedule;
  if (run.dispatchSchedule) {
    const {[report.year + 1]: nextDispatch, ...remaining} = run.dispatchSchedule;
    draft.dispatch = nextDispatch ?? null;
    dispatchSchedule = remaining;
  }
  return {completedYears: report.year, projects: report.projects, history: [...run.history, report],
    cash: report.closing, reservation: report.nextReservation, draft,
    ...(dispatchSchedule ? {dispatchSchedule} : {}),
    ...(report.operations ? {research: report.operations.research} : {}),
    ...(report.cooperation ? {jointProjects: report.cooperation.jointProjects} : {})};
}

function corridorCommand(run, id, type, project, offer) {
  return {id, type, actor: run.side, year: corridorYear(run), revision: run.revision,
    ...((type === "order" || type === "cancel") ? {project} : {}),
    ...((type === "research" || type === "policy" || type === "dispatch" || type === "power-plan") ? {choice: project} : {}),
    ...(type === "schedule-dispatch" ? {schedule: project} : {}),
    ...(type === "project-operation" ? {project: project?.project, choice: project?.choice} : {}),
    ...(type === "plan-expansion" ? {project: project?.id, phaseTwoYear: project?.phaseTwoYear} : {}),
    ...(type === "source" ? {product: project?.product, choice: project?.choice, ...(project?.input === undefined ? {} : {input: project.input})} : {}),
    ...(type === "stock" ? {warehouse: project?.warehouse, choice: project?.choice} : {}),
    ...(corridorContributionActions.includes(type) ? {offer: project} : {}),
    ...(type === "request" && offer ? {offer} : {})};
}

function applyCorridorCommand(run, input, scenario = corridorScenario) {
  if (!input || typeof input.id !== "string" || input.id.length < 1 || input.id.length > 128 ||
      !(corridorActions.includes(input.type) || (scenario.strategy && corridorLongActions.includes(input.type))
        || (scenario.industry && input.type === "source") || (scenario.cooperation && corridorJointActions.includes(input.type))
        || (scenario.dispatch && ["dispatch", "schedule-dispatch"].includes(input.type)) || (scenario.power && input.type === "power-plan")
        || (scenario.warehouses && input.type === "stock")
        || (scenario.bookingAdjustments && corridorBookingAdjustmentActions.includes(input.type))
        || (scenario.cooperation && corridorFeederPauseActions.includes(input.type))
        || (scenario.developmentPaths && ["project-operation", "plan-expansion"].includes(input.type))
        || (scenario.naturalHazards && ["hazard-aid", "withdraw-hazard-aid"].includes(input.type))) || input.actor !== run.side ||
      !Number.isInteger(input.year) || !Number.isInteger(input.revision)) return {reason: "invalid-command"};
  const command = {id: input.id, type: input.type, actor: input.actor, year: input.year, revision: input.revision};
  if (input.type === "order" || input.type === "cancel") {
    if (typeof input.project !== "string") return {reason: "invalid-command"};
    command.project = input.project;
  }
  if (input.type === "project-operation") {
    if (typeof input.project !== "string" || !["standby", "operate"].includes(input.choice)) return {reason: "invalid-command"};
    command.project = input.project;
    command.choice = input.choice;
  }
  if (input.type === "plan-expansion") {
    if (typeof input.project !== "string" || (input.phaseTwoYear !== null && !Number.isInteger(input.phaseTwoYear))) {
      return {reason: "invalid-command"};
    }
    command.project = input.project;
    command.phaseTwoYear = input.phaseTwoYear;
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
  if (Object.hasOwn(input, "bookingPlan")) {
    const plan = input.type === "order" && corridorBuildBookingPlan(scenario, run, command.project, input.bookingPlan, command.year);
    if (!plan) return {reason: "invalid-command"};
    command.bookingPlan = plan;
  }
  if (Object.hasOwn(input, "pathPlan")) {
    const path = scenario.developmentPaths?.[run.side]?.find(({projects}) => projects[0] === command.project);
    if (command.type !== "order" || command.followup || !path || !scenario.strategy || !input.pathPlan ||
        typeof input.pathPlan !== "object" || Array.isArray(input.pathPlan)) {
      return {reason: "invalid-command"};
    }
    const {phaseTwoYear, research} = input.pathPlan;
    const opens = corridorProjectYear(scenario, {id: command.project, year: command.year});
    const dates = corridorExpansionDates(scenario, path.projects[1], opens);
    const technologies = scenario.strategy.technologies;
    if (phaseTwoYear !== null && (!dates || !Number.isInteger(phaseTwoYear) ||
        phaseTwoYear < dates.firstStart || phaseTwoYear > dates.lastStart)) return {reason: "invalid-command"};
    if (research !== null && (typeof research !== "string" || !Object.hasOwn(technologies, research) ||
        !technologies[research].specialization)) return {reason: "invalid-command"};
    command.pathPlan = {phaseTwoYear, research};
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
  if (input.type === "schedule-dispatch") {
    const years = corridorDispatchScheduleYears(scenario, run, input.year);
    const options = corridorDispatchOptions(scenario, run);
    if (!years.length || !Array.isArray(input.schedule) || input.schedule.length !== years.length) return {reason: "invalid-command"};
    const schedule = years.map(year => input.schedule.find(entry => entry?.year === year));
    if (schedule.some(entry => !entry || typeof entry.choice !== "string" ||
      (entry.choice !== "auto" && !Object.hasOwn(options, entry.choice)))) return {reason: "invalid-command"};
    command.schedule = schedule.map(({year, choice}) => ({year, choice}));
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
  if (corridorContributionActions.includes(command.type)) {
    if (typeof input.offer?.id !== "string" || !Number.isSafeInteger(input.offer.contribution)) return {reason: "invalid-command"};
    command.offer = {id: input.offer.id, contribution: input.offer.contribution};
  }
  if (command.type === "adjust-booking") {
    if (!Number.isSafeInteger(input.offer.lots)) return {reason: "invalid-command"};
    command.offer.lots = input.offer.lots;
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
  } else if (command.type === "plan-expansion") {
    const opportunity = corridorExpansionOpportunity(scenario, run);
    const {phaseTwoYear} = command;
    if (!opportunity || opportunity.id !== command.project ||
        (phaseTwoYear !== null && (phaseTwoYear <= command.year || phaseTwoYear > opportunity.lastStart))) {
      return {reason: "invalid-command"};
    }
    const savedYear = corridorOpeningPlan(scenario, run)?.phaseTwoYear ?? null;
    if (!opportunity.staged && savedYear === phaseTwoYear) return {reason: "invalid-command"};
    update = opportunity.staged ? {draft: {...run.draft, project: null}} : {};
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
  } else if (command.type === "hazard-aid" || command.type === "withdraw-hazard-aid") {
    update = corridorHazardAidPlan(scenario, run, command);
    if (update.reason) return update;
  } else if (scenario.bookingAdjustments && corridorBookingAdjustmentActions.includes(command.type)) {
    update = corridorBookingAdjustmentPlan(scenario, run, command);
    if (update.reason) return update;
  } else if (scenario.cooperation && corridorFeederPauseActions.includes(command.type)) {
    update = corridorFeederPausePlan(scenario, run, command);
    if (update.reason) return update;
  } else if (command.type === "dispatch") {
    const options = corridorDispatchOptions(scenario, run);
    if (!options) return {reason: "ownership"};
    if (command.choice !== "auto" && !Object.hasOwn(options, command.choice)) return {reason: "invalid-command"};
    update = {draft: {...run.draft, dispatch: command.choice === "auto" ? null : command.choice}};
  } else if (command.type === "schedule-dispatch") {
    const present = command.schedule.find(({year}) => year === command.year);
    const dispatch = present ? (present.choice === "auto" ? null : present.choice) : run.draft.dispatch;
    const dispatchSchedule = Object.fromEntries(command.schedule.flatMap(({year, choice}) =>
      year > command.year && choice !== "auto" ? [[year, choice]] : []));
    update = {draft: {...run.draft, dispatch}, dispatchSchedule};
  } else if (command.type === "project-operation") {
    if (corridorOperableExpansion(scenario, run)?.id !== command.project) return {reason: "project-operation-unavailable"};
    const {standby, ...draft} = run.draft;
    if ((command.choice === "standby") === Boolean(standby)) return {reason: "invalid-command"};
    update = {draft: command.choice === "standby" ? {...draft, standby: command.project} : draft};
  } else if (scenario.cooperation && corridorJointActions.includes(command.type)) {
    update = corridorJointPlan(scenario, run, command);
    if (update.reason) return update;
  } else {
    const report = corridorResolve(run, scenario);
    update = corridorSettlementUpdate(run, report, scenario);
  }
  return {game: {...run, ...update, revision: run.revision + 1, commands: [...run.commands, command]}};
}

const corridorValidRunId = (value) => typeof value === "string" && value.length > 0 && value.length <= 128;
const corridorValidBranchId = (value) => typeof value === "string" && /^[a-f0-9]{32}$/.test(value);

function corridorBranchMetadata(value, scenario) {
  if (!scenario.branchSaves || !value) return null;
  const {id, sourceRunId, year, createdAt, kind} = value;
  if (!corridorValidBranchId(id) || !corridorValidRunId(sourceRunId) || !Number.isInteger(year) || year < 1 || year > scenario.years ||
      !Number.isSafeInteger(createdAt) || createdAt < 0 || createdAt > 8640000000000000) return null;
  if (kind !== undefined && (kind !== "market" || year !== 1 || !scenario.marketCycles)) return null;
  return {id, sourceRunId, year, createdAt, ...(kind ? {kind} : {})};
}

function corridorSameRuleCalendar(a, b) {
  return a.hazardRules === b.hazardRules && a.contractResponseRules === b.contractResponseRules &&
    a.stockRules === b.stockRules && a.projectRules === b.projectRules && a.marketRules === b.marketRules;
}

function corridorBranchSourceMatches(run, source) {
  const branch = run.branch;
  if (!branch || !source || source.runId !== branch.sourceRunId || source.side !== run.side ||
      source.completedYears < branch.year || !corridorSameRuleCalendar(run, source)) return false;
  return branch.kind === "market" ? branch.year === 1 && run.seed !== source.seed
    : !branch.kind && run.seed === source.seed;
}

function corridorBranchSourceValid(run, source, scenario) {
  if (!corridorBranchSourceMatches(run, source)) return false;
  if (run.branch.kind === "market") {
    if (!scenario.marketCycles) return false;
    const openingMarket = game => corridorMarketSchedule(scenario, game.seed)[0].condition.id;
    return openingMarket(run) !== openingMarket(source);
  }
  const prefix = game => JSON.stringify(game.commands.filter(({year}) => year < run.branch.year));
  return prefix(run) === prefix(source);
}

function corridorCalendarSupports(scenario, run, command, offer, field) {
  const revisions = scenario.saveRevisions;
  const introduced = revisions?.findIndex(revision => revision.type === command &&
    (offer === undefined || revision.offers?.includes(offer)) && (field === undefined || revision.field === field)) ?? -1;
  return introduced >= 0 && revisions.findLastIndex(revision => corridorSameRuleCalendar(revision, run)) >= introduced;
}

function corridorRecordRevision(scenario, commands, run) {
  return scenario.saveRevisions?.findLast(revision => {
    const {type, offers, field} = revision;
    return corridorSameRuleCalendar(revision, run) &&
      (!type || commands.some((command) =>
        command?.type === type && (field ? Object.hasOwn(command, field) : offers.includes(command.offer?.id))));
  });
}

function corridorSavedRevision(record, scenario) {
  return scenario.saveRevisions?.find(({scenarioVersion, rulesetVersion}) =>
    record.scenarioVersion === scenarioVersion && record.rulesetVersion === rulesetVersion);
}

function corridorRecordSchema(commands) {
  if (commands.some(command => command?.type === "stock" && corridorStockDrawChoices.includes(command.choice))) return 3;
  return commands.some(command => command && (command.type === "plan-expansion" || Object.hasOwn(command, "pathPlan"))) ? 2 : 1;
}

function corridorRecordMatches(record, scenario) {
  if (!Array.isArray(record?.commands) || record.schemaVersion !== corridorRecordSchema(record.commands) ||
      record.scenarioId !== scenario.id || record.mapDataVersion !== scenario.mapVersion) return false;
  if (record.scenarioVersion === scenario.version && record.rulesetVersion === corridorRulesVersion(scenario)) return true;
  if (!scenario.saveRevisions) return false;
  const saved = corridorSavedRevision(record, scenario);
  if (!saved) return false;
  const required = corridorRecordRevision(scenario, record.commands, saved);
  return required && scenario.saveRevisions.indexOf(saved) >= scenario.saveRevisions.indexOf(required);
}

function corridorRecord(run, scenario = corridorScenario) {
  const {side, runId, seed, commands, branch} = run;
  const {scenarioVersion, rulesetVersion} = corridorRecordRevision(scenario, commands, run)
    ?? {scenarioVersion: scenario.version, rulesetVersion: corridorRulesVersion(scenario)};
  return {schemaVersion: corridorRecordSchema(commands), rulesetVersion, scenarioId: scenario.id, scenarioVersion,
    mapDataVersion: scenario.mapVersion, side, runId, seed, commands, ...(branch ? {branch} : {})};
}

function rememberCorridorSettlement(game, scenario) {
  const report = game.history.at(-1);
  if (report) corridorSettledStates.set(report, {scenario, game});
}

function* restoreCorridorSteps(record, scenario = corridorScenario) {
  if (!corridorRecordMatches(record, scenario) ||
      !Object.hasOwn(scenario.regions, record.side) || !corridorValidRunId(record.runId) ||
      !Number.isInteger(record.seed) || record.seed < 0 || record.seed > 0xffffffff || !Array.isArray(record.commands)) return null;
  const branch = record.branch === undefined ? null : corridorBranchMetadata(record.branch, scenario);
  if (record.branch !== undefined && (!branch || branch.sourceRunId === record.runId)) return null;
  const saved = corridorSavedRevision(record, scenario);
  let run = newCorridor(record.side, record.runId, record.seed, scenario, saved ?? {});
  for (const command of record.commands) {
    const opening = run;
    const result = applyCorridorCommand(run, command, scenario);
    if (!result.game || result.repeated) return null;
    run = result.game;
    if (command.type === "advance") {
      rememberCorridorSettlement(run, scenario);
      yield opening;
    }
  }
  if (branch && run.completedYears < branch.year - 1) return null;
  return branch ? {...run, branch} : run;
}

function finishCorridorHistory(steps, onSettlement) {
  let step = steps.next();
  while (!step.done) {
    onSettlement?.(corridorYear(step.value));
    step = steps.next();
  }
  return step.value;
}

function restoreCorridor(record, scenario = corridorScenario, onSettlement) {
  return finishCorridorHistory(restoreCorridorSteps(record, scenario), onSettlement);
}

function* corridorBranchStartSteps(run, requested, runId, scenario) {
  const branch = corridorBranchMetadata(requested, scenario);
  if (!branch || !corridorValidRunId(runId) || runId === branch.sourceRunId ||
      !Number.isInteger(run.seed) || run.seed < 0 || run.seed > 0xffffffff) return null;
  const commands = run.commands.filter(({year}) => year < branch.year);
  const record = corridorRecord({...run, runId, commands, branch}, scenario);
  const settled = corridorSettledStates.get(run.history[branch.year - 2]);
  if (settled?.scenario === scenario) {
    const {game} = settled;
    // Reuse a settled state only when the exact history and command prefix are still shared.
    if (game.side === run.side && game.seed === run.seed && game.completedYears === branch.year - 1 &&
        game.history.every((report, index) => report === run.history[index]) &&
        game.commands.length === commands.length && game.commands.every((command, index) => command === commands[index]) &&
        corridorRecordMatches(record, scenario) && corridorSameRuleCalendar(game, corridorSavedRevision(record, scenario) ?? {})) {
      return {...game, runId, branch};
    }
  }
  const copy = yield* restoreCorridorSteps(record, scenario);
  return copy?.completedYears === branch.year - 1 ? copy : null;
}

function corridorBranchStart(run, branch, runId, scenario) {
  return finishCorridorHistory(corridorBranchStartSteps(run, branch, runId, scenario));
}

function* forkCorridorSteps(run, year, runId, createdAt, scenario, seed = run.seed) {
  if (!Number.isInteger(year) || year < 1 || year > run.completedYears) return null;
  const newMarket = seed !== run.seed;
  if (newMarket) {
    if (year !== 1 || !scenario.marketCycles || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return null;
    const firstMarket = (value) => corridorMarketSchedule(scenario, value)[0].condition.id;
    if (firstMarket(seed) === firstMarket(run.seed)) return null;
  }
  const branch = {id: runId, sourceRunId: run.runId, year, createdAt, ...(newMarket ? {kind: "market"} : {})};
  return yield* corridorBranchStartSteps(newMarket ? {...run, seed} : run, branch, runId, scenario);
}

function forkCorridor(run, year, runId, createdAt, scenario, seed = run.seed) {
  return finishCorridorHistory(forkCorridorSteps(run, year, runId, createdAt, scenario, seed));
}

function corridorEndingDeficits(run) {
  const {cash, history} = run;
  if (!history.length) return [];
  return Object.entries(cash).filter(([, closing]) => closing < 0).map(([side, closing]) => {
    const lastSolvent = history.findLastIndex((report) => report.closing[side] >= 0);
    const first = history[lastSolvent + 1];
    return {side, closing, firstYear: first.year, firstBalance: first.closing[side]};
  }).sort((a, b) => Number(b.side === run.side) - Number(a.side === run.side) || a.closing - b.closing || corridorTie(a.side, b.side));
}

function corridorDeficitRetry(run, firstYear) {
  const investment = run.history.findLast(({year, ordered}) => year <= firstYear && ordered.some(({owner}) => owner === run.side));
  if (!investment) return {year: firstYear, project: null};
  return {year: investment.year, project: investment.ordered.find(({owner}) => owner === run.side).id};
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
