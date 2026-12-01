let corridorPlanningCache;
let corridorBuildReviewTask;
let corridorCashReviewTask;

const corridorBuildComparison = {title: ["工程对照", "Build comparison"], heading: "#corridor-local-plan-heading", extended: false};
const corridorLongCashComparison = {title: ["预算方案对比", "Compare budget choices"], heading: "#corridor-cash-plan-heading", extended: false};
const corridorOrderComparison = {title: ["订单评审准备", "Prepare for order review"], heading: "#corridor-order-response-heading", extended: false};
const corridorStormComparison = {title: ["台风准备与货运考核", "Storm preparation and freight assessments"],
  heading: "#corridor-hazard-plan-heading", extended: true};

const corridorBackgroundComparisons = new Map([
  ["supply", {title: ["供货对比", "Supply comparison"], heading: "#corridor-supply-plan-heading", extended: false}],
  ["freight-schedule", {title: ["货运考核发运", "Assessment freight plan"], heading: "#corridor-freight-schedule-heading", extended: true}],
  ["preparation", {title: ["考核前准备", "Prepare for assessment"], heading: "#corridor-preparation-heading", extended: true}],
  ["power", {title: ["供电方案", "Power plans"], heading: "#corridor-power-plan-heading", extended: false}],
  ["power-preparation", {title: ["供电考核准备", "Prepare for power assessments"], heading: "#corridor-grid-preparation-heading", extended: true}],
  ["market-preparation", {title: ["市场切换准备", "Prepare for the next market"], heading: "#corridor-market-preparation-heading", extended: true}],
  ["closing", {title: ["推演终局", "Preview ending"], heading: "#corridor-closing-heading", extended: true}],
  ["expansion", {title: ["二期开工比较", "Compare expansion timing"], heading: "#corridor-expansion-heading", extended: true}],
  ["project-operations", {title: ["二期运营对照", "Compare expansion operations"], heading: "#corridor-project-operations-heading", extended: false}],
  ["feeder-operations", {title: ["支线运营谈判", "Feeder operations negotiation"], heading: "#corridor-feeder-operations-heading", extended: false}],
  ["transit-response", {title: ["港口应对对照", "Compare port responses"], heading: "#corridor-transit-response-heading", extended: false}],
]);

function corridorLocalPlans(scenario, run, product, report, options) {
  const item = scenario.freight[product];
  if (product ? !item || item.owner !== run.side || item.buyer :
    Object.values(scenario.freight).some(({owner, buyer}) => owner === run.side && !buyer)) return null;
  const hub = scenario.strategy.roles[run.side].primary;
  const routes = Object.entries(scenario.routes).filter(([id, route]) => report.flow.routes[id] &&
    (item ? route.cargo === product : corridorRouteLimits(scenario, route).includes(hub)));
  const origin = scenario.nodes[item?.origin];
  const recipe = scenario.industry?.recipes[product];
  const inputs = recipe ? corridorRecipeInputs(recipe).map(([, input]) => input) : [];
  const produced = new Set([origin?.limit, recipe?.sharedHandling, ...inputs.map(({local}) => local.limit)].filter(Boolean));
  const supply = new Set(produced);
  const suppliers = new Set(inputs.flatMap(({suppliers}) => suppliers));
  for (const route of Object.values(scenario.routes)) {
    if (!suppliers.has(route.cargo)) continue;
    for (const edge of route.path.map((id) => scenario.edges[id])) {
      if (edge.to === item.origin) for (const limit of corridorEdgeLimits(edge)) supply.add(limit);
    }
  }
  const channels = new Set(routes.flatMap(([, route]) => corridorRouteLimits(scenario, route)));
  const rates = new Set(routes.flatMap(([, route]) => route.rates));
  const closed = new Set(Object.entries(scenario.cooperation?.connections ?? {}).flatMap(([project, {routes}]) => {
    const opens = corridorConnectionOpening(scenario, report.cooperation.jointProjects, project);
    return opens === null || opens > report.year ? routes : [];
  }));
  const traced = routes.filter(([id, route]) => !closed.has(id) && corridorRouteOpen(scenario, route, report.year));
  const full = new Set(traced.flatMap(([id]) => report.flow.routes[id].blockers));
  const shortage = corridorProductionConstraints.get(report.flow)?.get(product);
  const groups = {production: [], capacity: [], dispatch: [], sourcing: []};
  const dispatch = scenario.dispatch?.[run.side];
  const stockAtClose = run.history.at(-1)?.flow.stock;
  const rank = (a, b) => b.priority - a.priority || a.opens - b.opens || a.cost - b.cost || corridorTie(a.key, b.key);
  for (const choice of options) {
    const {key, id, type, opens, source, stock} = choice;
    if (source?.product === product && corridorChangesOperation(scenario, run, choice)) {
      groups.sourcing.push({key, priority: Number(shortage?.missing.includes(source.input ?? null) ?? false)});
    }
    if (stock && scenario.warehouses[stock.warehouse].product === product &&
        (stock.choice !== "draw" || stockAtClose?.[stock.warehouse]?.closing > 0) &&
        (!["buffer", "fill"].includes(stock.choice) || corridorYear(run) < scenario.years) &&
        corridorChangesOperation(scenario, run, choice)) {
      const input = scenario.warehouses[stock.warehouse].input;
      groups.sourcing.push({key, priority: Number(shortage?.missing.includes(input ?? null) ?? false)});
    }
    if (type === "dispatch" && dispatch?.cargo === product && id !== (run.draft.dispatch ?? "auto")) {
      groups.dispatch.push({key});
    }
    if (type !== "build" && type !== "joint") continue;
    if (type === "build" ? id === run.draft.project : id === run.draft.joint?.id && choice.offer.contribution === run.draft.joint.contribution) continue;
    const project = type === "build" ? corridorProject(scenario, id, run) : scenario.cooperation.projects[id];
    const cost = type === "build" ? project.cost : choice.offer.contribution;
    const effects = Object.keys(type === "build" ? project.limits ?? {} : project.gains);
    const capacity = effects.concat(Object.keys(project.relief ?? {}));
    if (effects.some((limit) => supply.has(limit))) {
      const priority = Number(effects.some((limit) => produced.has(limit))) + Number(effects.some((limit) => full.has(limit)));
      groups.production.push({key, opens, cost, priority});
    } else if (capacity.some((limit) => channels.has(limit)) || Object.keys(project.rates ?? {}).some((rate) => rates.has(rate))) {
      groups.capacity.push({key, opens, cost, priority: Number(capacity.some((limit) => full.has(limit)))});
    }
  }
  return {groups: {production: groups.production.sort(rank).map(({key}) => key),
    capacity: groups.capacity.sort(rank).map(({key}) => key), dispatch: groups.dispatch.map(({key}) => key),
    sourcing: groups.sourcing.sort((a, b) => b.priority - a.priority).map(({key}) => key)},
    full: [...full], shortage};
}

function corridorFeederFallback(comparison) {
  const connection = comparison?.feederChoice?.connection;
  if (!connection || ![comparison.a, comparison.b].some(({reports: [report], choice}) =>
    (report.cooperation.quote?.reason && ["joint", "feeder-package"].includes(choice.type)) ||
    (report.request?.reason && ["booking", "feeder-package"].includes(choice.type)))) return null;
  const {cooperation, freight, routes} = activeCorridorScenario;
  const {side} = corridorRun;
  const product = cooperation.connections[connection].routes.map((id) => routes[id].cargo)
    .find((id) => freight[id].owner === side);
  const partner = cooperation.projects[connection].partners.find((id) => id !== side);
  return product && partner ? {product, partner} : null;
}

function startCorridorPlanner(type, {corridorProduct: product, corridorInput: input, corridorWarehouse: warehouse,
  corridorOption: routeOption, corridorCompareOption: compareOption, corridorOrigin, corridorAssessmentYear: assessmentYear,
  corridorReviewGoal: reviewGoal} = {}) {
  const wantsFallback = type === "local" && corridorOrigin === "feeder";
  const fallback = wantsFallback ? corridorFeederFallback(corridorPlanningSnapshot()?.comparison) : null;
  if (wantsFallback && !fallback) return false;
  const available = corridorPlanOptions(activeCorridorScenario, corridorRun, type);
  const transitOrigin = type === "transit-response" && corridorTransitPlannerOrigin();
  if (type === "transit-response" && (!transitOrigin || available.length < 2)) return false;
  if (type === "cash" && (corridorView.tab !== "budget" || corridorView.year !== null || corridorView.budget?.side !== corridorRun.side)) return false;
  const projectOperations = type === "project-operations";
  if (projectOperations && (available.length < 2 || (corridorView.tab !== "plan" &&
    (corridorView.tab !== "report" || corridorView.year !== corridorRun.completedYears)))) return false;
  if (type === "expansion") {
    if (available.length < 2) return false;
    if (!["plan", "report"].includes(corridorView.tab)) {
      const {id} = corridorExpansionOpportunity(activeCorridorScenario, corridorRun);
      const {node, plot} = activeCorridorScenario.projects[id];
      const {tab, year, selection} = corridorView;
      if (tab !== "network" || year !== null || selection?.type !== "corridor-node" ||
          selection.id !== node || selection.plot !== "plot/" + plot) return false;
    }
  }
  const orderPreparation = type === "orders" && corridorOrderPreparationWindow(activeCorridorScenario, corridorRun);
  const fromOrderReport = orderPreparation && corridorView.tab === "report" && corridorView.year === corridorRun.completedYears &&
    corridorView.layer === "flow";
  const fromCapacityOrders = type === "orders" && corridorOrigin === "capacity-orders" && corridorView.tab === "capacity-impact"
    && corridorView.year === null && !corridorView.capacityReview?.landfall;
  if (type === "orders" && (!available.length || corridorView.tab !== "plan" && !fromOrderReport && !fromCapacityOrders)) return false;
  if (type === "market-preparation" && (!["plan", "market"].includes(corridorView.tab) || !available.length)) return false;
  const terminalClosing = type === "closing" && corridorOrigin === "terminal-closing" && corridorView.tab === "network"
    && corridorView.year === null && corridorView.selection?.type === "corridor-node"
    && corridorTerminalTradePlan(corridorView.selection.id);
  if (type === "closing" && (!available.length || !terminalClosing && !["plan", "report"].includes(corridorView.tab))) return false;
  const closingReport = type === "closing" && corridorResolve(corridorRun, activeCorridorScenario);
  const finalOrders = closingReport && corridorClosingOrderServices(closingReport).length > 0;
  if (type === "freight-schedule" && (!["plan", "report", "strategy"].includes(corridorView.tab) || !available.length)) return false;
  if (type === "assessment" && (activeCorridorScenario.id !== mainCorridorScenarioId || available.length < 2)) return false;
  if (type === "power" && available.length < 2) return false;
  if (type === "power-preparation" && (activeCorridorScenario.id !== mainCorridorScenarioId || available.length < 2)) return false;
  if (type === "hazard" && available.length < 2) return false;
  if (type === "booking-adjustment" && available.length < 2) return false;
  const latestReport = corridorView.tab === "report" && (corridorView.year ?? corridorRun.completedYears) === corridorRun.completedYears;
  const feederOrigin = type === "feeder-operations" && corridorView.tab === "network" && corridorView.year === null &&
    corridorView.selection?.type === "corridor-node" && corridorTerminalFeederAt(corridorView.selection.id, corridorViewedReport())
    ? corridorTerminalSnapshot() : null;
  if (type === "feeder-operations" && (available.length < 2 || (!feederOrigin && !latestReport && !["plan", "booking"].includes(corridorView.tab)))) return false;
  if (type === "preparation" && (activeCorridorScenario.id !== mainCorridorScenarioId || !available.length)) return false;
  const supply = type === "supply" && corridorView.tab === "booking" && !corridorRun.draft.joint &&
    corridorSupplyComparison(activeCorridorScenario, available.find(({key}) => key === (compareOption ?? "current")),
      available.find(({key}) => key === routeOption));
  if (type === "supply" && !supply) return false;
  const report = fallback ? corridorResolve(corridorRun, activeCorridorScenario) : type === "local" && corridorLocalDecisionOrigin();
  const options = fallback ? available.filter(({type}) => type === "build" || type === "dispatch") : available;
  const localProduct = fallback?.product ?? product ?? "";
  const local = report && corridorLocalPlans(activeCorridorScenario, corridorRun, localProduct, report, options);
  const keys = local && Object.values(local.groups).flat();
  if (type === "local" && !keys?.length) return false;
  if (local) {
    const {tab, year, layer, selection, planner} = corridorView;
    const builds = options.filter(({type, key}) => type === "build" && keys.includes(key)).map(({key}) => key);
    Object.assign(local, {product: localProduct, report, keys, builds, fallback,
      origin: {tab, year, layer, selection, scroll: $("#inspector").scrollTop,
        ...(fallback ? {planner, cache: corridorPlanningCache} : {})}});
  }
  const route = type === "route" && corridorView.selection?.type === "corridor-route" ? corridorView.selection.id : null;
  const routeChoice = route && available.find(({key}) => key === routeOption);
  const dispatch = routeChoice?.type === "dispatch" && activeCorridorScenario.dispatch?.[corridorRun.side]?.cargo ===
    corridorRoutes(activeCorridorScenario)[route]?.cargo;
  if (type === "route" && (corridorView.tab !== "network" || !route || corridorView.year != null ||
    !(dispatch || routeChoice?.type === "build" || routeChoice?.type === "joint"))) return false;
  cancelCorridorForecast();
  const preferred = activeCorridorScenario.regions[corridorRun.side].first.find((id) => id !== corridorRun.draft.project
    && available.some(({key}) => key === "build/" + id));
  const sources = type === "source" ? available.filter((option) => option.type === "source"
    && (!product || option.source.product === product && option.source.input === input)
    && option.source.choice !== (corridorRun.sourcing[corridorSourceKey(option.source)] ?? "auto")) : [];
  const supplier = sources.find(({key}) => key === routeOption)
    ?? (input !== undefined ? sources.find((option) => option.source.choice === "local") : null)
    ?? sources.find((option) => !["auto", "local"].includes(option.source.choice))
    ?? sources.find((option) => option.source.choice === "local") ?? sources[0];
  const worksitePower = type === "power" && corridorOrigin === "worksite-power";
  const terminalPower = type === "power-preparation" && corridorOrigin === "terminal-power";
  if (worksitePower && (corridorView.tab !== "network" || corridorView.selection?.type !== "corridor-node" ||
      (corridorView.year !== null && corridorView.year !== corridorRun.completedYears))) return false;
  if (terminalPower && (corridorView.tab !== "network" || corridorView.year !== null ||
      corridorView.selection?.type !== "corridor-node" || corridorTerminalSites[corridorView.selection.id]?.powerGrid !== corridorRun.side)) return false;
  const powerOrigin = worksitePower || terminalPower ? {
    ...corridorReviewOrigin(terminalPower ? "#corridor-terminal-power-prepare" : "#corridor-worksite-power-compare"),
    camera: corridorTerminalSnapshot().camera,
  } : ["power", "power-preparation"].includes(type) && corridorView.tab === "power"
    ? corridorReviewOrigin(type === "power" ? "#corridor-power-compare" : "#corridor-power-prepare") : null;
  const powerLink = powerOrigin?.selection?.type === "corridor-route"
    && activeCorridorScenario.power.links[corridorPowerLinkKey(powerOrigin.selection.id)];
  const linkPlan = powerLink && available.find(({id, type}) => type === "build"
    ? activeCorridorScenario.projects[id].limits?.[powerLink.limit] > 0
    : type === "joint" && activeCorridorScenario.cooperation.projects[id].gains?.[powerLink.limit] > 0);
  const power = type === "power" && activeCorridorScenario.power?.grids[corridorRun.side]
    ? available.find((option) => option.type === "power" && option.id ===
      ((corridorRun.powerPlan ?? activeCorridorScenario.power.grids[corridorRun.side].plan) === "regional" ? "local" : "regional")) : null;
  const stock = type === "stock" ? available.find((option) => option.stock?.warehouse === warehouse && option.key === routeOption)
    ?? available.find((option) => option.stock?.warehouse === warehouse
      && option.stock.choice === (corridorRun.stockPlans[warehouse] === "buffer" ? "standby" : "buffer")) : null;
  const reserveWatch = Boolean(stock && !routeOption && corridorView.tab === "plan");
  const projects = type === "paths" ? activeCorridorScenario.developmentPaths?.[corridorRun.side].map(({projects}) => projects[0])
    : type === "guide" ? activeCorridorScenario.regions[corridorRun.side].first : null;
  const builds = projects?.map((id) => available.find((option) => option.type === "build" && option.id === id)?.key);
  const strategy = type === "strategy";
  const localAlternative = fallback ? local.groups.dispatch[0] ?? keys[0]
    : (local?.shortage && local.groups.sourcing[0]) || keys?.[0];
  const orderWork = orderPreparation ? available.find(({type, opens}) => type === "build" && opens === orderPreparation.last) : null;
  const orderAlternative = type === "orders" ? orderWork ?? available.find(({type}) => type === "dispatch") ?? available[1] : null;
  const openingInvestment = corridorOrigin === "opening-investment" && corridorView.tab === "plan" && corridorRun.completedYears === 1;
  const selectedAlternative = openingInvestment || ["expansion", "power", "closing", "preparation"].includes(type)
    ? available.find(({key, type: action}) => key === routeOption && (!openingInvestment || action === "build")) : null;
  if (openingInvestment && !selectedAlternative) return false;
  const closingAlternative = closingReport && (selectedAlternative || (finalOrders && corridorClosingServiceInvestment(closingReport, available)) ||
    available.find(({type}) => type === "dispatch") || available[1] || available[0]);
  const powerBuild = type === "power" && (corridorOrigin === "opening-power" || worksitePower) && selectedAlternative?.type === "build";
  if (worksitePower && !powerBuild) return false;
  const expansionYear = type === "expansion" && activeCorridorScenario.strategy.checkYears.includes(assessmentYear) ? assessmentYear : null;
  const storm = type === "hazard" && activeCorridorScenario.strategy.checkYears.includes(assessmentYear) &&
    corridorHazardYear(activeCorridorScenario, corridorRun, corridorYear(corridorRun));
  const hazardAssessment = storm && corridorYear(corridorRun) < storm.onset && assessmentYear >= storm.onset &&
    assessmentYear <= storm.recovery ? assessmentYear : null;
  const hazardChoice = type === "hazard" && available.find(({key}) => key === routeOption);
  const restart = type === "hazard" && !corridorRun.draft.hazardAid && available.find(({type, offer}) =>
    type === "hazard-aid" && offer.contribution * 2 >= activeCorridorScenario.naturalHazards[corridorRun.hazardRules].sites[offer.id].aid.cost);
  const adjustment = type === "booking-adjustment" && !corridorRun.draft.bookingAdjustment && available.find(({offer}) =>
    offer?.lots === corridorRun.reservation.lots && offer.contribution === corridorRun.reservation.held);
  const feederOperation = type === "feeder-operations" && available.slice(1).find(({key}) => key === routeOption);
  const alternative = feederOperation ? feederOperation.key : projectOperations ? available[1].key
    : ["assessment", "hazard", "power-preparation"].includes(type) ? (hazardChoice || restart || linkPlan || available[1]).key
    : adjustment ? adjustment.key
    : type === "orders" ? orderAlternative?.key ?? "current"
      : closingAlternative ? closingAlternative.key
        : local ? localAlternative : route || supply ? routeOption : selectedAlternative?.key ?? stock?.key ?? linkPlan?.key ?? power?.key ?? supplier?.key
    ?? (preferred ? "build/" + preferred : available[1]?.key ?? "current");
  const budgetOrigin = corridorView.tab === "budget" ? corridorReviewOrigin(type === "cash" ? "#corridor-cash-planner" : undefined) : null;
  const expansionOrigin = type === "expansion" ? corridorReviewOrigin("#corridor-expansion-preview") : null;
  const reviewGoalOrigin = reviewGoal && corridorMapPlannerOrigin(corridorClosingTrigger(corridorOrigin));
  const orderOrigin = !reviewGoal && (orderPreparation || finalOrders || fromCapacityOrders)
    ? corridorMapPlannerOrigin(fromCapacityOrders ? corridorCapacityOrderPlannerTrigger
      : finalOrders ? corridorClosingTrigger(corridorOrigin) : corridorOrderPlannerTrigger) : null;
  const sourceOrigin = type === "source" && corridorOrigin === "terminal" && corridorView.tab === "network" &&
    corridorView.selection?.type === "corridor-node" ? corridorTerminalSnapshot() : null;
  const terminalPlanOrigin = terminalClosing ? corridorMapPlannerOrigin("#corridor-terminal-closing")
    : type === "hazard" && corridorOrigin === "rail-crossing" ? corridorMapPlannerOrigin("#corridor-crossing-plan") : null;
  const powerTab = powerOrigin?.tab ?? (type === "power-preparation" && corridorView.tab === "strategy" ? "strategy" : null);
  corridorView.planner = {a: supply && compareOption ? compareOption : "current", b: alternative,
    year: openingInvestment ? selectedAlternative.opens : type === "guide" || dispatch ? corridorYear(corridorRun)
      : terminalClosing ? selectedAlternative?.opens : expansionYear ?? hazardAssessment,
    map: type === "preparation" && available.length === 1 ? "a" : "delta", type, warehouse, route, local, reserveWatch, powerBuild, openingInvestment,
    budgetOrigin, expansionOrigin, powerOrigin, orderOrigin, transitOrigin, feederOrigin, sourceOrigin, terminalPlanOrigin, hazardAssessment,
    reviewGoal, reviewGoalOrigin,
    returnTab: terminalPlanOrigin?.tab ?? orderOrigin?.tab ?? powerTab ?? (["closing", "expansion", "market-preparation", "booking-adjustment", "freight-schedule", "project-operations", "feeder-operations"].includes(type) ? corridorView.tab : budgetOrigin ? "budget" : route ? "network" : supply ? "booking" : strategy ? "strategy"
      : corridorView.tab === "guide" ? "guide" : "plan")};
  if (builds?.length === 2 && builds.every(Boolean)) [corridorView.planner.a, corridorView.planner.b] = builds;
  if (strategy) {
    const specializations = ["research/trade", "research/reserve"];
    const withdraw = available.find(({type: action}) => action === "cancel-research" || action === "clear-policy");
    if (withdraw) corridorView.planner.b = withdraw.key;
    else if (specializations.every((id) => available.some(({key}) => id === key))) {
      [corridorView.planner.a, corridorView.planner.b] = specializations;
    }
  }
  corridorView.tab = "planner";
  corridorView.year = null;
  if (finalOrders) state.open = true;
  const transitRoute = transitOrigin?.selection?.type === "corridor-route" && transitOrigin.selection.id;
  const capacityRoute = fromCapacityOrders && orderOrigin.selection?.type === "corridor-route" && orderOrigin.selection.id;
  corridorView.selection = transitRoute || capacityRoute ? {type: "corridor-route", id: transitRoute || capacityRoute}
    : sourceOrigin?.selection ?? powerOrigin?.selection ?? terminalPlanOrigin?.selection ?? corridorPlannerRouteSelection();
  if (sourceOrigin) corridorView.planner.returnTab = "network";
  return true;
}

function returnToCorridorTerminalSourcing(origin) {
  cancelCorridorForecast();
  Object.assign(corridorView, {tab: "network", planner: null});
  restoreCorridorTerminalSnapshot(origin);
  focusCorridorInspectorControl($("#corridor-terminal-sourcing"));
}

function corridorMapPlannerOrigin(trigger) {
  return {...corridorReviewOrigin(trigger), area: corridorView.area, camera: corridorTerminalSnapshot().camera};
}

function closeCorridorMapPlanner(origin, fallback) {
  const {tab, scroll, trigger, open, area} = origin;
  cancelCorridorForecast();
  Object.assign(corridorView, {tab, planner: null});
  if (area !== undefined) corridorView.area = area;
  state.open = open;
  restoreCorridorTerminalSnapshot(origin);
  $("#inspector").scrollTop = scroll;
  ($(trigger) ?? (fallback && $(fallback)))?.focus({preventScroll: true});
}

function closeCorridorLocalPlanner() {
  const {product, origin, fallback} = corridorView.planner.local;
  cancelCorridorForecast();
  if (fallback) corridorPlanningCache = origin.cache;
  Object.assign(corridorView, {tab: origin.tab, year: origin.year, layer: origin.layer, selection: origin.selection,
    planner: origin.planner ?? null});
  renderCorridor();
  $("#inspector").scrollTop = origin.scroll;
  const trigger = fallback ? "#corridor-feeder-fallback" : `.corridor-local-decision [data-corridor-product="${CSS.escape(product)}"]`;
  $(trigger)?.focus({preventScroll: true});
}

function closeCorridorExpansionPlanner() {
  const {tab, year, layer, selection, scroll, open, trigger} = corridorView.planner.expansionOrigin;
  cancelCorridorForecast();
  Object.assign(corridorView, {tab, year, layer, selection, planner: null});
  state.open = open;
  renderCorridor();
  if (tab === "network") frameCorridorFacility(selection.id, selection.plot, true, true);
  $("#inspector").scrollTop = scroll;
  $(trigger)?.focus({preventScroll: true});
}

function closeCorridorOrderPlanner() {
  const origin = corridorView.planner.orderOrigin;
  cancelCorridorForecast();
  Object.assign(corridorView, {tab: origin.tab, area: origin.area, planner: null});
  state.open = origin.open;
  restoreCorridorTerminalSnapshot(origin);
  $("#inspector").scrollTop = origin.scroll;
  $(origin.trigger)?.focus({preventScroll: true});
}

async function forecastCorridorBookingReview(scenario, run, offer, expansionOffer, signal, previous) {
  // The caller supplies a completed review only for the same scenario and turn state.
  const retainedBookingPlans = previous && {first: previous.first, last: previous.last,
    ending: previous.bookingReview.ending, options: previous.options};
  const result = await runCorridorForecast({scenario, run, bookingOffer: offer, expansionOffer, retainedBookingPlans}, signal,
    () => corridorBookingReviewForecast(scenario, run, offer, expansionOffer, retainedBookingPlans));
  if (!result?.feederPlans || !previous) return result;
  const feederPlans = {...previous.feederPlans, ...result.feederPlans};
  return {...result, feederPlans, a: feederPlans[result.options[0].key], b: feederPlans[result.options[1].key]};
}

async function startCorridorBookingReview(offer, active, expansionOffer, feederTurnOrigin, terminalPlanOrigin) {
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  if (!corridorBookingReviewWindow(scenario, run, offer)) return;
  cancelCorridorForecast();
  const controller = new AbortController();
  const {signal} = controller;
  const cache = {run, scenario, mode: "booking", result: null, controller};
  corridorPlanningCache = cache;
  try {
    const result = await forecastCorridorBookingReview(scenario, run, offer, expansionOffer, signal);
    if (signal.aborted || cache !== corridorPlanningCache || !active()) return;
    if (!result) throw new Error("Booking review forecast unavailable");
    cache.result = result;
    [cache.a, cache.b] = result.options.map(({key}) => key);
    const challenge = corridorChallengeForRun(run);
    const preferred = challenge?.year === result.first && challenge.defaultFeederPlan;
    if (preferred && result.feederPlans?.[preferred]) cache.b = preferred;
    const {bookingReview, opening, feederChoice} = result;
    if (feederTurnOrigin) {
      [cache.a, cache.b] = ["ordinary-freight", "booking"];
      state.open = true;
    }
    const route = feederChoice && scenario.agreements[offer.id].route;
    const selection = route ? {type: "corridor-route", id: route} : null;
    if (terminalPlanOrigin) corridorView.offer = offer;
    Object.assign(corridorView, {tab: "planner", selection, year: null, notice: null,
      planner: {a: cache.a, b: cache.b, type: cache.mode, feeder: Boolean(feederChoice),
        year: result.feederChoice?.opens ?? (bookingReview.renewal || bookingReview.ending ? opening : bookingReview.years[0]),
        map: "delta", returnTab: terminalPlanOrigin?.tab ?? feederTurnOrigin?.tab ?? "booking", feederTurnOrigin, terminalPlanOrigin,
        showFeederOverview: Boolean(feederTurnOrigin)}});
    renderCorridor();
    $("#corridor-booking-review-heading")?.focus({preventScroll: true});
    if (route) {
      const path = corridorFeederMapPath(scenario, feederChoice.connection, route);
      if (path) focusCorridorPath(path);
    }
  } finally {
    cache.controller = null;
  }
}

function closeCorridorFeederTurn() {
  const origin = corridorView.planner.feederTurnOrigin;
  cancelCorridorForecast();
  Object.assign(corridorView, {tab: origin.tab, planner: null});
  state.open = origin.open;
  restoreCorridorTerminalSnapshot(origin);
  $("#inspector").scrollTop = origin.scroll;
  focusCorridorReviewTrigger($(origin.trigger));
}

function setCorridorFeederOverview(key) {
  const planner = corridorView.planner;
  if (key) {
    const plans = corridorPlanningSnapshot()?.comparison.feederPlans;
    if (!planner.showFeederOverview || key === "ordinary-freight" || !plans || !Object.hasOwn(plans, key) ||
        corridorFeederQuotePending(corridorPlanningCache)) return;
    Object.assign(planner, {a: "ordinary-freight", b: key});
  } else {
    planner.showFeederOverview = !planner.showFeederOverview;
  }
  renderCorridor({keepScroll: Boolean(key)});
  $(key ? `#corridor-feeder-option-${CSS.escape(key)}` : "#corridor-feeder-overview-toggle")?.focus({preventScroll: true});
}

function corridorFeederQuotePending(cache) {
  return Boolean(cache.controller && cache.requestedFeederTerms);
}

function corridorFeederQuoteTerms(cache) {
  if (corridorFeederQuotePending(cache)) return cache.requestedFeederTerms;
  const {booking, "feeder-expansion": expansion} = cache.result.feederPlans;
  return {booking: booking.choice.offer, expansion: expansion.choice.offer};
}

function toggleCorridorFeederTerms() {
  const {planner} = corridorView;
  if (corridorView.tab !== "planner" || !planner?.feeder) return;
  planner.editFeederTerms = !planner.editFeederTerms;
  renderCorridor({keepScroll: true});
  const control = planner.editFeederTerms ? $("#corridor-feeder-terms select") : $("#corridor-feeder-terms-toggle");
  focusCorridorInspectorControl(control, control?.closest("label") ?? control);
}

async function updateCorridorFeederTerms(control) {
  const {planner} = corridorView;
  const cache = corridorPlanningCache;
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  if (corridorBusy || corridorView.tab !== "planner" || !planner?.feeder || !cache?.result?.feederPlans ||
      cache.run !== run || cache.scenario !== scenario) return;
  const {booking, expansion} = corridorFeederQuoteTerms(cache);
  const field = control.dataset.feederTerm;
  if (!["fee", "lots", "duration", "contribution"].includes(field)) return;
  const value = Number(control.value);
  const offer = field === "contribution" ? booking : {...booking, [field]: value};
  const contribution = field === "contribution" ? {...expansion, contribution: value} : expansion;
  const checked = corridorFeederExpansionOffer(scenario, run, offer, contribution);
  if (!checked || !corridorBookingReviewWindow(scenario, run, offer)) return;

  cancelCorridorForecast();
  const controller = new AbortController();
  const {signal} = controller;
  Object.assign(cache, {controller, requestedFeederTerms: {booking: offer, expansion: checked}, feederQuoteFailed: false});
  const active = () => !signal.aborted && state.mode === "corridor" && corridorView.tab === "planner" &&
    corridorView.planner === planner && corridorRun === run && activeCorridorScenario === scenario &&
    corridorPlanningCache === cache;
  const redraw = () => {
    const focused = document.activeElement?.id;
    renderCorridor({keepScroll: true});
    if (focused) document.getElementById(focused)?.focus({preventScroll: true});
  };
  redraw();
  try {
    const result = await forecastCorridorBookingReview(scenario, run, offer, checked, signal, cache.result);
    if (!active()) return;
    if (!result?.feederPlans) throw new Error("Feeder forecast unavailable");
    cache.result = result;
    planner.year = Math.min(planner.year, result.last);
    Object.assign(corridorView, {offer, jointOffer: checked});
  } catch {
    if (active()) cache.feederQuoteFailed = true;
  } finally {
    if (active()) {
      cache.controller = null;
      cache.requestedFeederTerms = null;
      redraw();
    }
  }
}

