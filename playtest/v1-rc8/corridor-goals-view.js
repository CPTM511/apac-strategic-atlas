const corridorGoalIds = (scenario, run) => ["trade", "reserve", "cooperation",
  ...(scenario.power?.grids[run.side] ? ["power"] : []),
  ...(corridorTransitProgram(scenario, run) ? ["transit"] : [])];
const corridorGoalFocusKey = () => `apac-atlas-goal/${corridorSlotKey(corridorRun.side, activeCorridorScenario, corridorRun.branch?.id)}`;
const corridorGoalValue = (id) => `${corridorRun.runId}/${id}`;
const corridorGoalLabel = (id) => localized((activeCorridorScenario.strategy.victories ?? corridorLongVictories)[id]
  ?? corridorLongVictories[id]);

function loadCorridorGoalFocus() {
  const saved = readLocal(corridorGoalFocusKey());
  return corridorGoalIds(activeCorridorScenario, corridorRun).find((id) => saved === corridorGoalValue(id))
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
  if (ready(id)) return {text: tr(`「${name(id)}」已投用。`, `${name(id)} is operational.`)};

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
  const fail = trade ? metric.years === totalYears && metric.value < metric.target : metric.checks.some(({met}) => !met);
  const progress = metric.years ? tr(`${trade ? "累计" : "最低"} ${format(metric.value)}／${corridorBatches(metric.target)} · 已结算 ${metric.years}／${totalYears} 年`,
    `${trade ? "Cumulative" : "Lowest"} ${format(metric.value)} / ${corridorBatches(metric.target)} · ${metric.years} of ${totalYears} years settled`)
    : tr(`目标 ${corridorBatches(metric.target)} · 尚未进入考核`, `${corridorBatches(metric.target)} target · Assessment has yet to begin`);
  const formatFloor = metric.formatTarget === undefined ? "" : tr(`检修年份每种货物的最低交付目标是 ${corridorBatches(metric.formatTarget)}。${metric.years ? `目前最低 ${corridorBatches(metric.formatValue)}。` : ""}`,
    `Each cargo type needs at least ${corridorBatches(metric.formatTarget)} per assessment year.${metric.years ? ` The lowest so far is ${corridorBatches(metric.formatValue)}.` : ""}`);
  const detail = [trade ? tr(`${period}累计考核「${measure}」。`, `The cumulative total for ${measure} is assessed over ${period}.`)
    : tr(`${period}逐年考核「${measure}」。`, `${measure} is assessed in each of ${period}.`), formatFloor, research.text].filter(Boolean).join(" ");
  return {progress, detail, ready: outcome.localMet[id], missed: fail || research.missed,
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
  return {ready: outcome.localMet.cooperation, progress: tr(`${recovered}／1 项共建达标 · 已签 ${own.length} 项`,
    `${recovered} / 1 qualifying projects · ${own.length} signed`),
    detail: [tr("至少一项共建须累计增加成品交付，双方均收回出资和维护成本。",
      "At least one joint project must add final deliveries and recover funding and upkeep for both regions."), status].filter(Boolean).join(" "),
    action: ["cooperation-mode", invitation && !pending ? "offers" : "projects", invitation && !pending
      ? tr("查看邀约", "Review offer") : tr("查看共建项目", "View joint projects")]};
}

function corridorPowerGoalView(outcome, report) {
  const years = activeCorridorScenario.strategy.checkYears;
  const {value, target, covered, met, checks} = outcome.power;
  const settled = checks.length;
  const period = years.map(corridorYearLabel).join(tr("、", ", "));
  const grid = report?.flow.power.grids[corridorRun.side];
  const forecast = grid && report.year > corridorRun.completedYears
    ? tr(`本年预计基本供电 ${grid.essential}／${grid.essentialDemand}，产业供电 ${corridorPowerUnits(grid.industry)}。`,
      `This year’s forecast is ${grid.essential} / ${grid.essentialDemand} for essentials and ${corridorPowerUnits(grid.industry)} for industry.`) : "";
  const prepare = activeCorridorScenario.id === mainCorridorScenarioId &&
    corridorPowerPreparationYears(activeCorridorScenario, corridorRun).length > 0;
  return {ready: met, missed: checks.some((check) => !check.met),
    progress: settled ? tr(`产业最低 ${value}／${corridorPowerUnits(target)} · 基本用电满足 ${covered}／${settled} 年`,
      `Industry low ${value} / ${corridorPowerUnits(target)} · Essentials met in ${covered} of ${settled} years`)
      : tr(`产业目标 ${corridorPowerUnits(target)} · 尚未进入考核`, `Industry target ${corridorPowerUnits(target)} · Assessment has yet to begin`),
    detail: [tr(`${period}均须满足全部基本用电和产业供电目标。`, `Meet all essential needs and the industry target in each of ${period}.`), forecast].filter(Boolean).join(" "),
    action: prepare ? ["open-planner", "power-preparation", tr("筹备供电考核", "Prepare for power assessments")]
      : ["tab", "power", tr("安排供电", "Manage power")]};
}

function corridorTransitGoalView({transit}) {
  const scenario = activeCorridorScenario;
  const program = corridorTransitProgram(scenario, corridorRun);
  const {node, project} = program;
  const port = localized(scenario.nodes[node].label);
  const hub = localized(corridorProject(scenario, project, corridorRun).label);
  const {target, checks, years, met} = transit;
  const passed = checks.filter(check => check.met).length;
  const first = corridorYearLabel(scenario.goals.fromYear);
  const last = corridorYearLabel(scenario.years);
  const buildBy = corridorYearLabel(corridorTransitStartBy(scenario, program));
  const research = corridorGoalResearch("trade");
  return {
    ready: met, missed: checks.some(check => !check.met) || research.missed,
    progress: tr(`装卸考核 ${passed}／${years} 年达标 · 每年 ${corridorBatches(target)}外地货`,
      `${passed} of ${years} handling years met · ${corridorBatches(target)} from other regions per year`),
    detail: tr(`${first}至${last}，${port}每年须装卸至少 ${corridorBatches(target)}外地货。${hub}最迟于${buildBy}开工。`,
      `Handle at least ${corridorBatches(target)} from other regions each year at ${port} from ${first} through ${last}. Begin the ${hub} by ${buildBy}.`) + " " + research.text,
    action: research.action ?? ["facility-closeup", node, tr("查看港区货流", "View terminal freight")],
  };
}

function corridorGoalProgress(outcome, report, id = corridorView.goal) {
  const goal = id === "cooperation" ? corridorCooperationGoal(outcome, report)
    : id === "transit" ? corridorTransitGoalView(outcome)
    : id === "power" ? corridorPowerGoalView(outcome, report) : corridorFreightGoal(id, outcome);
  return {...goal, status: goal.missed ? tr("本局已无法达成本地条件", "Local conditions can no longer be met")
    : goal.ready ? tr("本地条件已满足", "Local conditions met") : ""};
}

function corridorGoalReview() {
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  const goal = corridorView.goal;
  if (scenario.id !== mainCorridorScenarioId || !run || !["reserve", "power", "transit"].includes(goal) ||
      !corridorClosingWindow(scenario, run)) return null;
  const first = Math.min(scenario.goals.fromYear, ...scenario.strategy.checkYears);
  if (run.completedYears < first) return null;
  const outcome = corridorOutcome(run, scenario);
  const check = outcome[goal]?.checks?.find(({met}) => !met);
  if (!check) return null;
  const choices = [];
  for (const id of corridorGoalIds(scenario, run)) {
    if (id === goal) continue;
    const progress = corridorGoalProgress(outcome, undefined, id);
    if (progress.missed) continue;
    if (id === "cooperation" && !progress.ready &&
        !run.jointProjects.some(({contributions}) => Object.hasOwn(contributions, run.side))) {
      const funds = corridorAvailable(run, run.side, scenario);
      const year = corridorYear(run);
      const possible = Object.entries(scenario.cooperation.projects).some(([projectId, {partners, shares}]) =>
        partners.includes(run.side) && shares.some(contribution =>
          contribution <= funds && !corridorJointReason(scenario, run, year, {id: projectId, contribution})));
      if (!possible && !run.draft.joint) continue;
    }
    choices.push({id, progress: progress.progress, ready: progress.ready});
  }
  return {goal, check, choices};
}

function corridorGoalReviewBrief() {
  const review = corridorGoalReview();
  if (!review) return "";
  const {goal, check, choices} = review;
  const name = corridorGoalLabel(goal);
  const year = corridorYearLabel(check.year);
  return `<section class="corridor-assessment corridor-goal-review" data-goal-missed="${goal}" data-goal-missed-year="${check.year}"
    aria-labelledby="corridor-goal-review-heading">
    <h3 id="corridor-goal-review-heading" tabindex="-1">${tr(`${year}考核未达标`, `${year} assessment missed`)}</h3>
    <div class="corridor-assessment-line"><span>${name}<small>${corridorAssessmentValue(goal, check)}</small></span>
      ${corridorGoalGate(false)}</div>
    <p class="fine">${choices.length ? tr("这条路线的考核成绩已确定。可用本局剩余回合试算其他目标。",
      "This assessment is final. See what other goals are possible in the turns you have left.")
      : tr("这条路线的考核成绩已确定。可查看本局各条胜利条件。",
        "This assessment is final. Review the victory conditions for this campaign.")}</p>
    ${choices.length ? `<div class="corridor-goal-review-options">${choices.map(({id, progress, ready}) => `
      <button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="closing"
        data-corridor-option="current" data-corridor-origin="goal-review-${id}" data-corridor-review-goal="${id}">
        <span><strong>${tr(`试算${corridorGoalLabel(id)}`, `Preview ${corridorGoalLabel(id)}`)}</strong>
          <small>${ready ? tr("本地条件已满足", "Local conditions met") : progress}</small></span><span aria-hidden="true">›</span></button>`).join("")}</div>`
      : `<button type="button" class="secondary" data-corridor-action="tab" data-corridor-id="strategy">${tr("查看本局目标", "View goals")}</button>`}
    </section>`;
}

function corridorAssessmentBrief(report, forecast) {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId || !scenario.strategy.checkYears.includes(report.year)) return "";
  const {side} = corridorRun;
  const reserve = corridorResilienceAssessment(scenario.strategy, side, report);
  const power = corridorPowerAssessment(scenario, side, report);
  const row = (id, check) => `<div class="corridor-assessment-line" data-assessment-goal="${id}">
    <span>${id === "power" ? tr("供电", "Power") : tr("韧性货运", "Freight resilience")}<small>${corridorAssessmentValue(id, check)}</small></span>
    ${corridorGoalGate(check.met, forecast)}</div>`;
  const available = forecast && report.year === corridorYear(corridorRun) &&
    (Boolean(Object.keys(corridorDispatchOptions(scenario, corridorRun) ?? {}).length) || power ||
      corridorStrategyOptions(scenario, corridorRun).some(({type}) =>
        type === "clear-policy" || (type === "policy" && !corridorRun.draft.policy)));
  return `<section class="corridor-assessment" data-assessment-year="${report.year}" aria-labelledby="corridor-assessment-heading">
    <h3 id="corridor-assessment-heading" tabindex="-1">${forecast ? tr("本年考核预览", "This year’s assessment forecast") : tr("本年考核结果", "Assessment results")}</h3>
    ${row("reserve", reserve)}${power ? row("power", power) : ""}
    ${available ? `<button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="assessment">
      ${tr("比较本年应对", "Compare responses")}</button>` : ""}
  </section>`;
}

