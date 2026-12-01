function validateCorridorHazards(scenario, {check, points, year}) {
  const {naturalHazards, nodes, limits, projects, sources, saveRevisions} = scenario;
  check(scenario.freight && scenario.strategy && saveRevisions?.at(-1).hazardRules, "hazard rules revision");
  if (scenario.hazardProjectReliefSince !== undefined) {
    check(Object.hasOwn(scenario.projectRulesets ?? {}, scenario.hazardProjectReliefSince), "hazard project relief revision");
  }
  for (const [rules, config] of Object.entries(naturalHazards)) {
    const {firstYear, lastYear, sites, announcedOnly, recurrence} = config;
    const validWindow = ({firstYear, lastYear, quietWeight, quietBefore}) =>
      year(firstYear) && year(lastYear) && lastYear >= firstYear && points(quietWeight) &&
      (quietBefore === undefined || Object.hasOwn(sites, quietBefore));
    check(saveRevisions.some(({hazardRules}) => hazardRules === rules) && validWindow(config) && Object.keys(sites).length > 0 &&
      (announcedOnly === undefined || typeof announcedOnly === "boolean"), rules);
    if (recurrence !== undefined) {
      check(recurrence && announcedOnly && Object.keys(sites).length > 1 && validWindow(recurrence) &&
        recurrence.firstYear > firstYear && recurrence.lastYear > lastYear && recurrence.quietWeight > 0,
      rules + " follow-up hazard window");
    }
    for (const [id, site] of Object.entries(sites)) {
      const {node, kind, weight, advanceNotice, disruption, loss, hardening, repair, protection, fallback, source,
        dependentCargo, warehouse, aid} = site;
      const owner = nodes[node]?.owner;
      check(owner && ["typhoon", "earthquake", "tsunami"].includes(kind) && points(weight) && weight > 0 &&
        points(advanceNotice) && (advanceNotice === 0 || kind === "typhoon") && advanceNotice < firstYear &&
        (recurrence?.lastYear ?? lastYear) + disruption.length <= scenario.years &&
        disruption[0] === 100 && disruption.every((pct, index) =>
          points(pct) && pct > 0 && (!index || pct < disruption[index - 1])),
      id + " hazard calendar");
      const channels = Object.entries(loss);
      check(channels.length && channels.every(([key, lots]) => Object.hasOwn(limits, key) && points(lots) && lots > 0) &&
        channels.some(([key]) => key === nodes[node].limit) && Object.hasOwn(sources, source) &&
        (!fallback || Object.hasOwn(scenario.dispatch?.[owner]?.options ?? {}, fallback)) &&
        (!dependentCargo || Object.hasOwn(scenario.freight, dependentCargo)) &&
        (!warehouse || nodes[scenario.warehouses?.[warehouse]?.node]?.owner === owner), id + " hazard exposure");
      check(hardening !== repair && protection > 0 && protection < 100 && points(protection) &&
        [hardening, repair].every((key) => projects[key]?.node === node && projects[key].hazard === id && projects[key].cost > 0) &&
        projects[hardening].available < firstYear && projects[repair].years === 1, id + " hazard response");
      if (aid) {
        const cargo = scenario.freight[dependentCargo];
        const {cost, shares, relief, ownerCanPropose, finishedCargo} = aid;
        const recipe = scenario.industry?.recipes[finishedCargo];
        check(cargo?.buyer && [cargo.owner, cargo.buyer].includes(owner) && cargo.owner !== cargo.buyer &&
          (ownerCanPropose === undefined || typeof ownerCanPropose === "boolean") &&
          (finishedCargo === undefined || (recipe && scenario.freight[finishedCargo].owner === cargo.buyer &&
            corridorRecipeInputs(recipe).some(([, input]) => input.suppliers.includes(dependentCargo)))) &&
          points(cost) && cost > 1 && Array.isArray(shares) && shares.length > 0 &&
          shares.every((share, index) => points(share) && share > (shares[index - 1] ?? 0) && share < cost) &&
          Object.keys(relief ?? {}).length && Object.entries(relief).every(([limit, lots]) =>
            points(lots) && lots > 0 && lots <= loss[limit]), id + " temporary restart");
      }
    }
  }
  for (const [id, project] of Object.entries(projects)) {
    if (!project.hazard) continue;
    check(Object.values(naturalHazards).some(({sites}) => {
      const site = sites[project.hazard];
      return site && [site.hardening, site.repair].includes(id);
    }), id + " hazard project");
  }
}

