let corridorReplayTimer = null;
const corridorReplayActive = () => state.mode === "corridor" && corridorView.tab === "replay";
const corridorCampaignResultsCache = new WeakMap();

function corridorCampaignResults(scenario, run) {
  if (scenario.id !== mainCorridorScenarioId || !run || !corridorFinished(run, scenario)) return null;
  if (corridorCampaignResultsCache.has(run)) return corridorCampaignResultsCache.get(run);
  const {side, history} = run;
  const summarize = (reports) => {
    const last = reports.at(-1);
    return {first: reports[0].year, last: last.year, funds: last.closing[side],
      activity: reports.reduce((total, report) => total + corridorLongMeasure(scenario.strategy, side, "trade", report), 0),
      localWorks: last.projects.filter(order => order.owner === side && corridorProjectYear(scenario, order) <= last.year).length,
      jointWorks: (last.cooperation?.jointProjects ?? []).filter(order => {
        const project = scenario.cooperation.projects[order.id];
        return !project.qualification && project.partners.includes(side) && corridorJointOpening(scenario, order) <= last.year;
      }).length,
      annual: reports.map(({year, flow}) => ({year, routes: corridorFlowRoutes(flow)})),
    };
  };
  const periods = [summarize(history.slice(0, 4)), summarize(history.slice(-4))];
  const routes = Object.entries(corridorRoutes(scenario)).flatMap(([id, route]) => {
    if (!corridorRouteTouchesRegion(scenario, route, side)) return [];
    const annual = periods.map(({annual}) => annual.map(({year, routes}) => ({year, lots: routes[id]?.lots ?? 0})));
    const [before, after] = annual.map(years => years.reduce((total, {lots}) => total + lots, 0));
    return before === after ? [] : [{id, route, before, after, annual}];
  }).sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || corridorTie(a.id, b.id));
  const results = {periods, routes, outcome: corridorOutcome(run, scenario)};
  corridorCampaignResultsCache.set(run, results);
  return results;
}

function corridorCampaignResultsMap(report) {
  const {routes} = corridorCampaignResults(activeCorridorScenario, corridorRun);
  const selected = routes.find(({id}) => id === corridorView.selection?.id);
  const base = corridorMapState(report, {preview: true, layer: "geography"});
  const lines = (selected ? [selected] : routes).flatMap(({id, route}) => {
    const points = corridorGeometry(route);
    return points.length > 1 ? [line(points, {id, name: localized(route.label)})] : [];
  });
  const deltas = new Map(routes.map(({id, before, after}) => [id, after - before]));
  return {...base, pins: [], lines: corridorMapChangeLines(collection(lines), deltas)};
}

function showCorridorCampaignResults(keepRoute = true) {
  if (!corridorReplayActive() || corridorReplayComparisonSnapshot()) return;
  const results = corridorCampaignResults(activeCorridorScenario, corridorRun);
  if (!results) return;
  const preserved = keepRoute && results.routes.find(({id}) => id === corridorView.selection?.id);
  stopCorridorReplay();
  Object.assign(corridorView, {layer: "campaign-results", year: corridorRun.completedYears, area: "overview",
    selection: preserved ? {type: "corridor-route", id: preserved.id} : null, notice: null});
  state.open = true;
  renderCorridor();
  const points = (preserved ? [preserved] : results.routes.slice(0, 3)).flatMap(({route}) => corridorGeometry(route));
  if (ready && points.length > 1) focusCorridorPath(points);
  focusCorridorInspectorControl($("#corridor-campaign-results-heading"));
}

function selectCorridorCampaignResultRoute(id) {
  const row = corridorCampaignResults(activeCorridorScenario, corridorRun)?.routes.find(entry => entry.id === id);
  if (!row) return;
  corridorView.selection = {type: "corridor-route", id};
  state.open = true;
  renderCorridor({keepScroll: true});
  const points = corridorGeometry(row.route);
  if (ready && points.length > 1) focusCorridorPath(points);
  focusCorridorInspectorControl($("#corridor-campaign-route-heading"));
}

function openCorridorCampaignResultYear(year, jump) {
  const scenario = activeCorridorScenario;
  const {periods, routes, outcome} = corridorCampaignResults(scenario, corridorRun);
  const metric = jump && corridorEndingMetric(scenario, corridorRun, outcome, corridorView.goal);
  if (metric?.year === year && metric.jump === jump) {
    startCorridorReplay(year, jump);
    return;
  }
  if (!periods.some(({first, last}) => year >= first && year <= last) || !Number.isInteger(year)) return;
  const row = routes.find(({id}) => id === corridorView.selection?.id);
  Object.assign(corridorView, {layer: "flow", year, selection: row && corridorRouteOpen(scenario, row.route, year)
    ? {type: "corridor-route", id: row.id, freightPath: true} : null});
  renderCorridor();
  focusCorridorReplayYear(true);
}

function corridorCampaignPeriodLabel({first, last}) {
  return tr(`第 ${first}–${last} 年`, `Years ${first}–${last}`);
}

