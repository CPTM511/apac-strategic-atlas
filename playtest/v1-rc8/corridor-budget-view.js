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
  income: "base", overhead: "base", sales: "trade", "qualified-sales": "trade", production: "production", "components-local": "production",
  freight: "freight", booking: "freight", "booking-adjustment": "freight", "feeder-pause": "freight",
  "stock-import": "stock", "stock-local": "stock",
  "power-generation": "power", "power-import": "power", "power-transit": "power",
  investment: "investment", "joint-funding": "investment", "hazard-aid": "investment", research: "investment",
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
  return {incoming, outgoing, groups, opening: report.opening[side], ...corridorCashPosition(report, side)};
}

function closeCorridorBudget() {
  const {origin} = corridorView.budget;
  const {tab, year, layer, area, selection, scroll, open, trigger, camera} = origin;
  Object.assign(corridorView, {tab, year, layer, selection, budget: null, notice: null, ...(area === undefined ? {} : {area})});
  state.open = open;
  renderCorridor();
  const target = $(trigger) ?? $("#development-dock .advance-button");
  const disclosure = target?.closest("details");
  if (disclosure) disclosure.open = true;
  $("#inspector").scrollTop = scroll;
  focusCorridorReviewTrigger(target);
  if (camera && ready) engine.map.easeTo({center: camera.center, zoom: camera.zoom,
    ...(camera.mode === engine.mode ? {bearing: camera.bearing, pitch: camera.pitch} : {}),
    padding: padding(), duration: duration(400)});
}

function returnToCorridorBudget() {
  const {year, layer, selection, scroll, trigger} = corridorView.planner.budgetOrigin;
  Object.assign(corridorView, {tab: "budget", year, layer, selection, planner: null});
  cancelCorridorForecast();
  renderCorridor();
  $("#inspector").scrollTop = scroll;
  $(trigger ?? ".corridor-budget-actions button")?.focus({preventScroll: true});
}

