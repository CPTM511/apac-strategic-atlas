async function showCorridorContractImpact(scenario, run, year, group, kind, fromTurn) {
  const previous = corridorView.contractImpact;
  const cached = previous?.run === run && previous.scenario === scenario && previous.year === year && previous.asOf === year && previous.group === group && previous.kind === kind
    ? previous.result : null;
  const origin = corridorReviewOrigin(fromTurn ? '#development-dock [data-turn-decision="port-response"]' : null);
  if ((kind === "project" || fromTurn) && ready) {
    origin.camera = {center: engine.map.getCenter(), zoom: engine.map.getZoom()};
  }
  if (fromTurn) origin.area = corridorView.area;
  const impact = {scenario, run, year, asOf: year, group, kind, fromTurn, origin, result: cached,
    review: cached ? previous.review : null, controller: null, failed: false};
  Object.assign(corridorView, {contractImpact: impact, tab: "contract-impact", year: year <= run.completedYears ? year : null,
    selection: null, notice: null, ...(corridorHasFreightImpactMap(kind) ? {layer: "response-impact"} : {})});
  state.open = true;
  if (cached) renderCorridor();
  const pending = cached ? null : calculateCorridorContractImpact(impact);
  focusCorridorInspectorControl($("#corridor-contract-impact-heading"));
  await pending;
}

async function calculateCorridorContractImpact(impact) {
  if (impact.controller || impact.result) return;
  const {scenario, run, year, group, kind} = impact;
  const controller = new AbortController();
  impact.controller = controller;
  impact.failed = false;
  renderCorridor({keepScroll: true});
  const current = () => !controller.signal.aborted && state.mode === "corridor" && corridorView.tab === "contract-impact" &&
    impact === corridorView.contractImpact && scenario === activeCorridorScenario && run === corridorRun;
  try {
    const contractImpact = {year, group, kind: kind === "project" && impact.review ? "project-year" : kind};
    const forecast = () => corridorContractImpactCalculation(scenario, run, contractImpact);
    const result = await runCorridorForecast({scenario, run, contractImpact}, controller.signal, forecast);
    if (current()) {
      if (result?.review) impact.review = result.review;
      impact.result = result?.impact ?? result;
      impact.failed = !result;
    }
  } catch {
    if (current()) impact.failed = true;
  } finally {
    if (impact.controller === controller) impact.controller = null;
  }
  if (current()) {
    const yearControl = document.activeElement?.id === "corridor-project-impact-year";
    const focus = document.activeElement?.id === "corridor-contract-impact-heading" ||
      document.activeElement?.dataset.corridorAction === "contract-impact-retry";
    renderCorridor({keepScroll: true});
    if (yearControl || focus) $(yearControl ? "#corridor-project-impact-year" : "#corridor-contract-impact-heading")?.focus({preventScroll: true});
    $("#development-announcement").textContent = impact.failed ? tr("对照暂不可用。", "Comparison is unavailable.")
      : tr("对照已计算。", "Comparison is ready.");
  }
}

async function selectCorridorProjectImpactYear(year) {
  const impact = corridorView.contractImpact;
  if (impact?.kind !== "project" || !impact.review || year === impact.year || !Number.isInteger(year) ||
      year < impact.review.opens || year > impact.asOf) return;
  impact.controller?.abort();
  Object.assign(impact, {year, result: null, controller: null});
  Object.assign(corridorView, {year, selection: null});
  const calculation = calculateCorridorContractImpact(impact);
  $("#corridor-project-impact-year")?.focus({preventScroll: true});
  await calculation;
}

