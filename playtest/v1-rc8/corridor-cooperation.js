const corridorJointActions = ["co-invest", "renew-supply", "withdraw-co-invest"];
const corridorFeederPauseActions = ["pause-feeder", "withdraw-feeder-pause"];
const corridorJointProposalType = (offer) => offer.renewal ? "renew-supply" : "co-invest";
const corridorRenewalProjections = new WeakMap();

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
  const qualifiedSuppliers = new Set();
  for (const [id, project] of Object.entries(cooperation.projects)) {
    const {partners, capital, shares, upkeep, node, gains, requires, proposalOnly, qualification} = project;
    check(pair(project.label) && pair(project.detail) && Array.isArray(partners) && partners.length === 2 &&
      new Set(partners).size === 2 && partners.every((side) => Object.hasOwn(regions, side) && points(upkeep[side])) &&
      points(capital) && shares.length > 0 && new Set(shares).size === shares.length &&
      shares.every((amount) => points(amount) && amount > 0 && amount < capital) &&
      Object.keys(upkeep).length === partners.length && nodes[node]?.point &&
      (nodes[node].owner === null || partners.includes(nodes[node].owner)) &&
      Object.hasOwn(sources, project.source) && year(project.available) && year(project.years) &&
      project.available + project.years <= scenario.years && (Object.keys(gains).length > 0 || qualification) &&
      Object.entries(gains).every(([key, amount]) => Object.hasOwn(limits, key) && points(amount) && amount > 0), id);
    check(proposalOnly === undefined || proposalOnly === true, id + " proposal mode");
    if (qualification) {
      const {product, supplier, term, lots, premium, marketLots, supplierExpansion, renewal} = qualification;
      const output = scenario.freight?.[product];
      const input = scenario.freight?.[supplier];
      const recipe = scenario.industry?.recipes[product];
      const source = `${product}/${supplier}`;
      check(output && !output.buyer && input?.buyer === output.owner && partners.includes(input.owner) && partners.includes(output.owner) &&
        recipe && corridorRecipeInputs(recipe).some(([, ingredient]) => ingredient.suppliers.includes(supplier)) &&
        !qualifiedSuppliers.has(source) && year(term) && points(lots) && lots > 0 && points(premium) && premium > 0 &&
        Object.entries(marketLots ?? {}).every(([market, amount]) => points(amount) &&
          scenario.marketCycles?.conditions.some(({id}) => id === market)), id + " qualified supply");
      if (supplierExpansion !== undefined) {
        const {projects, extraLots} = supplierExpansion ?? {};
        check(points(extraLots) && extraLots > 0 && Array.isArray(projects) && projects.length > 0 &&
          new Set(projects).size === projects.length && projects.every((key) => Object.hasOwn(scenario.projects, key) &&
            nodes[scenario.projects[key].node]?.owner === input.owner), id + " qualified supply expansion");
      }
      if (renewal !== undefined) {
        check(renewal !== null && proposalOnly && project.years === 1 && points(renewal.capital) &&
          Array.isArray(renewal.shares) && renewal.shares.length > 0 &&
          new Set(renewal.shares).size === renewal.shares.length &&
          renewal.shares.every((amount) => points(amount) && amount > 0 && amount < renewal.capital), id + " supply renewal");
      }
      qualifiedSuppliers.add(source);
    }
    const visited = new Set([id]);
    for (let parent = requires; parent !== undefined; parent = cooperation.projects[parent].requires) {
      check(typeof parent === "string" && Object.hasOwn(cooperation.projects, parent) && !visited.has(parent),
        id + " joint project prerequisite");
      visited.add(parent);
    }
  }
  const connectionLimits = new Set();
  for (const [id, {limit, routes, expansion, gateway, pauseFees}] of Object.entries(cooperation.connections ?? {})) {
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
    if (gateway !== undefined) {
      const node = nodes[gateway];
      check(node?.point && Object.hasOwn(regions, node.owner) && !project.partners.includes(node.owner) &&
        Object.hasOwn(limits, node.limit), id + " connection comparison gateway");
    }
    if (pauseFees !== undefined) {
      check(Array.isArray(pauseFees) && pauseFees[0] === 0 && pauseFees.length > 1 &&
        pauseFees.every((fee, index) => points(fee) && (!index || fee > pauseFees[index - 1])), id + " feeder pause fees");
    }
    connectionLimits.add(limit);
  }
}

