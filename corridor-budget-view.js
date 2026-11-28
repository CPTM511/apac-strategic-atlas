const corridorBudgetLabels = {
  base: ["基础收支", "Base income and overhead"],
  trade: ["销售与供货", "Sales and supply"],
  production: ["生产与来料", "Production and inputs"],
  freight: ["货运与预约", "Freight and bookings"],
  stock: ["库存交易（含运输）", "Inventory trades and freight"],
  power: ["供电", "Power"],
  investment: ["建设与研究", "Construction and research"],
  maintenance: ["维护与政策", "Upkeep and policy"],
  other: ["其他收支", "Other cash flows"],
};
const corridorBudgetKinds = {
  income: "base", overhead: "base", sales: "trade", production: "production", "components-local": "production",
  freight: "freight", booking: "freight", "stock-import": "stock", "stock-local": "stock",
  "power-generation": "power", "power-import": "power", "power-transit": "power",
  investment: "investment", "joint-funding": "investment", research: "investment",
  maintenance: "maintenance", "joint-upkeep": "maintenance", policy: "maintenance",
};

function corridorBudgetTotals(report, side) {
  const stockLots = new Map();
  for (const stock of Object.values(report.flow.stock ?? {})) {
    for (const [route, lots] of Object.entries(stock.routes)) stockLots.set(route, (stockLots.get(route) ?? 0) + lots);
  }
  const groups = new Map();
  let incoming = 0;
  let outgoing = 0;
  const add = (category, entry, points, storageFreight = false) => {
    if (!points) return;
    if (!groups.has(category)) groups.set(category, {incoming: 0, outgoing: 0, entries: []});
    const group = groups.get(category);
    const received = entry.to === side;
    if (received) {
      incoming += points;
      group.incoming += points;
    } else {
      outgoing += points;
      group.outgoing += points;
    }
    const matching = group.entries.find(({kind, from, to, reference}) =>
      kind === entry.kind && from === entry.from && to === entry.to && reference === entry.reference);
    if (matching) matching.points += points;
    else group.entries.push({...entry, points, received, storageFreight});
  };
  for (const entry of report.ledger) {
    if (entry.from === entry.to || (entry.from !== side && entry.to !== side)) continue;
    const {kind, reference, points} = entry;
    const category = kind === "components" ? (entry.to === side ? "trade" : "production") : corridorBudgetKinds[kind] ?? "other";
    const reservedLots = kind === "freight" && stockLots.get(reference);
    // A freight ledger entry uses one rate for every lot on the route, including warehouse receipts.
    const stockFreight = reservedLots ? points / report.flow.routes[reference].lots * reservedLots : 0;
    add(category, entry, points - stockFreight);
    add("stock", entry, stockFreight, true);
  }
  const {nextReservation} = report;
  const held = nextReservation?.buyer === side ? nextReservation.held : 0;
  return {incoming, outgoing, groups, held, opening: report.opening[side], closing: report.closing[side]};
}

function closeCorridorBudget() {
  const {origin} = corridorView.budget;
  const {tab, year, layer, selection, scroll} = origin;
  Object.assign(corridorView, {tab, year, layer, selection, budget: null, notice: null});
  renderCorridor();
  $("#inspector").scrollTop = scroll;
  $('[data-corridor-action="budget-open"]')?.focus({preventScroll: true});
}

function returnToCorridorBudget() {
  const {year, layer, selection, scroll} = corridorView.planner.budgetOrigin;
  Object.assign(corridorView, {tab: "budget", year, layer, selection, planner: null});
  renderCorridor();
  $("#inspector").scrollTop = scroll;
  $(".corridor-budget-actions button")?.focus({preventScroll: true});
}

function changeCorridorBudget(control) {
  if (control.id === "corridor-budget-year") {
    const year = control.value ? Number(control.value) : null;
    if (year === null ? corridorFinished(corridorRun, activeCorridorScenario) : !corridorRun.history[year - 1]) return;
    corridorView.year = year;
  } else if (Object.hasOwn(activeCorridorScenario.regions, control.value)) {
    corridorView.budget.side = control.value;
  } else return;
  corridorView.selection = null;
  renderCorridor({keepScroll: true});
  document.getElementById(control.id)?.focus({preventScroll: true});
}

function corridorBudgetEntry(entry, report) {
  const scenario = activeCorridorScenario;
  const {kind, reference, points, received, storageFreight} = entry;
  const route = ["freight", "booking"].includes(kind) && scenario.routes[reference];
  const label = storageFreight ? tr("库存运输", "Inventory freight")
    : localized(corridorLedgerLabels[kind] ?? corridorBudgetLabels.other);
  const counterpart = received ? entry.from : entry.to;
  const party = counterpart ? corridorRegionName(counterpart) : tr("区外账户", "Outside account");
  const subject = route?.label ?? scenario.freight[reference]?.label ?? scenario.projects[reference]?.label
    ?? scenario.cooperation?.projects[reference]?.label ?? scenario.warehouses?.[reference]?.label
    ?? scenario.strategy?.technologies[reference]?.label ?? scenario.strategy?.policies[reference]?.label
    ?? scenario.power?.links[reference]?.label ?? scenario.limits[reference];
  const location = route && corridorRouteOpen(scenario, route, report.year)
    ? `<button type="button" data-corridor-action="locate-route" data-corridor-id="${reference}"
        aria-pressed="${corridorView.selection?.id === reference}">${tr("定位路线", "Locate route")}</button>` : "";
  return `<li class="corridor-budget-entry" data-budget-entry="${kind}" data-budget-reference="${reference ?? ""}">
    <div><strong>${label}</strong><small>${received ? tr("来自", "From") : tr("付给", "To")} ${party}</small>
    ${subject ? `<small>${localized(subject)}</small>` : ""}${location}</div>
    <strong class="corridor-budget-amount" data-direction="${received ? "in" : "out"}">${corridorBudgetAmount(points, received)}</strong></li>`;
}