function closeCorridorContractImpact() {
  const {origin, group, asOf, kind, controller} = corridorView.contractImpact;
  controller?.abort();
  Object.assign(corridorView, {tab: origin.tab, year: origin.year, selection: origin.selection, layer: origin.layer,
    ...(origin.area ? {area: origin.area} : {})});
  state.open = origin.open;
  renderCorridor();
  if (ready && origin.camera) engine.map.jumpTo({...origin.camera, padding: padding()});
  const action = corridorHasFreightImpactMap(kind) ? kind + "-impact" : "contract-impact";
  const id = group ? `[data-corridor-id="${group}"]` : "";
  const trigger = origin.trigger ? $(origin.trigger)
    : $(`[data-corridor-action="${action}"][data-corridor-year="${asOf}"]${id}:not([data-turn-decision])`);
  if (origin.trigger && trigger?.classList.contains("corridor-turn-shortcut")) {
    $("#development-dock .corridor-dock-overview")?.setAttribute("aria-expanded", "true");
  }
  const details = trigger?.closest("details");
  if (details) details.open = true;
  $("#inspector").scrollTop = origin.scroll;
  trigger?.focus({preventScroll: true});
}

function corridorTransitImpactAvailable({kind, year, origin, result, fromTurn}) {
  if (kind !== "response" || (!fromTurn && origin.tab !== "plan") || year !== corridorYear(corridorRun) || !result) return false;
  const scenario = activeCorridorScenario;
  const {side} = corridorRun;
  const role = scenario.strategy.roles[side];
  return role.measure === null && (result.cash[side] || result.before.used[role.primary] !== result.after.used[role.primary]) &&
    corridorPlanOptions(scenario, corridorRun, "transit-response").length > 1;
}

function corridorTransitPlannerOrigin() {
  if (corridorView.tab !== "contract-impact" || !corridorTransitImpactAvailable(corridorView.contractImpact)) return null;
  return {...corridorReviewOrigin('[data-corridor-id="transit-response"]'), area: corridorView.area,
    camera: corridorTerminalSnapshot().camera};
}

function closeCorridorTransitPlanner() {
  const origin = corridorView.planner.transitOrigin;
  cancelCorridorForecast();
  Object.assign(corridorView, {tab: origin.tab, area: origin.area, planner: null});
  state.open = origin.open;
  restoreCorridorTerminalSnapshot(origin);
  $("#inspector").scrollTop = origin.scroll;
  $(origin.trigger)?.focus({preventScroll: true});
}

function corridorTransitResponsePanel(displayed) {
  const {left, right, comparison, year, routes} = displayed;
  const {a, b, options, transitResponse, first, last} = comparison;
  const {limit, award, markets} = transitResponse;
  const {side} = corridorRun;
  const scenario = activeCorridorScenario;
  const measures = [
    ["port-use", localized(scenario.limits[limit]), ({flow}) => `${format(flow.used[limit])} / ${format(flow.limits[limit])}`],
    ["freight-receipts", tr("运费收入", "Freight receipts"), report => budgetPoints(corridorTransitReceipts(report, side))],
    ["closing-funds", tr("期末资金", "Closing funds"), ({closing}) => budgetPoints(closing[side])],
  ];
  const cases = [a, b];
  const forReview = (branch, id) => branch.reports[0].nextReview.markets.find(market => market.id === id).rows;
  const supplierRows = markets.flatMap(id => {
    const candidates = scenario.contractMarkets.groups[id];
    return candidates.cargos.map(cargo => {
      const {owner} = scenario.freight[cargo];
      const values = cases.map(branch => {
        const {base, change} = forReview(branch, id).find(row => row.cargo === cargo);
        return corridorBatches(base + change);
      });
      return ["award-" + cargo, `${corridorRegionName(owner)} · ${localized(candidates.label)}`, ...values];
    });
  });
  const regional = cases.map(({reports: [report]}) => {
    const decisions = report.contractResponses?.filter(({market}) => markets.includes(market));
    return decisions?.length ? decisions.map(corridorContractResponseLabel).join(" · ") : tr("维持原经营安排", "Keeps existing operations");
  });
  return `<section class="corridor-planning-panel" data-transit-response-year="${year}" aria-labelledby="corridor-transit-response-heading">
    <h2 id="corridor-transit-response-heading" tabindex="-1">${tr("港口应对对照", "Compare port responses")}</h2>
    <p class="subhead">${corridorRegionName(side)} · ${corridorYearLabel(first)}–${corridorYearLabel(last)}</p>
    <div class="corridor-planning-choices">${corridorPlanningOptionBlock(a, options, "a", false, true)}
      ${corridorPlanningOptionBlock(b, options, "b", false)}</div>
    ${corridorForecastYearPicker(displayed)}
    ${corridorStrategyTable(corridorYearLabel(year), measures.map(([id, label, select]) => [id, label, select(left), select(right)]))}
    <p class="fine">${localized(left.event.label)}</p>
    ${corridorStrategyTable(tr(`第 ${award} 年获配订单`, `Year ${award} awarded orders`), supplierRows.concat([
      ["regional-response", tr(`第 ${first} 年地区应对`, `Year ${first} regional response`), ...regional]]))}
    ${corridorPlanningPlace(displayed)}
    ${routes.length ? `<details class="corridor-details" open><summary>${tr("线路交付变化", "Deliveries by route")}</summary>
      ${corridorPlanningRouteChanges(routes)}</details>` : ""}
    <p class="fine">${tr("两案按各自货流重新计算各地经营应对。采用方案会保存本年工程或提案。",
      "Regional decisions follow the freight in each plan. Applying saves this year’s build or proposal.")}</p>
    <p class="fine">${corridorHazardForecastBasis()}</p>
  </section>`;
}

