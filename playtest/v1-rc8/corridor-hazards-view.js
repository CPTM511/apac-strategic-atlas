const corridorHazardTitles = {
  typhoon: {
    warning: ["台风预警", "Typhoon watch"],
    impact: ["台风登陆", "Typhoon landfall"],
    recovery: ["台风后复航", "Post-typhoon recovery"],
    restored: ["港口运力恢复", "Port capacity restored"],
  },
  earthquake: {
    impact: ["地震造成部分停产", "Earthquake disrupts production"],
    recovery: ["地震后复产", "Post-earthquake recovery"],
    restored: ["产线能力恢复", "Production capacity restored"],
  },
  tsunami: {
    impact: ["海啸警报与港口减容", "Tsunami impact"],
    recovery: ["海啸后复航", "Post-tsunami recovery"],
    restored: ["港铁运力恢复", "Port and rail capacity restored"],
  },
};

const corridorHazardRiskLabels = {
  typhoon: ["台风风险", "Typhoon exposure"],
  earthquake: ["地震风险", "Earthquake exposure"],
  tsunami: ["海啸风险", "Tsunami exposure"],
};
const corridorHazardRiskColors = {typhoon: "#f6ce89", earthquake: "#f6a99a", tsunami: "#a7dcf5"};

const corridorRailEarthquake = ({kind, node}) =>
  kind === "earthquake" && activeCorridorScenario.nodes[node]?.type === "rail";

function corridorHazardRiskSites(year = corridorVisibleYear()) {
  const scenario = activeCorridorScenario;
  const sites = scenario.naturalHazards?.[corridorRun?.hazardRules]?.sites;
  return Object.values(sites ?? {}).filter(({node}) =>
    scenario.nodes[node].point && corridorNodeOpen(scenario, node, year));
}

function corridorRouteHazards(route, year) {
  const scenario = activeCorridorScenario;
  const {side, hazardRules} = corridorRun;
  const sites = scenario.naturalHazards?.[hazardRules]?.sites;
  if (!sites || year !== corridorYear(corridorRun)) return [];
  const cargo = scenario.freight[route.cargo];
  const relevant = cargo?.owner === side || cargo?.buyer === side || route.path.some(id => {
    const {from, to} = scenario.edges[id];
    return scenario.nodes[from].owner === side || scenario.nodes[to].owner === side;
  });
  if (!relevant) return [];
  const limits = new Set(corridorRouteLimits(scenario, route));
  return Object.entries(sites).filter(([, {node, loss}]) => scenario.nodes[node].point && corridorNodeOpen(scenario, node, year) &&
    Object.keys(loss).some(limit => limits.has(limit)));
}

function corridorRouteHazardLinks(route, year) {
  const sites = corridorRouteHazards(route, year);
  if (!sites.length) return "";
  return `<div class="corridor-risk-sites" role="group" aria-label="${tr("这条线路的灾害风险", "Disaster risks on this route")}">
    ${sites.map(([id, {node, kind}]) => `<button type="button" class="corridor-limit" data-corridor-action="route-hazard" data-corridor-id="${id}">
      <span>${localized(activeCorridorScenario.nodes[node].label)}</span>
      <strong style="--risk-color:${corridorHazardRiskColors[kind]}">${localized(corridorHazardRiskLabels[kind])}</strong>
    </button>`).join("")}</div>`;
}

function corridorRouteDisasterImpact(id, report) {
  const {hazard, year} = report;
  const change = hazard?.impact?.routes.find(route => route.id === id);
  if (!change) return "";
  const facility = localized(activeCorridorScenario.nodes[hazard.node].label);
  const forecast = year > corridorRun.completedYears;
  return `<button type="button" class="corridor-limit" data-corridor-action="hazard-map" data-hazard-route-change="${id}"
    data-before="${change.before}" data-after="${change.after}">
    <span>${facility} · ${corridorHazardTitle(hazard)}
      <small>${forecast ? tr("无灾害减容 → 本年预估", "Without disaster losses → forecast")
        : tr("无灾害减容 → 本年结算", "Without disaster losses → settled")}</small></span>
    <strong>${format(change.before)} → ${corridorBatches(change.after)}</strong>
  </button>`;
}

function openCorridorRouteHazard(siteId) {
  const {selection, tab} = corridorView;
  if (tab !== "network" || selection?.type !== "corridor-route") return;
  const route = corridorRoutes(activeCorridorScenario)[selection.id];
  const entry = route && corridorRouteHazards(route, corridorViewedReport().year).find(([id]) => id === siteId);
  if (!entry) return;
  const {node} = entry[1];
  const routeStop = {...corridorTerminalSnapshot(), hazard: siteId, area: corridorView.area};
  Object.assign(corridorView, {layer: "hazard-risk", area: "overview", selection: {type: "corridor-node", id: node, routeStop}});
  state.open = true;
  renderCorridor();
  focusCorridorFacility(node, true, null);
  focusCorridorInspectorControl($(`[data-hazard-risk="${CSS.escape(siteId)}"] h3`));
}

function corridorHazardRiskOverview(sites) {
  const recurrence = activeCorridorScenario.naturalHazards?.[corridorRun?.hazardRules]?.recurrence;
  return `<section aria-labelledby="corridor-risk-heading">
    <h2 id="corridor-risk-heading" tabindex="-1">${tr("灾害风险", "Disaster risk")}</h2>
    <div class="corridor-risk-sites">${sites.map(({node, kind}) => {
      const {label, owner} = activeCorridorScenario.nodes[node];
      return `<button type="button" class="corridor-limit" data-corridor-action="hazard-risk-site" data-corridor-id="${node}">
        <span>${localized(label)}<small>${corridorRegionName(owner)}${owner === corridorRun.side ? ` · ${tr("本地设施", "Your facility")}` : ""}</small></span>
        <strong style="--risk-color:${corridorHazardRiskColors[kind]}">${localized(corridorHazardRiskLabels[kind])}</strong>
      </button>`;
    }).join("")}</div>
    ${recurrence ? `<p class="fine">${tr("一局最多遇到两场重大灾害，分别在预警或发生当年揭晓。",
      "Up to two major disasters can occur. Each is revealed when a warning is issued or the disaster strikes.")}</p>` : ""}</section>`;
}

