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

function corridorReplayLocalLedger(report, side) {
  const totals = new Map();
  for (const {kind, from, to, points} of report.ledger) {
    if (from !== side && to !== side) continue;
    const net = (to === side ? points : 0) - (from === side ? points : 0);
    totals.set(kind, (totals.get(kind) ?? 0) + net);
  }
  return totals;
}

function compareCorridorReplays(scenario, left, right) {
  if (left.side !== right.side || left.seed !== right.seed || !left.completedYears || !right.completedYears) return null;
  const {side} = left;
  const ordersA = corridorReplayOrders(left);
  const ordersB = corridorReplayOrders(right);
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
    return {year: a.year, a, b, decisions, routes, accounts, delivery: [corridorReplayFreight(a), corridorReplayFreight(b)]};
  });
  const firstDecision = frames.find(({decisions}) => decisions)?.year;
  const firstResult = frames.find(({a, b, routes, accounts, delivery: [from, to]}) =>
    routes.length || accounts.length || a.closing[side] !== b.closing[side] || from.delivered !== to.delivered || from.orders !== to.orders)?.year;
  const outcomes = [left, right].map((run) => corridorFinished(run, scenario) ? corridorOutcome(run, scenario) : null);
  return {left, right, frames, firstDecision, firstResult, outcomes};
}

function clearCorridorReplayComparison() {
  corridorReplayComparison = null;
}

function corridorReplayComparisonSnapshot() {
  if (!corridorReplayComparison || corridorReplayComparison.left !== corridorRun) return null;
  return {...corridorReplayComparison, frame: corridorReplayComparison.frames[corridorView.year - 1]};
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
    corridorDialog(title, `<p id="corridor-compare-loading" role="status">${tr("正在读取存档…", "Reading saves…")}</p>`);
    const pending = $("#corridor-compare-loading");
    const saved = await useCorridorStorage(async () => ({options: await listCorridorSaves(scenario, run.side)}));
    if (!active() || !dialog.open || !pending.isConnected) return;
    if (!saved?.options) {
      pending.textContent = corridorReasonText("save-error");
      return;
    }
    const options = saved.options.filter(({branch, seed, completedYears}) =>
      branch?.id !== run.branch?.id && seed === run.seed && completedYears > 0);
    const date = new Intl.DateTimeFormat(locale(), {month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit"});
    const rows = options.map(({branch, completedYears}) => `<li class="corridor-save-slot">
      <div><strong>${corridorSavedRunLabel(branch)}</strong><small>
        ${tr(`已结算 ${completedYears} 年`, `${completedYears} years settled`)}${branch ? " · " + date.format(branch.createdAt) : ""}</small></div>
      <button type="button" class="secondary" data-corridor-action="replay-compare-load" data-corridor-id="${branch?.id ?? "original"}">${tr("选为 B", "Use as B")}</button></li>`).join("");
    corridorDialog(title, `<p id="corridor-compare-loading" role="status">${tr("选择同一地区、同一市场日历下已结算的存档。", "Choose a settled save from the same region and market calendar.")}</p>
      ${rows ? `<ul class="corridor-save-list">${rows}</ul>` : `<p>${tr("暂无可对照的已结算存档。可以在回放里另开一局。", "No matching settled save yet. You can start a branch from the replay.")}</p>`}`);
    if (rows) dialog.querySelector("[data-corridor-action='replay-compare-load']")?.focus();
    return;
  }
  const status = $("#corridor-compare-loading");
  if (!dialog.open || !status || (id !== "original" && !corridorValidBranchId(id))) return;
  status.textContent = tr("正在打开对照存档…", "Opening the comparison save…");
  const branchId = id === "original" ? null : id;
  const saved = await useCorridorStorage(() => readCorridorSlot(run.side, false, scenario, undefined, branchId));
  if (!active() || !dialog.open || !status.isConnected) return;
  const result = saved?.game && compareCorridorReplays(scenario, run, saved.game);
  if (!result) {
    status.textContent = corridorReasonText(saved?.reason ?? "missing-save");
    return;
  }
  corridorReplayComparison = {...result, map: "delta"};
  corridorView.selection = null;
  dialog.close();
  renderCorridorReplay();
  $("#corridor-compare-heading")?.focus({preventScroll: true});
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
  }).sort((a, b) => Number(a.properties.delta < 0) - Number(b.properties.delta < 0) ||
    Number(a.properties.id === selection) - Number(b.properties.id === selection) || Math.abs(a.properties.delta) - Math.abs(b.properties.delta));
  const pins = base.pins.map((pin) => ({...pin,
    planningDelta: corridorFacilityUse(pin.id, frame.b.flow).capacity - corridorFacilityUse(pin.id, frame.a.flow).capacity}));
  return {...base, pins, lines: collection(lines)};
}