function corridorPlanningSnapshot() {
  const planner = corridorView.planner;
  if (corridorView.tab !== "planner" || !planner || corridorFinished(corridorRun, activeCorridorScenario)) return null;
  const {a, b, type: mode, followup, assessmentDispatch, pairedOperation, pathPlans, through} = planner;
  const scenario = activeCorridorScenario;
  const feederPlans = mode === "booking" && corridorPlanningCache?.result?.feederPlans;
  const background = through ? (mode === "cash" ? corridorLongCashComparison : corridorBuildComparison)
    : planner.hazardAssessment ? corridorStormComparison
      : mode === "orders" && planner.orderOrigin ? corridorOrderComparison : corridorBackgroundComparisons.get(mode);
  if (corridorPlanningCache?.run !== corridorRun || corridorPlanningCache.scenario !== scenario ||
      (!feederPlans && (corridorPlanningCache.a !== a || corridorPlanningCache.b !== b)) || corridorPlanningCache.mode !== mode ||
      corridorPlanningCache.followup !== followup || corridorPlanningCache.assessmentDispatch !== assessmentDispatch ||
      corridorPlanningCache.pairedOperation !== pairedOperation || corridorPlanningCache.pathPlans !== pathPlans ||
      corridorPlanningCache.through !== through ||
      (background && corridorPlanningCache.planner !== planner)) {
    cancelCorridorForecast();
    if (mode === "booking") return null;
    corridorPlanningCache = {run: corridorRun, scenario, a, b, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through,
      ...(background ? {planner, background} : {}), result: null, controller: null, failed: false};
    if (background) void calculateCorridorComparison(corridorPlanningCache);
    else corridorPlanningCache.result = compareCorridorPlans(scenario, corridorRun, a, b, false, mode,
      followup, assessmentDispatch, pairedOperation, pathPlans);
  }
  const result = corridorPlanningCache.result;
  const comparison = result?.feederPlans ? {...result, a: result.feederPlans[a], b: result.feederPlans[b]} : result;
  if (!comparison) return null;
  const defaultYear = ["cash", "expansion", "closing", "project-operations", "feeder-operations", "transit-response"].includes(mode) ? comparison.first
    : comparison.orderWindow?.last ?? comparison.supply?.firstService ?? (comparison.supply?.renewal ? comparison.opening : comparison.last);
  const year = Math.max(comparison.first, Math.min(planner.year ?? defaultYear, comparison.last));
  const left = comparison.a.reports[year - comparison.first];
  const right = comparison.b.reports[year - comparison.first];
  const displayed = {year, comparison, left, right, ...corridorPlanDifferences(left, right)};
  if (comparison.orderWindow) displayed.orderStages = corridorOrderPlanStages(displayed);
  else if (mode === "closing") {
    displayed.finalServices = corridorClosingOrderServices(comparison.a.reports[0]);
    if (displayed.finalServices.length) displayed.orderStages = corridorClosingServicePlanStages(displayed);
  }
  return displayed;
}

function corridorPendingComparison() {
  const cache = corridorPlanningCache;
  return corridorView.tab === "planner" && cache?.background && cache.planner === corridorView.planner &&
    cache.run === corridorRun && cache.scenario === activeCorridorScenario && !cache.result ? cache : null;
}

function corridorComparisonOpeningYear(result) {
  return result?.preparation?.year ?? result?.powerPreparation?.[0] ?? result?.freightSchedule?.[0]?.year ??
    result?.marketPreparation?.first ?? result?.pathPhases?.a?.opens ?? result?.pathPhases?.b?.opens;
}

async function calculateCorridorComparison(cache) {
  if (!cache || cache.controller || cache.result) return;
  const controller = new AbortController();
  const {signal} = controller;
  const {scenario, run, a, b, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through, planner, background} = cache;
  const {extended, heading} = background;
  const current = () => !signal.aborted && state.mode === "corridor" && corridorView.tab === "planner" &&
    planner === corridorView.planner && run === corridorRun && scenario === activeCorridorScenario && cache === corridorPlanningCache;
  cache.controller = controller;
  cache.failed = false;
  try {
    const result = await runCorridorForecast({scenario, run, a, b, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through, extended}, signal,
      () => corridorPlanForecast(scenario, run, a, b, extended, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through));
    if (!current()) return;
    cache.result = result;
    cache.failed = !result;
    planner.year ??= corridorComparisonOpeningYear(result) ?? null;
  } catch {
    if (current()) cache.failed = true;
  } finally {
    if (current()) {
      cache.controller = null;
      const waiting = document.activeElement?.closest("[data-forecast-waiting]");
      const revealCashHorizon = planner.revealCashHorizon && !cache.failed;
      if (revealCashHorizon) delete planner.revealCashHorizon;
      renderCorridor({keepScroll: true});
      if (waiting && planner.powerBuild && !cache.failed) {
        const transfers = cache.result.a.reports[0].flow.power.transfers;
        const points = transfers.filter(({buyer}) => buyer === run.side).flatMap(({path}) =>
          path.flatMap(id => corridorPowerLinkPoints(scenario, scenario.power.links[id])));
        if (points.length) focusCorridorPath(points);
        focusCorridorInspectorControl($("#corridor-opening-power-heading"));
      } else if (waiting && revealCashHorizon) focusCorridorInspectorControl($("#corridor-cash-horizon"));
      else if (waiting) $(cache.failed ? "#corridor-forecast-waiting" : heading)?.focus({preventScroll: true});
    }
  }
}

function corridorPendingComparisonPanel({background, failed}) {
  return `<section class="corridor-planning-panel" data-forecast-waiting aria-labelledby="corridor-forecast-waiting">
    <h2 id="corridor-forecast-waiting" tabindex="-1">${localized(background.title)}</h2>
    <p role="status">${failed ? tr("推演暂不可用。", "The forecast is unavailable.") :
      tr("正在计算各年的交付和预算…", "Calculating yearly deliveries and budgets…")}</p>
    ${failed ? `<button type="button" class="secondary" data-corridor-action="forecast-retry">${tr("重试", "Try again")}</button>` : ""}
  </section>`;
}

function corridorComparisonBackButton({type, returnTab, local, budgetOrigin, orderOrigin, powerBuild, powerOrigin, feeder, openingInvestment, feederTurnOrigin,
  transitOrigin, feederOrigin, sourceOrigin, terminalPlanOrigin}, shortLabel = false) {
  const action = feederTurnOrigin ? 'data-corridor-action="feeder-turn-back"'
    : feederOrigin ? 'data-corridor-action="feeder-operations-back"' : local ? 'data-corridor-action="local-plan-back"'
    : type === "expansion" ? 'data-corridor-action="expansion-back"'
      : orderOrigin ? 'data-corridor-action="orders-back"'
        : transitOrigin ? 'data-corridor-action="transit-response-back"' : `data-corridor-action="tab" data-corridor-id="${returnTab}"`;
  const label = terminalPlanOrigin && type === "hazard" ? tr("返回口岸", "Back to crossing")
    : terminalPlanOrigin?.selection?.id === "urumqi" ? tr("返回陆港", "Back to dry port")
    : terminalPlanOrigin || powerOrigin?.tab === "network" && type === "power-preparation" ? tr("返回港区", "Back to terminal")
    : powerOrigin?.tab === "network" ? tr("返回工地", "Back to worksite")
    : orderOrigin?.tab === "capacity-impact" ? tr("返回运力地图", "Back to capacity map")
    : sourceOrigin ? tr("退出试算并返回港区", "Close preview and return to terminal")
    : feederOrigin ? tr("返回港区", "Back to terminal") : transitOrigin ? tr("返回货流影响", "Back to freight impact")
    : local?.fallback ? tr("返回扩容对比", "Back to feeder review")
    : local ? tr("返回结算", "Back to settlement")
      : type === "expansion" && returnTab === "network" ? tr("返回地块", "Back to plot")
          : (orderOrigin || ["expansion", "closing", "project-operations", "feeder-operations"].includes(type)) && returnTab === "report" ? tr("返回战报", "Back to report")
          : feederTurnOrigin ? (returnTab === "report" ? tr("返回战报", "Back to report") : tr("返回建设", "Back to build"))
            : ["booking", "supply"].includes(type) ? tr("返回报价", "Back to offer")
            : type === "market-preparation" && returnTab === "market" ? tr("返回市场日历", "Back to calendar")
              : returnTab === "guide" ? tr("返回引导", "Back to guide")
                : returnTab === "power" ? tr("返回电网", "Back to power map")
                  : budgetOrigin ? tr("返回收支", "Back to cash flow") : tr("返回本年", "Return to turn");
  const compact = shortLabel || ["project-operations", "feeder-operations", "source"].includes(type) || powerBuild || feeder || openingInvestment;
  return `<button class="${compact ? "secondary" : "primary"} advance-button" type="button" ${action}
    ${compact ? `aria-label="${label}"` : ""}>${compact ? tr("返回", "Back") : label}</button>`;
}

function corridorClosingPlanPair({a, b, options}) {
  const choices = [a.choice, b.choice];
  if (choices.some(choice => choice.followup || choice.pairedOperation)) return null;
  const build = choices.find(choice => choice.type === "build");
  if (!build) return null;
  const operation = choices.find(choice => choice !== build);
  return corridorPairedOperatingChoices("closing", build, options).some(({key}) => key === operation.key)
    ? {build: build.key, operation: operation.key} : null;
}

function combineCorridorClosingPlans() {
  const planner = corridorView.planner;
  const displayed = planner?.type === "closing" && corridorPlanningSnapshot();
  const pair = displayed && corridorClosingPlanPair(displayed.comparison);
  if (!pair) return;
  Object.assign(planner, {a: "current", b: pair.build, followup: undefined, pairedOperation: pair.operation, year: displayed.year});
  renderCorridor({keepScroll: true});
  ($("#corridor-plan-b") ?? $("#corridor-forecast-waiting"))?.focus({preventScroll: true});
}

function corridorPendingComparisonDock({failed, planner}) {
  return `<div class="dock-turn"><strong>${failed ? tr("推演暂不可用", "Forecast unavailable") : tr("正在推演…", "Calculating…")}</strong></div>
    ${corridorComparisonBackButton(planner)}`;
}

const corridorPairedPlanInputs = {
  assessment: "corridor-plan-assessment-operation",
  closing: "corridor-plan-closing-operation",
  orders: "corridor-plan-order-operation",
};

function updateCorridorPlanner(control, value) {
  const state = corridorView.planner;
  const displayed = corridorPlanningSnapshot();
  if (!state || !displayed || corridorBusy) return;
  const pathSetting = control.match(/^corridor-plan-(research|phase-two)-([ab])$/);
  const scheduleYear = state.type === "freight-schedule" && Number(control.match(/^corridor-schedule-(\d+)$/)?.[1]);
  const pathChange = state.type === "paths" && ["corridor-plan-a", "corridor-plan-b"].includes(control) &&
    (displayed.comparison.pathPhases?.extended || Boolean(corridorPlanningCache.controller));
  const cashChange = state.type === "cash" && ["corridor-plan-b", "corridor-plan-cash-operation"].includes(control);
  const keepPreviewYear = pathChange || (cashChange &&
    (displayed.comparison.last > displayed.comparison.first || Boolean(corridorPlanningCache.controller)));
  const background = state.orderOrigin || state.hazardAssessment || corridorBackgroundComparisons.has(state.type);
  const keepSelection = displayed.finalServices?.length || state.terminalPlanOrigin || corridorView.selection?.forecastWorksite ||
    ["power", "power-preparation", "transit-response"].includes(state.type);
  if (control === "corridor-plan-map") {
    if (!["delta", "a", "b"].includes(value)) return;
    state.map = value;
  } else if (control === "corridor-plan-year") {
    const year = Number(value);
    if (!Number.isInteger(year) || year < displayed.comparison.first || year > displayed.comparison.last) return;
    state.year = year;
    if (!keepSelection && !displayed.comparison.feederChoice) corridorView.selection = corridorPlannerRouteSelection();
  } else if (displayed.comparison.feederPlans) {
    const side = control === "corridor-plan-a" ? "a" : control === "corridor-plan-b" ? "b" : null;
    if (!side || value === state[side === "a" ? "b" : "a"] || !Object.hasOwn(displayed.comparison.feederPlans, value)) return;
    state[side] = value;
  } else if (control === "corridor-plan-followup") {
    const annualPlan = ["closing", "freight-schedule"].includes(state.type);
    if (!(state.local || annualPlan) || (value && !displayed.comparison.b.followups?.includes(value))) return;
    const booking = state.followup?.booking;
    state.followup = booking ? {project: value || undefined, booking} : value || undefined;
    state.through = undefined;
    state.year = annualPlan ? displayed.year : null;
    corridorView.selection = corridorPlannerRouteSelection();
  } else if (control === "corridor-plan-booking") {
    const options = corridorClosingBookingOptions(displayed.comparison.b.choice);
    const booking = options.find(plan => corridorBookingPlanKey(plan) === value);
    if (!options.length || value && !booking) return;
    const project = typeof state.followup === "string" ? state.followup : state.followup?.project;
    state.followup = booking ? {project, booking} : project;
    state.year = booking ? booking.year + 1 : displayed.year;
  } else if (control === "corridor-plan-assessment-dispatch") {
    const directions = corridorDispatchOptions(activeCorridorScenario, corridorRun);
    if (!displayed.comparison.preparation || !directions || (value !== "auto" && !Object.hasOwn(directions, value))) return;
    state.assessmentDispatch = value === "auto" ? undefined : value;
    state.year = displayed.year;
    corridorView.selection = null;
  } else if (scheduleYear) {
    const choice = displayed.comparison.b.choice;
    const {schedule} = choice.pairedOperation ?? choice;
    const options = corridorDispatchOptions(activeCorridorScenario, corridorRun);
    if (!schedule.some(({year}) => year === scheduleYear) || (value !== "auto" && !Object.hasOwn(options, value))) return;
    state.assessmentDispatch = schedule.map(entry => entry.year === scheduleYear ? {...entry, choice: value} : entry);
    state.year = scheduleYear;
    corridorView.selection = null;
  } else if (Object.values(corridorPairedPlanInputs).includes(control)) {
    const mode = state.type;
    if (corridorPairedPlanInputs[mode] !== control) return;
    const {b, options} = displayed.comparison;
    const operations = corridorPairedOperatingChoices(mode, b.choice, options);
    if (!operations.length || (value && !operations.some(({key}) => key === value))) return;
    state.pairedOperation = value || undefined;
    state.followup = undefined;
    state.year = displayed.year;
    if (!corridorView.selection?.forecastWorksite) corridorView.selection = null;
  } else if (control === "corridor-plan-cash-operation") {
    if (state.type !== "cash" || (value && !displayed.comparison.cashFollowups.some(({key}) => key === value))) return;
    state.pairedOperation = value || undefined;
    state.year = displayed.year;
    corridorView.selection = null;
  } else if (pathSetting) {
    const [, setting, side] = pathSetting;
    const dates = displayed.comparison.pathPhases?.dates[side];
    if (!dates) return;
    const plan = {...state.pathPlans?.[side]};
    if (setting === "research") {
      if (value && !corridorPathSpecializations(activeCorridorScenario).includes(value)) return;
      plan.research = value || undefined;
    } else {
      const year = value === "none" ? null : value === "" ? undefined : Number(value);
      if (!corridorCanSchedulePathExpansion(dates, year)) return;
      plan.phaseTwoYear = year;
    }
    state.pathPlans = {...state.pathPlans, [side]: plan};
  } else {
    const option = displayed.comparison.options.find(({key}) => key === value);
    if (!option) return;
    if (displayed.comparison.supply?.otherSupplier && (option.type !== "joint" ||
        option.id !== displayed.comparison[control.at(-1)]?.choice.id)) return;
    if (state.local && value !== "current" && !state.local.keys.includes(value)) return;
    if (["cash", "expansion", "market-preparation", "transit-response"].includes(state.type) && control === "corridor-plan-a") return;
    if (control === "corridor-plan-a") state.a = value;
    else {
      if (state.b !== value || cashChange) {
        state.followup = undefined;
        state.pairedOperation = undefined;
        if (corridorView.selection?.forecastWorksite) corridorView.selection = null;
      }
      state.b = value;
    }
    if (!cashChange) state.through = undefined;
    const side = control.at(-1);
    const plan = state.pathPlans?.[side];
    if (plan && !corridorCanSchedulePathExpansion(corridorPathExpansionDates(activeCorridorScenario, corridorRun.side, option), plan.phaseTwoYear)) {
      state.pathPlans = {...state.pathPlans, [side]: {...plan, phaseTwoYear: undefined}};
    }
    state.year = background || keepPreviewYear ? displayed.year : null;
    if (!keepSelection) corridorView.selection = corridorPlannerRouteSelection();
  }
  renderCorridor({keepScroll: true});
  (document.getElementById(control) ?? $("#corridor-forecast-waiting") ?? $(".corridor-forecast [aria-pressed='true']"))?.focus({preventScroll: true});
  if (pathSetting || (keepPreviewYear && !state.through)) {
    void extendCorridorForecast();
  }
}

function openCorridorLongCashForecast() {
  const displayed = corridorPlanningSnapshot();
  const planner = corridorView.planner;
  const through = activeCorridorScenario.years;
  if (planner?.type !== "cash" || !displayed || displayed.comparison.extendedLast >= through) return;
  Object.assign(planner, {through, year: displayed.year, revealCashHorizon: true});
  renderCorridor({keepScroll: true});
  focusCorridorInspectorControl($("#corridor-forecast-waiting"));
}

function cancelCorridorForecast() {
  if (corridorBuildReviewTask && (state.mode !== "corridor" || corridorView.tab !== "planner" ||
      corridorBuildReviewTask.planner !== corridorView.planner || corridorBuildReviewTask.run !== corridorRun)) {
    corridorBuildReviewTask.controller.abort();
    corridorBuildReviewTask = null;
  }
  if (corridorCashReviewTask && (state.mode !== "corridor" || corridorView.tab !== "planner" ||
      corridorCashReviewTask.planner !== corridorView.planner || corridorCashReviewTask.run !== corridorRun)) {
    corridorCashReviewTask.controller.abort();
    corridorCashReviewTask = null;
  }
  const controller = corridorPlanningCache?.controller;
  if (!controller) return;
  corridorPlanningCache.controller = null;
  controller.abort();
}

async function toggleCorridorBuildReview() {
  const planner = corridorView.planner;
  const local = planner?.local;
  if (corridorView.tab !== "planner" || !local || local.builds.length < 2) return;
  const button = "#corridor-review-builds";
  const previous = local.buildReview;
  if (previous && !previous.failed) {
    if (previous.result) previous.visible = !previous.visible;
    else {
      corridorBuildReviewTask?.controller.abort();
      corridorBuildReviewTask = null;
      local.buildReview = null;
    }
    renderCorridor({keepScroll: true});
    focusCorridorInspectorControl($(previous.visible && previous.result ? "#corridor-build-review-heading" : button));
    return;
  }
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  const controller = new AbortController();
  const {signal} = controller;
  const task = {controller, planner, run};
  const review = {visible: true, result: null, failed: false};
  corridorBuildReviewTask = task;
  local.buildReview = review;
  renderCorridor({keepScroll: true});
  $(button)?.focus({preventScroll: true});
  const current = () => !signal.aborted && state.mode === "corridor" && corridorView.tab === "planner" &&
    corridorView.planner === planner && scenario === activeCorridorScenario && run === corridorRun && task === corridorBuildReviewTask;
  try {
    const buildReview = {product: local.product, keys: local.builds};
    const result = await runCorridorForecast({scenario, run, buildReview}, signal,
      () => corridorBuildReviewForecast(scenario, run, buildReview));
    if (current()) {
      review.result = result;
      review.failed = !result;
    }
  } catch {
    if (current()) review.failed = true;
  } finally {
    if (current()) {
      corridorBuildReviewTask = null;
      const focused = document.activeElement?.id === "corridor-review-builds";
      renderCorridor({keepScroll: true});
      if (focused) focusCorridorInspectorControl($(review.failed ? button : "#corridor-build-review-heading"));
      $("#development-announcement").textContent = review.failed ? tr("工程对照暂不可用。", "Build comparison is unavailable.")
        : tr("工程对照已完成。", "Build comparison is ready.");
    }
  }
}

function selectCorridorBuildReview(key) {
  const planner = corridorView.planner;
  const review = planner?.local?.buildReview?.result;
  if (corridorView.tab !== "planner" || !review?.rows.some(row => row.id && row.key === key)) return;
  planner.local.buildReview.visible = false;
  Object.assign(planner, {a: "current", b: key, followup: undefined, through: review.last, year: review.last, map: "delta"});
  corridorView.selection = null;
  renderCorridor({keepScroll: true});
  const heading = $("#corridor-forecast-waiting") ?? $("#corridor-local-plan-heading");
  focusCorridorInspectorControl(heading);
}

function corridorBuildReviewPanel(local) {
  if (local.builds.length < 2) return "";
  const scenario = activeCorridorScenario;
  const review = local.buildReview;
  const {result, visible, failed} = review ?? {};
  const button = `<button id="corridor-review-builds" class="secondary" type="button" data-corridor-action="review-builds"
    aria-expanded="${Boolean(visible)}" aria-controls="corridor-build-review">${failed ? tr("重试工程对照", "Retry build comparison")
        : visible ? tr("收起工程对照", "Hide build comparison") : tr("并排比较工程", "Compare builds side by side")}</button>`;
  const trial = result && `${corridorYearLabel(result.first)}${result.first === result.last ? "" : " – " + corridorYearLabel(result.last)}`;
  const label = local.product ? tr("累计交付", "Total deliveries") : tr("累计处理量", "Total throughput");
  const row = ({key, id, opens, lots, funds}) => {
    const project = id && corridorProject(scenario, id, corridorRun);
    const name = project ? localized(project.label) : tr("现有安排", "Current plan");
    const baseline = result.rows[0];
    const delta = measure => project ? `<small data-change="${measure > 0 ? "up" : measure < 0 ? "down" : "same"}">${signedIndex(measure)}</small>` : "";
    return `<tr data-build-review-option="${key}"><th scope="row"><strong>${name}</strong>
      ${project ? `<small>${budgetPoints(project.cost)} · ${corridorYearLabel(opens)}</small>
        <button class="secondary" type="button" data-corridor-action="review-build-map" data-corridor-id="${key}"
          aria-label="${escape(tr(`在地图对照${name}`, `Compare ${name} on the map`))}">${tr("地图对照", "Map comparison")}</button>` : ""}</th>
      <td>${format(lots)}${delta(lots - baseline.lots)}</td><td>${format(funds)}${delta(funds - baseline.funds)}</td></tr>`;
  };
  const ranked = result && [result.rows[0], ...result.rows.slice(1).sort((a, b) => b.lots - a.lots || b.funds - a.funds || corridorTie(a.key, b.key))];
  const results = result ? `<h3 id="corridor-build-review-heading" tabindex="-1">${trial}</h3>
    <table class="compare-table corridor-table"><thead><tr><th scope="col">${tr("工程 · 造价 · 投运年", "Build · cost · opening")}</th>
      <th scope="col">${label}</th><th scope="col">${tr("期末预算", "Closing funds")}</th></tr></thead>
      <tbody>${ranked.map(row).join("")}</tbody></table>
    <p class="fine">${tr("每行只更改本年的工程。交付和资金都算到最后一项工程的投运年。各地照常经营，灾情采用本年已公开的信息。",
      "Each row changes this year’s build. All plans run through the last opening year, with regional responses and disclosed disasters.")}</p>`
    : failed ? `<p role="status">${tr("工程对照暂不可用。", "Build comparison is unavailable.")}</p>`
      : `<p role="status">${tr("正在逐年比较工程的货量和资金…", "Comparing freight and funds by year…")}</p>`;
  return `<section class="corridor-build-review">${button}<div id="corridor-build-review" ${visible ? "" : "hidden"}>
    ${visible ? results : ""}</div></section>`;
}

async function toggleCorridorCashReview() {
  const {planner} = corridorView;
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  if (corridorView.tab !== "planner" || planner?.type !== "cash") return;
  const previous = planner.cashReview;
  const control = "#corridor-review-cash";
  if (previous?.run === run && !previous.failed) {
    if (previous.result) previous.open = !previous.open;
    else {
      corridorCashReviewTask?.controller.abort();
      corridorCashReviewTask = null;
      planner.cashReview = null;
    }
    renderCorridor({keepScroll: true});
    focusCorridorInspectorControl($(control));
    return;
  }
  const controller = new AbortController();
  const {signal} = controller;
  const task = {controller, run, planner};
  const review = {run, open: true, result: null, failed: false};
  corridorCashReviewTask = task;
  planner.cashReview = review;
  renderCorridor({keepScroll: true});
  $(control)?.focus({preventScroll: true});
  try {
    review.result = await runCorridorForecast({scenario, run, cashReview: true}, signal,
      () => corridorCashReviewForecast(scenario, run));
    review.failed = !review.result;
  } catch {
    review.failed = true;
  } finally {
    if (task === corridorCashReviewTask) {
      corridorCashReviewTask = null;
      if (!signal.aborted && state.mode === "corridor" && corridorView.tab === "planner" &&
          corridorView.planner === planner && activeCorridorScenario === scenario && corridorRun === run) {
        const focused = document.activeElement?.id;
        renderCorridor({keepScroll: true});
        if (focused === "corridor-review-cash" && !review.failed) focusCorridorInspectorControl($("#corridor-cash-review-heading"));
        else if (focused) document.getElementById(focused)?.focus({preventScroll: true});
      }
    }
  }
}

async function extendCorridorForecast() {
  const displayed = corridorPlanningSnapshot();
  const cache = corridorPlanningCache;
  if (!displayed || cache.controller || displayed.comparison.extendedLast <= displayed.comparison.last) return;
  const controller = new AbortController();
  const {signal} = controller;
  const {scenario, run, a, b, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through} = cache;
  const inputs = {scenario, run, a, b, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through};
  const current = () => !signal.aborted && state.mode === "corridor" && corridorView.tab === "planner"
    && corridorRun === cache.run && cache === corridorPlanningCache;
  const renderForecast = () => {
    const focused = document.activeElement;
    const id = focused?.closest(".corridor-planning-panel") ? focused.id : "";
    renderCorridor({keepScroll: true});
    if (!id) return;
    const replacement = id === "corridor-extend-forecast" ? $("#corridor-plan-year") ?? $(".corridor-forecast [aria-pressed='true']") : null;
    (document.getElementById(id) ?? replacement)?.focus({preventScroll: true});
  };
  cache.controller = controller;
  cache.failed = false;
  renderForecast();
  try {
    const result = await runCorridorForecast(inputs, signal,
      () => corridorPlanForecast(scenario, run, a, b, true, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through));
    if (!current()) return;
    if (result) {
      corridorView.planner.year ??= corridorComparisonOpeningYear(result) ?? displayed.year;
      cache.result = result;
    } else cache.failed = true;
  } catch {
    cache.failed = true;
  } finally {
    if (current()) {
      cache.controller = null;
      renderForecast();
      $("#development-announcement").textContent = cache.failed ? tr("推演失败，可以重试。", "Preview failed. You can try again.")
        : tr("后续年份已算出。可点选年份查看地图。", "Future years are ready. Select a year to see it on the map.");
    }
  }
}

function corridorPlanningViewsPower({comparison, orderStages}) {
  if (orderStages?.some(({id}) => id === corridorView.selection?.routeCapacity)) return false;
  const build = corridorView.planner.type === "cash" && corridorCashBuildChoice(comparison.b.choice);
  if (build && corridorPowerGridSide(activeCorridorScenario, activeCorridorScenario.projects[build.id].node)) return true;
  return Boolean(comparison.powerPreparation) || corridorView.planner.type === "power" ||
    [comparison.a, comparison.b].some(({choice}) => choice.type === "power" || choice.pairedOperation?.type === "power");
}

function corridorForecastWorksite(choice) {
  if (!["closing", "freight-schedule"].includes(corridorView.planner?.type) || choice?.type !== "build") return;
  const project = corridorProject(activeCorridorScenario, choice.id, corridorRun);
  const plot = "plot/" + project.plot;
  if (!atlasWorksiteFootprints[project.node]?.[plot]) return;
  return {type: "corridor-node", id: project.node, plot, projectPreview: choice.id, forecastWorksite: choice.id};
}

function corridorPlanningMapState(displayed) {
  const {left, right, routes, orderStages} = displayed;
  const view = corridorView.planner.map;
  const power = activeCorridorScenario.power && corridorPlanningViewsPower(displayed);
  const stage = orderStages?.find(({id}) => id === corridorView.selection?.routeCapacity);
  const site = corridorView.selection;
  const forecastWorksite = view !== "a" && site?.forecastWorksite && site.forecastWorksite === displayed.comparison.b.choice.id ? site : null;
  const base = corridorMapState(view === "a" ? left : right, {preview: true, layer: power ? "power" : "flow",
    capacityStage: stage?.id, forecastWorksite});
  const lines = stage ? collection(base.lines.features.map(feature => feature.properties.type === "corridor-route-capacity"
    ? {...feature, properties: {...feature.properties, color: corridorCapacityMapColors.route}} : feature)) : base.lines;
  if (view !== "delta") return stage ? {...base, lines} : base;
  const deltaById = power ? new Map(Object.entries(right.flow.power.links).map(([id, link]) => ["power/" + id, link.used - left.flow.power.links[id].used]))
    : new Map(routes.map(({id, a, b}) => [id, b - a]));
  const pins = base.pins.map((pin) => ({...pin,
    planningDelta: corridorFacilityUse(pin.id, right.flow).capacity - corridorFacilityUse(pin.id, left.flow).capacity}));
  return {...base, pins, lines: corridorMapChangeLines(lines, deltaById)};
}

function showCorridorForecastWorksite() {
  const worksite = corridorForecastWorksite(corridorPlanningSnapshot()?.comparison.b.choice);
  if (!worksite) return;
  corridorView.selection = worksite;
  corridorView.planner.map = "b";
  renderCorridor({keepScroll: true});
  $("#corridor-forecast-worksite")?.focus({preventScroll: true});
  requestCorridorTerminal(worksite.id);
  frameCorridorFacility(worksite.id, worksite.plot, true, true);
}

function focusCorridorOrderCapacity(id) {
  const stage = corridorPlanningSnapshot()?.orderStages?.find(row => row.id === id);
  if (!stage) return;
  corridorView.selection = {type: "corridor-route", id: stage.route, routeCapacity: id};
  renderCorridor({keepScroll: true});
  focusCorridorInspectorControl($("#corridor-order-capacity-detail"));
  focusCorridorCapacityLocation(stage.location);
}

function corridorPlanningLabel(choice) {
  const scenario = activeCorridorScenario;
  if (choice.type === "project-operation") {
    const name = localized(corridorProject(scenario, choice.id, corridorRun).label);
    return choice.operation === "standby" ? tr(`${name}本年待命`, `Stand by · ${name}`)
      : tr(`恢复${name}运营`, `Restore operation · ${name}`);
  }
  if (choice.type === "cancel-build") return tr(`撤回工程 · ${localized(corridorProject(scenario, choice.id, corridorRun).label)}`,
    `Withdraw construction · ${localized(corridorProject(scenario, choice.id, corridorRun).label)}`);
  if (choice.type === "withdraw-booking") return tr("撤回本年预约申请", "Withdraw booking request");
  if (choice.type === "adjust-booking") {
    const lots = corridorBatches(choice.offer.lots);
    const points = budgetPoints(choice.offer.contribution);
    return tr(`退回 ${lots} · 补偿 ${points}`, `Release ${lots} · Pay ${points}`);
  }
  if (choice.type === "withdraw-booking-adjustment") return tr("保留原预约", "Keep the original booking");
  if (choice.type === "pause-feeder") return tr(`停航一年 · 补偿 ${budgetPoints(choice.offer.contribution)}`,
    `Pause for one year · Offer ${budgetPoints(choice.offer.contribution)}`);
  if (choice.type === "withdraw-feeder-pause") return tr("撤回报价，继续开航", "Withdraw offer and keep sailing");
  if (choice.type === "hazard-booking") {
    const {id, fee, lots = scenario.agreements[id].lots} = choice.offer;
    const name = choice.hardening ? tr("加固＋订舱", "Harden + book") : tr("备用舱位", "Backup slots");
    return `${name} · ${corridorBatches(lots)} · ${format(fee)} ${tr("点／批", "pts/lot")}`;
  }
  if (choice.type === "hazard-aid") return tr(`临时复产 · 出资 ${budgetPoints(choice.offer.contribution)}`,
    `Temporary restart · Offer ${budgetPoints(choice.offer.contribution)}`);
  if (choice.type === "withdraw-hazard-aid") return tr("撤回复产报价", "Withdraw restart offer");
  if (choice.type === "withdraw-co-invest") return tr(`撤回提案 · ${localized(scenario.cooperation.projects[choice.id].label)}`,
    `Withdraw proposal · ${localized(scenario.cooperation.projects[choice.id].label)}`);
  if (choice.type === "build") {
    const name = localized(corridorProject(scenario, choice.id, corridorRun).label);
    return corridorView.planner?.type === "hazard" && choice.pairedOperation
      ? `${name} + ${corridorPlanningLabel(choice.pairedOperation)}` : name;
  }
  if (choice.type === "joint") return `${choice.offer.renewal ? tr("续签", "Renewal") + " · " : ""}${localized(scenario.cooperation.projects[choice.id].label)} · ${budgetPoints(choice.offer.contribution)}`;
  if (choice.type === "dispatch") return corridorDispatchLabel(choice.id);
  if (choice.type === "source") {
    const {product, input, choice: source} = choice.source;
    const label = corridorSourceName(source, product, input);
    const name = input === undefined ? label : `${corridorIngredientName(choice.source)} · ${label}`;
    if (!choice.recoveryPolicy) return name;
    const phase = choice.recoveryPolicy === "pre-disaster" ? tr("灾前策略", "Pre-disaster policy") : tr("灾年策略", "Disruption policy");
    return `${name} · ${phase}`;
  }
  if (choice.type === "power") return corridorPowerPlanLabel(choice.id);
  if (choice.type === "stock") {
    const {warehouse, choice: mode} = choice.stock;
    const label = mode === "draw-this-year" ? tr("本年优先领用", "Prioritize stock this year")
      : mode === "cancel-draw" ? tr("撤回本年领用", "Withdraw this year's draw") : localized(corridorStockModes[mode]);
    return `${corridorWarehouseName(warehouse)} · ${label}`;
  }
  if (choice.type === "research") return localized(scenario.strategy.technologies[choice.id].label);
  if (choice.type === "policy") return localized(scenario.strategy.policies[choice.id].label);
  if (choice.type === "cancel-research") return tr("撤回本年研究安排", "Withdraw planned research");
  if (choice.type === "clear-policy") return tr("撤回本年政策", "Withdraw annual policy");
  if (corridorView.planner?.type === "booking-adjustment") return corridorRun.draft.bookingAdjustment
    ? tr("已安排的调整", "Current proposal") : tr("按原预约履行", "Honor the booking");
  if (corridorView.planner?.type === "feeder-operations") return corridorRun.draft.feederPause
    ? tr("本年已有报价", "Current offer") : tr("继续开航", "Keep sailing");
  return tr("保留当前安排", "Current orders");
}