function corridorClosingBrief(service) {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId || !corridorClosingWindow(scenario, corridorRun)) return "";
  const year = corridorYear(corridorRun);
  const preparation = corridorTradePreparation(scenario, year);
  if (preparation && !["trade", "transit"].includes(corridorView.goal)) return "";
  const canBook = corridorOfferEntries().some((entry) =>
    !corridorNetworkOfferReason(scenario, corridorRun, year, corridorInitialOffer(entry)));
  const label = service ? tr("末期订单履约", "Final order fulfilment")
    : preparation && corridorView.goal === "transit" ? tr("末期枢纽经营", "Prepare for final port service")
    : preparation ? tr("末期贸易准备", "Prepare for final trade") : tr("终局经营", "Closing strategy");
  const figures = service && `${format(service.current.delivered)} / ${format(service.current.orders)}`;
  return `<div class="corridor-local-decision corridor-closing-entry"${service ? ` data-final-service-brief="${year}"` : ""}>
    <span><strong>${label}</strong>
      <small>${service ? tr(`${corridorYearLabel(year)}预计交付 ${figures} 批`, `${corridorYearLabel(year)} · ${figures} expected`)
        : preparation && corridorView.goal === "transit" ? tr("比较未来装卸量和枢纽投运时间", "Compare future throughput and the hub opening year")
        : preparation ? tr("比较两年建设与末四年交付", "Compare phased construction and final deliveries")
        : tr("比较本年安排对终局的影响", "Test this year’s choices through the ending")}</small></span>
    <div class="inline-actions">
      <button type="button" class="${service ? "primary" : "secondary"}" data-corridor-action="open-planner" data-corridor-id="closing">
        ${service ? tr("对比履约方案", "Compare fulfilment") : tr("推演终局", "Preview ending")}</button>
      ${canBook ? `<button type="button" class="secondary" data-corridor-action="cooperation-mode" data-corridor-id="bookings">
        ${tr("运力报价", "Capacity offers")}</button>` : ""}
    </div></div>`;
}