function corridorHazardDraw(run, {firstYear, lastYear, quietWeight, quietBefore}, sites, index) {
  const weight = corridorTotal(sites, ([, site]) => site.weight);
  let draw = corridorSeedDraw(run.seed, index) % (weight + quietWeight);
  for (const [id, site] of sites) {
    if (id === quietBefore) {
      if (draw < quietWeight) return null;
      draw -= quietWeight;
    }
    if (draw < site.weight) {
      const onset = firstYear + corridorSeedDraw(run.seed, index + 1) % (lastYear - firstYear + 1);
      return {rules: run.hazardRules, id, onset, recovery: onset + site.disruption.length};
    }
    draw -= site.weight;
  }
  return null;
}

function corridorHazardFollowupWindow(config, first) {
  const {recurrence} = config;
  if (!recurrence) return null;
  const sites = Object.entries(config.sites).filter(([id]) => id !== first.id);
  const maxNotice = Math.max(...sites.map(([, site]) => site.advanceNotice));
  const firstYear = Math.max(recurrence.firstYear, first.recovery + maxNotice + 1);
  return firstYear <= recurrence.lastYear ? {...recurrence, firstYear, sites} : null;
}

function corridorHazardSchedule(scenario, run) {
  const config = scenario.naturalHazards?.[run.hazardRules];
  if (!config) return [];
  const sites = Object.entries(config.sites);
  const first = corridorHazardDraw(run, config, sites, 149);
  if (!first) return [];
  const window = corridorHazardFollowupWindow(config, first);
  const followup = window && corridorHazardDraw(run, window, window.sites, 151);
  return followup ? [first, followup] : [first];
}

function corridorHazardAnnouncement(scenario, run, year, siteId) {
  const config = scenario.naturalHazards?.[run.hazardRules];
  if (!config) return null;
  const {sites, announcedOnly} = config;
  const knownThrough = run.hazardForecastYear ?? (announcedOnly || run.hazardForecastSchedule ? corridorYear(run) : year);
  const visible = Math.min(year, knownThrough);
  const schedule = run.hazardForecastSchedule ?? corridorHazardSchedule(scenario, run);
  return schedule.findLast(({id, onset}) =>
    (siteId === undefined || siteId === id) && visible >= onset - sites[id].advanceNotice) ?? null;
}

function corridorHazardTestWindow(scenario, run, id) {
  const config = scenario.naturalHazards?.[run.hazardRules];
  const year = corridorYear(run);
  if (year > scenario.years || !config || !Object.hasOwn(config.sites, id)) return null;
  const known = corridorHazardSchedule(scenario, run).filter((event) =>
    event.onset - config.sites[event.id].advanceNotice <= year);
  const [first, second] = known;
  if (second || first?.id === id) return null;
  const window = first ? corridorHazardFollowupWindow(config, first) : config;
  return window ? {site: config.sites[id], year, known, window} : null;
}

function corridorProtectionTestCase(scenario, run, id) {
  const period = corridorHazardTestWindow(scenario, run, id);
  if (!period) return null;
  const {site: {node, hardening, advanceNotice}, year, known, window} = period;
  if (scenario.nodes[node].owner !== run.side || run.projects.some((order) => order.id === hardening)) return null;
  const project = scenario.projects[hardening];
  const occupied = Boolean(run.draft.project && run.draft.project !== hardening);
  const buildYear = Math.max(project.available, year + Number(occupied));
  const onset = Math.max(window.firstYear, buildYear + project.years, year + advanceNotice, scenario.nodes[node].opens ?? 1);
  if (onset > window.lastYear) return null;
  return {id, node, hardening, known, buildYear, onset};
}