function corridorPlanningAction(branch) {
  const {choice, reports} = branch;
  if (choice.type === "current") return null;
  if (choice.type === "project-operation") return corridorOperableExpansion(activeCorridorScenario, corridorRun)?.id === choice.id
    ? null : "project-operation-unavailable";
  if (choice.type === "hazard-booking") {
    return reports[0].request?.accepted ? null : reports[0].request?.reason ?? "invalid-command";
  }
  if (choice.type === "build") {
    if (corridorRun.draft.project === choice.id) return "planned";
    return corridorProjectReason(corridorRun, corridorRun.side, choice.id, activeCorridorScenario);
  }
  if (choice.type === "dispatch") return choice.id === (corridorRun.draft.dispatch ?? "auto") ? "planned" : null;
  if (choice.type === "source") return choice.source.choice === (corridorRun.sourcing[corridorSourceKey(choice.source)] ?? "auto") ? "planned" : null;
  if (choice.type === "stock") return choice.stock.choice === (corridorRun.stockPlans[choice.stock.warehouse] ?? "standby") ? "planned" : null;
  if (choice.type === "hazard-aid") return choice.offer.contribution === corridorRun.draft.hazardAid?.contribution
    ? "planned" : reports[0].hazard?.aid?.reason ?? null;
  if (choice.type === "withdraw-hazard-aid") return corridorRun.draft.hazardAid ? null : "invalid-command";
  if (choice.type === "adjust-booking") return reports[0].bookingAdjustment?.reason ?? null;
  if (choice.type === "withdraw-booking-adjustment") return corridorRun.draft.bookingAdjustment ? null : "invalid-command";
  if (choice.type === "pause-feeder") return reports[0].cooperation.feederPause?.reason ?? null;
  if (choice.type === "withdraw-feeder-pause") return corridorRun.draft.feederPause ? null : "invalid-command";
  if (choice.type === "power") {
    const current = corridorRun.powerPlan ?? activeCorridorScenario.power.grids[corridorRun.side].plan;
    return choice.id === current ? "planned" : null;
  }
  if (choice.type === "research") return corridorRun.draft.technology === choice.id ? "planned"
    : corridorResearchReason(activeCorridorScenario, corridorRun, corridorRun.side, choice.id);
  if (choice.type === "policy") return corridorRun.draft.policy === choice.id ? "planned"
    : corridorPolicyReason(activeCorridorScenario, corridorRun, choice.id);
  if (choice.type === "cancel-research" || choice.type === "clear-policy") return null;
  if (corridorRun.draft.joint) return corridorRun.draft.joint.id === choice.offer.id &&
    corridorRun.draft.joint.contribution === choice.offer.contribution ? "planned" : "planner-joint-draft";
  return reports[0].cooperation.quote?.reason ?? null;
}

function corridorSelectedOpeningPlan({pathPhases}, side) {
  if (!pathPhases || activeCorridorScenario.id !== mainCorridorScenarioId) return null;
  const settings = corridorView.planner.pathPlans?.[side];
  if (!pathPhases.extended && settings?.phaseTwoYear === undefined && !settings?.research) return null;
  return {phaseTwoYear: pathPhases[side]?.year ?? null, research: settings?.research ?? null};
}

async function applyCorridorPlanner(side) {
  const displayed = corridorPlanningSnapshot();
  if (displayed?.comparison.feederChoice && corridorFeederQuotePending(corridorPlanningCache)) return;
  const branch = displayed && (side === "a" ? displayed.comparison.a : side === "b" ? displayed.comparison.b : null);
  if (!branch) return;
  const {choice, reports} = branch;
  if (corridorView.planner.type === "project-operations") {
    if (side !== "b" || choice.type !== "project-operation") return;
    const change = corridorPlanOperation(choice);
    await submitCorridorAction(change.type, change.value, "plan");
    $("#corridor-operation-preview")?.focus({preventScroll: true});
    return;
  }
  if (corridorView.planner.type === "freight-schedule") {
    if (side !== "b" || !corridorFreightPlanReady(displayed.comparison)) return;
    const dispatch = corridorPlanOperation(choice.pairedOperation ?? choice);
    if (choice.type === "build") {
      await submitCorridorAction("order", choice.id, "plan", {followup: choice.followup?.id},
        corridorFreightScheduleChanged(displayed.comparison) ? dispatch : undefined);
    } else {
      await submitCorridorAction(dispatch.type, dispatch.value, "plan");
      if (corridorView.tab === "plan") $("#corridor-freight-schedule")?.focus({preventScroll: true});
    }
    return;
  }
  if (corridorView.planner.type === "expansion") {
    if (side !== "b" || choice.key === "current") return;
    const changesDate = Object.hasOwn(choice, "phaseTwo");
    if (changesDate) {
      await submitCorridorAction("plan-expansion", {id: choice.id, phaseTwoYear: choice.phaseTwo?.year ?? null}, "plan");
    } else if (choice.type === "build" && !corridorPlanningAction(branch)) {
      await submitCorridorAction("order", choice.id, "plan");
    } else if (choice.type === "cancel-build" && corridorRun.draft.project === choice.id) {
      await submitCorridorAction("cancel", choice.id, "plan");
    }
    if (corridorView.tab === "plan") {
      if (corridorView.planner.expansionOrigin.tab === "network") {
        closeCorridorExpansionPlanner();
        return;
      }
      cancelCorridorForecast();
      corridorView.planner = null;
      if (changesDate) focusCorridorOpeningPlan();
      else $("#corridor-expansion-preview")?.focus({preventScroll: true});
    }
    return;
  }
  if (corridorView.planner.type === "cash") {
    if (side !== "b" || choice.type === "current") return;
    const {type, value} = corridorPlanCommand(choice);
    const second = choice.pairedOperation && corridorPlanCommand(choice.pairedOperation);
    await submitCorridorAction(type, value, "budget", undefined, second);
    if (corridorView.tab === "budget") {
      cancelCorridorForecast();
      corridorView.planner = null;
      $("#corridor-budget-heading")?.focus({preventScroll: true});
    }
    return;
  }
  if (displayed.comparison.bookingReview) {
    const destination = corridorView.planner.feederTurnOrigin || corridorView.planner.terminalPlanOrigin ? "plan" : "booking";
    if (choice.type === "ordinary-freight" && displayed.comparison.bookingReview.ending && corridorRun.draft.booking) {
      corridorView.offer = corridorRun.draft.booking;
      await submitCorridorAction("withdraw", null, "booking");
      $("#corridor-booking-review")?.focus({preventScroll: true});
    } else if (choice.type === "feeder-package" && !corridorRun.draft.joint && !corridorRun.draft.booking &&
        reports[0].cooperation.accepted?.id === choice.id && reports[0].request?.accepted) {
      corridorView.jointOffer = choice.offer;
      corridorView.offer = choice.bookingOffer;
      await submitCorridorAction("co-invest", choice.offer, "plan", undefined, {type: "request", offer: choice.bookingOffer});
      if (corridorView.tab === "plan") focusCorridorInspectorControl($("#corridor-feeder-package-draft"));
    } else if (choice.type === "booking" && !corridorRun.draft.booking && reports[0].request?.accepted) {
      corridorView.offer = choice.offer;
      await submitCorridorAction("request", null, destination);
      $(destination === "plan" ? "#development-dock .advance-button" : "#corridor-booking-review")?.focus({preventScroll: true});
    } else if (displayed.comparison.feederChoice && choice.type === "joint" && !corridorRun.draft.joint
        && reports[0].cooperation.accepted?.id === choice.id) {
      corridorView.jointOffer = choice.offer;
      await submitCorridorAction("co-invest", choice.offer, destination);
      $("#development-dock .advance-button")?.focus({preventScroll: true});
    }
    return;
  }
  if (choice.type === "current" || corridorPlanningAction(branch)) return;
  const orderResponse = corridorView.planner.type === "orders";
  const closing = corridorView.planner.type === "closing";
  const localSupply = corridorView.planner.local && ["source", "stock"].includes(choice.type);
  const returnsToBuild = orderResponse || closing || localSupply || corridorView.planner.reserveWatch ||
    ["hazard", "market-preparation", "transit-response"].includes(corridorView.planner.type);
  const powerTab = corridorView.planner.powerOrigin?.tab;
  const destination = powerTab === "power" ? "power" : returnsToBuild || powerTab === "network" ? "plan" : null;
  if (corridorView.planner.type === "assessment") {
    const {type, value} = corridorPlanCommand(choice);
    const second = choice.pairedOperation && corridorPlanCommand(choice.pairedOperation);
    await submitCorridorAction(type, value, "plan", {}, second);
    if (corridorView.tab === "plan") focusCorridorInspectorControl($("#corridor-assessment-heading"));
  } else if (choice.type === "hazard-booking") {
    if (choice.hardening) await submitCorridorAction("order", choice.hardening, "plan", {}, {type: "request", offer: choice.offer});
    else await submitCorridorAction("request", null, "plan", {bookingOffer: choice.offer});
    if (corridorView.tab === "plan") focusCorridorInspectorControl($("#corridor-hazard-title"));
  } else if (choice.type === "build") {
    const operation = choice.pairedOperation && corridorPlanOperation(choice.pairedOperation);
    const pathPlan = corridorSelectedOpeningPlan(displayed.comparison, side);
    await submitCorridorAction("order", choice.id, pathPlan ? "plan" : destination ?? corridorView.planner.returnTab,
      {followup: choice.followup?.id, pathPlan, bookingPlan: choice.bookingPlan}, operation);
  } else if (choice.type === "dispatch") await submitCorridorAction("dispatch", choice.id, destination ?? "network");
  else if (choice.type === "source") {
    const {sourceOrigin} = corridorView.planner;
    await submitCorridorAction("source", choice.source, destination ?? "network");
    if (sourceOrigin && corridorView.tab === "network") returnToCorridorTerminalSourcing(sourceOrigin);
  }
  else if (choice.type === "power") await submitCorridorAction("power-plan", choice.id, destination ?? "power");
  else if (choice.type === "stock") {
    await submitCorridorAction("stock", choice.stock, destination ?? (corridorView.planner.budgetOrigin ? "budget" : "network"));
    if (corridorStockDrawChoices.includes(choice.stock.choice) && corridorView.tab === "plan") {
      const heading = $("#corridor-hazard-title");
      focusCorridorInspectorControl(heading, heading?.closest(".corridor-hazard"));
    }
  }
  else if (choice.type === "hazard-aid" || choice.type === "withdraw-hazard-aid") {
    const operation = corridorPlanOperation(choice);
    await submitCorridorAction(operation.type, operation.value, "plan");
  }
  else if (corridorBookingAdjustmentActions.includes(choice.type)) {
    const operation = corridorPlanOperation(choice);
    await submitCorridorAction(operation.type, operation.value, corridorView.planner.returnTab === "booking" ? "booking" : "plan");
  }
  else if (corridorFeederPauseActions.includes(choice.type)) {
    const operation = corridorPlanOperation(choice);
    await submitCorridorAction(operation.type, operation.value, "plan");
    if (corridorView.tab === "plan") focusCorridorInspectorControl($('#inspector [data-corridor-id="feeder-operations"]'));
  }
  else if ((orderResponse || closing) && choice.type !== "joint") await submitCorridorAction(choice.type, choice.id, "plan");
  else if (choice.type === "research" || corridorView.planner.type === "strategy") {
    await submitCorridorAction(choice.type, choice.id, destination ?? "strategy");
  }
  else {
    const operation = choice.pairedOperation && corridorPlanOperation(choice.pairedOperation);
    await submitCorridorAction(corridorJointProposalType(choice.offer), choice.offer,
      destination ?? (corridorView.planner.route ? "network" : "booking"), {}, operation);
  }
}

function corridorPathExpansionControl({choice, phaseTwoReason}, side, {firstStart, lastStart}) {
  const selected = corridorView.planner.pathPlans?.[side]?.phaseTwoYear;
  const control = "corridor-plan-phase-two-" + side;
  const years = Array.from({length: lastStart - firstStart}, (_, i) => firstStart + i + 1);
  const phaseTwo = choice.phaseTwo;
  const project = phaseTwo && corridorProject(activeCorridorScenario, phaseTwo.id, corridorRun);
  return `<div class="corridor-path-expansion">
    <label for="${control}">${tr("二期试算开工", "Phase two start")}</label>
    <select id="${control}">
      <option value="">${tr(`最早 · ${corridorYearLabel(firstStart)}`, `Earliest · ${corridorYearLabel(firstStart)}`)}</option>
      ${years.map(year => `<option value="${year}"${selected === year ? " selected" : ""}>${corridorYearLabel(year)}</option>`).join("")}
      <option value="none"${selected === null ? " selected" : ""}>${tr("仅建设一期", "Phase one only")}</option>
    </select>
    ${phaseTwo ? `<p class="corridor-planning-opening" data-path-phase-two="${phaseTwo.id}" data-phase-two-year="${phaseTwo.year}">
      ${localized(project.label)} · ${budgetPoints(project.cost)}<br>
      ${phaseTwoReason ? `<span data-expansion-blocked="${phaseTwoReason}">${corridorYearLabel(phaseTwo.year)} · ${corridorReasonText(phaseTwoReason)}</span>`
        : tr(`${corridorYearLabel(phaseTwo.year)}开工 → ${corridorYearLabel(phaseTwo.opens)}投运`,
          `${corridorYearLabel(phaseTwo.year)} start → ${corridorYearLabel(phaseTwo.opens)} opening`)}</p>` : ""}
  </div>`;
}

function corridorPathResearchControl({choice, reports, pathResearchBlock}, plan) {
  const scenario = activeCorridorScenario;
  const specialties = corridorPathSpecializations(scenario);
  if (!specialties.length) return "";
  const {technologies} = scenario.strategy;
  const selected = corridorView.planner.pathPlans?.[plan]?.research;
  const research = reports.at(-1).operations.research;
  const planned = corridorPathStudies(scenario, choice.pathResearch);
  const dates = planned.map(id => {
    const order = research.find(item => item.owner === corridorRun.side && item.id === id);
    if (!order) return "";
    const ready = corridorResearchEnd(scenario, order);
    return `<small data-path-research="${id}" data-research-order="${order.year}" data-research-ready="${ready}">
      ${localized(technologies[id].label)} · ${budgetPoints(technologies[id].cost)} ·
      ${tr(`${corridorYearLabel(order.year)}研究 → ${corridorYearLabel(ready)}投用`,
        `Research in ${corridorYearLabel(order.year)} → Ready in ${corridorYearLabel(ready)}`)}</small>`;
  }).join("");
  const blocked = pathResearchBlock ? `<small data-path-research-block="${pathResearchBlock.reason}">
    <button type="button" class="secondary" data-corridor-action="forecast-year" data-corridor-id="${pathResearchBlock.year}"
      data-corridor-forecast-jump="true">${corridorYearLabel(pathResearchBlock.year)}</button>
    · ${localized(technologies[pathResearchBlock.id].label)} · ${corridorReasonText(pathResearchBlock.reason)}</small>` : "";
  const control = "corridor-plan-research-" + plan;
  return `<div class="corridor-path-research">
    <label for="${control}">${tr("研究专长试算", "Preview specialization")}</label>
    <select id="${control}"><option value="">${tr("沿用已安排研究", "Keep current research")}</option>
      ${specialties.map(id => `<option value="${id}" ${id === selected ? "selected" : ""}>${localized(technologies[id].label)}</option>`).join("")}
    </select>${dates}${blocked}
  </div>`;
}

function corridorPlanningFollowupFields({choice, followups}) {
  if (!followups?.length) return "";
  const project = id => corridorProject(activeCorridorScenario, id, corridorRun);
  const year = corridorYear(corridorRun) + 1;
  const followup = choice.followup;
  return `<div class="corridor-planning-year">
    <label for="corridor-plan-followup">${tr(`${corridorYearLabel(year)}再建`, `Build in ${corridorYearLabel(year)}`)}</label>
    <select id="corridor-plan-followup">
      <option value="">${tr("只建首项", "First project only")}</option>
      ${followups.map(id => `<option value="${id}" ${id === followup?.id ? "selected" : ""}>${escape(localized(project(id).label))}</option>`).join("")}
    </select></div>${followup ? `<p class="corridor-planning-opening">${budgetPoints(project(followup.id).cost)} ·
    ${tr(`${corridorYearLabel(followup.year)}确认开工，${corridorYearLabel(followup.opens)}投运。`,
      `Confirm in ${corridorYearLabel(followup.year)} for opening in ${corridorYearLabel(followup.opens)}.`)}</p>` : ""}`;
}

function corridorPlanningOptionBlock(branch, options, side, firstProject, fixed = false, expansionDates = null, openingPlan = null) {
  const {choice} = branch;
  const render = (item) => `<option value="${item.key}" ${item.key === choice.key ? "selected" : ""}>${escape(corridorPlanningLabel(item))}</option>`;
  const groups = [["build", tr("本地建设", "Local construction")], ["joint", tr("跨区共建", "Joint projects")],
    ["dispatch", tr("发运方向", "Dispatch preference")], ["source", tr("采购来源", "Sourcing")], ["power", tr("供电", "Power")],
    ["stock", tr("跨年储备", "Inventory reserves")], ["hazard-booking", tr("登陆年舱位", "Landfall sailings")],
    ["hazard-aid", tr("临时复产", "Temporary restart"), "withdraw-hazard-aid"],
    ["adjust-booking", tr("调整预约", "Adjust booking"), "withdraw-booking-adjustment"],
    ["research", tr("科技研究", "Research"), "cancel-research"],
    ["policy", tr("年度政策", "Annual policies"), "clear-policy"]];
  const reason = corridorPlanningAction(branch);
  const warningAction = side === "b" && corridorView.planner.type === "hazard" && branch.reports[0].hazard?.stage === "warning";
  const settled = branch.reports[0].cooperation;
  const forecastReason = choice.type === "joint" ? settled?.quote?.reason : null;
  const partnerFunding = corridorView.planner.orderOrigin && choice.type === "joint" && settled?.accepted?.id === choice.id
    ? Object.entries(settled.accepted.contributions).filter(([side]) => side !== corridorRun.side) : [];
  const supply = choice.type === "joint" && activeCorridorScenario.cooperation.projects[choice.id].qualification;
  const draw = choice.stock?.choice;
  const timing = draw === "draw-this-year" ? tr("本年优先领用，次年沿用原储备策略", "Draw first this year. Your reserve policy resumes next year.")
    : draw === "cancel-draw" ? tr("本年恢复原储备策略", "Resume your reserve policy this year.")
    : choice.stock && corridorRun.draft.stockDraw?.[choice.stock.warehouse] ? tr("从下年起采用", "Applies from next year")
    : ["source", "power", "stock"].includes(choice.type) ? tr("本年起持续采用", "Use for this year and future turns")
    : ["dispatch", "policy", "hazard-aid", "adjust-booking"].includes(choice.type) ? tr("仅在本年生效", "Applies this year only")
    : choice.type === "research" ? tr(`预计 ${corridorYearLabel(choice.opens)}投用`, `Ready in ${corridorYearLabel(choice.opens)}`)
    : ["cancel-research", "clear-policy", "withdraw-hazard-aid", "withdraw-booking-adjustment"].includes(choice.type) ? tr("撤回本年安排", "Withdraw this year’s order")
    : choice.type === "hazard-booking" ? tr(`本年报价，${corridorYearLabel(choice.due)}使用`, `Offer this year for ${corridorYearLabel(choice.due)}`)
    : forecastReason ? tr("试算未签约", "Forecast: no agreement")
    : supply ? tr(`预计${corridorYearLabel(choice.opens)}生效`, `Effective from ${corridorYearLabel(choice.opens)}`)
    : tr(`预计${corridorYearLabel(choice.opens)}投运`, `Expected opening · ${corridorYearLabel(choice.opens)}`);
  const {projects, strategy} = activeCorridorScenario;
  const cost = choice.hardening ? projects[choice.hardening].cost
    : ({build: projects, research: strategy?.technologies, policy: strategy?.policies})[choice.type]?.[choice.id]?.cost;
  const apply = {build: tr("安排建设", "Schedule build"), joint: tr("提交提案", "Submit proposal"),
    dispatch: tr("采用发运方向", "Use preference"), source: tr("采用采购方案", "Use source"), power: tr("采用供电方案", "Use power plan"),
    stock: draw === "draw-this-year" ? tr("安排本年领用", "Schedule this year's draw")
      : draw === "cancel-draw" ? tr("撤回本年领用", "Withdraw this year's draw") : tr("采用储备方案", "Use reserve policy"),
    research: tr("安排研究", "Plan research"), policy: tr("采用政策", "Adopt policy"),
    "cancel-research": tr("撤回研究", "Withdraw research"), "clear-policy": tr("撤回政策", "Withdraw policy"),
    "hazard-booking": choice.hardening ? tr("安排加固和预约", "Save hardening and booking") : tr("提交预约", "Submit booking"),
    "hazard-aid": tr("采用此报价", "Use this offer"), "withdraw-hazard-aid": tr("撤回报价", "Withdraw offer"),
    "adjust-booking": tr("采用调整", "Use adjustment"), "withdraw-booking-adjustment": tr("撤回调整", "Withdraw adjustment")};
  const status = reason === "planned" ? tr("已安排", "Already planned")
    : choice.type === "research" && reason === "research-slot" ? tr("先撤回本年已安排的研究。", "Withdraw this year’s planned research first.")
    : choice.type === "policy" && reason === "policy-slot" ? tr("先撤回本年的其他政策。", "Withdraw the other annual policy first.")
    : reason ? corridorReasonText(reason) : "";
  const mode = corridorView.planner.type;
  const operationControl = corridorPairedPlanInputs[mode];
  const operations = side === "b" ? corridorPairedOperatingChoices(mode, choice, options) : [];
  const singleChoice = mode === "assessment" ? tr("只采用第一项", "First choice only")
    : choice.type === "joint" ? tr("只提交共建", "Joint proposal only") : tr("只安排工程", "Build only");
  const pairedAssessment = side === "b" && mode === "assessment" && choice.pairedOperation && !reason;
  const operatingChoice = operations.length ? `<div class="corridor-planning-year">
    <label for="${operationControl}">${mode === "assessment" ? tr("搭配本年应对", "Add a second response") : tr("搭配经营安排", "Add an operating choice")}</label>
    <select id="${operationControl}"><option value="">${singleChoice}</option>
      ${operations.map(item => `<option value="${escape(item.key)}" ${choice.pairedOperation?.key === item.key ? "selected" : ""}>
        ${escape(corridorPlanningLabel(item))}${mode === "assessment" && item.type === "policy" ? " · " + budgetPoints(strategy.policies[item.id].cost) : ""}</option>`).join("")}</select>
    ${choice.pairedOperation?.type === "dispatch" ? `<small>${tr("发运方向仅本年生效。", "Dispatch applies this year only.")}</small>` : ""}</div>` : "";
  const applyLabel = choice.offer?.renewal ? tr("提交续签提案", "Propose renewal")
    : choice.bookingPlan || choice.followup ? tr("采用分年计划", "Use phased plan")
    : choice.pairedOperation ? tr("保存两项安排", "Save both choices") : openingPlan ? tr("采用发展计划", "Use development plan")
      : expansionDates ? tr("安排一期", "Schedule phase one") : apply[choice.type];
  const planLabel = side === "a" ? tr("方案 A", "Plan A") : tr("方案 B", "Plan B");
  const expires = fixed && choice.type === "current" && corridorView.planner.type === "supply" && options.some(({offer}) => offer?.renewal);
  const worksite = side === "b" && corridorForecastWorksite(choice);
  return `<div class="corridor-planning-choice">
    ${fixed ? `<strong>${planLabel} · ${expires ? tr("协议到期", "Let the term expire") : escape(corridorPlanningLabel(choice))}</strong>` : `
    <label for="corridor-plan-${side}">${planLabel}</label>
    <div class="corridor-choice-select"><span aria-hidden="true">${escape(corridorPlanningLabel(choice))}</span>
    <select id="corridor-plan-${side}">
      ${render(options[0])}${groups.map(([type, label, withdraw]) => {
        const entries = options.filter((option) => option.type === type || option.type === withdraw);
        return entries.length ? `<optgroup label="${label}">${entries.map(render).join("")}</optgroup>` : "";
      }).join("")}</select></div>`}
    ${choice.type === "current" ? "" : `<p class="corridor-planning-opening">${cost === undefined ? "" : budgetPoints(cost) + " · "}${timing}</p>
    ${partnerFunding.length ? `<p class="corridor-planning-opening" data-order-partner-funding="${choice.id}">${partnerFunding
      .map(([id, points]) => tr(`${corridorRegionName(id)}预计出资 ${budgetPoints(points)}`,
        `${corridorRegionName(id)} would contribute ${budgetPoints(points)}`)).join(" · ")}</p>` : ""}
    ${choice.startBy ? `<p class="corridor-preparation-deadline" data-start-by="${choice.startBy}">
      ${choice.type === "joint" ? tr(`最迟 ${corridorYearLabel(choice.startBy)}签约`, `Sign by ${corridorYearLabel(choice.startBy)}`)
        : tr(`最迟 ${corridorYearLabel(choice.startBy)}开工`, `Start by ${corridorYearLabel(choice.startBy)}`)}
      ${choice.firstCheck ? tr(` · 赶上${corridorYearLabel(choice.firstCheck)}考核`, ` · For the ${corridorYearLabel(choice.firstCheck)} assessment`) : ""}</p>` : ""}
    ${firstProject ? corridorPathEffects(corridorProject(activeCorridorScenario, choice.id, corridorRun)) : ""}
    ${side === "b" ? corridorPlanningFollowupFields(branch) + corridorClosingBookingFields(branch) : ""}${operatingChoice}
    ${expansionDates ? corridorPathExpansionControl(branch, side, expansionDates) + corridorPathResearchControl(branch, side) : ""}
    <div class="project-actions">
      ${worksite ? `<button class="secondary" type="button" id="corridor-forecast-worksite"
        data-corridor-action="forecast-worksite"
        aria-pressed="${corridorView.planner.map !== "a" && corridorView.selection?.forecastWorksite === choice.id}">
        ${tr("在地图查看工地", "Locate worksite")}</button>` : ""}
      ${reason === "planned" || warningAction || pairedAssessment ? "" : `<button class="secondary" type="button" data-corridor-action="apply-planner"
        data-corridor-id="${side}" ${reason ? "disabled" : ""}>${applyLabel}</button>`}
      ${status ? `<small>${status}</small>` : ""}
      ${forecastReason && forecastReason !== reason ? `<small>${corridorReasonText(forecastReason)}</small>` : ""}</div>`}
  </div>`;
}

function corridorStrategyTable(title, rows, onePlan = false, branches = ["A", "B"]) {
  const columns = onePlan ? [tr("预计", "Forecast")] : branches;
  return `<table class="compare-table corridor-strategy-table"><caption>${title}</caption>
    <thead><tr><th scope="col">${tr("指标", "Measure")}</th>
      ${columns.map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([id, label, a, b]) => `<tr data-strategy-metric="${id}"><th scope="row">${label}</th><td>${a}</td>
      ${onePlan ? "" : `<td>${b}</td>`}</tr>`).join("")}</tbody></table>`;
}

function corridorSupplyPlanImpact({comparison, left, right, year}) {
  const {product, supplier, last, otherSupplier} = comparison.supply;
  const {freight, cooperation} = activeCorridorScenario;
  const seller = freight[supplier].owner;
  const buyer = freight[product].owner;
  const {supplierExpansion} = cooperation.projects[comparison.b.choice.id].qualification;
  const alternateExpansion = otherSupplier && cooperation.projects[comparison.a.choice.id].qualification.supplierExpansion;
  const freightFrom = supplierExpansion ? seller : alternateExpansion ? freight[otherSupplier].owner : null;
  const cargoes = freightFrom ? Object.entries(freight).filter(([, shipment]) => shipment.owner === freightFrom && !shipment.buyer) : [];
  const owners = otherSupplier ? [freight[otherSupplier].owner, seller, buyer] : [seller, buyer];
  const stages = [
    ...(otherSupplier ? [["other-inputs", localized(freight[otherSupplier].label), (report) => report.flow.shipments[otherSupplier].delivered]] : []),
    ["inputs", localized(freight[supplier].label), (report) => report.flow.shipments[supplier].delivered],
    ...cargoes.map(([id, item]) => [`exports/${id}`, localized(item.label), (report) => report.flow.shipments[id].delivered]),
    ["finished", localized(freight[product].label), (report) => report.flow.shipments[product].delivered],
    ["qualified", tr("达标交付（批）", "Qualified deliveries (lots)"), (report) => report.flow.qualifiedOrders?.[product]?.lots ?? 0],
    ["premium", tr("达标订单溢价（点）", "Qualified premiums (pts)"), (report) =>
      report.ledger.find(({kind, reference}) => kind === "qualified-sales" && reference === product)?.points ?? 0],
    ...[...new Set(owners)].map((side) => [side,
      tr(`${corridorRegionName(side)}结余（点）`, `${corridorRegionName(side)} closing funds (pts)`), (report) => report.closing[side]]),
  ];
  return `${corridorStrategyTable(corridorYearLabel(year), stages.map(([id, label, value]) =>
    [id, label, format(value(left)), format(value(right))]))}
    <p class="fine">${otherSupplier ? tr(`拟议协议最晚于${corridorYearLabel(last)}到期。${corridorRegionName(buyer)}同一时期只认证一家供应商。`,
      `The later proposed term ends in ${corridorYearLabel(last)}. One supplier can hold the qualification in any given year.`)
      : tr(`若成交，协议持续至${corridorYearLabel(last)}结算。`,
        `If accepted, the agreement runs through the settlement of ${corridorYearLabel(last)}.`)}</p>`;
}

function corridorPathRelief({comparison, left, right}) {
  if (!comparison.pathPhases?.extended) return "";
  const saved = (report) => new Map((report.developmentRelief ?? []).map(({id, amount}) => [id, amount]));
  const a = saved(left);
  const b = saved(right);
  const ids = new Set([...a.keys(), ...b.keys()]);
  if (!ids.size) return "";
  return corridorStrategyTable(tr("本年抵消的减容", "Capacity restored this year"), [...ids].map((id) =>
    [id, localized(activeCorridorScenario.limits[id]), format(a.get(id) ?? 0), format(b.get(id) ?? 0)]));
}