function corridorTransitResponseDock(displayed) {
  const {year, left, right, comparison} = displayed;
  const {limit} = comparison.transitResponse;
  const {side} = corridorRun;
  return `<div class="dock-turn"><strong>${tr("港口应对", "Port response")} · ${corridorYearLabel(year)}</strong></div>
    <div class="dock-metrics corridor-planning-metrics" style="--corridor-metrics:2">
      <div class="dock-stat"><span>${tr("港口处理量（批）", "Port throughput (lots)")}</span>
        <strong>${format(left.flow.used[limit])} → ${format(right.flow.used[limit])}</strong></div>
      <div class="dock-stat"><span>${tr("期末资金", "Closing funds")}</span>
        <strong>${format(left.closing[side])} → ${format(right.closing[side])}</strong></div></div>
    ${corridorComparisonBackButton(corridorView.planner)}`;
}

function corridorContractFreightMap(report, {result, kind}) {
  if (!result) return corridorMapState(report, {layer: "flow"});
  const {layer, selection} = corridorView;
  const before = layer === "response-before";
  const snapshot = {...report, flow: before ? result.before : result.after};
  const capacityStage = selection?.routeCapacity;
  if (corridorProjectImpactKind(kind)) {
    if (before) snapshot.projects = report.projects.filter(({id}) => id !== result.order.id);
    const map = layer === "response-impact" ? corridorImpactMap(snapshot, result, capacityStage)
      : corridorMapState(snapshot, {preview: true, layer: "flow", capacityStage});
    const {node} = activeCorridorScenario.projects[result.order.id];
    const commissioningLabel = kind === "project" ? before ? tr("当年剔除此工程", "Project excluded for this year")
      : tr("当年计入此工程", "Project included for this year")
      : before ? tr("该工程未投运", "Project offline in this comparison") : tr("该工程已投运", "Project operating in this comparison");
    const pins = map.pins.map(pin => pin.id === node ? {...pin, minZoom: 0, commissioningLabel} : pin);
    return {...map, pins};
  }
  const map = corridorMapState(snapshot, {preview: true, layer: "flow", capacityStage});
  if (layer !== "response-impact") return map;
  const deltas = new Map(result.routes.map(({id, before, after}) => [id, after - before]));
  return {...map, lines: corridorMapChangeLines(map.lines, deltas)};
}