function corridorHazardExposureTestCase(scenario, run, id) {
  const period = corridorHazardTestWindow(scenario, run, id);
  if (!period) return null;
  const {site: {node, advanceNotice}, year, known, window} = period;
  if (scenario.nodes[node].owner === run.side) return null;
  const onset = Math.max(window.firstYear, year + Math.max(1, advanceNotice), scenario.nodes[node].opens ?? 1);
  return onset <= window.lastYear ? {id, node, known, onset} : null;
}

function corridorHazardExposureWarehouses(scenario, run, baseline, affected) {
  const lost = new Set(Object.entries(scenario.freight).filter(([id, cargo]) => cargo.buyer === run.side &&
    baseline.flow.shipments[id].delivered > affected.flow.shipments[id].delivered).map(([id]) => id));
  return Object.entries(scenario.warehouses ?? {}).filter(([id, {node, product, input}]) =>
    affected.flow.stock?.[id]?.owner === run.side && corridorNodeOpen(scenario, node, corridorYear(run)) &&
    corridorRecipeInputs(scenario.industry.recipes[product])
      .some(([name, {suppliers}]) => name === input && suppliers.some(cargo => lost.has(cargo))));
}

function corridorHazardProtectionRetry(scenario, run, report) {
  const hazard = report?.hazard;
  if (!scenario.branchSaves || hazard?.stage !== "impact" || hazard.owner !== run.side ||
      hazard.hardened || report !== run.history[report.year - 1]) return null;
  const {hardening: project, node} = scenario.naturalHazards[hazard.rules].sites[hazard.id];
  const {available, years} = scenario.projects[project];
  const earliest = Math.max(available, scenario.nodes[node].opens ?? 1);
  const draft = corridorDraft(scenario);
  for (let year = hazard.onset - years; year >= earliest; year--) {
    const previous = run.history[year - 2];
    const start = {...run, completedYears: year - 1, cash: run.history[year - 1].opening, draft,
      projects: previous?.projects ?? [], reservation: previous?.nextReservation ?? null};
    if (!corridorProjectReason(start, run.side, project, scenario)) return {year, project};
  }
  return null;
}

function corridorTyphoonAssessmentRetry(scenario, run, assessment) {
  const report = run.history[assessment?.year - 1];
  const {hazard, flow} = report ?? {};
  if (assessment?.met !== false || hazard?.kind !== "typhoon" || !hazard.impact ||
      scenario.strategy.reserveFormatFloor !== undefined) return null;
  const {onset, impact, node} = hazard;
  const watch = run.history[onset - 2]?.hazard;
  if (watch?.stage !== "warning" || watch.id !== hazard.id) return null;
  const retry = corridorHazardProtectionRetry(scenario, run, run.history[onset - 1]);
  if (retry?.year !== onset - 1) return null;
  const {reserveMeasure, measure, primary} = scenario.strategy.roles[run.side];
  const cargo = new Set(reserveMeasure ?? [measure]);
  const routes = corridorFlowRoutes(flow);
  const withoutLoss = !reserveMeasure && measure === null
    ? impact.usedBefore && (impact.usedBefore[primary] ?? flow.used[primary])
    : assessment.value + corridorTotal(impact.routes, ({id, before, after}) => cargo.has(routes[id]?.cargo) ? before - after : 0);
  return withoutLoss >= assessment.target ? {...retry, assessment, node, withoutLoss} : null;
}

function corridorHazardYear(scenario, run, year) {
  const incident = corridorHazardAnnouncement(scenario, run, year);
  return incident && year <= incident.recovery ? incident : null;
}

