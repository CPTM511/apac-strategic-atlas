let corridorTurnForecastRead = null;

function updateCorridorTurnForecast() {
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const needed = run && corridorView.tab === "report" &&
    $("#inspector [data-corridor-next-year-card], #development-dock [data-corridor-forecast-plan]");
  const previous = corridorTurnForecastRead;
  if (previous && (!needed || previous.run !== run || previous.scenario !== scenario)) {
    previous.controller.abort();
    corridorTurnForecastRead = null;
  }
  if (!needed || corridorTurnForecastRead) return;
  const entry = {run, scenario, controller: new AbortController()};
  corridorTurnForecastRead = entry;
  entry.ready = readCorridorTurnForecast(entry);
}

async function readCorridorTurnForecast(entry) {
  const {run, scenario, controller: {signal}} = entry;
  const current = () => !signal.aborted && corridorTurnForecastRead === entry &&
    state.mode === "corridor" && corridorView.tab === "report" && run === corridorRun && scenario === activeCorridorScenario;
  try {
    const loading = loadCorridorAsset("corridor-forecast.js").then(() => true, () => false);
    // Give the browser a paint before copying the campaign or falling back to local calculation.
    await new Promise(resolve => {
      const afterPaint = () => setTimeout(resolve, 0);
      if (document.hidden) afterPaint();
      else requestAnimationFrame(afterPaint);
    });
    const loaded = await loading;
    if (!current()) return null;
    let report = cachedCorridorForecast(run, scenario);
    if (!report && loaded) {
      const snapshot = await runCorridorForecast({scenario, run, turnForecast: true}, signal, function* () {
        return corridorForecastSnapshot(scenario, run);
      });
      if (!current()) return null;
      report = rememberCorridorForecast(scenario, run, snapshot);
    }
    report ??= corridorResolve(run, scenario);
    const cards = $("#inspector").querySelectorAll("[data-corridor-next-year-card]");
    if (cards.length) {
      const upcoming = corridorUpcomingReportCards(report);
      for (const card of cards) card.outerHTML = upcoming[card.dataset.corridorNextYearCard];
    }
    if ($("#development-dock [data-corridor-forecast-plan]")) {
      const focusAlert = entry.settlementFocus === document.activeElement && corridorView.year === run.completedYears;
      replaceCorridorDock(corridorDock(report));
      if (focusAlert) $("#development-dock .corridor-turn-alert")?.focus({preventScroll: true});
    }
    return report;
  } finally {
    entry.controller.abort();
    if (corridorTurnForecastRead === entry) corridorTurnForecastRead = null;
  }
}

function rememberCorridorTurnAlertFocus() {
  const entry = corridorTurnForecastRead;
  if (entry?.run !== corridorRun || !$("#development-dock [data-corridor-forecast-plan]")) return;
  entry.settlementFocus = document.activeElement;
  const clear = () => { entry.settlementFocus = null; };
  const options = {once: true, capture: true, signal: entry.controller.signal};
  document.addEventListener("pointerdown", clear, options);
  document.addEventListener("keydown", clear, options);
}

function pendingCorridorPlan() {
  const entry = corridorTurnForecastRead;
  if (!entry || entry.run !== corridorRun || entry.scenario !== activeCorridorScenario) return null;
  const {year, layer, selection} = corridorView;
  $("#development-dock [data-corridor-forecast-plan]")?.setAttribute("aria-busy", "true");
  return entry.ready.then(report => Boolean(report && state.mode === "corridor" && !corridorBusy && !openingCorridor &&
    entry.run === corridorRun && entry.scenario === activeCorridorScenario && corridorView.tab === "report" &&
    year === corridorView.year && layer === corridorView.layer && selection === corridorView.selection));
}

function corridorAdvanceEligible() {
  return activeCorridorScenario?.id === mainCorridorScenarioId && corridorRun && corridorRun.completedYears >= corridorGuideYears &&
    corridorYear(corridorRun) < activeCorridorScenario.years && !activeCorridorChallenge() &&
    ["plan", "report"].includes(corridorView.tab);
}

