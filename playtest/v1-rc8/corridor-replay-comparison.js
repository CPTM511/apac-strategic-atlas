let corridorReplayComparison;

const corridorReplayChangeColors = {more: "#92ecd3", less: "#ffa987", equal: "#b9cbc2"};

function corridorReplayFreight({flow}) {
  const extra = flow.background?.route ? flow.background : {delivered: 0, demand: 0};
  const delivered = flow.delivered + extra.delivered;
  const orders = flow.orders + extra.demand;
  return {delivered, orders, rate: orders ? delivered * 100 / orders : 0};
}

function corridorReplayOrders(run) {
  const years = Array.from({length: run.completedYears}, () => []);
  for (const {id, revision, actor, year, ...order} of run.commands) {
    if (years[year - 1] && order.type !== "advance") years[year - 1].push(order);
  }
  return years;
}

function corridorReplayDispatchHistory(run) {
  const plans = new Map();
  const assessments = new Map();
  for (const order of run.commands) {
    if (order.year > run.completedYears) break;
    if (order.type === "schedule-dispatch") {
      plans.set(order.year, order);
      for (const {year, choice} of order.schedule) assessments.set(year, {plan: order, choice, manual: false});
    } else if (order.type === "dispatch" && assessments.has(order.year)) {
      assessments.get(order.year).manual = true;
    }
  }
  return {plans, assessments};
}

function corridorReplayLocalLedger(report, side) {
  const totals = new Map();
  for (const {kind, from, to, points} of report.ledger) {
    if (from !== side && to !== side) continue;
    const net = (to === side ? points : 0) - (from === side ? points : 0);
    totals.set(kind, (totals.get(kind) ?? 0) + net);
  }
  return totals;
}

function corridorReplaysComparable(left, right) {
  return left.side === right.side && left.seed === right.seed && corridorSameRuleCalendar(left, right) &&
    left.completedYears > 0 && right.completedYears > 0;
}

function corridorReplayHazardFrame(scenario, a, b) {
  const left = a.hazard;
  const right = b.hazard;
  if (left?.stage !== "impact" || right?.stage !== "impact" || left.id !== right.id) return null;
  const {node, owner, id, rules} = left;
  const {loss, dependentCargo} = scenario.naturalHazards[rules].sites[id];
  const capacities = Object.keys(loss).map(id => ({id, a: a.flow.limits[id], b: b.flow.limits[id]}));
  const local = [a, b].map(report => corridorLongMeasure(scenario.strategy, owner, "trade", report));
  const supply = dependentCargo ? [a, b].map(({flow}) => flow.shipments[dependentCargo].delivered) : null;
  const protection = [left.hardened, right.hardened];
  const changed = protection[0] !== protection[1] || local[0] !== local[1] ||
    (supply && supply[0] !== supply[1]) || capacities.some(row => row.a !== row.b);
  return {node, owner, capacities, local, dependentCargo, supply, protection, changed};
}

function corridorReplayAllocations(scenario, left, right, year) {
  if (!scenario.contractMarkets) return [];
  const awards = run => corridorRecordedOrderReviews(scenario, run, year);
  const other = awards(right);
  const lots = ({base, change}) => base + change;
  return awards(left).flatMap(({id, ours, rival}) => {
    const match = other.find(row => row.id === id);
    const local = match && [lots(ours), lots(match.ours)];
    const peer = match && [lots(rival), lots(match.rival)];
    return match && (local[0] !== local[1] || peer[0] !== peer[1])
      ? [{id, local, peer, cargo: ours.cargo, competitor: rival.cargo}] : [];
  });
}

function corridorReplayOrderService(scenario, left, right, year) {
  if (!scenario.contractMarkets) return [];
  const [a, b] = [left, right].map(run => corridorRecordedOrderServices(scenario, run, year));
  const changed = ([before, after]) => before.delivered !== after.delivered || before.orders !== after.orders;
  return a.flatMap(({id, first, current, total}) => {
    const match = b.find(item => item.id === id && item.first === first);
    if (!match) return [];
    const annual = [current, match.current];
    const period = [total, match.total];
    return changed(annual) || changed(period) ? [{id, first, annual, period}] : [];
  });
}

function compareCorridorReplays(scenario, left, right) {
  if (!corridorReplaysComparable(left, right)) return null;
  return buildCorridorReplayComparison(scenario, left, right);
}

function compareCorridorSourceReplays(scenario, run, source) {
  if (!run.branch || run.completedYears < run.branch.year || !corridorBranchSourceValid(run, source, scenario)) return null;
  return run.branch.kind === "market"
    ? buildCorridorReplayComparison(scenario, run, source, {marketStart: 1, marketRematch: true})
    : compareCorridorReplays(scenario, run, source);
}

function compareCorridorMarketReplays(scenario, left, right) {
  const first = corridorChallengeForRun(left);
  const second = corridorChallengeForRun(right);
  if (!first?.tradeAlternate || !second || first.tradeAlternate !== second.key || second.tradeAlternate !== first.key ||
      first.side !== second.side || first.year !== second.year || left.runId === right.runId ||
      corridorChallengeScenario(first) !== scenario.id || corridorChallengeScenario(second) !== scenario.id ||
      !corridorSameRuleCalendar(left, first) || !corridorSameRuleCalendar(right, second) ||
      !corridorSameRuleCalendar(left, right) || !corridorFinished(left, scenario) || !corridorFinished(right, scenario)) return null;
  return buildCorridorReplayComparison(scenario, left, right, {marketStart: first.year});
}