const corridorJointOpening = (scenario, order) => order.year + scenario.cooperation.projects[order.id].years;

const corridorQualificationEnd = (scenario, order) =>
  corridorJointOpening(scenario, order) + scenario.cooperation.projects[order.id].qualification.term - 1;

function corridorQualificationOverlap(scenario, orders, id, year) {
  const {projects} = scenario.cooperation;
  const product = projects[id].qualification?.product;
  if (!product) return null;
  const proposed = {id, year};
  const first = corridorJointOpening(scenario, proposed);
  const last = corridorQualificationEnd(scenario, proposed);
  return orders.find((order) => projects[order.id].qualification?.product === product &&
    corridorJointOpening(scenario, order) <= last && corridorQualificationEnd(scenario, order) >= first) ?? null;
}

function corridorJointOperating(scenario, order, year) {
  const opening = corridorJointOpening(scenario, order);
  const qualification = scenario.cooperation.projects[order.id].qualification;
  return year >= opening && (!qualification || year < opening + qualification.term);
}

function corridorSupplyRenewal(scenario, run, id, year) {
  const qualification = scenario.cooperation.projects[id]?.qualification;
  if (!qualification?.renewal) return null;
  const signed = run.jointProjects.findLast((order) => order.id === id);
  if (!signed || corridorQualificationEnd(scenario, signed) !== year || year + qualification.term > scenario.years ||
      corridorQualificationOverlap(scenario, run.jointProjects, id, year)) return null;
  const revisions = scenario.saveRevisions ?? [];
  const introduced = revisions.findIndex(({type, offers}) => type === "renew-supply" && offers.includes(id));
  const current = revisions.findLastIndex(({hazardRules, contractResponseRules}) =>
    hazardRules === run.hazardRules && contractResponseRules === run.contractResponseRules);
  return introduced >= 0 && current >= introduced ? qualification.renewal : null;
}

function corridorConnectionOpening(scenario, orders, id) {
  const signed = orders.find((order) => order.id === id);
  return signed ? corridorJointOpening(scenario, signed) : null;
}

function corridorFeederPauseReason(scenario, run, id) {
  const link = Object.hasOwn(scenario.cooperation.connections ?? {}, id) && scenario.cooperation.connections[id];
  if (!link?.pauseFees || !corridorCalendarSupports(scenario, run, "pause-feeder", id)) return "feeder-pause-unavailable";
  if (!scenario.cooperation.projects[id].partners.includes(run.side)) return "ownership";
  const year = corridorYear(run);
  const opens = corridorConnectionOpening(scenario, run.jointProjects, id);
  if (corridorFinished(run, scenario) || opens === null || opens > year) return "feeder-pause-unavailable";
  const booking = run.reservation;
  return booking?.year === year && scenario.agreements[booking.id]?.connection === id ? "feeder-pause-booked" : null;
}

function corridorFeederPausePlan(scenario, run, {type, offer}) {
  const {feederPause, ...draft} = run.draft;
  if (type === "withdraw-feeder-pause") return feederPause ? {draft} : {reason: "invalid-command"};
  const reason = corridorFeederPauseReason(scenario, run, offer.id);
  if (reason) return {reason};
  const {pauseFees} = scenario.cooperation.connections[offer.id];
  if (!pauseFees.includes(offer.contribution) || (feederPause?.id === offer.id && feederPause.contribution === offer.contribution)) {
    return {reason: "invalid-command"};
  }
  return {draft: {...draft, feederPause: offer}};
}

const corridorFeederPaused = (run, id, year) => run.feederSuspension?.id === id && run.feederSuspension.year === year;

