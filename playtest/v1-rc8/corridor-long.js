const corridorLongActions = ["research", "cancel-research", "policy", "clear-policy"];
const corridorResearchEnd = (scenario, order) => order.year + scenario.strategy.technologies[order.id].years - 1;
const corridorPhase = (scenario, year) => scenario.strategy.phases.filter((stage) => stage.from <= year).at(-1);
const corridorCompletedTech = (scenario, run, owner, id, year) => run.research.some((order) =>
  order.owner === owner && order.id === id && corridorResearchEnd(scenario, order) <= year);

function corridorPathStudies(scenario, id) {
  if (!id) return [];
  const required = scenario.strategy.technologies[id].requires ?? [];
  return [...new Set([...required.flatMap(tech => corridorPathStudies(scenario, tech)), id])];
}

function corridorUpcomingAssessment(scenario, run, year = corridorYear(run)) {
  const checks = scenario.strategy?.checkYears ?? [];
  const next = Math.min(...checks.filter((check) => check > year));
  return !checks.includes(year) && next <= year + 3 ? next : null;
}

function corridorDispatchScheduleYears(scenario, run, year = corridorYear(run)) {
  if (!scenario.dispatch?.[run.side] || !corridorCalendarSupports(scenario, run, "schedule-dispatch")) return [];
  const checks = scenario.strategy.checkYears;
  return year < Math.min(...checks) - 3 ? [] : checks.filter(check => check >= year).sort((a, b) => a - b);
}

function corridorDispatchSchedule(scenario, run) {
  const current = corridorYear(run);
  return corridorDispatchScheduleYears(scenario, run).map(year => ({year,
    choice: (year === current ? run.draft.dispatch : run.dispatchSchedule?.[year]) ?? "auto"}));
}

function corridorClosingWindow(scenario, run) {
  if (!scenario.strategy || corridorFinished(run, scenario)) return false;
  const first = Math.min(scenario.goals.fromYear, ...scenario.strategy.checkYears);
  const year = corridorYear(run);
  return year >= first || corridorTradePreparation(scenario, year);
}

function corridorTradePreparation(scenario, year) {
  return scenario.strategy.tradePreparation === true && year >= scenario.strategy.phases.at(-1).from &&
    year < Math.min(scenario.goals.fromYear, ...scenario.strategy.checkYears);
}

