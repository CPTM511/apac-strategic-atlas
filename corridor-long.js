const corridorLongActions = ["research", "cancel-research", "policy", "clear-policy"];
const corridorResearchEnd = (scenario, order) => order.year + scenario.strategy.technologies[order.id].years - 1;
const corridorPhase = (scenario, year) => scenario.strategy.phases.filter((stage) => stage.from <= year).at(-1);
const corridorCompletedTech = (scenario, run, owner, id, year) => run.research.some((order) =>
  order.owner === owner && order.id === id && corridorResearchEnd(scenario, order) <= year);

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

function corridorLongOutcome(scenario, run, network) {
  const {strategy} = scenario;
  const role = strategy.roles[run.side];
  const tradeAmount = (report) => corridorLongMeasure(strategy, run.side, "trade", report);
  const reserveAmount = (report) => corridorLongMeasure(strategy, run.side, "reserve", report);
  const recent = run.history.filter((report) => report.year >= scenario.goals.fromYear);
  const shockYears = run.history.filter((report) => strategy.checkYears.includes(report.year));
  const trade = {value: corridorTotal(recent, tradeAmount), target: role.tradeTarget, years: recent.length};
  const reserve = {value: shockYears.length ? Math.min(...shockYears.map(reserveAmount)) : null, target: role.reserveTarget, years: shockYears.length};
  const mixed = strategy.reserveFormatFloor !== undefined;
  if (mixed) {
    reserve.formatValue = shockYears.length ? Math.min(...shockYears.flatMap(({flow}) =>
      role.reserveMeasure.map((id) => flow.shipments[id].delivered))) : null;
    reserve.formatTarget = strategy.reserveFormatFloor;
  }
  const finished = corridorFinished(run, scenario);
  const ready = (id) => corridorCompletedTech(scenario, run, run.side, id, run.completedYears);
  const cooperation = scenario.cooperation ? corridorJointReturns(run) : null;
  const power = scenario.power ? corridorPowerGoal(scenario, run) : null;
  const victory = finished && network.met && (ready("trade") && trade.value >= trade.target ? "trade"
    : ready("reserve") && reserve.value >= reserve.target && (!mixed || reserve.formatValue >= reserve.formatTarget) ? "reserve"
    : cooperation?.some(({recovered, net}) => recovered && Object.hasOwn(net, run.side)) ? "cooperation" : power?.met ? "power" : null);
  return {...network, met: Boolean(victory), victory: victory || null, trade, reserve,
    ...(cooperation ? {cooperation} : {}), ...(power ? {power} : {})};
}