function corridorGatewayPlanRoutes(node, year, a, b) {
  const routes = corridorRoutes(activeCorridorScenario);
  const used = [a, b].map(port => new Map(port.routes.filter(row => row.external).map(({id, lots}) => [id, lots])));
  const ids = [...new Set(used.flatMap(lots => [...lots.keys()]))];
  if (!ids.length) return "";
  const selected = corridorView.selection?.id;
  const rows = ids.map(id => [id, `<button type="button" class="secondary" data-corridor-action="locate-route"
    data-corridor-id="${id}" aria-pressed="${selected === id}">${localized(routes[id].label)}</button>`,
    ...used.map(lots => corridorBatches(lots.get(id) ?? 0))]);
  return `<details class="corridor-details" data-terminal-plan="${node}" data-terminal-plan-year="${year}"${ids.includes(selected) ? " open" : ""}>
    <summary>${tr("查看外地货的线路", "Review routes used by outside cargo")}</summary>
    ${corridorStrategyTable(tr("外地货按航线分配", "Outside freight by route"), rows)}</details>`;
}

function corridorClosingTradeContributions(scenario, run, {a, b}) {
  const {tradeMeasure, measure, primary} = scenario.strategy.roles[run.side];
  const cargoes = tradeMeasure ?? (measure === null ? [] : [measure]);
  const from = scenario.goals.fromYear;
  const history = run.history.filter(({year}) => year >= from);
  const left = a.reports.filter(({year}) => year >= from);
  const right = b.reports.filter(({year}) => year >= from);
  const values = cargoes.length ? cargoes.map(cargo => ({id: cargo, cargo, label: scenario.freight[cargo].label,
    amount: ({flow}) => flow.shipments[cargo].delivered})) : [{id: primary, label: scenario.limits[primary],
    amount: ({flow}) => flow.used[primary]}];
  return values.map(({amount, ...item}) => {
    const settled = corridorTotal(history, amount);
    const changes = left.map((report, index) => [report.year, amount(right[index]) - amount(report)])
      .filter(([, delta]) => delta !== 0);
    return {...item, a: settled + corridorTotal(left, amount), b: settled + corridorTotal(right, amount), changes};
  });
}

function corridorClosingTradeStages(scenario, run, {comparison, left, right}, lanes, primary) {
  const choices = [comparison.a.choice, comparison.b.choice];
  const works = choices.flatMap(choice => choice.type === "build" ? [choice.id, choice.followup?.id].filter(Boolean) : []);
  const limits = new Set(works.flatMap(id => {
    const {limits, relief} = corridorProject(scenario, id, run);
    return [...Object.keys(limits ?? {}), ...Object.keys(relief ?? {})];
  }));
  if (primary) limits.add(primary);
  for (const {id} of lanes) {
    for (const limit of right.flow.routes[id].limits) {
      if (left.flow.used[limit] === left.flow.limits[limit] || right.flow.used[limit] === right.flow.limits[limit]) limits.add(limit);
    }
  }
  const occupied = ({flow}, id) => `${format(flow.used[id])} / ${format(flow.limits[id])}`;
  const rows = [...limits].map(id => {
    const a = occupied(left, id), b = occupied(right, id);
    const node = Object.entries(scenario.nodes).find(([key, {limit, point}]) =>
      limit === id && point && corridorNodeOpen(scenario, key, left.year))?.[0];
    const label = localized(scenario.limits[id]);
    return [id, node ? `<button type="button" class="secondary" data-corridor-action="locate-node"
      data-corridor-id="${node}" aria-pressed="${corridorView.selection?.id === node}">${label}</button>` : label, a, b];
  });
  return rows.length ? corridorStrategyTable(tr("产能与运力已用／上限", "Production & freight used / capacity"), rows) : "";
}

function corridorUrumqiTradeComparison({year, left, right}) {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId || corridorRun.side !== "xinjiang") return "";
  const rows = [
    ["east", tr("新疆货经连云港出海", "Xinjiang exports via Lianyungang"), "lianyungang", "xinjiang", "portRail"],
    ["south", tr("新疆货经霍尔果斯西运", "Xinjiang westbound via Khorgos"), "khorgos", "xinjiang", "khorgos"],
    ["north", tr("新疆货经阿拉山口西运", "Xinjiang westbound via Alashankou"), "alashankou", "xinjiang", "dostyk"],
    ["arrivals", tr("哈方到乌鲁木齐", "Kazakh freight to Urumqi"), "urumqi", "kazakhstan", "xinReceipts"],
    ["transit", tr("哈方货经连云港出海", "Kazakh freight via Lianyungang"), "lianyungang", "kazakhstan", "portRail"],
  ].map(([id, label, node, cargo, limit]) => [
    id, `<button type="button" class="secondary" data-corridor-action="locate-node" data-corridor-id="${node}"
      aria-pressed="${corridorView.selection?.id === node}">${label}</button>`,
    ...[left, right].map(({flow}) => corridorBatches(corridorTotal(corridorFacilityRoutes(flow, limit),
      ({cargo: product, lots}) => product === cargo ? lots : 0))),
  ]);
  const accounts = ["xinjiang", "kazakhstan", "jiangsu"].map(side => [
    side, corridorRegionName(side), ...[left, right].map(({closing}) => budgetPoints(closing[side])),
  ]);
  return `<section data-urumqi-trade-year="${year}">
    ${corridorStrategyTable(`${corridorYearLabel(year)} · ${tr("乌鲁木齐东西向货流", "Urumqi eastbound and westbound freight")}`, rows)}
    ${corridorStrategyTable(tr("三地期末资金", "Closing funds by region"), accounts)}
  </section>`;
}

function corridorClosingTradeBreakdown(displayed) {
  const {comparison, year, left, right, routes} = displayed;
  const scenario = activeCorridorScenario;
  const {first, last} = comparison;
  if (last < scenario.goals.fromYear) return "";
  const parts = corridorClosingTradeContributions(scenario, corridorRun, comparison);
  const goods = new Set(parts.map(({cargo}) => cargo).filter(Boolean));
  const {fromYear} = scenario.goals;
  const laneDefinitions = corridorRoutes(scenario);
  const lanes = routes.filter(({id}) => goods.has(laneDefinitions[id].cargo) ||
    !goods.size && right.flow.routes[id].limits.includes(parts[0].id));
  const amount = (report, cargo) => corridorBatches(report.flow.shipments[cargo].delivered);
  const yearRows = parts.length > 1 ? parts.map(({id, cargo, label}) =>
    [id, localized(label), amount(left, cargo), amount(right, cargo)]) : [];
  const routeRows = lanes.map(({id, a, b}) => [id, `<button type="button" class="secondary"
    data-corridor-action="locate-route" data-corridor-id="${id}" aria-pressed="${corridorView.selection?.id === id}">
    ${localized(laneDefinitions[id].label)}</button>`, corridorBatches(a), corridorBatches(b)]);
  const totals = parts.map(({id, label, a, b, changes}) => {
    const largest = changes.reduce((best, change) => !best || Math.abs(change[1]) > Math.abs(best[1]) ? change : best, null);
    const [period, delta] = largest ?? [];
    const link = largest ? `<button type="button" class="secondary corridor-closing-trade-jump" data-corridor-action="forecast-year"
      data-corridor-id="${period}" data-corridor-forecast-jump="closing-trade" aria-pressed="${period === year}"
      aria-label="${escape(`${localized(label)} · ${corridorYearLabel(period)} · ${signedIndex(delta)}`)}">
      ${corridorYearLabel(period)} · ${signedIndex(delta)}</button>` : "";
    return [id, `${localized(label)}${link}`,
      corridorBatches(a), corridorBatches(b)];
  });
  const stages = corridorClosingTradeStages(scenario, corridorRun, displayed, lanes, goods.size ? null : parts[0].id);
  const title = tr(`第 ${fromYear}–${last} 年计入贸易成绩`, `Trade scored in Years ${fromYear}–${last}`);
  return `<section class="corridor-closing-trade" data-closing-trade-from="${fromYear}" data-closing-trade-through="${last}">
    ${corridorStrategyTable(title, totals)}
    ${first > fromYear ? `<p class="fine">${tr(`含截至${corridorYearLabel(first - 1)}的已结算成绩。`,
      `Includes settled results through ${corridorYearLabel(first - 1)}.`)}</p>` : ""}
    ${yearRows.length || routeRows.length || stages ? `<div class="corridor-closing-trade-year" data-closing-trade-year="${year}">
      <h3 id="corridor-closing-trade-year" tabindex="-1">${corridorYearLabel(year)} · ${tr("计分货流", "Trade flows")}</h3>
      ${yearRows.length ? corridorStrategyTable(tr("本年交付", "Deliveries this year"), yearRows) : ""}
      ${stages}
      ${routeRows.length ? corridorStrategyTable(tr("点线路查看货流变化", "Select a route to see its change"), routeRows) : ""}
    </div>` : `<h3 class="corridor-closing-trade-year" id="corridor-closing-trade-year" tabindex="-1" data-closing-trade-year="${year}">
      ${corridorYearLabel(year)} · ${tr("两案计分线路运量相同", "Same trade volumes by route")}</h3>`}
  </section>`;
}

function corridorStrategyYear({left, right, year, comparison}) {
  const {side} = corridorRun;
  const scenario = activeCorridorScenario;
  const {strategy, power} = scenario;
  const assessment = strategy.checkYears.includes(year);
  const assessmentValue = (id, check) => `${corridorAssessmentValue(id, check)} ${corridorGoalGate(check.met)}`;
  const row = (id, label, measure) => [id, label, measure(left), measure(right)];
  const rows = [row("network", tr("全网交付（批）", "Network lots delivered"), corridorPlanningDeliveries),
    row("budget", tr("本地期末资金", "Local closing funds"), ({closing}) => budgetPoints(closing[side]))];
  const preparation = corridorView.planner.type === "preparation";
  const onePlan = preparation && comparison.options.length === 1;
  if (corridorView.planner.type !== "assessment" && !preparation) rows.unshift(row("trade", tr("本地贸易量（批）", "Local trade lots"),
    (report) => corridorLongMeasure(strategy, side, "trade", report)));
  const transit = corridorTransitProgram(scenario, corridorRun);
  let portRoutes = "";
  if (transit) {
    const [a, b] = [left, right].map(report => corridorPortFreight(scenario, report, transit.node));
    rows.push(["port-external", tr("港区外地货（批）", "Outside freight handled (lots)"), format(a.external), format(b.external)],
      ["port-local", tr("港区本地货（批）", "Local freight handled (lots)"), format(a.local), format(b.local)],
      ["port-handling", tr("共用装卸已用／上限", "Shared handling used / capacity"), `${format(a.used)} / ${format(a.capacity)}`,
        `${format(b.used)} / ${format(b.capacity)}`],
      ["port-receipts", tr("港区运费收入", "Terminal freight receipts"), budgetPoints(a.receipts), budgetPoints(b.receipts)]);
    if (corridorView.planner.type === "closing") portRoutes = corridorGatewayPlanRoutes(transit.node, year, a, b);
  }
  if (assessment) {
    rows.unshift(row("reserve", tr("韧性货运", "Freight resilience"), (report) =>
      assessmentValue("reserve", corridorResilienceAssessment(strategy, side, report))));
    if (power?.grids[side]) {
      rows.splice(1, 0, row("power", tr("供电", "Power"), (report) => assessmentValue("power", corridorPowerAssessment(scenario, side, report))));
    }
  }
  const market = preparation && scenario.marketCycles?.conditions.find(({id}) => id === left.event.market?.id);
  const caption = [corridorYearLabel(year), localized(left.event.label), market && localized(market.label)].filter(Boolean).join(" · ");
  return `<div class="corridor-strategy-year" id="corridor-strategy-year" tabindex="-1" data-strategy-year="${year}">
    ${corridorStrategyTable(caption, rows, onePlan)}${portRoutes}</div>`;
}

function corridorPreparationControls({year}, onePlan) {
  const options = corridorDispatchOptions(activeCorridorScenario, corridorRun);
  if (!options) return "";
  const selected = corridorView.planner.assessmentDispatch ?? "auto";
  return `<div class="corridor-preparation-control">
    <label for="corridor-plan-assessment-dispatch">${tr(`${corridorYearLabel(year)}发运试算`, `Test dispatch in ${corridorYearLabel(year)}`)}</label>
    <select id="corridor-plan-assessment-dispatch">
      ${["auto", ...Object.keys(options)].map((id) => `<option value="${id}" ${selected === id ? "selected" : ""}>
        ${escape(corridorDispatchLabel(id))}</option>`).join("")}
    </select>
    <p class="fine">${onePlan ? tr("可在考核当年确认发运。", "Confirm dispatch in the assessment year.")
      : tr("两案使用同一发运方向。选用工程后，可在考核当年确认发运。",
        "Both plans use this routing. Confirm the routing in the assessment year after scheduling the build.")}</p>
  </div>`;
}

function corridorPowerPreparationTable({comparison, year}) {
  const {a, b, first, last, powerPreparation} = comparison;
  const {side, history} = corridorRun;
  const scenario = activeCorridorScenario;
  const checks = scenario.strategy.checkYears.slice().sort((left, right) => left - right);
  if (!powerPreparation.some((check) => check <= last)) return "";
  const cell = (report) => {
    const {essential, essentialDemand, industry, target, met} = corridorPowerAssessment(scenario, side, report);
    return `<td><small>${tr("基本", "Essential")} ${format(essential)}/${format(essentialDemand)}</small>
      <small>${tr("产业", "Industry")} ${format(industry)}/${format(target)}</small>${corridorGoalGate(met)}</td>`;
  };
  const rows = checks.filter((check) => check <= last).map((check) => {
    const settled = check < first;
    const left = settled ? history[check - 1] : a.reports[check - first];
    const right = settled ? left : b.reports[check - first];
    return `<tr data-power-check="${check}"><th scope="row">${settled
      ? `${corridorYearLabel(check)}<small>${tr("已结算", "Settled")}</small>`
      : `<button type="button" class="secondary" data-corridor-action="forecast-year" data-corridor-id="${check}"
        aria-pressed="${check === year}">${corridorYearLabel(check)}</button>`}</th>${cell(left)}${cell(right)}</tr>`;
  });
  const result = (branch) => branch.outcome.victory ? corridorGoalLabel(branch.outcome.victory) : tr("未达胜利条件", "No victory");
  const final = a.outcome && b.outcome ? `<tr data-power-forecast-result><th scope="row">${tr("推演结局", "Projected ending")}</th>
      <td>${result(a)}</td><td>${result(b)}</td></tr>
    <tr><th scope="row">${tr("终局本地预算", "Final local budget")}</th>
      <td>${budgetPoints(a.reports.at(-1).closing[side])}</td><td>${budgetPoints(b.reports.at(-1).closing[side])}</td></tr>` : "";
  return `<table class="compare-table corridor-power-checks" data-power-forecast-through="${last}">
    <caption>${tr("供电考核与结局", "Power assessments and ending")}</caption>
    <thead><tr><th scope="col">${tr("年份", "Year")}</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
    <tbody>${rows.join("")}${final}</tbody></table>`;
}

function corridorForecastCashGap(branch, side) {
  const report = branch.reports.find((item) => corridorCashPosition(item, side).available < 0);
  if (!report) return tr("无资金缺口", "No shortfall");
  const {year} = report;
  const amount = budgetPoints(corridorCashPosition(report, side).available);
  return `<button class="secondary" type="button" data-corridor-action="forecast-year" data-corridor-id="${year}"
    data-corridor-forecast-jump="true" data-forecast-cash-gap="${year}">${corridorYearLabel(year)} · ${amount}</button>`;
}

function corridorPathTurningYears({comparison, year}) {
  const {side} = corridorRun;
  const scenario = activeCorridorScenario;
  const activity = corridorLocalActivityLabel(scenario, side);
  const metrics = [
    ["freight", activity, report => corridorLongMeasure(scenario.strategy, side, "trade", report), corridorBatches],
    ["cash", tr("本地期末预算", "Local closing budget"), report => report.closing[side], budgetPoints]
  ];
  const buttons = metrics.map(([id, label, measure, value]) => {
    const turning = corridorPathTurningYear(comparison, measure);
    if (!turning) return "";
    const reason = turning.reason === "reversal" ? tr("首次易手", "First lead change") : tr("最大差距", "Widest gap");
    return `<button type="button" class="secondary" data-corridor-action="forecast-year" data-corridor-id="${turning.year}"
      data-corridor-forecast-jump="path-routes" data-path-turning-year="${id}" aria-pressed="${turning.year === year}">
      <span>${label} · ${reason}</span>
      <strong>${corridorYearLabel(turning.year)}</strong>
      <small>A ${value(turning.a)} · B ${value(turning.b)}</small>
    </button>`;
  }).join("");
  return buttons ? `<div class="corridor-path-turning-years">${buttons}</div>` : "";
}

function corridorStrategyOutcome({comparison: {a, b, first, last, pathPhases}}, closing = false) {
  if (!a.outcome || !b.outcome) return "";
  const {strategy, goals} = activeCorridorScenario;
  const row = (id, label, measure) => [id, label, measure(a.outcome), measure(b.outcome)];
  const ratio = ({value, target}) => `${value ?? "—"} / ${target}`;
  const freight = (id) => (outcome) => `${ratio(outcome[id])} ${corridorGoalGate(outcome.localMet[id])}
    ${outcome[id].researched ? "" : `<small>${tr("所需研究未投用", "Required research incomplete")}</small>`}`;
  const shortfall = (id) => (outcome) => {
    const check = outcome[id].checks.find(({met}) => !met);
    if (!check) return tr("各年达标", "All years met");
    const text = `${corridorYearLabel(check.year)} · ${corridorAssessmentValue(id, check)}`;
    return check.year < first ? text : `<button type="button" class="secondary" data-corridor-action="forecast-year"
      data-corridor-id="${check.year}" data-corridor-forecast-jump="true">${text}</button>`;
  };
  const victory = ({victory: id}) => id ? localized((strategy.victories ?? corridorLongVictories)[id] ?? corridorLongVictories[id])
    : tr("未达胜利条件", "No victory");
  const rows = [row("result", tr("推演结局", "Projected result"), victory),
    row("trade", tr("末四年贸易量／目标", "Final four years’ trade / target"), freight("trade")),
    row("reserve", tr("考核年最低交付／目标", "Lowest resilience lots / target"), freight("reserve")),
    row("freight-shortfall", tr("首次货运考核缺口", "First freight assessment shortfall"), shortfall("reserve"))];
  if (a.outcome.reserve.formatTarget !== undefined) {
    rows.push(row("formats", tr("各类货物最低交付／目标", "Lowest lots per cargo type / target"), ({reserve}) =>
      ratio({value: reserve.formatValue, target: reserve.formatTarget})));
  }
  if (a.outcome.transit) {
    rows.push(row("transit", tr("末四年外地货最低装卸量／目标", "Lowest outside freight in final four years / target"), freight("transit")),
      row("transit-shortfall", tr("首次港区考核缺口", "First port assessment shortfall"), shortfall("transit")));
  }
  if (a.outcome.power) {
    rows.push(row("power", tr("考核年最低产业供电／目标", "Lowest industry power / target"), ({power}) => ratio(power)),
      row("essentials", tr("基本供电达标年数", "Years meeting essential demand"), ({power}) => `${power.covered} / ${power.years}`),
      row("power-shortfall", tr("首次供电考核缺口", "First power assessment shortfall"), shortfall("power")));
  }
  if (a.outcome.cooperation) rows.push(row("cooperation", tr("达标共建项目", "Qualifying joint projects"), ({cooperation}) =>
    cooperation.filter(({net, recovered}) => recovered && Object.hasOwn(net, corridorRun.side)).length));
  rows.push(row("delivery", tr("全网末四年交付率／门槛", "Network delivery / threshold"), ({delivery, delivered, orders}) =>
    `${delivery === null ? "—" : percent(delivery)} / ${goals.deliveryPercent}%${closing
      ? `<small>${tr(`${format(delivered)}／${format(orders)} 批`, `${format(delivered)} of ${format(orders)} lots`)}</small>` : ""}`),
  row("solvency", tr("各地期末预算", "Regional closing balances"), ({balanced}) => balanced ? tr("均非负", "All solvent") : tr("有赤字", "Has deficits")));
  if (closing || pathPhases?.extended) rows.splice(1, 0, ["closing-budget", tr("本地期末预算", "Final local budget"),
    budgetPoints(a.reports.at(-1).closing[corridorRun.side]), budgetPoints(b.reports.at(-1).closing[corridorRun.side])]);
  if (pathPhases?.extended) rows.splice(2, 0, ["first-cash-gap", tr("首次可用资金缺口", "First cash shortfall"),
    corridorForecastCashGap(a, corridorRun.side), corridorForecastCashGap(b, corridorRun.side)]);
  return `<div class="corridor-strategy-outcome" data-through-year="${last}">
    ${corridorStrategyTable(tr(`推演至${corridorYearLabel(last)}`, `Through ${corridorYearLabel(last)}`), rows)}</div>`;
}

function corridorPlanningPlace(displayed) {
  const pick = corridorView.selection;
  if (!pick) return "";
  const powerLink = displayed.left.flow.power && pick.type === "corridor-route" && corridorPowerLinkKey(pick.id);
  if (powerLink && activeCorridorScenario.power.links[powerLink]) {
    const a = displayed.left.flow.power.links[powerLink];
    const b = displayed.right.flow.power.links[powerLink];
    return `<section class="corridor-planning-place corridor-route-preview" data-power-plan-link="${powerLink}">
      <h3 id="corridor-power-plan-link" tabindex="-1">${localized(activeCorridorScenario.power.links[powerLink].label)}</h3>
      <div class="corridor-limit"><span>${tr("输电量／上限", "Flow / limit")}</span>
        <strong>${format(a.used)} / ${format(a.capacity)} → ${format(b.used)} / ${format(b.capacity)}</strong></div>
    </section>`;
  }
  const {left, right} = displayed;
  const scenario = activeCorridorScenario;
  if (pick.type === "corridor-route") {
    const {id} = pick;
    const route = corridorRoutes(scenario)[id];
    const a = corridorFlowRoutes(left.flow)[id];
    const b = corridorFlowRoutes(right.flow)[id];
    if (corridorView.planner.route || corridorView.planner.type === "freight-schedule" && a && b) {
      return corridorPlanningRoutePreview(route, id, left.flow, right.flow);
    }
    const before = a?.lots ?? 0;
    const after = b?.lots ?? 0;
    return `<p class="corridor-planning-place"><strong>${localized(route.label)}</strong>
      · ${tr("交付", "Delivered")} ${format(before)} → ${corridorBatches(after)} · ${signedIndex(after - before)}</p>`;
  }
  const node = scenario.nodes[pick.id];
  if (displayed.left.flow.power && corridorPlanningViewsPower(displayed) && corridorPowerGridSide(scenario, pick.id)) return "";
  const a = corridorFacilityUse(pick.id, left.flow);
  const b = corridorFacilityUse(pick.id, right.flow);
  return `<p class="corridor-planning-place"><strong>${localized(node.label)}</strong> · ${a.label}
    · A ${format(a.used)}/${format(a.capacity)} → B ${format(b.used)}/${format(b.capacity)}</p>`;
}

function corridorPlanningRoutePreview(route, id, left, right) {
  const a = corridorFlowRoutes(left)[id];
  const b = corridorFlowRoutes(right)[id];
  const productA = left.shipments?.[route.cargo];
  const productB = right.shipments?.[route.cargo];
  const value = (title, first, second) => `<div class="corridor-limit"><span>${title}</span>
    <strong>${first} → ${second}</strong></div>`;
  const fulfilment = ({delivered, orders}) => `${format(delivered)}/${format(orders)}`;
  const limits = b.limits.filter((key) => a.blockers.includes(key) || b.blockers.includes(key) ||
    left.limits[key] !== right.limits[key] || left.used[key] !== right.used[key]);
  return `<section class="corridor-planning-place corridor-route-preview" data-corridor-route-preview="${id}">
    <h3>${localized(route.label)}</h3>
    ${value(tr("线路交付", "Route deliveries"), corridorBatches(a.lots), corridorBatches(b.lots))}
    ${productA && productB ? value(tr("本货品交付／订单", "Product deliveries / orders"), fulfilment(productA), fulfilment(productB))
      + value(tr("本货品总运费", "Product’s total freight cost"), budgetPoints(productA.freightCost), budgetPoints(productB.freightCost)) : ""}
    ${value(tr("每批运费", "Freight per lot"), budgetPoints(a.unitCost), budgetPoints(b.unitCost))}
    ${limits.length ? `<p class="fine">${tr("相关环节 · 全部货流已用／上限", "Related capacity · Used by all freight / Limit")}</p>`
      + limits.map((key) => value(localized(activeCorridorScenario.limits[key]),
        `${format(left.used[key])} / ${format(left.limits[key])}`, `${format(right.used[key])} / ${format(right.limits[key])}`)).join("") : ""}
  </section>`;
}

function corridorPlanningDeliveries({flow}) {
  return flow.delivered + (flow.background?.route ? flow.background.delivered : 0);
}

function corridorFirstProjectsCompared({a, b}) {
  if (corridorView.planner.type !== "paths" || activeCorridorScenario.id !== mainCorridorScenarioId) return false;
  const foundations = activeCorridorScenario.developmentPaths[corridorRun.side].map(({projects}) => projects[0]);
  return [a, b].every(({choice}) => choice.type === "build" && foundations.includes(choice.id));
}

function corridorHazardPlanProduct(comparison) {
  if (corridorView.planner.type !== "hazard") return null;
  const choice = [comparison.b.choice, comparison.a.choice].map(choice => choice.pairedOperation ?? choice)
    .find(({type}) => type === "source" || type === "stock");
  if (choice) return choice.source?.product ?? activeCorridorScenario.warehouses[choice.stock.warehouse].product;
  const scenario = activeCorridorScenario;
  const aid = comparison.b.reports[0].hazard?.aid ?? comparison.a.reports[0].hazard?.aid;
  if (!aid) return null;
  const recipe = Object.entries(scenario.industry.recipes).find(([id, recipe]) => scenario.freight[id].owner === corridorRun.side &&
    corridorRecipeInputs(recipe).some(([, input]) => input.suppliers.includes(aid.cargo)));
  return recipe?.[0] ?? aid.cargo;
}

function corridorLandfallPreparations({a, b, options}) {
  const scenario = activeCorridorScenario;
  const {owner, node, onset, rules, id} = a.reports[0].hazard;
  const limit = scenario.nodes[node].limit;
  const offer = [b.choice, a.choice, ...options].find(({type}) => type === "hazard-booking")?.offer;
  const {fallback} = scenario.naturalHazards[rules].sites[id];
  const routes = scenario.dispatch?.[owner]?.options[fallback]?.routes;
  const current = scenario.agreements[corridorRun.draft.booking?.id];
  const agreement = scenario.agreements[offer?.id] ?? (routes?.includes(current?.route) ? current : null);
  const {buyer, seller, route} = agreement ?? {};
  const branches = [a, b];
  const landfall = branches.map(({reports}) => reports.find(({year}) => year === onset));
  const bookings = landfall.map(({booking}) => booking?.route === route ? booking : null);
  const rows = [
    ["warning-capacity", localized(scenario.limits[limit]), ...landfall.map(({flow}) => corridorBatches(flow.limits[limit]))],
    ["warning-deliveries", tr("受灾地交付", "Affected region’s deliveries"),
      ...landfall.map(report => corridorBatches(corridorLongMeasure(scenario.strategy, owner, "trade", report)))],
  ];
  const assessments = corridorRun.side === owner ? scenario.strategy.checkYears : [];
  const assessmentRow = (key, label, reports) => [key, label, ...reports.map(report => {
      const check = corridorResilienceAssessment(scenario.strategy, owner, report);
      return `${corridorAssessmentValue("reserve", check)} ${corridorGoalGate(check.met, true)}`;
  })];
  if (assessments.includes(onset)) rows.push(assessmentRow("warning-resilience", tr("韧性考核", "Resilience assessment"), landfall));
  const laterChecks = assessments.filter(year => year > onset && year <= a.reports.at(-1).year)
    .map(year => assessmentRow(`warning-resilience-${year}`, corridorYearLabel(year), branches.map(({reports}) => reports.find(report => report.year === year))));
  const source = [b.choice, a.choice].map(choice => (choice.pairedOperation ?? choice).source).find(Boolean);
  if (source) {
    const {product, input} = source;
    const material = landfall.map(({flow}) => {
      const result = flow.manufacturing[product];
      return (result.inputs?.[input] ?? result).lots;
    });
    rows.push(
      ["warning-local", tr("本地供料", "Local inputs"), ...material.map(({local}) => corridorBatches(local))],
      ["warning-imports", tr("进口原料", "Imported inputs"), ...material.map(({local, stock, ...imported}) =>
        corridorBatches(corridorTotal(Object.values(imported), lots => lots)))],
    );
    if (corridorRun.side !== owner) rows.push(["warning-product", localized(scenario.freight[product].label),
      ...landfall.map(report => corridorBatches(corridorPlanningProductLots(report, product)))]);
  }
  if (route) rows.push(
    ["warning-route", localized(scenario.routes[route].label), ...landfall.map(({flow}) => corridorBatches(flow.routes[route].lots))],
    ["warning-booked", tr("实际使用预约舱位", "Booked lots used"), ...bookings.map(booking => corridorBatches(booking?.used ?? 0))],
    ["warning-fees", tr("预计实付预约费", "Expected booking fee"), ...bookings.map(booking => budgetPoints(booking?.paid ?? 0))],
  );
  const before = branches.map(({reports}) => reports[0]);
  const parties = new Set([...(route ? [buyer, seller] : [owner]), corridorRun.side]);
  const finance = [...parties].map(side => ["warning-cash-" + side, corridorRegionName(side),
    ...landfall.map(report => budgetPoints(report.closing[side]))]);
  if (route) finance.unshift(["warning-held", tr("预警年锁款", "Hold in watch year"), ...before.map(({nextReservation}) =>
    budgetPoints(nextReservation?.route === route ? nextReservation.held : 0))]);
  return `<div data-landfall-preparations="${onset}">
    ${corridorStrategyTable(tr(`${corridorYearLabel(onset)}登陆预估`, `${corridorYearLabel(onset)} landfall forecast`), rows)}
    ${laterChecks.length ? corridorStrategyTable(tr("恢复期及后续考核", "Assessments through recovery"), laterChecks) : ""}
    <details class="corridor-details"><summary>${route ? tr("比较资金和锁款", "Compare funds and holds") : tr("比较期末资金", "Compare closing funds")}</summary>
      ${corridorStrategyTable(tr("登陆年期末资金", "Landfall year closing funds"), finance)}</details>
  </div>`;
}

function corridorPlanningProductLots({flow}, product) {
  const outputs = flow.manufacturing?.[product]?.outputs;
  return outputs ? Object.values(outputs).reduce((sum, lots) => sum + lots, 0) : flow.shipments[product].delivered;
}

function corridorPlanningRestart({left, right}) {
  const a = left.hazard?.aid;
  const b = right.hazard?.aid;
  const active = b ?? a;
  if (!active) return "";
  const {owner, partner, cargo, finished, proposer = partner} = active;
  const counterparty = proposer === owner ? partner : owner;
  const shipments = (product) => (report) => corridorBatches(report.flow.shipments[product].delivered);
  const row = (id, label, value) => `<div class="corridor-limit" data-restart-plan="${id}"><span>${label}</span>
    <strong>${value(left)} → ${value(right)}</strong></div>`;
  const status = (quote) => quote ? quote.reason ? tr("拒绝", "Declined") : tr("预计接受", "Expected acceptance")
    : tr("未报价", "No offer");
  const share = (quote, side) => budgetPoints(quote && !quote.reason ? quote.shares[side] : 0);
  return `<section class="corridor-restart" aria-label="${tr("临时复产对照", "Restart comparison")}">
    <h3>${tr("临时复产 · A → B", "Temporary restart · A → B")}</h3>
    <p class="fine">${tr("双方按本年运量评估分摊。预计新增收益能覆盖对方出资时，对方才接受。",
      "The partner accepts when this year's projected trade gain covers its share.")}</p>
    <div class="corridor-limit" data-restart-plan="status"><span>${tr("对方答复", "Partner decision")}</span>
      <strong>${status(a)} → ${status(b)}</strong></div>
    ${row("arrivals", localized(activeCorridorScenario.freight[cargo].label), shipments(cargo))}
    ${finished ? row("finished", localized(activeCorridorScenario.freight[finished.cargo].label), shipments(finished.cargo)) : ""}
    ${[proposer, counterparty].map(side => `<div class="corridor-limit" data-restart-plan="share-${side}">
      <span>${corridorRegionName(side)} · ${tr("预计出资", "Projected funding")}</span><strong>${share(a, side)} → ${share(b, side)}</strong></div>
      ${row("balance-" + side, corridorRegionName(side) + " · " + tr("期末资金", "Closing funds"),
        (report) => budgetPoints(report.closing[side]))}`).join("")}
  </section>`;
}