function corridorHazardForecastBasis() {
  return tr("灾害按当回合已公布的预警与灾情计入推演。", "Forecasts use disaster alerts and impacts known this turn.");
}

function corridorHazardPreparationNotice(report, config) {
  const known = new Map();
  for (const {hazard} of corridorRun.history) if (hazard) known.set(hazard.id, hazard);
  if (report.hazard) known.set(report.hazard.id, report.hazard);
  if (known.size > 1) return "";
  const [first] = known.values();
  const window = first ? corridorHazardFollowupWindow(config, first) : null;
  const lastYear = first ? window?.lastYear ?? 0 : config.lastYear;
  if (report.year >= lastYear) return "";
  const scenario = activeCorridorScenario;
  const remaining = window?.sites.map(([, site]) => site) ?? Object.values(config.sites);
  return remaining.filter(({node, hardening}) =>
    scenario.nodes[node].owner === corridorRun.side && report.year >= scenario.projects[hardening].available &&
    !corridorRun.projects.some(({id}) => id === hardening)).map(({node, kind, hardening}) =>
    `<div class="corridor-local-decision corridor-event-notice" data-hazard-preparation="${node}">
      <span><strong>${localized(corridorHazardRiskLabels[kind])}</strong><small>${localized(scenario.nodes[node].label)}</small></span>
      <button type="button" class="secondary" data-corridor-action="facility-closeup" data-corridor-id="${node}"
        data-corridor-plot="plot/${scenario.projects[hardening].plot}">${tr("查看防护", "Review protection")}</button>
    </div>`).join("");
}

function corridorHazardTestActive(test) {
  const {selection, tab} = corridorView;
  return test === corridorView.hazardTest && state.mode === "corridor" && tab === "network" &&
    activeCorridorScenario === test.scenario && corridorRun === test.run && corridorVisibleYear() === corridorYear(test.run) &&
    selection?.type === "corridor-node" && selection.id === test.node;
}

function closeCorridorHazardTest() {
  corridorView.hazardTest?.controller?.abort();
  corridorView.hazardTest = null;
}

async function openCorridorHazardTest(id, exposure) {
  if (!corridorRun || corridorView.hazardTest?.controller) return;
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  const test = exposure ? corridorHazardExposureTestCase(scenario, run, id) : corridorProtectionTestCase(scenario, run, id);
  if (!test) return;
  const controller = new AbortController();
  const entry = {...test, scenario, run, controller};
  corridorView.hazardTest = entry;
  if (!corridorHazardTestActive(entry)) {
    closeCorridorHazardTest();
    return;
  }
  renderCorridor({keepScroll: true});
  try {
    await Promise.all(["corridor-planning.js", "corridor-forecast.js"].map(loadCorridorAsset));
    if (!corridorHazardTestActive(entry)) return;
    const key = exposure ? "exposureSite" : "protectionSite";
    const forecast = exposure ? corridorHazardExposureTestForecast : corridorProtectionTestForecast;
    entry.result = await runCorridorForecast({scenario, run, [key]: id}, controller.signal, () => forecast(scenario, run, id));
  } catch {
    entry.failed = true;
  } finally {
    entry.controller = null;
    if (corridorHazardTestActive(entry)) {
      renderCorridor({keepScroll: true});
      const target = entry.result ? "#corridor-protection-heading"
        : '[data-corridor-action="protection-test"], [data-corridor-action="hazard-exposure-test"]';
      const control = $(target);
      if (entry.result && exposure) focusCorridorInspectorControl(control);
      else control?.focus({preventScroll: true});
    }
  }
}

function corridorProtectionTestResult(test, site) {
  const scenario = test.scenario;
  const {unprotected, protected: hardened} = test.result;
  const side = test.run.side;
  const reports = [unprotected, hardened];
  const buildYear = corridorYearLabel(test.buildYear);
  const cost = budgetPoints(scenario.projects[site.hardening].cost);
  const rows = Object.keys(site.loss).map((id) =>
    [id, localized(scenario.limits[id]), ...reports.map((report) => format(report.flow.limits[id]))]);
  rows.push(["trade", tr("本地交付 · 批", "Local deliveries · lots"), ...reports.map((report) =>
    format(corridorLongMeasure(scenario.strategy, side, "trade", report)))]);
  rows.push(["budget", tr("本地期末资金", "Local closing funds"), ...reports.map((report) => budgetPoints(report.closing[side]))]);
  const [baseline, retrofitted] = reports.map(({flow, ledger: entries}) => ({flow, entries}));
  const impact = corridorCapacityImpact(scenario, baseline, retrofitted);
  const routes = corridorImpactRoutesByRelevance(impact).slice(0, 3);
  const routeCatalog = corridorRoutes(scenario);
  return `<div class="corridor-protection-result">
    <h4 id="corridor-protection-heading" tabindex="-1">${tr("防护推演", "Protection test")}</h4>
    <p>${tr(`两案均假设${corridorYearLabel(test.onset)}发生灾害，其余安排相同。加固案在${buildYear}投入 ${cost}。`,
      `Both plans assume a disaster in ${corridorYearLabel(test.onset)} and share the same other orders. The retrofit costs ${cost} in ${buildYear}.`)}</p>
    <table class="corridor-protection-table" aria-labelledby="corridor-protection-heading"><thead><tr>
      <th scope="col">${tr("受灾当年", "Impact year")}</th><th scope="col">${tr("未加固", "Unprotected")}</th>
      <th scope="col">${tr("已加固", "Retrofitted")}</th></tr></thead><tbody>
      ${rows.map(([id, label, before, after]) => `<tr data-protection-metric="${id}">
        <th scope="row">${label}</th><td>${before}</td><td>${after}</td></tr>`).join("")}
    </tbody></table>
    ${routes.length ? `<details class="corridor-details"><summary>${tr("查看货运分流", "See freight shifts")}</summary>
      ${routes.map(({id, before, after}) => `<div class="corridor-limit" data-protection-route="${id}">
        <span>${localized(routeCatalog[id].label)}</span><strong>${format(before)} → ${format(after)} ${tr("批", "lots")}</strong></div>`).join("")}</details>` : ""}
    <button type="button" class="secondary" data-corridor-action="protection-test-close"
      data-corridor-id="${test.id}">${tr("收起推演", "Close test")}</button>
  </div>`;
}