function corridorImpactFlows(result, kind) {
  const scenario = activeCorridorScenario;
  const response = kind === "response";
  const investment = corridorProjectImpactKind(kind);
  const mapImpact = corridorHasFreightImpactMap(kind);
  const change = (before, after) => `${format(before)} → ${format(after)}`;
  const ordered = (rows) => [...rows].sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
  const currentYear = corridorYear(corridorRun);
  const canActThisYear = result.year < currentYear && !corridorFinished(corridorRun, scenario);
  const changedRoutes = ordered(result.routes);
  const routeList = mapImpact ? [] : changedRoutes.map(({id, before, after: delivered}) => {
    const route = corridorRoutes(scenario)[id];
    const open = canActThisYear && corridorRouteOpen(scenario, route, currentYear);
    return `<div data-impact-route="${id}"><div class="corridor-limit"><span>${localized(route.label)}</span>
      <strong>${change(before, delivered)}</strong></div>
      <div class="inline-actions"><button type="button" class="secondary" data-corridor-action="locate-route"
        data-corridor-id="${id}">${tr("追踪线路", "Trace route")}</button>
      ${open ? `<button type="button" class="secondary" data-corridor-action="contract-impact-current"
        data-corridor-id="${id}">${tr("查看本年可选行动", "View current options")}</button>` : ""}</div></div>`;
  });
  const purchases = ordered(result.purchases).map(({cargo, before, after}) => {
    const item = scenario.freight[cargo];
    return `<div class="corridor-limit" data-impact-purchase="${cargo}"><span>${localized(item.label)}
      <small>${corridorRegionName(item.owner)} → ${corridorRegionName(item.buyer)}</small></span>
      <strong>${change(before, after)}</strong></div>`;
  });
  const balances = Object.entries(result.cash).filter(([, amount]) => amount)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || corridorTie(a[0], b[0]));
  const routes = mapImpact ? (changedRoutes.length ? `<div class="corridor-route-list">${corridorImpactRouteCards(changedRoutes)}</div>`
    : investment ? `<p class="fine">${tr("两案各线路货量相同。", "Route volumes are the same in both cases.")}</p>` : "")
    : routeList.length ? `<details class="corridor-details corridor-impact-routes" open><summary>${tr("受影响线路（批）", "Routes affected (lots)")}</summary>
      ${routeList.join("")}</details>` : `<p class="fine">${tr("两种订单分配下，各线路交付量相同。", "Both order allocations yield the same volumes on each route.")}</p>`;
  const orderLabel = response ? tr(`${corridorYearLabel(result.reviewYear)}订单`, `${corridorYearLabel(result.reviewYear)} orders`)
    : tr("订单（批）", "Orders");
  const side = corridorRun.side;
  const operatingAccount = kind === "project" && result.transactions.some(({from, to}) => from === side || to === side)
    ? corridorOpeningAccount(result, side, false, {title: tr("本年本地经营流水差值", "This year’s local operating cash change"),
      period: tr("剔除工程 → 实际结算", "Without project → settled")}) : "";
  const products = result.products.length ? `<table class="compare-table corridor-table">
    <thead><tr><th scope="col">${investment ? tr("地区与货物", "Region and cargo") : tr("供货方", "Supplier")}</th><th scope="col">${orderLabel}</th>
      <th scope="col">${response ? tr("本年交付", "This year’s deliveries") : tr("交付（批）", "Delivered")}</th></tr></thead>
    <tbody>${result.products.map(({cargo, orders, delivered}) => `<tr data-impact-product="${cargo}">
      <th scope="row">${corridorRegionName(scenario.freight[cargo].owner)}${investment ? ` · ${localized(scenario.freight[cargo].label)}` : ""}</th>
      <td>${change(...orders)}</td><td>${change(...delivered)}</td></tr>`).join("")}</tbody></table>` : "";
  return `${products}<div class="corridor-limit"><span>${tr("全网成品交付（批）", "Network deliveries (lots)")}</span>
      <strong>${change(...result.delivered)}</strong></div>
    ${mapImpact ? routes + corridorComparedRouteCapacity(result, kind) : ""}
    ${purchases.length ? `<details class="corridor-details" open><summary>${tr("受影响的跨区采购量（批）", "Cross-region purchases affected (lots)")}</summary>
      ${purchases.join("")}</details>` : ""}
    ${mapImpact ? "" : routes}
    ${operatingAccount}
    <details class="corridor-details" ${balances.length ? "open" : ""}>
      <summary>${tr("各地经营流水差值（点）", "Regional operating cash changes (pts)")}</summary>
      <p class="fine">${tr("合计销售、采购、运输、预约和供电等经营收入与支出。", "Net sales, purchases, freight, bookings and power.")}</p>
      ${balances.length ? balances.map(([id, amount]) => `<div class="corridor-limit" data-impact-cash="${id}">
        <span>${corridorRegionName(id)}</span><strong>${signedIndex(amount)}</strong></div>`).join("")
        : `<p class="fine">${tr("两案的各地经营流水相同。", "Both cases yield the same regional operating cash flows.")}</p>`}
    </details>`;
}

