function corridorAdvanceCalendarBoundary(scenario, run, year) {
  if (year >= scenario.years) return {kind: "last-year", year};
  const renewal = run.jointProjects.find(({id}) => scenario.cooperation.projects[id].partners.includes(run.side) &&
    corridorSupplyRenewal(scenario, run, id, year));
  if (renewal) return {kind: "supply-renewal", year, id: renewal.id};
  const followup = corridorFollowupDue(scenario, run, year);
  if (followup) return {kind: "followup", year, id: followup};
  const plannedBooking = corridorPlannedBookingDue(scenario, run, year);
  if (plannedBooking) return {kind: "planned-booking", year, id: plannedBooking.offer.id};
  if (corridorOpeningPlanDue(scenario, run, year)) return {kind: "opening-plan", year};
  if (scenario.marketCycles.starts.includes(year)) return {kind: "market", year};
  if (scenario.strategy.checkYears.includes(year)) return {kind: "assessment", year};
  const assessment = corridorUpcomingAssessment(scenario, run, year);
  if (assessment !== null && corridorUpcomingAssessment(scenario, run, year - 1) !== assessment) {
    return {kind: "preparation", year, assessment};
  }
  if (corridorContractPeriod(scenario, year).last === year && Object.values(scenario.contractMarkets.groups)
    .some(({cargos}) => cargos.some(cargo => scenario.freight[cargo].owner === run.side))) {
    return {kind: "order-review", year};
  }
  const expansion = corridorExpansionWindow(scenario, run);
  return expansion?.firstStart === year ? {kind: "phase-two", year, id: expansion.id} : null;
}

function corridorLocalCapacityLoss(report) {
  const local = corridorEventMeasures.get(report)?.local;
  return local ? Math.max(0, local[0] - local[1]) : 0;
}

function corridorCapacityDecision(run, report) {
  const lots = corridorLocalCapacityLoss(report);
  return lots > corridorLocalCapacityLoss(run.history.at(-1)) ? {kind: "capacity", year: report.year, lots} : null;
}

function corridorCashDecision(run, report) {
  const {available} = corridorCashPosition(report, run.side);
  return available < 0 ? {kind: "cash-gap", year: report.year, points: -available} : null;
}

function corridorPortResponseDecision(report) {
  const effect = corridorPortResponseEffects.get(report);
  if (!effect || (effect.before <= effect.after && effect.cash >= 0)) return null;
  return {kind: "port-response", year: report.year, ...effect};
}

function corridorAdvanceBefore(scenario, run, report) {
  const {year, hazard} = report;
  const last = run.history.at(-1);
  if (Object.values(run.draft).some(Boolean)) return {kind: "draft", year};
  if (hazard && (hazard.stage !== "restored" || corridorHazardRecoveryContext(scenario, run, report))) {
    return {kind: "hazard", year, hazard};
  }
  const appointment = corridorAdvanceCalendarBoundary(scenario, run, year);
  if (appointment) return appointment;
  const cash = corridorCashDecision(run, report);
  const opening = run.cash[run.side] - corridorBookingHold(run.reservation, run.side);
  if (cash && -cash.points < opening) return cash;
  const capacity = corridorCapacityDecision(run, report);
  if (capacity) return capacity;
  const port = corridorPortResponseDecision(report);
  if (port) return port;
  const invitation = report.cooperation.invitation;
  if (invitation && invitation.id !== last?.cooperation?.invitation?.id) return {kind: "invitation", year, id: invitation.id};
  if (corridorExpiringBooking(scenario, run)) return {kind: "booking", year};
  return null;
}

function corridorAdvanceAfter(scenario, run, report) {
  const {year} = report;
  const local = report.opened.find(({owner}) => owner === run.side);
  if (local) return {kind: "opened", year, id: local.id, settled: true};
  const joint = run.jointProjects.find(order => scenario.cooperation.projects[order.id].partners.includes(run.side) &&
    corridorJointOpening(scenario, order) === year);
  if (joint) return {kind: joint.renewal ? "supply-renewed" : "joint-opened", year, id: joint.id, settled: true};
  const study = run.research.find(order => order.owner === run.side && corridorResearchEnd(scenario, order) === year);
  return study ? {kind: "research", year, id: study.id, settled: true} : null;
}

function* corridorAdvanceYears(scenario, start, commandId, onSettlement) {
  let run = start;
  while (corridorYear(run) < scenario.years) {
    const report = corridorResolve(run, scenario);
    const boundary = corridorAdvanceBefore(scenario, run, report);
    if (boundary) return {game: run, boundary};
    const result = applyCorridorCommand(run, corridorCommand(run, commandId(), "advance"), scenario);
    if (!result.game || result.repeated) return {reason: result.reason ?? "conflict"};
    run = result.game;
    onSettlement?.(run);
    yield run.completedYears;
    const completed = corridorAdvanceAfter(scenario, run, run.history.at(-1));
    if (completed) return {game: run, boundary: completed};
  }
  return {game: run, boundary: {kind: "last-year", year: Math.min(corridorYear(run), scenario.years)}};
}