function corridorHazardExposureResult(test, current) {
  const {scenario, run, result: {baseline, affected, reserves}} = test;
  const {side} = run;
  const reports = [baseline, affected];
  const changes = Object.entries(scenario.freight)
    .filter(([, cargo]) => cargo.buyer === side)
    .map(([id, cargo]) => [id, localized(cargo.label), ...reports.map(({flow}) => flow.shipments[id].delivered)])
    .filter(([, , before, after]) => before !== after);
  const stores = corridorHazardExposureWarehouses(scenario, run, baseline, affected).filter(([id, {node}]) =>
    current.flow.stock?.[id] && (corridorFacilityScene(node) || atlasSurfaceByNode.has(node)));
  const rows = [
    ...changes.map(([id, label, ...lots]) => [id, label, ...lots.map(corridorBatches)]),
    ["trade", corridorLocalActivityLabel(scenario, side), ...reports.map((report) =>
      corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report)))],
    ["budget", tr("本地期末资金", "Local closing funds"), ...reports.map((report) => budgetPoints(report.closing[side]))],
  ];
  const onset = corridorYearLabel(test.onset);
  return `<div class="corridor-protection-result">
    <h4 id="corridor-protection-heading" tabindex="-1">${tr("跨区灾害演练", "Regional disruption drill")}</h4>
    <p class="fine corridor-exposure-assumption">${tr(`假设${onset}受灾 · 市场和安排相同`,
      `${onset} drill · same market and orders`)}</p>
    <table class="corridor-protection-table" aria-labelledby="corridor-protection-heading"><thead><tr>
      <th scope="col">${corridorRegionName(side)}</th><th scope="col">${tr("基准", "Baseline")}</th>
      <th scope="col">${tr("模拟受灾", "Disrupted")}</th></tr></thead><tbody>
      ${rows.map(([id, label, before, after]) => `<tr data-hazard-exposure-metric="${id}">
        <th scope="row">${label}</th><td>${before}</td><td>${after}</td></tr>`).join("")}
    </tbody></table>
    ${stores.map(([id, {node}]) => {
      const compare = reserves.find(({warehouse}) => warehouse === id);
      return `${compare ? corridorHazardReserveComparison(compare, scenario, onset) : ""}<button type="button"
        class="secondary corridor-hazard-warehouse" data-corridor-action="facility-closeup" data-corridor-id="${node}"
        data-corridor-warehouse="${id}">${tr(`安排${corridorWarehouseName(id)}`, `Manage ${corridorWarehouseName(id)}`)}</button>`;
    }).join("")}
    <button type="button" class="secondary" data-corridor-action="protection-test-close"
      data-corridor-id="${test.id}">${tr("收起演练", "Close drill")}</button>
  </div>`;
}

function corridorHazardReserveComparison({warehouse, mode, a, b, downstream}, scenario, onset) {
  const policy = localized(corridorStockModes[mode]);
  const expanded = $(`[data-hazard-reserve="${CSS.escape(warehouse)}"][open]`);
  const side = scenario.freight[scenario.warehouses[warehouse].product].owner;
  const rows = [
    ["delivered", corridorLocalActivityLabel(scenario, side), corridorBatches],
    ["spend", tr("累计补库支出", "Replenishment spend"), budgetPoints],
    ["opening", tr("受灾年初库存", "Opening stock at impact"), corridorBatches],
    ["drawn", tr("受灾当年领用", "Stock used at impact"), corridorBatches],
    ["cash", tr("本地期末资金", "Local closing funds"), budgetPoints],
  ];
  return `<details class="corridor-details corridor-hazard-reserve" data-hazard-reserve="${warehouse}" ${expanded ? "open" : ""}>
      <summary>${tr("比较备货与领用", "Compare reserve use")}
        <small>${format(a.delivered)} → ${corridorBatches(b.delivered)}</small></summary>
      <table class="corridor-protection-table"><thead><tr>
        <th scope="col">${corridorWarehouseName(warehouse)}</th><th scope="col">${tr("沿用安排", "Current plan")}</th>
        <th scope="col">${tr("备货并领用", "Prepare & use stock")}</th></tr></thead><tbody>
        ${rows.map(([id, label, display]) => `<tr data-hazard-reserve-metric="${id}">
          <th scope="row">${label}</th><td>${display(a[id])}</td><td>${display(b[id])}</td></tr>`).join("")}
        ${downstream.map(({id, a, b}) => `<tr data-hazard-reserve-cargo="${id}">
          <th scope="row">${localized(scenario.freight[id].label)}</th><td>${corridorBatches(a)}</td><td>${corridorBatches(b)}</td></tr>`).join("")}
      </tbody></table>
      <p class="fine">${tr(`从本年起采用「${policy}」，在假定受灾的${onset}改为优先动用。支出累计至该年。`,
        `Set the reserve policy to “${policy}” this turn. Switch to “Use stock first” at the simulated impact in ${onset}. Spend is cumulative through that year.`)}</p>
    </details>`;
}