function corridorPlanningBookingAdjustment({comparison}) {
  const {buyer, seller, route} = corridorRun.reservation;
  const left = comparison.a.reports[0];
  const right = comparison.b.reports[0];
  const scenario = activeCorridorScenario;
  const row = (key, label, value) => `<div class="corridor-limit" data-adjustment-plan="${key}">
    <span>${label}</span><strong>${value(left)} → ${value(right)}</strong></div>`;
  const status = ({bookingAdjustment}) => bookingAdjustment ? bookingAdjustment.reason ? tr("拒绝", "Declined")
    : tr("预计同意", "Expected acceptance") : tr("按原约履行", "Honor booking");
  return `<section class="corridor-restart" data-adjustment-comparison>
    <h3>${corridorYearLabel(left.year)} · ${localized(scenario.routes[route].label)}</h3>
    <p class="fine">${tr("对方按交付和本年收支评估报价。达成后，相应舱位回到普通分配。",
      "The partner evaluates this year’s deliveries and cash. Agreed releases return those slots to ordinary allocation.")}</p>
    ${row("status", tr("对方答复", "Partner decision"), status)}
    ${row("slots", tr("保留的预约舱位", "Booked slots kept"), ({booking}) => corridorBatches(booking?.lots ?? 0))}
    ${row("unlocked", tr("返还舱位释放的锁款", "Hold freed by release"),
      ({bookingAdjustment}) => budgetPoints(bookingAdjustment?.unlocked ?? 0))}
    ${row("paid", tr("补偿", "Compensation"), ({bookingAdjustment}) => budgetPoints(bookingAdjustment?.paid ?? 0))}
    ${row("route", tr("这条线路交付", "Deliveries on this route"), ({flow}) => corridorBatches(flow.routes[route].lots))}
    ${[corridorRun.side, corridorRun.side === buyer ? seller : buyer].map((side) =>
      row("deliveries-" + side, corridorRegionName(side) + " · " + tr("交付", "Deliveries"),
        (report) => corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report))) +
      row("balance-" + side, corridorRegionName(side) + " · " + tr("期末资金", "Closing funds"),
        ({closing}) => budgetPoints(closing[side]))).join("")}
  </section>`;
}

function corridorClosingGoalSummary({a, b}) {
  const goal = corridorView.planner?.reviewGoal ?? corridorView.goal;
  if (!b.outcome || !a.outcome || !Object.hasOwn(b.outcome.localMet, goal)) return null;
  const labels = {
    trade: tr("贸易", "Trade"), reserve: tr("韧性", "Resilience"), power: tr("供电", "Power"),
    transit: tr("港区中转", "Port service"), cooperation: tr("共建回本", "Joint payback"),
  };
  const measure = outcome => goal === "cooperation" ? {target: 1, value: outcome.cooperation
    .filter(({net, recovered}) => recovered && Object.hasOwn(net, corridorRun.side)).length} : outcome[goal];
  const from = measure(a.outcome);
  const to = measure(b.outcome);
  const localMet = b.outcome.localMet[goal];
  const met = Boolean(localMet && b.outcome.victory);
  const gap = to.value === null ? null : to.target - to.value;
  const status = met ? tr("达标", "Meets goal") : localMet ? tr("全网门槛未达", "Network gate unmet")
    : to.researched === false ? tr("研究未投用", "Research incomplete")
      : gap > 0 ? tr(`差 ${format(gap)}`, `${format(gap)} short`) : tr("本地条件未满足", "Local conditions unmet");
  const value = score => score === null ? "—" : format(score);
  return {goal, label: labels[goal], met, status, numbers: `${value(from.value)} → ${value(to.value)} / ${format(to.target)}`};
}

function corridorGoalReviewForecast(comparison) {
  const id = corridorView.planner.reviewGoal;
  if (!id) return "";
  const result = corridorClosingGoalSummary(comparison);
  if (!result) return "";
  const title = corridorGoalLabel(id);
  const tracking = corridorView.goal === id;
  return `<section class="corridor-assessment corridor-goal-review" data-review-goal="${id}" data-review-goal-met="${result.met}">
    <h3 id="corridor-reviewed-goal" tabindex="-1">${title}</h3>
    <p class="fine">${result.numbers} · ${tr(`方案 B ${result.status}`, `Plan B · ${result.status}`)}</p>
    ${tracking ? `<span class="fine" role="status">${tr("已追踪此目标", "Tracking this goal")}</span>`
    : `<button class="secondary" type="button" data-corridor-action="goal-review-track" data-corridor-id="${id}"
      aria-label="${escape(tr(`追踪${title}`, `Track ${title}`))}">${tr("追踪此目标", "Track this goal")}</button>`}
  </section>`;
}

function corridorPlanningDock(displayed) {
  const {left, right, year, comparison, finalServices} = displayed;
  const planner = corridorView.planner;
  if (planner.type === "cash") return corridorCashPlannerDock(displayed);
  if (planner.type === "transit-response") return corridorTransitResponseDock(displayed);
  if (planner.type === "feeder-operations") return corridorFeederOperationsDock(displayed);
  const local = corridorRun.side;
  const scenario = activeCorridorScenario;
  const {bookingReview, orderWindow} = comparison;
  const powerPreparation = Boolean(comparison.powerPreparation);
  const assessmentTurn = planner.type === "assessment";
  const tracksPower = assessmentTurn && corridorView.goal === "power" && scenario.power?.grids[local];
  const powerPlan = powerPreparation || planner.type === "power" || tracksPower;
  const assessment = assessmentTurn || comparison.preparation || comparison.freightSchedule || powerPreparation;
  const orders = corridorView.planner.type === "orders";
  const onePlan = (comparison.preparation || comparison.marketPreparation || orders) && comparison.options.length === 1;
  const localPaths = corridorFirstProjectsCompared(comparison);
  const localDecision = corridorView.planner.local;
  const closing = corridorView.planner.type === "closing";
  const expansion = corridorView.planner.type === "expansion";
  const projectOperations = planner.type === "project-operations";
  const localActivity = localPaths || localDecision || closing || expansion || projectOperations || comparison.marketPreparation || planner.openingInvestment;
  const renewal = comparison.supply?.renewal;
  const watch = corridorView.planner.reserveWatch && activeCorridorScenario.warehouses[corridorView.planner.warehouse];
  const hazardProduct = corridorHazardPlanProduct(comparison);
  const warning = planner.type === "hazard" && comparison.a.reports[0].hazard?.stage === "warning";
  const source = planner.type === "source" && (comparison.b.choice.source ?? comparison.a.choice.source);
  const product = finalServices?.[0]?.cargo || localDecision?.product || bookingReview?.cargo || comparison.supply?.product ||
    hazardProduct || watch?.product || source?.product;
  const route = corridorView.planner.route && corridorView.selection?.type === "corridor-route"
    && Object.hasOwn(corridorRoutes(activeCorridorScenario), corridorView.selection.id) ? corridorView.selection.id : null;
  const orderRows = orders && (orderWindow ? corridorOrderReviewRows : corridorOrderTargets);
  const serviceYear = orderWindow && year >= orderWindow.award;
  const delivered = (report, branch) => serviceYear
    ? corridorTotal(orderWindow.cargos, cargo => report.flow.shipments[cargo].delivered)
    : orders ? corridorTotal(orderRows(activeCorridorScenario, local,
      orderWindow ? branch.reports[orderWindow.last - comparison.first] : report),
    ({ours}) => ours.base + ours.change) : powerPlan ? report.flow.power.grids[local].industry
    : assessment ? corridorLongMeasure(activeCorridorScenario.strategy, local, "reserve", report)
    : renewal ? report.flow.qualifiedOrders?.[product]?.lots ?? 0
    : hazardProduct ? corridorPlanningProductLots(report, hazardProduct)
    : product ? report.flow.shipments[product].delivered
    : route ? corridorFlowRoutes(report.flow)[route].lots
      : warning ? corridorLongMeasure(activeCorridorScenario.strategy, comparison.a.reports[0].hazard.owner, "trade", report)
      : localActivity ? corridorLongMeasure(activeCorridorScenario.strategy, local, "trade", report) : corridorPlanningDeliveries(report);
  const volumeLabel = serviceYear ? tr(`第 ${year} 年交付（批）`, `Year ${year} deliveries (lots)`)
    : orderWindow ? tr(`第 ${orderWindow.award} 年订单（批）`, `Year ${orderWindow.award} orders (lots)`)
    : orders ? tr("下期订单（批）", "Next review orders (lots)") : powerPlan ? tr("产业供电", "Industry supply")
    : assessment ? tr("韧性货运", "Freight resilience") : renewal ? tr("达标交付（批）", "Qualified deliveries")
      : product ? tr("本货品交付", "Product deliveries")
    : route ? tr("线路交付", "Route deliveries")
      : warning ? tr("受灾地交付", "Affected region’s deliveries")
        : localActivity ? corridorLocalActivityLabel(activeCorridorScenario, local) : tr("交付批次", "Lots delivered");
  const metric = (label, a, b, freight = false) => `<div class="dock-stat"${freight ? " data-local-freight-cost" : ""}><span>${label}</span>
    <strong>${onePlan ? format(a) : `${format(a)} → ${format(b)} <small>${signedIndex(b - a)}</small>`}</strong></div>`;
  const freight = localDecision?.product;
  const balance = (report) => expansion ? corridorCashPosition(report, local).available : report.closing[local];
  const shared = comparison.feederChoice?.limit;
  const amountA = delivered(left, comparison.a);
  const amountB = delivered(right, comparison.b);
  const awards = onePlan ? format(amountA) : `${format(amountA)} → ${format(amountB)}`;
  const closingGoal = closing && corridorClosingGoalSummary(comparison);
  const closingPair = closing && corridorClosingPlanPair(comparison);
  const yearLabel = corridorYearLabel(year);
  const annualLots = amountA === amountB ? format(amountA) : awards;
  const overviewTitle = closingGoal ? tr(`${yearLabel} · ${annualLots} 批`, `${yearLabel} · ${annualLots} lots`) : yearLabel;
  const goal = assessmentTurn && (tracksPower ? corridorPowerAssessment(scenario, local, right)
    : corridorResilienceAssessment(scenario.strategy, local, right));
  const target = goal && (tracksPower ? corridorPowerUnits(goal.target) : corridorBatches(goal.target));
  const overviewLabel = closingGoal ? `${closingGoal.label} ${closingGoal.numbers}`
    : goal ? `${awards} / ${target}`
    : serviceYear ? tr(`交付 ${awards} 批`, `${awards} delivered`)
    : orderWindow ? tr(`${awards} 批订单`, `${awards} orders`)
    : expansion || projectOperations
    ? `${format(balance(left))} → ${format(balance(right))} ${tr("点", "pts")}`
    : shared || finalServices?.length ? tr(`交付 ${awards} 批`, `${awards} delivered`)
      : powerPlan ? tr(`供电 ${awards}`, `Power ${awards}`)
        : source ? tr(`成品 ${awards} 批`, `Finished ${awards} lots`)
          : tr(`交付 ${awards} 批`, `${awards} lots`);
  const accessibleTitle = closingGoal ? `${overviewTitle} · ${closingGoal.status}`
    : goal ? `${yearLabel} · ${volumeLabel} · ${overviewLabel} · ${goal.met ? tr("方案 B 达标", "Plan B meets the target")
      : tr("方案 B 未达标", "Plan B misses the target")}`
    : projectOperations ? tr(`${yearLabel}期末预算`, `${yearLabel} closing funds`) : undefined;
  const overview = corridorDockOverview(overviewTitle, overviewLabel, {review: "planner", accessibleTitle});
  const readyFreightPlan = comparison.freightSchedule && corridorFreightPlanReady(comparison);
  const pairedAssessment = planner.type === "assessment" && comparison.b.choice.pairedOperation && !corridorPlanningAction(comparison.b);
  let actions = corridorComparisonBackButton(planner, Boolean(closingPair || readyFreightPlan || pairedAssessment));
  if (closingPair) {
    actions = `<div class="corridor-opening-actions">${actions}
      <button type="button" class="primary advance-button" data-corridor-action="combine-closing-plans"
        aria-label="${tr("把 A 和 B 合并，与当前安排对比", "Compare A and B combined against current orders")}">
        ${tr("合并对比", "Combine")}</button></div>`;
  } else if (readyFreightPlan || pairedAssessment) {
    actions = `<div class="corridor-opening-actions">${actions}
      <button type="button" class="primary advance-button" data-corridor-action="apply-planner" data-corridor-id="b">
        ${pairedAssessment ? tr("保存两项安排", "Save both choices") : tr("保存方案", "Save plan")}</button></div>`;
  } else if (source && comparison.a.choice.type === "current" && comparison.b.choice.type === "source" &&
      year === comparison.first && !corridorPlanningAction(comparison.b)) {
    const choice = corridorPlanningLabel(comparison.b.choice);
    actions = `<div class="corridor-opening-actions">${actions}
      <button type="button" class="primary advance-button" data-corridor-action="apply-planner" data-corridor-id="b"
        aria-label="${escape(tr(`采用采购 · ${choice}`, `Use sourcing plan · ${choice}`))}">
        ${tr("采用方案 B", "Use plan B")}</button></div>`;
  } else if (warning && comparison.b.choice.type !== "current" && !corridorPlanningAction(comparison.b)) {
    actions = `<div class="corridor-opening-actions">${actions}
      <button type="button" class="primary advance-button" data-corridor-action="apply-planner" data-corridor-id="b"
        aria-label="${escape(tr("采用方案 B", "Apply plan B") + " · " + corridorPlanningLabel(comparison.b.choice))}">
        ${tr("采用方案 B", "Apply plan B")}</button></div>`;
  }
  if (planner.powerBuild || (planner.openingInvestment && !corridorPlanningAction(comparison.b))) {
    actions = `<div class="corridor-opening-actions">${actions}
      <button type="button" class="primary advance-button" data-corridor-action="apply-planner" data-corridor-id="b">
        ${tr("安排建设", "Schedule build")}</button></div>`;
  } else if (comparison.feederChoice && !corridorFeederQuotePending(corridorPlanningCache)) {
    const ready = (planner.showFeederOverview ? ["b"] : ["a", "b"]).filter(side => corridorFeederProposal(comparison[side]).ready);
    if (ready.length === 1) {
      const [side] = ready;
      const plan = side.toUpperCase();
      const choice = localized(corridorFeederPlanLabels[comparison[side].choice.key]);
      const turn = corridorYearLabel(comparison.first);
      actions = `<div class="corridor-opening-actions">${actions}
        <button type="button" class="primary advance-button" data-corridor-action="apply-planner" data-corridor-id="${side}"
          aria-label="${escape(tr(`${turn}提交方案 ${plan} · ${choice}`, `Submit plan ${plan} in ${turn} · ${choice}`))}">
          ${tr(`提交 ${plan}`, `Submit ${plan}`)}</button></div>`;
    }
  } else if (projectOperations) {
    const current = comparison.first;
    const standby = comparison.b.choice.operation === "standby";
    const label = standby ? tr(`安排第 ${current} 年待命`, `Set Year ${current} standby`)
      : tr(`恢复第 ${current} 年运营`, `Restore Year ${current} operations`);
    const visible = year === current ? (standby ? tr("安排待命", "Set standby") : tr("恢复运营", "Resume"))
      : standby ? tr(`第 ${current} 年待命`, `Y${current} standby`) : tr(`第 ${current} 年运营`, `Y${current} resume`);
    actions = `<div class="corridor-opening-actions">${actions}
      <button type="button" class="primary advance-button" data-corridor-action="apply-planner" data-corridor-id="b"
        aria-label="${label}">${visible}</button></div>`;
  }
  return `${overview}<div class="dock-turn" id="corridor-turn-description"><strong>${assessment ? tr(`考核试算 · ${corridorYearLabel(year)}`, `Assessment preview · ${corridorYearLabel(year)}`)
    : tr(`试算 · ${corridorYearLabel(year)}`, `Preview · ${corridorYearLabel(year)}`)}</strong>
    ${assessment ? "" : `<small>${tr(`本年 · ${corridorYearLabel(corridorYear(corridorRun))}`,
      `Current turn · ${corridorYearLabel(corridorYear(corridorRun))}`)}</small>`}</div>
    <div class="dock-metrics corridor-planning-metrics" id="corridor-turn-metrics" style="--corridor-metrics:${freight || closingGoal ? 3 : 2}"
      aria-label="${onePlan ? tr("预计结果", "Projected results") : tr("方案 A 到方案 B", "Plan A to Plan B")}">
      ${metric(onePlan ? volumeLabel : volumeLabel + " · A → B", amountA, amountB)}
      ${freight ? metric(tr("货品运费（点）", "Freight cost (pts)"), left.flow.shipments[freight].freightCost, right.flow.shipments[freight].freightCost, true) : ""}
      ${metric(expansion ? tr("可用资金（点） · A → B", "Available funds (pts) · A → B")
        : freight || onePlan ? tr("期末预算（点）", "Closing budget (pts)") : tr("本地期末预算点 · A → B", "Local budget points · A → B"),
        balance(left), balance(right))}
      ${closingGoal ? `<div class="dock-stat corridor-closing-goal" data-closing-goal="${closingGoal.goal}" data-goal-met="${closingGoal.met}">
        <span>${closingGoal.label} · ${tr("终局目标", "End goal")}</span>
        <strong>${closingGoal.numbers}</strong><small>${closingGoal.status}</small></div>` : ""}</div>
    ${actions}`;
}

function corridorPlanningSourcing({comparison, left, right}, pathProduct, lead = false) {
  const {a: first, b: second} = comparison;
  const source = (second.choice.pairedOperation ?? second.choice).source ?? (first.choice.pairedOperation ?? first.choice).source;
  const product = source?.product ?? pathProduct;
  const a = left.flow.manufacturing?.[product];
  const b = right.flow.manufacturing?.[product];
  if (!a || !b) return "";
  const recipe = activeCorridorScenario.industry.recipes[product];
  const shared = recipe.sharedHandling;
  const inputs = corridorRecipeInputs(recipe);
  const suppliers = shared && new Set(inputs.flatMap(([, ingredient]) => ingredient.suppliers));
  const inputHandling = shared && [left, right].map(({flow}) => corridorTotal(corridorFacilityRoutes(flow, shared),
    ({cargo, lots}) => suppliers.has(cargo) ? lots : 0));
  const line = (label, first, second) => `<div class="corridor-limit"><span>${label}</span><strong>${first} → ${second}</strong></div>`;
  const feeder = product === "haiphong" ? [left, right].map(({flow}) => corridorHaiphongFeederFlow(flow)) : null;
  const purchases = inputs.map(([input, ingredient]) => {
    const from = a.inputs?.[input] ?? a;
    const to = b.inputs?.[input] ?? b;
    const rows = Object.keys(from.lots).filter((id) => from.lots[id] || to.lots[id]).map((id) =>
      line(corridorSourceName(id, product, input), format(from.lots[id]), format(to.lots[id]))).join("");
    if (input === undefined) return rows;
    return line(localized(ingredient.label), budgetPoints(from.spend), budgetPoints(to.spend)) + rows;
  }).join("");
  const outcomes = `
    ${line(tr("成品交付", "Finished lots"), format(left.flow.shipments[product].delivered), format(right.flow.shipments[product].delivered))}
    ${line(tr("采购成本", "Input cost"), budgetPoints(a.spend), budgetPoints(b.spend))}
    ${inputHandling ? line(lead ? tr("进口占用装卸（批）", "Import handling (lots)")
      : tr("进口部件占用装卸（批）", "Handling used by imported inputs (lots)"),
      ...inputHandling.map(lots => format(lots))) : ""}`;
  const breakdown = `
    ${shared ? line(localized(activeCorridorScenario.limits[shared]), format(left.flow.used[shared]), format(right.flow.used[shared])) : ""}
    ${Object.keys(b.outputs ?? {}).filter(id => id !== product && (a.outputs[id] || b.outputs[id])).map(id =>
      line(localized(activeCorridorScenario.freight[id].label), format(a.outputs[id]), format(b.outputs[id]))).join("")}
    ${purchases}
    ${feeder ? `<div data-haiphong-feeder-comparison>
      ${line(tr("大士港支线使用／上限", "Tuas feeder used / limit"), ...[left, right].map(({flow}) =>
        `${format(flow.used.haiPhongTuas)} / ${format(flow.limits.haiPhongTuas)}`))}
      ${Object.entries(corridorHaiphongFeederLabels).map(([key, label]) =>
        line(localized(label), ...feeder.map((flow) => format(flow[key])))).join("")}
      ${line(tr("沥县港直航出货", "Lach Huyen direct exports"), ...[left, right].map(({flow}) =>
        format(flow.routes["haiphong-direct"].lots)))}
    </div>` : ""}
    ${b.chains?.length ? `<p class="fine">${tr("方案 B", "Plan B")}</p>${corridorIndustryChains(b.chains)}` : ""}`;
  if (lead) return `<section class="corridor-sourcing-outcome" data-sourcing-comparison="${product}"
    aria-label="${tr("采购方案 A 到 B", "Sourcing from plan A to B")}">
    <div class="corridor-sourcing-variants">
      <span>A · ${escape(corridorPlanningLabel(comparison.a.choice))}</span>
      <strong>B · ${escape(corridorPlanningLabel(comparison.b.choice))}</strong>
    </div>
    ${outcomes}<details class="corridor-details"><summary>${tr("查看采购明细", "Source breakdown")}</summary>${breakdown}</details>
    </section>`;
  return `<details class="corridor-details" data-sourcing-comparison="${product}"${source ? " open" : ""}>
    <summary>${tr("采购与成品交付", "Sourcing and finished deliveries")}</summary>${outcomes}${breakdown}</details>`;
}

function corridorPlanningPower(displayed) {
  const {left, right} = displayed;
  if (!right.flow.power || !corridorPlanningViewsPower(displayed)) return "";
  const scenario = activeCorridorScenario;
  const selection = corridorView.selection;
  const side = (selection?.type === "corridor-node" && corridorPowerGridSide(scenario, selection.id)) || corridorRun.side;
  const a = left.flow.power.grids[side];
  const b = right.flow.power.grids[side];
  if (!a || !b) return "";
  const row = (label, first, second, metric = "") => `<div class="corridor-limit"${metric ? ` data-power-compare="${metric}"` : ""}>
    <span>${label}</span><strong>${first} → ${second}</strong></div>`;
  const supplied = (grid, use) => `${format(grid[use])} / ${format(grid[use + "Demand"])}`;
  const imports = (report) => {
    const bySeller = {};
    for (const {buyer, seller, units} of report.flow.power.transfers) {
      if (buyer === side) bySeller[seller] = (bySeller[seller] ?? 0) + units;
    }
    return bySeller;
  };
  const from = imports(left);
  const to = imports(right);
  const sellers = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort(corridorTie);
  return `<details class="corridor-details" id="corridor-power-plan-result" data-power-plan-region="${side}" open>
    <summary>${tr("供电与预算", "Power and budget")}</summary>
    <h3 tabindex="-1">${corridorRegionName(side)} · ${corridorYearLabel(right.year)}</h3>
    ${row(tr("基本供电／需求", "Essential supply / demand"), supplied(a, "essential"), supplied(b, "essential"), "essential")}
    ${row(tr("产业供电／需求", "Industry supply / demand"), supplied(a, "industry"), supplied(b, "industry"), "industry")}
    ${row(tr("本地电源供给本地", "Locally supplied"), format(a.local), format(b.local))}
    ${row(tr("跨区买入", "Power imported"), a.imports, b.imports)}
    ${sellers.map((id) => row(tr(`从${corridorRegionName(id)}购入`, `Imported from ${corridorRegionName(id)}`),
      format(from[id] ?? 0), format(to[id] ?? 0))).join("")}
    ${row(tr("跨区卖出", "Power exported"), a.exports, b.exports)}
    ${row(tr("供电支出", "Power spending"), budgetPoints(a.spend), budgetPoints(b.spend), "spending")}
    ${row(tr("本地交付", "Local deliveries"), corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", left)),
      corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", right)), "deliveries")}
    ${row(tr("期末资金", "Closing funds"), budgetPoints(left.closing[side]), budgetPoints(right.closing[side]), "funds")}
    ${row(tr("未调度电源", "Undispatched power"), a.spare, b.spare)}
    ${Object.entries(right.flow.power.links).map(([id, link]) =>
      `<button type="button" class="corridor-planning-route" data-corridor-action="locate-route" data-corridor-id="power/${id}"
        aria-pressed="${selection?.id === "power/" + id}">
        <span>${localized(scenario.power.links[id].label)}</span>
        <strong>${format(left.flow.power.links[id].used)} / ${format(left.flow.power.links[id].capacity)} →
          ${format(link.used)} / ${format(link.capacity)}</strong></button>`).join("")}</details>`;
}

function corridorPlanningStock({comparison, left, right}) {
  const id = (comparison.b.choice.pairedOperation ?? comparison.b.choice).stock?.warehouse ??
    comparison.a.choice.stock?.warehouse ?? corridorView.planner.warehouse;
  if (!id) return "";
  const a = left.flow.stock[id];
  const b = right.flow.stock[id];
  const {product, input} = activeCorridorScenario.warehouses[id];
  const line = (label, first, second, cargo) => `<div class="corridor-limit"${cargo ? ` data-plan-output="${cargo}"` : ""}><span>${label}</span><strong>${first} → ${second}</strong></div>`;
  const suppliers = [...new Set([...Object.keys(a.purchases), ...Object.keys(b.purchases)])];
  const outputs = Object.keys(right.flow.manufacturing[product].outputs ?? {});
  return `<details class="corridor-details" open data-plan-warehouse="${id}"><summary>${corridorWarehouseName(id)}</summary>
    ${line(tr("成品交付（合计）", "Finished deliveries (total)"), corridorPlanningProductLots(left, product), corridorPlanningProductLots(right, product))}
    ${outputs.map((cargo) => line(localized(activeCorridorScenario.freight[cargo].label),
      left.flow.shipments[cargo].delivered, right.flow.shipments[cargo].delivered, cargo)).join("")}
    ${line(tr("年初库存", "Opening inventory"), a.opening, b.opening)}
    ${line(tr("领用库存", "Inventory drawn"), a.drawn, b.drawn)}
    ${line(tr("补库入库", "Replenished"), a.received, b.received)}
    ${line(tr("转下年", "Carried forward"), a.closing, b.closing)}
    ${line(tr("补库支出", "Replenishment cost"), budgetPoints(a.spend), budgetPoints(b.spend))}
    ${suppliers.map(supplier => line(corridorSourceName(supplier, product, input),
      corridorBatches(a.purchases[supplier] ?? 0), corridorBatches(b.purchases[supplier] ?? 0))).join("")}</details>`;
}

function corridorForecastYearPicker({comparison, year}, showYears = true) {
  const {first, last, extendedLast, pathPhases, preparation, orderWindow} = comparison;
  const {controller, failed} = corridorPlanningCache;
  const assessments = corridorView.planner.type === "strategy" || corridorView.planner.hazardAssessment || pathPhases || preparation
    ? activeCorridorScenario.strategy.checkYears : [];
  const options = showYears ? Array.from({length: last - first + 1}, (_, offset) => {
    const value = first + offset;
    return `<option value="${value}" ${value === year ? "selected" : ""}>
      ${corridorYearLabel(value)}${orderWindow?.last === value ? tr(" · 最后取样", " · Final sample")
        : orderWindow?.award === value ? tr(" · 新订单生效", " · New orders")
        : assessments.includes(value) ? tr(" · 韧性考核", " · Resilience assessment") : ""}</option>`;
  }).join("") : "";
  return `<div class="corridor-planning-year">${showYears
    ? `<label for="corridor-plan-year">${tr("查看年份", "View year")}</label><select id="corridor-plan-year">${options}</select>` : ""}
    ${extendedLast > last ? `<button class="secondary" type="button" id="corridor-extend-forecast" data-corridor-action="extend-forecast"
      aria-disabled="${Boolean(controller)}">${controller ? tr("正在推演…", "Calculating…")
      : pathPhases ? tr(`推演路线至${corridorYearLabel(extendedLast)}`, `Preview plans through ${corridorYearLabel(extendedLast)}`)
        : tr(`推演至${corridorYearLabel(extendedLast)}`, `Preview through ${corridorYearLabel(extendedLast)}`)}</button>` : ""}
    ${failed ? `<p class="fine">${tr("推演暂时失败，可重试。", "Preview unavailable. You can try again.")}</p>` : ""}</div>`;
}

function corridorForecastTimeline(displayed) {
  const {comparison, year} = displayed;
  const {a, b, first, last, opening, extendedLast, bookingReview, feederChoice, pathPhases, marketPreparation} = comparison;
  const localPaths = corridorFirstProjectsCompared(comparison);
  const local = corridorView.planner.local;
  const closing = corridorView.planner.type === "closing";
  const watch = corridorView.planner.reserveWatch && activeCorridorScenario.warehouses[corridorView.planner.warehouse];
  if (last === opening && !feederChoice && !localPaths && !local && !watch && !bookingReview?.ending) return corridorForecastYearPicker(displayed);
  const side = corridorRun.side;
  const hazardProduct = corridorHazardPlanProduct(comparison);
  const cargo = bookingReview?.cargo ?? hazardProduct ?? watch?.product;
  const actualPairs = cargo || localPaths || local || closing || marketPreparation;
  const singleMarketPlan = marketPreparation && comparison.options.length === 1;
  const number = (delta) => `<td data-change="${Math.sign(delta)}">${signedIndex(delta)}</td>`;
  const pair = (a, b) => singleMarketPlan ? `<td>${format(a)}</td>`
    : `<td data-change="${Math.sign(b - a)}">${format(a)} → ${format(b)}</td>`;
  const freightReceipts = localPaths && a.reports.map((report, index) =>
    [corridorTransitReceipts(report, side), corridorTransitReceipts(b.reports[index], side)]);
  const compareReceipts = freightReceipts && freightReceipts.some(([left, right]) => left !== right);
  const delivered = (report) => hazardProduct ? corridorPlanningProductLots(report, hazardProduct)
    : cargo ? report.flow.shipments[cargo].delivered
    : corridorLongMeasure(activeCorridorScenario.strategy, side, "trade", report);
  const fills = (report) => {
    const {delivered, orders} = report.flow.shipments[local.product];
    return `${format(delivered)}/${format(orders)}`;
  };
  const phaseYears = pathPhases?.extended ? new Set([first, last, year,
    ...[pathPhases.a, pathPhases.b].filter(Boolean).flatMap(phase => [phase.year, phase.opens]),
    ...activeCorridorScenario.strategy.checkYears, ...(activeCorridorScenario.marketCycles?.starts ?? [])]) : null;
  const feederPlans = feederChoice && [["A", a], ["B", b]];
  const labelPlans = predicate => feederPlans.filter(([, branch]) => predicate(branch)).map(([label]) => label).join(" / ");
  const rows = a.reports.map((left, index) => {
    if (phaseYears && !phaseYears.has(left.year)) return "";
    const right = b.reports[index];
    const selected = left.year === year;
    const market = left.event.market;
    const transition = market?.first === left.year && left.year > first
      ? activeCorridorScenario.marketCycles.conditions.find(({id}) => id === market.id) : null;
    const check = (phaseYears || closing || bookingReview?.ending || corridorView.planner.type === "strategy") &&
      activeCorridorScenario.strategy.checkYears.includes(left.year);
    const service = bookingReview && left.year > first && left.year <= bookingReview.end
      && (feederPlans ? labelPlans(({reports}) => reports[index].booking?.connection?.id === feederChoice.connection)
        : b.reports[0].request?.accepted);
    const expansion = feederChoice?.opens === left.year && labelPlans(({choice, reports}) =>
      reports[0].cooperation.accepted?.id === choice.id && Boolean(choice.id));
    const phaseStarts = phaseYears ? [[left, a.choice, "A"], [right, b.choice, "B"]].filter(([report, choice]) =>
      choice.phaseTwo?.year === report.year && report.ordered.some(({id, owner}) => id === choice.phaseTwo.id && owner === side))
      .map(([, , label]) => label) : [];
    const openings = localPaths || local || closing ? [[left, a.choice, "A"], [right, b.choice, "B"]].filter(([report, choice]) =>
      choice.type === "build" && report.opened.some(({id, owner}) =>
        (id === choice.id || id === choice.followup?.id || id === choice.phaseTwo?.id) && owner === side) ||
      choice.type === "joint" && report.cooperation?.jointProjects.some((order) => order.id === choice.id &&
        corridorJointOpening(activeCorridorScenario, order) === report.year)).map(([, , label]) => label) : [];
    return `<tr${selected ? ' class="corridor-forecast-selected"' : ""}>
      <th scope="row"><button type="button" class="secondary" data-corridor-action="forecast-year" data-corridor-id="${left.year}"
        aria-pressed="${selected}">${corridorYearLabel(left.year)}</button>
        ${transition ? `<small class="corridor-forecast-market">${localized(transition.label)}</small>` : ""}
        ${check ? `<small class="corridor-forecast-market">${tr("韧性考核", "Resilience assessment")}</small>` : ""}
        ${closing && b.choice.followup?.year === left.year ? `<small class="corridor-forecast-market">
          ${tr("B 第二项开工", "B second project starts")}</small>` : ""}
        ${service ? `<small class="corridor-forecast-market">${feederChoice ? tr(`${service} 预约服务`, `${service} Booking`)
          : tr("预约服务年", "Reserved service")}</small>` : ""}
        ${expansion ? `<small class="corridor-forecast-market">${tr(`${expansion} 扩容投运`, `${expansion} Expansion opens`)}</small>` : ""}
        ${phaseStarts.length ? `<small class="corridor-forecast-market">${phaseStarts.join(" / ")} ${tr("二期开工", "starts phase two")}</small>` : ""}
        ${openings.length ? `<small class="corridor-forecast-market">${openings.join(" / ")} ${tr("投运", "opens")}</small>` : ""}
        ${bookingReview?.years.includes(left.year) ? `<small class="corridor-forecast-market">${tr("订单评审", "Order review")}</small>` : ""}</th>
      ${feederChoice ? pair(left.flow.limits[feederChoice.limit], right.flow.limits[feederChoice.limit]) : ""}
      ${actualPairs ? (local?.product ? `<td data-local-orders>${fills(left)} → ${fills(right)}</td>` : pair(delivered(left), delivered(right))) +
        pair(left.closing[side], right.closing[side])
        : number(corridorPlanningDeliveries(right) - corridorPlanningDeliveries(left)) + number(right.closing[side] - left.closing[side])}
      ${compareReceipts ? pair(...freightReceipts[index]) : ""}</tr>`;
  }).join("");
  const tableClass = feederChoice ? " corridor-feeder-timeline" : localPaths ? " corridor-first-project-timeline" : local ? " corridor-local-timeline" : "";
  return `${phaseYears ? corridorForecastYearPicker(displayed) : ""}<table class="compare-table corridor-forecast${tableClass}">
    <caption>${singleMarketPlan ? tr("按现有安排逐年推演", "Current plan by year")
      : phaseYears ? tr("关键年份 · A → B", "Key years · A → B") : actualPairs ? tr("逐年结果 · A → B", "Year by year · A → B")
      : tr("逐年差值 B − A", "Year-by-year change B − A")}</caption>
    <thead><tr><th scope="col">${tr("点年份查看地图", "Select year on map")}</th>
      ${feederChoice ? `<th scope="col">${tr("共用舱位", "Shared slots")}</th>` : ""}
      <th scope="col">${local?.product ? tr("本货品交付／订单（批）", "Product deliveries / orders (lots)")
        : cargo ? tr("本货品交付（批）", "Product deliveries (lots)")
        : localPaths || local || closing || marketPreparation ? corridorLocalActivityLabel(activeCorridorScenario, side) + tr("（批）", " (lots)")
          : activeCorridorScenario.freight ? tr("全网交付（批）", "Network deliveries (lots)")
        : tr(`${corridorRegionName(activeCorridorScenario.cargo.owner)}交付（批）`,
          `${corridorRegionName(activeCorridorScenario.cargo.owner)} deliveries (lots)`)}</th>
      <th scope="col">${tr("本地期末预算（点）", "Local closing budget (pts)")}</th>
      ${compareReceipts ? `<th scope="col" data-freight-receipts>${tr("运费收入（点）", "Freight receipts (pts)")}</th>` : ""}</tr></thead>
    <tbody>${rows}</tbody></table>${(localPaths || local || watch) && extendedLast > last ? corridorForecastYearPicker(displayed, false) : ""}`;
}

