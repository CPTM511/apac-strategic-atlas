const corridorGoalIds = (scenario, side) => ["trade", "reserve", "cooperation",
  ...(scenario.power?.grids[side] ? ["power"] : [])];
const corridorGoalFocusKey = () => `apac-atlas-goal/${corridorSlotKey(corridorRun.side, activeCorridorScenario, corridorRun.branch?.id)}`;
const corridorGoalValue = (id) => `${corridorRun.runId}/${id}`;
const corridorGoalLabel = (id) => localized((activeCorridorScenario.strategy.victories ?? corridorLongVictories)[id]
  ?? corridorLongVictories[id]);

function loadCorridorGoalFocus() {
  const saved = readLocal(corridorGoalFocusKey());
  return corridorGoalIds(activeCorridorScenario, corridorRun.side).find((id) => saved === corridorGoalValue(id))
    ?? corridorChallengeForRun(corridorRun)?.goal ?? activeCorridorScenario.strategy.roles[corridorRun.side].preferred;
}

function saveCorridorGoalFocus(id) {
  corridorView.goal = id;
  writeLocal(corridorGoalFocusKey(), corridorGoalValue(id));
}

function corridorGoalResearch(id) {
  const {strategy: {technologies}, years} = activeCorridorScenario;
  const {side, completedYears, draft, research} = corridorRun;
  const name = (tech) => localized(technologies[tech].label);
  const ready = (tech) => corridorCompletedTech(activeCorridorScenario, corridorRun, side, tech, completedYears);
  if (ready(id)) return {ready: true, text: tr(`「${name(id)}」已投用。`, `${name(id)} is operational.`)};

  const studies = research.filter((order) => order.owner === side);
  const other = studies.find((order) => order.id !== id && technologies[order.id].specialization);
  if (other) return {missed: true, text: tr(`本局已选「${name(other.id)}」，无法再研究「${name(id)}」。`,
    `This campaign committed to ${name(other.id)}, so ${name(id)} is locked.`)};

  const next = (technologies[id].requires ?? []).find((tech) => !ready(tech)) ?? id;
  const tech = technologies[next];
  const order = studies.find((study) => study.id === next);
  const year = corridorYear(corridorRun);
  const first = Math.max(year, tech.opens, ...studies.map((study) => corridorResearchEnd(activeCorridorScenario, study) + 1));
  const start = order ?? {id: next, year: draft.technology === next ? year : first};
  const completion = corridorResearchEnd(activeCorridorScenario, start);
  const earliest = next === id ? completion : Math.max(technologies[id].opens, completion + 1) + technologies[id].years - 1;
  if (earliest > years) return {missed: true, text: tr(`剩余年份已不足以完成「${name(id)}」。`, `There are too few years left to complete ${name(id)}.`)};

  if (order || draft.technology === next) {
    const end = corridorYearLabel(completion);
    return {text: order ? tr(`「${name(next)}」研究中，将于 ${end}投用。`, `${name(next)} is in research and becomes operational in ${end}.`)
      : tr(`本年已安排「${name(next)}」，预计 ${end}投用。`, `${name(next)} is planned this year and is expected to be ready in ${end}.`)};
  }

  const reason = corridorResearchReason(activeCorridorScenario, corridorRun, side, next);
  const text = year < tech.opens ? tr(`先为 ${corridorYearLabel(tech.opens)}开放的「${name(next)}」做准备。`,
    `Prepare for ${name(next)}, which opens in ${corridorYearLabel(tech.opens)}.`)
    : reason ? tr(`下一项研究是「${name(next)}」。${corridorReasonText(reason)}`,
      `The next study is ${name(next)}. ${corridorReasonText(reason)}`)
    : tr(`本年可安排「${name(next)}」。`, `You can plan ${name(next)} this year.`);
  return {text, action: year >= tech.opens && [null, "budget", "research-slot"].includes(reason)
    ? ["goal-research", draft.technology ?? next, draft.technology ? tr("查看已安排研究", "Review planned research")
      : tr("查看研究", "View research")] : null};
}