function corridorFacilityHazardRisk(node, sites, works, report, selected) {
  const scenario = activeCorridorScenario;
  const current = report.year > corridorRun.completedYears;
  const owner = scenario.nodes[node].owner;
  const ownsFacility = owner === corridorRun.side;
  const reserveWorks = corridorHazardUsesProjectRelief(scenario, corridorRun)
    ? (scenario.developmentPaths?.[owner] ?? []).flatMap(path => path.projects) : [];
  return Object.entries(sites).filter(([, site]) => site.node === node).map(([id, site]) => {
    const project = scenario.projects[site.hardening];
    const work = works.find(({choices}) => choices.includes(site.hardening));
    const testPlan = current && (ownsFacility ? corridorProtectionTestCase(scenario, corridorRun, id)
      : corridorHazardExposureTestCase(scenario, corridorRun, id));
    const test = testPlan && corridorView.hazardTest?.id === id ? corridorView.hazardTest : null;
    const continuity = reserveWorks.map(workId => {
      const work = corridorProject(scenario, workId, corridorRun);
      const protection = Object.entries(site.loss).filter(([limit]) => work.relief?.[limit] > 0)
        .map(([limit, lost]) => localized(scenario.limits[limit]) + " " + corridorBatches(Math.min(lost, work.relief[limit])));
      return protection.length ? `<p class="fine" data-hazard-continuity-work="${workId}">
        <strong>${localized(work.label)}</strong><br>
        ${tr("投运后可抵消的最大减容", "Maximum loss offset once open")} · ${protection.join(" · ")}</p>` : "";
    }).join("");
    const notice = corridorRailEarthquake(site) ? tr("地震在发生回合揭晓。提前加固可保住南线换装能力，北线分流受多斯特克的运力限制。",
      "An earthquake is revealed in the turn it strikes. Reinforce the southern transfer yard in advance. Dostyk's spare capacity limits northern diversion.")
      : site.kind === "earthquake" ? tr("地震会在发生回合揭晓，提前完成加固可减轻停产。", "Earthquakes are revealed in the turn they strike. Retrofit in advance to reduce downtime.")
      : site.kind === "tsunami" ? tr("海啸可能在预警回合内到达，提前完成防护并备好原料。", "A tsunami can arrive in the turn it is announced. Complete protection and build input reserves in advance.")
      : tr("台风在登陆前一回合预警。预警年完成防台工程，可以减轻登陆时的运力损失。",
        "A typhoon watch comes one turn before landfall. Complete protection during the watch to reduce capacity losses.");
    return `<section class="corridor-hazard corridor-hazard-risk" data-hazard-risk="${id}" aria-label="${localized(corridorHazardRiskLabels[site.kind])}">
      <h3 tabindex="-1">${localized(corridorHazardRiskLabels[site.kind])}</h3>
      <p>${notice}</p>
      <div class="corridor-limit"><span>${localized(project.label)}${work ? `<small>${corridorWorksiteStatus(work)}</small>` : ""}</span>
        <strong>${budgetPoints(project.cost)}</strong></div>
      ${test?.result ? (ownsFacility ? corridorProtectionTestResult(test, site) : corridorHazardExposureResult(test, report)) : ""}
      ${test && !test.controller && !test.result ? `<p class="fine" role="status">${test.failed || !ownsFacility
        ? tr("推演暂时不可用，请重试。", "The test is temporarily unavailable. Try again.")
        : tr(`按当前安排，${corridorYearLabel(test.buildYear)}无法开工。`,
          `Under your current orders, the retrofit cannot start in ${corridorYearLabel(test.buildYear)}.`)}</p>` : ""}
      ${testPlan && !test?.result ? `<button type="button" class="secondary"
        data-corridor-action="${ownsFacility ? "protection-test" : "hazard-exposure-test"}"
        data-corridor-id="${id}" ${test?.controller ? 'disabled aria-busy="true"' : ""}>${test?.controller
          ? tr("正在推演…", "Running test…") : ownsFacility ? tr("比较防护方案", "Compare protection plans")
            : tr("估算本地影响", "Estimate local impact")}</button>` : ""}
      ${current && ownsFacility && work && work.key !== selected?.key ? `<button type="button" class="secondary" data-corridor-action="facility-plot"
        data-corridor-id="${work.key}">${tr("查看防护地块", "View protection plot")}</button>` : ""}
      <details class="corridor-details">
        <summary>${tr("加固效果与数据来源", "Protection effects and source")}</summary>
        <p class="fine">${tr("受灾首年的模拟减容 · 专项加固前／后", "Simulated loss on impact · Before / after dedicated retrofit")}</p>
        ${Object.entries(site.loss).map(([limit, lots]) => `<div class="corridor-limit" data-hazard-risk-limit="${limit}">
          <span>${localized(scenario.limits[limit])}</span>
          <strong>${format(lots)} / ${format(corridorHazardCapacityLoss(lots, 100, site.protection))}</strong></div>`).join("")}
        ${continuity}${continuity ? `<p class="fine">${tr("同年检修和灾害共用这些备用运力。", "Maintenance and disaster losses share this reserve within the year.")}</p>` : ""}
        <p class="fine">${corridorSourceLink(site.source, tr("现实暴露依据", "Evidence of real-world exposure"))}</p>
      </details>
    </section>`;
  }).join("");
}

function corridorHazardTitle(hazard) {
  const {kind, stage} = hazard;
  const rail = {
    impact: ["地震造成铁路减容", "Earthquake cuts rail capacity"],
    recovery: ["震后铁路抢修", "Post-earthquake rail recovery"],
    restored: ["铁路运力恢复", "Rail capacity restored"],
  };
  return localized(corridorRailEarthquake(hazard) ? rail[stage] : corridorHazardTitles[kind][stage]);
}

function corridorReportHazard(report) {
  const settled = corridorRun.history.at(-1);
  const {hazard} = report;
  if (!hazard || !settled || report.year !== settled.year + 1 ||
      corridorView.tab !== "report" || corridorView.year !== settled.year ||
      ["annual-change", "opening-impact"].includes(corridorView.layer)) return null;
  if (hazard.stage === "restored" && !corridorHazardRecoveryContext(activeCorridorScenario, corridorRun, report)) return null;
  const last = settled.hazard;
  return last?.id === hazard.id && last.stage === hazard.stage ? null : hazard;
}

function corridorDockHazard(report) {
  if (corridorView.tab !== "plan") return corridorReportHazard(report);
  const {hazard} = report;
  const repairQueued = hazard.paid > 0 && hazard.owner === corridorRun.side;
  return hazard.stage !== "restored" || repairQueued || corridorHazardRecoveryContext(activeCorridorScenario, corridorRun, report)
    ? hazard : null;
}

function showCorridorHazardPlan() {
  if (corridorView.tab !== "plan" || !state.open) {
    Object.assign(corridorView, {tab: "plan", year: null, layer: "flow", selection: null, capacityReview: null});
    state.open = true;
    renderCorridor();
  }
  const title = $("#corridor-hazard-title");
  focusCorridorInspectorControl(title, title?.closest(".corridor-hazard"));
}

async function openCorridorTurnHazard(fromDock) {
  if (!corridorRun || corridorFinished(corridorRun, activeCorridorScenario) || !["plan", "report"].includes(corridorView.tab)) return;
  const report = corridorResolve(corridorRun, activeCorridorScenario);
  const hazard = report.hazard && corridorDockHazard(report);
  if (!hazard) return;
  const handoff = fromDock ? '#development-dock [data-turn-hazard]'
    : '[data-advance-stop="hazard"] [data-corridor-action="advance-hazard"]';
  if (hazard.stage === "warning") await openCorridorLandfallImpact({handoff});
  else if (hazard.stage === "impact" && hazard.impact) openCorridorEventImpact("hazard", {handoff});
  else showCorridorHazardPlan();
}