const corridorBudgetAmount = (points, received) => (received ? "+" : "−") + budgetPoints(points);

function corridorBudgetPanel(report) {
  const scenario = activeCorridorScenario;
  const {side} = corridorView.budget;
  const {opening, closing, incoming, outgoing, groups, held} = corridorBudgetTotals(report, side);
  const forecast = report.year > corridorRun.completedYears;
  const finished = corridorFinished(corridorRun, scenario);
  const selected = corridorView.selection;
  const chosenRoute = selected?.type === "corridor-route" ? selected.id : null;
  const power = chosenRoute && corridorPowerLinkKey(chosenRoute);
  const place = power && scenario.power?.links[power] ? corridorPowerLinkSummary(power, report)
    : chosenRoute && scenario.routes[chosenRoute] ? corridorRouteDetails(chosenRoute, report) : "";
  const amount = (points, received) => points ? `<span data-budget-amount="${received ? "in" : "out"}">${corridorBudgetAmount(points, received)}</span>` : "";
  const years = corridorRun.history.map(({year}) =>
    `<option value="${year}"${!forecast && report.year === year ? " selected" : ""}>${corridorYearLabel(year)}</option>`).join("");
  const choices = [corridorRun.side, ...Object.keys(scenario.regions).filter((id) => id !== corridorRun.side)];
  const board = (key, label, value) => `<div data-budget-metric="${key}"><small>${label}</small><strong>${value}</strong></div>`;
  const warehouses = finished || side !== corridorRun.side ? [] : Object.entries(scenario.warehouses ?? {})
    .filter(([, {product}]) => scenario.freight[product].owner === side);
  return `<section class="corridor-budget">
    <h2 id="corridor-budget-heading" tabindex="-1">${tr("地区收支", "Regional cash flow")}</h2>
    <div class="corridor-budget-controls">
      <label for="corridor-budget-region">${tr("地区", "Region")}
        <select id="corridor-budget-region">${choices.map((id) =>
          `<option value="${id}"${side === id ? " selected" : ""}>${corridorRegionName(id)}</option>`).join("")}</select></label>
      <label for="corridor-budget-year">${tr("年份", "Year")}
        <select id="corridor-budget-year">${finished ? "" : `<option value=""${forecast ? " selected" : ""}>${tr("本年预计", "Current forecast")}</option>`}${years}</select></label>
    </div>
    <p class="subhead">${corridorYearLabel(report.year)} · ${forecast ? tr("预计结算", "Projected settlement") : tr("已结算", "Settled")}</p>
    <div class="corridor-summary corridor-budget-metrics">
      ${board("opening", tr("期初", "Opening"), budgetPoints(opening))}
      ${board("closing", tr("期末", "Closing"), budgetPoints(closing))}
      ${board("incoming", tr("流入", "Receipts"), budgetPoints(incoming))}
      ${board("outgoing", tr("流出", "Payments"), budgetPoints(outgoing))}
    </div>
    ${held ? `<div class="corridor-explanation">
      <div class="corridor-limit" data-budget-hold><span>${tr("下一年预约锁款", "Booking hold for next year")}</span><strong>${budgetPoints(held)}</strong></div>
      <div class="corridor-limit" data-budget-spendable><span>${tr("扣除锁款后可用", "Available after hold")}</span><strong>${budgetPoints(closing - held)}</strong></div>
    </div>` : ""}
    ${Object.entries(corridorBudgetLabels).map(([key, title]) => {
      const group = groups.get(key);
      if (!group) return "";
      const open = chosenRoute && group.entries.some(({reference}) => reference === chosenRoute);
      return `<details data-budget-group="${key}" class="corridor-details corridor-budget-group"${open ? " open" : ""}>
        <summary><span>${localized(title)}</span><span>${amount(group.incoming, true)}${amount(group.outgoing, false)}</span></summary>
        <ul>${group.entries.map((entry) => corridorBudgetEntry(entry, report)).join("")}</ul>
      </details>`;
    }).join("")}
    ${place ? `<div id="corridor-budget-place" class="corridor-budget-place" tabindex="-1">${place}</div>` : ""}
    ${warehouses.length ? `<div class="corridor-budget-actions">${warehouses.map(([id]) =>
      `<button class="secondary" type="button" data-corridor-action="open-planner" data-corridor-id="stock" data-corridor-warehouse="${id}">
        ${tr(`对比本年储备 · ${corridorWarehouseName(id)}`, `Compare current reserves · ${corridorWarehouseName(id)}`)}</button>`).join("")}</div>` : ""}
  </section>`;
}

function corridorBudgetDock(report) {
  const {side} = corridorView.budget;
  const delta = report.closing[side] - report.opening[side];
  return `<div class="dock-turn"><strong>${corridorRegionName(side)}</strong>
    <small>${corridorYearLabel(report.year)} · ${tr("地区收支", "Cash flow")}</small></div>
    <div class="dock-metrics" style="--corridor-metrics:2">
      <div class="dock-stat"><span>${tr("净变化", "Net change")}</span><strong>${corridorSigned(delta)}</strong></div>
      <div class="dock-stat"><span>${tr("期末", "Closing")}</span><strong>${budgetPoints(report.closing[side])}</strong></div>
    </div><button class="primary advance-button" type="button" data-corridor-action="budget-back">${tr("返回", "Back")}</button>`;
}