function corridorCurrentTurnVisible(report) {
  const last = corridorRun.history.at(-1);
  const {tab, year, layer} = corridorView;
  const latestReport = tab === "report" && (year === null || year === last?.year) &&
    !["opening-impact", "annual-change"].includes(layer);
  return report.year === corridorYear(corridorRun) && (tab === "plan" || latestReport);
}

function corridorTurnCapacityRoute(report) {
  if (!corridorCurrentTurnVisible(report)) return null;
  const scenario = activeCorridorScenario;
  const {primary, measure, tradeMeasure} = scenario.strategy.roles[corridorRun.side];
  const localCargo = new Set(tradeMeasure ?? (measure === null ? [] : [measure]));
  const routes = corridorRoutes(scenario);
  const candidates = Object.values(corridorFlowRoutes(report.flow)).filter(({id, limits, lots}) =>
    limits.includes(primary) && corridorRouteOpen(scenario, routes[id], report.year) &&
    (lots > 0 || !routes[id].dispatchOnly));
  candidates.sort((a, b) => Number(b.lots > 0) - Number(a.lots > 0) ||
    Number(localCargo.has(b.cargo)) - Number(localCargo.has(a.cargo)) || b.lots - a.lots || corridorTie(a.id, b.id));
  for (const {id} of candidates) {
    const location = corridorRouteCapacityLocation(scenario, routes[id], primary);
    if (location.facility || location.lines.length) return {id, limit: primary, location};
  }
  return null;
}

function corridorAdvanceAvailable(report) {
  return corridorAdvanceEligible() && corridorCurrentTurnVisible(report) &&
    !corridorAdvanceBefore(activeCorridorScenario, corridorRun, report);
}

function corridorFeederTurnOpportunity(report) {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId || !corridorCurrentTurnVisible(report)) return null;
  const {year, flow} = report;
  for (const [id, {limit, routes, expansion}] of Object.entries(scenario.cooperation?.connections ?? {})) {
    const capacity = flow.limits[limit];
    if (!expansion || !capacity || flow.used[limit] !== capacity ||
        !scenario.cooperation.projects[id].partners.includes(corridorRun.side)) continue;
    const route = routes.find(route => scenario.freight[scenario.routes[route].cargo].owner === corridorRun.side);
    const offer = route && corridorPriorityOffer(route, year);
    if (!corridorBookingReviewWindow(scenario, corridorRun, offer)) continue;
    const proposal = corridorFeederExpansionOffer(scenario, corridorRun, offer, corridorView.jointOffer);
    if (proposal) return {kind: "feeder-capacity", year, capacity, offer, proposal};
  }
  return null;
}

function corridorTurnDecisions(report) {
  if (!corridorCurrentTurnVisible(report)) return [];
  const decisions = [];
  const cash = corridorCashDecision(corridorRun, report);
  if (cash) decisions.push(cash);
  if (!corridorRun.history.length) return decisions;
  const order = corridorClosingOrderServices(report).find(({current}) => current.delivered < current.orders);
  if (order) decisions.push({kind: "final-orders", year: report.year, order: order.current});
  const capacity = corridorCapacityDecision(corridorRun, report);
  if (capacity) decisions.push(capacity);
  const port = corridorPortResponseDecision(report);
  if (port) decisions.push(port);
  const scenario = activeCorridorScenario;
  const followup = corridorFollowupDue(scenario, corridorRun, report.year);
  if (followup) decisions.push({kind: "followup", year: report.year, id: followup});
  const bookingPlan = corridorPlannedBookingDue(scenario, corridorRun, report.year);
  if (bookingPlan) decisions.push({kind: "planned-booking", year: report.year, id: bookingPlan.offer.id});
  if (corridorOpeningPlanDue(scenario, corridorRun, report.year)) decisions.push({kind: "opening-plan", year: report.year});
  const transit = corridorView.goal === "transit" && corridorTransitProgram(scenario, corridorRun);
  if ((corridorView.goal === "trade" || transit) && (corridorTradePreparation(scenario, report.year) ||
      (transit && report.year === corridorTransitStartBy(scenario, transit)))) {
    const challenge = corridorChallengeForRun(corridorRun);
    const project = challenge?.year === report.year ? challenge.tradePreparation?.project : undefined;
    decisions.push({kind: "trade-preparation", year: report.year, id: project});
  }
  const target = corridorOrderTargets(scenario, corridorRun.side, report).find(({ours}) => ours.change < 0);
  if (target) decisions.push({kind: "order-risk", year: report.year, reviewYear: target.year, lots: -target.ours.change});
  const feeder = corridorFeederTurnOpportunity(report);
  if (feeder) decisions.push(feeder);
  const expansion = corridorExpansionOpportunity(scenario, corridorRun);
  if (expansion && !expansion.staged && [expansion.firstStart, expansion.lastStart].includes(report.year)) {
    decisions.push({kind: "phase-two", ...expansion});
  }
  if (corridorBookingRenewalOffer()) decisions.push({kind: "booking", year: report.year});
  const invitation = corridorPendingInvitation(report);
  if (invitation) decisions.push({kind: "invitation", year: report.year, id: invitation.id});
  return decisions;
}