function buildCorridorReplayComparison(scenario, left, right, {marketStart, marketRematch} = {}) {
  const {side} = left;
  const ordersA = corridorReplayOrders(left);
  const ordersB = corridorReplayOrders(right);
  const assessments = [left, right].map(run => corridorReplayDispatchHistory(run).assessments);
  const frames = left.history.slice(0, right.completedYears).map((a, index) => {
    const b = right.history[index];
    const submittedA = ordersA[index];
    const submittedB = ordersB[index];
    const decisions = JSON.stringify(submittedA) === JSON.stringify(submittedB) ? null : [submittedA, submittedB];
    const from = corridorFlowRoutes(a.flow), to = corridorFlowRoutes(b.flow);
    const routes = [...new Set([...Object.keys(from), ...Object.keys(to)])].map((id) => ({id, a: from[id]?.lots ?? 0, b: to[id]?.lots ?? 0}))
      .filter((row) => row.a !== row.b).sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a) || corridorTie(x.id, y.id));
    const ledgerA = corridorReplayLocalLedger(a, side), ledgerB = corridorReplayLocalLedger(b, side);
    const accounts = [...new Set([...ledgerA.keys(), ...ledgerB.keys()])].map((id) => ({id, a: ledgerA.get(id) ?? 0, b: ledgerB.get(id) ?? 0}))
      .filter((row) => row.a !== row.b).sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a) || corridorTie(x.id, y.id));
    return {year: a.year, a, b, decisions, routes, accounts, delivery: [corridorReplayFreight(a), corridorReplayFreight(b)],
      hazard: corridorReplayHazardFrame(scenario, a, b), dispatch: assessments.map(rows => rows.get(a.year)),
      allocations: corridorReplayAllocations(scenario, left, right, a.year),
      orderService: corridorReplayOrderService(scenario, left, right, a.year)};
  });
  const compared = marketStart ? frames.slice(marketStart - 1) : frames;
  const firstDecision = compared.find(({decisions}) => decisions)?.year;
  const firstResult = compared.find(({a, b, routes, accounts, delivery: [from, to]}) =>
    routes.length || accounts.length || a.closing[side] !== b.closing[side] || from.delivered !== to.delivered || from.orders !== to.orders)?.year;
  const firstAllocation = compared.find(({allocations}) => allocations.length)?.year;
  const firstService = compared.find(({orderService}) => orderService.length)?.year;
  const outcomes = [left, right].map((run) => corridorFinished(run, scenario) ? corridorOutcome(run, scenario) : null);
  return {left, right, frames, firstDecision, firstResult, firstAllocation, firstService, outcomes, marketStart, marketRematch};
}

function clearCorridorReplayComparison() {
  corridorReplayComparison = null;
}

function corridorReplayComparisonSnapshot() {
  if (!corridorReplayComparison || corridorReplayComparison.left !== corridorRun) return null;
  return {...corridorReplayComparison, frame: corridorReplayComparison.frames[corridorView.year - 1]};
}

function showCorridorReplayComparison(result, year = corridorView.year) {
  corridorReplayComparison = {...result, map: "delta"};
  Object.assign(corridorView, {year, selection: null, notice: null});
  renderCorridorReplay();
  const heading = $("#corridor-compare-heading");
  if (heading && heading.closest("[data-source-comparison], [data-market-comparison]") && matchMedia("(max-width: 650px)").matches) {
    const header = $("#inspector .inspector-head").getBoundingClientRect();
    $("#inspector").scrollTop += heading.getBoundingClientRect().top - header.bottom - 6;
  }
  heading?.focus({preventScroll: true});
}

function corridorReplayReadStatus(message) {
  return `<p id="corridor-compare-loading" role="status">${escape(message)}</p>`;
}

function readCorridorReplaySave(status, current, read) {
  return readCorridorInDialog(status.closest("dialog"), current, options => read({
    ...options, purpose: "comparison",
    onSettlement: year => { status.textContent = tr(`已还原 ${year} 年…`, `${year} years restored…`); },
  }));
}

async function openCorridorReplaySource() {
  const dialog = $("#development-dialog");
  if (dialog.open) return;
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const start = corridorView.year;
  corridorDialog(tr("对照来源对局", "Compare with source"),
    corridorReplayReadStatus(tr("正在还原来源存档…", "Restoring the source save…")));
  const status = $("#corridor-compare-loading");
  const active = () => dialog.open && status.isConnected && corridorReplayActive() && corridorRun === run &&
    activeCorridorScenario === scenario && corridorView.year === start;
  const result = await readCorridorReplaySave(status, active, options => readCorridorBranchSource(run, scenario, options));
  if (!active()) return;
  dialog.close();
  const comparison = result?.game && compareCorridorSourceReplays(scenario, run, result.game);
  if (comparison) {
    const year = comparison.marketRematch
      ? corridorFinished(run, scenario) ? comparison.firstResult ?? 1 : Math.min(start, comparison.frames.length)
      : comparison.firstDecision ?? comparison.firstResult ?? run.branch.year;
    showCorridorReplayComparison(comparison, year);
  } else {
    corridorView.notice = result?.reason ?? "replay-source-missing";
    renderCorridorReplay();
    $("#corridor-replay-compare")?.focus({preventScroll: true});
  }
}

