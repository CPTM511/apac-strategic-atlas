let corridorReplayTimer = null;
const corridorReplayActive = () => state.mode === "corridor" && corridorView.tab === "replay";

function stopCorridorReplay() {
  clearTimeout(corridorReplayTimer);
  corridorReplayTimer = null;
}

function startCorridorReplay(year) {
  stopCorridorReplay();
  Object.assign(corridorView, {tab: "replay", year, selection: null, layer: "flow", notice: null});
  state.open = true;
  renderCorridor();
  $("#corridor-replay-heading")?.focus({preventScroll: true});
}

function renderCorridorReplay() {
  const focus = document.activeElement?.id;
  renderCorridor({keepScroll: true});
  if (focus?.startsWith("corridor-replay-")) {
    const control = document.getElementById(focus);
    (control && !control.disabled ? control : $("#corridor-replay-year"))?.focus({preventScroll: true});
  }
}

function selectCorridorReplayYear(year, jump = false) {
  if (!corridorReplayActive() || !Number.isInteger(year) || !corridorRun.history[year - 1]) return;
  stopCorridorReplay();
  Object.assign(corridorView, {year, selection: null});
  renderCorridorReplay();
  if (jump) $("#corridor-replay-year-heading")?.focus();
}

function scheduleCorridorReplay(run) {
  corridorReplayTimer = setTimeout(() => {
    corridorReplayTimer = null;
    if (!corridorReplayActive() || run !== corridorRun || document.hidden) return;
    const year = corridorView.year + 1;
    Object.assign(corridorView, {year, selection: null});
    if (year < run.completedYears) scheduleCorridorReplay(run);
    renderCorridorReplay();
  }, 1150);
}

function toggleCorridorReplay() {
  if (corridorReplayTimer !== null) stopCorridorReplay();
  else {
    if (corridorView.year === corridorRun.completedYears) corridorView.year = 1;
    corridorView.selection = null;
    scheduleCorridorReplay(corridorRun);
  }
  renderCorridorReplay();
}

function corridorReplayPlayLabel() {
  if (corridorReplayTimer !== null) return tr("暂停回放", "Pause replay");
  return corridorView.year === corridorRun.completedYears ? tr("从头播放", "Replay from start") : tr("播放回放", "Play replay");
}

function pauseCorridorReplayScrubber(event) {
  if (event.target.id !== "corridor-replay-year" || !corridorReplayActive()) return;
  stopCorridorReplay();
  $("#corridor-replay-toggle").textContent = corridorReplayPlayLabel();
  $("#corridor-replay-date").textContent = corridorYearLabel(Number(event.target.value));
}
document.addEventListener("input", pauseCorridorReplayScrubber);
document.addEventListener("pointerdown", pauseCorridorReplayScrubber);
document.addEventListener("change", (event) => {
  if (event.target.id === "corridor-replay-year") selectCorridorReplayYear(Number(event.target.value));
  else if (event.target.id === "corridor-replay-compare-map") updateCorridorReplayComparisonMap(event.target.value);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && corridorReplayTimer !== null) {
    stopCorridorReplay();
    if (corridorReplayActive()) renderCorridorReplay();
  }
});

const corridorReplayBooked = (row, side) => row && (row.buyer === side || row.seller === side);