function corridorTurnAssessment(report) {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId || !corridorCurrentTurnVisible(report)) return null;
  const {year} = report;
  if (scenario.strategy.checkYears.includes(year)) return {year, assessment: year, kind: "assessment"};
  const assessment = corridorUpcomingAssessment(scenario, corridorRun, year);
  return assessment ? {year, assessment, kind: "preparation"} : null;
}

function corridorAssessmentTurnButton({assessment, kind}, inOverview = false) {
  const label = kind === "preparation" ? tr("考核准备", "Assessment prep") : tr("本年考核", "Assessment");
  const name = tr(`查看${corridorYearLabel(assessment)}考核`, `Review the ${corridorYearLabel(assessment)} assessment`);
  return `<button type="button" class="secondary ${inOverview ? "corridor-assessment-shortcut" : "corridor-turn-alert"}"
    data-corridor-action="advance-assessment" data-turn-assessment="${kind}" aria-label="${escape(name)}">${label}</button>`;
}

function focusCorridorAssessmentDecision() {
  const report = corridorResolve(corridorRun, activeCorridorScenario);
  const cue = corridorTurnAssessment(report);
  if (!cue) return;
  if (corridorView.tab !== "plan" || !state.open) {
    Object.assign(corridorView, {tab: "plan", year: null, layer: "flow", selection: null});
    state.open = true;
    renderCorridor();
  }
  $("#development-dock .corridor-dock-overview")?.setAttribute("aria-expanded", "false");
  const heading = $(cue.kind === "assessment" ? "#corridor-assessment-heading" : "#corridor-preparation-title");
  focusCorridorInspectorControl(heading, heading?.closest(".corridor-assessment"));
}

function corridorPortResponseDescription({before, after, cash}) {
  return tr(`港口处理量 ${format(before)} → ${corridorBatches(after)} · 经营收支 ${corridorSigned(cash)}`,
    `Port throughput ${format(before)} → ${corridorBatches(after)} · Operating cash ${corridorSigned(cash)}`);
}