function corridorMarketPreparationSummary({first, options, marketPreparation, a, b}) {
  const {first: transition, condition} = marketPreparation;
  const products = Object.entries(activeCorridorScenario.freight).filter(([, {owner, buyer}]) => owner === corridorRun.side && !buyer);
  const orderCount = (report) => corridorTotal(products, ([id]) => report.flow.shipments[id].orders);
  const index = transition - first;
  const plans = options.length > 1;
  const demand = a.reports[index] && products.length ? [a, b].map(branch => orderCount(branch.reports[index])) : null;
  return `<section data-market-preparation-preview="${transition}">
    <p class="subhead">${corridorYearLabel(transition)} · ${localized(condition.label)}</p>
    ${demand ? `<div class="corridor-limit" data-market-prep-orders>
      <span>${tr(`${corridorYearLabel(transition)}本地订单`, `Local orders in ${corridorYearLabel(transition)}`)}</span>
      <strong>${plans ? demand.map(lots => format(lots)).join(" → ") : format(demand[0])} ${tr("批", "lots")}</strong></div>` : ""}
    <p class="fine">${plans ? tr(`按同一市场日历比较，采用方案保存${corridorYearLabel(first)}的安排。`,
      `Both plans share the same market calendar. Applying a plan saves the decision for ${corridorYearLabel(first)}.`)
      : tr("按本年已有安排推演至下个市场周期。", "Current commitments are projected into the next market.")}</p>
  </section>`;
}

function corridorBookingPlanOffer(branch, side) {
  const {choice: {offer}, reports} = branch;
  const {accepted, reason} = reports[0].request;
  const terms = activeCorridorScenario.agreements[offer.id];
  const lots = offer.lots ?? terms.lots;
  const period = offer.duration === 2 ? tr("连续两年", "Two years") : tr("一年", "One year");
  const quote = tr(`每年 ${lots} 批 · 每批 ${budgetPoints(offer.fee)} · ${period}`,
    `${corridorBatches(lots)} per year · ${budgetPoints(offer.fee)} per lot · ${period}`);
  const status = accepted ? tr("按本年安排预计签约。", "Expected to sign under this year’s orders.") : corridorReasonText(reason);
  const edit = corridorView.planner.terminalPlanOrigin && !corridorRun.draft.booking
    ? `<button type="button" class="secondary" data-corridor-action="route-booking" data-corridor-id="${terms.route}">
      ${tr("调整报价", "Edit offer")}</button>` : "";
  const apply = !accepted ? "" : corridorRun.draft.booking ? `<p class="fine">${tr("已提交报价", "Offer submitted")}</p>`
    : `<div class="project-actions"><button type="button" class="primary" data-corridor-action="apply-planner"
      data-corridor-id="${side.toLowerCase()}">${tr(`提交 ${side} 方案报价`, `Submit plan ${side} offer`)}</button></div>`;
  return `<div class="corridor-planning-choice"><strong>${side} · ${tr("按当前报价预约", "Book with this offer")}</strong>
    <p class="fine">${quote}</p><p class="fine" role="status">${status}</p>${apply}${edit}</div>`;
}

const corridorFeederPlanLabels = {
  "ordinary-freight": ["普通分配", "Ordinary allocation"],
  booking: ["只预约", "Book only"],
  "feeder-expansion": ["只扩容", "Expand only"],
  "feeder-package": ["扩容并预约", "Expand & book"],
};

function corridorFeederTermsToggle() {
  const open = Boolean(corridorView.planner.editFeederTerms);
  return `<button class="secondary" type="button" id="corridor-feeder-terms-toggle" data-corridor-action="feeder-terms"
    aria-controls="corridor-feeder-terms" aria-expanded="${open}">${open ? tr("收起条款", "Close terms") : tr("调整条款", "Edit terms")}</button>`;
}

function corridorFeederTermsEditor() {
  if (!corridorView.planner.editFeederTerms) return '<div id="corridor-feeder-terms" hidden></div>';
  const scenario = activeCorridorScenario;
  const {booking, expansion} = corridorFeederQuoteTerms(corridorPlanningCache);
  const agreement = scenario.agreements[booking.id];
  const project = scenario.cooperation.projects[expansion.id];
  const durations = [1, 2].filter(duration => corridorBookingReviewWindow(scenario, corridorRun, {...booking, duration}));
  const field = (key, label, current, options, display) => `<label>${label}
    <select id="corridor-feeder-${key}" data-feeder-term="${key}">
    ${options.map(value => `<option value="${value}"${value === current ? " selected" : ""}>${display(value)}</option>`).join("")}
    </select></label>`;
  const amounts = field("fee", tr("每批报价", "Fee per lot"), booking.fee, agreement.fees, budgetPoints) +
    (Array.isArray(agreement.lots) ? field("lots", tr("年预约量", "Lots per year"), booking.lots, agreement.lots, corridorBatches) : "");
  const duration = durations.length > 1 ? field("duration", tr("延续年数", "Booking term"), booking.duration, durations,
    value => value === 2 ? tr("连续两年", "Two years") : tr("一年", "One year")) : "";
  const share = field("contribution", tr("你的扩容出资", "You fund"), expansion.contribution, project.shares, budgetPoints);
  return `<div class="corridor-feeder-terms" id="corridor-feeder-terms">${amounts}${duration}${share}</div>`;
}

function corridorFeederProposal({choice, reports: [start]}) {
  const project = choice.id && activeCorridorScenario.cooperation.projects[choice.id];
  const offer = choice.bookingOffer ?? (choice.type === "booking" ? choice.offer : null);
  const funding = project && start.cooperation.accepted?.id === choice.id;
  const booking = offer && start.request?.accepted;
  const {draft} = corridorRun;
  const accepted = Boolean(project || offer) && (!project || funding) && (!offer || booking);
  const ready = accepted && !(project && draft.joint) && !(offer && draft.booking);
  return {start, project, offer, funding, booking, accepted, ready};
}

function corridorFeederBookingImpact(start, agreement, counterparty) {
  const {quote} = start;
  if (!quote?.eligible || !quote.delta) return "";
  const owner = corridorRun.side;
  const routes = corridorRoutes(activeCorridorScenario);
  const displaced = (quote.periods ?? []).flatMap(({year, connection}) =>
    (connection?.routes ?? []).filter(({id, before, after}) => id !== agreement.route && before !== after)
      .map(({id, before, after}) => `<div class="corridor-feeder-quote-movement" data-feeder-quote-year="${year}" data-feeder-quote-route="${id}">
        <span>${corridorYearLabel(year)} · ${localized(routes[id].label)}</span>
        <strong>${format(before)} → ${corridorBatches(after)}</strong></div>`)).join("");
  return `<div class="corridor-feeder-quote-impact">
    <p class="fine">${tr("预约对比本方案的普通分配。", "Booking compared with ordinary allocation under this plan.")}</p>
    <p class="fine">${tr("你方经营差额", "Your operating change")} <strong>${corridorSigned(quote.delta[owner])}</strong></p>
    <p class="fine" data-feeder-detail-net="${counterparty}">${corridorRegionName(counterparty)} <strong>${corridorSigned(quote.delta[counterparty])}</strong></p>
    ${displaced}</div>`;
}

function corridorFeederPlanChoice(comparison, side, pending) {
  const branch = comparison[side];
  const {choice} = branch;
  const {start, project, offer, funding, booking, accepted, ready} = corridorFeederProposal(branch);
  const other = comparison[side === "a" ? "b" : "a"].choice.key;
  const partner = project?.partners.find((id) => id !== corridorRun.side);
  const partnerNet = project && start.cooperation.quote?.net?.[partner];
  const agreement = offer && activeCorridorScenario.agreements[offer.id];
  const counterparty = agreement && (agreement.buyer === corridorRun.side ? agreement.seller : agreement.buyer);
  const bookingNet = counterparty && (!project || funding) ? start.quote?.delta?.[counterparty] : null;
  const contribution = project && budgetPoints(choice.offer.contribution);
  const match = project && budgetPoints(project.capital - choice.offer.contribution);
  const capital = project && tr(`你出资 ${contribution} · ${corridorRegionName(partner)} 出资 ${match}`,
    `You fund ${contribution} · ${corridorRegionName(partner)} funds ${match}`);
  const {opens, limit} = comparison.feederChoice;
  const capacity = project && corridorBatches(project.gains[limit]);
  const quote = offer && tr(`每年 ${offer.lots ?? agreement.lots} 批 · 每批 ${budgetPoints(offer.fee)} · ${offer.duration === 2 ? "两年" : "一年"}`,
    `${offer.lots ?? agreement.lots} lots/year · ${budgetPoints(offer.fee)}/lot · ${offer.duration === 2 ? "two years" : "one year"}`);
  const held = booking && start.nextReservation?.held;
  const agreed = tr("预计签约", "Expected to sign");
  const decision = project && !funding ? tr("扩容预计被拒", "Expansion declined")
    : offer && !booking ? tr("预约预计被拒", "Booking declined") : tr("预计同意", "Likely accepted");
  const button = choice.type === "feeder-package" ? tr("提交扩容和预约", "Submit both proposals")
    : project ? tr("提交扩容提案", "Submit expansion") : tr("提交预约报价", "Submit booking");
  const expansionTerms = project ? `<p class="fine">${capital}</p>
    <p class="fine" data-feeder-expansion-quote="${funding ? "accepted" : "declined"}">${funding
      ? `${agreed} · ${tr(`${corridorYearLabel(opens)}起 +${capacity}`, `+${capacity} from ${corridorYearLabel(opens)}`)}`
      : corridorReasonText(start.cooperation.quote?.reason)}${Number.isFinite(partnerNet)
      ? `<small>${tr(`${corridorRegionName(partner)} 预计净收益`, `${corridorRegionName(partner)} projected net`)} ${corridorSigned(partnerNet)}</small>` : ""}</p>` : "";
  const bookingTerms = offer ? `<p class="fine">${quote}</p>
    <p class="fine" data-feeder-booking-quote="${booking ? "accepted" : "declined"}">${booking
      ? `${agreed} · ${tr(`${corridorRegionName(agreement.buyer)} 锁款 ${budgetPoints(held)}`,
        `${corridorRegionName(agreement.buyer)} holds ${budgetPoints(held)}`)}`
      : corridorReasonText(start.request?.reason)}</p>${corridorFeederBookingImpact(start, agreement, counterparty)}` : "";
  return `<div class="corridor-planning-choice corridor-feeder-plan-choice" data-feeder-plan-choice="${side}">
    <label for="corridor-plan-${side}">${tr("方案", "Plan")} ${side.toUpperCase()}</label>
    <div class="corridor-choice-select"><span aria-hidden="true">${localized(corridorFeederPlanLabels[choice.key])}</span>
      <select id="corridor-plan-${side}">${comparison.options.filter(({key}) => key !== other)
        .map(({key}) => `<option value="${key}"${key === choice.key ? " selected" : ""}>${localized(corridorFeederPlanLabels[key])}</option>`).join("")}</select></div>
    ${project || offer ? `<div class="corridor-feeder-verdict" data-feeder-verdict="${accepted ? "accepted" : "declined"}">
      <strong>${decision}</strong>
      ${Number.isFinite(bookingNet) ? `<small data-feeder-booking-net="${counterparty}"
        title="${tr("预约对对方经营收益的影响", "Effect of booking on the other side’s operating funds")}">
        ${corridorRegionName(counterparty)} ${corridorSigned(bookingNet)}</small>` : ""}</div>
      <details class="corridor-details corridor-feeder-quote-details">
        <summary>${tr("条款与影响", "Terms & impact")}</summary>
        ${expansionTerms}${bookingTerms}
      </details>
      ${ready ? `<div class="project-actions"><button type="button" class="primary" data-corridor-action="apply-planner" data-corridor-id="${side}"
        ${pending ? "disabled" : ""}>${button}</button></div>` : ""}`
      : `<p class="fine">${tr("沿用现有运力，按普通顺序分配。", "Use existing capacity and ordinary allocation.")}</p>`}
  </div>`;
}

function corridorFeederOverview(comparison, pending) {
  const {first, opening, bookingReview, feederPlans, a, b} = comparison;
  const {cargo} = bookingReview;
  const award = bookingReview.years[0];
  const delivery = tr("交付／需求", "Delivered");
  const funds = tr("出资＋锁款", "Fund/hold");
  const orders = tr("获配订单", "Orders");
  const planKeys = ["ordinary-freight", "booking", "feeder-expansion", "feeder-package"];
  return `<section class="corridor-feeder-overview" aria-label="${tr("四种支线方案的预计结果", "Forecast for all four feeder plans")}" aria-busy="${pending}">
    <table class="compare-table corridor-feeder-options">
      <thead><tr><th scope="col">${tr("方案", "Plan")}</th>
        <th scope="col">${corridorYearLabel(opening)}<small>${delivery}</small></th>
        <th scope="col">${corridorYearLabel(first)}<small>${funds}</small></th>
        ${award ? `<th scope="col">${corridorYearLabel(award)}<small>${orders}</small></th>` : ""}</tr></thead>
      <tbody>${planKeys.map(key => {
      const plan = feederPlans[key];
      const {start, project, offer, funding, booking, accepted} = corridorFeederProposal(plan);
      const {delivered, orders} = plan.reports[opening - first].flow.shipments[cargo];
      const quota = award ? plan.reports[award - first].flow.shipments[cargo].orders : null;
      const paid = funding ? start.cooperation.accepted.contributions[corridorRun.side] : 0;
      const held = booking ? start.nextReservation.held : 0;
      const declined = (project || offer) && !accepted;
      const cash = tr(`出资 ${budgetPoints(paid)}，锁款 ${budgetPoints(held)}`, `${budgetPoints(paid)} funding, ${budgetPoints(held)} held`);
      const volume = tr(`交付 ${format(delivered)} 批，需求 ${format(orders)} 批`, `${format(delivered)} of ${format(orders)} lots delivered`);
      const status = funding || booking ? tr("一项预计被拒", "One declined") : tr("预计被拒", "Declined");
      const label = localized(corridorFeederPlanLabels[key]);
      const side = a.choice.key === key ? "A" : b.choice.key === key ? "B" : "";
      const name = key === "ordinary-freight" ? tr("普通分配", "Ordinary")
        : key === "feeder-package" ? tr("两项组合", "Both") : label;
      const title = `<span class="corridor-feeder-option-name"><span>${name}</span>${side
        ? `<b data-feeder-option-side="${side}">${side}</b>` : ""}</span>`;
      const accessible = [label, side && tr(`方案 ${side}`, `Plan ${side}`), declined && status].filter(Boolean).join(" · ");
      return `<tr data-feeder-option="${key}"><th scope="row">${key === "ordinary-freight"
        ? `<span class="corridor-feeder-option-label">${title}</span>`
        : `<button type="button" class="secondary corridor-feeder-option-label" id="corridor-feeder-option-${key}"
            data-corridor-action="feeder-option" data-corridor-id="${key}" aria-pressed="${b.choice.key === key}"
            aria-label="${escape(accessible)}" ${pending ? "disabled" : ""}>
            ${title}${declined ? `<small data-feeder-option-declined>${status}</small>` : ""}</button>`}</th>
        <td data-feeder-option-volume aria-label="${escape(volume)}">${format(delivered)}/${format(orders)}</td>
        <td data-feeder-option-funds aria-label="${escape(cash)}">${format(paid)} + ${format(held)}</td>
        ${quota === null ? "" : `<td data-feeder-option-quota>${format(quota)}</td>`}</tr>`;
    }).join("")}</tbody></table>
  </section>`;
}

function corridorBookingPlanChoices(comparison) {
  const {a, b, feederChoice, bookingReview, opening} = comparison;
  if (feederChoice) {
    const paired = [a, b].some(({choice}) => choice.type === "feeder-package");
    const present = comparison.feederPlans.booking.reports[0];
    const expanded = comparison.feederPlans["feeder-package"].reports[0];
    const changed = paired && !present.request?.accepted && expanded.request?.accepted && expanded.cooperation.accepted;
    const pending = corridorFeederQuotePending(corridorPlanningCache);
    const status = pending ? tr("正在按新条款推演。地图暂时显示上一份结果。",
      "Recalculating. The map still shows the previous results.")
      : corridorPlanningCache.feederQuoteFailed ? tr("新条款推演失败，已恢复上次对照。", "Could not calculate the new terms. Previous terms restored.") : "";
    return `${corridorFeederTermsEditor()}
      ${status ? `<p class="fine corridor-feeder-terms-status" role="status">${status}</p>` : ""}
      ${corridorView.planner.showFeederOverview ? corridorFeederOverview(comparison, pending) :
        `<div class="corridor-planning-choices" aria-busy="${pending}">
          ${corridorFeederPlanChoice(comparison, "a", pending)}${corridorFeederPlanChoice(comparison, "b", pending)}</div>`}
      ${changed ? `<p class="fine" data-feeder-booking-unlocked>${tr("按扩容后的运力重新评估，同一份预约报价可以成交。",
        "With the added capacity, the same booking offer is expected to be accepted.")}</p>` : ""}
      ${paired ? `<p class="fine">${tr("本年结算分别确认出资与锁款，服务年按实际用量收费。",
        "Settlement confirms funding and the hold separately. Pay for slots used in the service year.")}</p>` : ""}
      ${corridorFeederFallback(comparison) ? `<button type="button" class="secondary corridor-feeder-fallback" id="corridor-feeder-fallback"
        data-corridor-action="open-planner" data-corridor-id="local" data-corridor-origin="feeder">
        ${tr("试算本地投资与改道", "Compare local projects and rerouting")}</button>` : ""}`;
  }
  return `<div class="corridor-planning-choices">
    <div class="corridor-planning-choice"><strong>A · ${bookingReview.renewal ? tr("到期后恢复普通分配", "Let the booking expire")
      : tr("普通货运分配", "Ordinary allocation")}</strong>
      <p class="fine">${bookingReview.renewal ? tr(`本年照约履行，从${corridorYearLabel(opening)}起按普通运力发运。`,
        `The current booking runs to term. Ordinary allocation resumes in ${corridorYearLabel(opening)}.`)
        : tr("下一年按普通运力发运。", "Use ordinary capacity for next year’s shipments.")}</p>
      ${bookingReview.ending && corridorRun.draft.booking ? `<div class="project-actions">
        <button type="button" class="secondary" data-corridor-action="apply-planner" data-corridor-id="a">
          ${tr("撤回本年预约申请", "Withdraw this year’s request")}</button></div>` : ""}</div>
    ${corridorBookingPlanOffer(b, "B")}
  </div>`;
}

function corridorFeederBalances(partners, left, right) {
  const rows = partners.map((id) => `<tr data-feeder-balance="${id}"><th scope="row">${corridorRegionName(id)}</th>
    <td>${format(left.closing[id])} → ${format(right.closing[id])}</td></tr>`).join("");
  return `<table class="compare-table corridor-forecast">
    <caption>${corridorYearLabel(left.year)} · ${tr("两地期末预算（点）", "Closing budgets (pts)")} · A → B</caption>
    <tbody>${rows}</tbody></table>`;
}

function corridorFeederGatewayImpact(connection, left, right) {
  if (!connection.gateway) return "";
  const scenario = activeCorridorScenario;
  const {label} = scenario.nodes[connection.gateway];
  const before = corridorFeederGatewayUse(scenario, connection, left);
  const after = corridorFeederGatewayUse(scenario, connection, right);
  const related = [...after.goods.values()].flatMap(({routes}) => routes);
  const names = new Set(related.map(({id}) => id));
  const others = after.routes.filter(({id, lots}) => !names.has(id) && left.flow.routes[id].lots !== lots)
    .sort((a, b) => Math.abs(b.lots - left.flow.routes[b.id].lots) - Math.abs(a.lots - left.flow.routes[a.id].lots) ||
      corridorTie(a.id, b.id));
  const used = ({used, capacity}) => format(used) + " / " + format(capacity);
  const through = ({goods}) => corridorTotal([...goods.values()], ({lots}) => lots);
  const fees = ({goods}) => corridorTotal([...goods.values()], ({fees}) => fees);
  const row = (metric, title, value) => `<div class="corridor-limit" data-feeder-gateway-metric="${metric}">
    <span>${title}</span><strong>${value(before)} → ${value(after)}</strong></div>`;
  const lane = ({id, lots}) => `<button class="corridor-planning-route" type="button" data-corridor-action="locate-route"
    data-feeder-place="${id}" data-corridor-id="${id}" aria-pressed="${corridorView.selection?.id === id}">
    <span>${localized(scenario.routes[id].label)}</span><strong>${format(left.flow.routes[id].lots)} → ${format(lots)}</strong></button>`;
  return `<section class="corridor-feeder-gateway" data-feeder-gateway="${connection.gateway}">
    <div class="section-bar"><h4>${localized(label)}</h4>
      <button type="button" class="secondary" data-corridor-action="regional-map" data-feeder-place="${connection.gateway}"
        data-corridor-id="${connection.gateway}" aria-pressed="${corridorView.selection?.id === connection.gateway}">
        ${tr("定位港口", "Locate port")}</button></div>
    ${row("handling", tr("港口总处理量／上限（批）", "Total port handling / limit (lots)"), used)}
    ${row("partner-freight", tr("支线双方经此的成品（批）", "Partner goods through this port (lots)"),
      (report) => format(through(report)))}
    ${row("others", tr("其他经此处理的货流（批）", "Other cargo handled here (lots)"),
      (report) => format(report.used - through(report)))}
    ${row("fees", tr("两地成品转运付给该港", "Port fees from these goods"), (report) => budgetPoints(fees(report)))}
    ${related.filter(({id, lots}) => lots || left.flow.routes[id].lots).map(lane).join("")}
    ${others.length ? `<details class="corridor-details" ${others.some(({id}) => id === corridorView.selection?.id) ? "open" : ""}>
      <summary>${tr("其他有变化的路线", "Other routes with changes")}</summary>
      ${others.map(lane).join("")}</details>` : ""}
  </section>`;
}

function corridorFeederPlanImpact({comparison, left, right, year}) {
  const scenario = activeCorridorScenario;
  const {connection: id} = comparison.feederChoice;
  const connection = scenario.cooperation.connections[id];
  const {partners} = scenario.cooperation.projects[id];
  const a = corridorSharedSlots(connection, left.flow);
  const b = corridorSharedSlots(connection, right.flow);
  const amount = (before, after) => `${format(before)} → ${format(after)}`;
  const panel = ({used, capacity, spare, booked, ...rest}, key, label) => `<div class="corridor-feeder-slots" data-feeder-plan-slots="${key}">
    <span>${key.toUpperCase()} · ${label}</span><strong>${format(used)} / ${format(capacity)}</strong>
    ${corridorSharedSlotMeter({capacity, spare, ...rest})}
    <small>${tr(`预约已用 ${format(booked)} 批 · 余 ${format(spare)} 批`, `${format(booked)} booked · ${format(spare)} spare`)}</small></div>`;
  const direction = (route, index) => {
    const {id, lots, reserved} = route;
    const after = b.directions[index];
    return `<button type="button" class="corridor-planning-route corridor-feeder-direction" data-corridor-action="locate-route"
      style="--feeder-direction-color:${corridorSharedDirectionColor(index, id)}"
      data-feeder-direction="${id}" data-feeder-place="${id}" data-corridor-id="${id}" aria-pressed="${corridorView.selection?.id === id}">
      <span>${localized(scenario.routes[id].label)}<small>${tr(
        `普通 ${amount(lots - reserved, after.lots - after.reserved)} 批 · 预约 ${amount(reserved, after.reserved)} 批`,
        `Ordinary ${amount(lots - reserved, after.lots - after.reserved)} · booked ${amount(reserved, after.reserved)}`)}</small></span>
      <strong>${amount(lots, after.lots)}</strong></button>`;
  };
  const fee = (report) => report.booking?.connection?.id === id ? report.booking.paid : 0;
  const gatewayRegion = connection.gateway && scenario.nodes[connection.gateway].owner;
  return `<section class="corridor-feeder-review" data-feeder-review-year="${year}">
    <h3>${corridorYearLabel(year)} · ${tr("双向共用舱位", "Shared slots in both directions")}</h3>
    <div class="corridor-feeder-columns">
      ${panel(a, "a", localized(corridorFeederPlanLabels[comparison.a.choice.key]))}
      ${panel(b, "b", localized(corridorFeederPlanLabels[comparison.b.choice.key]))}</div>
    ${a.directions.map(direction).join("")}
    ${a.other || b.other ? `<div class="corridor-limit"><span>${tr("其他用途", "Other uses")}</span>
      <strong>${amount(a.other, b.other)}</strong></div>` : ""}
    ${fee(left) || fee(right) ? `<div class="corridor-limit" data-feeder-booking-fees>
      <span>${tr("当年预约实付", "Booking paid this year")}</span><strong>${budgetPoints(fee(left))} → ${budgetPoints(fee(right))}</strong></div>` : ""}
    ${year === comparison.first ? `<div class="corridor-limit" data-feeder-held>
      <span>${tr("结算后预约锁款", "Booking funds held after settlement")}</span>
      <strong>${amount(left.nextReservation?.held ?? 0, right.nextReservation?.held ?? 0)}</strong></div>` : ""}
    ${corridorFeederGatewayImpact(connection, left, right)}
    <table class="compare-table corridor-forecast corridor-feeder-year-budget">
      <caption>${corridorYearLabel(year)} · ${tr("期末资金（点）", "Closing funds (pts)")} · A → B</caption>
      <tbody>${[...partners, gatewayRegion].filter(Boolean).map(side => `<tr data-feeder-year-funds="${side}">
        <th scope="row">${corridorRegionName(side)}</th><td>${amount(left.closing[side], right.closing[side])}</td></tr>`).join("")}</tbody></table>
  </section>`;
}