function corridorReplayMarks(scenario, run) {
  const {side, history} = run;
  const marks = new Map();
  const mark = (year, label) => {
    if (!year || year > run.completedYears) return;
    if (!marks.has(year)) marks.set(year, new Set());
    marks.get(year).add(label);
  };
  mark(1, tr("开局", "Opening"));
  const build = run.projects.find(({owner}) => owner === side);
  if (build) {
    mark(build.year, tr("首项建设", "First investment"));
    const opens = corridorProjectYear(scenario, build);
    if (opens !== build.year) mark(opens, tr("首项投运", "First opening"));
  }
  mark(history.find(({booking}) => corridorReplayBooked(booking, side))?.year, tr("首笔预约结算", "First booking settles"));
  mark(history.find(({booking}) => corridorReplayBooked(booking, side) && booking.remainingYears === 2)?.year,
    tr("两年预约生效", "Two-year booking begins"));
  for (const order of run.jointProjects.filter(({contributions}) => Object.hasOwn(contributions, side))) {
    mark(order.year, tr("共建签约", "Joint project signed"));
    mark(corridorJointOpening(scenario, order), tr("共建投运", "Joint project opens"));
  }
  const specialization = run.research.find(({owner, id}) => owner === side && scenario.strategy.technologies[id].specialization);
  if (specialization) {
    mark(specialization.year, tr("选定研究方向", "Specialization chosen"));
    mark(corridorResearchEnd(scenario, specialization), tr("研究投用", "Research complete"));
  }
  for (const year of scenario.strategy.checkYears) mark(year, tr("韧性考核", "Resilience assessment"));
  mark(run.completedYears, tr("终局", "Final result"));
  return [...marks].sort(([a], [b]) => a - b);
}