function corridorTurnDecisionButton(decision, inOverview = false) {
  const {kind, year, lots, reviewYear, points, id, lastStart, order, capacity: slotCapacity} = decision;
  const style = inOverview ? "corridor-turn-shortcut" : "corridor-turn-alert";
  if (kind === "port-response") {
    const lost = decision.before - decision.after;
    const label = lost > 0 ? tr(`货源少 ${format(lost)} 批`, `Freight −${format(lost)} lots`)
      : tr(`港口 ${corridorSigned(decision.cash)}`, `Port ${corridorSigned(decision.cash)}`);
    const description = `${tr("查看地区应对", "Review regional response")} · ${corridorPortResponseDescription(decision)}`;
    return `<button type="button" class="secondary ${style}" data-corridor-action="response-impact"
      data-corridor-year="${year}" data-turn-decision="${kind}" aria-label="${escape(description)}" title="${escape(description)}">${label}</button>`;
  }
  if (kind === "feeder-capacity") {
    const label = tr(`支线 ${slotCapacity}/${slotCapacity}`, `Feeder ${slotCapacity}/${slotCapacity}`);
    const next = corridorYearLabel(year + 1);
    const name = tr(`支线本年满载，比较${next}的运力方案`, `Feeder full this year. Compare capacity plans for ${next}`);
    return `<button type="button" class="secondary ${style}" data-corridor-action="open-planner" data-corridor-id="feeder"
      data-corridor-origin="feeder-turn" data-turn-decision="${kind}" aria-label="${escape(name)}">${label}</button>`;
  }
  if (kind === "final-orders") {
    const ratio = `${format(order.delivered)}/${format(order.orders)}`;
    const label = tr(`履约 ${ratio}`, `${ratio} lots`);
    const name = tr(`比较末期履约 · ${corridorYearLabel(year)}预计交付 ${ratio} 批`,
      `Compare final fulfilment · ${corridorYearLabel(year)} expects ${ratio} lots`);
    return `<button type="button" class="secondary ${style}" data-corridor-action="open-planner" data-corridor-id="closing"
      data-corridor-origin="closing-dock" data-turn-decision="final-orders" aria-label="${escape(name)}">${label}</button>`;
  }
  if (kind === "trade-preparation") {
    const label = corridorView.goal === "transit" ? tr("枢纽准备", "Hub prep") : tr("贸易准备", "Trade prep");
    return `<button type="button" class="secondary ${style}" data-corridor-action="open-planner" data-corridor-id="closing"
      data-corridor-origin="closing-dock" data-turn-decision="${kind}"${id ? ` data-corridor-option="build/${id}"` : ""}>${label}</button>`;
  }
  if (kind === "followup") {
    const label = tr("第二项工程", "Second project");
    const project = localized(corridorProject(activeCorridorScenario, id, corridorRun).label);
    return `<button type="button" class="secondary ${style}" data-corridor-action="advance-followup"
      data-turn-decision="${kind}" title="${escape(project)}">${label}</button>`;
  }
  if (kind === "planned-booking") {
    const scenario = activeCorridorScenario;
    const label = tr("订舱待确认", "Booking due");
    const title = localized(scenario.routes[scenario.agreements[id].route].label);
    return `<button type="button" class="secondary ${style}" data-corridor-action="planned-booking"
      data-corridor-id="${id}" data-turn-decision="${kind}" title="${escape(title)}">${label}</button>`;
  }
  if (kind === "opening-plan") {
    const label = tr("计划待确认", "Plan due");
    const description = tr(`查看${corridorYearLabel(year)}的发展计划`, `Review development plan for ${corridorYearLabel(year)}`);
    return `<button type="button" class="secondary ${style}" data-corridor-action="opening-plan"
      data-turn-decision="opening-plan" aria-label="${escape(description)}" title="${escape(description)}">${label}</button>`;
  }
  if (kind === "invitation") {
    const project = localized(activeCorridorScenario.cooperation.projects[id].label);
    const label = tr("共建邀约", "Joint offer");
    const description = `${label} · ${project} · ${corridorYearLabel(year)}`;
    return `<button type="button" class="secondary ${style}" data-corridor-action="cooperation-mode" data-corridor-id="offers"
      data-turn-decision="invitation" aria-label="${escape(description)}" title="${escape(description)}">${label}</button>`;
  }
  if (kind === "phase-two") {
    const project = localized(corridorProject(activeCorridorScenario, id, corridorRun).label);
    const label = year === lastStart ? tr("最后开工年", "Last start") : tr("二期扩建", "Expansion");
    const description = `${label} · ${project} · ${corridorYearLabel(year)}`;
    return `<button type="button" class="secondary ${style}" data-corridor-action="advance-expansion"
      data-turn-decision="${kind}" aria-label="${escape(description)}" title="${escape(description)}">${label}</button>`;
  }
  if (kind === "booking") {
    const {route} = corridorRun.reservation;
    const label = tr("预约到期", "Booking ends");
    const description = `${label} · ${localized(activeCorridorScenario.routes[route].label)} · ${corridorYearLabel(year)}`;
    return `<button type="button" class="secondary ${style}" data-corridor-action="renew-booking"
      data-turn-decision="booking" aria-label="${escape(description)}" title="${escape(description)}">${label}</button>`;
  }
  const capacity = kind === "capacity";
  const cash = kind === "cash-gap";
  const action = cash ? "advance-budget" : capacity ? "advance-capacity" : "advance-order";
  const label = cash ? inOverview ? tr(`预算缺 ${budgetPoints(points)}`, `${budgetPoints(points)} cash gap`) : tr("预算缺口", "Cash gap")
    : capacity ? tr(`预计少 ${format(lots)} 批`, `−${format(lots)} lots`) : tr("订单预警", "Order risk");
  const description = capacity ? tr(`查看${corridorYearLabel(year)}运力变动 · 预计少 ${corridorBatches(lots)}`,
    `Review ${corridorYearLabel(year)} capacity changes · ${corridorBatches(lots)} at risk`)
    : cash ? tr(`查看${corridorYearLabel(year)}预算 · 预计缺 ${budgetPoints(points)}`,
      `Review ${corridorYearLabel(year)} budget · ${budgetPoints(points)} shortfall`)
      : tr(`查看订单评审目标 · ${corridorYearLabel(reviewYear)}预计少获 ${corridorBatches(lots)}`,
      `Review order targets · ${corridorBatches(lots)} at risk in ${corridorYearLabel(reviewYear)}`);
  return `<button type="button" class="secondary ${style}" data-corridor-action="${action}"
    data-turn-decision="${kind}" aria-label="${escape(description)}" title="${escape(description)}">${label}</button>`;
}