function corridorCampaignRecentOpening(scenario, run, metric) {
  if (!metric || ["network", "budget", "cooperation"].includes(metric.kind)) return "";
  const first = scenario.strategy.phases.at(-1).from;
  const port = metric.kind === "transit" ? corridorTransitProgram(scenario, run)?.node : null;
  const local = ({owner, id}) => owner === run.side && (!port || scenario.projects[id].node === port);
  const opening = run.history.findLast(({year, opened}) => year >= first && year <= metric.year && opened.some(local));
  if (!opening) return "";
  const {id} = opening.opened.find(local);
  const name = localized(corridorProject(scenario, id, run).label);
  const date = corridorYearLabel(opening.year);
  return `<div class="corridor-limit corridor-campaign-opening" data-campaign-opening="${id}">
    <span><strong>${name}</strong><small>${tr(`${date}投运`, `Opened in ${date}`)}</small></span>
    ${corridorProjectPerformanceButton(id, run.completedYears)}</div>`;
}

function corridorCampaignResultsPanel() {
  const scenario = activeCorridorScenario;
  const {periods, routes, outcome} = corridorCampaignResults(scenario, corridorRun);
  const metric = corridorEndingMetric(scenario, corridorRun, outcome, corridorView.goal);
  const selected = routes.find(({id}) => id === corridorView.selection?.id);
  const figures = [
    [corridorLocalActivityLabel(activeCorridorScenario, corridorRun.side), "activity", corridorBatches],
    [tr("本地工程累计投运", "Local projects opened to date"), "localWorks", format],
    [tr("参与共建累计投运", "Joint projects opened to date"), "jointWorks", format],
    [tr("期末资金", "Closing funds"), "funds", budgetPoints],
  ];
  const routeButtons = rows => rows.map(({id, route, before, after}) => `<button type="button" class="corridor-route-card"
    data-corridor-action="campaign-result-route" data-corridor-id="${id}" aria-pressed="${selected?.id === id}"
    style="--route-color:${after > before ? corridorMapChangeColors.up : corridorMapChangeColors.down}">
    <span><strong>${localized(route.label)}</strong><small>${format(before)} → ${corridorBatches(after)}</small></span>
    <strong data-direction="${after > before ? "up" : "down"}">${signedIndex(after - before)}</strong></button>`).join("");
  return `<section class="corridor-campaign-results" aria-labelledby="corridor-campaign-results-heading">
    <div class="section-bar"><h2 id="corridor-campaign-results-heading" tabindex="-1">${tr("经营成果", "Campaign results")}</h2>
      <button type="button" class="secondary" data-corridor-action="result">${tr("返回结局", "Back to result")}</button></div>
    ${corridorEndingMetricBrief(metric, true)}
    ${corridorCampaignRecentOpening(scenario, corridorRun, metric)}
    <table class="corridor-campaign-periods"><thead><tr><th scope="col">${corridorRegionName(corridorRun.side)}</th>
      ${periods.map(period => `<th scope="col">${corridorCampaignPeriodLabel(period)}</th>`).join("")}</tr></thead><tbody>
      ${figures.map(([label, key, value]) => `<tr data-campaign-result="${key}"><th scope="row">${label}</th>
        ${periods.map(period => `<td>${value(period[key])}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <button type="button" class="secondary" data-corridor-action="infrastructure-open">${localized(corridorInfrastructureLabel)}</button>
    <h3>${tr("相关线路货量变化", "Freight changes on connected routes")}</h3>
    ${selected ? `<div class="corridor-campaign-route" data-campaign-result-selected="${selected.id}">
      <h4 id="corridor-campaign-route-heading" tabindex="-1">${localized(selected.route.label)}</h4>
      <div class="corridor-campaign-route-windows">
        ${selected.annual.map((rows, index) => `<section><strong>${corridorCampaignPeriodLabel(periods[index])}</strong>
          ${rows.map(({year, lots}) => `<button type="button" class="secondary" data-corridor-action="campaign-result-year"
            data-corridor-id="${year}"><span>${corridorYearLabel(year)}</span><strong>${corridorBatches(lots)}</strong></button>`).join("")}</section>`).join("")}</div>
      <button type="button" class="secondary corridor-campaign-all-routes" data-corridor-action="campaign-results-overview">
        ${tr("查看全部变化", "Show all changes")}</button></div>` : ""}
    ${routes.length ? `<div class="corridor-route-list">${routeButtons(routes.slice(0, 4))}</div>`
      : `<p class="fine">${tr("两个时期的相关线路货量相同。", "Freight on connected routes was the same in both periods.")}</p>`}
    ${routes.length > 4 ? `<details class="corridor-details"${routes.indexOf(selected) >= 4 ? " open" : ""}>
      <summary>${tr("更多线路", "More routes")} · ${format(routes.length - 4)}</summary>
      <div class="corridor-route-list">${routeButtons(routes.slice(4))}</div></details>` : ""}
  </section>`;
}

function corridorCampaignResultsDock() {
  const scenario = activeCorridorScenario;
  const {periods, outcome} = corridorCampaignResults(scenario, corridorRun);
  const metric = !corridorView.selection && corridorEndingMetric(scenario, corridorRun, outcome, corridorView.goal);
  const title = tr("经营成果", "Campaign results");
  const name = metric ? metric.label : corridorLocalActivityLabel(scenario, corridorRun.side);
  const value = metric ? corridorEndingMetricValue(metric) : `${format(periods[0].activity)} → ${corridorBatches(periods[1].activity)}`;
  return `${corridorDockOverview(title, value, {review: "campaign-results"})}
    <div class="dock-turn" id="corridor-turn-description"><strong>${title}</strong></div>
    <div class="dock-metrics" id="corridor-turn-metrics" style="--corridor-metrics:1">
      <div class="dock-stat"><span>${name}</span><strong>${value}</strong></div></div>
    <button type="button" class="primary advance-button" data-corridor-action="campaign-result-year"
      data-corridor-id="${metric ? metric.year : periods[1].last}"
      ${metric ? `data-corridor-replay-jump="${metric.jump}"` : ""}>${metric
        ? tr(`查看${corridorYearLabel(metric.year)}`, `Review ${corridorYearLabel(metric.year)}`) : tr("逐年回放", "Year replay")}</button>`;
}

function stopCorridorReplay() {
  clearTimeout(corridorReplayTimer);
  corridorReplayTimer = null;
}

function startCorridorReplay(year, jump = false) {
  stopCorridorReplay();
  Object.assign(corridorView, {tab: "replay", year, selection: null, layer: "flow", notice: null});
  state.open = true;
  if (jump === "campaign-results") return showCorridorCampaignResults();
  renderCorridor();
  if (jump) focusCorridorReplayYear(jump);
  else $("#corridor-replay-heading")?.focus({preventScroll: true});
}

function focusCorridorReplayYear(jump) {
  const targets = {hazard: "#corridor-replay-hazard-heading", dispatch: "#corridor-replay-dispatch-heading",
    "dispatch-plan": "#corridor-replay-dispatch-plan-heading", "order-review": "#corridor-order-review-heading",
    "order-allocation": "#corridor-replay-allocations", "order-service": "#corridor-order-service-heading", transit: "#corridor-port-freight-heading",
    "order-service-comparison": "#corridor-replay-order-service", decisions: "#corridor-replay-decisions",
    "market-year": "[data-compare-year-markets]", "market-disruption": "[data-compare-year-disruptions]",
    power: "#corridor-power-report-map"};
  focusCorridorInspectorControl((targets[jump] && $(targets[jump])) || $("#corridor-replay-year-heading"));
}

function renderCorridorReplay() {
  const focus = document.activeElement?.id;
  renderCorridor({keepScroll: true});
  if (focus?.startsWith("corridor-replay-")) {
    const control = document.getElementById(focus);
    (control && !control.disabled ? control : $("#corridor-replay-year"))?.focus({preventScroll: true});
  }
}

function updateCorridorReplayYear(year) {
  corridorView.year = year;
  if (corridorView.layer !== "infrastructure") corridorView.selection = null;
}

function selectCorridorReplayYear(year, jump = false) {
  if (!corridorReplayActive() || !Number.isInteger(year) || !corridorRun.history[year - 1]) return;
  stopCorridorReplay();
  updateCorridorReplayYear(year);
  renderCorridorReplay();
  if (jump) focusCorridorReplayYear(jump);
}

function scheduleCorridorReplay(run) {
  corridorReplayTimer = setTimeout(() => {
    corridorReplayTimer = null;
    if (!corridorReplayActive() || run !== corridorRun || document.hidden) return;
    const year = corridorView.year + 1;
    updateCorridorReplayYear(year);
    if (year < run.completedYears) scheduleCorridorReplay(run);
    renderCorridorReplay();
  }, 1150);
}

function toggleCorridorReplay() {
  if (corridorReplayTimer !== null) stopCorridorReplay();
  else {
    updateCorridorReplayYear(corridorView.year === corridorRun.completedYears ? 1 : corridorView.year);
    scheduleCorridorReplay(corridorRun);
  }
  renderCorridorReplay();
}

function corridorReplayPlayLabel() {
  if (corridorReplayTimer !== null) return tr("暂停回放", "Pause replay");
  return corridorView.year === corridorRun.completedYears ? tr("从头播放", "Replay from start") : tr("播放回放", "Play replay");
}

function pauseCorridorReplayScrubber(event) {
  if (event.target.id !== "corridor-replay-year" || !corridorReplayActive()) return;
  stopCorridorReplay();
  $("#corridor-replay-toggle").textContent = corridorReplayPlayLabel();
  $("#corridor-replay-date").textContent = corridorYearLabel(Number(event.target.value));
}
document.addEventListener("input", pauseCorridorReplayScrubber);
document.addEventListener("pointerdown", pauseCorridorReplayScrubber);
document.addEventListener("change", (event) => {
  if (event.target.id === "corridor-replay-year") selectCorridorReplayYear(Number(event.target.value));
  else if (event.target.id === "corridor-replay-compare-map") updateCorridorReplayComparisonMap(event.target.value);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && corridorReplayTimer !== null) {
    stopCorridorReplay();
    if (corridorReplayActive()) renderCorridorReplay();
  }
});

const corridorReplayBooked = (row, side) => row && (row.buyer === side || row.seller === side);

function corridorReplayMarks(scenario, run, dispatchPlans) {
  const {side, history} = run;
  const marks = new Map();
  const mark = (year, label) => {
    if (!year || year > run.completedYears) return;
    if (!marks.has(year)) marks.set(year, new Set());
    marks.get(year).add(label);
  };
  mark(1, tr("开局", "Opening"));
  const build = run.projects.find(({owner}) => owner === side);
  if (build) {
    mark(build.year, tr("首项建设", "First investment"));
    const opens = corridorProjectYear(scenario, build);
    if (opens !== build.year) mark(opens, tr("首项投运", "First opening"));
  }
  mark(history.find(({booking}) => corridorReplayBooked(booking, side))?.year, tr("首笔预约结算", "First booking settles"));
  mark(history.find(({booking}) => corridorReplayBooked(booking, side) && booking.remainingYears === 2)?.year,
    tr("两年预约生效", "Two-year booking begins"));
  for (const order of run.jointProjects.filter(({contributions}) => Object.hasOwn(contributions, side))) {
    mark(order.year, order.renewal ? tr("供货续签", "Supply deal renewed") : tr("共建签约", "Joint project signed"));
    const qualification = scenario.cooperation.projects[order.id].qualification;
    mark(corridorJointOpening(scenario, order), order.renewal ? tr("续签协议生效", "Renewed term begins")
      : qualification ? tr("供货协议生效", "Supply agreement starts") : tr("共建投运", "Joint project opens"));
  }
  const specialization = run.research.find(({owner, id}) => owner === side && scenario.strategy.technologies[id].specialization);
  if (specialization) {
    mark(specialization.year, tr("选定研究方向", "Specialization chosen"));
    mark(corridorResearchEnd(scenario, specialization), tr("研究投用", "Research complete"));
  }
  for (const year of dispatchPlans.keys()) mark(year, tr("预排考核发运", "Assessment freight scheduled"));
  for (const year of scenario.strategy.checkYears) mark(year, tr("韧性考核", "Resilience assessment"));
  for (const report of history) {
    if (report.bookingAdjustment) mark(report.year, corridorBookingAdjustmentStatus(report.bookingAdjustment, false));
    const hazard = report.hazard;
    if (hazard && (["warning", "impact"].includes(hazard.stage) || hazard.stage === "restored" && hazard.restoredYear === report.year)) {
      mark(report.year, `${localized(scenario.nodes[hazard.node].label)} · ${corridorHazardTitle(hazard)}`);
    }
    if (report.contractResponses?.some(({market}) => scenario.contractMarkets.groups[market].cargos
      .some(cargo => scenario.freight[cargo].owner === side))) {
      mark(report.year, tr("对手应对", "Rival response"));
    }
  }
  if (scenario.id === mainCorridorScenarioId && corridorFinished(run, scenario)) {
    const deficit = corridorEndingDeficits(run).find((entry) => entry.side === side);
    if (deficit) {
      mark(deficit.firstYear, tr("持续赤字开始", "Deficit begins"));
      const retry = corridorDeficitRetry(run, deficit.firstYear);
      if (retry.project && retry.year < deficit.firstYear) mark(retry.year, tr("缺口前的本地工程", "Last local build before deficit"));
    }
  }
  mark(run.completedYears, tr("终局", "Final result"));
  return [...marks].sort(([a], [b]) => a - b);
}

function corridorReplayHazardEvidence(report, annualChange) {
  const {hazard} = report;
  if (!hazard) return "";
  const facility = localized(activeCorridorScenario.nodes[hazard.node].label);
  const localImpact = corridorHazardLocalImpact(hazard);
  const locate = hazard.impact ? (localImpact ? "" : corridorHazardMapButton(hazard))
    : `<button type="button" class="secondary" data-corridor-action="regional-map" data-corridor-id="${hazard.node}">
      ${tr("定位设施", "Locate facility")}</button>`;
  return `<section class="corridor-replay-place" aria-label="${tr("灾害记录", "Disaster record")}">
    <strong>${corridorHazardTitle(hazard)}</strong>
    <p>${facility} · ${corridorHazardSummary(hazard)}</p>
    ${localImpact}
    ${corridorHazardRecoveryComparison(report)}
    <div class="inline-actions">${locate}${corridorHazardBerthsButton(hazard)}
      ${corridorAnnualHazardButton(annualChange)}${corridorHazardProtectionRetryButton(report)}</div>
  </section>`;
}

function corridorReplayDispatchEvidence(report, {plans, assessments}) {
  const plan = plans.get(report.year);
  const assessment = assessments.get(report.year);
  const {completedYears, history} = corridorRun;
  const notes = new Map(plan?.schedule.map(({year, choice}) => {
    const applied = assessments.get(year);
    const actual = history[year - 1]?.dispatch?.id ?? "auto";
    const note = year > completedYears ? tr("尚未结算", "Unsettled")
      : applied.plan !== plan ? tr("已重新排程", "Rescheduled")
      : applied.manual && actual !== choice ? tr("本年改用其他发运", "Changed in the assessment year")
      : applied.manual ? tr("本年手动确认", "Confirmed in the assessment year")
      : tr("按计划执行", "Followed the plan");
    return [year, note];
  }));
  return `${plan ? `<section class="corridor-replay-place corridor-replay-dispatch" data-replay-dispatch-plan
    aria-labelledby="corridor-replay-dispatch-plan-heading">
    <h3 id="corridor-replay-dispatch-plan-heading" tabindex="-1">${tr("本年保存的发运计划", "Freight plan saved this year")}</h3>
    ${corridorReplayScheduleYears(plan.schedule, completedYears, notes)}
  </section>` : ""}${assessment ? `<section class="corridor-replay-place corridor-replay-dispatch" data-replay-dispatch-result
    aria-labelledby="corridor-replay-dispatch-heading">
    <h3 id="corridor-replay-dispatch-heading" tabindex="-1">${tr("本年考核发运", "Freight for this assessment")}</h3>
    ${corridorReplayAssessmentDispatch(report, assessment)}
  </section>` : ""}`;
}

function corridorReplayEvidence(report) {
  const scenario = activeCorridorScenario;
  const {side} = corridorRun;
  const {booking, request, nextReservation, cooperation, operations, year} = report;
  const rows = [];
  const line = (label, detail, button = "") => rows.push(`<li><strong>${label}</strong><p>${detail}</p>${button}</li>`);
  const locate = (id, action) => `<button type="button" class="secondary" data-corridor-action="${action}"
    data-corridor-id="${id}">${tr("在地图定位", "Locate on map")}</button>`;
  const projectName = (id) => localized(corridorProject(scenario, id, corridorRun).label);
  const jointName = (id) => localized(scenario.cooperation.projects[id].label);
  const studyName = (id) => localized(scenario.strategy.technologies[id].label);
  for (const order of report.ordered.filter(({owner}) => owner === side)) {
    const ready = corridorYearLabel(corridorProjectYear(scenario, order));
    line(tr("安排建设", "Construction ordered"), tr(`${projectName(order.id)} · ${ready}投运`, `${projectName(order.id)} · opens in ${ready}`),
      locate(scenario.projects[order.id].node, "regional-map"));
    const command = corridorRun.commands.findLast(({type, project, year: submitted}) =>
      type === "order" && project === order.id && submitted === year);
    if (command?.followup) {
      const next = corridorRun.history[year];
      const ordered = next?.ordered.some(({id, owner}) => id === command.followup && owner === side);
      const status = next ? ordered ? tr("已安排", "Ordered") : tr("当年未安排", "No order that year") : tr("待确认", "Awaiting confirmation");
      const date = corridorYearLabel(year + 1);
      line(tr("次年工程计划", "Next year's project plan"), `${date} · ${projectName(command.followup)} · ${status}`,
        next ? `<button type="button" class="secondary" data-corridor-action="replay-year" data-corridor-id="${year + 1}">
          ${tr(`查看${date}`, `View ${date}`)}</button>` : "");
    }
  }
  for (const order of report.opened.filter(({owner, id}) => owner === side && !report.ordered.some((planned) => planned.id === id))) {
    line(tr("工程投运", "Project opens"), projectName(order.id));
  }
  if (corridorReplayBooked(booking, side)) {
    const route = localized(corridorRoutes(scenario)[booking.route].label);
    const transfers = `${corridorRegionName(booking.buyer)} → ${corridorRegionName(booking.seller)}`;
    line(tr("预约结算", "Booking settled"), tr(`${route} · 使用 ${booking.used}／${booking.lots} 批。${transfers} 支付 ${budgetPoints(booking.paid)}。`,
      `${route} · used ${booking.used} of ${booking.lots} lots. ${transfers} paid ${budgetPoints(booking.paid)}.`),
      corridorBookingHistoryMapButton(report) || locate(booking.route, "locate-route"));
  }
  if (report.bookingAdjustment) {
    const terms = report.bookingAdjustment;
    line(corridorBookingAdjustmentStatus(terms, false), corridorBookingAdjustmentDetail(terms), locate(terms.route, "locate-route"));
  }
  if (request?.accepted && corridorReplayBooked(nextReservation, side)) {
    const start = corridorYearLabel(nextReservation.year);
    const route = localized(corridorRoutes(scenario)[nextReservation.route].label);
    line(tr("预约签约", "Booking agreed"), tr(`${route} · ${start}生效 · 锁定 ${budgetPoints(nextReservation.held)}`,
      `${route} · active in ${start} · ${budgetPoints(nextReservation.held)} held`));
  }
  const signed = cooperation.accepted;
  if (signed && Object.hasOwn(signed.contributions, side)) {
    const {quote} = cooperation;
    const amounts = Object.entries(signed.contributions).map(([owner, points]) => `${corridorRegionName(owner)} ${budgetPoints(points)}`).join(" · ");
    let review = "";
    if (quote?.record?.outsideReturn != null) {
      const {own, rival, outsideReturn} = quote.record;
      const returnPoints = quote.net[quote.partner];
      review = tr(` 预计净回报 ${returnPoints} 加履约 ${own} 分，本案评审 ${returnPoints + own} 分，备选方案 ${outsideReturn + rival} 分。`,
        ` Projected partner return ${returnPoints} plus ${own} track-record points scored ${returnPoints + own}, against ${outsideReturn + rival} for the alternative.`);
    }
    const term = signed.renewal ? " · " + corridorQualificationDates(scenario, signed) : "";
    line(signed.renewal ? tr("供货协议续签", "Supply agreement renewed") : tr("跨区共建签约", "Joint project agreed"),
      tr(`${jointName(signed.id)}${term}。双方出资 ${amounts}。`, `${jointName(signed.id)}${term}. Contributions ${amounts}.`) + review,
      locate(scenario.cooperation.projects[signed.id].node, "regional-map"));
  }
  const localJoint = new Set(cooperation.jointProjects.filter(({contributions}) => Object.hasOwn(contributions, side)).map(({id}) => id));
  const pause = cooperation.feederPause;
  if (pause && localJoint.has(pause.id)) {
    const text = pause.accepted ? tr(`${corridorRegionName(pause.proposer)}补偿 ${budgetPoints(pause.paid)}。`,
      `${corridorRegionName(pause.proposer)} paid ${budgetPoints(pause.paid)}.`) : corridorReasonText(pause.reason);
    line(pause.accepted ? tr("支线停航一年", "Feeder paused for one year") : tr("停航报价被拒", "Pause offer declined"),
      `${jointName(pause.id)} · ${text}`, locate(scenario.cooperation.projects[pause.id].node, "regional-map"));
  }
  for (const effect of cooperation.effects.filter(({id}) => localJoint.has(id))) {
    const localNet = corridorSigned(effect.operating[side]);
    line(effect.opened ? tr("共建投运", "Joint project opens") : tr("共建本年影响", "Annual joint impact"),
      tr(`${jointName(effect.id)} · 全网交付变化 ${signedIndex(effect.deliveries)} 批，本地经营净收益变化 ${localNet}。`,
        `${jointName(effect.id)} · network deliveries change by ${signedIndex(effect.deliveries)} lots, local net operating income by ${localNet}.`));
  }
  for (const study of operations.ordered.filter(({owner}) => owner === side)) {
    line(tr("安排研究", "Research ordered"), studyName(study.id));
  }
  for (const study of operations.finished.filter(({owner}) => owner === side)) {
    line(tr("研究投用", "Research complete"), studyName(study.id));
  }
  if (operations.policy?.owner === side) line(tr("本年政策", "Annual policy"), localized(scenario.strategy.policies[operations.policy.id].label));
  if (scenario.strategy.checkYears.includes(year)) {
    const freight = corridorResilienceAssessment(scenario.strategy, side, report);
    line(tr("韧性货运考核", "Freight resilience assessment"), `${corridorAssessmentValue("reserve", freight)} · ${corridorGoalGate(freight.met)}`);
    const power = corridorPowerAssessment(scenario, side, report);
    if (power) line(tr("供电考核", "Power assessment"), `${corridorAssessmentValue("power", power)} · ${corridorGoalGate(power.met)}`);
  }
  return rows.length ? `<ol class="corridor-replay-evidence" id="corridor-replay-decisions" tabindex="-1">${rows.join("")}</ol>` : "";
}

function corridorReplayPlace(report) {
  const selection = corridorView.selection;
  if (!selection) return "";
  const scenario = activeCorridorScenario;
  const power = scenario.power && selection.type === "corridor-route" && corridorPowerLinkKey(selection.id);
  if (corridorView.layer === "power" && scenario.power &&
      (power || selection.type === "corridor-node" && corridorPowerGridSide(scenario, selection.id))) return "";
  if (selection.type === "corridor-route") {
    return `<section class="corridor-replay-place">${power ? corridorPowerLinkSummary(power, report) : corridorRouteDetails(selection.id, report)}</section>`;
  }
  const node = scenario.nodes[selection.id];
  const {label, used, capacity} = corridorFacilityUse(selection.id, report.flow);
  return `<section class="corridor-replay-place"><h3>${localized(node.label)}</h3>
    <div class="corridor-limit"><span>${label}</span><strong>${format(used)} / ${format(capacity)}</strong></div>
    ${corridorNodeUsage(node, report.flow)}</section>`;
}

function corridorReplayResult() {
  return `<div class="corridor-replay-result">${corridorCampaignVerdict(corridorOutcome(corridorRun, activeCorridorScenario), true)}</div>`;
}

function corridorReplayPanel(report, comparison, annualChange, infrastructure) {
  if (corridorView.layer === "campaign-results") return corridorCampaignResultsPanel();
  const {completedYears, history} = corridorRun;
  const finished = corridorFinished(corridorRun, activeCorridorScenario);
  const {year} = report;
  const transit = corridorTransitProgram(activeCorridorScenario, corridorRun);
  const reviews = !comparison && activeCorridorScenario.id === mainCorridorScenarioId ? corridorOrderReviewsAtReport(report) : [];
  const orderRetry = reviews.some(({ours}) => ours.change);
  const commissioned = infrastructure && history.map(entry => {
    const {counts} = corridorInfrastructureSnapshot(activeCorridorScenario, corridorRun, entry);
    return counts.opened + counts.operating;
  });
  const chartMax = commissioned ? Math.max(...commissioned, 1) : 100;
  const bars = (reports, name = "") => `<div class="corridor-replay-bars" aria-hidden="true" data-compare-series="${name}"
    ${commissioned ? "data-infrastructure-series" : ""} style="--replay-years:${completedYears}">
    ${history.map(({year: at}, index) => {
      const item = reports[index];
      const value = commissioned ? commissioned[index] / chartMax * 100 : item ? corridorReplayFreight(item).rate : 0;
      return `<span class="corridor-replay-bar" ${at === year ? 'data-current="true"' : ""} ${item ? "" : 'data-unsettled="true"'}
        style="--replay-bar:${value}%"></span>`;
    }).join("")}</div>`;
  const series = (name, run) => `<div class="corridor-compare-series" data-compare-series="${name}">
    <small>${name.toUpperCase()} · ${corridorSavedRunLabel(run.branch)}</small>${bars(run.history, name)}</div>`;
  const chart = comparison ? series("a", comparison.left) + series("b", comparison.right) : bars(history);
  const dispatch = corridorReplayDispatchHistory(corridorRun);
  const marks = corridorReplayMarks(activeCorridorScenario, corridorRun, dispatch.plans).map(([value, labels]) =>
    `<button class="secondary" type="button" id="corridor-replay-mark-${value}" data-corridor-action="replay-year" data-corridor-id="${value}"
      data-corridor-replay-jump="true" aria-pressed="${value === year}"><strong>${corridorYearLabel(value)}</strong><small>${[...labels].join(" · ")}</small></button>`).join("");
  const step = (id, value, label, glyph) => `<button type="button" class="secondary" id="corridor-replay-${id}" data-corridor-action="replay-year"
    data-corridor-id="${value}" aria-label="${label}" ${history[value - 1] ? "" : "disabled"}>${glyph}</button>`;
  return `<section class="corridor-replay" aria-labelledby="corridor-replay-heading">
    <div class="section-bar"><h2 id="corridor-replay-heading" tabindex="-1">${tr("战役回放", "Campaign replay")}</h2>
      <button type="button" class="secondary" data-corridor-action="${finished ? "result" : "replay-report"}">
        ${finished ? tr("返回结局", "Back to result") : tr("返回战报", "Back to report")}</button></div>
    <div class="corridor-replay-chart">
      <div class="section-bar"><label for="corridor-replay-year">${commissioned
        ? tr("全网累计投运 · 选年份", "Commissioned projects · choose year") : tr("全网交付率 · 选年份", "Network delivery · choose year")}</label>
        <strong id="corridor-replay-date">${corridorYearLabel(year)}</strong></div>
      ${chart}
      <div class="corridor-replay-controls">
        ${step("previous", year - 1, tr("上一年", "Previous year"), "‹")}
        <input type="range" id="corridor-replay-year" min="1" max="${completedYears}" value="${year}" aria-valuetext="${corridorYearLabel(year)}">
        ${step("next", year + 1, tr("下一年", "Next year"), "›")}
      </div>
    </div>
    ${infrastructure ? corridorInfrastructurePanel(report, infrastructure) : ""}
    <div class="inline-actions corridor-replay-actions">
      ${!comparison && finished && activeCorridorScenario.id === mainCorridorScenarioId
        ? `<button class="secondary" type="button" data-corridor-action="campaign-results">${tr("经营成果", "Campaign results")}</button>` : ""}
      ${!comparison && !infrastructure && activeCorridorScenario.id === mainCorridorScenarioId
        ? `<button class="secondary" type="button" data-corridor-action="infrastructure-open">${localized(corridorInfrastructureLabel)}</button>` : ""}
      ${activeCorridorScenario.branchSaves && finished && !comparison ? `<button class="${orderRetry ? "secondary" : "primary"}" type="button"
        id="corridor-replay-fork" data-corridor-action="fork-year">${tr("从本年另开一局", "Branch from this year")}</button>` : ""}
      ${!comparison && corridorRun.branch?.kind === "market" && corridorCanCompareSource(corridorRun)
        ? `<button class="secondary" type="button" data-corridor-action="replay-source">
          ${tr("对照原市场", "Compare original market")}</button>` : ""}
      ${activeCorridorScenario.branchSaves ? `<button class="secondary" type="button" id="corridor-replay-compare" data-corridor-action="replay-compare"
        >${comparison ? tr("更换对照局", "Change save B") : tr("对比存档", "Compare saves")}</button>` : ""}
      ${comparison?.frame ? `<button class="secondary" type="button" id="corridor-replay-budget" data-corridor-action="replay-budget">
        ${tr("对照地区收支", "Compare accounts")}</button>`
        : `<button class="secondary" type="button" id="corridor-replay-report" data-corridor-action="replay-report">
          ${comparison ? tr("A 年度账目", "A year ledger") : tr("年度账目", "Year ledger")}</button>`}</div>
    <h3 id="corridor-replay-year-heading" tabindex="-1">${localized(report.event.label)}</h3>
    ${comparison ? corridorReplayComparisonPanel(comparison) : `${activeCorridorScenario.id === mainCorridorScenarioId
      ? corridorTransitChallengeBrief(report) + corridorFeederChallengeBrief(report) : ""}
      ${transit ? corridorPortFreightPanel(report, transit.node) : ""}
      ${corridorReplayHazardEvidence(report, annualChange)}
      ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorOrderServiceEvidence(report) : ""}
      ${reviews.length ? corridorOrderReviewEvidence(report, reviews) : ""}
      ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorRegionalIndustryPanel(report) : ""}
      ${report.flow.power ? corridorPowerReportMap(report) : ""}
      ${corridorReplayDispatchEvidence(report, dispatch)}
      ${annualChange ? corridorAnnualPanel(annualChange) : ""}
      ${report.contractResponses ? corridorContractResponsePanel(report) : ""}
      ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorCommissioningBrief(report) : ""}
      ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorProjectPerformanceBrief(report) : ""}
      ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorProjectOperationReport(report) : ""}
      ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorProductionPressurePanel(report) + corridorSettledFreightPanel(report) : ""}
      ${infrastructure ? "" : corridorReplayPlace(report)}${corridorReplayEvidence(report)}
      ${report.flow.qualifiedOrders ? corridorQualificationResult(report) : ""}`}
    <h3>${tr("关键年份", "Key years")}</h3><div class="corridor-replay-marks">${marks}</div>
    ${comparison || !finished ? "" : corridorReplayResult()}
  </section>`;
}