function corridorReplayEvidence(report) {
  const scenario = activeCorridorScenario;
  const {side} = corridorRun;
  const {booking, request, nextReservation, cooperation, operations, year} = report;
  const rows = [];
  const line = (label, detail, button = "") => rows.push(`<li><strong>${label}</strong><p>${detail}</p>${button}</li>`);
  const locate = (id, action) => `<button type="button" class="secondary" data-corridor-action="${action}"
    data-corridor-id="${id}">${tr("在地图定位", "Locate on map")}</button>`;
  const projectName = (id) => localized(scenario.projects[id].label);
  const jointName = (id) => localized(scenario.cooperation.projects[id].label);
  const studyName = (id) => localized(scenario.strategy.technologies[id].label);

  for (const order of report.ordered.filter(({owner}) => owner === side)) {
    const ready = corridorYearLabel(corridorProjectYear(scenario, order));
    line(tr("安排建设", "Construction ordered"), tr(`${projectName(order.id)} · ${ready}投运`, `${projectName(order.id)} · opens in ${ready}`),
      locate(scenario.projects[order.id].node, "regional-map"));
  }
  for (const order of report.opened.filter(({owner, id}) => owner === side && !report.ordered.some((planned) => planned.id === id))) {
    line(tr("工程投运", "Project opens"), projectName(order.id));
  }
  if (corridorReplayBooked(booking, side)) {
    const route = localized(corridorRoutes(scenario)[booking.route].label);
    const transfers = `${corridorRegionName(booking.buyer)} → ${corridorRegionName(booking.seller)}`;
    line(tr("预约结算", "Booking settled"), tr(`${route} · 使用 ${booking.used}／${booking.lots} 批。${transfers} 支付 ${budgetPoints(booking.paid)}。`,
      `${route} · used ${booking.used} of ${booking.lots} lots. ${transfers} paid ${budgetPoints(booking.paid)}.`), locate(booking.route, "locate-route"));
  }
  if (request?.accepted && corridorReplayBooked(nextReservation, side)) {
    const start = corridorYearLabel(nextReservation.year);
    const route = localized(corridorRoutes(scenario)[nextReservation.route].label);
    line(tr("预约签约", "Booking agreed"), tr(`${route} · ${start}生效 · 锁定 ${budgetPoints(nextReservation.held)}`,
      `${route} · active in ${start} · ${budgetPoints(nextReservation.held)} held`));
  }
  const signed = cooperation.accepted;
  if (signed && Object.hasOwn(signed.contributions, side)) {
    const {quote} = cooperation;
    const amounts = Object.entries(signed.contributions).map(([owner, points]) => `${corridorRegionName(owner)} ${budgetPoints(points)}`).join(" · ");
    let review = "";
    if (quote?.record?.outsideReturn != null) {
      const {own, rival, outsideReturn} = quote.record;
      const returnPoints = quote.net[quote.partner];
      review = tr(` 预计净回报 ${returnPoints} 加履约 ${own} 分，本案评审 ${returnPoints + own} 分，备选方案 ${outsideReturn + rival} 分。`,
        ` Projected partner return ${returnPoints} plus ${own} track-record points scored ${returnPoints + own}, against ${outsideReturn + rival} for the alternative.`);
    }
    line(tr("跨区共建签约", "Joint project agreed"), tr(`${jointName(signed.id)}。双方出资 ${amounts}。`,
      `${jointName(signed.id)}. Contributions ${amounts}.`) + review, locate(scenario.cooperation.projects[signed.id].node, "regional-map"));
  }
  const localJoint = new Set(cooperation.jointProjects.filter(({contributions}) => Object.hasOwn(contributions, side)).map(({id}) => id));
  for (const effect of cooperation.effects.filter(({id}) => localJoint.has(id))) {
    const localNet = corridorSigned(effect.operating[side]);
    line(effect.opened ? tr("共建投运", "Joint project opens") : tr("共建本年影响", "Annual joint impact"),
      tr(`${jointName(effect.id)} · 全网交付变化 ${signedIndex(effect.deliveries)} 批，本地经营净收益变化 ${localNet}。`,
        `${jointName(effect.id)} · network deliveries change by ${signedIndex(effect.deliveries)} lots, local net operating income by ${localNet}.`));
  }
  for (const study of operations.ordered.filter(({owner}) => owner === side)) {
    line(tr("安排研究", "Research ordered"), studyName(study.id));
  }
  for (const study of operations.finished.filter(({owner}) => owner === side)) {
    line(tr("研究投用", "Research complete"), studyName(study.id));
  }
  if (operations.policy?.owner === side) line(tr("本年政策", "Annual policy"), localized(scenario.strategy.policies[operations.policy.id].label));
  if (scenario.strategy.checkYears.includes(year)) {
    const actual = corridorLongMeasure(scenario.strategy, side, "reserve", report);
    const {reserveTarget} = scenario.strategy.roles[side];
    const power = report.flow.power?.grids[side];
    const supply = power ? tr(` 基本供电 ${power.essential}／${power.essentialDemand}，产业供电 ${power.industry}。`,
      ` Essential power ${power.essential} of ${power.essentialDemand}, industry power ${power.industry}.`) : "";
    line(tr("韧性考核", "Resilience assessment"), tr(`本地交付 ${corridorBatches(actual)}，目标 ${corridorBatches(reserveTarget)}。`,
      `Local delivery ${corridorBatches(actual)} against a target of ${corridorBatches(reserveTarget)}.`) + supply);
  }
  return rows.length ? `<ol class="corridor-replay-evidence">${rows.join("")}</ol>` : "";
}

function corridorReplayPlace(report) {
  const selection = corridorView.selection;
  if (!selection) return "";
  if (selection.type === "corridor-route") {
    const power = activeCorridorScenario.power && corridorPowerLinkKey(selection.id);
    return `<section class="corridor-replay-place">${power ? corridorPowerLinkSummary(power, report) : corridorRouteDetails(selection.id, report)}</section>`;
  }
  const node = activeCorridorScenario.nodes[selection.id];
  const {label, used, capacity} = corridorFacilityUse(selection.id, report.flow);
  return `<section class="corridor-replay-place"><h3>${localized(node.label)}</h3>
    <div class="corridor-limit"><span>${label}</span><strong>${format(used)} / ${format(capacity)}</strong></div>
    ${corridorNodeUsage(node, report.flow)}</section>`;
}