function corridorRevealedHazard(scenario, run) {
  const year = corridorYear(run);
  if (year > scenario.years) return null;
  const incident = corridorHazardYear(scenario, run, year);
  if (!incident) return null;
  const {advanceNotice, kind, node} = scenario.naturalHazards[incident.rules].sites[incident.id];
  if (year !== incident.onset - advanceNotice) return null;
  return {kind, node, stage: advanceNotice ? "warning" : "impact"};
}

function corridorHazardProjectReason(scenario, run, id, year) {
  const {hazard, years} = scenario.projects[id];
  const site = scenario.naturalHazards?.[run.hazardRules]?.sites[hazard];
  if (!site) return "hazard-unavailable";
  const incident = corridorHazardAnnouncement(scenario, run, year, hazard);
  if (site.repair === id) {
    return incident && year > incident.onset && year < incident.recovery ? null : "hazard-repair";
  }
  return incident && year + years - 1 >= incident.onset ? "hazard-past" : null;
}

function corridorHazardCapacityLoss(lots, intensity, protection) {
  return Math.ceil(lots * intensity * (100 - protection) / 10000);
}

function corridorHazardUsesProjectRelief(scenario, run) {
  return Boolean(scenario.hazardProjectReliefSince &&
    corridorProjectRulesInclude(scenario, run.projectRules, scenario.hazardProjectReliefSince));
}

function corridorHazardEffects(scenario, incident, projects, year, aid) {
  const {rules, id, onset, recovery} = incident;
  const site = scenario.naturalHazards[rules].sites[id];
  const hardening = projects.find((order) => order.id === site.hardening);
  const hardened = Boolean(hardening && corridorProjectYear(scenario, hardening) <= year &&
    corridorProjectYear(scenario, hardening) < onset);
  const repair = projects.find((order) => order.id === site.repair);
  const repairYear = repair ? corridorProjectYear(scenario, repair) : null;
  const restored = repairYear && repairYear <= year;
  const intensity = restored ? 0 : (site.disruption[year - onset] ?? 0);
  const losses = intensity ? Object.fromEntries(Object.entries(site.loss).map(([limit, lots]) =>
    [limit, Math.max(0, corridorHazardCapacityLoss(lots, intensity, hardened ? site.protection : 0)
      - (aid?.relief[limit] ?? 0))])) : {};
  const stage = year < onset ? "warning" : year === onset ? "impact" : intensity ? "recovery" : "restored";
  return {stage, losses, hardened, restoredYear: restored ? repairYear : recovery};
}

function corridorHazardReport(scenario, projects, year, event, market, noHazard) {
  const incident = event.hazard;
  const {kind, node, repair, dependentCargo} = scenario.naturalHazards[incident.rules].sites[incident.id];
  const owner = scenario.nodes[node].owner;
  const {stage, losses, hardened, restoredYear} = corridorHazardEffects(scenario, incident, projects, year, event.hazardAid);
  const paid = projects.some((order) => order.id === repair && order.year === year) ? scenario.projects[repair].cost : 0;
  let impact;
  if (Object.keys(losses).length) {
    const base = noHazard();
    impact = {...corridorCapacityImpact(scenario, base, market),
      localTrade: [base, market].map((result) => corridorLongMeasure(scenario.strategy, owner, "trade", result)),
      networkTrade: [base.flow.delivered, market.flow.delivered],
      ...(dependentCargo ? {supply: [base, market].map(({flow}) => flow.shipments[dependentCargo].delivered)} : {})};
  }
  return {...incident, kind, stage, node, owner, hardened, restoredYear, paid, ...(impact ? {impact} : {})};
}