async function openCorridorExpansionSite() {
  const expansion = corridorExpansionOpportunity(activeCorridorScenario, corridorRun);
  if (!expansion) return;
  state.open = true;
  if (!expansion.canStart && !expansion.staged) {
    Object.assign(corridorView, {tab: "plan", year: null, layer: "flow", selection: null});
    renderCorridor();
    await openCorridorPlanner("expansion");
    return;
  }
  const {node, plot} = activeCorridorScenario.projects[expansion.id];
  const key = "plot/" + plot;
  Object.assign(corridorView, {year: null, layer: "flow"});
  focusCorridorFacility(node, true, key, true);
  selectCorridorPlace({type: "corridor-worksite", id: key});
  const heading = $("#corridor-expansion-site-heading");
  heading?.scrollIntoView({block: "nearest"});
  heading?.focus({preventScroll: true});
}

function openCorridorOrderDecision() {
  const report = corridorResolve(corridorRun, activeCorridorScenario);
  const targets = corridorOrderTargets(activeCorridorScenario, corridorRun.side, report);
  const target = targets.find(({ours}) => ours.change < 0) ?? targets[0];
  if (!target) return;
  Object.assign(corridorView, {tab: "plan", year: null, layer: "flow", selection: null});
  state.open = true;
  renderCorridor();
  const card = $(`[data-order-watch="${CSS.escape(target.id)}"]`);
  card?.scrollIntoView({block: "start"});
  card?.querySelector("h3")?.focus({preventScroll: true});
}