function corridorReplayResult() {
  const scenario = activeCorridorScenario;
  const outcome = corridorOutcome(corridorRun, scenario);
  const title = outcome.victory ? corridorGoalLabel(outcome.victory) : tr("未达走廊目标", "Corridor goal missed");
  const id = outcome.victory ?? corridorView.goal;
  const goal = corridorGoalProgress(outcome, undefined, id);
  const percentValue = outcome.delivery === null ? "—" : percent(outcome.delivery);
  const threshold = `${scenario.goals.deliveryPercent}%`;
  const status = (yes) => yes ? tr("达标", "Met") : tr("未达标", "Missed");
  const row = (label, value, met) => `<div class="corridor-limit"><span>${label}</span>
    <strong data-replay-gate="${met ? "met" : "missed"}">${value} · ${status(met)}</strong></div>`;
  const projects = outcome.cooperation.filter(({net}) => Object.hasOwn(net, corridorRun.side));
  return `<section class="corridor-replay-result" aria-labelledby="corridor-replay-ending">
    <h3 id="corridor-replay-ending">${title}</h3>
    ${row(tr("末四年全网交付率", "Final four years’ network delivery"), `${percentValue} / ${threshold}`,
      outcome.delivery !== null && outcome.delivery >= scenario.goals.deliveryPercent)}
    ${row(tr("各地预算", "All regional budgets"), outcome.balanced ? tr("均非负", "All solvent") : tr("存在赤字", "Has deficits"), outcome.balanced)}
    ${row(corridorGoalLabel(id), goal.progress, goal.ready)}
    <p class="fine">${goal.detail}</p>
    ${projects.map(({id, net, deliveries, recovered}) => `<article class="corridor-replay-return"><strong>${localized(scenario.cooperation.projects[id].label)}</strong>
      <p>${tr(`累计全网交付变化 ${signedIndex(deliveries)} 批`, `Cumulative network deliveries ${signedIndex(deliveries)} lots`)} · ${status(recovered)}</p>
      <p>${Object.entries(net).map(([owner, points]) => `${corridorRegionName(owner)} ${corridorSigned(points)}`).join(" · ")}</p>
    </article>`).join("")}
  </section>`;
}

