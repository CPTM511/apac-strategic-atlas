const corridorJointActions = ["co-invest", "withdraw-co-invest"];

function validateCorridorCooperation(scenario, {check, pair, points, year}) {
  const {cooperation, regions, limits, nodes, sources} = scenario;
  check(scenario.strategy && year(cooperation.horizon) && Object.keys(cooperation.projects).length > 0, "joint investment");
  if (cooperation.regionalReview) {
    const {first, interval} = cooperation.regionalReview;
    check(year(first) && first < scenario.years && year(interval), "regional investment review");
  }
  if (cooperation.regionalOffers !== undefined) {
    check(cooperation.regionalOffers === true && cooperation.regionalReview, "regional offers");
  }
  if (cooperation.trackRecord !== undefined) {
    const {window, perYear, cap, termYears} = cooperation.trackRecord;
    check(cooperation.regionalOffers && scenario.freight && year(window) &&
      points(perYear) && perYear > 0 && points(cap) && cap >= perYear && cap <= window * perYear &&
      year(termYears) && termYears <= window, "cooperation track record");
  }
  for (const [id, project] of Object.entries(cooperation.projects)) {
    const {partners, capital, shares, upkeep, node, gains, requires, proposalOnly} = project;
    check(pair(project.label) && pair(project.detail) && Array.isArray(partners) && partners.length === 2 &&
      new Set(partners).size === 2 && partners.every((side) => Object.hasOwn(regions, side) && points(upkeep[side])) &&
      points(capital) && shares.length > 0 && new Set(shares).size === shares.length &&
      shares.every((amount) => points(amount) && amount > 0 && amount < capital) &&
      Object.keys(upkeep).length === partners.length && nodes[node]?.point &&
      (nodes[node].owner === null || partners.includes(nodes[node].owner)) &&
      Object.hasOwn(sources, project.source) && year(project.available) && year(project.years) &&
      project.available + project.years <= scenario.years && Object.keys(gains).length > 0 &&
      Object.entries(gains).every(([key, amount]) => Object.hasOwn(limits, key) && points(amount) && amount > 0), id);
    check(proposalOnly === undefined || proposalOnly === true, id + " proposal mode");
    const visited = new Set([id]);
    for (let parent = requires; parent !== undefined; parent = cooperation.projects[parent].requires) {
      check(typeof parent === "string" && Object.hasOwn(cooperation.projects, parent) && !visited.has(parent),
        id + " joint project prerequisite");
      visited.add(parent);
    }
  }
  const connectionLimits = new Set();
  for (const [id, {limit, routes, expansion}] of Object.entries(cooperation.connections ?? {})) {
    const project = Object.hasOwn(cooperation.projects, id) && cooperation.projects[id];
    check(scenario.freight && project && Object.hasOwn(project.gains, limit) && !connectionLimits.has(limit) &&
      Object.values(scenario.openings).every((opening) => opening[limit] === 0) &&
      Array.isArray(routes) && routes.length >= 2 && new Set(routes).size === routes.length &&
      routes.every((route) => Object.hasOwn(scenario.routes, route)), id + " shared connection");
    const connected = Object.entries(scenario.routes).filter(([, route]) => corridorRouteLimits(scenario, route).includes(limit));
    check(connected.length === routes.length && connected.every(([route]) => routes.includes(route)) &&
      project.partners.every((side) => connected.some(([, route]) => scenario.freight[route.cargo].owner === side)),
    id + " shared connection routes");
    const upgrade = Object.hasOwn(cooperation.projects, expansion) ? cooperation.projects[expansion] : null;
    check(expansion === undefined || (upgrade?.requires === id && Object.hasOwn(upgrade.gains, limit) &&
      project.partners.every((side) => upgrade.partners.includes(side))), id + " connection expansion");
    connectionLimits.add(limit);
  }
}

const corridorJointOpening = (scenario, order) => order.year + scenario.cooperation.projects[order.id].years;

function corridorConnectionOpening(scenario, orders, id) {
  const signed = orders.find((order) => order.id === id);
  return signed ? corridorJointOpening(scenario, signed) : null;
}