function corridorHazardAidOffer(scenario, run, incident = corridorHazardYear(scenario, run, corridorYear(run))) {
  if (!incident || incident.onset !== corridorYear(run)) return null;
  const site = scenario.naturalHazards[incident.rules].sites[incident.id];
  if (!site.aid) return null;
  const cargo = scenario.freight[site.dependentCargo];
  const owner = scenario.nodes[site.node].owner;
  const partner = cargo.owner === owner ? cargo.buyer : cargo.owner;
  if (run.side !== partner && !(site.aid.ownerCanPropose && run.side === owner)) return null;
  return {...site.aid, id: incident.id, owner, partner, cargo: site.dependentCargo};
}

function corridorHazardAidPlan(scenario, run, {type, offer}) {
  if (type === "withdraw-hazard-aid") {
    const {hazardAid, ...draft} = run.draft;
    return hazardAid ? {draft} : {reason: "invalid-command"};
  }
  const available = corridorHazardAidOffer(scenario, run);
  if (!available || offer.id !== available.id || !available.shares.includes(offer.contribution)) return {reason: "hazard-aid-unavailable"};
  if (run.draft.hazardAid?.contribution === offer.contribution) return {reason: "invalid-command"};
  return {draft: {...run.draft, hazardAid: offer}};
}

function corridorHazardAidSettlement(scenario, run, event, funds, baseline, clear) {
  const terms = corridorHazardAidOffer(scenario, run, event.hazard);
  if (!terms) return null;
  const {owner, partner, cargo, id, cost, relief, ownerCanPropose, finishedCargo} = terms;
  const proposer = run.side;
  const counterparty = proposer === owner ? partner : owner;
  const {contribution} = run.draft.hazardAid;
  const otherShare = cost - contribution;
  const delivered = (result, product) => result.market.flow.shipments[product].delivered;
  const before = delivered(baseline, cargo);
  const quote = {id, owner, partner, cargo, shares: {[proposer]: contribution, [counterparty]: otherShare},
    before, after: before, reason: null};
  if (ownerCanPropose) quote.proposer = proposer;
  if (finishedCargo) {
    const lots = delivered(baseline, finishedCargo);
    quote.finished = {cargo: finishedCargo, before: lots, after: lots};
  }
  const refused = (reason) => ({quote: {...quote, reason}});
  if (contribution > funds[proposer]) return refused("budget");
  if (otherShare > funds[counterparty]) return refused("hazard-aid-partner-budget");
  const entries = Object.entries(quote.shares).map(([from, points]) =>
    ({kind: "hazard-aid", from, to: null, points, reference: id}));
  const aidedFunds = corridorBook(funds, entries);
  const aidedEvent = {...event, hazardAid: {relief}};
  const trial = clear(aidedEvent, aidedFunds);
  const after = delivered(trial, cargo);
  if (after <= before) return refused("hazard-aid-no-gain");
  const expected = corridorBook(aidedFunds, trial.market.entries);
  if (expected[proposer] < 0) return refused("budget");
  if (expected[counterparty] < 0) return refused("hazard-aid-partner-budget");
  const net = expected[counterparty] - corridorBook(funds, baseline.market.entries)[counterparty];
  quote[ownerCanPropose ? "counterpartyNet" : "ownerNet"] = net;
  if (net < 0) return refused("hazard-aid-partner-return");
  if (quote.finished) quote.finished.after = delivered(trial, finishedCargo);
  return {quote: {...quote, after}, trial, event: aidedEvent, funds: aidedFunds, entries};
}

function corridorHazardAidOptions(scenario, run) {
  const terms = corridorHazardAidOffer(scenario, run);
  if (!terms) return [];
  const due = corridorYear(run);
  const choices = terms.shares.filter((contribution) => contribution !== run.draft.hazardAid?.contribution)
    .map((contribution) => ({key: `aid/${terms.id}/${contribution}`, type: "hazard-aid",
      offer: {id: terms.id, contribution}, due}));
  if (run.draft.hazardAid) choices.push({key: "withdraw-hazard-aid", type: "withdraw-hazard-aid", due});
  return choices;
}