function validateCorridorLong(scenario, {check, pair, points}) {
  const {strategy, limits, rates, freight} = scenario;
  const year = (value) => Number.isInteger(value) && value > 0 && value <= scenario.years;
  check(strategy.phases[0].from === 1 && strategy.phases.every(({from, label, summary}, index, phases) =>
    year(from) && (!index || from > phases[index - 1].from) && pair(label) && pair(summary)), "campaign phases");
  check(strategy.checkYears.length > 0 && new Set(strategy.checkYears).size === strategy.checkYears.length
    && strategy.checkYears.every((value) => year(value) && scenario.events[value - 1].limits), "resilience assessment years");
  if (strategy.victories) check(pair(strategy.victories.trade) && pair(strategy.victories.reserve), "victory labels");
  if (strategy.reserveFormatFloor !== undefined) {
    check(scenario.formats && points(strategy.reserveFormatFloor) && Object.values(strategy.roles).every(({reserveMeasure}) =>
      reserveMeasure?.length === Object.keys(scenario.formats).length
      && new Set(reserveMeasure.map((id) => freight[id]?.format)).size === reserveMeasure.length), "mixed freight floor");
  }
  for (const [id, tech] of Object.entries(strategy.technologies)) {
    check(pair(tech.label) && pair(tech.detail) && points(tech.cost) && year(tech.opens) && year(tech.years)
      && (tech.requires ?? []).every((required) => strategy.technologies[required]?.opens < tech.opens), id + " technology");
  }
  for (const [id, policy] of Object.entries(strategy.policies)) {
    check(pair(policy.label) && pair(policy.detail) && points(policy.cost) && year(policy.opens), id + " policy");
  }
  for (const id of Object.keys(scenario.regions)) {
    const role = strategy.roles[id];
    check(role && Object.hasOwn(limits, role.primary) && Object.hasOwn(limits, role.backup)
      && Object.hasOwn(rates, role.digitalRate) && role.relief.every((key) => Object.hasOwn(limits, key))
      && (role.measure === null || freight[role.measure]?.owner === id)
      && (role.tradeMeasure === undefined || (role.tradeMeasure.length > 0
        && new Set(role.tradeMeasure).size === role.tradeMeasure.length
        && role.tradeMeasure.every((cargo) => freight[cargo]?.owner === id)))
      && (role.reserveMeasure === undefined || (role.reserveMeasure.length > 0
        && new Set(role.reserveMeasure).size === role.reserveMeasure.length
        && role.reserveMeasure.every((cargo) => freight[cargo]?.owner === id)))
      && ["trade", "reserve"].includes(role.preferred) && points(role.tradeTarget) && points(role.reserveTarget), id + " strategy");
  }
  for (const [side, {node, project, target, since, source, nextConstruction}] of Object.entries(strategy.transit ?? {})) {
    check(scenario.nodes[node]?.owner === side && Object.hasOwn(limits, scenario.nodes[node].limit) &&
      scenario.projects[project]?.node === node && points(target) && target > 0 &&
      scenario.saveRevisions?.some(({projectRules}) => projectRules === since) &&
      (source === undefined || Object.hasOwn(scenario.sources, source)) &&
      (nextConstruction === undefined || scenario.projects[nextConstruction]?.node === node), side + " transit goal");
  }
}

function corridorLongDraft() {
  return {project: null, booking: false, technology: null, policy: null};
}

function corridorLongDraftCost(scenario, run) {
  const {technologies, policies} = scenario.strategy;
  return (technologies[run.draft.technology]?.cost ?? 0) + (policies[run.draft.policy]?.cost ?? 0);
}

function corridorResearchReason(scenario, run, owner, id, extraCost = 0) {
  const tech = Object.hasOwn(scenario.strategy.technologies, id) && scenario.strategy.technologies[id];
  if (!tech) return "invalid-command";
  const year = corridorYear(run);
  if (year > scenario.years) return "completed";
  if (year < tech.opens) return "locked";
  if (year + tech.years - 1 > scenario.years) return "late";
  const prior = run.research.filter((order) => order.owner === owner);
  if (prior.some((order) => order.id === id)) return "already-researched";
  if (tech.specialization && prior.some((order) => scenario.strategy.technologies[order.id].specialization)) return "specialization";
  if ((tech.requires ?? []).some((required) => !corridorCompletedTech(scenario, run, owner, required, year - 1))) return "research-prerequisite";
  if ((owner === run.side && run.draft.technology) || prior.some((order) => corridorResearchEnd(scenario, order) >= year)) return "research-slot";
  return tech.cost + extraCost > corridorAvailable(run, owner, scenario) ? "budget" : null;
}

function corridorResearchTimeline(scenario, run, goal) {
  const scheduled = new Set(run.research.filter(({owner}) => owner === run.side).map(({id}) => id));
  let start = corridorYear(run);
  return corridorPathStudies(scenario, goal).filter(id => !scheduled.has(id)).map(id => {
    const order = {id, year: Math.max(start, scenario.strategy.technologies[id].opens)};
    const ready = corridorResearchEnd(scenario, order);
    start = ready + 1;
    return {...order, ready};
  });
}

function corridorResearchDeadline(scenario, run, tracked) {
  const goal = tracked === "transit" ? "trade" : tracked;
  if (!["trade", "reserve"].includes(goal) || run.draft.technology || corridorFinished(run, scenario)) return null;
  const {strategy} = scenario;
  if (goal === "reserve" && run.history.some(report => strategy.checkYears.includes(report.year) &&
      !corridorResilienceAssessment(strategy, run.side, report).met)) return null;
  const studies = corridorResearchTimeline(scenario, run, goal);
  const first = studies[0];
  return first?.year === corridorYear(run) && studies.at(-1).ready === scenario.years &&
    !corridorResearchReason(scenario, run, run.side, first.id) ? first : null;
}

