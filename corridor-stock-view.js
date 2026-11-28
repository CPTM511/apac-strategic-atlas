const corridorWarehouseName = (id) => localized(activeCorridorScenario.warehouses[id].label);

const corridorReserveChallengeModes = {
  standby: ["不额外采购", "Skip replenishment"],
  buffer: ["保持半仓", "Keep half full"],
  fill: ["尽量补满", "Fill to capacity"],
};

function corridorReserveChallengeRoutes(report, {product, input}) {
  const scenario = activeCorridorScenario;
  const suppliers = scenario.industry.recipes[product].inputs[input].suppliers;
  const relevant = Object.entries(scenario.routes).filter(([, route]) =>
    (route.cargo === product || suppliers.includes(route.cargo)) && corridorRouteOpen(scenario, route, report.year));
  const buttons = (exports) => relevant.filter(([, route]) => (route.cargo === product) === exports)
    .map(([id, route]) => `<button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${id}"
      aria-pressed="${corridorView.selection?.id === id}"><span>${localized(route.label)}</span>
      <strong>${corridorBatches(report.flow.routes[id].lots)}</strong></button>`).join("");
  return `<details class="corridor-details corridor-reserve-routes"${corridorView.selection ? " open" : ""}>
    <summary>${tr("在地图追踪煤和钢材", "Trace coal and steel on the map")}</summary>
    <h4>${tr("进口冶金煤", "Imported coal")}</h4>
    <div class="corridor-challenge-routes">${buttons(false)}</div>
    <h4>${tr("钢材出货", "Steel shipments")}</h4>
    <div class="corridor-challenge-routes">${buttons(true)}</div>
    ${corridorChallengePlace(report)}
  </details>`;
}