function corridorHazardSupplyExposure(scenario, report, side) {
  const {hazard, flow} = report;
  if (!hazard?.impact || hazard.owner === side) return [];
  const routes = corridorFlowRoutes(flow);
  const reducedLimits = new Set(hazard.impact.limits.filter(({before, after}) => after < before).map(({id}) => id));
  const lost = new Map();
  for (const {id, before, after} of hazard.impact.routes) {
    const cargo = routes[id].cargo;
    if (scenario.freight[cargo]?.buyer === side) lost.set(cargo, (lost.get(cargo) ?? 0) + before - after);
  }
  const exposed = new Set(Object.values(routes).filter(({cargo, limits}) =>
    scenario.freight[cargo]?.buyer === side && limits.some((id) => reducedLimits.has(id))).map(({cargo}) => cargo));
  for (const [cargo, lots] of lost) if (lots > 0) exposed.add(cargo);
  return [...exposed].map((cargo) => {
    const after = flow.shipments[cargo].delivered;
    return {cargo, before: after + (lost.get(cargo) ?? 0), after};
  });
}

function corridorHazardRecoveryContext(scenario, run, report) {
  const {hazard, year} = report;
  if (hazard?.stage !== "restored" || hazard.restoredYear !== year) return null;
  const before = run.history[hazard.onset - 2];
  const disrupted = run.history[hazard.onset - 1];
  if (!before || disrupted?.hazard?.id !== hazard.id) return null;
  const incoming = corridorHazardSupplyExposure(scenario, disrupted, run.side).map(({cargo}) => cargo);
  const site = scenario.naturalHazards[hazard.rules].sites[hazard.id];
  const {dependentCargo} = site;
  const cargos = new Set(incoming);
  if (scenario.freight[dependentCargo]?.owner === run.side) cargos.add(dependentCargo);
  if (run.side !== hazard.owner && !cargos.size) return null;
  return {before, disrupted, incoming, cargos: [...cargos], limit: Object.keys(site.loss)[0]};
}

function corridorHazardWarningSources(scenario, run, site, due) {
  if (!scenario.industry?.compareSourcing) return [];
  const affected = new Set();
  const alternatives = new Set();
  for (const route of Object.values(scenario.routes)) {
    if (scenario.freight[route.cargo].buyer !== run.side ||
        !corridorProjectRulesInclude(scenario, run.projectRules, route.since)) continue;
    const damaged = corridorRouteLimits(scenario, route).some(limit => Object.hasOwn(site.loss, limit));
    (damaged ? affected : alternatives).add(route.cargo);
  }
  const plans = [];
  for (const [product, recipe] of Object.entries(scenario.industry.recipes)) {
    if (scenario.freight[product].owner !== run.side) continue;
    for (const [input, ingredient] of corridorRecipeInputs(recipe)) {
      if (!ingredient.suppliers.some(supplier => affected.has(supplier))) continue;
      const key = corridorSourceKey({product, input});
      const current = run.sourcing[key] ?? "auto";
      for (const choice of corridorSourcingChoices(ingredient)) {
        if (choice === current || (choice !== "auto" && choice !== "local" && !alternatives.has(choice))) continue;
        const source = {product, choice, ...(input === undefined ? {} : {input})};
        plans.push({key: `source/${key}/${choice}`, type: "source", source, due});
      }
    }
  }
  return plans;
}