function corridorAdvanceLabel(boundary) {
  const scenario = activeCorridorScenario;
  switch (boundary.kind) {
    case "market": return tr("新市场阶段开始", "New market phase");
    case "assessment": return tr("本年进行韧性考核", "Resilience assessment this year");
    case "preparation": return tr(`距第 ${boundary.assessment} 年考核进入准备期`, `Prepare for the Year ${boundary.assessment} assessment`);
    case "order-review": return tr("订单评审的最后一个取样年", "Final year in the order review window");
    case "opening-plan": return tr("开局发展计划到了确认年份", "Opening development plan is due");
    case "followup": return tr("第二项工程待确认", "Second project is due") + " · " +
      localized(corridorProject(scenario, boundary.id, corridorRun).label);
    case "planned-booking": return tr("订舱报价待确认", "Booking offer is due") + " · " +
      localized(scenario.routes[scenario.agreements[boundary.id].route].label);
    case "phase-two": return localized(corridorProject(scenario, boundary.id, corridorRun).label) + tr("可开工", " can start");
    case "hazard": {
      const {hazard} = boundary;
      const title = hazard.stage === "restored" ? tr("预计恢复", "Recovery due") : corridorHazardTitle(hazard);
      return title + " · " + localized(scenario.nodes[hazard.node].label);
    }
    case "capacity": return tr(`减容预计使本地少处理 ${corridorBatches(boundary.lots)}`,
      `Capacity loss may cut local freight by ${corridorBatches(boundary.lots)}`);
    case "cash-gap": return tr(`预计可用资金缺 ${budgetPoints(boundary.points)}`,
      `Projected available funds fall short by ${budgetPoints(boundary.points)}`);
    case "port-response": return corridorPortResponseDescription(boundary);
    case "booking": return tr("本年运力预约到期", "Capacity booking expires this year");
    case "supply-renewal": return tr("本年可续签", "Renewal available this year") + " · " + localized(scenario.cooperation.projects[boundary.id].label);
    case "supply-renewed": return tr("续签协议生效", "Renewed term begins") + " · " + localized(scenario.cooperation.projects[boundary.id].label);
    case "invitation": return tr("收到共建邀请", "Joint investment offer") + " · " + localized(scenario.cooperation.projects[boundary.id].label);
    case "opened": return localized(corridorProject(scenario, boundary.id, corridorRun).label) + tr("投运", " opened");
    case "joint-opened": return localized(scenario.cooperation.projects[boundary.id].label) + tr("投运", " opened");
    case "research": return localized(scenario.strategy.technologies[boundary.id].label) + tr("完成", " completed");
    case "last-year": return tr("本年决定战役结局", "Final campaign year");
    default: return tr("本年已有待结算安排", "This year has a pending decision");
  }
}

function corridorAdvanceTurnButton(inOverview = false) {
  const name = tr("连续结算至下个关键回合", "Advance to the next decision");
  const style = inOverview ? "corridor-turn-shortcut" : "corridor-turn-alert corridor-advance-action";
  return `<button type="button" class="secondary ${style}" data-corridor-action="advance-open"
    aria-label="${name}" title="${name}">${tr("连续结算", "Advance years")}</button>`;
}