function corridorCommissioningDetails(result) {
  const scenario = activeCorridorScenario;
  const {basis, order, limits, local} = result;
  const project = corridorProject(scenario, order.id, corridorRun);
  const site = localized(scenario.nodes[project.node].label);
  const entered = corridorYearLabel(order.year);
  const appraisal = basis && corridorYearLabel(basis.year);
  return `<div class="section-bar"><h3>${corridorRegionName(order.owner)}</h3>
    <button type="button" class="secondary" data-corridor-action="commission-site">${tr(`定位${site}`, `Locate ${site}`)}</button></div>
    ${project.detail ? `<p>${localized(project.detail)}</p>` : ""}
    <p class="fine">${tr(`${entered}下单`, `Ordered in ${entered}`)}${basis ? tr(`。开工时按${appraisal}需求估计，本地交付 ${signedIndex(basis.local)} 批，经营净收益 ${corridorSigned(basis.cashDelta)}。`,
      `. At ${appraisal} demand, the builder expected ${signedIndex(basis.local)} lots locally and ${corridorSigned(basis.cashDelta)} in net operating income.`) : ""}</p>
    <div class="corridor-limit" data-commission-local><span>${corridorLocalActivityLabel(scenario, corridorRun.side)}</span>
      <strong>${local.map(value => format(value)).join(" → ")}</strong></div>
    ${limits.length ? `<details class="corridor-details" open><summary>${tr("处理能力变化", "Capacity changes")}</summary>
      ${limits.map(({id, before, after}) => `<div class="corridor-limit" data-commission-limit="${id}">
        <span>${localized(scenario.limits[id])}</span><strong>${format(before)} → ${format(after)}</strong></div>`).join("")}</details>` : ""}`;
}

function corridorCommissioningPlanProduct({origin, result, kind}) {
  if (!corridorProjectImpactKind(kind) || !result || origin.tab !== "report" || origin.year !== corridorRun.completedYears ||
      corridorFinished(corridorRun, activeCorridorScenario)) return null;
  const own = result.products.filter(({cargo}) => activeCorridorScenario.freight[cargo].owner === corridorRun.side);
  const affected = own.find(({delivered}) => delivered[0] !== delivered[1]);
  if (affected) return affected.cargo;
  if (kind === "project") return own[0]?.cargo ?? "";
  return !own.length && result.local[0] !== result.local[1] ? "" : null;
}

function corridorProjectOperationsFromImpact({kind, group, origin, result}) {
  return kind === "project" && result && origin.tab === "report" && origin.year === corridorRun.completedYears &&
    corridorOperableExpansion(activeCorridorScenario, corridorRun)?.id === group;
}