function corridorTradeMarketSwitch(challenge = corridorChallengeForRun(corridorRun)) {
  const alternate = corridorChallengeByKey(challenge?.tradeAlternate);
  if (!alternate) return "";
  const label = tr("换市场", "Other market");
  const name = `${label} · ${localized(alternate.title)}`;
  return `<button type="button" class="secondary" data-open-corridor data-corridor-challenge="${alternate.key}"
    aria-label="${escape(name)}" title="${escape(name)}">${label}</button>`;
}

function corridorTradeChallengeBrief(report) {
  const challenge = corridorChallengeForRun(corridorRun);
  const setup = challenge?.tradePreparation;
  const scenario = activeCorridorScenario;
  if (!setup || report.year !== challenge.year && !(setup.terminal && report.year === corridorYear(corridorRun) &&
      corridorClosingWindow(scenario, corridorRun))) return "";
  const target = scenario.strategy.roles[corridorRun.side].tradeTarget;
  const port = challenge.goal === "transit" && corridorTransitProgram(scenario, corridorRun);
  const title = port ? tr(`外地货考核 · 每年 ${corridorBatches(port.target)}`, `Outside freight target · ${corridorBatches(port.target)} per year`)
    : tr(`贸易目标 · ${corridorBatches(target)}`, `Trade target · ${corridorBatches(target)}`);
  const {used, limits} = report.flow;
  const rows = setup.limits.map(id => `<div class="corridor-limit"><span>${localized(scenario.limits[id])}</span>
    <strong>${format(used[id])} / ${corridorBatches(limits[id])}</strong></div>`).join("");
  return `<section class="corridor-explanation corridor-closing-entry" data-trade-challenge="${challenge.key}"
    aria-labelledby="corridor-trade-challenge-heading">
    <div class="section-bar"><h3 id="corridor-trade-challenge-heading" tabindex="-1">
      ${title}</h3>
      <small>${tr(`第 ${scenario.goals.fromYear}–${scenario.years} 年`, `Years ${scenario.goals.fromYear}–${scenario.years}`)}</small></div>
    <div class="inline-actions">${setup.terminal ? `<button type="button" class="primary" data-corridor-action="locate-node"
      data-corridor-id="${setup.terminal}">${tr("查看港区", "View port")}</button>`
      : `<button type="button" class="primary" data-corridor-action="open-planner" data-corridor-id="closing"
        data-corridor-option="build/${setup.project}">${tr("比较工程方案", "Compare builds")}</button>`}${corridorTradeMarketSwitch(challenge)}</div>
    <p class="fine">${tr("本年预计占用", "Projected use this year")}</p>${rows}
  </section>`;
}