function corridorFeederPauseSettlement(scenario, run, funds, ordinary, settle) {
  const {id, contribution} = run.draft.feederPause;
  const {partners, upkeep} = scenario.cooperation.projects[id];
  const proposer = run.side;
  const partner = partners.find(side => side !== proposer);
  const quote = {id, proposer, partner, contribution, paid: 0, accepted: false};
  const available = {...funds};
  for (const side of partners) available[side] += upkeep[side];
  if (available[proposer] < contribution) return {quote: {...quote, reason: "budget"}};
  const entries = contribution ? [{kind: "feeder-pause", from: proposer, to: partner, points: contribution, reference: id}] : [];
  const trial = settle({id, year: corridorYear(run)}, corridorBook(available, entries));
  const closing = result => corridorBook(result.stockFunds, result.market.entries);
  const current = closing(ordinary);
  const suspended = closing(trial);
  const delta = Object.fromEntries(partners.map(side => [side, suspended[side] - current[side]]));
  const reason = suspended[proposer] < 0 ? "budget" : delta[partner] < 0 ? "partner-loss" : null;
  if (reason) return {quote: {...quote, reason, delta}};
  return {trial, entries, quote: {...quote, delta, reason: null, paid: contribution, accepted: true}};
}

function corridorJointOfferSupported(scenario, run, id) {
  const revision = scenario.saveRevisions?.find(({type, offers, hazardRules, contractResponseRules, stockRules}) =>
    type === "co-invest" && (hazardRules || contractResponseRules || stockRules) && offers.includes(id));
  return !revision || corridorCalendarSupports(scenario, run, "co-invest", id);
}