function corridorHazardTurnButton(report, hazard) {
  const {kind, stage, node} = hazard;
  const short = {earthquake: ["地震灾情", "Earthquake"], tsunami: ["海啸灾情", "Tsunami"]};
  const ownRepairs = hazard.paid > 0 && hazard.owner === corridorRun.side;
  const title = stage === "restored" ? (ownRepairs ? tr("抢修待结算", "Repairs queued") : tr("预计恢复", "Recovery due"))
    : corridorHazardTitle(hazard);
  const label = stage === "restored" ? title : stage === "recovery" ? tr("灾后恢复", "Disaster recovery")
    : localized(short[kind] ?? corridorHazardTitles[kind][stage]);
  const place = localized(activeCorridorScenario.nodes[node].label);
  const year = corridorYearLabel(report.year);
  const map = stage === "warning" || stage === "impact" && hazard.impact;
  const description = map ? tr(`在地图查看${year}的${title} · ${place}`, `Map ${year} · ${title} · ${place}`)
    : tr(`查看${year}的${title} · ${place}`, `Review ${year} · ${title} · ${place}`);
  return `<button type="button" class="secondary corridor-turn-alert corridor-turn-hazard" data-corridor-action="advance-hazard"
    data-turn-hazard="${stage}" aria-label="${escape(description)}" title="${escape(description)}">${label}</button>`;
}

function corridorHazardMapButton(hazard) {
  return hazard.impact ? `<button type="button" class="secondary" data-corridor-action="hazard-map">
    ${tr("查看货运影响", "View freight impact")}</button>` : "";
}

function corridorHazardLocalImpact(hazard, {onMap = false} = {}) {
  const {impact} = hazard;
  if (!impact) return "";
  const {side} = corridorRun;
  const [route] = corridorImpactRoutesByRelevance(impact, {localOnly: true});
  const change = impact.cash[side];
  if (!route && !change) return "";
  return `<div class="corridor-hazard-local" data-hazard-local-impact="${side}">
    <div class="corridor-limit"><span>${corridorRegionName(side)}
      <small>${tr("减容造成的经营收支变化", "Operating cash impact")}</small></span>
      <strong data-hazard-local-cash>${corridorSigned(change)}</strong></div>
    ${onMap ? "" : route ? `<button type="button" class="secondary corridor-hazard-local-route"
      data-corridor-action="hazard-map" data-hazard-local-route="${route.id}"><span>
      <strong>${localized(corridorRoutes(activeCorridorScenario)[route.id].label)}</strong>
      <small>${tr("无减容 → 受灾 · 地图", "No loss → Disaster · Map")}</small></span>
      <span class="corridor-hazard-local-lots">${format(route.before)} → ${corridorBatches(route.after)}</span></button>`
      : corridorHazardMapButton(hazard)}
  </div>`;
}

function corridorHazardProtectionRetryButton(report) {
  const retry = corridorHazardProtectionRetry(activeCorridorScenario, corridorRun, report);
  if (!retry) return "";
  const year = corridorYearLabel(retry.year);
  return `<button type="button" class="secondary" data-corridor-action="fork-hazard-protection" data-corridor-id="${report.year}">
    ${tr(`重试灾前防护 · ${year}`, `Retry protection · ${year}`)}</button>`;
}

function corridorEndingHazards() {
  const scenario = activeCorridorScenario;
  const impacts = corridorRun.history.filter(({hazard}) => hazard?.stage === "impact");
  if (!impacts.length) return "";
  return `<h4>${tr("本局灾害", "Disasters this campaign")}</h4>
    <div class="corridor-assessment-years">${impacts.map(({hazard, year}) => {
      const {node, owner} = hazard;
      const {label, limit} = scenario.nodes[node];
      const loss = hazard.impact?.limits.find(({id}) => id === limit);
      return `<button type="button" class="secondary" data-ending-hazard="${hazard.id}" data-corridor-action="open-replay"
        data-corridor-id="${year}" data-corridor-replay-jump="true"><span>
        <b>${localized(label)} · ${corridorHazardTitle(hazard)}</b>
        <small>${corridorYearLabel(year)}${owner === corridorRun.side ? ` · ${tr("本地设施", "Your facility")}` : ""}</small></span>
        ${loss ? `<span>${format(loss.before)} → ${corridorBatches(loss.after)}</span>` : ""}
        <span aria-hidden="true">›</span></button>`;
    }).join("")}</div>`;
}

function corridorHazardStockDrawButton(option, action, primary = false) {
  const review = option.stock.choice === "cancel-draw";
  return `<button type="button" class="${primary ? "primary" : "secondary"} corridor-hazard-draw" ${action} data-corridor-option="${option.key}">
    ${review ? tr("复核本年领用", "Review this year's draw") : tr("比较本年领用", "Compare using reserves this year")}</button>`;
}