function corridorJointReason(scenario, run, year, offer) {
  const project = offer && Object.hasOwn(scenario.cooperation.projects, offer.id) && scenario.cooperation.projects[offer.id];
  if (!project || !project.shares.includes(offer.contribution)) return "invalid-command";
  if (!project.partners.includes(run.side)) return "ownership";
  if (run.jointProjects.some(({id}) => id === offer.id)) return "joint-signed";
  if (year < project.available) return "locked";
  if (!corridorJointPrerequisite(scenario, run, project, year)) return "joint-prerequisite";
  if (year + project.years > scenario.years) return "late";
  return null;
}

function corridorJointPrerequisite(scenario, run, project, year) {
  if (!project.requires) return true;
  const opens = corridorConnectionOpening(scenario, run.jointProjects, project.requires);
  return opens !== null && opens <= year;
}

function corridorFeederExpansionOffer(scenario, run, bookingOffer, proposed) {
  const connection = scenario.agreements?.[bookingOffer?.id]?.connection;
  const id = scenario.cooperation?.connections?.[connection]?.expansion;
  if (!id || run.draft.joint || run.draft.booking) return null;
  const {shares} = scenario.cooperation.projects[id];
  const contribution = proposed?.id === id ? proposed.contribution : shares[Math.floor(shares.length / 2)];
  const offer = {id, contribution};
  return corridorJointReason(scenario, run, corridorYear(run), offer) ? null : offer;
}

function corridorJointPlan(scenario, run, command) {
  const staged = Boolean(run.draft.joint);
  const proposing = command.type === "co-invest";
  if (proposing === staged) return {reason: "invalid-command"};
  const reason = proposing ? corridorJointReason(scenario, run, command.year, command.offer) : null;
  return reason ? {reason} : {draft: {...run.draft, joint: proposing ? command.offer : null}};
}

function corridorJointEntries(kind, amounts, reference) {
  return Object.entries(amounts).filter(([, points]) => points > 0)
    .map(([from, points]) => ({kind, from, to: null, points, reference}));
}

function corridorJointMarketImpact(scenario, project, baseline, expanded) {
  const zero = corridorZeros(scenario.regions);
  const before = corridorBook(zero, baseline.entries);
  const after = corridorBook(zero, expanded.entries);
  return {
    deliveries: expanded.flow.delivered - baseline.flow.delivered,
    operating: Object.fromEntries(Object.keys(zero).map((side) => [side, after[side] - before[side] - (project.upkeep[side] ?? 0)])),
  };
}

function corridorJointProjection(scenario, run, projects, order, carry, baselineByYear = new Map()) {
  const project = scenario.cooperation.projects[order.id];
  const first = corridorJointOpening(scenario, order);
  const last = Math.min(scenario.years, first + scenario.cooperation.horizon - 1);
  const trial = {...run, jointProjects: [...run.jointProjects, order]};
  const operating = corridorZeros(scenario.regions);
  const routes = {};
  let deliveries = 0;
  for (let period = first; period <= last; period++) {
    const booking = carry?.year === period ? carry : null;
    if (!baselineByYear.has(period)) baselineByYear.set(period, corridorMarket(scenario, run, projects, period, booking));
    const baseline = baselineByYear.get(period);
    const expanded = corridorMarket(scenario, trial, projects, period, booking);
    const impact = corridorJointMarketImpact(scenario, project, baseline, expanded);
    for (const side of Object.keys(operating)) operating[side] += impact.operating[side];
    deliveries += impact.deliveries;
    if (scenario.cooperation.regionalReview) {
      const from = corridorFlowRoutes(baseline.flow);
      for (const row of Object.values(corridorFlowRoutes(expanded.flow))) {
        const difference = row.lots - (from[row.id]?.lots ?? 0);
        if (difference) routes[row.id] = (routes[row.id] ?? 0) + difference;
      }
    }
  }
  return {first, last, operating, deliveries, routes};
}

function corridorJointFundingAvailable(closing, carry, side) {
  return closing[side] - (carry?.buyer === side ? carry.held : 0);
}

function corridorTrackRecordEvidence(scenario, report) {
  const evidence = [];
  const {booking, cooperation} = report;
  if (booking?.lots > 0 && booking.used === booking.lots) {
    evidence.push({kind: "booking", id: booking.id, partners: [booking.buyer, booking.seller]});
  }
  for (const {id, deliveries, operating} of cooperation.effects) {
    const {partners} = scenario.cooperation.projects[id];
    if (deliveries > 0 && partners.every((side) => operating[side] >= 0)) {
      evidence.push({kind: "project", id, partners});
    }
  }
  return evidence;
}