function corridorJointReason(scenario, run, year, offer) {
  const project = offer && Object.hasOwn(scenario.cooperation.projects, offer.id) && scenario.cooperation.projects[offer.id];
  const funding = offer?.renewal ? project?.qualification?.renewal : project;
  if (!funding?.shares.includes(offer.contribution)) return "invalid-command";
  if (!project.partners.includes(run.side)) return "ownership";
  if (!corridorJointOfferSupported(scenario, run, offer.id)) return "supply-rules";
  if (offer.renewal) {
    if (corridorQualificationOverlap(scenario, run.jointProjects, offer.id, year)) return "supply-overlap";
    return corridorSupplyRenewal(scenario, run, offer.id, year) ? null : "supply-renewal-window";
  }
  if (run.jointProjects.some(({id}) => id === offer.id)) return "joint-signed";
  if (year < project.available) return "locked";
  if (!corridorJointPrerequisite(scenario, run, project, year)) return "joint-prerequisite";
  if (year + project.years > scenario.years) return "late";
  if (corridorQualificationOverlap(scenario, run.jointProjects, offer.id, year)) return "supply-overlap";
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
  const proposing = command.type !== "withdraw-co-invest";
  if (proposing === staged) return {reason: "invalid-command"};
  const offer = command.type === "renew-supply" ? {...command.offer, renewal: true} : proposing ? command.offer : null;
  const reason = offer ? corridorJointReason(scenario, run, command.year, offer) : null;
  return reason ? {reason} : {draft: {...run.draft, joint: offer}};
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
  const last = Math.min(scenario.years, first + (project.qualification?.term ?? scenario.cooperation.horizon) - 1);
  const trial = {...run, jointProjects: [...run.jointProjects, order]};
  const operating = corridorZeros(scenario.regions);
  const routes = {};
  const qualified = [];
  let deliveries = 0;
  for (let period = first; period <= last; period++) {
    const booking = carry?.year === period ? carry : null;
    if (!baselineByYear.has(period)) baselineByYear.set(period, corridorMarket(scenario, run, projects, period, booking));
    const baseline = baselineByYear.get(period);
    const expanded = corridorMarket(scenario, trial, projects, period, booking);
    if (project.qualification) {
      const {product, supplier} = project.qualification;
      const {limit, lots, premium} = expanded.flow.qualifiedOrders[product];
      qualified.push({year: period, limit, lots, premium, supplied: expanded.flow.shipments[supplier].delivered});
    }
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
  return {first, last, operating, deliveries, routes, ...(qualified.length ? {qualified} : {})};
}

function corridorRenewalProjection(scenario, run, order, partner) {
  let cache = corridorRenewalProjections.get(run);
  if (cache?.scenario !== scenario) {
    cache = {scenario, offers: new Map()};
    corridorRenewalProjections.set(run, cache);
  }
  const key = order.id + "/" + order.contributions[run.side];
  if (cache.offers.has(key)) return cache.offers.get(key);
  const {product, supplier} = scenario.cooperation.projects[order.id].qualification;
  const first = corridorJointOpening(scenario, order);
  const last = corridorQualificationEnd(scenario, order);
  const draft = {...run.draft, joint: null};
  const trial = {...run, draft, hazardForecastYear: run.hazardForecastYear ?? order.year};
  let expiry = trial;
  let renewal = trial;
  let deliveries = 0;
  const qualified = [];
  for (let year = order.year; year <= last; year++) {
    const base = corridorResolve(expiry, scenario);
    // Test the proposed agreement once, without recursively evaluating its own quote.
    const offer = year === order.year ? {order, partner, reason: null} : null;
    const signed = corridorResolve(renewal, scenario, offer);
    expiry = {...expiry, ...corridorSettlementUpdate(expiry, base, scenario)};
    renewal = {...renewal, ...corridorSettlementUpdate(renewal, signed, scenario)};
    if (year >= first) {
      const {limit, lots, premium} = signed.flow.qualifiedOrders[product];
      qualified.push({year, limit, lots, premium, supplied: signed.flow.shipments[supplier].delivered});
      deliveries += signed.flow.delivered - base.flow.delivered;
    }
  }
  // Joint terms subtract the agreed funding once after the operating comparison.
  const operating = Object.fromEntries(Object.keys(scenario.regions).map((side) =>
    [side, renewal.cash[side] - expiry.cash[side] + (order.contributions[side] ?? 0)]));
  const projection = {first, last, operating, deliveries, qualified};
  cache.offers.set(key, projection);
  return projection;
}

function corridorJointFundingAvailable(closing, carry, side) {
  return closing[side] - corridorBookingHold(carry, side);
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

function corridorJointTerms(scenario, run, projects, closing, year, offer, carry, rival, projection, renewalRun) {
  const {id, contribution, renewal} = offer;
  const project = scenario.cooperation.projects[id];
  const partner = project.partners.find((side) => side !== run.side);
  const funding = renewal ? project.qualification.renewal : project;
  const contributions = {[run.side]: contribution, [partner]: funding.capital - contribution};
  const order = {id, year, contributions, ...(renewal ? {renewal} : {})};
  const {first, last, operating, deliveries, qualified} = renewal ? corridorRenewalProjection(scenario, renewalRun, order, partner)
    : projection ?? corridorJointProjection(scenario, run, projects, order, carry);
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
  return {reason: verdict, order, partner, first, last, operating, net, deliveries,
    ...(qualified ? {qualified} : {}), ...(record ? {record} : {})};
}

function corridorJointQuote(scenario, run, projects, closing, year, offer, carry, rival, renewalRun = run) {
  const reason = corridorJointReason(scenario, run, year, offer);
  return reason ? {reason} : corridorJointTerms(scenario, run, projects, closing, year, offer, carry, rival, undefined, renewalRun);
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
        project.available > year || year + project.years > scenario.years || !corridorJointPrerequisite(scenario, run, project, year) ||
        corridorQualificationOverlap(scenario, run.jointProjects, id, year)) continue;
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
  return run.jointProjects.filter((order) => corridorJointOperating(scenario, order, year)).flatMap(({id}) =>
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
    if (!corridorJointOperating(scenario, order, year) || corridorFeederPaused(run, order.id, year)) continue;
    const opens = corridorJointOpening(scenario, order);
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
  const totals = new Map();
  for (const {id, contributions} of run.jointProjects) {
    if (!totals.has(id)) totals.set(id, {id, net: {}, deliveries: 0});
    const {net} = totals.get(id);
    for (const [side, amount] of Object.entries(contributions)) net[side] = (net[side] ?? 0) - amount;
  }
  for (const report of run.history) {
    const pause = report.cooperation.feederPause;
    if (pause?.paid) {
      const {net} = totals.get(pause.id);
      net[pause.proposer] -= pause.paid;
      net[pause.partner] += pause.paid;
    }
    for (const effect of report.cooperation.effects) {
      const result = totals.get(effect.id);
      if (!result) continue;
      result.deliveries += effect.deliveries;
      for (const side of Object.keys(result.net)) result.net[side] += effect.operating[side];
    }
  }
  return [...totals.values()].map(({id, net, deliveries}) => {
    const recovered = deliveries > 0 && Object.values(net).every((amount) => amount >= 0);
    return {id, net, deliveries, recovered};
  });
}