function corridorAssessmentPreparationBrief() {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId) return "";
  if (corridorView.goal === "power") {
    const checks = corridorPowerPreparationYears(scenario, corridorRun);
    if (checks.length) {
      const {target} = scenario.power.grids[corridorRun.side];
      const period = checks.map(corridorYearLabel).join(tr("、", ", "));
      return `<section class="corridor-assessment corridor-assessment-preparation" data-power-preparation-year="${checks[0]}"
        aria-labelledby="corridor-preparation-title">
        <div><h3 id="corridor-preparation-title" tabindex="-1">${tr("供电考核准备", "Prepare for power assessments")}</h3>
          <p>${tr(`${period} · 产业供电须达 ${corridorPowerUnits(target)}`,
            `${period} · Industry needs ${corridorPowerUnits(target)}`)}</p></div>
        <button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="power-preparation">
          ${tr("比较电源与互济", "Compare generation and exchanges")}</button>
      </section>`;
    }
  }
  const year = corridorUpcomingAssessment(scenario, corridorRun);
  if (!year) return "";
  const {side, projectRules, projects} = corridorRun;
  const target = corridorBatches(scenario.strategy.roles[side].reserveTarget);
  const remaining = year - corridorYear(corridorRun);
  const repair = "hedland-storm-recovery";
  const compareRepair = side === "pilbara" && scenario.projectRulesets?.[projectRules]?.["pilbara-backup-yard"] &&
    projects.some(({id, owner}) => id === "pilbara-backup-yard" && owner === side) &&
    remaining + 1 >= scenario.projects[repair].years && !corridorProjectReason(corridorRun, side, repair, scenario);
  return `<section class="corridor-assessment corridor-assessment-preparation" data-preparation-year="${year}" aria-labelledby="corridor-preparation-title">
    <div><h3 id="corridor-preparation-title" tabindex="-1">${tr(`${corridorYearLabel(year)}考核准备`, `Prepare for ${corridorYearLabel(year)}`)}</h3>
      <p>${tr(`距考核 ${remaining} 年 · 货运目标 ${target}`,
        `${remaining} ${remaining === 1 ? "turn" : "turns"} until assessment · freight target ${target}`)}</p></div>
    <button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="preparation"
      ${compareRepair ? `data-corridor-option="build/${repair}"` : ""}>
      ${compareRepair ? tr("比较黑德兰复航", "Compare Hedland recovery") : tr("推演考核", "Preview assessment")}</button>
  </section>`;
}

function corridorFreightScheduleBrief() {
  const schedule = corridorDispatchSchedule(activeCorridorScenario, corridorRun);
  if (!schedule.length) return "";
  const years = schedule.map(({year}) => corridorYearLabel(year)).join(tr("、", ", "));
  const saved = schedule.filter(({choice}) => choice !== "auto").length;
  return `<div class="corridor-local-decision" data-freight-schedule-saved="${saved}">
    <span><strong>${tr("货运考核发运", "Assessment freight")}</strong><small>${years}${saved
      ? tr(` · 已安排 ${saved} 年`, ` · ${saved} planned`) : ""}</small></span>
    <button id="corridor-freight-schedule" type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="freight-schedule">
      ${tr("比较发运", "Plan routes")}</button></div>`;
}