function corridorHazardWarningPlans(scenario, run, incident) {
  const year = corridorYear(run);
  if (incident?.onset !== year + 1) return [];
  const site = scenario.naturalHazards[incident.rules].sites[incident.id];
  if (site.kind !== "typhoon") return [];
  const owner = scenario.nodes[site.node].owner;
  const hardening = owner === run.side && !corridorProjectReason(run, run.side, site.hardening, scenario) &&
    corridorProjectYear(scenario, {id: site.hardening, year}) < incident.onset ? site.hardening : null;
  const protection = hardening && {key: "build/" + hardening, type: "build", id: hardening,
    opens: corridorProjectYear(scenario, {id: hardening, year}), due: incident.onset};
  const plans = protection ? [protection] : [];
  for (const source of corridorHazardWarningSources(scenario, run, site, incident.onset)) {
    plans.push(source);
    if (protection) plans.push({...protection, key: `${protection.key}/${source.key}`, pairedOperation: source});
  }
  const routes = scenario.dispatch?.[owner]?.options[site.fallback]?.routes;
  if (!routes || run.draft.booking) return plans;
  for (const [id, agreement] of Object.entries(scenario.agreements)) {
    if (!routes.includes(agreement.route) || (agreement.buyer !== run.side && agreement.seller !== run.side)) continue;
    const volumes = Array.isArray(agreement.lots) ? agreement.lots : [agreement.lots];
    for (const lots of volumes) for (const fee of agreement.fees) {
      const offer = {id, fee, duration: 1, ...(Array.isArray(agreement.lots) ? {lots} : {})};
      if (corridorNetworkOfferReason(scenario, run, year, offer)) continue;
      const key = `hazard-booking/${id}/${lots}/${fee}`;
      const plan = {key, type: "hazard-booking", offer, due: incident.onset};
      plans.push(plan);
      if (hardening) plans.push({...plan, key: key + "/build", hardening});
    }
  }
  return plans;
}

function corridorHazardSupplyOptions(scenario, run, report, exposure = corridorHazardSupplyExposure(scenario, report, run.side)) {
  if (report.year !== corridorYear(run)) return [];
  const aid = corridorHazardAidOptions(scenario, run);
  const recovery = corridorHazardRecoveryContext(scenario, run, report);
  const affected = new Set(recovery?.incoming ?? exposure.map(({cargo}) => cargo));
  if (!affected.size) return aid;
  const openSupply = new Set(Object.values(report.flow.routes).filter(({capacity}) => capacity > 0).map(({cargo}) => cargo));
  const due = report.year;
  const options = [];
  for (const [product, recipe] of Object.entries(scenario.industry.recipes)) {
    if (scenario.freight[product].owner !== run.side) continue;
    for (const [input, ingredient] of corridorRecipeInputs(recipe)) {
      if (!ingredient.suppliers.some((id) => affected.has(id))) continue;
      const key = corridorSourceKey({product, input});
      const current = run.sourcing[key] ?? "auto";
      let choices = corridorSourcingChoices(ingredient).filter((choice) => choice !== current &&
        (choice === "auto" || (choice === "local" ? report.flow.limits[ingredient.local.limit] > 0 : openSupply.has(choice))));
      let recoveryPolicy;
      if (recovery) {
        const orders = run.commands.filter(command => command.type === "source" && corridorSourceKey(command) === key);
        const previous = orders.findLast(({year}) => year < report.hazard.onset)?.choice ?? "auto";
        const settled = orders.findLast(({year}) => year < due)?.choice ?? "auto";
        const alternative = current === previous ? settled : previous;
        choices = previous === settled ? [] : choices.filter(choice => choice === alternative);
        recoveryPolicy = alternative === previous ? "pre-disaster" : "disruption";
      }
      for (const choice of choices) {
        const source = {product, choice, ...(input === undefined ? {} : {input})};
        options.push({key: `source/${key}/${choice}`, type: "source", source, due, ...(recoveryPolicy ? {recoveryPolicy} : {})});
      }
      if (recovery) continue;
      for (const [warehouse, store] of Object.entries(scenario.warehouses ?? {})) {
        const stock = report.flow.stock[warehouse];
        if (store.product !== product || store.input !== input || !stock) continue;
        const draw = corridorStockDrawOption(run, warehouse, stock.opening - stock.lost);
        if (draw) options.push(draw);
        if (stock.opening > stock.lost && stock.mode !== "draw") {
          options.push({key: `stock/${warehouse}/draw`, type: "stock", stock: {warehouse, choice: "draw"}, due});
        }
      }
    }
  }
  return options.concat(aid);
}