async function handleCorridorReplayComparison(action, id) {
  const dialog = $("#development-dialog");
  const title = tr("对比存档", "Compare saves");
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const active = () => corridorReplayActive() && corridorRun === run && activeCorridorScenario === scenario;
  if (action === "replay-compare-exit") {
    clearCorridorReplayComparison();
    corridorView.selection = null;
    renderCorridorReplay();
    $("#corridor-replay-compare")?.focus({preventScroll: true});
    return;
  }
  if (action === "replay-compare") {
    if (dialog.open) return;
    stopCorridorReplay();
    renderCorridorReplay();
    corridorDialog(title, corridorReplayReadStatus(tr("正在读取存档…", "Reading saves…")));
    const pending = $("#corridor-compare-loading");
    const saved = await useCorridorStorage(async () => ({options: await listCorridorSaves(scenario, run.side)}));
    if (!active() || !dialog.open || !pending.isConnected) return;
    if (!saved?.options) {
      pending.textContent = corridorReasonText("save-error");
      return;
    }
    const options = saved.options.filter((save) =>
      save.branch?.id !== run.branch?.id && corridorReplaysComparable(run, save));
    const date = new Intl.DateTimeFormat(locale(), {month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit"});
    const rows = options.map(({branch, completedYears}) => `<li class="corridor-save-slot">
      <div><strong>${corridorSavedRunLabel(branch)}</strong><small>
        ${tr(`已结算 ${completedYears} 年`, `${completedYears} years settled`)}${branch ? " · " + date.format(branch.createdAt) : ""}</small></div>
      <button type="button" class="secondary" data-corridor-action="replay-compare-load" data-corridor-id="${branch?.id ?? "original"}">${tr("选为 B", "Use as B")}</button></li>`).join("");
    corridorDialog(title, `${corridorReplayReadStatus(tr("选择同一地区、市场日历与模拟规则下已结算的存档。", "Choose a settled save with the same region, market calendar and simulation rules."))}
      ${rows ? `<ul class="corridor-save-list">${rows}</ul>` : `<p>${tr("暂无可对照的已结算存档。可以在回放里另开一局。", "No matching settled save yet. You can start a branch from the replay.")}</p>`}`);
    if (rows) dialog.querySelector("[data-corridor-action='replay-compare-load']")?.focus();
    return;
  }
  const status = $("#corridor-compare-loading");
  if (!dialog.open || !status || (id !== "original" && !corridorValidBranchId(id))) return;
  const choices = [...dialog.querySelectorAll('[data-corridor-action="replay-compare-load"]')];
  const selected = choices.find(button => button.dataset.corridorId === id);
  if (!selected || selected.disabled) return;
  for (const button of choices) button.disabled = true;
  status.textContent = tr("正在打开对照存档…", "Opening the comparison save…");
  const branchId = id === "original" ? null : id;
  const pending = () => active() && dialog.open && status.isConnected;
  const saved = await readCorridorReplaySave(status, pending,
    options => readCorridorSlot(run.side, false, scenario, undefined, branchId, options));
  if (!pending()) return;
  const result = saved?.game && compareCorridorReplays(scenario, run, saved.game);
  if (!result) {
    for (const button of choices) button.disabled = false;
    status.textContent = corridorReasonText(saved?.reason ?? "missing-save");
    selected.focus({preventScroll: true});
    return;
  }
  dialog.close();
  showCorridorReplayComparison(result);
}

function corridorReplayComparisonLayers({frame, map}) {
  const options = [["delta", tr("实绩差值 B − A", "Settled change B − A")], ["a", tr("当前局 A", "Save A")], ["b", tr("对照局 B", "Save B")]];
  return `<select id="corridor-replay-compare-map" aria-label="${tr("回放对比地图", "Replay comparison map")}">
    ${options.map(([id, label]) => `<option value="${id}" ${id === (frame ? map : "a") ? "selected" : ""}
      ${!frame && id !== "a" ? "disabled" : ""}>${label}</option>`).join("")}</select>`;
}

function updateCorridorReplayComparisonMap(map) {
  if (!corridorReplayActive() || !corridorReplayComparisonSnapshot()?.frame || !["delta", "a", "b"].includes(map)) return;
  stopCorridorReplay();
  corridorReplayComparison.map = map;
  renderCorridorReplay();
}

function corridorReplayComparisonLegend(row) {
  return `<div class="legend-title">${tr("实绩货流差值", "Settled freight change")}</div><div class="legend-list">
    ${row({color: corridorReplayChangeColors.more, label: ["B 多运", "More in B"]})}
    ${row({color: corridorReplayChangeColors.less, label: ["B 少运 · 虚线", "Less in B · dashed"], dashed: true})}
    ${row({color: corridorReplayChangeColors.equal, label: ["货量相同", "Equal freight"]})}</div>`;
}

function corridorReplayComparisonMap(report, {frame, map}) {
  const base = corridorMapState(frame && map !== "a" ? frame.b : report, {preview: true, layer: "flow"});
  if (!frame || map !== "delta") return base;
  const values = new Map(frame.routes.map(({id, a, b}) => [id, b - a]));
  const selection = corridorView.selection?.id;
  const lines = base.lines.features.map((feature) => {
    const {properties} = feature;
    const delta = values.get(properties.id) ?? 0;
    const color = corridorReplayChangeColors[delta > 0 ? "more" : delta < 0 ? "less" : "equal"];
    const selected = selection === properties.id;
    const name = delta ? properties.name + " · " + signedIndex(delta) : properties.name;
    return {...feature, properties: {...properties, delta, color, name, opacity: delta || selected ? .99 : .22,
      width: 2 + Math.min(Math.abs(delta) * 1.15, 6) + (selected ? 3 : 0)}};
  }).sort((a, b) => Number(a.properties.id === selection) - Number(b.properties.id === selection) ||
    Number(a.properties.delta < 0) - Number(b.properties.delta < 0) || Math.abs(a.properties.delta) - Math.abs(b.properties.delta));
  const pins = base.pins.map((pin) => ({...pin,
    planningDelta: corridorFacilityUse(pin.id, frame.b.flow).capacity - corridorFacilityUse(pin.id, frame.a.flow).capacity}));
  return {...base, pins, lines: collection(lines)};
}

function corridorReplayOrderLabel({type, project, choice, product, input, offer, warehouse, pathPlan, phaseTwoYear, followup}) {
  const scenario = activeCorridorScenario;
  const study = choice && scenario.strategy.technologies[choice];
  switch (type) {
    case "order": {
      const result = [tr("建设", "Build"), localized(corridorProject(scenario, project, corridorRun).label)];
      if (pathPlan) {
        const date = pathPlan.phaseTwoYear && corridorYearLabel(pathPlan.phaseTwoYear);
        result.push(date ? tr(`目标 ${date}开工二期`, `Target phase two in ${date}`) : tr("计划仅建一期", "Plan phase one only"));
        if (pathPlan.research) result.push(localized(scenario.strategy.technologies[pathPlan.research].label));
      }
      if (followup) result.push(tr("次年计划", "Next year’s plan") + " · " + localized(corridorProject(scenario, followup, corridorRun).label));
      return result.join(" · ");
    }
    case "cancel": return tr("撤回建设", "Withdraw build") + " · " + localized(corridorProject(scenario, project, corridorRun).label);
    case "plan-expansion": return localized(corridorProject(scenario, project, corridorRun).label) + " · " + corridorExpansionTargetLabel(phaseTwoYear);
    case "research": return tr("研究", "Research") + " · " + localized(study.label);
    case "cancel-research": return tr("撤回研究", "Withdraw research");
    case "policy": return tr("政策", "Policy") + " · " + localized(scenario.strategy.policies[choice].label);
    case "clear-policy": return tr("清除政策", "Clear policy");
    case "dispatch": return tr("发运", "Dispatch") + " · " + corridorDispatchLabel(choice);
    case "schedule-dispatch": return tr("预排考核发运", "Schedule assessment freight");
    case "power-plan": return tr("供电", "Power") + " · " + corridorPowerPlanLabel(choice);
    case "stock": return `${corridorWarehouseName(warehouse)} · ${localized(corridorStockModes[choice])}`;
    case "source": return tr("采购", "Sourcing") + " · " + (input === undefined ? localized(scenario.freight[product].label)
      : corridorIngredientName({product, input})) + " · " + corridorSourceName(choice, product, input);
    case "request": {
      const route = scenario.routes[scenario.agreements[offer.id].route];
      return `${tr("预约", "Booking")} · ${localized(route.label)} · ${tr(`${offer.duration} 年`, `${offer.duration} yr`)} · ${budgetPoints(offer.fee)}`;
    }
    case "withdraw": return tr("撤回预约", "Withdraw booking");
    case "pause-feeder": return `${tr("停航报价", "Feeder pause offer")} · ${localized(scenario.cooperation.projects[offer.id].label)} · ${budgetPoints(offer.contribution)}`;
    case "withdraw-feeder-pause": return tr("撤回支线停航报价", "Withdraw feeder pause offer");
    case "renew-supply": case "co-invest": return `${type === "renew-supply" ? tr("续签提案", "Renewal proposal") : tr("共建提案", "Joint proposal")} · ${localized(scenario.cooperation.projects[offer.id].label)} · ${budgetPoints(offer.contribution)}`;
    case "withdraw-co-invest": return tr("撤回共建提案", "Withdraw joint proposal");
    default: return type;
  }
}

function corridorReplayComparisonTable(label, rows) {
  return `<table class="corridor-compare-table" aria-label="${label}"><thead><tr><th scope="col">${label}</th>
    <th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead><tbody>
    ${rows.map(([metric, a, b, delta, id]) => `<tr ${id ? `data-replay-metric="${id}"` : ""}><th scope="row">${metric}</th><td>${a}</td><td>${b}</td>
      <td data-compare-direction="${delta > 0 ? "more" : delta < 0 ? "less" : "equal"}">${signedIndex(delta)}</td></tr>`).join("")}
    </tbody></table>`;
}

function corridorReplayDispatchJump(year, label, target = "dispatch") {
  return `<button type="button" class="secondary" data-corridor-action="replay-year"
    data-corridor-id="${year}" data-corridor-replay-jump="${target}">${label}</button>`;
}

function corridorReplayScheduleYears(schedule, through, notes) {
  return `<ul class="corridor-replay-schedule">${schedule.map(({year, choice}) => {
    const label = escape(`${corridorYearLabel(year)} · ${corridorDispatchLabel(choice)}`);
    const note = notes?.get(year);
    return `<li data-replay-scheduled-year="${year}">${year <= through ? corridorReplayDispatchJump(year, label)
      : `<span>${label}</span>`} ${note ? `<small>${note}</small>` : ""}</li>`;
  }).join("")}</ul>`;
}

function corridorReplayAssessmentDispatch(report, entry) {
  const {strategy} = activeCorridorScenario;
  const check = corridorResilienceAssessment(strategy, corridorRun.side, report);
  const actual = report.dispatch?.id ?? "auto";
  const quantities = report.dispatch
    ? tr(`优先方向 ${corridorBatches(report.dispatch.preferred)} · 其他 ${corridorBatches(report.dispatch.total - report.dispatch.preferred)}`,
      `Preferred ${corridorBatches(report.dispatch.preferred)} · Other ${corridorBatches(report.dispatch.total - report.dispatch.preferred)}`)
    : "";
  const origin = entry && corridorYearLabel(entry.plan.year);
  const basis = !entry ? "" : entry.manual
    ? tr(`本年手动选择 · 原计划 ${corridorDispatchLabel(entry.choice)}`, `Manual choice · Scheduled ${corridorDispatchLabel(entry.choice)}`)
    : tr(`${origin}预排`, `Scheduled in ${origin}`);
  return `<p class="corridor-replay-dispatch-route" data-settled-dispatch="${actual}"><b>${escape(corridorDispatchLabel(actual))}</b></p>
    <p data-settled-freight-check="${check.value}">${corridorAssessmentValue("reserve", check)} · ${corridorGoalGate(check.met)}</p>
    ${quantities ? `<p class="fine">${quantities}</p>` : ""}
    ${basis ? `<p class="fine">${escape(basis)}</p>` : ""}
    ${entry && entry.plan.year !== report.year ? corridorReplayDispatchJump(entry.plan.year,
      tr(`回看${origin}排程`, `Review ${origin} plan`), "dispatch-plan") : ""}`;
}

function corridorReplayComparisonPlace({a, b}) {
  const selection = corridorView.selection;
  if (!selection) return "";
  const {type, id} = selection;
  const node = type === "corridor-node";
  const item = node ? activeCorridorScenario.nodes[id] : corridorRoutes(activeCorridorScenario)[id];
  if (!item) return "";
  const values = [a, b].map(({flow}) => node ? corridorFacilityUse(id, flow) : corridorFlowRoutes(flow)[id]);
  const used = values.map((row) => (node ? row?.used : row?.lots) ?? 0);
  const capacity = values.map((row) => row?.capacity ?? 0);
  return `<section class="corridor-replay-place corridor-compare-place"><h3 tabindex="-1">${localized(item.label)}</h3>
    ${corridorReplayComparisonTable(tr("地图点位", "Map selection"), [
      [node ? tr("使用量", "Used") : tr("实运批次", "Lots carried"), ...used, used[1] - used[0], "route-lots"],
      [tr("可用运力", "Capacity"), ...capacity, capacity[1] - capacity[0], "route-capacity"],
    ])}</section>`;
}

function corridorReplayMarketName(report) {
  const id = report.event.market.id;
  const condition = activeCorridorScenario.marketCycles.conditions.find(market => market.id === id);
  return escape(localized(condition.label));
}

function corridorReplayMarketCalendar(frames, jump) {
  const phases = frames.filter(({a, b, year}) => a.event.market.first === year || b.event.market.first === year);
  const disasters = frames.filter(({a, b}) => [a, b].some(({hazard}) => hazard?.stage === "impact"));
  const region = hazard => escape(localized(activeCorridorScenario.nodes[hazard.node].label));
  return `<details class="corridor-details corridor-compare-calendar">
    <summary>${tr("市场与灾害年份", "Market and disaster years")}</summary>
    <p class="fine">${tr("两局沿用相同规则。下列市场与灾害取自各自的正式战报。",
      "Both runs use the same rules. These markets and disasters come from their settled reports.")}</p>
    <div class="corridor-compare-jumps inline-actions">
      ${phases.map(({year, a, b}) => jump(`market-${year}`, year,
        `A ${corridorReplayMarketName(a)} · B ${corridorReplayMarketName(b)}`, "market-year")).join("")}
      ${disasters.map(({year, a, b}) => jump(`market-disaster-${year}`, year,
        [a, b].flatMap(({hazard}, index) => hazard?.stage === "impact"
          ? [`${index ? "B" : "A"} ${region(hazard)} · ${corridorHazardTitle(hazard)}`] : []).join(" / "), "market-disruption")).join("")}
    </div>
  </details>`;
}

function corridorMarketRematchSummary(frame, side) {
  const scenario = activeCorridorScenario;
  const activity = corridorLocalActivityLabel(scenario, side);
  return `<div class="corridor-compare-outcomes corridor-market-year" data-compare-year-markets tabindex="-1">
    ${[frame.a, frame.b].map((report, index) => {
      const key = index ? "b" : "a";
      const label = index ? tr("B · 原局", "B · Original") : tr("A · 新局", "A · Rematch");
      return `<article data-market-year-side="${key}">
        <small>${label} · <span data-market-id="${report.event.market.id}">${corridorReplayMarketName(report)}</span></small>
        <small>${activity}</small><strong data-market-year-lots>${corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report))}</strong>
        <small>${tr("期末资金", "Closing funds")} · <span data-market-year-budget>${budgetPoints(report.closing[side])}</span></small>
      </article>`;
    }).join("")}
  </div>`;
}

