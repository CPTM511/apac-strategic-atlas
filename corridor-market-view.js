function corridorMarketLocalOrders(year, orders) {
  const scenario = activeCorridorScenario;
  const baseline = scenario.events[year - 1].orders;
  const local = Object.keys(orders).filter((id) => scenario.freight[id].owner === corridorRun.side);
  if (!local.length) return tr("过境货流", "Transit freight");
  const demand = corridorTotal(local, (id) => orders[id]);
  const difference = demand - corridorTotal(local, (id) => baseline[id]);
  const change = difference ? tr(`（${signedIndex(difference)}）`, ` (${signedIndex(difference)})`) : "";
  return tr(`本地订单 ${demand} 批`, `Local orders ${demand}`) + change;
}

function corridorMarketBrief(report) {
  const {market, orders} = report.event;
  const condition = activeCorridorScenario.marketCycles.conditions.find(({id}) => id === market.id);
  return `<button class="corridor-market-brief" type="button" data-market-cycle="${market.id}" data-corridor-action="market-cycle"
    data-corridor-id="${report.year}">
    <span><strong>${localized(condition.label)}</strong><small>${corridorMarketLocalOrders(report.year, orders)}</small></span>
    <span>${tr("市场日历", "Market calendar")} <span aria-hidden="true">›</span></span>
  </button>`;
}

function corridorMarketPanel(projected) {
  const scenario = activeCorridorScenario;
  const year = corridorView.marketYear ?? projected.year;
  const schedule = corridorMarketSchedule(scenario, corridorRun.seed);
  const {condition} = schedule.find(({last}) => year <= last);
  const baseline = scenario.events[year - 1].orders;
  const {orders, market} = corridorYearEvent(scenario, corridorRun, year);
  const selected = Object.keys(condition.orders).sort((a, b) => Math.abs(condition.orders[b]) - Math.abs(condition.orders[a])
    || corridorTie(a, b));
  const activity = projected.year < market.first ? tr("即将到来", "Upcoming")
    : projected.year > market.last ? tr("已结束", "Past") : tr("当前周期", "Current cycle");
  const cycleButtons = schedule.map(({first, last}) => `<button class="secondary" type="button"
    data-corridor-action="market-cycle" data-corridor-id="${first}" aria-pressed="${first === market.first}">${first}–${last}</button>`).join("");
  return `<section class="corridor-market-panel" data-market-cycle="${market.id}" data-market-year="${year}">
    <div class="section-bar corridor-market-heading">
      <h2>${tr("市场日历", "Market Calendar")}</h2>
      <button type="button" class="secondary" data-corridor-action="tab" data-corridor-id="plan">${tr("回到建设", "Back to build")}</button>
    </div>
    <div class="corridor-market-dates" role="group" aria-label="${tr("模拟年份", "Simulation years")}">${cycleButtons}</div>
    ${scenario.contractMarkets ? corridorContractsMarket(projected, year) : ""}
    <h3 class="market-condition-name">${localized(condition.label)}</h3>
    <p class="subhead market-local-orders">${activity} · ${corridorMarketLocalOrders(year, orders)}</p>
    <button type="button" class="secondary" data-corridor-action="market-map" data-corridor-id="${year}">
      ${tr("在地图定位", "Locate on map")} · ${localized(scenario.theaters[condition.focus].label)}
    </button>
    <p>${localized(condition.description)}</p>
    <h3>${tr(`第 ${year} 年订单（批）`, `Year ${year} orders (lots)`)}</h3>
    <table class="compare-table market-orders"><thead><tr>
      <th scope="col">${tr("货物", "Freight")}</th><th scope="col">${tr("基准", "Base")}</th>
      <th scope="col">${tr("本局", "This game")}</th><th scope="col">${tr("变化", "Change")}</th>
    </tr></thead><tbody>${selected.map((id) => `<tr>
      <th scope="row">${localized(scenario.freight[id].label)}</th>
      <td>${format(baseline[id])}</td><td>${format(orders[id])}</td><td>${signedIndex(orders[id] - baseline[id])}</td>
    </tr>`).join("")}</tbody></table>
    <h3>${tr("本周期运力调整", "Capacity changes during this cycle")}</h3>
    <dl class="kv market-capacity">${Object.entries(condition.limits).map(([id, delta]) =>
      `<dt>${localized(scenario.limits[id])}</dt><dd>${tr(`${signedIndex(delta)} 批容量`, `${signedIndex(delta)} lots of capacity`)}</dd>`).join("")}</dl>
    <p class="fine">${tr("本局从开局固定这份模拟日历。工程、检修和技术仍会改变实际可用运力。",
      "The calendar is set at the start of this simulation. Projects, maintenance and technology still affect available capacity.")}</p>
  </section>`;
}