function corridorAdvanceSummary(report) {
  const summary = corridorView.advanceSummary;
  if (!summary) return "";
  const {from, through, boundary} = summary;
  if (report.year !== (boundary.settled ? through : boundary.year)) return "";
  const orderReview = boundary.kind === "order-review" &&
    corridorOrderTargets(activeCorridorScenario, corridorRun.side, report).length;
  const work = boundary.kind === "opened" && activeCorridorScenario.projects[boundary.id];
  const site = work && corridorFacilityScene(work.node);
  const assessment = ["assessment", "preparation"].includes(boundary.kind) && corridorTurnAssessment(report);
  const joint = ["joint-opened", "supply-renewed"].includes(boundary.kind) &&
    corridorJointOpeningOrders(report).some(({id}) => id === boundary.id);
  const years = from === through ? corridorYearLabel(from)
    : tr(`第 ${from}–${through} 年`, `Years ${from}–${through}`);
  const hazardAction = boundary.hazard?.stage === "warning" ? tr("查看登陆预报", "View landfall forecast")
    : boundary.hazard?.stage === "impact" ? tr("查看货运影响", "View freight impact") : tr("查看应对", "Review response");
  return `<section class="corridor-explanation corridor-advance-summary" data-advance-stop="${boundary.kind}">
    <h3 id="corridor-advance-summary" tabindex="-1">${tr(`已结算${years}`, `Settled ${years}`)}</h3>
    <p>${corridorYearLabel(boundary.year)} · ${corridorAdvanceLabel(boundary)}</p>
    ${boundary.kind === "hazard" ? `<button type="button" class="secondary" data-corridor-action="advance-hazard">
      ${hazardAction}</button>` : ""}
    ${boundary.kind === "capacity" ? `<button type="button" class="secondary" data-corridor-action="advance-capacity">
      ${tr("查看运力影响", "View capacity impact")}</button>` : ""}
    ${boundary.kind === "cash-gap" ? `<button type="button" class="secondary" data-corridor-action="advance-budget">
      ${tr("查看预算", "Review budget")}</button>` : ""}
    ${boundary.kind === "port-response" ? corridorTurnDecisionButton(boundary, true) : ""}
    ${boundary.kind === "market" ? `<button type="button" class="secondary" data-corridor-action="market-cycle"
      data-corridor-id="${boundary.year}">${tr("查看市场日历", "View market calendar")}</button>` : ""}
    ${orderReview ? `<button type="button" class="secondary" data-corridor-action="advance-order">
      ${tr("查看评审目标", "Review order targets")}</button>` : ""}
    ${assessment ? corridorAssessmentTurnButton(assessment, true) : ""}
    ${boundary.kind === "invitation" && corridorPendingInvitation(report)?.id === boundary.id
      ? `<button type="button" class="secondary" data-corridor-action="cooperation-mode" data-corridor-id="offers">
        ${tr("看出资条件", "Review offer")}</button>` : ""}
    ${site ? `<button type="button" class="secondary" data-corridor-action="facility-opened"
      data-corridor-id="${work.node}" data-corridor-plot="plot/${work.plot}">${tr("看投运地块", "View operating site")}</button>` : ""}
    ${joint ? `<button type="button" class="secondary" data-corridor-action="review-joint-opening" data-corridor-id="${boundary.id}">
      ${tr("看投运战报", "View opening results")}</button>` : ""}
    ${boundary.kind === "supply-renewal" ? `<button type="button" class="secondary" data-corridor-action="open-joint" data-corridor-id="${boundary.id}">
      ${tr("查看续签", "Review renewal")}</button>` : ""}
    ${boundary.kind === "booking" && corridorBookingRenewalOffer() ? `<button type="button" class="secondary" data-corridor-action="renew-booking">
      ${tr("查看续订", "Review renewal")}</button>` : ""}
    ${boundary.kind === "opening-plan" ? `<button type="button" class="secondary" data-corridor-action="opening-plan">
      ${tr("查看发展计划", "Review plan")}</button>` : ""}
    ${boundary.kind === "followup" ? `<button type="button" class="secondary" data-corridor-action="advance-followup">
      ${tr("查看第二项工程", "Review second project")}</button>` : ""}
    ${boundary.kind === "planned-booking" ? `<button type="button" class="secondary" data-corridor-action="planned-booking"
      data-corridor-id="${boundary.id}">${tr("查看本年报价", "Review offer")}</button>` : ""}
    ${boundary.kind === "phase-two" && corridorExpansionOpportunity(activeCorridorScenario, corridorRun) ?
      `<button type="button" class="secondary" data-corridor-action="advance-expansion">${tr("查看扩建", "Review expansion")}</button>` : ""}
  </section>`;
}