function corridorReplayComparisonPanel({left, right, frame, frames, firstDecision, firstResult, firstAllocation, firstService,
  outcomes, marketStart, marketRematch}) {
  const {side} = left;
  const source = (marketRematch || !marketStart) && left.branch?.sourceRunId === right.runId;
  const topOutcomes = source || marketStart;
  const returnToReport = marketRematch && !outcomes[0];
  const missed = topOutcomes ? tr("未获胜", "No victory") : tr("未达走廊目标", "Corridor goal missed");
  const jump = (id, year, label, target) => year ? `<button type="button" class="secondary" id="corridor-replay-compare-${id}"
    data-corridor-action="replay-year" data-corridor-id="${year}" aria-pressed="${corridorView.year === year}"
    ${target ? `data-corridor-replay-jump="${target}"` : ""}>
    ${label} · ${corridorYearLabel(year)}</button>` : "";
  const outcomesHtml = outcomes.map((outcome, index) => {
    const key = index ? "b" : "a";
    const run = index ? right : left;
    const balance = run.cash[side];
    const marketSide = marketRematch ? index ? tr("原局", "Original") : tr("新局", "Rematch") : "";
    const name = marketStart ? `<small data-compare-opening-market="${run.history[0].event.market.id}">${key.toUpperCase()}
      ${marketSide ? " · " + marketSide : ""} · ${corridorReplayMarketName(run.history[0])}</small>`
      : source ? `<small>${key.toUpperCase()} · ${index ? tr("来源对局", "Source") : tr("当前分支", "Current branch")}</small>` : "";
    const title = outcome ? outcome.victory ? corridorGoalLabel(outcome.victory) : missed
      : tr("对局进行中", "In progress");
    const totals = !outcome ? "" : marketStart ? `<small data-compare-market-trade>${tr("末四年本地交付", "Final four years, local deliveries")} ${outcome.trade.value} / ${outcome.trade.target}</small>`
      : `<small>${tr("末四年全网", source ? "Final network" : "Final four years, network")} ${outcome?.delivered} / ${outcome?.orders}</small>
        <small>${tr("本地贸易交付", source ? "Trade" : "Local trade")} ${outcome?.trade.value} · ${tr("韧性最低交付", source ? "Resilience" : "Resilience floor")} ${outcome?.reserve.value ?? "—"}</small>`;
    return `<article data-compare-outcome="${key}">${name}<strong>${topOutcomes ? "" : key.toUpperCase() + " · "}${title}</strong>
      ${outcome ? `<small data-compare-final-balance="${key}">${tr("期末预算", "Final budget")} <span${balance < 0 ? " data-budget-negative" : ""}>${budgetPoints(balance)}</span></small>
        ${totals}`
        : `<small>${tr(`已结算至${corridorYearLabel(run.completedYears)}`, `Settled through ${corridorYearLabel(run.completedYears)}`)}</small>`}</article>`;
  }).join("");
  const sharedYears = Math.min(left.completedYears, right.completedYears);
  const content = frame ? corridorReplayComparisonYear(frame, side, sharedYears, Boolean(marketStart), marketRematch) :
    `<p class="corridor-compare-missing" role="status">${tr(`B 已结算至${corridorYearLabel(right.completedYears)}。所选年份显示 A 的地图。`,
      `B is settled through ${corridorYearLabel(right.completedYears)}. The map shows A for the selected year.`)}</p>`;
  return `<section class="corridor-replay-comparison" aria-labelledby="corridor-compare-heading"${marketStart ? " data-market-comparison" : ""}${source ? " data-source-comparison" : ""}${marketRematch ? " data-market-rematch" : ""}>
    <div class="section-bar"><h3 id="corridor-compare-heading" tabindex="-1">${marketStart ? tr("市场实绩对照", "Market results") : tr("两局实绩", "Settled comparison")}</h3>
      <button type="button" class="secondary" data-corridor-action="${returnToReport ? "replay-report" : "replay-compare-exit"}">
        ${returnToReport ? tr("返回战报", "Back to report") : tr("返回单局回放", "Single replay")}</button></div>
    ${marketRematch && frame ? corridorMarketRematchSummary(frame, side) : ""}
    ${topOutcomes && !marketRematch ? `<div class="corridor-compare-outcomes">${outcomesHtml}</div>` : ""}
    ${marketStart && !marketRematch ? `<p class="fine">${tr(`两局从${corridorYearLabel(marketStart)}接手，各自使用不同市场日历。`,
      `Both runs start in ${corridorYearLabel(marketStart)} under different market calendars.`)}</p>` : ""}
    <div class="corridor-compare-jumps inline-actions">${jump("decisions", firstDecision, tr("首次不同操作", "First different orders"))}
      ${firstResult === firstDecision ? "" : jump("results", firstResult, tr("首次货流或账目差异", "First freight or ledger change"))}
      ${jump("allocation", firstAllocation, tr("首次配额差异", "First allocation change"), "order-allocation")}
      ${jump("service", firstService, tr("首次履约差异", "First fulfilment change"), "order-service-comparison")}
      ${(marketRematch ? [] : frames.filter(({hazard, year}) => hazard?.changed && (!marketStart || year >= marketStart))).map(({year, hazard}) => jump(`hazard-${year}`, year,
        tr(`受灾结算 · ${localized(activeCorridorScenario.nodes[hazard.node].label)}`,
          `Disaster results · ${localized(activeCorridorScenario.nodes[hazard.node].label)}`), "hazard")).join("")}
      ${marketRematch && sharedYears === 1 ? "" : jump("ending", sharedYears, tr("最后共同结算年", "Last shared year"))}</div>
    ${marketRematch ? corridorReplayMarketCalendar(frames, jump) + `<details class="corridor-details" data-market-rematch-outcomes>
      <summary>${outcomes.every(Boolean) ? tr("两局终局", "Campaign outcomes") : tr("战役进度", "Campaign progress")}</summary>
      <div class="corridor-compare-outcomes">${outcomesHtml}</div></details>` : ""}
    ${content}
    ${topOutcomes ? "" : `<h3>${tr("结局", "Campaign outcomes")}</h3><div class="corridor-compare-outcomes">${outcomesHtml}</div>`}
  </section>`;
}