function corridorReplayPanel(report, comparison) {
  const {completedYears, history} = corridorRun;
  const {year} = report;
  const bars = (reports, name = "") => `<div class="corridor-replay-bars" aria-hidden="true" data-compare-series="${name}" style="--replay-years:${completedYears}">
    ${history.map(({year: at}, index) => {
      const item = reports[index];
      return `<span class="corridor-replay-bar" ${at === year ? 'data-current="true"' : ""} ${item ? "" : 'data-unsettled="true"'}
        style="--replay-bar:${item ? corridorReplayFreight(item).rate : 0}%"></span>`;
    }).join("")}</div>`;
  const series = (name, run) => `<div class="corridor-compare-series" data-compare-series="${name}">
    <small>${name.toUpperCase()} · ${corridorSavedRunLabel(run.branch)}</small>${bars(run.history, name)}</div>`;
  const chart = comparison ? series("a", comparison.left) + series("b", comparison.right) : bars(history);
  const marks = corridorReplayMarks(activeCorridorScenario, corridorRun).map(([value, labels]) =>
    `<button class="secondary" type="button" id="corridor-replay-mark-${value}" data-corridor-action="replay-year" data-corridor-id="${value}"
      data-corridor-replay-jump="true" aria-pressed="${value === year}"><strong>${corridorYearLabel(value)}</strong><small>${[...labels].join(" · ")}</small></button>`).join("");
  const step = (id, value, label, glyph) => `<button type="button" class="secondary" id="corridor-replay-${id}" data-corridor-action="replay-year"
    data-corridor-id="${value}" aria-label="${label}" ${history[value - 1] ? "" : "disabled"}>${glyph}</button>`;
  return `<section class="corridor-replay" aria-labelledby="corridor-replay-heading">
    <div class="section-bar"><h2 id="corridor-replay-heading" tabindex="-1">${tr("战役回放", "Campaign replay")}</h2>
      <button type="button" class="secondary" data-corridor-action="result">${tr("返回结局", "Back to result")}</button></div>
    <div class="corridor-replay-chart">
      <div class="section-bar"><label for="corridor-replay-year">${tr("全网交付率 · 选年份", "Network delivery · choose year")}</label>
        <strong id="corridor-replay-date">${corridorYearLabel(year)}</strong></div>
      ${chart}
      <div class="corridor-replay-controls">
        ${step("previous", year - 1, tr("上一年", "Previous year"), "‹")}
        <input type="range" id="corridor-replay-year" min="1" max="${completedYears}" value="${year}" aria-valuetext="${corridorYearLabel(year)}">
        ${step("next", year + 1, tr("下一年", "Next year"), "›")}
      </div>
    </div>
    <div class="inline-actions corridor-replay-actions">
      ${activeCorridorScenario.branchSaves && !comparison ? `<button class="primary" type="button" id="corridor-replay-fork" data-corridor-action="fork-year">${tr("从本年另开一局", "Branch from this year")}</button>` : ""}
      ${activeCorridorScenario.branchSaves ? `<button class="secondary" type="button" id="corridor-replay-compare" data-corridor-action="replay-compare"
        >${comparison ? tr("更换对照局", "Change save B") : tr("对比存档", "Compare saves")}</button>` : ""}
      <button class="secondary" type="button" id="corridor-replay-report" data-corridor-action="replay-report">${comparison ? tr("A 年度账目", "A year ledger") : tr("年度账目", "Year ledger")}</button></div>
    <h3 id="corridor-replay-year-heading" tabindex="-1">${localized(report.event.label)}</h3>
    ${comparison ? corridorReplayComparisonPanel(comparison) : `${corridorReplayPlace(report)}${corridorReplayEvidence(report)}`}
    <h3>${tr("关键年份", "Key years")}</h3><div class="corridor-replay-marks">${marks}</div>
    ${comparison ? "" : corridorReplayResult()}
  </section>`;
}

function corridorReplayDock(report, comparison) {
  const button = `<button class="primary advance-button" type="button" id="corridor-replay-toggle" data-corridor-action="replay-toggle">${corridorReplayPlayLabel()}</button>`;
  if (comparison) {
    const frame = comparison.frame;
    const side = corridorRun.side;
    return `<div class="dock-turn"><strong>${tr("两局回放", "Compare saves")} · ${corridorYearLabel(report.year)}</strong>
      <small>${localized(report.event.label)}</small></div>
      <div class="dock-metrics" style="--corridor-metrics:2" aria-label="${tr("差值 B − A", "Change B − A")}">
        <div class="dock-stat"><span>${tr("交付差值", "Freight change")}</span><strong>${frame ? signedIndex(frame.delivery[1].delivered - frame.delivery[0].delivered) : "—"}</strong></div>
        <div class="dock-stat"><span>${tr("本地资金差值", "Funds change")}</span><strong>${frame ? corridorSigned(frame.b.closing[side] - frame.a.closing[side]) : "—"}</strong></div>
      </div>${button}`;
  }
  const {delivered, orders, rate} = corridorReplayFreight(report);
  return `<div class="dock-turn"><strong>${tr("地图回放", "Map replay")} · ${corridorYearLabel(report.year)}</strong>
    <small>${localized(report.event.label)}</small></div>
    <div class="dock-metrics" style="--corridor-metrics:2" aria-label="${tr("已结算数据", "Settled figures")}">
      <div class="dock-stat"><span>${tr("全网交付", "Network delivered")}</span><strong>${delivered} / ${orders}
        <small>${orders ? percent(rate) : "—"}</small></strong></div>
      <div class="dock-stat"><span>${tr("本地期末资金", "Local closing funds")}</span><strong>${budgetPoints(report.closing[corridorRun.side])}</strong></div>
    </div>${button}`;
}