function corridorFreightGoal(id, outcome) {
  const {goals, years, strategy, freight, limits} = activeCorridorScenario;
  const trade = id === "trade";
  const role = strategy.roles[corridorRun.side];
  const metric = outcome[id];
  const cargos = role[`${id}Measure`] ?? [role.measure];
  const measure = cargos[0] === null ? localized(limits[role.primary])
    : cargos.map((cargo) => localized(freight[cargo].label)).join(tr("、", " and "));
  const period = trade ? `${corridorYearLabel(goals.fromYear)}–${corridorYearLabel(years)}`
    : strategy.checkYears.map(corridorYearLabel).join(tr("、", ", "));
  const research = corridorGoalResearch(id);
  const totalYears = trade ? years - goals.fromYear + 1 : strategy.checkYears.length;
  const fail = trade ? metric.years === totalYears && metric.value < metric.target
    : metric.years > 0 && (metric.value < metric.target || (metric.formatTarget !== undefined && metric.formatValue < metric.formatTarget));
  const ready = research.ready && metric.value >= metric.target && (trade || metric.years === totalYears && !fail);
  const progress = metric.years ? tr(`${trade ? "累计" : "最低"} ${format(metric.value)}／${corridorBatches(metric.target)} · 已结算 ${metric.years}／${totalYears} 年`,
    `${trade ? "Cumulative" : "Lowest"} ${format(metric.value)} / ${corridorBatches(metric.target)} · ${metric.years} of ${totalYears} years settled`)
    : tr(`目标 ${corridorBatches(metric.target)} · 尚未进入考核`, `${corridorBatches(metric.target)} target · Assessment has yet to begin`);
  const formatFloor = metric.formatTarget === undefined ? "" : tr(`检修年份每种货物的最低交付目标是 ${corridorBatches(metric.formatTarget)}。${metric.years ? `目前最低 ${corridorBatches(metric.formatValue)}。` : ""}`,
    `Each cargo type needs at least ${corridorBatches(metric.formatTarget)} per assessment year.${metric.years ? ` The lowest so far is ${corridorBatches(metric.formatValue)}.` : ""}`);
  const detail = [trade ? tr(`${period}累计考核「${measure}」。`, `The cumulative total for ${measure} is assessed over ${period}.`)
    : tr(`${period}逐年考核「${measure}」。`, `${measure} is assessed in each of ${period}.`), formatFloor, research.text].filter(Boolean).join(" ");
  return {progress, detail, ready, missed: fail || research.missed,
    action: research.action ?? ["tab", "plan", tr("查看发展路线", "View development paths")]};
}

function corridorCooperationGoal(outcome, report) {
  const scenario = activeCorridorScenario;
  const own = outcome.cooperation.filter(({net}) => Object.hasOwn(net, corridorRun.side));
  const recovered = own.filter((entry) => entry.recovered).length;
  const invitation = report?.cooperation.invitation;
  const pending = corridorRun.draft.joint;
  const nextOpening = corridorRun.jointProjects.filter(({id}) => own.some((entry) => entry.id === id))
    .map((order) => corridorJointOpening(scenario, order)).filter((year) => year > corridorRun.completedYears).sort((a, b) => a - b)[0];
  const status = pending ? tr("本年已有一项共建安排，结算后查看对方决定。", "A project is planned this year. Settle to see your partner’s decision.")
    : invitation ? tr("本年收到一项共建邀约，可查看双方的预计回报。", "You have a joint offer this year. Review the projected returns for both regions.")
    : nextOpening ? tr(`下一项已签工程预计 ${corridorYearLabel(nextOpening)}投运。`, `Your next signed project is due to open in ${corridorYearLabel(nextOpening)}.`)
    : "";
  return {ready: recovered > 0, progress: tr(`${recovered}／1 项共建达标 · 已签 ${own.length} 项`,
    `${recovered} / 1 qualifying projects · ${own.length} signed`),
    detail: [tr("至少一项共建须累计增加成品交付，双方均收回出资和维护成本。",
      "At least one joint project must add final deliveries and recover funding and upkeep for both regions."), status].filter(Boolean).join(" "),
    action: ["cooperation-mode", invitation && !pending ? "offers" : "projects", invitation && !pending
      ? tr("查看邀约", "Review offer") : tr("查看共建项目", "View joint projects")]};
}

