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
  const scenario = activeCorridorScenario;
  const condition = scenario.marketCycles.conditions.find(({id}) => id === market.id);
  const demandWindow = corridorOrderWindows(scenario, corridorRun).find(({first, last, orders}) =>
    report.year >= first - 3 && report.year <= last && Object.keys(orders).some(id => scenario.freight[id].owner === corridorRun.side));
  return `<button class="corridor-market-brief" type="button" data-market-cycle="${market.id}" data-corridor-action="market-cycle"
    data-corridor-id="${report.year}">
    <span><strong>${localized(condition.label)}</strong><small>${corridorMarketLocalOrders(report.year, orders)}</small>
    ${demandWindow ? `<small>${localized(demandWindow.label)} · ${demandWindow.first}–${demandWindow.last}</small>` : ""}</span>
    <span>${tr("市场日历", "Market calendar")} <span aria-hidden="true">›</span></span>
  </button>`;
}

function corridorMarketOrderWindow(window, year) {
  const {id, label, first, last, orders} = window;
  const scenario = activeCorridorScenario;
  const focusYear = Math.max(first, Math.min(year, last));
  return `<section class="corridor-event-notice" data-order-window="${id}">
    <div class="section-bar"><h3>${localized(label)}</h3><span>${tr(`第 ${first}–${last} 年`, `Years ${first}–${last}`)}</span></div>
    <dl class="kv market-capacity">${Object.entries(orders).map(([cargo, lots]) =>
      `<dt>${localized(scenario.freight[cargo].label)}</dt><dd>${tr(`每年 +${lots} 批`, `+${lots} lots per year`)}</dd>`).join("")}</dl>
    <div class="inline-actions">
      <button class="secondary" type="button" data-corridor-action="market-map" data-corridor-id="${focusYear}"
        data-corridor-order-window="${id}">${tr(`定位走廊并查看第 ${focusYear} 年订单`, `Locate corridor and view Year ${focusYear} orders`)}</button>
    </div>
  </section>`;
}

function corridorMarketPreparationBrief(selectedYear = null) {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId) return "";
  const upcoming = corridorUpcomingMarket(scenario, corridorRun);
  if (!upcoming || (selectedYear === null ? upcoming.first - corridorYear(corridorRun) > 3
    : selectedYear < upcoming.first || selectedYear > upcoming.last)) return "";
  return `<div class="corridor-local-decision corridor-event-notice" data-market-preparation="${upcoming.first}">
    <span><strong>${tr("下个市场周期", "Next market cycle")}</strong>
    <small>${corridorYearLabel(upcoming.first)} · ${localized(upcoming.condition.label)}</small></span>
    <button type="button" class="secondary" id="corridor-market-preparation" data-corridor-action="open-planner"
      data-corridor-id="market-preparation">${tr("比较准备方案", "Compare preparations")}</button>
  </div>`;
}

