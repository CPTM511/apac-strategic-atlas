async function showCorridorContractImpact(scenario, run, year, group) {
  const previous = corridorView.contractImpact;
  const cached = previous?.run === run && previous.scenario === scenario && previous.year === year && previous.group === group
    ? previous.result : null;
  const origin = {tab: corridorView.tab, year: corridorView.year, selection: corridorView.selection, scroll: $("#inspector").scrollTop};
  const impact = {scenario, run, year, group, origin, result: cached, controller: null, failed: false};
  Object.assign(corridorView, {contractImpact: impact, tab: "contract-impact", year: year <= run.completedYears ? year : null,
    selection: null, notice: null});
  state.open = true;
  if (cached) renderCorridor();
  const pending = cached ? null : calculateCorridorContractImpact(impact);
  $("#corridor-contract-impact-heading")?.focus({preventScroll: true});
  await pending;
}

async function calculateCorridorContractImpact(impact) {
  if (impact.controller || impact.result) return;
  const {scenario, run, year, group} = impact;
  const controller = new AbortController();
  impact.controller = controller;
  impact.failed = false;
  renderCorridor({keepScroll: true});
  const current = () => !controller.signal.aborted && state.mode === "corridor" && corridorView.tab === "contract-impact" &&
    impact === corridorView.contractImpact && scenario === activeCorridorScenario && run === corridorRun;
  try {
    const result = await runCorridorForecast({scenario, run, contractImpact: {year, group}}, controller.signal,
      () => corridorContractImpactForecast(scenario, run, year, group));
    if (current()) {
      impact.result = result;
      impact.failed = !result;
    }
  } catch {
    if (current()) impact.failed = true;
  } finally {
    impact.controller = null;
  }
  if (current()) {
    const focus = document.activeElement?.id === "corridor-contract-impact-heading" ||
      document.activeElement?.dataset.corridorAction === "contract-impact-retry";
    renderCorridor({keepScroll: true});
    if (focus) $("#corridor-contract-impact-heading")?.focus({preventScroll: true});
    $("#development-announcement").textContent = impact.failed
      ? tr("订单影响暂不可用。", "Order impact is unavailable.") : tr("订单影响已计算。", "Order impact is ready.");
  }
}

function closeCorridorContractImpact() {
  const {origin, group, year, controller} = corridorView.contractImpact;
  controller?.abort();
  Object.assign(corridorView, {tab: origin.tab, year: origin.year, selection: origin.selection});
  renderCorridor();
  const trigger = $(`[data-corridor-action="contract-impact"][data-corridor-id="${group}"][data-corridor-year="${year}"]`);
  const details = trigger?.closest("details");
  if (details) details.open = true;
  $("#inspector").scrollTop = origin.scroll;
  trigger?.focus({preventScroll: true});
}

function corridorImpactFlows(result) {
  const scenario = activeCorridorScenario;
  const change = (before, after) => `${format(before)} → ${format(after)}`;
  const ordered = (rows) => [...rows].sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
  const currentYear = corridorYear(corridorRun);
  const canActThisYear = result.year < currentYear && !corridorFinished(corridorRun, scenario);
  const routeList = ordered(result.routes).map(({id, before, after: delivered}) => {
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
  return `<table class="compare-table corridor-table">
    <thead><tr><th scope="col">${tr("供货方", "Supplier")}</th><th scope="col">${tr("订单（批）", "Orders")}</th>
      <th scope="col">${tr("交付（批）", "Delivered")}</th></tr></thead>
    <tbody>${result.products.map(({cargo, orders, delivered}) => `<tr data-impact-product="${cargo}">
      <th scope="row">${corridorRegionName(scenario.freight[cargo].owner)}</th>
      <td>${change(...orders)}</td><td>${change(...delivered)}</td></tr>`).join("")}</tbody></table>
    <div class="corridor-limit"><span>${tr("全网成品交付（批）", "Network deliveries (lots)")}</span>
      <strong>${change(...result.delivered)}</strong></div>
    ${purchases.length ? `<details class="corridor-details" open><summary>${tr("受影响的跨区采购量（批）", "Cross-region purchases affected (lots)")}</summary>
      ${purchases.join("")}</details>` : ""}
    ${routeList.length ? `<details class="corridor-details corridor-impact-routes" open><summary>${tr("受影响线路（批）", "Routes affected (lots)")}</summary>
      ${routeList.join("")}</details>` : `<p class="fine">${tr("两种订单分配下，各线路交付量相同。", "Both order allocations yield the same volumes on each route.")}</p>`}
    <details class="corridor-details" ${balances.length ? "open" : ""}>
      <summary>${tr("各地经营流水差值（点）", "Regional operating cash changes (pts)")}</summary>
      <p class="fine">${tr("合计销售、采购、运输、预约和供电等经营收入与支出。", "Net sales, purchases, freight, bookings and power.")}</p>
      ${balances.length ? balances.map(([id, amount]) => `<div class="corridor-limit" data-impact-cash="${id}">
        <span>${corridorRegionName(id)}</span><strong>${signedIndex(amount)}</strong></div>`).join("")
        : `<p class="fine">${tr("两种订单分配下，各地经营流水相同。", "Both order allocations yield the same operating cash flows.")}</p>`}
    </details>`;
}

function corridorContractImpactPanel(impact) {
  const {group, year, result, failed} = impact;
  const market = localized(activeCorridorScenario.contractMarkets.groups[group].label);
  const status = year <= corridorRun.completedYears ? tr("已结算对照", "Settled comparison") : tr("本年预测", "Current forecast");
  return `<section class="corridor-contract-impact" data-impact-year="${year}" data-impact-group="${group}">
    <h2 id="corridor-contract-impact-heading" tabindex="-1">${tr("订单影响", "Order impact")}</h2>
    <p class="subhead">${market} · ${corridorYearLabel(year)} · ${status}</p>
    <p>${tr("对照本市场的基础订单和评审分配。两案采用同一年的建设、运力预约、采购策略和其他市场订单。",
      "Compare this market’s base and awarded orders using the same year, investments, bookings, sourcing plans and orders in other markets.")}</p>
    ${result ? corridorImpactFlows(result) : failed ? `<p role="status">${tr("订单影响暂不可用。", "Order impact is unavailable.")}</p>
      <button class="secondary" type="button" data-corridor-action="contract-impact-retry">${tr("重试", "Retry")}</button>`
      : `<p role="status">${tr("正在重算这一年的交付与账目…", "Recalculating this year’s deliveries and ledger…")}</p>`}
  </section>`;
}

function corridorContractImpactDock({year, result}) {
  return `<div class="dock-turn"><strong>${tr("订单影响", "Order impact")} · ${corridorYearLabel(year)}</strong></div>
    ${result ? `<div class="dock-metrics" style="--corridor-metrics:1">
      <div class="dock-stat"><span>${tr("全网成品交付", "Network deliveries")}</span>
        <strong>${result.delivered.map((value) => format(value)).join(" → ")}</strong></div></div>` : ""}
    <button class="primary advance-button" type="button" data-corridor-action="contract-impact-back">${tr("返回评审", "Back to review")}</button>`;
}