const corridorContractOwner = (cargo) => activeCorridorScenario.freight[cargo].owner;
const corridorContractSpan = (review) => tr(`第 ${review.first}–${review.last} 年`, `Years ${review.first}–${review.last}`);

function corridorContractBrief(report) {
  const {contractReview: review} = report.event;
  const group = review.markets.find(({rows}) => rows.some(({cargo}) => corridorContractOwner(cargo) === corridorRun.side));
  if (!group) return "";
  const ours = group.rows.find(({cargo}) => corridorContractOwner(cargo) === corridorRun.side);
  const deadline = review.last + 1;
  const detail = (review.phase === "opening") ? tr(`第 ${deadline} 年首次评审`, `First review in Year ${deadline}`)
    : tr(`${corridorContractSpan(review)} · 本年订单 ${signedIndex(ours.change)} 批`,
      `${corridorContractSpan(review)} · ${signedIndex(ours.change)} orders this year`);
  return `<button class="corridor-market-brief corridor-contract-brief" type="button" data-corridor-action="market-cycle"
    data-corridor-id="${report.year}" data-corridor-contract-review="true">
    <span><strong>${localized(activeCorridorScenario.contractMarkets.groups[group.id].label)}</strong><small>${detail}</small></span>
    <span>${tr("订单评审", "Order review")} <span aria-hidden="true">›</span></span>
  </button>`;
}

function corridorContractReviewBasis(review) {
  const {interval} = activeCorridorScenario.contractMarkets;
  if (review.phase === "opening") return tr(`首 ${interval} 年的交付用于首次评审。`,
    `Deliveries in the first ${interval} years count toward the first review.`);
  const years = corridorContractSpan({first: review.first - interval, last: review.first - 1});
  return review.phase === "pending" ? tr(`待${years}结算，表中为基础订单。`, `Base orders until ${years} are settled.`)
    : tr(`评审依据${years}的累计交付率。`, `This review uses cumulative fulfilment in ${years}.`);
}

function corridorContractGroup(market, date, flow) {
  const scenario = activeCorridorScenario;
  const group = scenario.contractMarkets.groups[market.id];
  const assessable = corridorView.tab !== "challenge" && date <= corridorYear(corridorRun) && market.rows.some(({change}) => change);
  return `<section class="corridor-contract-market" data-contract-market="${market.id}">
    <h4>${localized(group.label)} <small>${tr(`第 ${date} 年订单（批）`, `Year ${date} orders (lots)`)}</small></h4>
    ${market.rows.map(({cargo, base, change, record}) => {
      const owner = corridorContractOwner(cargo);
      const evidence = record && record.orders ? `${format(record.delivered)} / ${format(record.orders)} · ${percent(record.delivered * 100 / record.orders)}` : "—";
      const route = Object.values(flow.routes).filter(({cargo: product, id}) => product === cargo &&
        corridorRouteOpen(scenario, scenario.routes[id], corridorVisibleYear())).sort((a, b) => b.lots - a.lots || corridorTie(a.id, b.id))[0];
      return `<div class="corridor-contract-row" data-contract-cargo="${cargo}" data-contract-base="${base}" data-contract-change="${change}">
        <div><strong>${corridorRegionName(owner)}</strong>
          ${record ? `<small>${tr("已交付／订单", "Delivered / ordered")} · ${evidence}</small>` : ""}
          ${route ? `<button type="button" data-corridor-action="locate-route" data-corridor-id="${route.id}">
            ${tr("追踪运输线路", "Trace freight route")}</button>` : ""}</div>
        <div class="corridor-contract-order" data-change="${Math.sign(change)}">
          <strong>${change ? `${format(base)} → ${format(base + change)}` : format(base)}</strong>
          ${change ? `<small>${tr(`${signedIndex(change)} 批`, `${signedIndex(change)} lots`)}</small>` : ""}</div>
      </div>`;
    }).join("")}
    ${assessable ? `<button class="secondary corridor-contract-impact-open" type="button" data-corridor-action="contract-impact"
      data-corridor-id="${market.id}" data-corridor-year="${date}">${tr("查看订单影响", "View order impact")}</button>` : ""}
  </section>`;
}