function corridorReplayOrderLabel({type, project, choice, product, input, offer, warehouse}) {
  const scenario = activeCorridorScenario;
  const study = choice && scenario.strategy.technologies[choice];
  switch (type) {
    case "order": return tr("建设", "Build") + " · " + localized(scenario.projects[project].label);
    case "cancel": return tr("撤回建设", "Withdraw build") + " · " + localized(scenario.projects[project].label);
    case "research": return tr("研究", "Research") + " · " + localized(study.label);
    case "cancel-research": return tr("撤回研究", "Withdraw research");
    case "policy": return tr("政策", "Policy") + " · " + localized(scenario.strategy.policies[choice].label);
    case "clear-policy": return tr("清除政策", "Clear policy");
    case "dispatch": return tr("发运", "Dispatch") + " · " + corridorDispatchLabel(choice);
    case "power-plan": return tr("供电", "Power") + " · " + corridorPowerPlanLabel(choice);
    case "stock": return `${corridorWarehouseName(warehouse)} · ${localized(corridorStockModes[choice])}`;
    case "source": return tr("采购", "Sourcing") + " · " + (input === undefined ? localized(scenario.freight[product].label)
      : corridorIngredientName({product, input})) + " · " + corridorSourceName(choice, product, input);
    case "request": {
      const route = scenario.routes[scenario.agreements[offer.id].route];
      return `${tr("预约", "Booking")} · ${localized(route.label)} · ${tr(`${offer.duration} 年`, `${offer.duration} yr`)} · ${budgetPoints(offer.fee)}`;
    }
    case "withdraw": return tr("撤回预约", "Withdraw booking");
    case "co-invest": return `${tr("共建提案", "Joint proposal")} · ${localized(scenario.cooperation.projects[offer.id].label)} · ${budgetPoints(offer.contribution)}`;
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

function corridorReplayComparisonPanel({left, right, frame, firstDecision, firstResult, outcomes}) {
  const {side} = left;
  const jump = (id, year, label) => year ? `<button type="button" class="secondary" id="corridor-replay-compare-${id}"
    data-corridor-action="replay-year" data-corridor-id="${year}" aria-pressed="${corridorView.year === year}">
    ${label} · ${corridorYearLabel(year)}</button>` : "";
  const outcomesHtml = outcomes.map((outcome, index) => {
    const key = index ? "b" : "a";
    const title = outcome ? outcome.victory ? corridorGoalLabel(outcome.victory) : tr("未达走廊目标", "Corridor goal missed")
      : tr("对局进行中", "In progress");
    return `<article data-compare-outcome="${key}"><strong>${key.toUpperCase()} · ${title}</strong>
      ${outcome ? `<small>${tr("末四年全网", "Final four years, network")} ${outcome.delivered} / ${outcome.orders}</small>
        <small>${tr("本地贸易交付", "Local trade")} ${outcome.trade.value} · ${tr("韧性最低交付", "Resilience floor")} ${outcome.reserve.value ?? "—"}</small>`
        : `<small>${tr(`已结算至${corridorYearLabel(right.completedYears)}`, `Settled through ${corridorYearLabel(right.completedYears)}`)}</small>`}</article>`;
  }).join("");
  const content = frame ? corridorReplayComparisonYear(frame, side) :
    `<p class="corridor-compare-missing" role="status">${tr(`B 已结算至${corridorYearLabel(right.completedYears)}。所选年份显示 A 的地图。`,
      `B is settled through ${corridorYearLabel(right.completedYears)}. The map shows A for the selected year.`)}</p>`;
  return `<section class="corridor-replay-comparison" aria-labelledby="corridor-compare-heading">
    <div class="section-bar"><h3 id="corridor-compare-heading" tabindex="-1">${tr("两局实绩", "Settled comparison")}</h3>
      <button type="button" class="secondary" data-corridor-action="replay-compare-exit">${tr("返回单局回放", "Single replay")}</button></div>
    <div class="corridor-compare-jumps inline-actions">${jump("decisions", firstDecision, tr("首次不同操作", "First different orders"))}
      ${firstResult === firstDecision ? "" : jump("results", firstResult, tr("首次货流或账目差异", "First freight or ledger change"))}
      ${jump("ending", Math.min(left.completedYears, right.completedYears), tr("最后共同结算年", "Last shared year"))}</div>
    ${content}
    <h3>${tr("结局", "Campaign outcomes")}</h3><div class="corridor-compare-outcomes">${outcomesHtml}</div>
  </section>`;
}

function corridorReplayComparisonYear(frame, side) {
  const {a, b, delivery: [from, to], decisions, routes, accounts} = frame;
  const metrics = [
    [tr("全网交付", "Network delivered"), `${from.delivered} / ${from.orders}`, `${to.delivered} / ${to.orders}`, to.delivered - from.delivered, "network"],
    [tr("本地期末资金", "Local closing funds"), format(a.closing[side]), format(b.closing[side]), b.closing[side] - a.closing[side], "funds"],
  ];
  if (activeCorridorScenario.strategy.checkYears.includes(a.year)) {
    const assess = (report) => corridorLongMeasure(activeCorridorScenario.strategy, side, "reserve", report);
    metrics.push([tr("本地韧性考核", "Local resilience"), assess(a), assess(b), assess(b) - assess(a), "resilience"]);
  }
  const orders = !decisions ? `<p class="fine">${tr("本年提交的操作一致。", "Same orders submitted this year.")}</p>`
    : `<div class="corridor-compare-orders">${decisions.map((entries, index) => `<div data-compare-orders="${index ? "b" : "a"}">
      <strong>${index ? "B" : "A"}</strong>${entries.length ? `<ul>${entries.map((entry) => `<li>${escape(corridorReplayOrderLabel(entry))}</li>`).join("")}</ul>`
        : `<p class="fine">${tr("直接结算", "Settled with existing orders")}</p>`}</div>`).join("")}</div>`;
  const routeRow = ({id, a, b}) => `<li><button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${id}"
    aria-pressed="${corridorView.selection?.id === id}"><span>${localized(corridorRoutes(activeCorridorScenario)[id].label)}</span>
    <strong data-compare-direction="${b > a ? "more" : "less"}">${a} → ${b} · ${signedIndex(b - a)}</strong></button></li>`;
  const ledgerRows = accounts.map(({id, a, b}) => [localized(corridorLedgerLabels[id]), format(a), format(b), b - a, id]);
  return `${corridorReplayComparisonTable(tr("本年结算", "Year settled"), metrics)}
    <h3>${tr("本年提交记录", "Orders submitted this year")}</h3>${orders}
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