function corridorReplayRegionalAccounts(a, b) {
  const rows = Object.keys(activeCorridorScenario.regions).map((id) => {
    const closing = b.closing[id] - a.closing[id];
    return {id, closing, net: closing - (b.opening[id] - a.opening[id])};
  }).filter(({net, closing}) => net || closing)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net) || Math.abs(b.closing) - Math.abs(a.closing) || corridorTie(a.id, b.id));
  if (!rows.length) return "";
  const delta = (value) => `<td data-compare-direction="${value > 0 ? "more" : value < 0 ? "less" : "equal"}">${signedIndex(value)}</td>`;
  return `<details class="corridor-details corridor-compare-accounts"><summary>${tr("各地收支差值 B − A", "Regional cash changes B − A")}</summary>
    <table class="corridor-compare-table" aria-label="${tr("各地收支差值 B − A", "Regional cash changes B − A")}"><thead><tr>
      <th scope="col">${tr("地区", "Region")}</th><th scope="col">${tr("本年净收支", "Net cash this year")}</th>
      <th scope="col">${tr("期末预算", "Closing funds")}</th></tr></thead><tbody>
      ${rows.map(({id, closing, net}) => `<tr><th scope="row"><button type="button" class="secondary" id="corridor-compare-account-${id}"
        data-corridor-action="replay-budget" data-corridor-id="${id}">${corridorRegionName(id)}</button></th>${delta(net)}${delta(closing)}</tr>`).join("")}
    </tbody></table></details>`;
}