function corridorProjectPerformanceSummary({year, review}) {
  if (!review) return "";
  const {through, opens, years, balance, operating, cost, upkeep} = review;
  const metric = (id, label, value) => `<div data-project-performance-${id}><dt>${label}</dt><dd><strong>${value}</strong></dd></div>`;
  const local = corridorLocalActivityLabel(activeCorridorScenario, corridorRun.side);
  return `<section class="corridor-project-performance" aria-labelledby="corridor-project-performance-heading">
    <h3 id="corridor-project-performance-heading"${year === through ? ' class="visually-hidden"' : ""}>${tr(`截至${corridorYearLabel(through)}`, `Through ${corridorYearLabel(through)}`)}</h3>
    <dl class="corridor-project-figures">
      ${metric("net", tr("累计净贡献", "Cumulative net"), signedIndex(balance))}
      ${metric("operating", tr("经营收支变化", "Operating contribution"), signedIndex(operating))}
      ${metric("cost", tr("实付工程款", "Construction paid"), budgetPoints(cost))}
      ${metric("upkeep", tr("实付维护费", "Maintenance paid"), budgetPoints(upkeep))}
    </dl>
    <details class="corridor-details"><summary>${tr("逐年贡献", "Annual contribution")}</summary>
      <table class="compare-table corridor-table"><thead><tr><th scope="col">${tr("年份", "Year")}</th>
        <th scope="col">${local}</th><th scope="col">${tr("当年净额", "Annual net")}</th><th scope="col">${tr("累计净额", "Cumulative net")}</th></tr></thead>
        <tbody>${years.map(row => `<tr data-project-performance-year="${row.year}"><th scope="row">${corridorYearLabel(row.year)}</th>
          <td>${signedIndex(row.lots)}</td><td>${signedIndex(row.operating - row.cost - row.upkeep)}</td><td>${signedIndex(row.balance)}</td></tr>`).join("")}</tbody></table>
      <p class="fine">${tr("每年沿用当时的库存、订单、预约、灾情及其他经营安排，对照计入工程时的经营收支。净贡献扣除实际建设和维护支出。",
        "Each year uses its recorded inventory, orders, bookings, disruptions and other operating decisions. Net contribution deducts the construction and maintenance charges paid.")}</p></details>
    <div class="section-bar"><label for="corridor-project-impact-year">${tr("查看哪一年的货流", "Freight year")}</label>
      <select id="corridor-project-impact-year">${years.filter(row => row.year >= opens).map(row =>
        `<option value="${row.year}" ${row.year === year ? "selected" : ""}>${corridorYearLabel(row.year)}</option>`).join("")}</select></div>
  </section>`;
}

function corridorContractImpactPanel(impact) {
  const {group, year, result, failed, kind} = impact;
  const response = kind === "response";
  const investment = corridorProjectImpactKind(kind);
  const project = kind === "project";
  const subject = response ? "" : localized((investment ? activeCorridorScenario.projects : activeCorridorScenario.contractMarkets.groups)[group].label);
  const title = project ? tr("本地工程表现", "Local project performance")
    : investment ? tr("地区工程投运影响", "Regional commissioning impact")
    : response ? tr("地区应对与货流", "Regional responses and freight") : tr("订单影响", "Order impact");
  const status = year <= corridorRun.completedYears ? tr("已结算对照", "Settled comparison") : tr("本年预测", "Current forecast");
  return `<section class="corridor-contract-impact" data-impact-year="${year}" data-impact-group="${group ?? ""}" data-impact-kind="${kind}">
    <h2 id="corridor-contract-impact-heading" tabindex="-1">${title}</h2>
    <p class="subhead">${subject ? subject + " · " : ""}${corridorYearLabel(year)}${project ? "" : " · " + status}</p>
    ${project && corridorRun.history[year - 1]?.projectStandby === group ? `<p class="fine">${corridorProjectOperationLabel(true)}</p>` : ""}
    ${project ? corridorProjectPerformanceSummary(impact) + (result ? corridorCommissioningDetails(result) : "")
      : investment ? `<p>${tr("两案沿用当年的订单、预约、其他工程和已生效的经营安排，比较这项工程投运后的变化。",
      "Compare the effect of commissioning this project with the same orders, bookings, other projects and operating decisions in both cases.")}</p>
      ${result ? corridorCommissioningDetails(result) : ""}`
      : response ? `<p>${tr("两案保留同一年的订单、工程、预约和玩家选择。对照各地按原安排经营与采用本轮地区应对后的结果。",
      "Both cases use the same orders, projects, bookings and player choices. Compare ordinary operations with this year’s regional responses.")}</p>
      ${result ? `<ul class="corridor-response-actions">${result.responses.map(decision => `<li>${corridorContractResponseLabel(decision)}</li>`).join("")}</ul>` : ""}`
      : `<p>${tr("对照本市场的基础订单和评审分配。两案采用同一年的建设、运力预约、采购策略和其他市场订单。",
      "Compare this market’s base and awarded orders using the same year, investments, bookings, sourcing plans and orders in other markets.")}</p>
      `}
    ${result ? corridorImpactFlows(result, kind) : failed ? `<p role="status">${tr("对照暂不可用。", "Comparison is unavailable.")}</p>
      <button class="secondary" type="button" data-corridor-action="contract-impact-retry">${tr("重试", "Retry")}</button>`
      : `<p role="status">${tr("正在重算这一年的交付与账目…", "Recalculating this year’s deliveries and ledger…")}</p>`}
  </section>`;
}