function corridorHazardSupplyResponse(report, forecast, {onMap = false, landfall = false} = {}) {
  const scenario = activeCorridorScenario;
  const exposure = corridorHazardSupplyExposure(scenario, report, corridorRun.side);
  const choices = forecast && corridorHazardSupplyOptions(scenario, corridorRun, report, exposure);
  if (!exposure.length && !choices?.length) return "";
  const hasAid = choices && choices.some(({type}) => type === "hazard-aid");
  const local = report.hazard?.owner === corridorRun.side;
  const label = report.hazard?.stage === "restored" ? tr("比较恢复后的采购", "Compare sourcing after recovery")
    : hasAid ? (local ? tr("比较恢复方案", "Compare recovery options") : tr("比较供货与复产", "Compare supply and restart"))
    : tr("比较替代供货", "Compare supply alternatives");
  const action = onMap ? 'data-corridor-action="hazard-supply-plan"' : 'data-corridor-action="open-planner" data-corridor-id="hazard"';
  const reserves = choices ? choices.filter(({stock}) => stock && corridorStockDrawChoices.includes(stock.choice)) : [];
  return `<div class="corridor-hazard-supply" data-hazard-supply-response>
    ${exposure.length ? `<p class="fine">${landfall ? tr("本地原料到货 · 无台风减容 → 登陆年预估", "Your incoming supplies · Without typhoon losses → Landfall forecast")
      : tr("本地原料到货 · 无灾害减容 → 本年", "Your incoming supplies · Without disaster losses → This year")}</p>` : ""}
    ${exposure.map(({cargo, before, after}) => `<div class="corridor-limit" data-hazard-incoming="${cargo}">
      <span>${localized(scenario.freight[cargo].label)}</span>
      <strong>${format(before)} → ${format(after)} ${tr("批", "lots")}</strong></div>`).join("")}
    ${reserves.map((option, index) => {
      const {warehouse} = option.stock;
      const {opening, lost, drawn, emergencyDraw} = report.flow.stock[warehouse];
      return `<div class="corridor-hazard-reserve" data-hazard-reserve-choice="${warehouse}">
        <div class="corridor-limit"><span>${corridorWarehouseName(warehouse)}
          <small>${emergencyDraw ? tr("已安排 · 预计领用", "Scheduled · Expected draw") : tr("本年可用库存", "Stock available this year")}</small></span>
          <strong>${corridorBatches(emergencyDraw ? drawn : opening - lost)}</strong></div>
        ${corridorHazardStockDrawButton(option, action, index === 0)}</div>`;
    }).join("")}
    ${choices?.length ? `<button type="button" class="${reserves.length ? "secondary" : "primary"}" ${action}>${label}</button>` : ""}
  </div>`;
}

function corridorHazardAidResult(aid, forecast, controls = false) {
  if (!aid) return "";
  const title = aid.reason ? tr("复产报价未达成", "Restart offer declined") : forecast
    ? tr("预计接受复产报价", "Partner expected to accept") : tr("临时复产已结算", "Temporary restart settled");
  const amountLabel = aid.reason ? tr("拟出资", "Offered") : forecast ? tr("预计出资", "Expected share") : tr("实付", "Paid");
  const deliveries = ({cargo, before, after}, marker) => `<div class="corridor-limit" ${marker}>
    <span>${localized(activeCorridorScenario.freight[cargo].label)}</span>
    <strong>${format(before)} → ${format(after)} ${tr("批", "lots")}</strong></div>`;
  return `<section class="corridor-restart" data-hazard-aid="${aid.reason ? "declined" : forecast ? "proposed" : "settled"}">
    <h4>${title}</h4>
    ${deliveries(aid, "data-hazard-aid-arrivals")}
    ${aid.finished ? deliveries(aid.finished, "data-hazard-aid-finished") : ""}
    ${Object.entries(aid.shares).map(([side, points]) => `<div class="corridor-limit" data-hazard-aid-share="${side}">
      <span>${corridorRegionName(side)} · ${amountLabel}</span><strong>${budgetPoints(points)}</strong></div>`).join("")}
    ${aid.reason ? `<p class="fine">${corridorReasonText(aid.reason)} ${tr("双方本年支出 0 点。", "Both regions pay 0 points.")}</p>` : ""}
    ${controls && forecast && corridorRun.side === (aid.proposer ?? aid.partner) ? `<button type="button" class="secondary"
      data-corridor-action="withdraw-hazard-aid">${tr("撤回报价", "Withdraw offer")}</button>` : ""}
  </section>`;
}

function corridorHazardSummary(hazard, forecast = false) {
  const onset = corridorYearLabel(hazard.onset);
  const restored = corridorYearLabel(hazard.restoredYear);
  const capacity = hazard.kind === "earthquake" && !corridorRailEarthquake(hazard)
    ? tr("产能", "production capacity") : tr("运力", "freight capacity");
  if (hazard.stage === "warning") {
    return tr(`预计${onset}登陆。`, `Landfall is expected in ${onset}.`);
  }
  if (hazard.stage === "restored") {
    if (forecast && hazard.paid && hazard.owner !== corridorRun.side) {
      const owner = corridorRegionName(hazard.owner);
      const cost = budgetPoints(hazard.paid);
      return tr(`${owner}本年安排 ${cost} 抢修，预计结算时恢复受损${capacity}。`,
        `${owner} plans ${cost} in repairs this year. The lost ${capacity} is expected to return at settlement.`);
    }
    if (forecast) return hazard.paid ? tr(`本年安排 ${budgetPoints(hazard.paid)} 抢修，预计结算时恢复受损${capacity}。`,
      `This year's scheduled repairs cost ${budgetPoints(hazard.paid)}. The lost ${capacity} is expected to return at settlement.`)
      : tr(`受损${capacity}预计${restored}恢复。`, `The lost ${capacity} is expected to return in ${restored}.`);
    return hazard.paid ? tr(`本年抢修投入 ${budgetPoints(hazard.paid)}，受损${capacity}已恢复。`,
      `This year’s repairs cost ${budgetPoints(hazard.paid)} and restored the lost ${capacity}.`)
      : tr(`受损${capacity}已于${restored}恢复。`, `The lost ${capacity} returned in ${restored}.`);
  }
  const notice = hazard.stage !== "impact" ? "" : hazard.kind === "earthquake"
    ? tr("本年突发地震。", "The earthquake strikes this year without a prior turn of warning. ")
    : hazard.kind === "tsunami" ? tr("海啸在本年预警并造成港铁减容。已存的煤可继续供给钢厂。",
      "The warning and port disruption fall within this turn. Stored coal can still supply the steel mill. ") : "";
  return notice + tr(`按当前安排，预计${restored}恢复受损${capacity}。`,
    `Under the current plan, ${capacity} is expected to return in ${restored}.`);
}