function corridorEndingResearchRetry(scenario, run, outcome, preferred) {
  if (!scenario.branchSaves || !corridorFinished(run, scenario) || outcome.victory ||
      !outcome.balanced || outcome.delivery === null || outcome.delivery < scenario.goals.deliveryPercent) return null;
  const {side, history} = run;
  const {technologies, checkYears} = scenario.strategy;
  const qualifying = {
    trade: outcome.trade.value >= outcome.trade.target,
    reserve: outcome.reserve.checks.length === checkYears.length && outcome.reserve.checks.every(({met}) => met),
  };
  const goals = preferred === "reserve" ? ["reserve", "trade"] : ["trade", "reserve"];
  const draft = corridorDraft(scenario);
  for (const goal of goals) {
    if (!qualifying[goal] || outcome[goal].researched) continue;
    const required = corridorPathStudies(scenario, goal);
    for (let year = scenario.years; year >= technologies[required[0]].opens; year--) {
      const research = run.research.filter(order => order.year < year);
      const opening = {side, completedYears: year - 1, cash: history[year - 1].opening, draft,
        research, reservation: history[year - 2]?.nextReservation ?? null};
      const studies = corridorResearchTimeline(scenario, opening, goal);
      if (studies[0]?.year === year && studies.at(-1).ready <= scenario.years &&
          !corridorResearchReason(scenario, opening, side, studies[0].id)) return {goal, year, studies};
    }
  }
  return null;
}

function corridorPolicyReason(scenario, run, id) {
  const policy = Object.hasOwn(scenario.strategy.policies, id) && scenario.strategy.policies[id];
  if (!policy) return "invalid-command";
  const year = corridorYear(run);
  if (year > scenario.years) return "completed";
  if (year < policy.opens) return "locked";
  if (run.draft.policy) return "policy-slot";
  return policy.cost > corridorAvailable(run, run.side, scenario) ? "budget" : null;
}

function corridorStrategyOptions(scenario, run) {
  if (!scenario.strategy) return [];
  const year = corridorYear(run);
  const research = {...run, draft: {...run.draft, technology: null}};
  const policy = {...run, draft: {...run.draft, policy: null}};
  const {technologies, policies} = scenario.strategy;
  return [
    ...Object.keys(technologies).filter((id) => !corridorResearchReason(scenario, research, run.side, id)).map((id) =>
      ({key: "research/" + id, type: "research", id, opens: corridorResearchEnd(scenario, {id, year})})),
    ...Object.keys(policies).filter((id) => !corridorPolicyReason(scenario, policy, id)).map((id) =>
      ({key: "policy/" + id, type: "policy", id, opens: year})),
    ...(run.draft.technology ? [{key: "cancel-research", type: "cancel-research", opens: year}] : []),
    ...(run.draft.policy ? [{key: "clear-policy", type: "clear-policy", opens: year}] : []),
  ];
}

function corridorLongPlan(scenario, run, command) {
  const {type, choice} = command;
  const slot = type === "research" || type === "cancel-research" ? "technology" : "policy";
  if (type === "cancel-research" || type === "clear-policy") {
    return run.draft[slot] ? {draft: {...run.draft, [slot]: null}} : {reason: "invalid-command"};
  }
  const reason = slot === "technology" ? corridorResearchReason(scenario, run, run.side, choice) : corridorPolicyReason(scenario, run, choice);
  return reason ? {reason} : {draft: {...run.draft, [slot]: choice}};
}

