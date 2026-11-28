let corridorPlanningCache;

function corridorLocalPlans(scenario, run, product, report, options) {
  const item = scenario.freight[product];
  if (product ? !item || item.owner !== run.side || item.buyer :
    Object.values(scenario.freight).some(({owner, buyer}) => owner === run.side && !buyer)) return null;
  const hub = scenario.strategy.roles[run.side].primary;
  const routes = Object.entries(scenario.routes).filter(([, route]) => item ? route.cargo === product :
    corridorRouteLimits(scenario, route).includes(hub));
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
  const groups = {production: [], capacity: [], dispatch: []};
  const dispatch = scenario.dispatch?.[run.side];
  const rank = (a, b) => b.priority - a.priority || a.opens - b.opens || a.cost - b.cost || corridorTie(a.key, b.key);
  for (const choice of options) {
    const {key, id, type, opens} = choice;
    if (type === "dispatch" && dispatch?.cargo === product && id !== (run.draft.dispatch ?? "auto")) {
      groups.dispatch.push({key});
    }
    if (type !== "build" && type !== "joint") continue;
    if (type === "build" ? id === run.draft.project : id === run.draft.joint?.id && choice.offer.contribution === run.draft.joint.contribution) continue;
    const project = type === "build" ? scenario.projects[id] : scenario.cooperation.projects[id];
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
    capacity: groups.capacity.sort(rank).map(({key}) => key), dispatch: groups.dispatch.map(({key}) => key)}, full: [...full]};
}

function startCorridorPlanner(type, {corridorProduct: product, corridorInput: input, corridorWarehouse: warehouse,
  corridorOption: routeOption} = {}) {
  const available = corridorPlanOptions(activeCorridorScenario, corridorRun, type);
  const report = type === "local" && corridorLocalDecisionOrigin();
  const local = report && corridorLocalPlans(activeCorridorScenario, corridorRun, product ?? "", report, available);
  const keys = local && Object.values(local.groups).flat();
  if (type === "local" && !keys?.length) return false;
  if (local) Object.assign(local, {product: product ?? "", report, keys,
    origin: {year: corridorView.year, layer: corridorView.layer, selection: corridorView.selection, scroll: $("#inspector").scrollTop}});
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
  const supplier = (input !== undefined ? sources.find((option) => option.source.choice === "local") : null)
    ?? sources.find((option) => !["auto", "local"].includes(option.source.choice))
    ?? sources.find((option) => option.source.choice === "local") ?? sources[0];
  const power = type === "power" && activeCorridorScenario.power?.grids[corridorRun.side]
    ? available.find((option) => option.type === "power" && option.id ===
      ((corridorRun.powerPlan ?? activeCorridorScenario.power.grids[corridorRun.side].plan) === "regional" ? "local" : "regional")) : null;
  const stock = type === "stock" ? available.find((option) => option.stock?.warehouse === warehouse
    && option.stock.choice === (corridorRun.stockPlans[warehouse] === "buffer" ? "standby" : "buffer")) : null;
  const projects = type === "paths" ? activeCorridorScenario.developmentPaths?.[corridorRun.side].map(({projects}) => projects[0])
    : type === "guide" ? activeCorridorScenario.regions[corridorRun.side].first : null;
  const builds = projects?.map((id) => available.find((option) => option.type === "build" && option.id === id)?.key);
  const strategy = type === "strategy";
  const alternative = local ? keys[0] : route ? routeOption : stock?.key ?? power?.key ?? supplier?.key
    ?? (preferred ? "build/" + preferred : available[1]?.key ?? "current");
  const budgetOrigin = corridorView.tab === "budget" ? corridorBudgetOrigin() : null;
  corridorView.planner = {a: "current", b: alternative,
    year: type === "guide" || dispatch ? corridorYear(corridorRun) : null, map: "delta", type, warehouse, route, local,
    budgetOrigin, returnTab: budgetOrigin ? "budget" : route ? "network" : strategy ? "strategy" : corridorView.tab === "guide" ? "guide" : "plan"};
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
  corridorView.selection = corridorPlannerRouteSelection();
  return true;
}

async function startCorridorBookingReview(offer, active, expansionOffer) {
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  if (!corridorBookingReviewWindow(scenario, run, offer)) return;
  cancelCorridorForecast();
  const controller = new AbortController();
  const {signal} = controller;
  const cache = {run, scenario, mode: "booking", result: null, controller};
  corridorPlanningCache = cache;
  try {
    const result = await runCorridorForecast({scenario, run, bookingOffer: offer, expansionOffer}, signal,
      () => corridorBookingReviewForecast(scenario, run, offer, expansionOffer));
    if (signal.aborted || cache !== corridorPlanningCache || !active()) return;
    if (!result) throw new Error("Booking review forecast unavailable");
    cache.result = result;
    [cache.a, cache.b] = result.options.map(({key}) => key);
    Object.assign(corridorView, {tab: "planner", selection: null, year: null, notice: null,
      planner: {a: cache.a, b: cache.b, type: cache.mode, year: result.feederChoice?.opens ?? result.bookingReview.years[0],
        map: "delta", returnTab: "booking"}});
    renderCorridor();
    $("#corridor-booking-review-heading")?.focus({preventScroll: true});
  } finally {
    cache.controller = null;
  }
}

function corridorPlanningSnapshot() {
  const planner = corridorView.planner;
  if (corridorView.tab !== "planner" || !planner || corridorFinished(corridorRun, activeCorridorScenario)) return null;
  const {a, b, type: mode, followup} = planner;
  const scenario = activeCorridorScenario;
  if (corridorPlanningCache?.run !== corridorRun || corridorPlanningCache.scenario !== scenario ||
      corridorPlanningCache.a !== a || corridorPlanningCache.b !== b || corridorPlanningCache.mode !== mode ||
      corridorPlanningCache.followup !== followup) {
    cancelCorridorForecast();
    if (mode === "booking") return null;
    corridorPlanningCache = {run: corridorRun, scenario, a, b, mode, followup,
      result: compareCorridorPlans(scenario, corridorRun, a, b, false, mode, followup),
      controller: null, failed: false};
  }
  const comparison = corridorPlanningCache.result;
  if (!comparison) return null;
  const year = Math.max(comparison.first, Math.min(planner.year ?? comparison.last, comparison.last));
  const left = comparison.a.reports[year - comparison.first];
  const right = comparison.b.reports[year - comparison.first];
  return {year, comparison, left, right, ...corridorPlanDifferences(left, right)};
}