function corridorReplayHazardComparison({node, owner, capacities, local, dependentCargo, supply, protection}) {
  const scenario = activeCorridorScenario;
  const row = (name, a, b, id) => [name, format(a), format(b), b - a, id];
  const rows = capacities.map(({id, a, b}) => row(localized(scenario.limits[id]), a, b, id));
  rows.push(row(`${corridorRegionName(owner)} · ${tr("交付量", "Deliveries")}`, ...local, "hazard-local"));
  if (supply) rows.push(row(localized(scenario.freight[dependentCargo].label), ...supply, "hazard-supply"));
  const status = protection.map((ready) => ready ? tr("已投用防护", "Protection in service") : tr("无防护", "Unprotected"));
  return `<section data-replay-hazard="${node}" aria-labelledby="corridor-replay-hazard-heading">
    <h3 id="corridor-replay-hazard-heading" tabindex="-1">${localized(scenario.nodes[node].label)}</h3>
    <p class="fine">A · ${status[0]} / B · ${status[1]}</p>
    ${corridorReplayComparisonTable(tr("受灾结算（批）", "Disaster results (lots)"), rows)}</section>`;
}

function corridorReplayComparisonYear(frame, side, sharedYears, marketComparison, marketRematch) {
  const {a, b, delivery: [from, to], decisions, routes, accounts, hazard, dispatch, allocations, orderService} = frame;
  const scheduled = dispatch.some(Boolean);
  const scenario = activeCorridorScenario;
  const trade = (report) => corridorLongMeasure(scenario.strategy, side, "trade", report);
  const [localA, localB] = [a, b].map(trade);
  const metrics = [
    [tr("全网交付", "Network delivered"), `${from.delivered} / ${from.orders}`, `${to.delivered} / ${to.orders}`, to.delivered - from.delivered, "network"],
    ...(!marketRematch ? [
      [corridorLocalActivityLabel(scenario, side), format(localA), format(localB), localB - localA, "trade"],
      [tr("本地期末资金", "Local closing funds"), format(a.closing[side]), format(b.closing[side]), b.closing[side] - a.closing[side], "funds"],
    ] : []),
  ];
  if (marketComparison) {
    const [ordersA, ordersB] = [a, b].map(report => marketRematch
      ? corridorLocalTradeOrders(scenario.strategy, side, report) : report.flow.shipments[side].orders);
    if (ordersA !== null && ordersB !== null) metrics.splice(1, 0, [
      marketRematch ? tr("本地订单", "Local orders") : tr("本地成品订单", "Local finished goods orders"),
      format(ordersA), format(ordersB), ordersB - ordersA, "market-orders"]);
  }
  if (!scheduled && scenario.strategy.checkYears.includes(a.year)) {
    const assess = (report) => corridorLongMeasure(scenario.strategy, side, "reserve", report);
    metrics.push([tr("本地韧性考核", "Local resilience"), assess(a), assess(b), assess(b) - assess(a), "resilience"]);
  }
  const orders = !decisions ? `<p class="fine">${tr("本年提交的操作一致。", "Same orders submitted this year.")}</p>`
    : `<div class="corridor-compare-orders">${decisions.map((entries, index) => `<div data-compare-orders="${index ? "b" : "a"}">
      <strong>${index ? "B" : "A"}</strong>${entries.length ? `<ul>${entries.map((entry) => `<li>${escape(corridorReplayOrderLabel(entry))}
        ${entry.type === "schedule-dispatch" ? corridorReplayScheduleYears(entry.schedule, sharedYears) : ""}</li>`).join("")}</ul>`
        : `<p class="fine">${tr("直接结算", "Settled with existing orders")}</p>`}</div>`).join("")}</div>`;
  const assessment = scheduled ? `<section class="corridor-replay-dispatch" data-dispatch-comparison
    aria-labelledby="corridor-replay-dispatch-heading">
    <h3 id="corridor-replay-dispatch-heading" tabindex="-1">${tr("考核发运实绩", "Assessment freight results")}</h3>
    <div class="corridor-compare-orders">${[a, b].map((report, index) => `<div data-dispatch-side="${index ? "b" : "a"}">
      <strong>${index ? "B" : "A"}</strong>${corridorReplayAssessmentDispatch(report, dispatch[index])}</div>`).join("")}</div>
    </section>` : "";
  const routeRow = ({id, a, b}) => `<li><button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${id}"
    aria-pressed="${corridorView.selection?.id === id}"><span>${localized(corridorRoutes(activeCorridorScenario)[id].label)}</span>
    <strong data-compare-direction="${b > a ? "more" : "less"}">${a} → ${b} · ${signedIndex(b - a)}</strong></button></li>`;
  const ledgerRows = accounts.map(({id, a, b}) => [localized(corridorLedgerLabels[id]), format(a), format(b), b - a, id]);
  const awards = allocations.length ? `<section aria-labelledby="corridor-replay-allocations">
    <h3 id="corridor-replay-allocations" tabindex="-1">${tr("实际订单分配", "Actual order allocations")}</h3>
    ${allocations.map(({id, local, peer, cargo, competitor}) => corridorReplayComparisonTable(
      localized(activeCorridorScenario.contractMarkets.groups[id].label),
      [[cargo, local], [competitor, peer]].map(([product, [before, after]]) => [
        corridorRegionName(corridorContractOwner(product)), format(before), format(after), after - before, "award-" + product]))).join("")}</section>` : "";
  const fulfilment = (label, pair, id) => [label, ...pair.map(({delivered, orders}) => `${format(delivered)} / ${format(orders)}`),
    pair[1].delivered - pair[0].delivered, id];
  const service = orderService.length ? `<section aria-labelledby="corridor-replay-order-service">
    <h3 id="corridor-replay-order-service" tabindex="-1">${tr("实际履约", "Actual order fulfilment")}</h3>
    ${orderService.map(({id, first, annual, period}) => corridorReplayComparisonTable(localized(activeCorridorScenario.contractMarkets.groups[id].label), [
      fulfilment(tr("本年交付／订单", "This year’s deliveries / orders"), annual, "order-service-annual"),
      ...(a.year > first ? [fulfilment(tr(`第 ${first}–${a.year} 年累计`, `Years ${first}–${a.year} total`), period, "order-service-period")] : []),
    ])).join("")}</section>` : "";
  const markets = marketComparison && !marketRematch ? `<p class="fine" data-compare-year-markets tabindex="-1">${tr("本年市场", "This year’s markets")} ·
    ${[a, b].map((report, i) => `<span data-market-id="${report.event.market.id}">${i ? "B" : "A"} ${corridorReplayMarketName(report)}</span>`).join(" / ")}</p>` : "";
  const disruptions = marketRematch && (a.hazard || b.hazard) ? `<div class="corridor-compare-orders" data-compare-year-disruptions tabindex="-1">
    ${[a, b].map(({hazard: event}, index) => `<div data-market-disruption="${index ? "b" : "a"}">
      <strong>${index ? "B" : "A"}</strong><p class="fine">${event
        ? `${escape(localized(scenario.nodes[event.node].label))} · ${corridorHazardTitle(event)}`
        : tr("本年无灾害事件", "No disaster event this year")}</p></div>`).join("")}
  </div>` : "";
  return `${markets}${disruptions}${corridorReplayComparisonTable(tr("本年结算", "Year settled"), metrics)}
    ${awards}
    ${service}
    ${hazard ? corridorReplayHazardComparison(hazard) : ""}
    ${assessment}
    ${corridorReplayRegionalAccounts(a, b)}
    <h3 id="corridor-replay-dispatch-plan-heading" tabindex="-1">${tr("本年提交记录", "Orders submitted this year")}</h3>${orders}
    ${corridorReplayComparisonPlace(frame)}
    <h3>${tr("货量变化的路线", "Routes with freight changes")}</h3>
    ${routes.length ? `<ul class="corridor-compare-routes">${routes.slice(0, 4).map(routeRow).join("")}</ul>
      ${routes.length > 4 ? `<details class="corridor-details" ${routes.slice(4).some(({id}) => id === corridorView.selection?.id) ? "open" : ""}>
        <summary>${tr(`其他 ${routes.length - 4} 条路线`, `${routes.length - 4} more routes`)}</summary>
        <ul class="corridor-compare-routes">${routes.slice(4).map(routeRow).join("")}</ul></details>` : ""}`
      : `<p class="fine">${tr("各路线货量相同。", "All routes carried the same freight.")}</p>`}
    ${accounts.length ? `<details class="corridor-details"><summary>${tr("本地账目差异", "Local ledger changes")}</summary>
      ${corridorReplayComparisonTable(tr("本年入账", "Local net entries"), ledgerRows)}</details>` : ""}`;
}