function corridorTrackRecord(scenario, history, partners, year) {
  const {window, perYear, cap} = scenario.cooperation.trackRecord;
  const years = [];
  for (const report of history.slice(Math.max(0, year - window - 1), year - 1)) {
    const evidence = corridorTrackRecordEvidence(scenario, report).filter((entry) =>
      partners.every((side) => entry.partners.includes(side)));
    if (evidence.length) years.push({year: report.year, evidence});
  }
  return {years, points: Math.min(cap, years.length * perYear)};
}

function corridorJointTerms(scenario, run, projects, closing, year, offer, carry, rival, projection) {
  const {id, contribution} = offer;
  const project = scenario.cooperation.projects[id];
  const partner = project.partners.find((side) => side !== run.side);
  const contributions = {[run.side]: contribution, [partner]: project.capital - contribution};
  const order = {id, year, contributions};
  const {first, last, operating, deliveries} = projection ?? corridorJointProjection(scenario, run, projects, order, carry);
  const net = Object.fromEntries(project.partners.map((side) => [side, operating[side] - contributions[side]]));
  const outsideReturn = rival?.net[partner];
  const track = scenario.cooperation.trackRecord;
  const record = track ? {
    own: corridorTrackRecord(scenario, run.history, project.partners, year).points,
    rival: outsideReturn === undefined ? 0 : (rival.recordPoints ?? 0),
    outsideReturn: outsideReturn ?? null,
  } : null;
  const verdict = corridorJointFundingAvailable(closing, carry, run.side) < contribution ? "budget"
    : corridorJointFundingAvailable(closing, carry, partner) < contributions[partner] ? "joint-partner-budget"
    : net[partner] < 0 ? "joint-partner-return"
    : outsideReturn !== undefined && outsideReturn + (record?.rival ?? 0) > net[partner] + (record?.own ?? 0)
      ? "joint-partner-alternative" : null;
  return {reason: verdict, order, partner, first, last, operating, net, deliveries, ...(record ? {record} : {})};
}

function corridorJointQuote(scenario, run, projects, closing, year, offer, carry, rival) {
  const reason = corridorJointReason(scenario, run, year, offer);
  return reason ? {reason} : corridorJointTerms(scenario, run, projects, closing, year, offer, carry, rival);
}

function corridorRegionalReviewYear(scenario, year) {
  const review = scenario.cooperation?.regionalReview;
  return Boolean(review && year >= review.first && year < scenario.years && (year - review.first) % review.interval === 0);
}

function corridorRegionalInvestment(scenario, run, projects, closing, year, carry, committedPartner) {
  const signed = new Set(run.jointProjects.map(({id}) => id));
  const baselineByYear = new Map();
  let best = null;
  let bestRank = 0;
  let bestFloor = 0;
  for (const [id, project] of Object.entries(scenario.cooperation.projects).sort(([a], [b]) => corridorTie(a, b))) {
    const [firstSide, secondSide] = project.partners;
    if (project.proposalOnly || project.partners.includes(run.side) || project.partners.includes(committedPartner) || signed.has(id) ||
        project.available > year || year + project.years > scenario.years || !corridorJointPrerequisite(scenario, run, project, year)) continue;
    const firstFunds = corridorJointFundingAvailable(closing, carry, firstSide);
    const secondFunds = corridorJointFundingAvailable(closing, carry, secondSide);
    const shares = project.shares.filter((share) => share <= firstFunds && project.capital - share <= secondFunds);
    if (!shares.length) continue;
    const trial = {id, year};
    const projection = corridorJointProjection(scenario, run, projects, trial, carry, baselineByYear);
    const {operating} = projection;
    const total = operating[firstSide] + operating[secondSide] - project.capital;
    const track = scenario.cooperation.trackRecord;
    const recordPoints = track ? corridorTrackRecord(scenario, run.history, project.partners, year).points : 0;
    const rank = total + recordPoints;
    if (total <= 0 || rank < bestRank) continue;
    for (const share of shares) {
      const rest = project.capital - share;
      const net = {[firstSide]: operating[firstSide] - share, [secondSide]: operating[secondSide] - rest};
      const floor = Math.min(net[firstSide], net[secondSide]);
      if (floor < 0 || (rank === bestRank && floor <= bestFloor)) continue;
      const order = {...trial, contributions: {[firstSide]: share, [secondSide]: rest}};
      best = {order, ...projection, net, ...(track ? {recordPoints} : {})};
      bestRank = rank;
      bestFloor = floor;
    }
  }
  return best;
}