function corridorResearchDeadlineBrief() {
  const study = corridorResearchDeadline(activeCorridorScenario, corridorRun, corridorView.goal);
  if (!study) return "";
  const tech = activeCorridorScenario.strategy.technologies[study.id];
  return `<div class="corridor-local-decision corridor-research-deadline" data-research-deadline="${study.id}">
    <span><strong>${tr("研究最迟本年启动", "Last year to start research")}</strong>
      <small>${localized(tech.label)}</small></span>
    <button type="button" class="secondary" data-corridor-action="research-deadline" data-corridor-id="${study.id}">
      ${tr("查看研究", "View research")}</button></div>`;
}

function corridorVerdictRetry(outcome, selected, tradeYears, localDeficit) {
  if (localDeficit) {
    const {year, project} = corridorDeficitRetry(corridorRun, localDeficit.firstYear);
    return project ? {year, label: tr("复核最近的本地工程", "Review the last local investment"),
      detail: `${corridorYearLabel(year)} · ${localized(corridorProject(activeCorridorScenario, project, corridorRun).label)}`}
      : {year, label: tr("持续赤字的起点", "Start of the deficit"),
        detail: `${corridorYearLabel(year)} · ${budgetPoints(localDeficit.firstBalance)}`};
  }
  const research = corridorEndingResearchRetry(activeCorridorScenario, corridorRun, outcome, selected);
  if (research) {
    const tech = localized(activeCorridorScenario.strategy.technologies[research.goal].label);
    return {year: research.year, research,
      label: tr("货运达标 · 缺少研究", "Freight met · Research needed"),
      detail: tech};
  }
  if (selected === "trade" && outcome.trade.value < outcome.trade.target && tradeYears.length) {
    const lowest = tradeYears.reduce((best, row) => row.lots < best.lots ? row : best);
    return {year: lowest.year, label: tr("末四年本地交付", "Local trade in the final four years"),
      detail: tr(`${format(outcome.trade.value)}／${corridorBatches(outcome.trade.target)} · ${corridorYearLabel(lowest.year)}交付最低`,
        `${format(outcome.trade.value)} / ${corridorBatches(outcome.trade.target)} · Lowest in ${corridorYearLabel(lowest.year)}`)};
  }
  if (selected !== "reserve" && selected !== "power") return null;
  const shortfall = outcome[selected]?.checks.find(({met}) => !met);
  if (!shortfall) return null;
  const storm = selected === "reserve" && corridorTyphoonAssessmentRetry(activeCorridorScenario, corridorRun, shortfall);
  if (storm) return {year: shortfall.year, storm, label: tr("台风减运后的考核缺口", "Assessment missed after typhoon losses"),
    detail: `${corridorYearLabel(shortfall.year)} · ${corridorAssessmentValue(selected, shortfall)}`};
  const expansion = corridorExpansionRetry(activeCorridorScenario, corridorRun, selected, shortfall);
  return {year: shortfall.year, label: tr("首次考核缺口", "First missed assessment"),
    detail: `${corridorYearLabel(shortfall.year)} · ${corridorAssessmentValue(selected, shortfall)}`, expansion};
}

function corridorEndingCashReview(deficits) {
  if (!deficits.length) return "";
  return `<div class="corridor-ending-deficits" role="group" aria-label="${tr("赤字地区账目", "Accounts of regions in deficit")}">
    ${deficits.map(({side, firstYear, firstBalance, closing}) => `<button type="button" class="secondary corridor-ending-deficit"
      id="corridor-deficit-${side}" data-corridor-action="ending-budget" data-corridor-id="${side}" data-ending-deficit-year="${firstYear}">
      <span><strong>${corridorRegionName(side)}</strong><small>${tr(`${corridorYearLabel(firstYear)}起 · ${budgetPoints(firstBalance)}`,
        `Since ${corridorYearLabel(firstYear)} · ${budgetPoints(firstBalance)}`)}</small></span>
      <span><strong data-budget-negative>${budgetPoints(closing)}</strong><small>${tr("终局", "Final")}</small></span>
      <span aria-hidden="true">›</span></button>`).join("")}</div>`;
}