function corridorLongOperations(scenario, run, projectsOrdered, year) {
  const {strategy} = scenario;
  const ordered = run.draft.technology ? [{owner: run.side, id: run.draft.technology, year}] : [];
  const constructionCosts = Object.fromEntries(projectsOrdered.map(({owner, id}) => [owner, scenario.projects[id].cost]));
  for (const [owner, role] of Object.entries(strategy.roles)) {
    if (owner === run.side) continue;
    const choices = ["clearance", role.preferred, "recognition"];
    const id = choices.find((choice) => !corridorResearchReason(scenario, run, owner, choice, constructionCosts[owner] ?? 0));
    if (id) ordered.push({owner, id, year});
  }
  const research = [...run.research, ...ordered];
  const finished = research.filter((order) => corridorResearchEnd(scenario, order) === year);
  const policy = run.draft.policy ? {id: run.draft.policy, owner: run.side, year} : null;
  const entries = ordered.map(({owner, id}) => ({kind: "research", from: owner, to: null, points: strategy.technologies[id].cost, reference: id}));
  if (policy) entries.push({kind: "policy", from: policy.owner, to: null, points: strategy.policies[policy.id].cost, reference: policy.id});
  return {research, ordered, finished, policy, entries};
}

function corridorLongEffects(scenario, run, year, limits, rates) {
  const relief = {};
  const relieve = (keys, amount) => {
    for (const key of keys) relief[key] = (relief[key] ?? 0) + amount;
  };
  const roles = scenario.strategy.roles;
  for (const order of run.research) {
    if (corridorResearchEnd(scenario, order) > year) continue;
    const {primary, backup, digitalRate, relief: covered} = roles[order.owner];
    if (order.id === "clearance") rates[digitalRate] -= 1;
    if (order.id === "trade") limits[primary] += 3;
    if (order.id === "reserve") {
      limits[backup] += 2;
      relieve(covered, 3);
    }
  }
  const policy = run.activePolicy;
  if (policy?.year === year) {
    const role = roles[policy.owner];
    if (policy.id === "joint-scheduling") limits[role.primary] += 2;
    if (policy.id === "emergency-routing") relieve(role.relief, 3);
  }
  return relief;
}

function corridorAgreementRemainder(active) {
  if (!(active?.remainingYears > 1)) return null;
  return {...active, year: active.year + 1, remainingYears: active.remainingYears - 1,
    held: active.held - active.lots * active.fee};
}

function corridorLongMeasure(strategy, side, type, {flow}) {
  const role = strategy.roles[side];
  const freight = type === "trade" ? role.tradeMeasure : role.reserveMeasure;
  if (freight) return corridorTotal(freight, (id) => flow.shipments[id].delivered);
  return role.measure === null ? flow.used[role.primary] : flow.shipments[role.measure].delivered;
}

function corridorLocalTradeOrders(strategy, side, {flow}) {
  const {measure, tradeMeasure} = strategy.roles[side];
  const cargoes = tradeMeasure ?? (measure === null ? [] : [measure]);
  return cargoes.length ? corridorTotal(cargoes, id => flow.shipments[id].orders) : null;
}

function corridorResilienceAssessment(strategy, side, report) {
  const role = strategy.roles[side];
  const value = corridorLongMeasure(strategy, side, "reserve", report);
  const target = role.reserveTarget;
  const formatTarget = strategy.reserveFormatFloor;
  const formatValue = formatTarget === undefined ? undefined
    : Math.min(...role.reserveMeasure.map((id) => report.flow.shipments[id].delivered));
  return {year: report.year, value, target, met: value >= target && (formatTarget === undefined || formatValue >= formatTarget),
    ...(formatTarget === undefined ? {} : {formatValue, formatTarget})};
}

function corridorTransitProgram(scenario, run) {
  const program = scenario.strategy?.transit?.[run.side];
  return program && corridorProjectRulesInclude(scenario, run.projectRules, program.since) ? program : null;
}

function corridorTransitStartBy(scenario, program) {
  return scenario.goals.fromYear - scenario.projects[program.project].years + 1;
}