function corridorReplayDock(report, comparison) {
  if (corridorView.layer === "campaign-results") return corridorCampaignResultsDock();
  const button = `<button class="primary advance-button" type="button" id="corridor-replay-toggle" data-corridor-action="replay-toggle">${corridorReplayPlayLabel()}</button>`;
  const year = corridorYearLabel(report.year);
  const overview = corridorDockOverview(year, comparison ? tr("两局指标", "Comparison figures") : tr("回放数据", "Replay figures"), {review: "replay"});
  if (comparison) {
    const frame = comparison.frame;
    const side = corridorRun.side;
    return `${overview}<div class="dock-turn" id="corridor-turn-description"><strong>${tr("两局回放", "Compare saves")} · ${year}</strong>
      <small>${localized(report.event.label)}</small></div>
      <div class="dock-metrics" id="corridor-turn-metrics" style="--corridor-metrics:2" aria-label="${tr("差值 B − A", "Change B − A")}">
        <div class="dock-stat"><span>${tr("交付差值", "Freight change")}</span><strong>${frame ? signedIndex(frame.delivery[1].delivered - frame.delivery[0].delivered) : "—"}</strong></div>
        <div class="dock-stat"><span>${tr("本地资金差值", "Funds change")}</span><strong>${frame ? corridorSigned(frame.b.closing[side] - frame.a.closing[side]) : "—"}</strong></div>
      </div>${button}`;
  }
  const {delivered, orders, rate} = corridorReplayFreight(report);
  return `${overview}<div class="dock-turn" id="corridor-turn-description"><strong>${tr("地图回放", "Map replay")} · ${year}</strong>
    <small>${localized(report.event.label)}</small></div>
    <div class="dock-metrics" id="corridor-turn-metrics" style="--corridor-metrics:2" aria-label="${tr("已结算数据", "Settled figures")}">
      <div class="dock-stat"><span>${tr("全网交付", "Network delivered")}</span><strong>${delivered} / ${orders}
        <small>${orders ? percent(rate) : "—"}</small></strong></div>
      <div class="dock-stat"><span>${tr("本地期末资金", "Local closing funds")}</span><strong>${budgetPoints(report.closing[corridorRun.side])}</strong></div>
    </div>${button}`;
}