function corridorEndingMetric(scenario, run, outcome, tracked) {
  if (scenario.id !== mainCorridorScenarioId || !corridorFinished(run, scenario)) return null;
  const {history, side} = run;
  const last = run.completedYears;
  const recent = history.filter(({year}) => year >= scenario.goals.fromYear);
  const lowest = (rows, value) => rows.reduce((best, row) => value(row) < value(best) ? row : best);
  const metric = (kind, label, actual, target, year, met, {jump = "true", detail} = {}) =>
    ({kind, label, actual, target, year, met, jump, detail});
  if (!outcome.balanced) {
    const {side: region, firstYear, firstBalance} = corridorEndingDeficits(run)[0];
    return metric("budget", tr("持续赤字起点", "Deficit begins"), firstBalance, 0, firstYear, false,
      {detail: corridorRegionName(region)});
  }
  if (outcome.delivery === null || outcome.delivery < scenario.goals.deliveryPercent) {
    const rate = ({flow}) => {
      const extra = flow.background?.route ? flow.background : {demand: 0, delivered: 0};
      const orders = flow.orders + extra.demand;
      return orders ? (flow.delivered + extra.delivered) / orders : Infinity;
    };
    return metric("network", tr("末四年全网交付率", "Final four years’ network delivery"),
      outcome.delivery, scenario.goals.deliveryPercent, lowest(recent, rate).year, false);
  }
  const goal = outcome.victory ?? (Object.hasOwn(outcome.localMet, tracked) ? tracked : scenario.strategy.roles[side].preferred);
  if (goal === "cooperation") {
    const qualified = outcome.cooperation.filter(({recovered, net}) => recovered && Object.hasOwn(net, side));
    const project = qualified[0]?.id;
    const first = project && history.find(({cooperation}) => cooperation.effects.some(({id, opened}) => id === project && opened));
    return metric(goal, tr("达标共建项目", "Qualifying joint projects"), qualified.length, 1, first?.year ?? last, Boolean(qualified.length),
      {jump: "decisions", detail: project && localized(scenario.cooperation.projects[project].label)});
  }
  const result = outcome[goal];
  if (goal === "trade") {
    const worst = lowest(recent, report => corridorLongMeasure(scenario.strategy, side, "trade", report));
    return metric(goal, tr("末四年本地交付", "Final four years’ local deliveries"), result.value, result.target, worst.year,
      outcome.localMet.trade, {detail: !result.researched ? tr("贸易研究尚未投用", "Trade research incomplete") : undefined});
  }
  const measure = check => goal === "power" ? check.industry : check.value;
  const missed = result.checks.find(({met}) => !met);
  const check = missed ?? lowest(result.checks, measure);
  if (goal === "power" && check.essential < check.essentialDemand) {
    return metric("essential", tr("考核年基本用电", "Essential supply at assessment"), check.essential,
      check.essentialDemand, check.year, false, {jump: "power"});
  }
  const labels = {transit: missed ? tr("未达标年外地货装卸", "Outside freight at missed assessment")
    : tr("最低外地货装卸", "Lowest outside freight handled"),
    reserve: tr("关键年韧性交付", "Freight resilience assessment"), power: tr("关键年产业供电", "Industrial power assessment")};
  const detail = goal === "transit" && !check.ready ? tr("本年枢纽尚未投运", "Hub not yet open this year")
    : goal !== "power" && !result.researched ? tr("所需研究尚未投用", "Required research incomplete") : undefined;
  return metric(goal, labels[goal], measure(check), check.target, check.year, outcome.localMet[goal],
    {jump: goal === "reserve" ? "decisions" : goal, detail});
}

function corridorEndingMetricValue({kind, actual, target}) {
  if (kind === "budget") return budgetPoints(actual);
  if (kind === "network") return `${actual === null ? "—" : percent(actual)} / ${percent(target)}`;
  const limit = kind === "cooperation" ? format(target)
    : kind === "essential" || kind === "power" ? corridorPowerUnits(target) : corridorBatches(target);
  return `${format(actual)} / ${limit}`;
}

function corridorEndingMetricBrief(metric, fromMap = false) {
  if (!metric) return "";
  const {kind, label, detail, year, met, jump} = metric;
  const value = corridorEndingMetricValue(metric);
  const basis = kind === "budget" ? label : label + tr(" · 实绩／门槛", " · Actual / target");
  return `<div class="corridor-ending-metric" data-ending-metric="${kind}" data-ending-metric-met="${met}">
    <div><small>${basis}</small><strong>${value}</strong>${detail ? `<small>${detail}</small>` : ""}</div>
    <button type="button" class="secondary" data-corridor-action="${fromMap ? "campaign-result-year" : "open-replay"}"
      data-corridor-id="${year}" data-corridor-replay-jump="${jump}"
      aria-label="${escape(tr(`查看${corridorYearLabel(year)}的证据`, `Review the evidence in ${corridorYearLabel(year)}`))}">
      ${corridorYearLabel(year)} <span aria-hidden="true">›</span></button></div>`;
}