function corridorRegionalInvitation(scenario, run, projects, closing, year, carry, rival) {
  const baselineByYear = new Map();
  let best = null;
  let bestPartnerRank = 0;
  let bestLocalNet = 0;
  for (const [id, project] of Object.entries(scenario.cooperation.projects).sort(([a], [b]) => corridorTie(a, b))) {
    if (project.proposalOnly || corridorJointReason(scenario, run, year, {id, contribution: project.shares[0]})) continue;
    const projection = corridorJointProjection(scenario, run, projects, {id, year}, carry, baselineByYear);
    const partner = project.partners.find((side) => side !== run.side);
    const terms = project.shares.map((contribution) => {
      const {reason, net, record} = corridorJointTerms(scenario, run, projects, closing, year, {id, contribution}, carry, rival, projection);
      return {contribution, reason, net, ...(record ? {record} : {})};
    });
    for (const term of terms) {
      const partnerNet = term.net[partner];
      const localNet = term.net[run.side];
      const rank = partnerNet + (term.record?.own ?? 0);
      if (term.reason || partnerNet <= 0 || localNet < 0 || rank < bestPartnerRank ||
        (rank === bestPartnerRank && localNet <= bestLocalNet)) continue;
      const alternative = rival && Object.hasOwn(rival.net, partner) ? {id: rival.order.id, net: rival.net[partner]} : null;
      best = {id, partner, opening: term.contribution, terms, alternative, ...projection};
      bestPartnerRank = rank;
      bestLocalNet = localNet;
    }
  }
  return best;
}

function corridorJointUpkeep(scenario, run, year) {
  return run.jointProjects.filter((order) => corridorJointOpening(scenario, order) <= year).flatMap(({id}) =>
    corridorJointEntries("joint-upkeep", scenario.cooperation.projects[id].upkeep, id));
}

function corridorJointDependsOn(projects, id, base) {
  for (let parent = projects[id].requires; parent; parent = projects[parent].requires) {
    if (parent === base) return true;
  }
  return false;
}

function corridorJointYear(scenario, run, projects, year, actual, stockFunds) {
  const effects = [];
  const definitions = scenario.cooperation.projects;
  for (const order of run.jointProjects) {
    const opens = corridorJointOpening(scenario, order);
    if (opens > year) continue;
    const project = definitions[order.id];
    const samePhase = run.jointProjects.filter(({id}) => !corridorJointDependsOn(definitions, id, order.id));
    const without = {...run, jointProjects: samePhase.filter(({id}) => id !== order.id)};
    const baseline = corridorMarket(scenario, without, projects, year, run.reservation, undefined, stockFunds);
    // Each stage earns credit for its own improvement, with its predecessors in place.
    const expanded = samePhase.length === run.jointProjects.length ? actual
      : corridorMarket(scenario, {...run, jointProjects: samePhase}, projects, year, run.reservation, undefined, stockFunds);
    effects.push({id: order.id, opened: opens === year, ...corridorJointMarketImpact(scenario, project, baseline, expanded)});
  }
  return {effects};
}

function corridorJointReturns(run) {
  return run.jointProjects.map(({id, contributions}) => {
    const net = Object.fromEntries(Object.entries(contributions).map(([side, points]) => [side, -points]));
    let deliveries = 0;
    for (const report of run.history) {
      const effect = report.cooperation.effects.find((entry) => entry.id === id);
      if (!effect) continue;
      deliveries += effect.deliveries;
      for (const side of Object.keys(net)) net[side] += effect.operating[side];
    }
    const recovered = deliveries > 0 && Object.values(net).every((amount) => amount >= 0);
    return {id, net, deliveries, recovered};
  });
}