function corridorPowerGoalView(outcome, report) {
  const years = activeCorridorScenario.strategy.checkYears;
  const {value, target, covered, met} = outcome.power;
  const settled = years.filter((year) => year <= corridorRun.completedYears).length;
  const period = years.map(corridorYearLabel).join(tr("、", ", "));
  const grid = report?.flow.power.grids[corridorRun.side];
  const forecast = grid && report.year > corridorRun.completedYears
    ? tr(`本年预计基本供电 ${grid.essential}／${grid.essentialDemand}，产业供电 ${corridorPowerUnits(grid.industry)}。`,
      `This year’s forecast is ${grid.essential} / ${grid.essentialDemand} for essentials and ${corridorPowerUnits(grid.industry)} for industry.`) : "";
  return {ready: met, missed: settled > 0 && (covered < settled || value < target),
    progress: settled ? tr(`产业最低 ${value}／${corridorPowerUnits(target)} · 基本用电满足 ${covered}／${settled} 年`,
      `Industry low ${value} / ${corridorPowerUnits(target)} · Essentials met in ${covered} of ${settled} years`)
      : tr(`产业目标 ${corridorPowerUnits(target)} · 尚未进入考核`, `Industry target ${corridorPowerUnits(target)} · Assessment has yet to begin`),
    detail: [tr(`${period}均须满足全部基本用电和产业供电目标。`, `Meet all essential needs and the industry target in each of ${period}.`), forecast].filter(Boolean).join(" "),
    action: ["tab", "power", tr("安排供电", "Manage power")]};
}

function corridorGoalProgress(outcome, report, id = corridorView.goal) {
  const goal = id === "cooperation" ? corridorCooperationGoal(outcome, report)
    : id === "power" ? corridorPowerGoalView(outcome, report) : corridorFreightGoal(id, outcome);
  return {...goal, status: goal.missed ? tr("本局已无法达成本地条件", "Local conditions can no longer be met")
    : goal.ready ? tr("本地条件已满足", "Local conditions met") : ""};
}

function corridorGoalOverview() {
  const {progress, status} = corridorGoalProgress(corridorOutcome(corridorRun, activeCorridorScenario));
  return `<aside class="corridor-goal-overview">
    <div><small>${tr("追踪", "Tracking")} · </small><strong>${corridorGoalLabel(corridorView.goal)}</strong>
      <span>${status || progress}</span></div>
    <button type="button" class="secondary" data-corridor-action="tab" data-corridor-id="strategy">${tr("查看目标", "View goal")}</button>
  </aside>`;
}

function corridorGoalPanel(report, phase, canCompare) {
  const scenario = activeCorridorScenario;
  const outcome = corridorOutcome(corridorRun, scenario);
  const {progress, status, detail, missed, action: [verb, target, label]} = corridorGoalProgress(outcome, report);
  const done = corridorFinished(corridorRun, scenario);
  const network = outcome.delivery === null ? tr("交付率将在末四年开始统计。", "Delivery is measured from the start of the final four years.")
    : tr(`已结算 ${outcome.trade.years} 年，全网交付率 ${percent(outcome.delivery)}。`,
      `Network delivery is ${percent(outcome.delivery)} across ${outcome.trade.years} settled years.`);
  const heading = `<h2 id="corridor-goal-title">${tr("选择追踪目标", "Choose a goal to track")}</h2>`;
  return `<section class="corridor-goal-panel" aria-labelledby="corridor-goal-title">
    ${canCompare ? `<div class="section-bar corridor-goal-heading">${heading}
      <button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="strategy">
        ${tr("对比研究与政策", "Compare strategies")}</button></div>` : heading}
    <div class="corridor-goal-choices" role="group" aria-label="${tr("可追踪目标", "Trackable goals")}">
      ${corridorGoalIds(scenario, corridorRun.side).map((id) => `<button type="button" class="secondary" data-corridor-action="goal-focus"
        data-corridor-id="${id}" aria-pressed="${id === corridorView.goal}">${corridorGoalLabel(id)}</button>`).join("")}
    </div>
    <div class="corridor-goal-progress" aria-live="polite"><strong>${progress}</strong>
      ${status ? `<p class="corridor-goal-status${missed ? " missed" : ""}">${status}</p>` : ""}
      <p>${detail}</p>
      ${done || missed ? "" : `<button type="button" class="primary" data-corridor-action="${verb}" data-corridor-id="${target}">${label}</button>`}
    </div>
    <p class="fine">${tr(`全局门槛是末四年交付率至少 ${scenario.goals.deliveryPercent}%，各地期末预算均非负。`,
      `Every path requires at least ${scenario.goals.deliveryPercent}% network delivery over the final four years and solvent closing balances in every region.`)} ${network}</p>
    <p class="fine">${tr("可随时切换追踪目标。结局仍按所有胜利条件判定。", "Switch the goal you track at any time. The final result considers every victory path.")}</p>
    <p class="subhead">${localized(phase.label)} · ${localized(phase.summary)}</p>
  </section>`;
}