function corridorReserveChallengePanel(challenge, report, settled) {
  const {side, title, warehouse, market, year: first, lastYear} = challenge;
  const scenario = activeCorridorScenario;
  const store = scenario.warehouses[warehouse];
  const {product} = store;
  const {year, flow, closing} = report;
  const stock = flow.stock[warehouse];
  const shipment = flow.shipments[product];
  const yearLabel = corridorYearLabel(year);
  const review = report.nextReview ?? report.event.contractReview;
  const steelMarket = review.phase === "reviewed" && review.markets.find(({id}) => id === market);
  const award = steelMarket && steelMarket.rows.find(({cargo}) => cargo === product);
  const previous = corridorRun.history[lastYear - 2]?.flow.shipments[product];
  const met = settled && previous.delivered === previous.orders && award?.change >= 0;
  const intro = settled ? "" : year === first
    ? tr("明年赴印煤船运力收紧。每批钢材需要一批冶金煤。提前备货，争取交齐第 2 年的订单并保住下一轮份额。",
      "Coal sailings to India tighten next year. Each lot of steel needs one lot of coal. Plan reserves to fill Year 2 orders and defend your share in the next review.")
    : year < lastYear ? tr("煤船运力已收紧。钢厂可领用去年的库存。买方按前两年的累计交付率评审钢材订单。",
      "Coal sailings are tighter. The mill can draw from last year’s stock. Buyers review steel orders using delivery rates across the first two years.")
    : tr("新的钢材订单已分配。结算本年，查看实际交付与资金，再继续主战役。",
      "The new steel orders have been awarded. Settle the year to see actual deliveries and funds before continuing the campaign.");
  const figures = [
    [tr("钢材交付／订单", "Steel delivered / ordered"), `${format(shipment.delivered)} / ${format(shipment.orders)}`, "steel"],
    [tr("期末资金", "Closing funds"), budgetPoints(closing[side]), "closing"],
    ...(year === first ? [] : [
      [tr("年初库存", "Opening stock"), corridorBatches(stock.opening), "opening"],
      [tr("当年领用", "Stock drawn"), corridorBatches(stock.drawn), "drawn"],
    ]),
    ...(year < lastYear || stock.received ? [
      [tr("当年入库", "Coal bought for stock"), corridorBatches(stock.received), "received"],
      [tr("补库支出", "Replenishment cost"), budgetPoints(stock.spend), "spend"],
    ] : []),
  ];
  const purchases = Object.entries(stock.purchases).map(([id, amount]) =>
    `<div><dt>${corridorSourceName(id, product, store.input)}</dt><dd>${corridorBatches(amount)}</dd></div>`).join("");
  return `<section class="corridor-guide corridor-challenge" aria-labelledby="corridor-challenge-heading" data-reserve-challenge-year="${year}">
    <header class="guide-welcome-title"><p>${corridorRegionName(side)} · ${yearLabel}</p>
      <h2 id="corridor-challenge-heading" tabindex="-1">${settled ? tr("钢厂挑战结算", "Steel supply challenge results") : localized(title)}</h2></header>
    ${settled ? `<p class="guide-note" data-challenge-goal="${met ? "met" : "missed"}">
      <strong>${met ? tr("交齐订单并保住份额", "Orders filled and share defended") : tr("钢材订单目标未达成", "Steel order target missed")}</strong>
      ${tr(`第 2 年交付 ${format(previous.delivered)}／${format(previous.orders)} 批。`,
        `Year 2 delivered ${format(previous.delivered)} of ${format(previous.orders)} lots.`)}</p>` : `<p>${intro}</p>`}
    ${year < lastYear ? `<div id="corridor-challenge-choices" class="guide-actions" aria-label="${tr("冶金煤储备安排", "Coal reserve policy")}">
      ${Object.entries(corridorReserveChallengeModes).map(([mode, label]) =>
        `<button type="button" class="secondary" data-corridor-action="challenge-stock" data-corridor-id="${mode}"
          aria-pressed="${mode === stock.mode}">${localized(label)}</button>`).join("")}</div>
      <p class="fine">${tr("当年先交货，再用余下的运力和预算补库，下一年可用。储备安排来年继续生效。",
        "Ship current orders first. Replenishment uses spare capacity and funds, and new stock is available next year. Your choice carries over.")}</p>` : ""}
    <h3>${settled ? tr("本年实绩", "Actual result") : tr("本年预计", "This year’s forecast")}</h3>
    <dl class="guide-metrics">${figures.map(([label, value, id]) => `<div data-challenge-metric="${id}"><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
    ${purchases ? `<dl class="corridor-industry-lots">${purchases}</dl>` : ""}
    ${steelMarket ? `<section class="corridor-contract-panel">
      <h3>${report.nextReview ? tr("预计下一轮钢材订单", "Projected next steel orders") : tr("本轮钢材订单", "Current steel orders")}</h3>
      <p class="fine">${corridorContractReviewBasis(review)}</p>
      ${corridorContractGroup(steelMarket, review.first, flow)}
    </section>` : ""}
    ${corridorReserveChallengeRoutes(report, store)}
  </section>`;
}

function corridorReserveChallengeDock({title, warehouse, year: first}, report, settled) {
  const stock = report.flow.stock[warehouse];
  const {product} = activeCorridorScenario.warehouses[warehouse];
  const steel = report.flow.shipments[product];
  const yearLabel = corridorYearLabel(report.year);
  return `<div class="dock-turn"><strong>${yearLabel} · ${localized(title)}</strong>
    <small>${settled ? tr("结算完成", "Settled") : tr("预计", "Forecast")}</small></div>
    <div class="dock-metrics" style="--corridor-metrics:2">
      <div class="dock-stat"><span>${tr("钢材交付／订单", "Steel / orders")}</span><strong>${format(steel.delivered)} / ${format(steel.orders)}</strong></div>
      <div class="dock-stat"><span>${report.year === first ? tr("预计入库", "Coal bought") : tr("库存领用", "Stock drawn")}</span>
        <strong>${corridorBatches(report.year === first ? stock.received : stock.drawn)}</strong></div>
    </div><button id="corridor-challenge-next" type="button" class="primary advance-button"
      data-corridor-action="${settled ? "challenge-continue" : "advance"}">${settled ? tr("继续主战役", "Continue campaign")
        : tr(`结算${yearLabel}`, `Settle ${yearLabel}`)}</button>`;
}

function corridorStockPlanCard(report) {
  const local = Object.entries(report.flow.stock).filter(([, row]) => row.owner === corridorRun.side);
  if (!local.length) return "";
  return `<div class="corridor-sourcing-link"><p>${local.map(([id, row]) =>
    `${corridorWarehouseName(id)} ${format(row.opening)} / ${format(row.capacity)}`).join(" · ")}</p>
    <button class="secondary" type="button" data-corridor-action="tab" data-corridor-id="network">${tr("安排储备", "Manage reserves")}</button></div>`;
}

function corridorStockPanel(report, forecast, interactive = false) {
  const entries = Object.entries(report.flow.stock);
  const render = ([id, row]) => {
    const {product, input} = activeCorridorScenario.warehouses[id];
    const control = `corridor-stock-${id}`;
    const manage = forecast && interactive && row.owner === corridorRun.side;
    const tile = (label, value) => `<div><small>${label}</small><strong>${value}</strong></div>`;
    return `<article class="corridor-industry-card" data-corridor-stock="${id}">
      <div class="section-bar"><strong>${corridorWarehouseName(id)}</strong><span>${localized(corridorStockModes[row.mode])}</span></div>
      <div class="corridor-summary corridor-stock-totals">
        ${tile(tr("年初库存", "Opening"), format(row.opening))}${tile(tr("领用", "Drawn"), format(row.drawn))}
        ${tile(tr("入库", "Replenished"), format(row.received))}${tile(tr("转下年／库容", "Carry / capacity"), `${format(row.closing)} / ${format(row.capacity)}`)}
      </div>
      ${row.lost ? `<p class="fine">${tr("库容受限损失", "Lost to storage limits")} ${corridorBatches(row.lost)}</p>` : ""}
      ${row.target ? `<p class="fine">${tr("年末补库目标", "Closing target")} ${corridorBatches(row.target)}</p>` : ""}
      ${row.received ? `<div class="corridor-limit"><span>${tr("补库支出（含运费）", "Replenishment including freight")}</span>
        <strong>${budgetPoints(row.spend)}</strong></div><dl class="corridor-industry-lots">${Object.entries(row.purchases).map(([id, amount]) =>
          `<div><dt>${corridorSourceName(id, product, input)}</dt><dd>${format(amount)}</dd></div>`).join("")}</dl>` : ""}
      ${manage ? `<label for="${control}">${tr("本年储备安排", "Reserve policy")}</label>
        <select id="${control}" data-stock-warehouse="${id}">${Object.entries(corridorStockModes).map(([key, label]) =>
          `<option value="${key}" ${key === row.mode ? "selected" : ""}>${localized(label)}</option>`).join("")}</select>
        <button class="secondary corridor-compare-source" type="button" data-corridor-action="open-planner" data-corridor-id="stock"
          data-corridor-warehouse="${id}">${tr("对比储备方案", "Compare reserve plans")}</button>` : ""}
    </article>`;
  };
  const local = entries.filter(([, row]) => row.owner === corridorRun.side);
  const others = entries.filter(([, row]) => row.owner !== corridorRun.side);
  return `<section class="corridor-stock-panel" aria-label="${tr("跨年储备", "Inventory reserves")}">
    <h3>${tr("跨年储备", "Inventory reserves")}</h3>
    ${forecast && interactive && local.length ? `<p class="fine">${tr("当年先履行订单，有余运力和预算再买入库。所购原料下年可用，领用时沿用已付款的库存。",
      "Current orders use capacity first. Replenishment uses spare freight and funds. Newly bought stock becomes available next year and has already been paid for.")}</p>` : ""}
    ${local.map(render).join("")}
    ${others.length ? `<details class="corridor-disclosure"><summary>${tr("其他地区库存", "Reserves in other regions")}</summary>${others.map(render).join("")}</details>` : ""}
  </section>`;
}

async function changeCorridorStock(control) {
  if (!activeCorridorScenario?.warehouses || !corridorRun || corridorBusy || openingCorridor || state.mode !== "corridor") return;
  await submitCorridorAction("stock", {warehouse: control.dataset.stockWarehouse, choice: control.value});
  document.getElementById(control.id)?.focus({preventScroll: true});
}