function corridorHazardRecoveryComparison(report, forecast = false) {
  const scenario = activeCorridorScenario;
  const context = corridorHazardRecoveryContext(scenario, corridorRun, report);
  if (!context) return "";
  const {before, disrupted, cargos, limit} = context;
  const reports = [before, disrupted, report];
  const headings = [tr("灾前", "Before"), tr("受灾", "Hit"), forecast ? tr("恢复预估", "Forecast") : tr("恢复实绩", "Recovered")];
  const line = (id, name, select) => `<tr data-recovery-metric="${id}"><th scope="row">${name}</th>
    ${reports.map(row => `<td>${format(select(row))}</td>`).join("")}</tr>`;
  return `<div class="corridor-hazard-recovery" data-hazard-recovery="${report.hazard.id}">
    <table class="corridor-protection-table" aria-label="${tr("灾前、受灾和恢复货运对照（批）", "Freight before, during and after the disruption (lots)")}">
      <thead><tr><th scope="col">${tr("批", "Lots")}</th>${reports.map(({year}, i) =>
        `<th scope="col"><span>${headings[i]}</span><span>${corridorYearLabel(year)}</span></th>`).join("")}</tr></thead>
      <tbody>
        ${line(limit, localized(scenario.limits[limit]), ({flow}) => flow.limits[limit])}
        ${cargos.map(id => line(id, localized(scenario.freight[id].label), ({flow}) => flow.shipments[id].delivered)).join("")}
        ${report.hazard.owner === corridorRun.side ? line("local-deliveries", tr("本地交付", "Local deliveries"),
          row => corridorLongMeasure(scenario.strategy, corridorRun.side, "trade", row)) : ""}
      </tbody>
    </table>
    <p class="fine">${tr("交付量取决于各年的订单与采购安排。", "Deliveries reflect each year's orders and sourcing.")}</p>
  </div>`;
}

function corridorHazardControls(report, site, forecast) {
  const {hazard, year} = report;
  if (hazard.owner !== corridorRun.side) return "";
  const action = (type, id, label, primary = false) =>
    `<button type="button" class="${primary ? "primary" : "secondary"}" data-corridor-action="${type}"
      data-corridor-id="${id}">${label}</button>`;
  if (!forecast) {
    if (year !== corridorRun.completedYears || year + 1 >= hazard.recovery || year >= hazard.restoredYear) return "";
    return action("tab", "plan", hazard.stage === "warning" ? tr("安排登陆年发运", "Plan landfall dispatch")
      : tr("查看本年抢修方案", "Review this year's repairs"));
  }
  const scenario = activeCorridorScenario;
  const planned = corridorRun.draft.project;
  const project = hazard.stage === "warning" ? site.hardening
    : hazard.stage === "recovery" || hazard.paid ? site.repair : null;
  let construction = "";
  let comparison = false;
  if (project && planned === project) {
    construction = action("cancel", project, tr("撤回本年工程", "Cancel this year's work"));
  } else if (project && !corridorRun.projects.some(({id}) => id === project)) {
    const reason = corridorProjectReason(corridorRun, corridorRun.side, project, scenario);
    if (reason) construction = `<p class="fine">${corridorReasonText(reason)}</p>`;
    else {
      const cost = budgetPoints(scenario.projects[project].cost);
      const label = project === site.hardening ? tr(`安排加固 · ${cost}`, `Harden port · ${cost}`)
        : tr(`安排抢修 · ${cost}`, `Order repair · ${cost}`);
      construction = action("order", project, label, true);
      comparison = true;
    }
  }
  if (!site.fallback) {
    const stock = site.warehouse && report.flow.stock[site.warehouse];
    const draw = stock && ["impact", "recovery"].includes(hazard.stage) &&
      corridorStockDrawOption(corridorRun, site.warehouse, stock.opening - stock.lost);
    const compare = hazard.stage !== "warning" && comparison && !corridorHazardAidOffer(scenario, corridorRun, hazard);
    return construction + (compare ?
      action("open-planner", "hazard", tr("比较应对方案", "Compare responses")) : "") +
      (draw ? corridorHazardStockDrawButton(draw, 'data-corridor-action="open-planner" data-corridor-id="hazard"') : "") +
      (stock ? action("tab", "network", tr("查看原料储备", "Review input reserves")) : "");
  }
  const alternate = scenario.dispatch[hazard.owner].options[site.fallback];
  const route = alternate.routes[0];
  const bookable = hazard.stage === "warning" && corridorPriorityOffer(route, year, true);
  const current = corridorRun.draft.dispatch === site.fallback;
  const canReroute = hazard.stage === "impact" || hazard.stage === "recovery";
  const routing = bookable ? action("route-booking", route, tr("查看备用舱位", "View alternate slots"))
    : canReroute || hazard.paid
      ? action("dispatch", current ? "auto" : site.fallback, current ? tr("恢复自动发运", "Use automatic dispatch")
        : localized(alternate.label)) : "";
  return construction + (hazard.stage !== "warning" && (comparison || canReroute)
    ? action("open-planner", "hazard", tr("比较应对方案", "Compare responses")) : "") + routing;
}

function corridorWarningBooking(report, site) {
  const {quote, request, hazard} = report;
  const route = quote?.next?.route;
  const routes = activeCorridorScenario.dispatch?.[hazard.owner]?.options[site.fallback]?.routes;
  if (!request || !routes?.includes(route)) return "";
  const {id, lots, fee, held} = quote.next;
  const name = localized(activeCorridorScenario.routes[route].label);
  const verdict = request.accepted ? tr(`预计签约 · 锁款 ${budgetPoints(held)}`, `Expected to sign · Hold ${budgetPoints(held)}`)
    : corridorReasonText(request.reason);
  return `<div class="corridor-limit" data-warning-booking="${id}">
    <span>${name}<small>${corridorBatches(lots)} · ${format(fee)} ${tr("点／批", "pts/lot")} · ${verdict}</small></span>
    <button type="button" class="secondary" data-corridor-action="hazard-withdraw-booking" data-corridor-id="${id}">
      ${tr("撤回预约", "Withdraw")}</button></div>`;
}

function corridorHazardBerthsButton({node}) {
  const site = corridorTerminalSites[node];
  if (!site?.history) return "";
  const label = site.approach ? tr("查看铁路换装场", "Inspect rail transfer yard")
    : site.transfer ? tr("查看海铁场站", "Inspect rail and sea terminal") : tr("查看港区泊位", "Inspect terminal berths");
  return `<button type="button" class="secondary" data-corridor-action="hazard-berths" data-corridor-id="${node}">${label}</button>`;
}