function openCorridorAdvance() {
  if (!corridorAdvanceEligible()) return;
  const scenario = activeCorridorScenario;
  const report = corridorResolve(corridorRun, scenario);
  if (!corridorAdvanceAvailable(report)) return;
  let next;
  for (let year = report.year + 1; year <= scenario.years && !next; year++) {
    next = corridorAdvanceCalendarBoundary(scenario, corridorRun, year);
  }
  corridorDialog(tr("连续结算", "Advance multiple years"), `<div id="corridor-advance">
    <p>${tr(`从${corridorYearLabel(report.year)}开始逐年结算。`, `Settle each turn starting in ${corridorYearLabel(report.year)}.`)}</p>
    <div class="corridor-limit"><span>${tr("下个日历节点", "Next scheduled decision")}
      <small>${corridorAdvanceLabel(next)}</small></span><strong>${corridorYearLabel(next.year)}</strong></div>
    <p class="fine">${tr("新预警、资金缺口、减容、共建机会或工程投运可能提前暂停。停下时一并保存已结算的年份。",
      "A new alert, cash shortfall, capacity loss, joint offer or opening can stop progress earlier. Completed years are saved when progress stops.")}</p>
    <div class="inline-actions"><button type="button" class="primary" data-corridor-action="advance-several">
      ${tr("开始连续结算", "Start advancing")}</button></div>
    <p role="status" data-advance-progress></p>
  </div>`);
  $('[data-corridor-action="advance-several"]')?.focus({preventScroll: true});
}

async function advanceCorridorToDecision() {
  const panel = $("#corridor-advance");
  const dialog = panel?.closest("dialog");
  if (!dialog?.open || !corridorAdvanceEligible()) return;
  const start = corridorRun;
  const scenario = activeCorridorScenario;
  const active = () => dialog.open && panel.isConnected && start === corridorRun && scenario === activeCorridorScenario &&
    state.mode === "corridor";
  const sound = prepareCorridorSound();
  const button = panel.querySelector('[data-corridor-action="advance-several"]');
  const progress = panel.querySelector("[data-advance-progress]");
  const close = dialog.querySelector("[data-close-dialog]");
  const preventCancel = event => { if (close.disabled) event.preventDefault(); };
  button.disabled = true;
  dialog.addEventListener("cancel", preventCancel);
  const result = await useCorridorStorage(async () => {
    const settlements = [];
    const steps = corridorAdvanceYears(scenario, start, newDevelopmentId, run => settlements.push(run));
    let step = steps.next();
    while (!step.done) {
      progress.textContent = tr(`已计算${corridorYearLabel(step.value)}`, `Calculated ${corridorYearLabel(step.value)}`);
      await new Promise(resolve => setTimeout(resolve, 0));
      if (!active()) return null;
      step = steps.next();
    }
    if (step.value.reason) return step.value;
    if (step.value.game === start) return {boundary: step.value.boundary};
    close.disabled = true;
    progress.textContent = tr("正在保存结算…", "Saving results…");
    const saved = await replaceCorridor(start, step.value.game, scenario);
    if (saved.write) {
      settlements.forEach(run => rememberCorridorSettlement(run, scenario));
      if (atlasPlaytest && saved.durable && !saved.reason) {
        await atlasPlaytest.observe("settlement", saved.game, scenario, {previousYear: start.completedYears});
      }
    }
    return {...saved, boundary: step.value.boundary};
  });
  close.disabled = false;
  dialog.removeEventListener("cancel", preventCancel);
  if (!result || !active()) return;
  if (!result.write && !result.reason) {
    progress.textContent = corridorAdvanceLabel(result.boundary);
    return;
  }
  dialog.close();
  adoptCorridorMutation(result);
  if (result.reason === "conflict" && result.game) {
    const finished = corridorFinished(corridorRun, scenario);
    Object.assign(corridorView, {tab: finished ? "report" : "plan", year: finished ? corridorRun.completedYears : null,
      selection: null, layer: "flow", capacityReview: null, routeReview: null, advanceSummary: null});
  }
  if (result.write && !result.reason) {
    const {boundary} = result;
    Object.assign(corridorView, {tab: boundary.settled ? "report" : "plan", year: boundary.settled ? corridorRun.completedYears : null,
      layer: "flow", selection: null, capacityReview: null, routeReview: null,
      advanceSummary: {from: corridorYear(start), through: corridorRun.completedYears, boundary}});
    state.open = true;
  }
  renderCorridor();
  $("#corridor-advance-summary")?.focus({preventScroll: true});
  if (result.write && !result.reason) {
    const {boundary} = result;
    announceCorridorSettlement(scenario, corridorRun, sound, corridorYearLabel(boundary.year) + " · " + corridorAdvanceLabel(boundary));
  }
}