function corridorPortFreight(scenario, report, node) {
  const {owner, limit} = scenario.nodes[node];
  const receipts = new Map();
  for (const {kind, to, points, reference} of report.ledger) {
    if (kind === "freight" && to === owner) receipts.set(reference, (receipts.get(reference) ?? 0) + points);
  }
  const routes = Object.values(corridorFlowRoutes(report.flow)).filter(({lots, limits}) => lots > 0 && limits.includes(limit))
    .map(({id, lots, cargo}) => ({id, lots, external: scenario.freight[cargo].owner !== owner, receipts: receipts.get(id) ?? 0}))
    .sort((a, b) => b.lots - a.lots || corridorTie(a.id, b.id));
  return {routes, external: corridorTotal(routes, row => row.external ? row.lots : 0),
    local: corridorTotal(routes, row => row.external ? 0 : row.lots),
    receipts: corridorTotal(routes, row => row.receipts),
    used: report.flow.used[limit], capacity: report.flow.limits[limit]};
}

function corridorTransitResult(scenario, run, reports) {
  const program = corridorTransitProgram(scenario, run);
  if (!program) return null;
  const {node, project, target} = program;
  const checks = reports.map(report => {
    const {external: value, receipts} = corridorPortFreight(scenario, report, node);
    const ready = report.projects.some(order => order.id === project && order.owner === run.side &&
      corridorProjectYear(scenario, order) <= report.year);
    return {year: report.year, value, target, receipts, ready, met: ready && value >= target};
  });
  const researched = corridorCompletedTech(scenario, run, run.side, "trade", run.completedYears);
  const years = scenario.years - scenario.goals.fromYear + 1;
  return {value: checks.length ? Math.min(...checks.map(check => check.value)) : null, target, checks, years, researched,
    met: researched && checks.length === years && checks.every(check => check.met)};
}

function corridorLongOutcome(scenario, run, network) {
  const {strategy} = scenario;
  const role = strategy.roles[run.side];
  const ready = (id) => corridorCompletedTech(scenario, run, run.side, id, run.completedYears);
  const recent = run.history.filter((report) => report.year >= scenario.goals.fromYear);
  const checks = run.history.filter(({year}) => strategy.checkYears.includes(year))
    .map((report) => corridorResilienceAssessment(strategy, run.side, report));
  const trade = {value: corridorTotal(recent, (report) => corridorLongMeasure(strategy, run.side, "trade", report)),
    target: role.tradeTarget, years: recent.length, researched: ready("trade")};
  const reserve = {value: checks.length ? Math.min(...checks.map(({value}) => value)) : null, target: role.reserveTarget,
    years: checks.length, researched: ready("reserve"), checks};
  if (strategy.reserveFormatFloor !== undefined) {
    reserve.formatValue = checks.length ? Math.min(...checks.map(({formatValue}) => formatValue)) : null;
    reserve.formatTarget = strategy.reserveFormatFloor;
  }
  const cooperation = scenario.cooperation ? corridorJointReturns(run) : null;
  const power = scenario.power ? corridorPowerGoal(scenario, run) : null;
  const transit = corridorTransitResult(scenario, run, recent);
  const localMet = {
    trade: trade.researched && trade.value >= trade.target,
    reserve: reserve.researched && checks.length === strategy.checkYears.length && checks.every(({met}) => met),
    ...(cooperation ? {cooperation: cooperation.some(({recovered, net}) => recovered && Object.hasOwn(net, run.side))} : {}),
    ...(power ? {power: power.met} : {}),
    ...(transit ? {transit: transit.met} : {}),
  };
  const victory = corridorFinished(run, scenario) && network.met
    ? Object.keys(localMet).find((id) => localMet[id]) ?? null : null;
  return {...network, met: Boolean(victory), victory, trade, reserve, localMet,
    ...(cooperation ? {cooperation} : {}), ...(power ? {power} : {}), ...(transit ? {transit} : {})};
}