function updateCorridorPlanner(control, value) {
  const state = corridorView.planner;
  const displayed = corridorPlanningSnapshot();
  if (!state || !displayed || corridorBusy) return;
  if (control === "corridor-plan-map") {
    if (!["delta", "a", "b"].includes(value)) return;
    state.map = value;
  } else if (control === "corridor-plan-year") {
    const year = Number(value);
    if (!Number.isInteger(year) || year < displayed.comparison.first || year > displayed.comparison.last) return;
    state.year = year;
    corridorView.selection = corridorPlannerRouteSelection();
  } else if (control === "corridor-plan-followup") {
    if (!state.local || (value && !displayed.comparison.b.followups?.includes(value))) return;
    state.followup = value || undefined;
    state.year = null;
    corridorView.selection = corridorPlannerRouteSelection();
  } else {
    if (!displayed.comparison.options.some(({key}) => key === value)) return;
    if (state.local && value !== "current" && !state.local.keys.includes(value)) return;
    if (control === "corridor-plan-a") state.a = value;
    else {
      if (state.b !== value) state.followup = undefined;
      state.b = value;
    }
    state.year = null;
    corridorView.selection = corridorPlannerRouteSelection();
  }
  renderCorridor({keepScroll: true});
  (document.getElementById(control) ?? $(".corridor-forecast [aria-pressed='true']"))?.focus({preventScroll: true});
}

function cancelCorridorForecast() {
  const controller = corridorPlanningCache?.controller;
  if (!controller) return;
  corridorPlanningCache.controller = null;
  controller.abort();
}

async function extendCorridorForecast() {
  const displayed = corridorPlanningSnapshot();
  const cache = corridorPlanningCache;
  if (!displayed || cache.controller || displayed.comparison.extendedLast <= displayed.comparison.last) return;
  const controller = new AbortController();
  const {signal} = controller;
  const {scenario, run, a, b, mode, followup} = cache;
  const inputs = {scenario, run, a, b, mode, followup};
  const current = () => !signal.aborted && state.mode === "corridor" && corridorView.tab === "planner"
    && corridorRun === cache.run && cache === corridorPlanningCache;
  const buttonFocused = document.activeElement?.id === "corridor-extend-forecast";
  cache.controller = controller;
  cache.failed = false;
  renderCorridor({keepScroll: true});
  if (buttonFocused) $("#corridor-extend-forecast")?.focus({preventScroll: true});
  try {
    const result = await runCorridorForecast(inputs, signal, () => corridorPlanForecast(scenario, run, a, b, true, mode, followup));
    if (!current()) return;
    if (result) {
      corridorView.planner.year ??= displayed.year;
      cache.result = result;
    } else cache.failed = true;
  } catch {
    cache.failed = true;
  } finally {
    if (current()) {
      const restoreFocus = document.activeElement?.id === "corridor-extend-forecast";
      cache.controller = null;
      renderCorridor({keepScroll: true});
      if (restoreFocus) ($("#corridor-extend-forecast") ?? $("#corridor-plan-year")
        ?? $(".corridor-forecast [aria-pressed='true']"))?.focus({preventScroll: true});
      $("#development-announcement").textContent = cache.failed ? tr("推演失败，可以重试。", "Preview failed. You can try again.")
        : tr("后续年份已算出。可点选年份查看地图。", "Future years are ready. Select a year to see it on the map.");
    }
  }
}

function corridorPlanningViewsPower({comparison}) {
  return corridorView.planner.type === "power" || [comparison.a, comparison.b].some(({choice}) => choice.type === "power");
}

function corridorPlanningMapState(displayed) {
  const {left, right, routes} = displayed;
  const view = corridorView.planner.map;
  const power = activeCorridorScenario.power && corridorPlanningViewsPower(displayed);
  const base = corridorMapState(view === "a" ? left : right, {preview: true, layer: power ? "power" : "flow"});
  if (view !== "delta") return base;
  const deltaById = power ? new Map(Object.entries(right.flow.power.links).map(([id, link]) => ["power/" + id, link.used - left.flow.power.links[id].used]))
    : new Map(routes.map(({id, a, b}) => [id, b - a]));
  const pins = base.pins.map((pin) => ({...pin,
    planningDelta: corridorFacilityUse(pin.id, right.flow).capacity - corridorFacilityUse(pin.id, left.flow).capacity}));
  return {...base, pins, lines: corridorMapChangeLines(base.lines, deltaById)};
}

function corridorPlanningLabel(choice) {
  const scenario = activeCorridorScenario;
  if (choice.type === "build") return localized(scenario.projects[choice.id].label);
  if (choice.type === "joint") return `${localized(scenario.cooperation.projects[choice.id].label)} · ${budgetPoints(choice.offer.contribution)}`;
  if (choice.type === "dispatch") return corridorDispatchLabel(choice.id);
  if (choice.type === "source") {
    const {product, input, choice: source} = choice.source;
    const label = corridorSourceName(source, product, input);
    return input === undefined ? label : `${corridorIngredientName(choice.source)} · ${label}`;
  }
  if (choice.type === "power") return corridorPowerPlanLabel(choice.id);
  if (choice.type === "stock") return `${corridorWarehouseName(choice.stock.warehouse)} · ${localized(corridorStockModes[choice.stock.choice])}`;
  if (choice.type === "research") return localized(scenario.strategy.technologies[choice.id].label);
  if (choice.type === "policy") return localized(scenario.strategy.policies[choice.id].label);
  if (choice.type === "cancel-research") return tr("撤回本年研究安排", "Withdraw planned research");
  if (choice.type === "clear-policy") return tr("撤回本年政策", "Withdraw annual policy");
  return tr("保留当前安排", "Current orders");
}