function corridorMarketPanel(projected) {
  const scenario = activeCorridorScenario;
  const year = corridorView.marketYear ?? projected.year;
  const schedule = corridorMarketSchedule(scenario, corridorRun.seed);
  const {condition} = schedule.find(({last}) => year <= last);
  const baseline = scenario.events[year - 1].orders;
  const {orders, market} = corridorYearEvent(scenario, corridorRun, year);
  const windows = corridorOrderWindows(scenario, corridorRun);
  const scopedOrders = windows.filter(({first, last}) => year >= first && year <= last).flatMap(({orders}) => Object.keys(orders));
  const selected = [...new Set([...Object.keys(condition.orders), ...scopedOrders])]
    .sort((a, b) => Math.abs(orders[b] - baseline[b]) - Math.abs(orders[a] - baseline[a])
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
    ${corridorMarketPreparationBrief(year)}
    ${windows.map(window => corridorMarketOrderWindow(window, year)).join("")}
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
    </tr></thead><tbody>${selected.map((id) => `<tr${scopedOrders.includes(id) ? ` data-order-window-cargo="${id}"` : ""}>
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

function corridorContractResponseLabel({owner, action}) {
  const name = corridorRegionName(owner);
  if (action.type === "dispatch") {
    return `${name} · ${localized(activeCorridorScenario.dispatch[owner].options[action.id].label)}`;
  }
  const source = corridorSourceName(action.choice, action.product, action.input);
  if (action.choice === "local") return tr(`${name} · 优先使用${source}`, `${name} · Prioritize ${source}`);
  const input = action.input === undefined ? tr("部件", "modules") : corridorIngredientName(action);
  return tr(`${name} · 优先向${source}采购${input}`, `${name} · Source ${input} from ${source} first`);
}

function corridorCommissioningBrief(report, forecast = false) {
  const openings = report.opened.filter(({owner}) => owner !== corridorRun.side);
  if (!openings.length) return "";
  const title = forecast ? tr("地区工程预计投运", "Regional projects due to open") : tr("地区工程投运", "Regional projects opened");
  return `<details class="corridor-details corridor-contract-panel" data-regional-commissioning>
    <summary>${title} · ${format(openings.length)}</summary>
    ${openings.map(({id, owner}) => {
      const name = localized(corridorProject(activeCorridorScenario, id, corridorRun).label);
      return `<div class="corridor-limit" data-commission-project="${id}">
        <span><strong>${name}</strong><small>${corridorRegionName(owner)}</small></span>
        <button class="secondary" type="button" data-corridor-action="investment-impact" data-corridor-id="${id}"
          data-corridor-year="${report.year}" aria-label="${escape(tr(`查看${name}的投运影响`, `View freight impact of ${name}`))}">
          ${tr("货流对照", "Freight impact")}</button></div>`;
    }).join("")}</details>`;
}

function corridorContractResponsePanel(report, forecast = false) {
  if (!report.contractResponses?.length) return "";
  const year = report.nextReview.first;
  const move = ([before, after]) => `${format(before)} → ${corridorBatches(after)}`;
  return report.contractResponses.map((decision, index) => `<section class="corridor-contract-panel corridor-contract-response"
    data-contract-response="${decision.owner}">
    <div class="section-bar"><h3>${forecast ? tr("预计地区应对", "Expected regional response") : tr("地区经营调整", "Regional response")}</h3>
      ${index ? "" : `<button type="button" class="secondary" data-corridor-action="response-impact"
        data-corridor-year="${report.year}">${tr("地图对照", "Compare on map")}</button>`}</div>
    <div class="corridor-limit"><span>${corridorContractResponseLabel(decision)}
      <small>${tr(`第 ${year} 年订单`, `Year ${year} orders`)}</small></span><strong>${move(decision.orders)}</strong></div>
    <details class="corridor-details"><summary>${tr("查看货流与收支", "View freight and cash")}</summary>
      <div class="corridor-limit"><span>${tr("本年交付", "Deliveries this year")}</span><strong>${move(decision.delivered)}</strong></div>
      <div class="corridor-limit"><span>${tr("本年经营收支变化", "Operating cash change")}</span><strong>${corridorSigned(decision.net)}</strong></div>
      ${decision.routes.slice(0, 4).map(({id, before, after}) => `<button type="button" class="corridor-planning-route"
        data-corridor-action="locate-route" data-corridor-id="${id}">
        <span>${localized(activeCorridorScenario.routes[id].label)}</span><strong>${move([before, after])}</strong></button>`).join("")}
    </details></section>`).join("");
}

function corridorTransitChallengeBrief(report) {
  const challenge = corridorChallengeForRun(corridorRun);
  const target = challenge?.transitGoal;
  if (!target || report.year < challenge.year || report.year > target.last) return "";
  const {side, completedYears, history} = corridorRun;
  const asOf = Math.min(report.year, completedYears);
  const first = asOf >= challenge.year ? history[challenge.year - 1] : null;
  const limit = activeCorridorScenario.strategy.roles[side].primary;
  const throughput = first?.flow.used[limit];
  const funds = asOf >= target.last ? history[target.last - 1].closing[side] : undefined;
  const status = funds === undefined ? "pending" : throughput >= target.throughput && funds >= target.funds ? "met" : "missed";
  const title = status === "met" ? tr("挑战目标达成", "Challenge targets met")
    : status === "missed" ? tr("挑战目标未达成", "Challenge targets missed") : tr("港口挑战目标", "Port challenge targets");
  return `<section class="corridor-contract-panel" data-transit-challenge-status="${status}">
    <h3>${title}</h3>
    <div class="corridor-limit"><span>${tr(`第 ${challenge.year} 年港口处理量`, `Year ${challenge.year} port throughput`)}</span>
      <strong>${throughput === undefined ? "" : format(throughput) + " / "}${corridorBatches(target.throughput)}</strong></div>
    <div class="corridor-limit"><span>${tr(`第 ${target.last} 年期末资金`, `Year ${target.last} closing funds`)}</span>
      <strong>${funds === undefined ? "" : format(funds) + " / "}${budgetPoints(target.funds)}</strong></div>
  </section>`;
}

function corridorOrderPreparationWindow(scenario, run, year = corridorYear(run)) {
  if (scenario.id !== mainCorridorScenarioId || year <= corridorGuideYears) return null;
  const review = corridorOrderReviewWindow(scenario, run.side, year);
  return review?.last > year ? review : null;
}

function corridorOrderPreparationCard() {
  const review = corridorOrderPreparationWindow(activeCorridorScenario, corridorRun);
  if (!review) return "";
  return `<div class="corridor-local-decision corridor-event-notice" data-order-preparation="${review.award}">
    <span><strong>${tr(`第 ${review.award} 年订单评审`, `Year ${review.award} order review`)}</strong>
      <small>${tr(`按第 ${review.first}–${review.last} 年履约评审`,
        `Based on deliveries in Years ${review.first}–${review.last}`)}</small></span>
    <button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="orders">
      ${tr("比较准备方案", "Compare preparations")}</button></div>`;
}

function corridorOrderTargetCard(report) {
  const scenario = activeCorridorScenario;
  return corridorOrderTargets(scenario, corridorRun.side, report).map(({id, year, ours, rival, current, rivalCurrent, hold, gain}) => {
    const market = scenario.contractMarkets.groups[id];
    const opponent = corridorRegionName(corridorContractOwner(rival.cargo));
    const metric = (kind, label, target) => `<div><dt>${label}</dt>
      <dd data-review-${kind}="${target ?? ""}">${target === null ? "—" : corridorBatches(target)}</dd>
      ${target > current.orders ? `<small>${tr(`本年订单上限 ${format(current.orders)} 批`,
        `This year has ${format(current.orders)} orders`)}</small>` : ""}</div>`;
    return `<section class="corridor-order-targets" data-order-watch="${id}" data-order-review-year="${year}">
      <div class="section-bar"><h3 tabindex="-1">${tr(`第 ${year} 年订单评审`, `Year ${year} order review`)}</h3>
        <button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="orders">
          ${tr("比较应对", "Compare responses")}</button></div>
      <dl class="corridor-order-targets-metrics">
        ${metric("hold", tr("保住基础订单", "Keep base orders"), hold)}
        ${metric("gain", tr("争取额外订单", "Win more orders"), gain)}
      </dl>
      <p class="fine">${localized(market.label)} · ${tr(`本年预计交付 ${format(current.delivered)} / ${format(current.orders)} 批`,
        `Forecast ${format(current.delivered)} / ${format(current.orders)} lots this year`)}</p>
      <p class="fine">${tr(`门槛按${opponent}本年预计交付 ${format(rivalCurrent.delivered)} 批计算。`,
        `Targets assume ${opponent} delivers ${corridorBatches(rivalCurrent.delivered)} this year.`)}</p>
    </section>`;
  }).join("");
}

function corridorOrderPlanReview({year, left, right, comparison}) {
  const scenario = activeCorridorScenario;
  const {orderWindow} = comparison;
  const branches = [comparison.a, comparison.b];
  const reports = orderWindow ? branches.map(({reports}) => reports[orderWindow.last - comparison.first]) : [left, right];
  const service = orderWindow && branches.map(({reports}) => reports.slice(orderWindow.award - comparison.first));
  const review = orderWindow ? corridorOrderReviewRows : corridorOrderTargets;
  const [ours, alternatives] = reports.map(report => review(scenario, corridorRun.side, report));
  const onePlan = comparison.options.length === 1;
  const ratio = ({delivered, orders}) => `${format(delivered)} / ${format(orders)}`;
  return ours.map((a) => {
    const b = alternatives.find(({id}) => id === a.id);
    if (!b) return "";
    const row = (label, key, values) => `<tr data-order-plan-row="${key}"><th scope="row">${label}</th>
      <td>${values[0]}</td>${onePlan ? "" : `<td>${values[1]}</td>`}</tr>`;
    const delivery = (report, {cargo, record}) => `${ratio(report.flow.shipments[cargo])}<small>${record.orders
      ? percent(record.delivered * 100 / record.orders) : "—"}</small>`;
    const award = (side) => [a, b].map((candidate) => {
      const {base, change} = candidate[side];
      return `${format(base + change)}${change ? ` <small>${signedIndex(change)}</small>` : ""}`;
    });
    const localName = corridorRegionName(corridorRun.side);
    const rivalName = corridorRegionName(corridorContractOwner(a.rival.cargo));
    const responses = reports.map(report => report.contractResponses?.find(({market}) => market === a.id));
    const deliveries = orderWindow ? tr(`第 ${year} 年交付／订单`, `Year ${year} deliveries / orders`)
      : tr("本年交付／订单", "Deliveries / orders");
    const nextYear = tr(`第 ${a.year} 年订单`, `Year ${a.year} orders`);
    const period = orderWindow && (orderWindow.award === orderWindow.serviceEnd ? corridorYearLabel(orderWindow.award)
      : tr(`第 ${orderWindow.award}–${orderWindow.serviceEnd} 年`, `Years ${orderWindow.award}–${orderWindow.serviceEnd}`));
    const fulfilled = (reports, cargo) => ratio({
      delivered: corridorTotal(reports, ({flow}) => flow.shipments[cargo].delivered),
      orders: corridorTotal(reports, ({flow}) => flow.shipments[cargo].orders),
    });
    return `<section class="corridor-contract-panel corridor-order-plan" data-order-plan="${a.id}">
      <h3>${tr(`第 ${a.year} 年预计订单`, `Year ${a.year} order forecast`)}</h3>
      <table class="compare-table corridor-table">
        <thead><tr><th scope="col">${tr("批次", "Lots")}</th><th scope="col">${onePlan ? tr("本年安排", "Current plan") : "A"}</th>
          ${onePlan ? "" : '<th scope="col">B</th>'}</tr></thead>
        <tbody>
          ${row(`${localName} · ${deliveries}`, "local", [delivery(left, a.ours), delivery(right, b.ours)])}
          ${row(`${rivalName} · ${deliveries}`, "rival", [delivery(left, a.rival), delivery(right, b.rival)])}
          ${row(`${localName} · ${nextYear}`, "local-orders", award("ours"))}
          ${row(`${rivalName} · ${nextYear}`, "rival-orders", award("rival"))}
          ${orderWindow ? row(tr(`第 ${orderWindow.last} 年本地期末预算`, `Year ${orderWindow.last} local closing funds`),
            "review-budget", reports.map(report => budgetPoints(report.closing[corridorRun.side]))) : ""}
          ${responses.some(Boolean) ? row(tr("对手应对", "Rival response"), "rival-response", responses.map(response =>
            response ? corridorContractResponseLabel(response) : tr("沿用原安排", "Existing operations"))) : ""}
          ${service ? row(tr(`${localName} · ${period}交付／订单`, `${localName} · ${period} deliveries / orders`),
            "service-delivery", [fulfilled(service[0], a.ours.cargo), fulfilled(service[1], b.ours.cargo)]) +
            row(tr(`第 ${orderWindow.serviceEnd} 年本地期末预算`, `Year ${orderWindow.serviceEnd} local closing funds`),
              "service-budget", service.map(reports => budgetPoints(reports.at(-1).closing[corridorRun.side]))) : ""}
        </tbody></table>
      <p class="fine">${orderWindow ? tr(`百分比取自第 ${orderWindow.first}–${orderWindow.last} 年的评审记录。新订单生效后仍受实际运力限制。`,
        `Percentages reflect the review in Years ${orderWindow.first}–${orderWindow.last}. Serving the new orders depends on available capacity.`)
        : tr("百分比为双方累计交付率。每案按各自的交付结果评审。",
          "Percentages show cumulative fulfilment. The review uses each plan’s own results.")}</p>
    </section>`;
  }).join("");
}

function corridorOrderPlanStages({year, left, right, comparison, capacities}) {
  const scenario = activeCorridorScenario;
  const affected = new Set();
  for (const {choice, reports} of [comparison.a, comparison.b]) {
    if (choice.opens > year) continue;
    const limits = choice.type === "build" ? corridorProject(scenario, choice.id, corridorRun).limits
      : choice.type === "joint" && reports[0].cooperation?.accepted?.id === choice.id
        ? scenario.cooperation.projects[choice.id].gains : null;
    for (const id of Object.keys(limits ?? {})) affected.add(id);
  }
  if (!affected.size) return [];
  const previous = corridorFlowRoutes(left.flow);
  const paths = corridorRoutes(scenario);
  const routes = Object.values(corridorFlowRoutes(right.flow));
  const spare = ({a, b, usedA, usedB}) => Math.min(a - usedA, b - usedB);
  return capacities.flatMap(row => {
    if (row.a === row.b || !affected.has(row.id)) return [];
    const candidates = routes.filter(route => route.limits.includes(row.id)).map(({id, lots}) => ({
      route: id, lots: lots + (previous[id]?.lots ?? 0),
      location: corridorRouteCapacityLocation(scenario, paths[id], row.id),
    })).filter(({location}) => location.facility || location.lines.length);
    candidates.sort((a, b) => Number(Boolean(b.location.facility)) - Number(Boolean(a.location.facility)) ||
      b.lots - a.lots || corridorTie(a.route, b.route));
    const place = candidates[0];
    return place ? [{...row, route: place.route, location: place.location}] : [];
  }).sort((a, b) => spare(a) - spare(b) || corridorTie(a.id, b.id));
}

function corridorOrderPlanCapacityPanel({year, left, right, orderStages, finalServices}) {
  if (!orderStages?.length) return "";
  const scenario = activeCorridorScenario;
  const stage = orderStages.find(({id}) => id === corridorView.selection?.routeCapacity);
  const name = id => localized(scenario.limits[id]);
  const spare = ({a, b, usedA, usedB}) => `${format(a - usedA)} → ${format(b - usedB)}`;
  const use = ({a, b, usedA, usedB}) => `${format(usedA)}/${format(a)} → ${format(usedB)}/${format(b)}`;
  const useRow = stage && corridorCapacityUseComparison({before: left.flow, after: right.flow}, stage.id);
  const volume = (a, b) => `${format(a)} → ${format(b)}`;
  const paths = corridorRoutes(scenario);
  return `<section class="corridor-route-capacity" data-order-capacities="${year}" aria-labelledby="corridor-order-capacity-heading">
    <div class="section-bar"><h3 id="corridor-order-capacity-heading">${finalServices?.length
      ? tr("履约运力", "Capacity to fulfil orders") : tr("工程相关的货运通道", "Freight capacity by project")}</h3>
      <span class="fine">${tr("余量（批） · A → B", "Spare lots · A → B")}</span></div>
    <div class="corridor-stage-list">${orderStages.map(row => `<button class="corridor-stage" type="button"
      data-corridor-action="route-capacity" data-corridor-id="${row.id}" aria-pressed="${row === stage}"
      data-stage-tone="${row.a === row.usedA || row.b === row.usedB ? "full" : "open"}">
      <span><strong>${name(row.id)}</strong></span><span class="corridor-stage-volume">${spare(row)}</span></button>`).join("")}</div>
    ${useRow ? `<div class="corridor-stage-use" id="corridor-order-capacity-detail" data-order-capacity="${stage.id}" tabindex="-1">
      <div class="corridor-limit"><span>${name(stage.id)}<small>${tr("已用／上限（批）", "Used / limit (lots)")}</small></span>
        <strong>${use(stage)}</strong></div>
      ${useRow.routes.length || useRow.other.some(Boolean) ? `<div class="corridor-stage-users">
        ${useRow.routes.map(({id, before, after}) => `<button type="button" class="corridor-stage-user" data-corridor-action="locate-route"
          data-corridor-id="${id}" data-order-capacity-user="${id}"><span>${localized(paths[id].label)}</span>
          <b>${volume(before, after)}</b></button>`).join("")}
        ${useRow.other.some(Boolean) ? `<div class="corridor-stage-user"><span>${tr("其他用途", "Other uses")}</span>
          <b>${volume(...useRow.other)}</b></div>` : ""}</div>` : ""}</div>` : ""}</section>`;
}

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
  const evidence = !forecast && activeCorridorScenario.id === mainCorridorScenarioId ? corridorOrderReviewEvidence(report) : "";
  return `<details class="corridor-details corridor-contract-panel" data-contract-report="${review.first}" ${nextReview ? "open" : ""}>
    <summary>${title} · ${corridorContractSpan(review)}</summary>
    <p class="fine">${corridorContractReviewBasis(review)}</p>
    ${relevant.map((market) => corridorContractGroup(market, nextReview ? review.first : report.year, report.flow)).join("")}
    ${evidence ? `<details class="corridor-details"><summary>${tr("评审取样与重试", "Review samples and retry")}</summary>${evidence}</details>` : ""}
  </details>`;
}

function corridorOrderReviewsAtReport(report) {
  const {year, event, nextReview} = report;
  const awardYear = nextReview?.first ?? (event.contractReview?.first === year ? year : null);
  return corridorRecordedOrderReviews(activeCorridorScenario, corridorRun, awardYear);
}

function corridorOrderReviewEvidence(report, records = corridorOrderReviewsAtReport(report)) {
  return records.map(({id, year, last, applied, ours, rival, hold, sample}, index) => {
    const scenario = activeCorridorScenario;
    const label = localized(scenario.contractMarkets.groups[id].label);
    const local = corridorRegionName(corridorRun.side);
    const other = corridorRegionName(corridorContractOwner(rival.cargo));
    const ratio = ({delivered, orders}) => `${format(delivered)} / ${format(orders)}`;
    const allocation = ({base, change}) => `${format(base + change)} <small>${tr("基准", "Base")} ${format(base)}${change ? ` · ${signedIndex(change)}` : ""}</small>`;
    const fromSample = report.year === last;
    const jump = fromSample ? year : last;
    const go = fromSample ? tr(`查看${corridorYearLabel(year)}分配`, `See ${corridorYearLabel(year)} allocation`)
      : tr(`查看${corridorYearLabel(last)}取样`, `See ${corridorYearLabel(last)} sample`);
    const reference = `data-corridor-market="${id}" data-corridor-award-year="${year}"`;
    return `<section class="corridor-order-review-evidence" data-order-review-evidence="${id}" data-order-review-award="${year}">
      <h3 id="corridor-order-review-${index ? "market-" + id : "heading"}" tabindex="-1">
        ${tr(`${corridorYearLabel(year)}订单`, `${corridorYearLabel(year)} orders`)} · ${label}</h3>
      <div class="corridor-order-review-awards">
        ${[[local, ours], [other, rival]].map(([name, row]) => `<div data-recorded-award="${row.cargo}" data-allocation="${row.base + row.change}"><span>${name}</span>
          <strong>${allocation(row)}</strong></div>`).join("")}
      </div>
      <div class="inline-actions corridor-order-review-actions">
        ${ours.change ? `<button type="button" class="primary" data-corridor-action="fork-order-review" ${reference}>
          ${tr(`重试${corridorYearLabel(last)}`, `Retry ${corridorYearLabel(last)}`)}</button>` : ""}
        ${!fromSample || applied ? `<button type="button" class="secondary" data-corridor-action="order-review-year"
          data-corridor-id="${jump}" ${reference}>${go}</button>` : ""}
        ${!fromSample && ours.change && corridorView.tab === "replay" ? `<button type="button" class="secondary"
          data-corridor-action="contract-impact" data-corridor-id="${id}" data-corridor-year="${year}">
          ${tr("订单影响", "Order impact")}</button>` : ""}
      </div>
      ${ours.change < 0 ? `<p class="fine" data-order-review-hold="${hold}">${tr(
        `按${other}的实绩，本地最后一年需交付 ${corridorBatches(hold)} 才能保住基准订单。`,
        `With ${other}’s settled results, ${corridorBatches(hold)} in the last sample year would have kept base orders.`)}</p>` : ""}
      <table class="compare-table corridor-order-sample">
        <caption>${tr("评审取样 · 实际交付／订单", "Review sample · deliveries / orders")}</caption>
        <thead><tr><th scope="col">${tr("年份", "Year")}</th><th scope="col">${local}</th><th scope="col">${other}</th></tr></thead>
        <tbody>${sample.map(({year, local, other}) => `<tr data-order-sample-year="${year}"><th scope="row">${corridorYearLabel(year)}</th>
          <td>${ratio(local)}</td><td>${ratio(other)}</td></tr>`).join("")}</tbody>
        <tfoot><tr><th scope="row">${tr("取样合计", "Sample total")}</th><td>${ratio(ours.record)}</td><td>${ratio(rival.record)}</td></tr></tfoot>
      </table>
      ${applied ? "" : `<p class="fine">${tr(`本次分配将在${corridorYearLabel(year)}生效。`, `These allocations take effect in ${corridorYearLabel(year)}.`)}</p>`}
    </section>`;
  }).join("");
}

function corridorOrderServiceGaps(report) {
  return corridorRecordedOrderServices(activeCorridorScenario, corridorRun, report.year)
    .filter(({total}) => total.delivered < total.orders);
}

function corridorClosingOrderServices(report) {
  const scenario = activeCorridorScenario;
  const award = report?.event.contractReview;
  if (scenario.id !== mainCorridorScenarioId || award?.phase !== "reviewed" || award.last !== scenario.years ||
      report.year < award.first || report.year > award.last) return [];
  return corridorOrderReviewRows(scenario, corridorRun.side, {nextReview: award}).map(({id, ours: {cargo}}) =>
    ({id, cargo, first: award.first, current: report.flow.shipments[cargo]}));
}

function corridorClosingServiceInvestment(report, options) {
  const scenario = activeCorridorScenario;
  const blocked = new Set(corridorClosingOrderServices(report)
    .flatMap(service => corridorOrderServiceStages(report, service).map(({id}) => id)));
  return options.find(({type, id, opens}) => type === "build" && opens === report.year &&
    Object.keys(corridorProject(scenario, id, corridorRun).limits ?? {}).some(limit => blocked.has(limit)));
}

function corridorClosingServiceComparison({comparison, finalServices, year}) {
  const scenario = activeCorridorScenario;
  const period = (first, last) => tr(`第 ${first}–${last} 年`, `Years ${first}–${last}`);
  const {first, last, a, b} = comparison;
  return finalServices.map(({id, cargo, first: awarded}) => {
    const history = corridorRun.history.slice(awarded - 1, first - 1);
    const ratio = ({delivered, orders}) => `${format(delivered)} / ${format(orders)}`;
    const totals = (branch) => {
      const shipments = [...history, ...branch.reports].map(({flow}) => flow.shipments[cargo]);
      return ratio({delivered: corridorTotal(shipments, row => row.delivered), orders: corridorTotal(shipments, row => row.orders)});
    };
    return `<section class="corridor-contract-panel corridor-order-plan" data-final-order-plan="${id}">
      <table class="compare-table corridor-table">
        <caption>${localized(scenario.contractMarkets.groups[id].label)} · ${tr("交付／订单（批）", "Deliveries / orders (lots)")}</caption>
        <thead><tr><th scope="col">${tr("年份", "Year")}</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
        <tbody>${history.map(report => `<tr data-final-service-settled="${report.year}"><th scope="row">${corridorYearLabel(report.year)}
          <small>${tr("已结算", "Settled")}</small></th><td colspan="2">${ratio(report.flow.shipments[cargo])}</td></tr>`).join("")}
          ${a.reports.map((report, index) => `<tr data-final-service-year="${report.year}"><th scope="row">
            <button type="button" class="secondary" id="corridor-final-service-${id}-${report.year}"
              data-corridor-action="forecast-year" data-corridor-id="${report.year}" data-corridor-market="${id}" data-corridor-forecast-jump="final-service"
              aria-pressed="${report.year === year}">${corridorYearLabel(report.year)}</button></th>
            <td>${ratio(report.flow.shipments[cargo])}</td><td>${ratio(b.reports[index].flow.shipments[cargo])}</td></tr>`).join("")}</tbody>
        <tfoot><tr><th scope="row">${period(awarded, last)}${tr("累计", " total")}</th><td>${totals(a)}</td><td>${totals(b)}</td></tr></tfoot>
      </table></section>`;
  }).join("");
}

function corridorClosingServicePlanStages(displayed) {
  const {left, right, finalServices} = displayed;
  const stages = new Map();
  for (const report of [left, right]) {
    for (const service of finalServices) {
      const current = report.flow.shipments[service.cargo];
      for (const {id, row, location} of corridorOrderServiceStages(report, {...service, current})) {
        if (!stages.has(id)) stages.set(id, {id, route: row.id, location, a: left.flow.limits[id],
          b: right.flow.limits[id], usedA: left.flow.used[id], usedB: right.flow.used[id]});
      }
    }
  }
  for (const stage of corridorOrderPlanStages(displayed)) {
    if (!stages.has(stage.id)) stages.set(stage.id, stage);
  }
  return [...stages.values()];
}

function corridorOrderServiceRetry(service) {
  return activeCorridorScenario.branchSaves &&
    corridorOrderPreparationWindow(activeCorridorScenario, corridorRun, service.preparation);
}

function corridorOrderServiceStages(report, service) {
  if (service.current.delivered >= service.current.orders) return [];
  const scenario = activeCorridorScenario;
  const catalog = corridorRoutes(scenario);
  const flow = report.flow;
  const rows = Object.values(corridorFlowRoutes(flow)).filter(({id, cargo}) =>
    cargo === service.cargo && catalog[id] && corridorRouteOpen(scenario, catalog[id], report.year))
    .sort((a, b) => b.lots - a.lots || corridorTie(a.id, b.id));
  const stages = new Map();
  for (const row of rows) {
    for (const id of row.blockers) {
      if (stages.has(id) || !row.limits.includes(id) || flow.used[id] !== flow.limits[id]) continue;
      const location = corridorRouteCapacityLocation(scenario, catalog[row.id], id);
      if (location.facility || location.lines.length) stages.set(id, {id, row, location});
    }
  }
  return [...stages.values()].slice(0, 3);
}

function corridorOrderServiceEvidence(report) {
  if (activeCorridorScenario.id !== mainCorridorScenarioId || report.year > corridorRun.completedYears) return "";
  const scenario = activeCorridorScenario;
  const catalog = corridorRoutes(scenario);
  const pick = corridorView.selection;
  const ratio = ({delivered, orders}) => `${format(delivered)} / ${format(orders)}`;
  return corridorOrderServiceGaps(report).map((service, index) => {
    const {id, first, preparation, current, total} = service;
    const reference = `data-corridor-market="${id}" data-corridor-award-year="${first}"`;
    const retry = corridorOrderServiceRetry(service);
    const stages = corridorOrderServiceStages(report, service);
    const selected = pick?.orderService === id && pick.orderServiceYear === report.year
      ? stages.find(stage => stage.id === pick.routeCapacity && stage.row.id === pick.id) : null;
    const {flow} = report;
    const use = selected && corridorRouteCapacityUse(flow, selected.row, selected.id);
    const heading = index ? "corridor-order-service-" + id : "corridor-order-service-heading";
    const user = ({id, lots}) => `<div class="corridor-stage-user"><span>${localized(catalog[id].label)}</span>
      <b>${corridorBatches(lots)}</b></div>`;
    return `<section class="corridor-order-review-evidence" data-order-service="${id}" data-order-service-year="${report.year}"
      aria-labelledby="${heading}">
      <h3 id="${heading}" tabindex="-1">${tr("订单履约", "Order fulfilment")} · ${localized(scenario.contractMarkets.groups[id].label)}</h3>
      <div class="corridor-order-review-awards">
        <div data-order-service-current><span>${tr(`${corridorYearLabel(report.year)}交付／订单`,
          `${corridorYearLabel(report.year)} deliveries / orders`)}</span><strong>${ratio(current)}</strong></div>
        ${report.year > first ? `<div data-order-service-total><span>${tr(`第 ${first}–${report.year} 年累计`,
          `Years ${first}–${report.year} total`)}</span><strong>${ratio(total)}</strong></div>` : ""}
      </div>
      ${retry ? `<div class="inline-actions corridor-order-review-actions"><button type="button" class="primary"
        data-corridor-action="fork-order-preparation" ${reference}>
        ${tr(`重试${corridorYearLabel(preparation)}准备`, `Retry ${corridorYearLabel(preparation)} preparation`)}</button></div>` : ""}
      ${stages.length ? `<div class="corridor-stage-list" aria-label="${tr("本年记录的运力限制", "Recorded capacity constraints")}">
        ${stages.map(stage => `<button type="button" class="corridor-stage" data-stage-tone="${flow.limits[stage.id] ? "full" : "closed"}"
          data-corridor-action="order-service-stage" data-corridor-id="${stage.id}" ${reference}
          aria-pressed="${stage === selected}"><span><strong>${localized(scenario.limits[stage.id])}</strong>
          <small>${localized(catalog[stage.row.id].label)}</small></span>
          <span class="corridor-stage-volume">${format(flow.used[stage.id])} / ${format(flow.limits[stage.id])}</span></button>`).join("")}</div>` : ""}
      ${use ? `<div class="corridor-stage-use" id="corridor-order-service-capacity" data-order-service-limit="${selected.id}" tabindex="-1">
        <div class="corridor-limit"><span>${localized(scenario.limits[selected.id])}
          <small>${tr("已用／上限（批）", "Used / limit (lots)")}</small></span>
          <strong>${format(flow.used[selected.id])} / ${format(flow.limits[selected.id])}</strong></div>
        <div class="corridor-stage-users">${user(selected.row)}${use.users.map(user).join("")}
          ${use.remainingUse > 0 ? `<div class="corridor-stage-user"><span>${tr("其他用途", "Other uses")}</span>
            <b>${corridorBatches(use.remainingUse)}</b></div>` : ""}</div></div>` : ""}
    </section>`;
  }).join("");
}

function handleCorridorOrderService(action, data) {
  if (!corridorRun || !["report", "replay"].includes(corridorView.tab)) return;
  const report = corridorRun.history[corridorVisibleYear() - 1];
  const service = report && corridorOrderServiceGaps(report).find(({id, first}) =>
    id === data.corridorMarket && first === Number(data.corridorAwardYear));
  if (!service) return;
  if (action === "fork-order-preparation") {
    if (!corridorOrderServiceRetry(service)) return;
    if (corridorView.tab === "replay") {
      stopCorridorReplay();
      renderCorridorReplay();
    }
    const review = {year: service.first, last: service.first - 1};
    const year = service.preparation;
    corridorForkRequest = {run: corridorRun, year, tab: corridorView.tab, review};
    showCorridorFork(corridorForkRequest);
    return;
  }
  const stage = corridorOrderServiceStages(report, service).find(({id}) => id === data.corridorId);
  if (!stage) return;
  if (corridorView.tab === "replay") stopCorridorReplay();
  const origin = corridorView.selection?.orderServiceOrigin ?? corridorTerminalSnapshot();
  Object.assign(corridorView, {layer: "flow", selection: {type: "corridor-route", id: stage.row.id,
    routeCapacity: stage.id, orderService: service.id, orderServiceYear: report.year, orderServiceOrigin: origin}});
  renderCorridor({keepScroll: true});
  focusCorridorInspectorControl($("#corridor-order-service-capacity"));
  focusCorridorCapacityLocation(stage.location);
}

function returnCorridorOrderService() {
  const pick = corridorCapacitySelection(corridorView.layer);
  if (!pick?.orderService) return;
  restoreCorridorTerminalSnapshot(pick.orderServiceOrigin);
  const evidence = $(`[data-order-service="${CSS.escape(pick.orderService)}"]`);
  focusCorridorInspectorControl(evidence?.querySelector("h3"));
}

function corridorOrderServiceDock(report) {
  const {routeCapacity: id} = corridorView.selection;
  const year = corridorYearLabel(report.year);
  const label = tr("运力实绩", "Settled capacity");
  const used = `${format(report.flow.used[id])} / ${format(report.flow.limits[id])}`;
  return `${corridorDockOverview(year, label, {review: "order-service"})}
    <div class="dock-turn" id="corridor-turn-description"><strong>${year} · ${label}</strong></div>
    <div id="corridor-turn-metrics" class="dock-metrics" style="--corridor-metrics:1">
      <div class="dock-stat"><span>${localized(activeCorridorScenario.limits[id])}</span><strong>${used}</strong></div></div>
    <button class="primary advance-button" type="button" data-corridor-action="order-service-back">
      ${tr("返回履约", "Back to fulfilment")}</button>`;
}

function corridorEndingOrderServices() {
  const scenario = activeCorridorScenario;
  const periods = corridorRun.history.flatMap(report => corridorOrderServiceGaps(report)
    .filter(service => service.last === report.year && corridorOrderServiceRetry(service))).reverse();
  if (!periods.length) return "";
  return `<details class="corridor-details corridor-ending-orders">
    <summary>${tr(`履约缺口 · ${format(periods.length)} 期`, `Order shortfalls · ${format(periods.length)} periods`)}</summary>
    <ul>${periods.map(({id, first, last, total, cargo}) => {
      const missed = corridorRun.history.slice(first - 1, last).find(({flow}) =>
        flow.shipments[cargo].delivered < flow.shipments[cargo].orders);
      return `<li><button type="button" class="secondary" data-ending-service-period="${first}" data-corridor-action="open-replay"
        data-corridor-id="${missed.year}" data-corridor-replay-jump="order-service"><span>${tr(`第 ${first}–${last} 年`, `Years ${first}–${last}`)}
        · ${localized(scenario.contractMarkets.groups[id].label)}</span>
        <strong>${format(total.delivered)} / ${format(total.orders)}</strong></button></li>`;
    }).join("")}</ul></details>`;
}

function corridorEndingOrderReviews() {
  const scenario = activeCorridorScenario;
  const changes = corridorRun.history.flatMap(({year}) => corridorRecordedOrderReviews(scenario, corridorRun, year))
    .filter(({ours}) => ours.change).reverse();
  if (!changes.length) return "";
  const gained = changes.filter(({ours}) => ours.change > 0).length;
  const lost = changes.length - gained;
  return `<details class="corridor-details corridor-ending-orders">
    <summary>${tr(`订单重分配 · ${gained} 次增配／${lost} 次减配`, `Order shifts · ${gained} gains / ${lost} losses`)}</summary>
    <ul>${changes.map(({id, year, ours}) => `<li><button type="button" class="secondary" data-ending-order-year="${year}"
      data-corridor-action="open-replay" data-corridor-id="${year}" data-corridor-replay-jump="order-review">
      <span>${corridorYearLabel(year)} · ${localized(scenario.contractMarkets.groups[id].label)}</span>
      <strong>${format(ours.base + ours.change)} · ${signedIndex(ours.change)}</strong></button></li>`).join("")}</ul>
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