function corridorBookingPlanReview({comparison: {bookingReview, first, a, b}, year}) {
  const {market, years} = bookingReview;
  if (!years.length) return "";
  const reviewYear = years.find((value) => value >= year) ?? years.at(-1);
  const event = ({reports}) => reports[reviewYear - first].event.contractReview.markets.find(({id}) => id === market);
  const alternative = event(b);
  const record = ({delivered, orders}) => `${format(delivered)}/${format(orders)}`;
  const rows = event(a).rows.map(({cargo, base, change, record: history}, index) => {
    const after = alternative.rows[index];
    return `<tr data-booking-review-cargo="${cargo}"><th scope="row">${corridorRegionName(corridorContractOwner(cargo))}</th>
      <td>${record(history)} → ${record(after.record)}</td><td>${format(base + change)} → ${format(after.base + after.change)}</td></tr>`;
  }).join("");
  const title = localized(activeCorridorScenario.contractMarkets.groups[market].label);
  return `<table class="compare-table corridor-forecast corridor-booking-review" data-booking-review-year="${reviewYear}">
    <caption>${corridorYearLabel(reviewYear)} · ${title} · A → B</caption>
    <thead><tr><th scope="col">${tr("供货地区", "Supplier")}</th><th scope="col">${tr("考核交付／需求", "Review deliveries / demand")}</th>
      <th scope="col">${tr("评审年订单（批）", "Review-year orders (lots)")}</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function corridorBookingYearResult({comparison: {first, bookingReview, b}, left, right, year}) {
  const scenario = activeCorridorScenario;
  const {id} = b.choice.offer;
  const {buyer, seller, route, connection} = scenario.agreements[id];
  const routes = connection ? scenario.cooperation.connections[connection].routes : [route];
  const amount = (a, b) => `${format(a)} → ${format(b)}`;
  const metric = (report, name) => report.booking?.id === id ? report.booking[name] : 0;
  const hold = (report) => report.nextReservation?.id === id ? report.nextReservation.held : 0;
  const title = year === first && bookingReview.renewal ? tr("本年预约照常履行", "The current booking runs to term")
    : tr("货运与两地账目", "Freight and both accounts");
  const yearAttribute = bookingReview.renewal ? "data-booking-renewal-year" : "data-booking-preview-year";
  return `<section class="corridor-booking-directions" ${yearAttribute}="${year}">
    <h3>${corridorYearLabel(year)} · ${title}</h3>
    ${routes.map((id) => `<button type="button" class="corridor-planning-route" data-renewal-route="${id}"
      data-corridor-action="locate-route" data-corridor-id="${id}" aria-pressed="${corridorView.selection?.id === id}">
      <span>${localized(scenario.routes[id].label)}</span>
      <strong>${amount(left.flow.routes[id].lots, right.flow.routes[id].lots)}</strong></button>`).join("")}
    ${year <= bookingReview.end ? `<div class="corridor-limit" data-renewal-used><span>${tr("实际使用的预约舱位", "Booked slots used")}</span>
      <strong>${amount(metric(left, "used"), metric(right, "used"))}</strong></div>
    <div class="corridor-limit" data-renewal-payment><span>${tr("预约实付（点）", "Booking payments (pts)")}</span>
      <strong>${amount(metric(left, "paid"), metric(right, "paid"))}</strong></div>` : ""}
    <div class="corridor-limit" data-renewal-hold><span>${tr(`${corridorRegionName(buyer)}结算后锁款（点）`,
      `${corridorRegionName(buyer)} held after settlement (pts)`)}</span>
      <strong>${amount(hold(left), hold(right))}</strong></div>
    ${corridorFeederBalances([buyer, seller], left, right)}
  </section>`;
}

function corridorExpansionCheckpointPanel({comparison, year}, expansion, project) {
  const checkpoints = corridorExpansionCheckpoints(comparison, corridorView.goal);
  if (!checkpoints) return "";
  const {kind, rows} = checkpoints;
  const check = rows.find(row => row.year === year) ?? rows.find(({a, b}) => a.met !== b.met)
    ?? rows.find(({a, b}) => !a.met || !b.met) ?? rows[0];
  const deadline = corridorExpansionDeadline(comparison, expansion, project, check.year);
  const latest = deadline && corridorYearLabel(deadline.year);
  const canTry = deadline?.choice && !["current", comparison.b.choice.key].includes(deadline.choice.key);
  const labels = {power: tr("供电考核", "Power assessment"), transit: tr("港口考核", "Port assessment"),
    reserve: tr("货运考核", "Freight assessment")};
  const date = corridorYearLabel(check.year);
  return `<section class="corridor-expansion-checkpoint" data-expansion-checkpoint="${check.year}" aria-labelledby="corridor-expansion-check-heading">
    <div class="section-bar">
      <div>
        <h3 id="corridor-expansion-check-heading">${date} · ${labels[kind]}</h3>
        <small class="corridor-expansion-deadline"${deadline ? ` data-expansion-deadline="${deadline.year}"` : ""}>
          ${deadline ? tr(`按工期最迟${latest}开工`, `Latest start by lead time: ${latest}`)
            : tr("按工期已赶不上这次考核", "Too late for this assessment at the current lead time")}</small>
      </div>
      <button type="button" class="secondary" data-corridor-action="forecast-year" data-corridor-id="${check.year}"
        data-corridor-forecast-jump="true"${year === check.year ? ' aria-current="true"' : ""}>${tr("查看该年", "View year")}</button>
    </div>
    <dl class="corridor-expansion-check-pair">
      ${["a", "b"].map(side => `<div data-expansion-check="${side}" data-check-met="${check[side].met}">
        <dt>${side.toUpperCase()} · ${check[side].met ? tr("达标", "On target") : tr("未达标", "Below target")}</dt>
        <dd>${corridorAssessmentValue(kind, check[side])}</dd></div>`).join("")}
    </dl>
    ${canTry ? `<button type="button" class="secondary" data-corridor-action="expansion-deadline" data-corridor-id="${check.year}">
      ${tr(`试算${latest}开工`, `Try a ${latest} start`)}</button>` : ""}
    ${rows.length > 1 ? `<div class="corridor-expansion-check-years" role="group" aria-label="${tr("考核年份", "Assessment years")}">
      ${rows.map(row => `<button type="button" class="secondary" id="corridor-expansion-check-${row.year}"
        data-corridor-action="forecast-year" data-corridor-id="${row.year}" data-corridor-forecast-jump="expansion-check"
        aria-pressed="${check.year === row.year}">${corridorYearLabel(row.year)}</button>`).join("")}</div>` : ""}
  </section>`;
}

function previewCorridorExpansionDeadline(year) {
  if (corridorView.planner?.type !== "expansion" || corridorBusy) return;
  const displayed = corridorPlanningSnapshot();
  const checks = displayed && corridorExpansionCheckpoints(displayed.comparison, corridorView.goal);
  if (!checks?.rows.some(check => check.year === year)) return;
  const scenario = activeCorridorScenario;
  const expansion = corridorExpansionOpportunity(scenario, corridorRun);
  if (!expansion) return;
  const project = corridorProject(scenario, expansion.id, corridorRun);
  const deadline = corridorExpansionDeadline(displayed.comparison, expansion, project, year);
  if (!deadline?.choice || ["current", displayed.comparison.b.choice.key].includes(deadline.choice.key)) return;
  corridorView.planner.year = year;
  updateCorridorPlanner("corridor-plan-b", deadline.choice.key);
}

function corridorExpansionPlanningPanel(displayed) {
  const {comparison, left, right, year} = displayed;
  const {a, b, first, last} = comparison;
  const scenario = activeCorridorScenario;
  const {side} = corridorRun;
  const expansion = corridorExpansionOpportunity(scenario, corridorRun);
  const {id, staged} = expansion;
  const project = corridorProject(scenario, id, corridorRun);
  const saved = corridorOpeningPlan(scenario, corridorRun);
  const timing = branch => {
    const order = branch.reports.find(({ordered}) => ordered.some(item => item.id === id && item.owner === side));
    if (order) {
      const opens = corridorProjectYear(scenario, {id, year: order.year});
      const dates = `${corridorYearLabel(order.year)} → ${corridorYearLabel(opens)}`;
      return `<button type="button" class="secondary corridor-expansion-date" ${opens > last ? "disabled" : ""}
        data-expansion-order-year="${order.year}" data-expansion-open-year="${opens}" data-corridor-action="forecast-year"
        data-corridor-id="${opens}" data-corridor-forecast-jump="true" aria-label="${tr(`查看投运年 ${dates}`, `View opening year ${dates}`)}">${dates}</button>`;
    }
    const planned = branch.choice.phaseTwo;
    if (!planned) return tr("暂不安排", "No order planned");
    return branch.phaseTwoReason ? `<span data-expansion-blocked="${branch.phaseTwoReason}">${corridorYearLabel(planned.year)}
      · ${corridorReasonText(branch.phaseTwoReason)}</span>` : tr(`${corridorYearLabel(planned.year)}待推演`, `${corridorYearLabel(planned.year)} pending preview`);
  };
  const optionLabel = option => {
    const start = option.phaseTwo?.year ?? (option.type === "build" ? first : null);
    if (start === null) return option.phaseTwo === null ? corridorExpansionTargetLabel(null) : tr("撤回本年二期", "Withdraw this year’s expansion");
    const opens = corridorYearLabel(option.phaseTwo?.opens ?? option.opens);
    const date = corridorYearLabel(start);
    return tr(`${date}开工 → ${opens}投运`, `${date} start → ${opens} opening`);
  };
  const amount = report => {
    const {available} = corridorCashPosition(report, side);
    return `<span${available < 0 ? " data-budget-negative" : ""}>${budgetPoints(available)}</span>`;
  };
  const activity = report => corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report));
  const rows = [["expansion-timing", tr("开工 → 投运", "Start → opening"), timing(a), timing(b)]];
  const full = a.outcome && b.outcome;
  if (!full && scenario.strategy.checkYears.includes(year)) {
    const power = corridorView.goal === "power" && scenario.power?.grids[side];
    const assessment = (report) => power ? corridorAssessmentValue("power", corridorPowerAssessment(scenario, side, report))
      : corridorAssessmentValue("reserve", corridorResilienceAssessment(scenario.strategy, side, report));
    const label = power ? tr("供电考核", "Power assessment") : tr("货运考核", "Freight assessment");
    rows.push(["expansion-assessment", `${corridorYearLabel(year)} · ${label}`, assessment(left), assessment(right)]);
  }
  if (full) {
    const ending = branch => branch.outcome.victory ? corridorGoalLabel(branch.outcome.victory) : tr("未达胜利条件", "No victory");
    rows.push(["first-cash-gap", tr("首次可用资金缺口", "First cash shortfall"), corridorForecastCashGap(a, side), corridorForecastCashGap(b, side)],
      ["expansion-closing", tr("终局本地预算", "Final local budget"), budgetPoints(a.reports.at(-1).closing[side]), budgetPoints(b.reports.at(-1).closing[side])],
      ["expansion-result", tr("预计结局", "Projected result"), ending(a), ending(b)]);
  }
  const annual = [["expansion-available", tr("可用资金", "Available funds"), amount(left), amount(right)],
    ["expansion-activity", corridorLocalActivityLabel(scenario, side), activity(left), activity(right)]];
  for (const limit of Object.keys(project.limits ?? {})) {
    const use = ({flow}) => `${format(flow.used[limit])} / ${format(flow.limits[limit])}`;
    annual.push([`expansion-limit-${limit}`, localized(scenario.limits[limit]), use(left), use(right)]);
  }
  if (project.powerEfficiency) {
    const grids = [left, right].map(({flow}) => flow.power.grids[side]);
    annual.push(["expansion-power-draw", tr("装卸用电", "Handling power"), ...grids.map(({industry}) => corridorPowerUnits(industry))],
      ["expansion-power-spend", tr("供电支出", "Power spending"), ...grids.map(({spend}) => budgetPoints(spend))]);
  }
  const revisedYear = b.choice.phaseTwo && corridorYearLabel(b.choice.phaseTwo.year);
  const action = revisedYear ? staged ? tr(`撤回并改至${revisedYear}`, `Withdraw and move to ${revisedYear}`)
    : tr(`保存${revisedYear}开工计划`, `Save start plan for ${revisedYear}`)
    : b.choice.phaseTwo === null ? staged ? tr("撤回并保留一期", "Withdraw and keep phase one")
      : tr("保存仅建设一期", "Save phase one only")
      : b.choice.type === "build" ? tr(`安排${corridorYearLabel(first)}开工`, `Order for ${corridorYearLabel(first)}`)
        : b.choice.type === "cancel-build" ? tr("撤回本年二期", "Withdraw this year’s expansion") : "";
  const deferred = revisedYear && tr(`到${revisedYear}复核资金与施工条件后确认开工。`,
    `Confirm the start in ${revisedYear} after checking funds and construction capacity.`);
  let baseline = tr("A 沿用当前安排。", "A keeps your current orders.");
  if (staged) baseline = tr("A 保留本年已安排的二期。", "A keeps this year’s expansion order.");
  else if (a.choice.phaseTwo) {
    const date = corridorYearLabel(a.choice.phaseTwo.year);
    baseline = tr(`A 沿用已保存的开工计划 · ${date}确认。`, `A follows the saved plan · confirm in ${date}.`);
  } else if (saved?.phaseTwoYear === null) baseline = tr("A 保留一期。", "A keeps phase one.");
  else if (saved) {
    const date = corridorYearLabel(saved.phaseTwoYear);
    baseline = tr(`原定${date}的开工已过期。A 沿用当前安排。`, `The planned start in ${date} has passed. A keeps your current orders.`);
  }
  return `<section class="corridor-planning-panel corridor-expansion-plan" aria-labelledby="corridor-expansion-heading" data-expansion-forecast="${last}">
    <div class="section-bar"><h2 id="corridor-expansion-heading" tabindex="-1">${tr("二期开工比较", "Compare expansion timing")}</h2></div>
    ${corridorExpansionCheckpointPanel(displayed, expansion, project)}
    <p class="subhead">${localized(project.label)} · ${budgetPoints(project.cost)}<br>
      ${tr(`工期 ${project.years} 年 · 年维护 ${budgetPoints(project.upkeep)}`,
        `${project.years} years to build · ${budgetPoints(project.upkeep)} yearly upkeep`)}</p>
    ${project.powerEfficiency ? `<p class="fine">${localized(project.detail)}</p>` : ""}
    <p class="fine" data-expansion-baseline>${baseline}</p>
    <label for="corridor-plan-b">${tr("方案 B", "Plan B")}</label>
    <select id="corridor-plan-b">${comparison.options.slice(1).map(option => `<option value="${option.key}"${option.key === b.choice.key ? " selected" : ""}>
      ${escape(optionLabel(option))}</option>`).join("")}</select>
    ${corridorStrategyTable(tr(`截至${corridorYearLabel(last)}`, `Through ${corridorYearLabel(last)}`), rows)}
    ${action ? `<button class="primary" type="button" data-corridor-action="apply-planner" data-corridor-id="b">${action}</button>` : ""}
    ${deferred ? `<p class="fine">${deferred}</p>` : ""}
    ${corridorForecastYearPicker(displayed, last > first)}
    <div id="corridor-strategy-year" data-expansion-year="${year}" tabindex="-1">
      ${corridorStrategyTable(corridorYearLabel(year) + " · " + tr("运力已用／上限", "Capacity used / limit"), annual)}</div>
    ${corridorPlanningPlace(displayed)}
    ${full ? `<details class="corridor-details"><summary>${tr("查看胜利条件与考核", "Review victory requirements and assessments")}</summary>
      ${corridorStrategyOutcome(displayed)}</details>` : ""}
    ${last > first && corridorRun.hazardRules ? `<p class="fine">${corridorHazardForecastBasis()}</p>` : ""}
  </section>`;
}

function corridorPlanningRouteChanges(routes) {
  const catalog = corridorRoutes(activeCorridorScenario);
  return routes.map(({id, a, b}) => `<button class="corridor-planning-route" type="button" data-corridor-action="locate-route"
    data-corridor-id="${id}" aria-pressed="${corridorView.selection?.id === id}"><span>${localized(catalog[id].label)}</span>
    <strong>${format(a)} → ${format(b)} <small>${signedIndex(b - a)}</small></strong></button>`).join("");
}

function corridorFreightScheduleChanged({b, freightSchedule}) {
  const {schedule} = b.choice.pairedOperation ?? b.choice;
  return schedule.some(({choice}, index) => choice !== freightSchedule[index].choice);
}

function corridorFreightPlanReady(comparison) {
  const {a, b} = comparison;
  return Boolean(a.outcome && b.outcome && (b.choice.type === "build" || corridorFreightScheduleChanged(comparison)));
}

function corridorFreightDestinations({left, right, year, routes}) {
  const {dispatch, freight, industry} = activeCorridorScenario;
  const {side} = corridorRun;
  const {cargo} = dispatch[side];
  const from = corridorFlowRoutes(left.flow);
  const to = corridorFlowRoutes(right.flow);
  const capacity = new Set(Object.values(to).filter(route => route.cargo === cargo).flatMap(route => route.limits));
  const clients = new Set(Object.values(to).filter(route => {
    const item = freight[route.cargo];
    return item?.owner === side && item.buyer && route.limits.some(limit => capacity.has(limit));
  }).map(route => route.cargo));
  if (!clients.size) return "";
  const delivery = [cargo, ...clients].map(id => {
    const lane = routes.find(route => to[route.id]?.cargo === id)?.id ?? Object.keys(to).find(route => to[route].cargo === id &&
      (to[route].lots || from[route]?.lots));
    const name = localized(freight[id].label);
    const label = lane ? `<button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${lane}"
      aria-pressed="${corridorView.selection?.id === lane}" aria-label="${escape(tr(`定位${name}的线路`, `Locate a route for ${name}`))}">${name}</button>` : name;
    return [`destination-${id}`, label, ...[left, right].map(({flow}) => corridorBatches(flow.shipments[id].delivered))];
  });
  const balances = [...new Set([...clients].map(id => freight[id].buyer))].map(buyer => [`customer-budget-${buyer}`, corridorRegionName(buyer),
    ...[left, right].map(report => budgetPoints(report.closing[buyer]))]);
  const products = Object.entries(industry?.recipes ?? {}).filter(([, recipe]) =>
    corridorRecipeInputs(recipe).some(([, material]) => material.suppliers.some(id => clients.has(id))));
  const output = products.map(([id]) => [`customer-output-${id}`, localized(freight[id].label),
    ...[left, right].map(report => corridorBatches(corridorPlanningProductLots(report, id)))]);
  return `<section data-freight-destinations="${year}" tabindex="-1" aria-label="${tr("各目的地交付", "Destination deliveries")}">
    ${corridorStrategyTable(`${corridorYearLabel(year)} · ${tr("按目的地交付", "Deliveries by destination")}`, delivery)}
    <details class="corridor-details"><summary>${output.length ? tr("查看客户成品交付和资金", "Review customer output and funds")
      : tr("查看客户期末资金", "Review customer closing funds")}</summary>
      ${output.length ? corridorStrategyTable(tr("客户成品交付", "Customer finished deliveries"), output) : ""}
      ${corridorStrategyTable(tr("客户期末资金", "Customer closing funds"), balances)}</details>
  </section>`;
}

function corridorFreightSchedulePanel(displayed) {
  const {comparison, year, routes} = displayed;
  const {a, b, first, last, freightSchedule, options} = comparison;
  const {side} = corridorRun;
  const {strategy} = activeCorridorScenario;
  const {schedule} = b.choice.pairedOperation ?? b.choice;
  const destinations = a.outcome && b.outcome ? corridorFreightDestinations(displayed) : "";
  const works = options.filter(({type}) => type === "build");
  const build = b.choice.type === "build" && corridorProject(activeCorridorScenario, b.choice.id, corridorRun);
  const worksite = corridorForecastWorksite(b.choice);
  const construction = works.length ? `<div class="corridor-freight-choice">
    <label for="corridor-plan-b">${tr(`${corridorYearLabel(first)}建设 · B`, `${corridorYearLabel(first)} construction · B`)}</label>
    <select id="corridor-plan-b"><option value="schedule-dispatch">${tr("沿用当前建设", "Keep current construction")}</option>
      ${works.map(item => `<option value="${escape(item.key)}" ${b.choice.key === item.key ? "selected" : ""}>${escape(corridorPlanningLabel(item))}</option>`).join("")}
    </select>${build ? `<p class="corridor-planning-opening">${budgetPoints(build.cost)} ·
      ${tr(`${corridorYearLabel(b.choice.opens)}投运`, `Opens in ${corridorYearLabel(b.choice.opens)}`)}</p>` : ""}
    ${worksite ? `<button class="secondary" type="button" id="corridor-forecast-worksite" data-corridor-action="forecast-worksite">${tr("查看工地", "View worksite")}</button>` : ""}
    ${corridorPlanningFollowupFields(b)}</div>` : "";
  const directions = ["auto", ...Object.keys(corridorDispatchOptions(activeCorridorScenario, corridorRun))];
  const returnTab = corridorView.planner.returnTab;
  const back = returnTab === "report" ? tr("返回战报", "Back to report")
    : returnTab === "strategy" ? tr("返回战略", "Back to strategy") : tr("返回建设", "Back to build");
  const result = (branch, assessment) => {
    const report = branch.reports[assessment - first];
    if (!report) return "—";
    const check = corridorResilienceAssessment(strategy, side, report);
    return `${corridorAssessmentValue("reserve", check)} ${corridorGoalGate(check.met)}`;
  };
  const rows = schedule.map(({year: assessment, choice}, index) => {
    const baseline = corridorDispatchLabel(freightSchedule[index].choice);
    return `<div class="corridor-freight-choice" data-freight-assessment="${assessment}">
      <div class="section-bar"><label for="corridor-schedule-${assessment}">${corridorYearLabel(assessment)} · B</label>
        <button type="button" class="secondary" data-corridor-action="forecast-year" data-corridor-id="${assessment}"
          ${destinations ? 'data-corridor-forecast-jump="destinations"' : ""}
          aria-pressed="${assessment === year}" ${assessment > last ? "disabled" : ""}>${tr("查看货流", "View freight")}</button></div>
      <select id="corridor-schedule-${assessment}" data-freight-schedule-year="${assessment}">
        ${directions.map(id => `<option value="${escape(id)}" ${id === choice ? "selected" : ""}>${corridorDispatchLabel(id)}</option>`).join("")}</select>
      <p class="fine">${tr("A 现有安排", "A · Current")} · ${baseline}</p>
      <div class="corridor-freight-checks"><span data-freight-result="a"><b>A</b> ${result(a, assessment)}</span>
        <span data-freight-result="b"><b>B</b> ${result(b, assessment)}</span></div>
    </div>`;
  }).join("");
  const totals = a.outcome && b.outcome ? `<div class="corridor-strategy-outcome" data-through-year="${last}">
    ${corridorStrategyTable(tr(`${corridorYearLabel(last)}结局`, `${corridorYearLabel(last)} ending`), [
      ["result", tr("推演结局", "Projected result"), ...[a, b].map(({outcome}) => outcome.victory
        ? corridorGoalLabel(outcome.victory) : tr("未获胜", "No victory"))],
      ["closing-budget", tr("本地期末资金", "Final local funds"), ...[a, b].map(({reports}) => budgetPoints(reports.at(-1).closing[side]))],
    ])}</div>` : "";
  return `<section class="corridor-planning-panel" data-freight-schedule-through="${last}">
    <div class="section-bar"><h2 id="corridor-freight-schedule-heading" tabindex="-1">${tr("货运考核发运", "Assessment freight plan")}</h2>
      <button class="secondary" type="button" data-corridor-action="tab" data-corridor-id="${returnTab}">${back}</button></div>
    <p class="fine">${tr("A 保留当前安排。保存后仍可在考核当年调整发运方向。",
      "Plan A keeps current orders. You can revise saved routes in the assessment year.")}</p>
    ${construction}${rows}${corridorForecastYearPicker(displayed, false)}${destinations}${totals ? corridorPlanningPlace(displayed) : ""}${totals}
    ${b.choice.followup ? `<p class="fine">${tr("推演计入第二项工程。保存后，请在下一年确认开工。",
      "The forecast assumes the second project goes ahead. Confirm it next year after saving.")}</p>` : ""}
    ${corridorFreightPlanReady(comparison) ? `<button type="button" class="primary" id="corridor-save-schedule"
      data-corridor-action="apply-planner" data-corridor-id="b">${build ? tr("保存建设和发运计划", "Save construction and freight")
        : tr("保存发运计划", "Save freight plan")}</button>` : ""}
    ${totals ? `<details class="corridor-details" open><summary>${corridorYearLabel(year)} · ${tr("线路交付变化", "Deliveries by route")}</summary>
      ${corridorPlanningRouteChanges(routes) || `<p class="fine">${tr("两案线路交付相同。", "Both plans deliver the same lots by route.")}</p>`}
      </details>` : ""}
    ${last > first && corridorRun.hazardRules ? `<p class="fine" data-hazard-forecast-basis>${corridorHazardForecastBasis()}</p>` : ""}
  </section>`;
}

function corridorProjectOperationsPanel(displayed) {
  const {comparison, left, right, year, routes} = displayed;
  const scenario = activeCorridorScenario;
  const {side} = corridorRun;
  const {id} = comparison.b.choice;
  const project = corridorProject(scenario, id, corridorRun);
  const row = (key, label, value) => [key, label, value(left), value(right)];
  const projectUpkeep = report => corridorTotal(report.ledger, entry =>
    entry.kind === "maintenance" && entry.reference === id && entry.from === side ? entry.points : 0);
  const powerCost = report => corridorTotal(report.ledger, entry =>
    entry.from === side && entry.kind.startsWith("power-") ? entry.points : 0);
  const localBooking = ({booking}) => booking && [booking.buyer, booking.seller].includes(side) ? booking : null;
  const rows = [row("operation", tr("二期状态", "Expansion status"), report => corridorProjectOperationLabel(report.projectStandby === id)),
    row("local-lots", corridorLocalActivityLabel(scenario, side), report => format(corridorLongMeasure(scenario.strategy, side, "trade", report))),
    row("budget", tr("本地期末预算", "Local closing funds"), report => budgetPoints(report.closing[side])),
    row("maintenance", tr("二期维护费", "Expansion maintenance"), report => budgetPoints(projectUpkeep(report)))];
  if (scenario.power?.grids[side]) rows.push(
    row("power-cost", tr("本地供电支出", "Local power spending"), report => budgetPoints(powerCost(report))),
    row("industry-power", tr("产业供电", "Industry supply"), report => format(report.flow.power.grids[side].industry)));
  if ([left, right].some(localBooking)) rows.push(row("booked", tr("本地预约实际使用", "Local booking use"), report => {
    const booking = localBooking(report);
    return booking ? corridorBatches(booking.used) : "—";
  }));
  if (scenario.strategy.checkYears.includes(year)) {
    rows.push(row("assessment", tr("韧性货运考核", "Freight resilience check"), report => {
      const {value, target, met} = corridorResilienceAssessment(scenario.strategy, side, report);
      return `${format(value)} / ${format(target)} · ${corridorGoalGate(met)}`;
    }));
    if (scenario.power?.grids[side]) rows.push(row("power-assessment", tr("供电韧性考核", "Power resilience check"), report => {
      const {industry, target, met} = corridorPowerAssessment(scenario, side, report);
      return `${format(industry)} / ${format(target)} · ${corridorGoalGate(met)}`;
    }));
  }
  const limits = Object.keys(project.limits ?? {}).filter(limit => left.flow.limits[limit] !== right.flow.limits[limit]);
  const changed = routes.length ? `<h3>${tr("货量变化的线路", "Routes affected")}</h3>${corridorPlanningRouteChanges(routes)}${corridorPlanningPlace(displayed)}`
    : `<p class="fine">${tr("两案各线路货量相同。", "Route volumes match in both plans.")}</p>`;
  return `<section class="corridor-planning-panel corridor-project-operations" data-project-operations="${id}">
    <h2 id="corridor-project-operations-heading" tabindex="-1">${tr("二期运营对照", "Expansion operations")}</h2>
    <p class="subhead">${localized(project.label)}</p>
    ${corridorForecastYearPicker(displayed, comparison.last > comparison.first)}
    ${corridorStrategyTable(corridorYearLabel(year), rows)}
    <p class="fine">${tr("待命暂停二期今年提供的运力和经营增益。维护费照付，次年自动恢复运营。",
      "Standby pauses the expansion’s capacity and operating benefits for a year. Maintenance is due and operations resume next year.")}</p>
    ${limits.length ? `<details class="corridor-details"><summary>${tr("能力上限变化", "Capacity changes")}</summary>
      ${limits.map(limit => `<div class="corridor-limit" data-operation-limit="${limit}"><span>${localized(scenario.limits[limit])}</span>
        <strong>${format(left.flow.limits[limit])} → ${format(right.flow.limits[limit])}</strong></div>`).join("")}</details>` : ""}
    ${changed}
    ${corridorRun.hazardRules ? `<p class="fine" data-hazard-forecast-basis>${corridorHazardForecastBasis()}</p>` : ""}
  </section>`;
}

function corridorFeederOperationsDock({comparison, year, left, right}) {
  const {b} = comparison;
  const id = b.choice.offer?.id ?? corridorRun.draft.feederPause.id;
  const {limit} = activeCorridorScenario.cooperation.connections[id];
  const used = report => `${format(report.flow.used[limit])} / ${format(report.flow.limits[limit])}`;
  const overview = corridorDockOverview(corridorYearLabel(year), `${used(left)} → ${used(right)}`, {review: "feeder"});
  const reason = corridorPlanningAction(b);
  const withdraw = b.choice.type === "withdraw-feeder-pause";
  return `${overview}<div class="dock-turn" id="corridor-turn-description"><strong>${corridorYearLabel(year)}</strong>
    <small>${tr("共用舱位 · 已用／上限", "Shared slots · Used / limit")} ${used(left)} → ${used(right)}</small></div>
    <div class="corridor-opening-actions">${corridorComparisonBackButton(corridorView.planner)}
      ${reason ? "" : `<button class="primary advance-button" type="button" data-corridor-action="apply-planner" data-corridor-id="b">
        ${withdraw ? tr("撤回报价", "Withdraw offer") : tr("安排停航报价", "Schedule pause offer")}</button>`}</div>`;
}

function corridorFeederOperationsPanel(displayed) {
  const scenario = activeCorridorScenario;
  const {comparison, left, right, year, routes} = displayed;
  const {a, b, options, first, last} = comparison;
  const id = b.choice.offer?.id ?? corridorRun.draft.feederPause.id;
  const project = scenario.cooperation.projects[id];
  const connection = scenario.cooperation.connections[id];
  const row = (key, text, value) => [key, text, value(left), value(right)];
  const pause = report => report.cooperation.feederPause?.id === id ? report.cooperation.feederPause : null;
  const rows = [row("sailing", tr("年度开航", "Service"), report =>
    pause(report)?.accepted ? tr("停航", "Paused") : tr("开航", "Running")),
    row("slots", tr("共用舱位 · 已用／上限", "Shared slots · Used / limit"), ({flow}) =>
      `${format(flow.used[connection.limit])} / ${format(flow.limits[connection.limit])}`),
    ...connection.routes.map(route => row(route, localized(scenario.routes[route].label), ({flow}) => corridorBatches(flow.routes[route].lots))),
    ...connection.routes.flatMap(route => {
      const {cargo} = scenario.routes[route];
      const {owner} = scenario.freight[cargo];
      const region = corridorRegionName(owner);
      return [row(owner + "-delivery", `${region} · ${tr("成品交付／订单", "Finished deliveries / orders")}`, ({flow}) => {
        const {delivered, orders} = flow.shipments[cargo];
        return `${format(delivered)} / ${format(orders)}`;
      }), row(owner + "-cash", `${region} · ${tr("期末资金", "Closing funds")}`, report => budgetPoints(report.closing[owner]))];
    }), row("compensation", tr("停航补偿", "Pause compensation"), report => budgetPoints(pause(report)?.paid ?? 0))];
  const quote = pause(b.reports[0]);
  const status = quote?.reason ? corridorReasonText(quote.reason) : tr("合作方预计接受，报价由本年结算确认。",
    "The partner is expected to accept. This year's settlement confirms the offer.");
  return `<section class="corridor-planning-panel" data-feeder-operation="${id}">
    <h2 id="corridor-feeder-operations-heading" tabindex="-1">${tr("支线运营谈判", "Feeder operations negotiation")}</h2>
    <p class="subhead">${localized(project.label)}</p>
    <div class="comparison-selects corridor-joint-controls"><label>${tr("方案 B", "Plan B")}
      <select id="corridor-plan-b">${options.slice(1).map(choice => `<option value="${choice.key}"${choice.key === b.choice.key ? " selected" : ""}>
        ${escape(corridorPlanningLabel(choice))}</option>`).join("")}</select></label></div>
    ${quote ? `<p role="status" class="${quote.accepted ? "fine" : "development-notice"}" data-feeder-verdict="${quote.accepted ? "accepted" : "declined"}">${status}
      ${quote.delta ? ` ${corridorRegionName(quote.partner)} ${tr("预计经营资金变化", "projected operating cash change")} ${corridorSigned(quote.delta[quote.partner])}。` : ""}</p>` : ""}
    ${corridorForecastYearPicker({comparison, year}, last > first)}
    ${corridorStrategyTable(`A ${corridorPlanningLabel(a.choice)} · B ${corridorPlanningLabel(b.choice)}`, rows)}
    <p class="fine">${tr("停航只影响本年航班，双方免付支线运营费，港区扩容继续使用。已有约定的舱位会照常履行。",
      "A pause applies to this year’s sailings. Both regions save feeder operating costs and keep their terminal upgrades. Booked slots are honored.")}</p>
    ${routes.length ? `<h3>${tr("货量变化的线路", "Routes affected")}</h3>${corridorPlanningRouteChanges(routes)}${corridorPlanningPlace(displayed)}` : ""}
  </section>`;
}

function corridorPowerBuildPanel({comparison, left, right, year}) {
  const {side} = corridorRun;
  const scenario = activeCorridorScenario;
  const project = corridorProject(scenario, comparison.b.choice.id, corridorRun);
  const power = [left, right].map(report => report.flow.power.grids[side]);
  const worksite = corridorView.planner.powerOrigin?.tab === "network";
  const cash = ["opening-power-cash", tr("期末资金", "Closing funds"), ...[left, right].map(report => budgetPoints(report.closing[side]))];
  const supply = ["opening-power-industry", worksite ? tr("供电／需求", "Supply / demand") : tr("产业供电／需求", "Industry supply / demand"),
    ...power.map(grid => `${format(grid.industry)} / ${format(grid.industryDemand)}`)];
  const {gate} = scenario.power.grids[side];
  const handling = ["worksite-power-handling", tr("装卸／上限", "Handling / limit"),
    ...[left, right].map(({flow}) => `${format(flow.used[gate])} / ${format(flow.limits[gate])}`)];
  const rows = worksite ? [supply, handling, cash] : [
    ["opening-power-imports", tr("跨区购电", "Imported power"), ...power.map(grid => corridorPowerUnits(grid.imports))], cash,
    ["opening-power-spend", tr("供电支出", "Power spending"), ...power.map(grid => budgetPoints(grid.spend))], supply];
  const projectCost = `${localized(project.label)} · ${budgetPoints(project.cost)}`;
  const title = worksite ? projectCost : tr("A 保留安排 · B 建设备用供电", "A Keep orders · B Build backup power");
  const branches = worksite ? [tr("保留", "Keep"), tr("建设", "Build")] : undefined;
  return `<section class="corridor-planning-panel corridor-opening-power-forecast" data-opening-power-forecast
    ${worksite ? "data-worksite-power-forecast" : ""} aria-labelledby="corridor-opening-power-heading">
    <h2 id="corridor-opening-power-heading" tabindex="-1">${tr(`${corridorYearLabel(year)}供电`, `${corridorYearLabel(year)} power`)}</h2>
    ${corridorStrategyTable(title, rows, false, branches)}
    ${worksite ? "" : `<p class="fine">${localized(project.label)} · ${tr(`造价 ${budgetPoints(project.cost)}`, `Build cost ${budgetPoints(project.cost)}`)}</p>`}
  </section>`;
}

function corridorOpeningInvestmentPanel({comparison, left, right, year}) {
  const scenario = activeCorridorScenario;
  const {side} = corridorRun;
  const {primary, measure, tradeMeasure} = scenario.strategy.roles[side];
  const project = corridorProject(scenario, comparison.b.choice.id, corridorRun);
  const reports = [left, right];
  const rows = [["opening-build-capacity", localized(scenario.limits[primary]), ...reports.map(({flow}) => {
    const used = format(flow.used[primary]);
    const limit = format(flow.limits[primary]);
    return tr(`${used}／${limit}`, `${used} of ${limit}`);
  })]];
  if (measure !== null || tradeMeasure) {
    rows.push(["opening-build-delivery", corridorLocalActivityLabel(scenario, side),
      ...reports.map(report => corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report)))]);
  }
  rows.push(["opening-build-cash", tr("期末预算", "Closing budget"), ...reports.map(report => budgetPoints(report.closing[side]))]);
  const imports = reports.map(({flow}) => flow.power?.grids[side]?.imports);
  if (imports[0] !== imports[1]) rows.push(["opening-build-power", tr("跨区购电", "Imported power"), ...imports.map(corridorPowerUnits)]);
  const start = corridorYearLabel(comparison.first);
  const opens = corridorYearLabel(comparison.b.choice.opens);
  return `<section class="corridor-planning-panel corridor-opening-investment-forecast" aria-labelledby="corridor-opening-investment-heading">
    <h2 id="corridor-opening-investment-heading" tabindex="-1">${localized(project.label)}</h2>
    <p class="subhead">${tr(`造价 ${budgetPoints(project.cost)} · ${start}开工 · ${opens}投运`,
      `${budgetPoints(project.cost)} · Start in ${start} · Opens in ${opens}`)}</p>
    ${corridorStrategyTable(tr(`${corridorYearLabel(year)}预计`, `${corridorYearLabel(year)} forecast`), rows, false,
      [tr("保留安排", "Keep"), tr("建设", "Build")])}
  </section>`;
}

const corridorBookingPlanKey = ({year, offer}) => `${offer.id}/${year}`;

function corridorClosingBookingOptions(choice) {
  const {type, terminalPlanOrigin} = corridorView.planner;
  if (type !== "closing" || choice.type !== "build") return [];
  const scenario = activeCorridorScenario;
  const first = corridorYear(corridorRun);
  if (first >= scenario.years - 1) return [];
  const selected = terminalPlanOrigin && corridorTerminalTradePlan(terminalPlanOrigin.selection.id)?.booking;
  const {limits, relief} = corridorProject(scenario, choice.id, corridorRun);
  const affected = new Set([...Object.keys(limits ?? {}), ...Object.keys(relief ?? {})]);
  return corridorOfferEntries().flatMap(entry => {
    const [id, terms] = entry;
    if (selected ? id !== selected : !corridorRouteLimits(scenario, scenario.routes[terms.route]).some(limit => affected.has(limit))) return [];
    const offer = corridorView.offer?.id === id ? corridorView.offer : corridorInitialOffer(entry);
    const connected = terms.connection ? corridorConnectionOpening(scenario, corridorRun.jointProjects, terms.connection) : 0;
    if (connected === null) return [];
    return Array.from({length: scenario.years - first - 1}, (_, index) => {
      const year = first + index + 1;
      return connected <= year + 1 && corridorBuildBookingPlan(scenario, corridorRun, choice.id, {year, offer});
    }).filter(Boolean);
  });
}

function corridorClosingBookingFields(branch) {
  const {choice, reports, bookingPlanReason} = branch;
  const options = corridorClosingBookingOptions(choice);
  if (!options.length) return "";
  const plan = choice.bookingPlan;
  const multipleRoutes = new Set(options.map(({offer}) => offer.id)).size > 1;
  const scenario = activeCorridorScenario;
  const request = plan && reports.find(({year}) => year === plan.year)?.request;
  const reason = bookingPlanReason ?? request?.reason;
  const note = plan ? tr(`本年安排工程。由你在${corridorYearLabel(plan.year)}确认报价，签约时锁款。`,
    `Order the build now. Review the offer in ${corridorYearLabel(plan.year)}. Funds are held once it is agreed.`)
    : tr("可同时推演工程投运与今后的一次预约。", "Compare the build with a later booking.");
  return `<div class="corridor-planning-year" data-closing-booking>
    <label for="corridor-plan-booking">${tr("未来订舱", "Future booking")}</label>
    <select id="corridor-plan-booking"><option value="">${tr("沿用普通分配", "Use ordinary allocation")}</option>
      ${options.map(({year, offer}) => {
        const quotes = corridorYearLabel(year);
        const service = offer.duration === 1 ? corridorYearLabel(year + 1) : tr(`第 ${year + 1}–${year + offer.duration} 年`, `Years ${year + 1}–${year + offer.duration}`);
        const key = corridorBookingPlanKey({year, offer});
        const route = scenario.agreements[offer.id].route;
        const label = multipleRoutes ? localized(scenario.routes[route].label) + " · " : "";
        return `<option value="${escape(key)}"${plan && corridorBookingPlanKey(plan) === key ? " selected" : ""}>
          ${label}${tr(`${quotes}报价 · ${service}发运`, `Offer in ${quotes} · ship in ${service}`)}</option>`;
      }).join("")}
    </select><small>${note}</small>
    ${reason ? `<small class="development-notice">${escape(corridorReasonText(reason))}</small>`
      : request?.accepted ? `<small>${tr("按推演条件预计签约。", "Expected to be accepted under the forecast conditions.")}</small>` : ""}
  </div>`;
}

function corridorRailResponseTable({comparison, left, right, year}) {
  const crossings = corridorRailCrossingIds();
  if (!crossings.includes(comparison.a.reports[0].hazard?.node)) return "";
  const scenario = activeCorridorScenario;
  const rows = crossings.flatMap(id => {
    const name = localized(scenario.nodes[id].label);
    const loads = [left, right].map(({flow}) => corridorRailCrossingLoad(scenario, flow, id));
    return [
      [id + "-occupancy", `${name} · ${tr("已用／上限", "Used / limit")}`,
        ...loads.map(({used, capacity}) => `${format(used)} / ${format(capacity)}`)],
      [id + "-directions", tr("东向／西向", "East / west"),
        ...loads.map(({east, west}) => `${format(east)} / ${format(west)}`)],
      [id + "-spare", tr("可用余量", "Spare capacity"), ...loads.map(({spare}) => format(spare))],
    ];
  });
  return `<section data-rail-response-year="${year}">
    ${corridorStrategyTable(`${corridorYearLabel(year)} · ${tr("南北铁路口岸（批）", "Two rail crossings (lots)")}`, rows)}
  </section>`;
}

function corridorTerminalPlanImpact({left, right, year}, origin) {
  const node = origin.selection.id;
  const scenario = activeCorridorScenario;
  const site = corridorTerminalSites[node];
  if (!site?.tradePlanning) return "";
  const {stages, stageLabels, freightOwners, tradePlanning} = site;
  const reports = [left, right];
  const row = (id, label, measure) => [id, label, ...reports.map(measure)];
  const stagesUsed = [...stages, ...tradePlanning.downstream].map(id =>
    row(id, localized(stageLabels?.[id] ?? scenario.limits[id]),
      ({flow}) => `${format(flow.used[id])} / ${format(flow.limits[id])}`));
  const byPort = reports.map(({flow}) => corridorFacilityRoutes(flow, scenario.nodes[node].limit));
  const shares = byPort.map(routes => corridorTerminalCargoLots(scenario, routes, freightOwners));
  const origins = freightOwners.map(side => [`port-${side}`, corridorRegionName(side),
    ...shares.map(lots => corridorBatches(lots.get(side)))]);
  const routes = [...new Set(byPort.flatMap(rows => rows.map(({id}) => id)))];
  const lane = id => `<button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${id}"
    aria-pressed="${corridorView.selection?.id === id}">${localized(scenario.routes[id].label)}</button>`;
  const deliveries = freightOwners.flatMap(side => [
    row(`total-${side}`, `${corridorRegionName(side)} · ${tr("总交付", "Total deliveries")}`,
      report => corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report))),
    row(`funds-${side}`, `${corridorRegionName(side)} · ${tr("期末资金", "Closing funds")}`,
      ({closing}) => budgetPoints(closing[side])),
  ]);
  return `<section data-terminal-plan="${node}" data-terminal-plan-year="${year}">
    ${corridorStrategyTable(`${corridorYearLabel(year)} · ${tr("已用运力／上限（批）", "Capacity used / available (lots)")}`, stagesUsed)}
    ${corridorStrategyTable(tr("按货源统计的港区货量", "Terminal freight by origin"), origins)}
    <details class="corridor-details"${routes.includes(corridorView.selection?.id) ? " open" : ""}>
      <summary>${tr("查看线路和地区账目", "Review routes and regional accounts")}</summary>
      ${routes.length ? corridorStrategyTable(tr("按线路分配", "Terminal route allocation"),
        routes.map(id => row(id, lane(id), ({flow}) => corridorBatches(corridorFlowRoutes(flow)[id]?.lots ?? 0)))) : ""}
      ${corridorStrategyTable(tr("地区交付与资金", "Regional deliveries and funds"), deliveries)}</details>
  </section>`;
}

function corridorPlanningPanel(displayed) {
  if (corridorView.planner.powerBuild) return corridorPowerBuildPanel(displayed);
  if (corridorView.planner.openingInvestment) return corridorOpeningInvestmentPanel(displayed);
  if (corridorView.planner.type === "cash") return corridorCashPlannerPanel(displayed);
  if (corridorView.planner.type === "project-operations") return corridorProjectOperationsPanel(displayed);
  if (corridorView.planner.type === "feeder-operations") return corridorFeederOperationsPanel(displayed);
  if (corridorView.planner.type === "expansion") return corridorExpansionPlanningPanel(displayed);
  if (corridorView.planner.type === "freight-schedule") return corridorFreightSchedulePanel(displayed);
  if (corridorView.planner.type === "transit-response") return corridorTransitResponsePanel(displayed);
  const {comparison, routes, capacities, budgets, left, right} = displayed;
  const local = corridorView.planner.local;
  const product = local?.product;
  const freight = product && activeCorridorScenario.freight[product];
  const watch = corridorView.planner.reserveWatch ? corridorView.planner.warehouse : null;
  const options = local ? comparison.options.filter(({key}) => key === "current" || local.keys.includes(key))
    : watch ? comparison.options.filter(({key, stock}) => key === "current" || stock?.warehouse === watch) : comparison.options;
  const localChoiceLabels = {production: tr("产线与来料工程", "Production projects"), capacity: tr("通道与费率", "Capacity & rates"),
    dispatch: tr("发运方向", "Dispatch"), sourcing: tr("采购与储备", "Sourcing & reserves")};
  const localContext = local && `<section class="corridor-local-plan-context">
    <p class="subhead">${local.fallback ? tr("本年预计", "Current projection") + " · " : ""}${corridorYearLabel(local.report.year)}
      · ${freight ? localized(freight.label) : corridorRegionName(corridorRun.side)}
      · ${freight ? tr(`交付 ${local.report.flow.shipments[product].delivered}/${local.report.flow.shipments[product].orders} 批`,
        `${local.report.flow.shipments[product].delivered}/${local.report.flow.shipments[product].orders} lots delivered`)
        : corridorBatches(corridorLongMeasure(activeCorridorScenario.strategy, corridorRun.side, "trade", local.report))}</p>
    ${local.shortage ? `<p class="fine" data-local-plan-shortage>
      ${corridorProductionShortageText(activeCorridorScenario.industry.recipes[product], local.shortage.missing)}</p>` : ""}
    ${corridorBuildReviewPanel(local)}
    <div class="inline-actions corridor-local-presets" aria-label="${tr("选择对比方向", "Choose a type of change")}">
      ${Object.entries(local.groups).filter(([, keys]) => keys.length).map(([id, keys]) =>
        `<button class="secondary" type="button" data-corridor-action="local-plan-preset" data-corridor-id="${id}"
          aria-pressed="${keys.includes(comparison.b.choice.key)}">${localChoiceLabels[id]}</button>`).join("")}</div>
    ${local.full.length ? `<details class="corridor-details"><summary>${local.fallback
      ? tr("本年预计满载的环节", "Capacity expected to fill this year")
      : tr("上年这些环节没有余量", "No spare capacity at these stages last year")}</summary>
      ${local.full.map((id) => `<div class="corridor-limit"><span>${localized(activeCorridorScenario.limits[id])}</span>
        <strong>${local.report.flow.used[id]} / ${local.report.flow.limits[id]}</strong></div>`).join("")}</details>` : ""}
  </section>`;
  const returningToGuide = corridorView.planner.returnTab === "guide";
  const route = corridorView.planner.route;
  const routeDispatch = route && [comparison.a, comparison.b].some(({choice}) => choice.type === "dispatch");
  const strategy = corridorView.planner.type === "strategy";
  const hazard = corridorView.planner.type === "hazard";
  const warning = hazard && comparison.a.reports[0].hazard?.stage === "warning";
  const bookingAdjustment = corridorView.planner.type === "booking-adjustment";
  const hazardSupply = hazard && !warning && left.hazard && left.hazard.owner !== corridorRun.side;
  const restoredSupply = hazardSupply && comparison.a.reports[0].hazard?.stage === "restored";
  const hazardDraw = hazard && [comparison.a.choice, comparison.b.choice].some(({stock}) => corridorStockDrawChoices.includes(stock?.choice));
  const assessment = corridorView.planner.type === "assessment";
  const closing = corridorView.planner.type === "closing";
  const preparation = comparison.preparation;
  const marketPreparation = comparison.marketPreparation;
  const powerPreparation = comparison.powerPreparation;
  const power = corridorView.planner.type === "power";
  const orders = corridorView.planner.type === "orders";
  const {orderWindow} = comparison;
  const {orderOrigin, terminalPlanOrigin} = corridorView.planner;
  const onePlan = (preparation || marketPreparation || orders || closing) && options.length === 1;
  const booking = Boolean(comparison.bookingReview);
  const bookingRenewal = comparison.bookingReview?.renewal && !comparison.feederChoice;
  const bookingEnding = comparison.bookingReview?.ending;
  const supply = Boolean(comparison.supply);
  const supplyRenewal = comparison.supply?.renewal;
  const competingSupply = Boolean(comparison.supply?.otherSupplier);
  const byProject = (branch) => competingSupply ? options.filter(({type, id}) => type === "joint" && id === branch.choice.id) : options;
  const localPaths = corridorFirstProjectsCompared(comparison);
  const sourcing = corridorView.planner.type === "source";
  const sourcingPanel = corridorPlanningSourcing(displayed, localPaths ? activeCorridorScenario.strategy.roles[corridorRun.side].measure : undefined, sourcing);
  const phased = comparison.pathPhases?.extended;
  const expansionDates = localPaths ? comparison.pathPhases?.dates : null;
  const pathFreight = localPaths ? [left, right].map(report => corridorFreightPaid(report, corridorRun.side)) : null;
  const balances = comparison.feederChoice ? corridorFeederBalances(activeCorridorScenario.cooperation.projects[comparison.feederChoice.connection].partners,
    comparison.a.reports.at(-1), comparison.b.reports.at(-1))
    : local?.fallback ? corridorFeederBalances([corridorRun.side, local.fallback.partner], left, right) : "";
  const method = `<p class="fine">${phased
    ? activeCorridorScenario.id === mainCorridorScenarioId
      ? tr("两案沿用同一市场日历。采用后安排一期并保存二期和研究计划，届时按预算和前置条件确认。",
        "Both plans share the same market calendar. Applying schedules phase one and saves the follow-up plan. Confirm later work when funds and prerequisites allow.")
      : tr("两案沿用同一市场日历。采用后安排一期，后续工程和研究在相应年份确认。",
        "Both plans share the same market calendar. Applying schedules phase one. Confirm later projects and research in their respective years.")
    : preparation ? tr("按同一市场日历试算本年开工和下一次考核。采用方案会保存本年工程。",
      "Compare this year’s builds through the next assessment on the same market calendar. Applying a plan schedules the build this year.")
    : powerPreparation ? tr("两案沿用同一市场与事件日历。采用方案会保存本年工程、提案或供电安排。",
      "Both plans use the same market and event calendar. Applying a plan saves this year’s build, proposal or power preference.")
    : closing && comparison.b.choice.followup ? tr("两案从相同的已结算年份开始。采用方案会安排首项工程，第二项留到下一年确认。",
      "Both plans start from the same settled years. Apply the plan to order the first project. Confirm the second next year.")
    : closing ? tr("两案从相同的已结算年份开始。采用方案会保存本年所选安排，后续经营仍由你决定。",
      "Both plans start from the same settled years. Apply a plan to save this year’s choice. Future decisions stay in your hands.")
    : assessment ? tr("每案试算一项调整对本年货运、供电和预算的影响。各案均保留其他已安排指令。",
      "Each plan tests one change to this year’s freight, power and budget. Both keep your other orders.")
    : hazardDraw ? tr("两案经历同一场灾害。当年优先领用时，该仓暂停补库。",
      "Both plans face the same disaster. A priority draw pauses replenishment for this warehouse for the year.")
    : restoredSupply ? tr("两案采用相同的恢复进度。对照不同采购顺序下的到货、交付和期末预算。",
      "Both plans use the same recovery schedule. Compare arrivals, finished deliveries and closing budgets under each sourcing policy.")
    : warning ? comparison.options.some(({type}) => type === "source")
      ? tr("本年可安排加固和调整采购。新的采购优先顺序持续到你再次更改。",
        "Schedule hardening and change sourcing this year. The new sourcing preference stays in effect until you change it.")
      : tr("加固和报价在预警年安排。预约由对方评估，登陆年按实际使用的舱位付费。",
        "Order hardening and submit offers during the watch. The other party reviews the offer, and payment covers slots used at landfall.")
    : hazardSupply ? tr("两案经历同一次灾害。采购优先顺序持续到你再次更改。", "Both plans face the same disaster. Your sourcing preference stays in effect until you change it.")
    : hazard ? tr("两案经历同一次灾害。比较交付、期末预算和恢复时间。",
      "Both plans face the same disaster. Compare deliveries, closing budgets and recovery time.")
    : competingSupply ? tr("A 和 B 各提交一家供应商的报价。选年份比较供货和预算。采用方案后，签约和付款在本年结算确认。",
      "Each plan submits an offer to one supplier. Compare deliveries and budgets by year. This year’s settlement confirms acceptance and funding.")
    : supplyRenewal ? tr("A 让现有协议到期。B 按当前分摊续签。选择年份查看到货、溢价和两地期末预算。",
      "A lets the current term expire. B renews with the proposed split. Select a year to compare input deliveries, premiums and both budgets.")
    : supply ? tr("A 保留本年安排。B 按当前出资提案。后续市场一致，各地区仍按每案结果继续安排投资和货流。",
      "A keeps current orders. B proposes the selected funding. Both use the same market calendar, with regions responding to each plan as it settles.")
    : local ? tr("两案沿用同一市场日历与本年其他安排。后续订单评审与其他地区根据各案履约结果响应。",
    "Both plans keep the same market calendar and your other orders. Later reviews and other regions respond to each plan’s results.") :
    tr("两案采用同一份订单与事件日历，其他地区照常响应。试算只改变本年所选安排，后续年份不替你追加指令。",
      "Both plans use the same demand and events. Other regions respond as usual. The preview changes the selected order this year and adds no new orders for you in later years.")}</p>`;
  const timing = preparation ? `${corridorPreparationControls(preparation, onePlan)}${corridorForecastYearPicker(displayed)}${corridorStrategyYear(displayed)}`
    : powerPreparation ? corridorForecastYearPicker(displayed) + corridorPowerPreparationTable(displayed)
    : assessment ? corridorStrategyYear(displayed)
    : closing || bookingAdjustment ? `${corridorStrategyOutcome(displayed, true)}
      ${closing ? corridorUrumqiTradeComparison(displayed) + corridorClosingTradeBreakdown(displayed) : ""}${corridorForecastTimeline(displayed)}${corridorStrategyYear(displayed)}`
    : comparison.feederChoice ? corridorForecastYearPicker(displayed) + corridorFeederPlanImpact(displayed) + corridorForecastTimeline(displayed)
    : bookingEnding ? corridorForecastTimeline(displayed) + corridorStrategyYear(displayed)
    : strategy ? `${corridorStrategyOutcome(displayed)}${corridorForecastYearPicker(displayed)}${corridorStrategyYear(displayed)}
    ${comparison.last > comparison.opening ? `<details class="corridor-details"><summary>${tr("逐年交付和预算差值", "Year-by-year freight and budget differences")}</summary>
      ${corridorForecastTimeline(displayed)}</details>` : ""}` : supply ? corridorForecastYearPicker(displayed) + corridorSupplyPlanImpact(displayed)
    : `${phased ? corridorPathTurningYears(displayed) + corridorStrategyOutcome(displayed) : ""}${corridorForecastTimeline(displayed)}
      ${phased && activeCorridorScenario.strategy.checkYears.includes(displayed.year) ? corridorStrategyYear(displayed) : ""}`;
  const rows = corridorPlanningRouteChanges(routes);
  return `<section class="corridor-planning-panel"${comparison.feederChoice ? " data-feeder-comparison" : ""}${preparation ? ` data-preparation-forecast="${preparation.year}"`
    : powerPreparation ? ` data-power-preparation-forecast="${powerPreparation[0]}"`
      : closing ? ` data-closing-forecast="${comparison.last}"` : watch ? ` data-reserve-forecast="${watch}"` : ""}>
    <div class="section-bar"><h2${local ? ' id="corridor-local-plan-heading" tabindex="-1"' : booking ? ' id="corridor-booking-review-heading" tabindex="-1"'
      : supply ? ' id="corridor-supply-plan-heading" tabindex="-1"' : preparation ? ' id="corridor-preparation-heading" tabindex="-1"'
        : marketPreparation ? ' id="corridor-market-preparation-heading" tabindex="-1"'
        : powerPreparation ? ' id="corridor-grid-preparation-heading" tabindex="-1"'
          : power ? ' id="corridor-power-plan-heading" tabindex="-1"'
          : hazard ? ' id="corridor-hazard-plan-heading" tabindex="-1"' : orders ? ' id="corridor-order-response-heading" tabindex="-1"'
            : bookingAdjustment ? ' id="corridor-booking-adjustment-heading" tabindex="-1"'
              : closing ? ' id="corridor-closing-heading" tabindex="-1"' : sourcing ? ' id="corridor-sourcing-heading" tabindex="-1"' : ""}>${comparison.feederChoice
      ? corridorView.planner.showFeederOverview ? tr("支线试算", "Feeder forecast") : tr("支线运力方案", "Feeder plans")
      : bookingEnding ? tr("预约与战役结局", "Booking and campaign ending")
      : bookingRenewal ? tr("到期还是续订", "Let it expire or renew")
      : booking ? tr("预约与订单评审", "Booking and order review")
      : bookingAdjustment ? tr("两年期预约调整", "Adjust the two-year booking")
      : competingSupply ? tr("供货商对比", "Compare suppliers")
      : supplyRenewal ? tr("续签还是到期", "Renew or let expire") : supply ? tr("供货协议对照", "Compare supply agreement")
      : marketPreparation ? tr("为下个市场做准备", "Prepare for the next market")
      : displayed.finalServices?.length ? tr("末期订单履约", "Fulfil final orders")
      : closing ? tr("终局方案对比", "Compare endings")
      : orderWindow && comparison.first < orderWindow.last ? tr("订单评审准备", "Prepare for order review")
      : onePlan ? tr("考核预计", "Assessment forecast")
      : preparation ? tr("考核前开工对比", "Builds before assessment")
      : powerPreparation ? tr("供电考核方案", "Power assessment plans")
      : power ? tr("供电方案对比", "Compare power plans")
      : assessment ? tr("考核年应对对比", "Compare assessment responses")
      : warning ? tr("台风登陆前安排", "Prepare for landfall") : restoredSupply ? tr("恢复后的采购", "Sourcing after recovery")
      : hazardSupply ? tr("灾害期间的供货方案", "Supply during the disruption") : hazard ? tr("灾害应对方案", "Disaster response plans")
      : orders ? tr("订单评审前的应对", "Options before order review")
      : watch ? tr("来料收紧前的储备", "Reserves before supply tightens")
      : phased ? tr("发展路线对比", "Compare development plans") : localPaths ? tr("首项工程对比", "Compare first projects")
      : local?.fallback ? tr("支线替代方案", "Feeder alternatives") : local ? tr("本地经营方案", "Local operating plans")
      : sourcing ? tr("采购方案对比", "Compare sourcing")
      : routeDispatch ? tr("线路发运对比", "Compare route dispatch") : route ? tr("线路投资对比", "Compare route investments")
      : strategy ? tr("战略方案对比", "Compare strategies") : activeCorridorScenario.dispatch ? tr("方案对比", "Compare plans") : tr("投资对比", "Compare investments")}</h2>
      ${comparison.feederChoice ? `<div class="corridor-feeder-header-actions">
        <button type="button" class="secondary" id="corridor-feeder-overview-toggle" data-corridor-action="feeder-overview"
          aria-label="${corridorView.planner.showFeederOverview ? tr("查看两案明细", "Show A/B details") : tr("查看四案总览", "Show all four plans")}">${corridorView.planner.showFeederOverview
            ? tr("明细", "A/B") : tr("四案总览", "All plans")}</button>${corridorFeederTermsToggle()}</div>`
        : local || orderOrigin ? "" : `<button type="button"
        class="secondary${sourcing ? " corridor-sourcing-panel-back" : ""}" data-corridor-action="tab" data-corridor-id="${corridorView.planner.returnTab}">
        ${terminalPlanOrigin && hazard ? tr("返回口岸", "Back to crossing")
          : terminalPlanOrigin?.selection?.id === "urumqi" ? tr("返回陆港", "Back to dry port")
          : terminalPlanOrigin ? tr("返回港区", "Back to terminal")
          : booking || supply ? tr("返回报价", "Back to offer") : route ? tr("返回线路", "Back to route") : strategy ? tr("返回战略", "Back to strategy")
          : corridorView.planner.sourceOrigin ? tr("返回港区", "Back to terminal")
          : marketPreparation && corridorView.planner.returnTab === "market" ? tr("返回市场日历", "Back to calendar")
          : bookingAdjustment && corridorView.planner.returnTab === "booking" ? tr("返回预约", "Back to bookings")
          : (closing || bookingAdjustment) && corridorView.planner.returnTab === "report" ? tr("返回战报", "Back to report")
          : returningToGuide ? tr("返回引导", "Back to guide") : corridorView.planner.budgetOrigin ? tr("返回收支", "Back to cash flow")
            : corridorView.planner.returnTab === "power" ? tr("返回电网", "Back to power map")
            : powerPreparation && corridorView.planner.returnTab !== "plan" ? tr("返回本年", "Return to turn")
            : tr("返回建设", "Back to build")}</button>`}</div>
    ${closing ? corridorGoalReviewForecast(comparison) : ""}
    ${localContext || ""}
    ${marketPreparation ? corridorMarketPreparationSummary(comparison) : ""}
    ${sourcing ? sourcingPanel : ""}
    ${booking ? corridorBookingPlanChoices(comparison) : onePlan ? "" : `<div class="corridor-planning-choices">
      ${corridorPlanningOptionBlock(comparison.a, byProject(comparison.a), "a", localPaths, (supply && !competingSupply) || marketPreparation,
        expansionDates?.a, corridorSelectedOpeningPlan(comparison, "a"))}
      ${corridorPlanningOptionBlock(comparison.b, byProject(comparison.b), "b", localPaths, supply && !competingSupply,
        expansionDates?.b, corridorSelectedOpeningPlan(comparison, "b"))}</div>`}
    ${hazard ? corridorPlanningRestart(displayed) : ""}
    ${warning ? corridorLandfallPreparations(comparison) : ""}
    ${bookingAdjustment ? corridorPlanningBookingAdjustment(displayed) : ""}
    ${watch ? `<p class="fine">${tr("先履行本年订单，再用剩余运力和预算补库。到货下年可用。",
      "This year’s orders take priority. Replenish with spare freight and budget for use next year.")}</p>` : ""}
    ${route ? corridorPlanningPlace(displayed) : ""}
    ${onePlan && preparation ? `<p class="fine">${tr("现有安排推演至考核年。本年没有可追加且能及时投运的工程。",
      "Current orders are projected through the assessment. Additional works cannot open in time.")}</p>` : ""}
    ${strategy || phased || assessment || powerPreparation || closing || hazard || (supplyRenewal && !competingSupply) || (preparation && !onePlan) ? method : ""}
    ${corridorRun.hazardRules && comparison.last > comparison.first
      ? `<p class="fine" data-hazard-forecast-basis>${corridorHazardForecastBasis()}</p>` : ""}
    ${bookingEnding ? corridorStrategyOutcome(displayed, true) : ""}
    ${bookingRenewal || bookingEnding && !comparison.feederChoice ? corridorBookingYearResult(displayed) : ""}
    ${booking && !comparison.feederChoice ? corridorBookingPlanReview(displayed) : ""}
    ${orderWindow ? corridorForecastYearPicker(displayed) : ""}
    ${orders ? corridorOrderPlanReview(displayed) : ""}
    ${orderWindow && comparison.last === activeCorridorScenario.years ? corridorStrategyOutcome(displayed, true) : ""}
    ${displayed.finalServices?.length ? corridorClosingServiceComparison(displayed) : ""}
    ${orderWindow || displayed.finalServices?.length ? corridorOrderPlanCapacityPanel(displayed) : ""}
    ${orderWindow ? "" : timing}
    ${hazard ? corridorRailResponseTable(displayed)
      : terminalPlanOrigin ? corridorTerminalPlanImpact(displayed, terminalPlanOrigin) : ""}
    ${pathFreight && pathFreight[0] !== pathFreight[1] ? `<div class="corridor-limit" data-path-freight-paid>
      <span>${corridorYearLabel(left.year)} · ${tr("外付运费", "Freight paid")}</span>
      <strong>${budgetPoints(pathFreight[0])} → ${budgetPoints(pathFreight[1])}</strong></div>` : ""}
    ${corridorPathRelief(displayed)}
    ${balances}${comparison.feederChoice ? corridorBookingPlanReview(displayed) : ""}
    ${!booking && !orders && activeCorridorScenario.contractMarkets ? corridorContractPlanPreview(displayed) : ""}
    ${route ? "" : corridorPlanningPlace(displayed)}
    ${sourcing ? "" : sourcingPanel}
    ${corridorPlanningPower(displayed)}
    ${corridorPlanningStock(displayed)}
    ${onePlan ? "" : `<details class="corridor-details" open><summary${phased ? ' id="corridor-path-route-year"' : ""}>
      ${phased ? corridorYearLabel(displayed.year) + " · " : ""}${tr("线路交付变化", "Deliveries by route")}</summary>
      ${rows || `<p class="fine">${tr("本年线路交付量相同。", "Route deliveries are equal this year.")}</p>`}</details>
    <details class="corridor-details"><summary>${tr("各地期末预算", "Regional closing budgets")}</summary>
      <table class="compare-table corridor-table"><thead><tr><th>${tr("地区", "Region")}</th><th>A</th><th>B</th><th>B − A</th></tr></thead>
      <tbody>${budgets.map(({id, a, b}) => `<tr><th scope="row">${corridorRegionName(id)}</th><td>${format(a)}</td><td>${format(b)}</td><td>${signedIndex(b - a)}</td></tr>`).join("")}</tbody></table></details>
    <details class="corridor-details"><summary>${tr("各环节使用量与上限", "Capacity use and limits")}</summary>
      ${capacities.length ? capacities.map(({id, a, b, usedA, usedB}) => `<div class="corridor-limit"><span>${localized(activeCorridorScenario.limits[id])}</span>
        <strong>${format(usedA)} / ${format(a)} → ${format(usedB)} / ${format(b)}</strong></div>`).join("") :
      `<p class="fine">${tr("本年各环节的使用量与上限相同。", "Capacity and usage are equal this year.")}</p>`}</details>`}
    ${booking ? `<p class="fine">${tr("两案沿用同一市场日历和本年其余安排，其他地区按各自经营结果继续决策。",
      "Both plans keep the same market calendar and your other orders. Other regions respond to the results in each plan.")}</p>`
      : strategy || phased || assessment || preparation || marketPreparation || powerPreparation || closing ? "" : method}
  </section>`;
}