function corridorContractImpactDock(impact) {
  const {year, result, kind, origin} = impact;
  const response = kind === "response";
  const investment = kind === "investment";
  const mapImpact = corridorHasFreightImpactMap(kind);
  const localReview = response && result?.products.some(({cargo}) => activeCorridorScenario.freight[cargo].owner === corridorRun.side);
  const compare = !impact.fromTurn && localReview && origin.tab === "plan";
  const compareTransit = !compare && corridorTransitImpactAvailable(impact);
  const compareOperation = corridorProjectOperationsFromImpact(impact);
  const nextPlan = !compareOperation && corridorCommissioningPlanProduct(impact) !== null;
  const localLabel = localReview ? tr("本地参评交付", "Local reviewed lots") : corridorLocalActivityLabel(activeCorridorScenario, corridorRun.side);
  const title = kind === "project" ? tr("工程表现", "Project performance") : investment ? tr("投运影响", "Commissioning impact")
    : response ? tr("地区应对影响", "Response impact") : tr("订单影响", "Order impact");
  return `<div class="dock-turn"><strong>${title} · ${corridorYearLabel(year)}</strong></div>
    ${result ? `<div class="dock-metrics corridor-planning-metrics" style="--corridor-metrics:${mapImpact ? 2 : 1}">
      ${mapImpact ? `<div class="dock-stat"><span>${localLabel}</span>
        <strong>${result.local.map(value => format(value)).join(" → ")}</strong></div>` : ""}
      <div class="dock-stat"><span>${tr("全网成品交付", "Network deliveries")}</span>
        <strong>${result.delivered.map((value) => format(value)).join(" → ")}</strong></div></div>` : ""}
    <div class="corridor-opening-actions">
      <button class="${compare || compareTransit || nextPlan || compareOperation ? "secondary" : "primary"} advance-button" type="button" data-corridor-action="contract-impact-back">
        ${mapImpact ? tr("返回", "Back") : tr("返回评审", "Back to review")}</button>
      ${compare ? `<button class="primary advance-button" type="button" data-corridor-action="response-plan">${tr("比较本年应对", "Compare my options")}</button>` : ""}
      ${compareTransit ? `<button class="primary advance-button" type="button" data-corridor-action="open-planner" data-corridor-id="transit-response">
        ${tr("比较港口应对", "Compare port responses")}</button>` : ""}
      ${compareOperation ? `<button class="primary advance-button" type="button" data-corridor-action="project-operations-next">${tr("比较运营", "Compare operations")}</button>` : ""}
      ${nextPlan ? `<button class="primary advance-button" type="button" data-corridor-action="investment-plan">${tr("对比下年方案", "Compare next year")}</button>` : ""}</div>`;
}