function corridorPlanningAction(branch) {
  const {choice, reports} = branch;
  if (choice.type === "current") return null;
  if (choice.type === "build") {
    if (corridorRun.draft.project === choice.id) return "planned";
    return corridorProjectReason(corridorRun, corridorRun.side, choice.id, activeCorridorScenario);
  }
  if (choice.type === "dispatch") return choice.id === (corridorRun.draft.dispatch ?? "auto") ? "planned" : null;
  if (choice.type === "source") return choice.source.choice === (corridorRun.sourcing[corridorSourceKey(choice.source)] ?? "auto") ? "planned" : null;
  if (choice.type === "stock") return choice.stock.choice === (corridorRun.stockPlans[choice.stock.warehouse] ?? "standby") ? "planned" : null;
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

async function applyCorridorPlanner(side) {
  const displayed = corridorPlanningSnapshot();
  const branch = displayed && (side === "a" ? displayed.comparison.a : side === "b" ? displayed.comparison.b : null);
  if (!branch) return;
  const {choice, reports} = branch;
  if (displayed.comparison.bookingReview) {
    if (choice.type === "booking" && !corridorRun.draft.booking && reports[0].request?.accepted) {
      corridorView.offer = choice.offer;
      await submitCorridorAction("request", null, "booking");
      $("#corridor-booking-review")?.focus({preventScroll: true});
    } else if (displayed.comparison.feederChoice && choice.type === "joint" && !corridorRun.draft.joint
        && reports[0].cooperation.accepted?.id === choice.id) {
      corridorView.jointOffer = choice.offer;
      await submitCorridorAction("co-invest", choice.offer, "booking");
      $("#development-dock .advance-button")?.focus({preventScroll: true});
    }
    return;
  }
  if (choice.type === "current" || corridorPlanningAction(branch)) return;
  if (choice.type === "build") await submitCorridorAction("order", choice.id, corridorView.planner.returnTab, choice.followup?.id);
  else if (choice.type === "dispatch") await submitCorridorAction("dispatch", choice.id, "network");
  else if (choice.type === "source") await submitCorridorAction("source", choice.source, "network");
  else if (choice.type === "power") await submitCorridorAction("power-plan", choice.id, "power");
  else if (choice.type === "stock") await submitCorridorAction("stock", choice.stock, corridorView.planner.budgetOrigin ? "budget" : "network");
  else if (corridorView.planner.type === "strategy") await submitCorridorAction(choice.type, choice.id, "strategy");
  else await submitCorridorAction("co-invest", choice.offer, corridorView.planner.route ? "network" : "booking");
}

function corridorPlanningOptionBlock(branch, options, side, firstProject) {
  const {choice} = branch;
  const render = (item) => `<option value="${item.key}" ${item.key === choice.key ? "selected" : ""}>${escape(corridorPlanningLabel(item))}</option>`;
  const groups = [["build", tr("本地建设", "Local construction")], ["joint", tr("跨区共建", "Joint projects")],
    ["dispatch", tr("发运方向", "Dispatch preference")], ["source", tr("采购来源", "Sourcing")], ["power", tr("供电", "Power")],
    ["stock", tr("跨年储备", "Inventory reserves")], ["research", tr("科技研究", "Research"), "cancel-research"],
    ["policy", tr("年度政策", "Annual policies"), "clear-policy"]];
  const reason = corridorPlanningAction(branch);
  const settled = branch.reports[0].cooperation;
  const forecastReason = choice.type === "joint" ? settled?.quote?.reason : null;
  const timing = ["source", "power", "stock"].includes(choice.type) ? tr("本年起持续采用", "Use for this year and future turns")
    : ["dispatch", "policy"].includes(choice.type) ? tr("仅在本年生效", "Applies this year only")
    : choice.type === "research" ? tr(`预计 ${corridorYearLabel(choice.opens)}投用`, `Ready in ${corridorYearLabel(choice.opens)}`)
    : ["cancel-research", "clear-policy"].includes(choice.type) ? tr("撤回本年安排", "Withdraw this year’s order")
    : forecastReason ? tr("试算未签约", "Forecast: no agreement")
    : tr(`预计${corridorYearLabel(choice.opens)}投运`, `Expected opening · ${corridorYearLabel(choice.opens)}`);
  const {projects, strategy} = activeCorridorScenario;
  const cost = ({build: projects, research: strategy?.technologies, policy: strategy?.policies})[choice.type]?.[choice.id]?.cost;
  const apply = {build: tr("安排建设", "Schedule build"), joint: tr("提交提案", "Submit proposal"),
    dispatch: tr("采用发运方向", "Use preference"), source: tr("采用采购方案", "Use source"), power: tr("采用供电方案", "Use power plan"),
    stock: tr("采用储备方案", "Use reserve policy"), research: tr("安排研究", "Plan research"), policy: tr("采用政策", "Adopt policy"),
    "cancel-research": tr("撤回研究", "Withdraw research"), "clear-policy": tr("撤回政策", "Withdraw policy")};
  const status = reason === "planned" ? tr("已安排", "Already planned")
    : choice.type === "research" && reason === "research-slot" ? tr("先撤回本年已安排的研究。", "Withdraw this year’s planned research first.")
    : choice.type === "policy" && reason === "policy-slot" ? tr("先撤回本年的其他政策。", "Withdraw the other annual policy first.")
    : reason ? corridorReasonText(reason) : "";
  const followupYear = corridorYear(corridorRun) + 1;
  const followup = side === "b" && branch.followups?.length ? `<div class="corridor-planning-year">
    <label for="corridor-plan-followup">${tr(`${corridorYearLabel(followupYear)}再建`, `Build in ${corridorYearLabel(followupYear)}`)}</label>
    <select id="corridor-plan-followup">
      <option value="">${tr("只建首项", "First project only")}</option>
      ${branch.followups.map((id) => `<option value="${id}" ${id === choice.followup?.id ? "selected" : ""}>${escape(localized(projects[id].label))}</option>`).join("")}
    </select></div>` : "";
  const followupTiming = choice.followup ? `<p class="corridor-planning-opening">${budgetPoints(projects[choice.followup.id].cost)} ·
    ${tr(`第 ${choice.followup.opens} 年投运，到时确认开工。`, `Opens in Year ${choice.followup.opens} after you confirm the order.`)}</p>` : "";
  const applyLabel = choice.followup ? tr("采用分年计划", "Use phased plan") : apply[choice.type];
  return `<div class="corridor-planning-choice">
    <label for="corridor-plan-${side}">${side === "a" ? tr("方案 A", "Plan A") : tr("方案 B", "Plan B")}</label>
    <div class="corridor-choice-select"><span aria-hidden="true">${escape(corridorPlanningLabel(choice))}</span>
    <select id="corridor-plan-${side}">
      ${render(options[0])}${groups.map(([type, label, withdraw]) => {
        const entries = options.filter((option) => option.type === type || option.type === withdraw);
        return entries.length ? `<optgroup label="${label}">${entries.map(render).join("")}</optgroup>` : "";
      }).join("")}</select></div>
    ${choice.type === "current" ? "" : `<p class="corridor-planning-opening">${cost === undefined ? "" : budgetPoints(cost) + " · "}${timing}</p>
    ${firstProject ? corridorPathEffects(projects[choice.id]) : ""}
    ${followup}${followupTiming}
    <div class="project-actions">
      ${reason === "planned" ? "" : `<button class="secondary" type="button" data-corridor-action="apply-planner"
        data-corridor-id="${side}" ${reason ? "disabled" : ""}>${applyLabel}</button>`}
      ${status ? `<small>${status}</small>` : ""}
      ${forecastReason && forecastReason !== reason ? `<small>${corridorReasonText(forecastReason)}</small>` : ""}</div>`}
  </div>`;
}

function corridorStrategyTable(title, rows) {
  return `<table class="compare-table corridor-strategy-table"><caption>${title}</caption>
    <thead><tr><th scope="col">${tr("指标", "Measure")}</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
    <tbody>${rows.map(([id, label, a, b]) => `<tr data-strategy-metric="${id}"><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`).join("")}</tbody></table>`;
}

function corridorStrategyYear({left, right, year}) {
  const {side} = corridorRun;
  const {strategy, power} = activeCorridorScenario;
  const assessment = strategy.checkYears.includes(year);
  const row = (id, label, measure) => [id, label, measure(left), measure(right)];
  const rows = [row("trade", tr("本地贸易量（批）", "Local trade lots"), (report) => corridorLongMeasure(strategy, side, "trade", report)),
    row("network", tr("全网交付（批）", "Network lots delivered"), corridorPlanningDeliveries),
    row("budget", tr("本地期末资金", "Local closing funds"), ({closing}) => budgetPoints(closing[side]))];
  if (assessment) {
    rows.splice(1, 0, row("reserve", tr(`本地韧性考核（目标 ${strategy.roles[side].reserveTarget} 批）`,
      `Local resilience (${strategy.roles[side].reserveTarget} lots needed)`), (report) => corridorLongMeasure(strategy, side, "reserve", report)));
    if (power?.grids[side]) {
      const grid = ({flow}) => flow.power.grids[side];
      rows.push(row("essentials", tr("基本供电／需要", "Essential power / need"), (report) => `${grid(report).essential} / ${grid(report).essentialDemand}`),
        row("industry", tr(`产业供电（目标 ${power.grids[side].target}）`, `Industry power (${power.grids[side].target} needed)`),
          (report) => grid(report).industry));
    }
  }
  return `<div class="corridor-strategy-year" data-strategy-year="${year}">
    ${corridorStrategyTable(`${corridorYearLabel(year)} · ${localized(left.event.label)}`, rows)}</div>`;
}

function corridorStrategyOutcome({comparison: {a, b, last}}) {
  if (!a.outcome || !b.outcome) return "";
  const {strategy, goals} = activeCorridorScenario;
  const row = (id, label, measure) => [id, label, measure(a.outcome), measure(b.outcome)];
  const ratio = ({value, target}) => `${value ?? "—"} / ${target}`;
  const victory = ({victory: id}) => id ? localized((strategy.victories ?? corridorLongVictories)[id] ?? corridorLongVictories[id])
    : tr("未达胜利条件", "No victory");
  const rows = [row("result", tr("推演结局", "Projected result"), victory),
    row("trade", tr("末四年贸易量／目标", "Final four years’ trade / target"), ({trade}) => ratio(trade)),
    row("reserve", tr("考核年最低交付／目标", "Lowest resilience lots / target"), ({reserve}) => ratio(reserve))];
  if (a.outcome.reserve.formatTarget !== undefined) {
    rows.push(row("formats", tr("各类货物最低交付／目标", "Lowest lots per cargo type / target"), ({reserve}) =>
      ratio({value: reserve.formatValue, target: reserve.formatTarget})));
  }
  if (a.outcome.power) {
    rows.push(row("power", tr("考核年最低产业供电／目标", "Lowest industry power / target"), ({power}) => ratio(power)),
      row("essentials", tr("基本供电达标年数", "Years meeting essential demand"), ({power}) => `${power.covered} / ${power.years}`));
  }
  if (a.outcome.cooperation) rows.push(row("cooperation", tr("达标共建项目", "Qualifying joint projects"), ({cooperation}) =>
    cooperation.filter(({net, recovered}) => recovered && Object.hasOwn(net, corridorRun.side)).length));
  rows.push(row("delivery", tr("全网末四年交付率／门槛", "Network delivery / threshold"), ({delivery}) =>
    `${delivery === null ? "—" : percent(delivery)} / ${goals.deliveryPercent}%`),
  row("solvency", tr("各地期末预算", "Regional closing balances"), ({balanced}) => balanced ? tr("均非负", "All solvent") : tr("有赤字", "Has deficits")));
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
    return `<p class="corridor-planning-place">${localized(activeCorridorScenario.power.links[powerLink].label)}
      · A ${a.used}/${a.capacity} → B ${b.used}/${b.capacity}</p>`;
  }
  const {left, right} = displayed;
  const scenario = activeCorridorScenario;
  if (pick.type === "corridor-route") {
    const {id} = pick;
    const route = corridorRoutes(scenario)[id];
    if (corridorView.planner.route) return corridorPlanningRoutePreview(route, id, left.flow, right.flow);
    const a = corridorFlowRoutes(left.flow)[id]?.lots ?? 0;
    const b = corridorFlowRoutes(right.flow)[id]?.lots ?? 0;
    return `<p class="corridor-planning-place"><strong>${localized(route.label)}</strong>
      · ${tr("交付", "Delivered")} ${format(a)} → ${corridorBatches(b)} · ${signedIndex(b - a)}</p>`;
  }
  const node = scenario.nodes[pick.id];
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

function corridorPlanningDock({left, right, year, comparison}) {
  const local = corridorRun.side;
  const {bookingReview} = comparison;
  const localPaths = corridorFirstProjectsCompared(comparison);
  const returningToGuide = corridorView.planner.returnTab === "guide";
  const localDecision = corridorView.planner.local;
  const route = corridorView.planner.route && corridorView.selection?.type === "corridor-route"
    && Object.hasOwn(corridorRoutes(activeCorridorScenario), corridorView.selection.id) ? corridorView.selection.id : null;
  const delivered = (report) => localDecision?.product ? report.flow.shipments[localDecision.product].delivered
    : bookingReview ? report.flow.shipments[bookingReview.cargo].delivered
    : route ? corridorFlowRoutes(report.flow)[route].lots
      : localPaths || localDecision ? corridorLongMeasure(activeCorridorScenario.strategy, local, "trade", report) : corridorPlanningDeliveries(report);
  const volumeLabel = bookingReview || localDecision?.product ? tr("本货品交付", "Product deliveries")
    : route ? tr("线路交付", "Route deliveries")
      : localPaths || localDecision ? corridorLocalActivityLabel(activeCorridorScenario, local) : tr("交付批次", "Lots delivered");
  const metric = (label, a, b, freight = false) => `<div class="dock-stat"${freight ? " data-local-freight-cost" : ""}><span>${label}</span>
    <strong>${format(a)} → ${format(b)} <small>${signedIndex(b - a)}</small></strong></div>`;
  const freight = localDecision?.product;
  return `<div class="dock-turn"><strong>${tr(`试算 · ${corridorYearLabel(year)}`, `Preview · ${corridorYearLabel(year)}`)}</strong>
    <small>${tr(`本年 · ${corridorYearLabel(corridorYear(corridorRun))}`, `Current turn · ${corridorYearLabel(corridorYear(corridorRun))}`)}</small></div>
    <div class="dock-metrics corridor-planning-metrics" style="--corridor-metrics:${freight ? 3 : 2}" aria-label="${tr("方案 A 到方案 B", "Plan A to Plan B")}">
      ${metric(volumeLabel + " · A → B", delivered(left), delivered(right))}
      ${freight ? metric(tr("货品运费（点）", "Freight cost (pts)"), left.flow.shipments[freight].freightCost, right.flow.shipments[freight].freightCost, true) : ""}
      ${metric(freight ? tr("期末预算（点）", "Closing budget (pts)") : tr("本地期末预算点 · A → B", "Local budget points · A → B"),
        left.closing[local], right.closing[local])}</div>
    <button class="primary advance-button" type="button" ${localDecision ? 'data-corridor-action="local-plan-back"'
      : `data-corridor-action="tab" data-corridor-id="${corridorView.planner.returnTab}"`}>
      ${localDecision ? tr("返回结算", "Back to settlement") : bookingReview ? tr("返回报价", "Back to offer")
        : returningToGuide ? tr("返回引导", "Back to guide") : corridorView.planner.budgetOrigin ? tr("返回收支", "Back to cash flow")
          : tr("返回本年", "Return to turn")}</button>`;
}

function corridorPlanningSourcing({comparison, left, right}) {
  const source = comparison.b.choice.source ?? comparison.a.choice.source;
  if (!source) return "";
  const {product} = source;
  const a = left.flow.manufacturing[product];
  const b = right.flow.manufacturing[product];
  const recipe = activeCorridorScenario.industry.recipes[product];
  const shared = recipe.sharedHandling;
  const line = (label, first, second) => `<div class="corridor-limit"><span>${label}</span><strong>${first} → ${second}</strong></div>`;
  const purchases = corridorRecipeInputs(recipe).map(([input, ingredient]) => {
    const from = a.inputs?.[input] ?? a;
    const to = b.inputs?.[input] ?? b;
    const rows = Object.keys(from.lots).filter((id) => from.lots[id] || to.lots[id]).map((id) =>
      line(corridorSourceName(id, product, input), format(from.lots[id]), format(to.lots[id]))).join("");
    if (input === undefined) return rows;
    return line(localized(ingredient.label), budgetPoints(from.spend), budgetPoints(to.spend)) + rows;
  }).join("");
  return `<details class="corridor-details" open><summary>${tr("采购与成品交付", "Sourcing and finished deliveries")}</summary>
    ${line(tr("成品交付", "Finished lots"), format(left.flow.shipments[product].delivered), format(right.flow.shipments[product].delivered))}
    ${line(tr("采购成本", "Input cost"), budgetPoints(a.spend), budgetPoints(b.spend))}
    ${shared ? line(localized(activeCorridorScenario.limits[shared]), format(left.flow.used[shared]), format(right.flow.used[shared])) : ""}
    ${purchases}
    ${b.chains?.length ? `<p class="fine">${tr("方案 B", "Plan B")}</p>${corridorIndustryChains(b.chains)}` : ""}
    </details>`;
}

function corridorPlanningPower(displayed) {
  const {left, right} = displayed;
  if (!right.flow.power || !corridorPlanningViewsPower(displayed)) return "";
  const a = left.flow.power.grids[corridorRun.side];
  const b = right.flow.power.grids[corridorRun.side];
  if (!a || !b) return "";
  const row = (label, first, second) => `<div class="corridor-limit"><span>${label}</span><strong>${first} → ${second}</strong></div>`;
  return `<details class="corridor-details" open><summary>${tr("供电与预算", "Power and budget")}</summary>
    ${row(tr("基本供电", "Essential supply"), a.essential, b.essential)}
    ${row(tr("产业供电", "Industry supply"), a.industry, b.industry)}
    ${row(tr("跨区买入", "Power imported"), a.imports, b.imports)}
    ${row(tr("跨区卖出", "Power exported"), a.exports, b.exports)}
    ${row(tr("本地用电支出", "Local power spending"), budgetPoints(a.spend), budgetPoints(b.spend))}
    ${row(tr("未调度电源", "Undispatched power"), a.spare, b.spare)}
    ${Object.entries(right.flow.power.links).map(([id, link]) =>
      `<button type="button" class="corridor-planning-route" data-corridor-action="route" data-corridor-id="power/${id}">
        <span>${localized(activeCorridorScenario.power.links[id].label)}</span>
        <strong>${left.flow.power.links[id].used} → ${link.used}</strong></button>`).join("")}</details>`;
}

function corridorPlanningStock({comparison, left, right}) {
  const id = comparison.b.choice.stock?.warehouse ?? comparison.a.choice.stock?.warehouse ?? corridorView.planner.warehouse;
  if (!id) return "";
  const a = left.flow.stock[id];
  const b = right.flow.stock[id];
  const {product} = activeCorridorScenario.warehouses[id];
  const line = (label, first, second) => `<div class="corridor-limit"><span>${label}</span><strong>${first} → ${second}</strong></div>`;
  return `<details class="corridor-details" open data-plan-warehouse="${id}"><summary>${corridorWarehouseName(id)}</summary>
    ${line(tr("成品交付", "Finished lots"), left.flow.shipments[product].delivered, right.flow.shipments[product].delivered)}
    ${line(tr("年初库存", "Opening inventory"), a.opening, b.opening)}
    ${line(tr("领用库存", "Inventory drawn"), a.drawn, b.drawn)}
    ${line(tr("补库入库", "Replenished"), a.received, b.received)}
    ${line(tr("转下年", "Carried forward"), a.closing, b.closing)}
    ${line(tr("补库支出", "Replenishment cost"), budgetPoints(a.spend), budgetPoints(b.spend))}</details>`;
}

function corridorForecastYearPicker({comparison, year}, showYears = true) {
  const {first, last, extendedLast} = comparison;
  const {controller, failed} = corridorPlanningCache;
  const assessments = corridorView.planner.type === "strategy" ? activeCorridorScenario.strategy.checkYears : [];
  const options = showYears ? Array.from({length: last - first + 1}, (_, offset) => {
    const value = first + offset;
    return `<option value="${value}" ${value === year ? "selected" : ""}>
      ${corridorYearLabel(value)}${assessments.includes(value) ? tr(" · 韧性考核", " · Resilience assessment") : ""}</option>`;
  }).join("") : "";
  return `<div class="corridor-planning-year">${showYears
    ? `<label for="corridor-plan-year">${tr("查看年份", "View year")}</label><select id="corridor-plan-year">${options}</select>` : ""}
    ${extendedLast > last ? `<button class="secondary" type="button" id="corridor-extend-forecast" data-corridor-action="extend-forecast"
      aria-disabled="${Boolean(controller)}">${controller ? tr("正在推演…", "Calculating…")
      : tr(`推演至${corridorYearLabel(extendedLast)}`, `Preview through ${corridorYearLabel(extendedLast)}`)}</button>` : ""}
    ${failed ? `<p class="fine">${tr("推演暂时失败，可重试。", "Preview unavailable. You can try again.")}</p>` : ""}</div>`;
}

function corridorForecastTimeline(displayed) {
  const {comparison, year} = displayed;
  const {a, b, first, last, opening, extendedLast, bookingReview, feederChoice} = comparison;
  const localPaths = corridorFirstProjectsCompared(comparison);
  const local = corridorView.planner.local;
  if (last === opening && !localPaths && !local) return corridorForecastYearPicker(displayed);
  const side = corridorRun.side;
  const actualPairs = bookingReview || localPaths || local;
  const number = (delta) => `<td data-change="${Math.sign(delta)}">${signedIndex(delta)}</td>`;
  const pair = (a, b) => `<td data-change="${Math.sign(b - a)}">${format(a)} → ${format(b)}</td>`;
  const delivered = (report) => bookingReview ? report.flow.shipments[bookingReview.cargo].delivered
    : corridorLongMeasure(activeCorridorScenario.strategy, side, "trade", report);
  const fills = (report) => {
    const {delivered, orders} = report.flow.shipments[local.product];
    return `${format(delivered)}/${format(orders)}`;
  };
  const rows = a.reports.map((left, index) => {
    const right = b.reports[index];
    const selected = left.year === year;
    const market = left.event.market;
    const transition = market?.first === left.year && left.year > first
      ? activeCorridorScenario.marketCycles.conditions.find(({id}) => id === market.id) : null;
    const check = corridorView.planner.type === "strategy" && activeCorridorScenario.strategy.checkYears.includes(left.year);
    const service = bookingReview && left.year > first && left.year <= bookingReview.end
      && (!feederChoice || a.reports[0].request?.accepted);
    const expansion = feederChoice?.opens === left.year && b.reports[0].cooperation.accepted?.id === b.choice.id;
    const openings = localPaths || local ? [[left, a.choice, "A"], [right, b.choice, "B"]].filter(([report, choice]) =>
      choice.type === "build" && report.opened.some(({id, owner}) => (id === choice.id || id === choice.followup?.id) && owner === side) ||
      choice.type === "joint" && report.cooperation?.jointProjects.some((order) => order.id === choice.id &&
        corridorJointOpening(activeCorridorScenario, order) === report.year)).map(([, , label]) => label) : [];
    return `<tr${selected ? ' class="corridor-forecast-selected"' : ""}>
      <th scope="row"><button type="button" class="secondary" data-corridor-action="forecast-year" data-corridor-id="${left.year}"
        aria-pressed="${selected}">${corridorYearLabel(left.year)}</button>
        ${transition ? `<small class="corridor-forecast-market">${localized(transition.label)}</small>` : ""}
        ${check ? `<small class="corridor-forecast-market">${tr("韧性考核", "Resilience assessment")}</small>` : ""}
        ${service ? `<small class="corridor-forecast-market">${feederChoice ? tr("A 预约服务", "A Booking")
          : tr("预约服务年", "Reserved service")}</small>` : ""}
        ${expansion ? `<small class="corridor-forecast-market">${tr("B 扩容投运", "B Expansion opens")}</small>` : ""}
        ${openings.length ? `<small class="corridor-forecast-market">${openings.join(" / ")} ${tr("投运", "opens")}</small>` : ""}
        ${bookingReview?.years.includes(left.year) ? `<small class="corridor-forecast-market">${tr("订单评审", "Order review")}</small>` : ""}</th>
      ${feederChoice ? pair(left.flow.limits[feederChoice.limit], right.flow.limits[feederChoice.limit]) : ""}
      ${actualPairs ? (local?.product ? `<td data-local-orders>${fills(left)} → ${fills(right)}</td>` : pair(delivered(left), delivered(right))) +
        pair(left.closing[side], right.closing[side])
        : number(corridorPlanningDeliveries(right) - corridorPlanningDeliveries(left)) + number(right.closing[side] - left.closing[side])}</tr>`;
  }).join("");
  const tableClass = feederChoice ? " corridor-feeder-timeline" : localPaths ? " corridor-first-project-timeline" : local ? " corridor-local-timeline" : "";
  return `<table class="compare-table corridor-forecast${tableClass}">
    <caption>${actualPairs ? tr("逐年结果 · A → B", "Year by year · A → B")
      : tr("逐年差值 B − A", "Year-by-year change B − A")}</caption>
    <thead><tr><th scope="col">${tr("点年份查看地图", "Select year on map")}</th>
      ${feederChoice ? `<th scope="col">${tr("共用舱位", "Shared slots")}</th>` : ""}
      <th scope="col">${local?.product ? tr("本货品交付／订单（批）", "Product deliveries / orders (lots)")
        : bookingReview ? tr("本货品交付（批）", "Product deliveries (lots)")
        : localPaths || local ? corridorLocalActivityLabel(activeCorridorScenario, side) + tr("（批）", " (lots)")
          : activeCorridorScenario.freight ? tr("全网交付（批）", "Network deliveries (lots)")
        : tr(`${corridorRegionName(activeCorridorScenario.cargo.owner)}交付（批）`,
          `${corridorRegionName(activeCorridorScenario.cargo.owner)} deliveries (lots)`)}</th>
      <th scope="col">${tr("本地期末预算（点）", "Local closing budget (pts)")}</th></tr></thead>
    <tbody>${rows}</tbody></table>${(localPaths || local) && extendedLast > last ? corridorForecastYearPicker(displayed, false) : ""}`;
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
  const apply = !accepted ? "" : corridorRun.draft.booking ? `<p class="fine">${tr("已提交报价", "Offer submitted")}</p>`
    : `<div class="project-actions"><button type="button" class="primary" data-corridor-action="apply-planner"
      data-corridor-id="${side.toLowerCase()}">${tr(`提交 ${side} 方案报价`, `Submit plan ${side} offer`)}</button></div>`;
  return `<div class="corridor-planning-choice"><strong>${side} · ${tr("按当前报价预约", "Book with this offer")}</strong>
    <p class="fine">${quote}</p><p class="fine" role="status">${status}</p>${apply}</div>`;
}

function corridorFeederPlanOffer({choice, reports}, {opens, limit}) {
  const {quote, accepted} = reports[0].cooperation;
  const project = activeCorridorScenario.cooperation.projects[choice.id];
  const other = project.partners.find((id) => id !== corridorRun.side);
  const own = budgetPoints(choice.offer.contribution);
  const contribution = budgetPoints(project.capital - choice.offer.contribution);
  const payment = tr(`你出资 ${own} · ${corridorRegionName(other)}出资 ${contribution}`,
    `You fund ${own} · ${corridorRegionName(other)} funds ${contribution}`);
  const added = corridorBatches(project.gains[limit]);
  const timing = tr(`若签约，${corridorYearLabel(opens)}起增 ${added}共用舱位。`,
    `If signed, adds ${added} of shared capacity from ${corridorYearLabel(opens)}.`);
  const status = accepted ? tr("按本年安排预计签约。", "Expected to sign under this year’s orders.") : corridorReasonText(quote.reason);
  const returnNote = quote.net && tr(`相对现有运力，${corridorRegionName(other)}预计净收益 ${corridorSigned(quote.net[other])}。`,
    `At current demand, ${corridorRegionName(other)} expects ${corridorSigned(quote.net[other])} over keeping current capacity.`);
  return `<div class="corridor-planning-choice"><strong>B · ${tr("双方出资扩容", "Co-fund expansion")}</strong>
    <p class="fine">${payment}</p><p class="fine">${timing}</p>${returnNote ? `<p class="fine">${returnNote}</p>` : ""}
    <p class="fine" role="status">${status}</p>
    ${accepted ? `<div class="project-actions"><button type="button" class="primary" data-corridor-action="apply-planner"
      data-corridor-id="b">${tr("提交扩容提案", "Submit expansion proposal")}</button></div>` : ""}
    <button class="secondary" type="button" data-corridor-action="open-joint" data-corridor-id="${choice.id}">
      ${tr("调整出资", "Adjust funding")}</button></div>`;
}

function corridorBookingPlanChoices({a, b, feederChoice}) {
  if (feederChoice) return `<div class="corridor-planning-choices">
    ${corridorBookingPlanOffer(a, "A")}${corridorFeederPlanOffer(b, feederChoice)}</div>`;
  return `<div class="corridor-planning-choices">
    <div class="corridor-planning-choice"><strong>A · ${tr("普通货运分配", "Ordinary allocation")}</strong>
      <p class="fine">${tr("下一年按普通运力发运。", "Use ordinary capacity for next year’s shipments.")}</p></div>
    ${corridorBookingPlanOffer(b, "B")}
  </div>`;
}

function corridorFeederBalances({a, b, last}) {
  const rows = activeCorridorScenario.cooperation.projects[b.choice.id].partners.map((id) =>
    `<tr data-feeder-balance="${id}"><th scope="row">${corridorRegionName(id)}</th>
      <td>${format(a.reports.at(-1).closing[id])} → ${format(b.reports.at(-1).closing[id])}</td></tr>`).join("");
  return `<table class="compare-table corridor-forecast">
    <caption>${corridorYearLabel(last)} · ${tr("两地期末预算（点）", "Closing budgets (pts)")} · A → B</caption>
    <tbody>${rows}</tbody></table>`;
}

function corridorBookingPlanReview({comparison: {bookingReview, first, a, b}, year}) {
  const {market, years} = bookingReview;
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

function corridorPlanningPanel(displayed) {
  const {comparison, routes, capacities, budgets} = displayed;
  const local = corridorView.planner.local;
  const product = local?.product;
  const freight = product && activeCorridorScenario.freight[product];
  const options = local ? comparison.options.filter(({key}) => key === "current" || local.keys.includes(key)) : comparison.options;
  const localChoiceLabels = {production: tr("生产与来料", "Production & inputs"), capacity: tr("通道与费率", "Capacity & rates"),
    dispatch: tr("发运方向", "Dispatch")};
  const localContext = local && `<section class="corridor-local-plan-context">
    <p class="subhead">${corridorYearLabel(local.report.year)} · ${freight ? localized(freight.label) : corridorRegionName(corridorRun.side)}
      · ${freight ? tr(`交付 ${local.report.flow.shipments[product].delivered}/${local.report.flow.shipments[product].orders} 批`,
        `${local.report.flow.shipments[product].delivered}/${local.report.flow.shipments[product].orders} lots delivered`)
        : corridorBatches(corridorLongMeasure(activeCorridorScenario.strategy, corridorRun.side, "trade", local.report))}</p>
    <div class="inline-actions corridor-local-presets" aria-label="${tr("选择对比方向", "Choose a type of change")}">
      ${Object.entries(local.groups).filter(([, keys]) => keys.length).map(([id, keys]) =>
        `<button class="secondary" type="button" data-corridor-action="local-plan-preset" data-corridor-id="${id}"
          aria-pressed="${keys.includes(comparison.b.choice.key)}">${localChoiceLabels[id]}</button>`).join("")}</div>
    ${local.full.length ? `<details class="corridor-details"><summary>${tr("上年这些环节没有余量", "No spare capacity at these stages last year")}</summary>
      ${local.full.map((id) => `<div class="corridor-limit"><span>${localized(activeCorridorScenario.limits[id])}</span>
        <strong>${local.report.flow.used[id]} / ${local.report.flow.limits[id]}</strong></div>`).join("")}</details>` : ""}
  </section>`;
  const returningToGuide = corridorView.planner.returnTab === "guide";
  const route = corridorView.planner.route;
  const routeDispatch = route && [comparison.a, comparison.b].some(({choice}) => choice.type === "dispatch");
  const strategy = corridorView.planner.type === "strategy";
  const booking = Boolean(comparison.bookingReview);
  const localPaths = corridorFirstProjectsCompared(comparison);
  const method = `<p class="fine">${local ? tr("两案沿用同一市场日历与本年其他安排。后续订单评审与其他地区根据各案履约结果响应。",
    "Both plans keep the same market calendar and your other orders. Later reviews and other regions respond to each plan’s results.") :
    tr("两案采用同一份订单与事件日历，其他地区照常响应。试算只改变本年所选安排，后续年份不替你追加指令。",
      "Both plans use the same demand and events. Other regions respond as usual. The preview changes the selected order this year and adds no new orders for you in later years.")}</p>`;
  const timing = strategy ? `${corridorStrategyOutcome(displayed)}${corridorForecastYearPicker(displayed)}${corridorStrategyYear(displayed)}
    ${comparison.last > comparison.opening ? `<details class="corridor-details"><summary>${tr("逐年交付和预算差值", "Year-by-year freight and budget differences")}</summary>
      ${corridorForecastTimeline(displayed)}</details>` : ""}` : corridorForecastTimeline(displayed);
  const diff = (a, b) => `${format(a)} → ${format(b)}`;
  const rows = routes.map(({id, a, b}) => `<button class="corridor-planning-route" type="button" data-corridor-action="locate-route"
    data-corridor-id="${id}" aria-pressed="${corridorView.selection?.id === id}"><span>${localized(corridorRoutes(activeCorridorScenario)[id].label)}</span>
    <strong>${diff(a, b)} <small>${signedIndex(b - a)}</small></strong></button>`).join("");
  return `<section class="corridor-planning-panel">
    <div class="section-bar"><h2${local ? ' id="corridor-local-plan-heading" tabindex="-1"' : booking ? ' id="corridor-booking-review-heading" tabindex="-1"' : ""}>${comparison.feederChoice
      ? tr("预约还是扩容", "Book or expand") : booking ? tr("预约与订单评审", "Booking and order review")
      : localPaths ? tr("首项工程对比", "Compare first projects")
      : local ? tr("本地经营方案", "Local operating plans")
      : routeDispatch ? tr("线路发运对比", "Compare route dispatch") : route ? tr("线路投资对比", "Compare route investments")
      : strategy ? tr("战略方案对比", "Compare strategies") : activeCorridorScenario.dispatch ? tr("方案对比", "Compare plans") : tr("投资对比", "Compare investments")}</h2>
      ${local ? "" : `<button type="button" class="secondary" data-corridor-action="tab" data-corridor-id="${corridorView.planner.returnTab}">
        ${booking ? tr("返回报价", "Back to offer") : route ? tr("返回线路", "Back to route") : strategy ? tr("返回战略", "Back to strategy")
          : returningToGuide ? tr("返回引导", "Back to guide") : corridorView.planner.budgetOrigin ? tr("返回收支", "Back to cash flow")
            : tr("返回建设", "Back to build")}</button>`}</div>
    ${localContext || ""}
    ${booking ? corridorBookingPlanChoices(comparison) : `<div class="corridor-planning-choices">
      ${corridorPlanningOptionBlock(comparison.a, options, "a", localPaths)}
      ${corridorPlanningOptionBlock(comparison.b, options, "b", localPaths)}</div>`}
    ${route ? corridorPlanningPlace(displayed) : ""}
    ${strategy ? method : ""}
    ${booking && !comparison.feederChoice ? corridorBookingPlanReview(displayed) : ""}
    ${timing}
    ${comparison.feederChoice ? corridorFeederBalances(comparison) + corridorBookingPlanReview(displayed) : ""}
    ${!booking && activeCorridorScenario.contractMarkets ? corridorContractPlanPreview(displayed) : ""}
    ${route ? "" : corridorPlanningPlace(displayed)}
    ${corridorPlanningSourcing(displayed)}
    ${corridorPlanningPower(displayed)}
    ${corridorPlanningStock(displayed)}
    <details class="corridor-details" open><summary>${tr("线路交付变化", "Deliveries by route")}</summary>
      ${rows || `<p class="fine">${tr("本年线路交付量相同。", "Route deliveries are equal this year.")}</p>`}</details>
    <details class="corridor-details"><summary>${tr("各地期末预算", "Regional closing budgets")}</summary>
      <table class="compare-table corridor-table"><thead><tr><th>${tr("地区", "Region")}</th><th>A</th><th>B</th><th>B − A</th></tr></thead>
      <tbody>${budgets.map(({id, a, b}) => `<tr><th scope="row">${corridorRegionName(id)}</th><td>${format(a)}</td><td>${format(b)}</td><td>${signedIndex(b - a)}</td></tr>`).join("")}</tbody></table></details>
    <details class="corridor-details"><summary>${tr("各环节使用量与上限", "Capacity use and limits")}</summary>
      ${capacities.length ? capacities.map(({id, a, b, usedA, usedB}) => `<div class="corridor-limit"><span>${localized(activeCorridorScenario.limits[id])}</span>
        <strong>${format(usedA)} / ${format(a)} → ${format(usedB)} / ${format(b)}</strong></div>`).join("") :
      `<p class="fine">${tr("本年各环节的使用量与上限相同。", "Capacity and usage are equal this year.")}</p>`}</details>
    ${booking ? `<p class="fine">${tr("两案沿用同一市场日历和本年其余安排，其他地区按各自经营结果继续决策。",
      "Both plans keep the same market calendar and your other orders. Other regions respond to the results in each plan.")}</p>`
      : strategy ? "" : method}
  </section>`;
}