function corridorContractsMarket(projected, year) {
  const scenario = activeCorridorScenario;
  const {interval, lead} = scenario.contractMarkets;
  const {contractReview: review} = corridorYearEvent(scenario, corridorRun, year);
  const options = Array.from({length: Math.ceil(scenario.years / interval)}, (_, index) => {
    const period = corridorContractPeriod(scenario, index * interval + 1);
    return `<option value="${period.first}" ${period.first === review.first ? "selected" : ""}>${corridorContractSpan(period)}</option>`;
  }).join("");
  const cap = Math.max(...Object.values(scenario.contractMarkets.groups).map(({maxTransfer}) => maxTransfer));
  return `<section class="corridor-contract-panel" aria-labelledby="corridor-contract-market-heading" data-contract-period="${review.first}">
    <div class="section-bar"><h3 id="corridor-contract-market-heading">${tr("订单评审", "Order reviews")}</h3>
      <select id="corridor-contract-review" aria-label="${tr("订单评审周期", "Order review period")}">${options}</select></div>
    <p class="fine">${corridorContractReviewBasis(review)}</p>
    ${review.markets.map((market) => corridorContractGroup(market, year, projected.flow)).join("")}
    <p class="fine">${tr(`领先至少 ${lead} 个百分点，可从同一市场争取每年最多 ${cap} 批订单。按实际交付入账。`,
      `A lead of at least ${lead} percentage points can shift up to ${cap} orders each year within the market. Payment follows delivery.`)}</p>
  </section>`;
}

function corridorContractReport(report, forecast) {
  const {nextReview} = report;
  const review = nextReview ?? report.event.contractReview;
  if (review.phase !== "reviewed") return "";
  const relevant = review.markets.filter(({rows}) => rows.some(({cargo}) => corridorContractOwner(cargo) === corridorRun.side));
  if (!relevant.length) return "";
  const title = nextReview ? (forecast ? tr("预计下期订单", "Forecast for next review") : tr("下期订单已评审", "Next orders awarded"))
    : tr("本期订单评审", "Current order review");
  return `<details class="corridor-details corridor-contract-panel" data-contract-report="${review.first}" ${nextReview ? "open" : ""}>
    <summary>${title} · ${corridorContractSpan(review)}</summary>
    <p class="fine">${corridorContractReviewBasis(review)}</p>
    ${relevant.map((market) => corridorContractGroup(market, nextReview ? review.first : report.year, report.flow)).join("")}
  </details>`;
}

function corridorContractPlanPreview({left, right}) {
  const opening = left.nextReview ?? left.event.contractReview;
  const closing = right.nextReview ?? right.event.contractReview;
  if (opening.phase !== "reviewed") return "";
  const markets = opening.markets.filter(({rows}) => rows.some(({cargo}) => corridorContractOwner(cargo) === corridorRun.side));
  if (!markets.length) return "";
  const year = left.nextReview ? opening.first : left.year;
  return `<section class="corridor-contract-panel corridor-contract-plan" data-contract-plan-period="${opening.first}">
    <h3>${tr(`第 ${year} 年预计订单`, `Year ${year} forecast orders`)} · A → B</h3>
    ${markets.map((market) => {
      const alternative = closing.markets.find(({id}) => id === market.id);
      return market.rows.map(({cargo, base, change}, index) => {
        const B = alternative.rows[index];
        return `<div class="corridor-limit" data-contract-plan-cargo="${cargo}">
          <span>${corridorRegionName(corridorContractOwner(cargo))}</span>
          <strong>${format(base + change)} → ${corridorBatches(B.base + B.change)}</strong></div>`;
      }).join("");
    }).join("")}
  </section>`;
}