function corridorCampaignVerdict(outcome, replay = false, reportControls = "") {
  const scenario = activeCorridorScenario;
  const {goals} = scenario;
  const title = outcome.victory ? corridorGoalLabel(outcome.victory) : tr("战役结束 · 未获胜", "Campaign ended · No victory");
  const selected = outcome.victory ?? corridorView.goal;
  const main = scenario.id === mainCorridorScenarioId;
  const tradeYears = main ? corridorRun.history.filter(({year}) => year >= goals.fromYear).map(report =>
    ({year: report.year, lots: corridorLongMeasure(scenario.strategy, corridorRun.side, "trade", report)})) : [];
  const deficits = main && !outcome.balanced ? corridorEndingDeficits(corridorRun) : [];
  const localDeficit = deficits.find(({side}) => side === corridorRun.side);
  const retry = main && !replay && !outcome.victory && corridorVerdictRetry(outcome, selected, tradeYears, localDeficit);
  const preparation = retry?.expansion;
  const research = retry?.research;
  const storm = retry?.storm;
  const retryYear = storm?.year ?? preparation?.year ?? retry?.year;
  const retryAction = storm ? "fork-typhoon-preparation" : preparation ? "fork-expansion-preparation"
    : research ? "fork-ending-research" : "fork-result-year";
  const retryLabel = retry && (preparation ? tr(`比较${corridorYearLabel(retryYear)}开工`, `Compare a ${corridorYearLabel(retryYear)} start`)
    : storm ? tr("重做台风准备", "Retry storm prep") : tr(`重试${corridorYearLabel(retryYear)}`, `Retry ${corridorYearLabel(retryYear)}`));
  const retryDetail = preparation ? preparation.opened === null ? tr("二期尚未开工", "Phase two never started")
    : tr(`扩建于${corridorYearLabel(preparation.opened)}投运`, `Expansion opened in ${corridorYearLabel(preparation.opened)}`) : retry?.label;
  const anotherMarket = !replay && main ? corridorTradeMarketSwitch() : "";
  const compareSource = main && corridorCanCompareSource(corridorRun);
  const sourceLabel = corridorRun.branch?.kind === "market" ? tr("对照原市场", "Compare original market") : tr("对照来源", "Compare source");
  const deliveryMet = outcome.delivery !== null && outcome.delivery >= goals.deliveryPercent;
  const delivery = outcome.delivery === null ? tr("无订单", "No orders") : percent(outcome.delivery);
  const row = (label, value, met) => `<div class="corridor-assessment-line"><span>${label}<small>${value}</small></span>${corridorGoalGate(met)}</div>`;
  const action = replay ? "replay-year" : "open-replay";
  const years = (id, checks) => `<div class="corridor-assessment-years">${checks.map((check) => {
    return `<button type="button" class="secondary" data-assessment-jump="${id}" data-corridor-action="${action}"
      data-corridor-id="${check.year}" data-corridor-replay-jump="${id === "transit" ? id : "true"}"><span><b>${corridorYearLabel(check.year)}</b>
      <small>${corridorAssessmentValue(id, check)}</small></span>${corridorGoalGate(check.met)}<span aria-hidden="true">›</span></button>`;
  }).join("")}</div>`;
  const tradeBreakdown = tradeYears.length ? `<div class="corridor-trade-years" role="group"
    aria-label="${tr("本地贸易年度交付", "Local trade deliveries by year")}">
    ${tradeYears.map(({year, lots}) => `<button type="button" class="secondary" data-trade-year="${year}"
      data-corridor-action="${action}" data-corridor-id="${year}" data-corridor-replay-jump="true">
      <small>${corridorYearLabel(year)}</small><strong>${corridorBatches(lots)}</strong></button>`).join("")}</div>` : "";
  const labelId = replay ? "corridor-replay-ending" : "corridor-campaign-ending";
  const heading = reportControls ? "h2" : "h3";
  return `<section class="corridor-campaign-verdict" aria-labelledby="${labelId}">
    <${heading} id="${labelId}" tabindex="-1">${title}</${heading}>
    ${replay ? "" : corridorEndingMetricBrief(corridorEndingMetric(scenario, corridorRun, outcome, selected))}
    ${replay ? "" : `<div class="inline-actions corridor-verdict-actions"${retry || compareSource || anotherMarket ? " data-compact-actions" : ""}>
      ${retry ? `<button type="button" class="primary" data-corridor-action="${retryAction}"
        data-corridor-id="${retryYear}">${retryLabel}</button>` : ""}
      ${compareSource && !retry ? `<button type="button" class="primary" data-corridor-action="replay-source">${sourceLabel}</button>` : ""}
      ${anotherMarket ? `<button type="button" class="${retry ? "secondary" : "primary"}" data-corridor-action="replay-markets">${tr("对照市场", "Compare markets")}</button>` : ""}
      ${main ? `<button type="button" class="${retry || compareSource || anotherMarket ? "secondary" : "primary"}"
        data-corridor-action="campaign-results">${tr("经营成果", "Campaign results")}</button>` : ""}
      <button type="button" class="${main || retry || compareSource || anotherMarket ? "secondary" : "primary"}" data-corridor-action="open-replay" data-corridor-id="1"
        aria-label="${tr("打开战役回放", "Open campaign replay")}">${retry || compareSource || anotherMarket ? tr("回放", "Replay") : tr("打开战役回放", "Open campaign replay")}</button>
      ${anotherMarket || (main ? `<button type="button" class="secondary" data-corridor-action="rematch">${tr("再玩一局", "Play again")}</button>` : "")}
      ${compareSource && retry ? `<button type="button" class="secondary" data-corridor-action="replay-source">${sourceLabel}</button>` : ""}
    </div>`}
    ${retry ? `<div class="corridor-local-decision corridor-verdict-retry" data-ending-retry="${retryYear}"${storm
      ? ` data-ending-storm-retry="${storm.assessment.year}"` : preparation ? ` data-ending-expansion-retry="${preparation.assessment}"`
        : research ? ` data-ending-research-retry="${research.goal}"` : ""}>
      <span><strong>${retryDetail}</strong><small>${retry.detail}</small></span>
      ${preparation || storm ? `<button type="button" class="secondary" data-corridor-action="fork-result-year"
        data-corridor-id="${retry.year}">${tr("重试考核年", "Retry assessment")}</button>` : ""}</div>` : ""}
    ${reportControls}
    ${main && !replay ? corridorEndingHazards() : ""}
    ${main && !replay ? corridorEndingOrderReviews() : ""}
    ${main && !replay ? corridorEndingOrderServices() : ""}
    <h4>${tr("全网门槛", "Network requirements")}</h4>
    ${row(tr("末四年交付率", "Final four years’ delivery"),
      tr(`${delivery} / ${goals.deliveryPercent}% · ${format(outcome.delivered)}／${format(outcome.orders)} 批`,
        `${delivery} / ${goals.deliveryPercent}% · ${format(outcome.delivered)} of ${format(outcome.orders)} lots`), deliveryMet)}
    ${row(tr("期末预算", "Closing balances"), outcome.balanced ? tr("各地均非负", "All regions solvent")
      : deficits.length ? tr(`${deficits.length} 地赤字`, `${deficits.length} ${deficits.length === 1 ? "region" : "regions"} in deficit`)
        : tr("有地区赤字", "Regional deficits"), outcome.balanced)}
    ${corridorEndingCashReview(deficits)}
    <h4>${tr("本地胜利条件", "Local victory paths")}</h4>
    ${corridorGoalIds(scenario, corridorRun).map((id) => {
      const {progress, detail, ready} = corridorGoalProgress(outcome, undefined, id);
      return `<details class="corridor-details corridor-verdict-path" data-victory-path="${id}" ${id === (research?.goal ?? selected) ? "open" : ""}>
        <summary><span>${corridorGoalLabel(id)}</span>${corridorGoalGate(ready)}</summary>
        <p><strong>${progress}</strong></p><p>${detail}</p>
        ${id === "trade" ? tradeBreakdown : ""}
        ${["reserve", "power", "transit"].includes(id) ? years(id, outcome[id].checks) : ""}
        ${id === "cooperation" ? corridorJointGoalTotals(outcome.cooperation.filter(({net}) => Object.hasOwn(net, corridorRun.side))) : ""}</details>`;
    }).join("")}
  </section>`;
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
      ${corridorGoalIds(scenario, corridorRun).map((id) => `<button type="button" class="secondary" data-corridor-action="goal-focus"
        data-corridor-id="${id}" aria-pressed="${id === corridorView.goal}">${corridorGoalLabel(id)}</button>`).join("")}
    </div>
    <div class="corridor-goal-progress" aria-live="polite"><strong>${progress}</strong>
      ${status ? `<p class="corridor-goal-status${missed ? " missed" : ""}">${status}</p>` : ""}
      <p>${detail}</p>
      ${done || missed ? "" : `<button type="button" class="primary" data-corridor-action="${verb}" data-corridor-id="${target}">${label}</button>`}
    </div>
    ${corridorFreightScheduleBrief()}
    <p class="fine">${tr(`全局门槛是末四年交付率至少 ${scenario.goals.deliveryPercent}%，各地期末预算均非负。`,
      `Every path requires at least ${scenario.goals.deliveryPercent}% network delivery over the final four years and solvent closing balances in every region.`)} ${network}</p>
    <p class="fine">${tr("可随时切换追踪目标。结局仍按所有胜利条件判定。", "Switch the goal you track at any time. The final result considers every victory path.")}</p>
    <p class="subhead">${localized(phase.label)} · ${localized(phase.summary)}</p>
  </section>`;
}