function corridorHazardPanel(report, forecast, {atFacility = false, annualChange} = {}) {
  const hazard = report.hazard;
  if (!hazard) return "";
  const scenario = activeCorridorScenario;
  const site = scenario.naturalHazards[hazard.rules].sites[hazard.id];
  const watch = forecast && hazard.stage === "warning";
  const prepare = watch && corridorHazardWarningPlans(scenario, corridorRun, hazard).length;
  const facility = localized(scenario.nodes[hazard.node].label);
  const pendingRestoration = forecast && hazard.stage === "restored" && report.year === hazard.restoredYear;
  const title = pendingRestoration ? tr("预计本年恢复", "Recovery expected this year") : corridorHazardTitle(hazard);
  const {impact} = hazard;
  const localImpact = corridorHazardLocalImpact(hazard);
  const losses = impact?.limits.filter(({id}) => Object.hasOwn(site.loss, id)) ?? [];
  const alternate = site.fallback ? scenario.dispatch[hazard.owner].options[site.fallback].routes[0] : null;
  const route = alternate && report.flow.routes[alternate];
  const stock = site.warehouse ? report.flow.stock[site.warehouse] : null;
  const regionCash = impact && Object.entries(impact.cash).filter(([, delta]) => delta)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const [sourceLabel, sourceUrl] = scenario.sources[site.source];
  return `<section class="corridor-hazard" data-hazard="${hazard.id}" data-hazard-stage="${hazard.stage}"
    ${pendingRestoration ? "data-hazard-restoration-pending" : ""} ${atFacility ? "data-facility-hazard" : ""} aria-labelledby="corridor-hazard-title">
    <div class="corridor-hazard-head">
      <h3 id="corridor-hazard-title" tabindex="-1">${title}${atFacility ? "" : ` <small>${facility}</small>`}</h3>
      ${atFacility ? "" : `<button type="button" class="secondary" data-corridor-action="regional-map" data-corridor-id="${hazard.node}">${tr("定位设施", "Locate facility")}</button>`}
    </div>
    ${localImpact}
    <p>${corridorHazardSummary(hazard, pendingRestoration)}</p>
    ${corridorHazardRecoveryComparison(report, forecast)}
    ${losses.map(({id, before, after}) => `<div class="corridor-limit" data-hazard-limit="${id}"><span>${localized(scenario.limits[id])}</span>
      <strong>${format(before)} → ${format(after)}</strong></div>`).join("")}
    ${impact ? `<div class="corridor-limit"><span>${corridorRegionName(hazard.owner)} ${tr("交付量", "deliveries")}</span>
      <strong>${format(impact.localTrade[0])} → ${format(impact.localTrade[1])} ${tr("批", "lots")}</strong></div>` : ""}
    ${route && impact ? `<div class="corridor-limit"><span>${localized(scenario.routes[alternate].label)}</span>
      <strong>${format(route.lots)} / ${format(route.capacity)} ${tr("批", "lots")}</strong></div>` : ""}
    ${impact?.supply && (hazard.owner === corridorRun.side || scenario.freight[site.dependentCargo].buyer !== corridorRun.side)
      ? `<div class="corridor-limit" data-hazard-supply="${site.dependentCargo}"><span>${localized(scenario.freight[site.dependentCargo].label)}</span>
      <strong>${format(impact.supply[0])} → ${format(impact.supply[1])} ${tr("批", "lots")}</strong></div>` : ""}
    ${stock && impact ? `<div class="corridor-limit" data-hazard-stock="${site.warehouse}"><span>${localized(scenario.warehouses[site.warehouse].label)}
      <small>${forecast && stock.emergencyDraw ? tr("已安排本年优先领用 · 年初库存 / 预计领用", "Draw scheduled this year · Opening stock / expected draw")
        : forecast ? tr("年初库存 / 预计领用", "Opening stock / expected draw") : tr("年初库存 / 已领用", "Opening stock / drawn")}</small></span>
      <strong>${format(stock.opening)} / ${format(stock.drawn)} ${tr("批", "lots")}</strong></div>` : ""}
    ${hazard.hardened && hazard.stage !== "restored" ? `<p class="fine">${localized(scenario.projects[site.hardening].label)} · ${tr("已投用", "In service")}</p>` : ""}
    ${corridorHazardSupplyResponse(report, forecast)}
    ${corridorHazardAidResult(hazard.aid, forecast, true)}
    ${watch ? corridorWarningBooking(report, site) : ""}
    <div class="inline-actions corridor-hazard-actions">
      ${atFacility ? "" : corridorHazardBerthsButton(hazard)}
      ${prepare ? `<button type="button" class="primary" data-corridor-action="open-planner" data-corridor-id="hazard">
        ${tr("比较登陆前安排", "Compare landfall preparations")}</button>` : ""}
      ${watch ? `<button type="button" class="secondary" data-corridor-action="hazard-landfall-map">
        ${tr("预览登陆年货运", "Preview landfall freight")}</button>` : ""}
      ${corridorHazardControls(report, site, forecast)}${localImpact ? "" : corridorHazardMapButton(hazard)}${corridorAnnualHazardButton(annualChange)}
      ${!forecast && corridorView.tab === "report" ? corridorHazardProtectionRetryButton(report) : ""}</div>
    <details class="corridor-details">
      <summary>${impact ? tr("跨区账目与模拟依据", "Regional accounts and model basis") : tr("模拟依据", "Model basis")}</summary>
      ${impact ? `<p class="fine">${tr("对照使用相同的订单、工程、采购和发运安排，比较灾害减容的影响。",
        "Both cases keep orders, construction, sourcing and dispatch fixed to show the effect of capacity losses.")}</p>
        <div class="corridor-limit"><span>${tr("全网交付", "Network deliveries")}</span>
          <strong>${format(impact.networkTrade[0])} → ${format(impact.networkTrade[1])} ${tr("批", "lots")}</strong></div>
        ${regionCash.map(([id, delta]) => `<div class="corridor-limit" data-hazard-cash="${id}">
          <span>${corridorRegionName(id)}</span><strong>${corridorSigned(delta)}</strong></div>`).join("")}` : ""}
      <p class="fine">${tr("灾害地点和发生年份由战役种子抽取。能力损失、修复工期和费用采用游戏参数。",
        "The campaign seed draws the affected site and year. Capacity losses, repair times and costs are game parameters.")}</p>
      <p class="fine"><a href="${escape(sourceUrl)}" target="_blank" rel="noopener noreferrer">${localized(sourceLabel)}</a></p>
    </details>
  </section>`;
}