function changeCorridorBudget(control) {
  const {comparison} = corridorView.budget;
  if (control.id === "corridor-budget-year") {
    const year = control.value ? Number(control.value) : null;
    const years = comparison?.frames ?? corridorRun.history;
    if (year === null ? comparison || corridorFinished(corridorRun, activeCorridorScenario) : !years[year - 1]) return;
    corridorView.year = year;
  } else if (control.id === "corridor-budget-source" && comparison && ["a", "b"].includes(control.value)) {
    corridorView.budget.leg = control.value;
    corridorView.budget.openGroups = new Set([...document.querySelectorAll("#inspector [data-budget-group][open]")]
      .map((group) => group.dataset.budgetGroup));
  } else if (control.id === "corridor-budget-region" && Object.hasOwn(activeCorridorScenario.regions, control.value)) {
    corridorView.budget.side = control.value;
  } else return;
  if (control.id !== "corridor-budget-source") {
    corridorView.selection = null;
    corridorView.budget.openGroups = null;
  }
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
  const subject = corridorLedgerSubject(scenario, kind, reference);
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
  const {side, comparison, leg, openGroups} = corridorView.budget;
  const {opening, closing, incoming, outgoing, groups, held, available} = corridorBudgetTotals(report, side);
  const forecast = !comparison && report.year > corridorRun.completedYears;
  const cashGap = forecast && available < 0;
  const settledGap = !forecast && closing < 0;
  const localForecast = forecast && side === corridorRun.side;
  const historyOnly = Boolean(comparison) || corridorFinished(corridorRun, scenario);
  const selected = corridorView.selection;
  const chosenRoute = selected?.type === "corridor-route" ? selected.id : null;
  const power = chosenRoute && corridorPowerLinkKey(chosenRoute);
  const place = power && scenario.power?.links[power] ? corridorPowerLinkSummary(power, report)
    : chosenRoute && scenario.routes[chosenRoute] ? corridorRouteDetails(chosenRoute, report) : "";
  const amount = (points, received) => points ? `<span data-budget-amount="${received ? "in" : "out"}">${corridorBudgetAmount(points, received)}</span>` : "";
  const years = (comparison?.frames ?? corridorRun.history).map(({year}) =>
    `<option value="${year}"${!forecast && report.year === year ? " selected" : ""}>${corridorYearLabel(year)}</option>`).join("");
  const choices = [corridorRun.side, ...Object.keys(scenario.regions).filter((id) => id !== corridorRun.side)];
  const board = (key, label, value) => `<div data-budget-metric="${key}"><small>${label}</small>
    <strong${key === "closing" && closing < 0 ? " data-budget-negative" : ""}>${value}</strong></div>`;
  const warehouses = historyOnly || side !== corridorRun.side ? [] : Object.entries(report.flow.stock ?? {})
    .filter(([, {owner}]) => owner === side);
  return `<section class="corridor-budget">
    <h2 id="corridor-budget-heading" tabindex="-1">${tr("地区收支", "Regional cash flow")}</h2>
    <div class="corridor-budget-controls">
      ${comparison ? `<label class="corridor-budget-comparison-source" for="corridor-budget-source">${tr("对照存档", "Comparison save")}
        <select id="corridor-budget-source">
          <option value="a"${leg === "a" ? " selected" : ""}>A · ${corridorSavedRunLabel(comparison.left.branch)}</option>
          <option value="b"${leg === "b" ? " selected" : ""}>B · ${corridorSavedRunLabel(comparison.right.branch)}</option>
        </select></label>` : ""}
      <label for="corridor-budget-region">${tr("地区", "Region")}
        <select id="corridor-budget-region">${choices.map((id) =>
          `<option value="${id}"${side === id ? " selected" : ""}>${corridorRegionName(id)}</option>`).join("")}</select></label>
      <label for="corridor-budget-year">${tr("年份", "Year")}
        <select id="corridor-budget-year">${historyOnly ? "" : `<option value=""${forecast ? " selected" : ""}>${tr("本年预计", "Current forecast")}</option>`}${years}</select></label>
    </div>
    <p class="subhead">${corridorYearLabel(report.year)} · ${forecast ? tr("预计结算", "Projected settlement") : tr("已结算", "Settled")}</p>
    <div class="corridor-summary corridor-budget-metrics">
      ${board("opening", tr("期初", "Opening"), budgetPoints(opening))}
      ${board("closing", tr("期末", "Closing"), budgetPoints(closing))}
      ${board("incoming", tr("流入", "Receipts"), budgetPoints(incoming))}
      ${board("outgoing", tr("流出", "Payments"), budgetPoints(outgoing))}
    </div>
    ${held || cashGap ? `<div class="corridor-explanation"${cashGap ? " data-cash-gap" : ""}>
      ${cashGap ? `<strong>${tr(`预计缺 ${budgetPoints(-available)}`, `Projected ${budgetPoints(-available)} shortfall`)}</strong>` : ""}
      ${held ? `<div class="corridor-limit" data-budget-hold><span>${tr("下一年预约锁款", "Booking hold for next year")}</span><strong>${budgetPoints(held)}</strong></div>` : ""}
      <div class="corridor-limit" data-budget-spendable><span>${tr("下年可用资金", "Funds available next year")}</span><strong>${budgetPoints(available)}</strong></div>
    </div>` : ""}
    ${localForecast ? `<div class="corridor-budget-actions corridor-cash-entry">
      <button class="${cashGap ? "primary" : "secondary"}" id="corridor-cash-planner" type="button" data-corridor-action="open-planner" data-corridor-id="cash">
        ${tr("比较本年安排", "Compare current choices")}</button></div>` : ""}
    ${localForecast && report.request?.reason === "budget" ? `<p class="fine">${tr("本次预约申请预计因资金不足被拒。",
      "The booking request is projected to be declined for insufficient funds.")}</p>` : ""}
    ${Object.entries(corridorBudgetLabels).map(([key, title]) => {
      const group = groups.get(key);
      if (!group) return "";
      const open = openGroups?.has(key) || (chosenRoute ? group.entries.some(({reference}) => reference === chosenRoute)
        : (cashGap || settledGap) && ["investment", "maintenance"].includes(key));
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
  const {side, comparison, leg} = corridorView.budget;
  const {closing, held, available} = corridorCashPosition(report, side);
  const delta = closing - report.opening[side];
  const overview = corridorDockOverview(corridorYearLabel(report.year), tr("地区收支", "Cash flow"), {review: "budget"});
  return `${overview}<div class="dock-turn" id="corridor-turn-description"><strong>${comparison ? `${leg.toUpperCase()} · ` : ""}${corridorRegionName(side)}</strong>
    <small>${corridorYearLabel(report.year)} · ${tr("地区收支", "Cash flow")}</small></div>
    <div class="dock-metrics" id="corridor-turn-metrics" style="--corridor-metrics:2">
      <div class="dock-stat"><span>${tr("净变化", "Net change")}</span><strong>${corridorSigned(delta)}</strong></div>
      <div class="dock-stat"><span>${held ? tr("下年可用", "Available next year") : tr("期末", "Closing")}</span><strong>${budgetPoints(available)}</strong></div>
      </div><button class="primary advance-button" type="button" data-corridor-action="budget-back">${comparison
        ? tr("返回对照", "Back to comparison") : tr("返回", "Back")}</button>`;
}

function corridorCashReviewPanel({options, b}, optionLabel) {
  const review = corridorView.planner.cashReview;
  const {open, failed, result} = review?.run === corridorRun ? review : {};
  const button = `<button type="button" class="secondary" id="corridor-review-cash" data-corridor-action="cash-review"
    aria-expanded="${Boolean(open)}" aria-controls="corridor-cash-review">${failed ? tr("重试单项对照", "Retry comparison")
      : open ? tr("收起单项结果", "Hide single-change outcomes") : tr("对照单项调整", "Compare individual changes")}</button>`;
  let content = "";
  if (open && result) {
    const [baseline, ...choices] = result.rows;
    const labelByKey = new Map(options.map(choice => [choice.key, optionLabel(choice)]));
    const covering = choices.filter(({cash}) => cash >= 0).length;
    const ranked = choices.sort((a, b) => b.cash - a.cash || b.lots - a.lots || corridorTie(a.key, b.key));
    const selected = b.choice.pairedOperation ? null : b.choice.key;
    const rows = ranked.map(({key, cash, lots}) => `<tr data-cash-review-option="${escape(key)}"><th scope="row">
      <button type="button" class="secondary"
        data-corridor-action="cash-review-choice" data-corridor-id="${escape(key)}" aria-pressed="${key === selected}">
        ${escape(labelByKey.get(key))}</button></th>
      <td${cash < 0 ? " data-budget-negative" : ""}>${format(cash)}</td><td>${format(lots)}</td></tr>`).join("");
    const status = baseline.cash < 0 ? (covering ? tr(`${format(covering)} 项可填补缺口`, covering === 1 ? "One covers the shortfall" : `${format(covering)} cover the shortfall`)
      : tr("单项均不足", "No single change closes the gap")) : "";
    content = `<h3 id="corridor-cash-review-heading" tabindex="-1">${corridorYearLabel(result.first)} · ${tr("单项结果", "Single-change outcomes")}</h3>
      <p class="fine" data-cash-review-option="current"${status ? ` data-cash-review-covered="${covering}"` : ""}>
        ${tr("现有安排", "Current orders")} · ${budgetPoints(baseline.cash)} · ${corridorBatches(baseline.lots)}${status ? " · " + status : ""}</p>
      <table class="compare-table corridor-strategy-table" aria-labelledby="corridor-cash-review-heading">
        <thead><tr><th scope="col">${tr("调整", "Change")}</th><th scope="col">${tr("资金", "Funds")}</th>
          <th scope="col">${tr("批次", "Lots")}</th></tr></thead><tbody>${rows}</tbody></table>`;
  } else if (open) {
    content = `<p role="status">${failed ? tr("单项对照暂不可用。", "Comparison is unavailable.")
      : tr("正在试算本年资金与货量…", "Calculating this year’s funds and freight…")}</p>`;
  }
  return `<section class="corridor-cash-review">${button}<div id="corridor-cash-review"${open ? "" : " hidden"}>${content}</div></section>`;
}

function corridorCashForecastMoments(reports, side) {
  const yearly = reports.map(report => ({year: report.year, available: corridorCashPosition(report, side).available}));
  const low = yearly.reduce((lowest, entry) => entry.available < lowest.available ? entry : lowest);
  const firstGap = yearly.find(({available}) => available < 0);
  const lastGap = yearly.findLastIndex(({available}) => available < 0);
  return {low, firstGap, recovery: lastGap >= 0 ? yearly[lastGap + 1] : undefined, ending: yearly.at(-1)};
}

function corridorCashHorizonSummary({a, b, last}, side, onePlan) {
  const legs = [a, b].map(({reports}) => corridorCashForecastMoments(reports, side));
  const openYear = ({year, available}) => `<button class="secondary" type="button" data-corridor-action="forecast-year"
    data-corridor-id="${year}" data-corridor-forecast-jump="cash"><strong${available < 0 ? " data-budget-negative" : ""}>
    ${budgetPoints(available)}</strong><small>${corridorYearLabel(year)}</small></button>`;
  const shortfall = tr("无缺口", "No shortfall");
  const ongoing = tr("至终局仍有缺口", "Short at the end");
  const rows = [
    ["firstGap", tr("首次缺口", "First shortfall"), () => shortfall],
    ["low", tr("最低可用资金", "Lowest available"), () => ""],
    ...(legs.some(({firstGap}) => firstGap) ? [["recovery", tr("恢复且维持", "Sustained recovery"),
      ({firstGap}) => firstGap ? ongoing : shortfall]] : []),
    ["ending", tr("终局可用资金", "Available at the end"), () => ""],
  ];
  return `<section class="corridor-cash-horizon" id="corridor-cash-horizon" data-cash-horizon="${last}" tabindex="-1"
    aria-label="${tr("资金走势", "Cash over time")}">
    ${corridorStrategyTable(tr("资金走势", "Cash over time"), rows.map(([key, label, empty]) =>
      ["cash-" + key, label, ...legs.map(leg => leg[key] ? openYear(leg[key]) : empty(leg))]), onePlan)}
    <p class="fine">${tr("两案沿用各自的本年决定，之后按既有安排结算。点年份查看当年的账目。",
      "Each plan starts with its current-year decisions and carries forward existing arrangements. Select a year to inspect its cash flows.")}</p>
  </section>`;
}

function corridorCashForecastLedger(left, right, side, onePlan) {
  const accounts = [left, right].map(report => corridorBudgetTotals(report, side));
  const line = (key, label, measure) => [key, label, ...accounts.map(account => corridorSigned(measure(account)))];
  const rows = [line("cash-opening-funds", tr("期初资金", "Opening funds"), ({opening}) => opening)];
  for (const [key, label] of Object.entries(corridorBudgetLabels)) {
    if (!accounts.some(({groups}) => groups.has(key))) continue;
    rows.push(line("cash-net-" + key, localized(label), ({groups}) => {
      const group = groups.get(key);
      return group ? group.incoming - group.outgoing : 0;
    }));
  }
  if (accounts.some(({held}) => held)) {
    rows.push(line("cash-held-out", tr("扣除次年预约锁款", "Less next-year hold"), ({held}) => -held));
  }
  return `<details class="corridor-details corridor-cash-ledger" id="corridor-cash-ledger">
    <summary>${tr(`查看${corridorYearLabel(left.year)}收支`, `Review ${corridorYearLabel(left.year)} cash flows`)}</summary>
    ${corridorStrategyTable(tr("各项净流入（点）", "Net cash flows by category (pts)"), rows, onePlan)}
  </details>`;
}

function corridorCashBuildChoice(choice) {
  return [choice, choice?.pairedOperation].find(option => option?.type === "build");
}

function corridorCashBuildCard({id, opens}, cancelled) {
  const {node, cost, label} = corridorProject(activeCorridorScenario, id, corridorRun);
  const {point} = activeCorridorScenario.nodes[node];
  const amount = budgetPoints(cost);
  const date = corridorYearLabel(opens);
  return `<div class="corridor-local-decision corridor-cash-building" data-cash-build="${id}">
    <span><strong>${localized(label)}</strong>
      <small>${tr(`本年投入 ${amount} · ${date}投运`, `${amount} this year · Opens in ${date}`)}</small>
      ${cancelled ? `<small>${tr(`替换${localized(corridorProject(activeCorridorScenario, cancelled.id, corridorRun).label)}`,
        `Replaces ${localized(corridorProject(activeCorridorScenario, cancelled.id, corridorRun).label)}`)}</small>` : ""}</span>
    ${point ? `<button class="secondary" type="button" data-corridor-action="regional-map" data-corridor-id="${node}">
      ${tr("定位设施", "Locate site")}</button>` : ""}
  </div>`;
}

function corridorCashPlannerPanel(displayed) {
  const {comparison, left, right, year} = displayed;
  const {side} = corridorRun;
  const scenario = activeCorridorScenario;
  const fundsA = corridorCashPosition(left, side);
  const fundsB = corridorCashPosition(right, side);
  const onePlan = comparison.options.length === 1;
  const choice = comparison.b.choice;
  const {pairedOperation} = choice;
  const build = corridorCashBuildChoice(choice);
  const cancelled = [choice, pairedOperation].find(option => option?.type === "cancel-build");
  const budgetValue = points => `<span${points < 0 ? " data-budget-negative" : ""}>${format(points)}</span>`;
  const rows = [["cash-available", tr("可用资金（点）", "Available funds (pts)"), budgetValue(fundsA.available), budgetValue(fundsB.available)]];
  if (fundsA.held || fundsB.held) {
    rows.push(["cash-closing", tr("期末资金（点）", "Closing funds (pts)"), format(fundsA.closing), format(fundsB.closing)],
      ["cash-hold", tr("下年预约锁款（点）", "Next-year booking hold (pts)"), format(fundsA.held), format(fundsB.held)]);
  }
  const activity = report => corridorLongMeasure(scenario.strategy, side, "trade", report);
  const activityLabel = corridorLocalActivityLabel(scenario, side) + tr("（批）", " (lots)");
  rows.push(["cash-activity", activityLabel, format(activity(left)), format(activity(right))]);
  const booked = report => report.booking?.buyer === side ? report.booking.used : 0;
  if (left.booking?.buyer === side || right.booking?.buyer === side) {
    rows.push(["cash-booked-lots", tr("已用预约（批）", "Booked lots used"), format(booked(left)), format(booked(right))]);
  }
  if (Object.hasOwn(scenario.power?.grids ?? {}, side)) {
    const grid = report => report.flow.power.grids[side];
    rows.push(["cash-power", tr("产业供电", "Industry power"), corridorPowerUnits(grid(left).industry), corridorPowerUnits(grid(right).industry)]);
    if (build && corridorPowerGridSide(scenario, scenario.projects[build.id].node)) {
      rows.push(["cash-power-imports", tr("跨区买电", "Power imported"), corridorPowerUnits(grid(left).imports), corridorPowerUnits(grid(right).imports)]);
    }
  }
  const kinds = {build: tr("建设", "Build"), dispatch: tr("发运", "Dispatch"), power: tr("供电", "Power"), source: tr("采购", "Sourcing")};
  const optionLabel = option => [kinds[option.type], corridorPlanningLabel(option)].filter(Boolean).join(" · ");
  const options = (choices, current) => choices.map(option => `<option value="${escape(option.key)}"${option.key === current ? " selected" : ""}>
    ${escape(optionLabel(option))}</option>`).join("");
  const end = comparison.last > comparison.first && comparison.last === scenario.years;
  const next = comparison.extendedLast > comparison.first;
  return `<section class="corridor-planning-panel corridor-cash-planner" aria-labelledby="corridor-cash-plan-heading" data-cash-forecast="${year}">
    <div class="section-bar"><h2 id="corridor-cash-plan-heading" tabindex="-1">${tr("预算方案对比", "Compare budget choices")}</h2></div>
    ${onePlan ? "" : `<p class="subhead">${tr("A 保留当前安排。B 可试算两项兼容调整。", "A keeps your orders. B can combine two compatible changes.")}</p>
    ${corridorCashReviewPanel(comparison, optionLabel)}
    <div class="corridor-cash-options"><label for="corridor-plan-b">${tr("方案 B", "Plan B")}</label>
      <select id="corridor-plan-b">${options(comparison.options.slice(1), choice.key)}</select>
      ${comparison.cashFollowups.length ? `<label for="corridor-plan-cash-operation">${tr("第二项调整", "Second change")}</label>
        <select id="corridor-plan-cash-operation"><option value="">${tr("只采用第一项", "No second change")}</option>
          ${options(comparison.cashFollowups, pairedOperation?.key)}</select>` : ""}</div>`}
    ${build ? corridorCashBuildCard(build, cancelled) : ""}
    ${next ? `<div class="corridor-cash-forecast-controls">${corridorForecastYearPicker(displayed, comparison.last > comparison.first)}
      ${comparison.extendedLast < scenario.years ? `<button class="secondary" type="button" id="corridor-cash-through-ending"
        data-corridor-action="cash-forecast-ending">${tr("推演至终局", "Preview to end")}</button>` : ""}</div>` : ""}
    ${end ? corridorCashHorizonSummary(comparison, side, onePlan) : ""}
    ${corridorStrategyTable(corridorYearLabel(year), rows, onePlan)}
    ${build && corridorView.selection?.id === scenario.projects[build.id].node
      ? corridorPlanningPower(displayed) || corridorPlanningPlace(displayed) : ""}
    ${corridorCashForecastLedger(left, right, side, onePlan)}
    ${cancelled && !build ? `<p class="fine">${tr("采用后撤回本年工程。以后开工时需重新下单。", "Applying B withdraws this year’s work. Order it again when you want to build.")}</p>` : ""}
    ${comparison.last > comparison.first && corridorRun.hazardRules ? `<p class="fine">${corridorHazardForecastBasis()}</p>` : ""}
  </section>`;
}

function corridorCashPlannerDock({left, right, year, comparison}) {
  const {side} = corridorRun;
  const {available: a} = corridorCashPosition(left, side);
  const {available: b} = corridorCashPosition(right, side);
  const onePlan = comparison.options.length === 1;
  const funds = onePlan ? format(a) : `${format(a)} → ${format(b)}`;
  const overview = corridorDockOverview(corridorYearLabel(year), `${funds} ${tr("点", "pts")}`,
    {review: "planner", accessibleTitle: tr(`${corridorYearLabel(year)}可用资金`, `${corridorYearLabel(year)} available funds`)});
  const back = tr("返回收支", "Back to cash flow");
  const backButton = `<button class="${onePlan ? "primary" : "secondary"} advance-button" type="button"
    data-corridor-action="tab" data-corridor-id="budget" aria-label="${back}">${onePlan ? back : tr("返回", "Back")}</button>`;
  const first = comparison.first;
  const date = corridorYearLabel(first);
  const paired = Boolean(comparison.b.choice.pairedOperation);
  const applyLabel = paired ? tr(`采用${date}两项调整`, `Apply both changes for ${date}`) : tr(`采用${date}调整`, `Apply ${date} change`);
  const applyText = year !== first ? (paired ? tr(`第 ${first} 年两项`, `Y${first} · Apply both`) : tr(`应用至第 ${first} 年`, `Apply to Y${first}`))
    : paired ? tr("采用两项", "Apply both") : tr("采用方案", "Apply change");
  return `${overview}<div class="dock-turn" id="corridor-turn-description"><strong>${corridorYearLabel(year)} · ${tr("预算对比", "Budget comparison")}</strong></div>
    <div class="dock-metrics" id="corridor-turn-metrics" style="--corridor-metrics:1">
      <div class="dock-stat"><span>${tr("可用资金（点）", "Available funds (pts)")}</span><strong>${funds}</strong></div></div>
    ${onePlan ? backButton : `<div class="corridor-opening-actions">${backButton}
      <button class="primary advance-button" id="corridor-apply-cash-choice" type="button" data-corridor-action="apply-planner"
        data-corridor-id="b" aria-label="${applyLabel}">${applyText}</button></div>`}`;
}
