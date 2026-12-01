function corridorOperatingOptions(scenario, run, due) {
  const options = [];
  const directions = corridorDispatchOptions(scenario, run);
  if (directions) for (const id of ["auto", ...Object.keys(directions)]) {
    options.push({key: "dispatch/" + id, type: "dispatch", id, due});
  }
  if (scenario.power?.grids[run.side]) for (const id of Object.keys(corridorPowerPlans)) {
    options.push({key: "power/" + id, type: "power", id, due});
  }
  return options;
}

function corridorMarketPlanOptions(scenario, run, due, includePriorityDraw = false) {
  const operating = corridorOperatingOptions(scenario, run, due);
  const options = operating.filter(({type}) => type === "dispatch");
  if (scenario.industry?.compareSourcing) {
    for (const [product, recipe] of Object.entries(scenario.industry.recipes)) {
      if (scenario.freight[product].owner !== run.side) continue;
      for (const [input, ingredient] of corridorRecipeInputs(recipe)) {
        for (const choice of corridorSourcingChoices(ingredient)) {
          const source = {product, choice, ...(input === undefined ? {} : {input})};
          options.push({key: `source/${corridorSourceKey(source)}/${choice}`, type: "source", source, due});
        }
      }
    }
  }
  options.push(...operating.filter(({type}) => type === "power"));
  const stockDue = Math.max(corridorYear(run) + 1, due);
  for (const [warehouse, store] of Object.entries(scenario.warehouses ?? {})) {
    if (scenario.freight[store.product].owner !== run.side || !corridorWarehouseOpen(store, run)) continue;
    for (const choice of Object.keys(corridorStockModes)) {
      options.push({key: `stock/${warehouse}/${choice}`, type: "stock", stock: {warehouse, choice}, due: stockDue});
    }
    if (includePriorityDraw) {
      const opening = corridorOpeningStock(store, run.history.at(-1)?.flow.stock, warehouse, corridorYear(run));
      const draw = corridorStockDrawOption(run, warehouse, opening);
      if (draw) options.push(draw);
    }
  }
  return options;
}

function corridorChangesOperation(scenario, run, {type, id, source, stock}) {
  switch (type) {
    case "dispatch": return id !== (run.draft.dispatch ?? "auto");
    case "source": return source.choice !== (run.sourcing[corridorSourceKey(source)] ?? "auto");
    case "stock": return stock.choice !== (run.stockPlans[stock.warehouse] ?? "standby");
    case "power": return id !== (run.powerPlan ?? scenario.power.grids[run.side].plan);
    default: return true;
  }
}

function corridorExpansionOperationOption(scenario, run, due) {
  const order = corridorOperableExpansion(scenario, run);
  if (!order) return null;
  const operation = run.draft.standby === order.id ? "operate" : "standby";
  return {key: operation, type: "project-operation", id: order.id, operation, due};
}

function corridorCashPlanOptions(scenario, run, year) {
  const {project, booking, joint, policy, hazardAid, bookingAdjustment} = run.draft;
  const options = [{key: "current", type: "current"}];
  if (project) options.push({key: "cancel-build", type: "cancel-build", id: project});
  if (booking) options.push({key: "withdraw-booking", type: "withdraw-booking"});
  if (joint) options.push({key: "withdraw-co-invest", type: "withdraw-co-invest", id: joint.id});
  if (hazardAid) options.push({key: "withdraw-hazard-aid", type: "withdraw-hazard-aid"});
  if (bookingAdjustment) options.push({key: "withdraw-booking-adjustment", type: "withdraw-booking-adjustment"});
  const operations = corridorExpansionOperationOption(scenario, run, year);
  if (operations) options.push(operations);
  options.push(...corridorStrategyOptions(scenario, run).filter(({type}) =>
    type === "cancel-research" || type === "clear-policy" || (type === "policy" && !policy)));
  options.push(...corridorMarketPlanOptions(scenario, run, year).filter((choice) => corridorChangesOperation(scenario, run, choice)));
  if (!project) for (const id of Object.keys(scenario.projects)) {
    if (!corridorProjectReason(run, run.side, id, scenario)) {
      const opens = corridorProjectYear(scenario, {id, year});
      options.push({key: "build/" + id, type: "build", id, opens});
    }
  }
  return options.map((choice) => ({...choice, due: year}));
}

function corridorPlanCommand(choice) {
  if (choice.type === "build") return {type: "order", value: choice.id};
  return corridorPlanOperation(choice) ?? {type: choice.type, value: choice.id};
}

function corridorOperatingSlot({type, source, stock}) {
  if (source) return "source/" + corridorSourceKey(source);
  if (stock) return "stock/" + stock.warehouse;
  return type === "clear-policy" ? "policy" : type;
}

function corridorCashFollowups(scenario, run, choice, year) {
  const {type, value} = corridorPlanCommand(choice);
  const trial = {...run, commands: []};
  const {game} = applyCorridorCommand(trial, corridorCommand(trial, "cash-preview", type, value), scenario);
  if (!game) return [];
  const slot = corridorOperatingSlot(choice);
  const reverses = type === "order" ? "cancel-build" : type === "cancel" ? "build" : null;
  return corridorCashPlanOptions(scenario, game, year).slice(1).filter(option =>
    corridorOperatingSlot(option) !== slot && !(option.type === reverses && option.id === value));
}

function corridorExpansionPlanOptions(scenario, run) {
  const expansion = corridorExpansionOpportunity(scenario, run);
  if (!expansion) return [];
  const {id, year, lastStart, staged, canStart} = expansion;
  const savedYear = corridorOpeningPlan(scenario, run)?.phaseTwoYear ?? null;
  const current = {key: "current", type: "current", due: year};
  if (!staged && savedYear !== null && savedYear >= year) {
    current.phaseTwo = corridorPathExpansionOrder(scenario, expansion, savedYear);
  }
  const options = [current];
  if (canStart) options.push({key: "build/" + id, type: "build", id, due: year, opens: corridorProjectYear(scenario, {id, year})});
  if (staged) options.push({key: "cancel-build", type: "cancel-build", id, due: year,
    ...(savedYear !== null ? {phaseTwo: null} : {})});
  else if (savedYear !== null) options.push({key: "phase-one-only", type: "current", id, due: year, phaseTwo: null});
  for (let start = year + 1; start <= lastStart; start++) {
    if (!staged && start === savedYear) continue;
    const phaseTwo = corridorPathExpansionOrder(scenario, expansion, start);
    options.push({key: "expansion/" + start, type: staged ? "cancel-build" : "current", id, due: year, phaseTwo});
  }
  return options;
}

function corridorExpansionCheckpoints({a, b, first, last}, goal) {
  if (!a.outcome || !b.outcome) return null;
  const kind = ["power", "transit"].includes(goal) && a.outcome[goal] && b.outcome[goal] ? goal : "reserve";
  const bByYear = new Map(b.outcome[kind].checks.map(check => [check.year, check]));
  const rows = a.outcome[kind].checks.flatMap(check => {
    const {year} = check;
    const right = bByYear.get(year);
    return year >= first && year <= last && right ? [{year, a: check, b: right}] : [];
  });
  return rows.length ? {kind, rows} : null;
}

function corridorExpansionDeadline(comparison, expansion, project, assessmentYear) {
  const year = Math.min(expansion.lastStart, assessmentYear - project.years + 1);
  if (year < Math.max(expansion.firstStart, expansion.year)) return null;
  const choice = comparison.options.find(option => option.phaseTwo?.year === year ||
    option.type === "build" && option.due === year);
  return {year, choice};
}

function corridorPowerPlanOptions(scenario, run, current, checks) {
  const {grids, links} = scenario.power;
  const grid = grids[run.side];
  if (!grid || checks?.length === 0) return [];
  const year = corridorYear(run);
  const electricalLimits = new Set([...Object.values(grids).flatMap(({gate, plants}) => [gate, ...plants.map(({limit}) => limit)]),
    ...Object.values(links).map(({limit}) => limit)]);
  const affectsPower = (changes) => Object.keys(changes ?? {}).some((id) => electricalLimits.has(id));
  const timing = (opens) => {
    if (opens > scenario.years) return null;
    if (!checks) return {opens, due: opens};
    const firstCheck = checks.find((check) => check >= opens);
    return firstCheck && {opens, due: opens, firstCheck, startBy: firstCheck - (opens - year)};
  };
  const cleared = {...run, draft: {...run.draft, project: null}};
  const works = Object.entries(scenario.projects).flatMap(([id, project]) => {
    if (id === run.draft.project || (!affectsPower(project.limits) && !affectsPower(project.relief)) ||
        corridorProjectReason(cleared, run.side, id, scenario)) return [];
    const dates = timing(corridorProjectYear(scenario, {id, year}));
    const generation = corridorTotal(grid.plants, ({limit}) => project.limits?.[limit] ?? 0);
    return dates ? [{key: "build/" + id, type: "build", id, ...dates, generation}] : [];
  }).sort((a, b) => b.generation - a.generation || a.opens - b.opens || corridorTie(a.id, b.id));
  const partnerships = Object.entries(scenario.cooperation?.projects ?? {}).flatMap(([id, project]) => {
    if (run.draft.joint || !project.partners.includes(run.side) || !affectsPower(project.gains)) return [];
    const dates = timing(corridorJointOpening(scenario, {id, year}));
    if (!dates) return [];
    return project.shares.flatMap((contribution) => {
      const offer = {id, contribution};
      return corridorJointReason(scenario, run, year, offer) ? []
        : [{key: `joint/${id}/${contribution}`, type: "joint", id, offer, ...dates}];
    });
  });
  const preference = run.powerPlan ?? grid.plan;
  const policies = corridorOperatingOptions(scenario, run, year).filter(({type, id}) => type === "power" && id !== preference);
  return [current, ...works, ...partnerships, ...policies];
}

function corridorOrderResponseOptions(scenario, run, options) {
  const year = corridorYear(run);
  const window = corridorOrderReviewWindow(scenario, run.side, year);
  if (!window) return [];
  const early = year < window.last;
  const cargos = new Set(early ? window.cargos :
    corridorOrderTargets(scenario, run.side, corridorResolve(run, scenario)).map(({ours}) => ours.cargo));
  if (!cargos.size) return [];
  return [...options, ...corridorStrategyOptions(scenario, run)].filter((option) => {
    const {type, id, opens} = option;
    switch (type) {
      case "current": case "clear-policy":
        return true;
      case "policy":
        return !run.draft.policy;
      case "build":
        return opens <= window.last && !run.draft.project;
      case "joint":
        return early && opens <= window.last && !run.draft.joint && !option.offer.renewal;
      case "research":
        return early && opens <= window.last && !run.draft.technology;
      case "dispatch":
        return cargos.has(scenario.dispatch[run.side].cargo) && id !== (run.draft.dispatch ?? "auto");
      case "source":
        return cargos.has(option.source.product) && option.source.choice !== (run.sourcing[corridorSourceKey(option.source)] ?? "auto");
      case "stock":
        return cargos.has(scenario.warehouses[option.stock.warehouse].product) &&
          option.stock.choice !== (run.stockPlans[option.stock.warehouse] ?? "standby");
      case "power":
        return id !== (run.powerPlan ?? scenario.power.grids[run.side].plan);
      default:
        return false;
    }
  }).map((option) => ({...option, due: window.last,
    ...(["build", "joint"].includes(option.type) ? {startBy: year + window.last - option.opens} : {})}));
}

function corridorTransitResponseOptions(scenario, run, options) {
  const window = corridorTransitResponseWindow(scenario, run);
  if (!window) return [];
  const marketInputs = new Set();
  for (const group of window.markets) {
    for (const cargo of scenario.contractMarkets.groups[group].cargos) {
      const recipe = scenario.industry?.recipes[cargo];
      if (!recipe) continue;
      for (const [, {suppliers}] of corridorRecipeInputs(recipe)) {
        for (const input of suppliers) marketInputs.add(input);
      }
    }
  }
  const capacities = new Set([window.limit]);
  const charges = new Set();
  for (const route of Object.values(scenario.routes)) {
    const limits = corridorRouteLimits(scenario, route);
    const {owner, buyer, origin} = scenario.freight[route.cargo];
    const supply = marketInputs.has(route.cargo) && (owner === run.side || buyer === run.side);
    if (!supply && !limits.includes(window.limit)) continue;
    for (const limit of limits) capacities.add(limit);
    if (supply) capacities.add(scenario.nodes[origin].limit);
    for (const rate of route.rates) charges.add(rate);
  }
  return options.filter(({type, id, opens, offer}) => {
    if (type === "current") return true;
    if (opens > window.last) return false;
    if (type === "build") {
      if (run.draft.project) return false;
      const {limits, relief, rates} = corridorProject(scenario, id, run);
      return [...Object.keys(limits ?? {}), ...Object.keys(relief ?? {})].some(limit => capacities.has(limit)) ||
        Object.keys(rates ?? {}).some(rate => charges.has(rate));
    }
    return type === "joint" && !offer.renewal && !run.draft.joint &&
      Object.keys(scenario.cooperation.projects[id].gains).some(limit => capacities.has(limit));
  });
}

function corridorClosingOptions(scenario, run, options, year) {
  const strategy = corridorStrategyOptions(scenario, run);
  return [...options, ...strategy].filter((choice) => {
    const {type, opens} = choice;
    if (opens !== undefined && opens > scenario.years) return false;
    switch (type) {
      case "build": return !run.draft.project;
      case "joint": return !run.draft.joint;
      case "research": return !run.draft.technology;
      case "policy": return !run.draft.policy;
      default: return corridorChangesOperation(scenario, run, choice);
    }
  }).map(option => ({...option, due: option.opens ?? year}));
}

function corridorMarketPreparationChoices(scenario, run, options, transition) {
  const research = scenario.strategy && !run.draft.technology
    ? corridorStrategyOptions(scenario, run).filter(({type}) => type === "research") : [];
  return [...options, ...research].filter((choice) => {
    switch (choice.type) {
      case "current": return true;
      case "build": return !run.draft.project && choice.opens <= transition;
      case "joint": return !run.draft.joint && !choice.offer.renewal && choice.opens <= transition;
      case "research": return choice.opens <= transition;
      case "source": case "stock": case "power": return corridorChangesOperation(scenario, run, choice);
      default: return false;
    }
  });
}

function corridorPlanOperation(choice) {
  switch (choice.type) {
    case "dispatch": return {type: "dispatch", value: choice.id};
    case "schedule-dispatch": return {type: "schedule-dispatch", value: choice.schedule};
    case "source": return {type: "source", value: choice.source};
    case "power": return {type: "power-plan", value: choice.id};
    case "project-operation": return {type: "project-operation", value: {project: choice.id, choice: choice.operation}};
    case "stock": return {type: "stock", value: choice.stock};
    case "hazard-aid": return {type: "hazard-aid", value: choice.offer};
    case "withdraw-hazard-aid": return {type: "withdraw-hazard-aid"};
    case "adjust-booking": return {type: "adjust-booking", value: choice.offer};
    case "withdraw-booking-adjustment": return {type: "withdraw-booking-adjustment"};
    case "pause-feeder": return {type: "pause-feeder", value: choice.offer};
    case "withdraw-feeder-pause": return {type: "withdraw-feeder-pause"};
    case "cancel-build": return {type: "cancel", value: choice.id};
    case "withdraw-booking": return {type: "withdraw"};
    case "withdraw-co-invest": return {type: "withdraw-co-invest"};
    default: return null;
  }
}

function corridorPairedOperatingChoices(mode, choice, options) {
  if (mode === "assessment" && choice.type !== "current") {
    const slot = corridorOperatingSlot(choice);
    return options.filter(option => option.type !== "current" && corridorOperatingSlot(option) !== slot);
  }
  const build = choice.type === "build" && ["closing", "orders"].includes(mode);
  const joint = mode === "orders" && choice.type === "joint";
  return build || joint ? options.filter(corridorPlanOperation) : [];
}

function corridorBookingAdjustmentOptions(scenario, run) {
  const active = corridorAdjustableBooking(scenario, run);
  if (!active) return [];
  const due = corridorYear(run);
  const options = [{key: "current", type: "current", due}];
  const staged = run.draft.bookingAdjustment;
  if (staged) options.push({key: "withdraw-booking-adjustment", type: "withdraw-booking-adjustment", due});
  for (let lots = 1; lots <= active.lots; lots++) {
    for (const contribution of corridorBookingAdjustmentPrices(active, lots)) {
      if (staged?.lots === lots && staged.contribution === contribution) continue;
      options.push({key: `adjust/${lots}/${contribution}`, type: "adjust-booking",
        offer: {id: active.id, lots, contribution}, due});
    }
  }
  return options;
}

function corridorFeederPauseOptions(scenario, run) {
  const due = corridorYear(run);
  const staged = run.draft.feederPause;
  const choices = staged ? [{key: "withdraw-feeder-pause", type: "withdraw-feeder-pause", due}] : [];
  for (const [id, link] of Object.entries(scenario.cooperation?.connections ?? {})) {
    if (corridorFeederPauseReason(scenario, run, id)) continue;
    for (const contribution of link.pauseFees) {
      if (staged?.id === id && staged.contribution === contribution) continue;
      choices.push({key: `pause-feeder/${id}/${contribution}`, type: "pause-feeder", offer: {id, contribution}, due});
    }
  }
  return choices.length ? [{key: "current", type: "current", due}, ...choices] : [];
}

function corridorAssessmentFreightWorks(scenario, run, last) {
  if (run.draft.project) return [];
  const {cargo} = scenario.dispatch[run.side];
  const routes = Object.values(scenario.routes).filter(route => route.cargo === cargo &&
    corridorProjectRulesInclude(scenario, run.projectRules, route.since));
  const limits = new Set(routes.flatMap(route => corridorRouteLimits(scenario, route)));
  const rates = new Set(routes.flatMap(route => route.rates));
  const year = corridorYear(run);
  const choices = [];
  for (const id of Object.keys(scenario.projects)) {
    if (corridorProjectReason(run, run.side, id, scenario)) continue;
    const opens = corridorProjectYear(scenario, {id, year});
    if (opens > last) continue;
    const project = corridorProject(scenario, id, run);
    const capacity = [...Object.keys(project.limits ?? {}), ...Object.keys(project.relief ?? {})];
    if (capacity.some(limit => limits.has(limit)) || Object.keys(project.rates ?? {}).some(rate => rates.has(rate))) {
      choices.push({key: "build/" + id, type: "build", id, opens, due: opens});
    }
  }
  return choices;
}

function corridorPlanOptions(scenario, run, mode) {
  if (mode === "closing" && !corridorClosingWindow(scenario, run)) return [];
  const year = corridorYear(run);
  if (mode === "cash") return year <= scenario.years ? corridorCashPlanOptions(scenario, run, year) : [];
  if (mode === "project-operations") {
    const change = corridorExpansionOperationOption(scenario, run, year);
    return change ? [{key: "current", type: "current", id: change.id, due: year}, change] : [];
  }
  if (mode === "booking-adjustment") return corridorBookingAdjustmentOptions(scenario, run);
  if (mode === "feeder-operations") return corridorFeederPauseOptions(scenario, run);
  if (mode === "expansion") return corridorExpansionPlanOptions(scenario, run);
  if (mode === "freight-schedule") {
    const last = corridorDispatchScheduleYears(scenario, run).at(-1);
    return last ? [{key: "current", type: "current", due: year}, {key: "schedule-dispatch", type: "schedule-dispatch", due: year},
      ...corridorAssessmentFreightWorks(scenario, run, last)] : [];
  }
  const nextMarket = mode === "market-preparation" ? corridorUpcomingMarket(scenario, run) : null;
  if (mode === "market-preparation" && !nextMarket) return [];
  const buildDue = run.draft.project ? corridorProjectYear(scenario, {id: run.draft.project, year}) : year;
  const jointDue = run.draft.joint ? corridorJointOpening(scenario, {...run.draft.joint, year}) : year;
  const constructionDue = Math.max(buildDue, jointDue);
  const options = [{key: "current", type: "current", due: constructionDue}];
  if (["power", "power-preparation"].includes(mode)) {
    const checks = mode === "power-preparation" ? corridorPowerPreparationYears(scenario, run) : null;
    return scenario.power ? corridorPowerPlanOptions(scenario, run, options[0], checks) : [];
  }
  if (mode === "hazard") {
    const incident = corridorHazardYear(scenario, run, year);
    if (!incident) return [];
    if (year < incident.onset) {
      const plans = corridorHazardWarningPlans(scenario, run, incident);
      return plans.length ? options.concat(plans) : [];
    }
    const site = scenario.naturalHazards[incident.rules].sites[incident.id];
    if (scenario.nodes[site.node].owner !== run.side) {
      const supply = corridorHazardSupplyOptions(scenario, run, corridorResolve(run, scenario));
      return supply.length ? options.concat(supply) : [];
    }
    const id = site.repair;
    if (!corridorProjectReason(run, run.side, id, scenario)) {
      const opens = corridorProjectYear(scenario, {id, year});
      options.push({key: "build/" + id, type: "build", id, opens, due: opens});
    }
    if (site.fallback && year >= incident.onset && year < incident.recovery) {
      const dispatch = run.draft.dispatch === site.fallback ? "auto" : site.fallback;
      options.push({key: "dispatch/" + dispatch, type: "dispatch", id: dispatch, due: year});
    }
    const {warehouse} = site;
    if (warehouse && year >= incident.onset && year < incident.recovery) {
      const available = run.history.at(-1)?.flow.stock[warehouse]?.closing ?? 0;
      const draw = corridorStockDrawOption(run, warehouse, available);
      if (draw) {
        options.push(draw);
        if (!run.draft.stockDraw?.[warehouse]) options.push({key: `stock/${warehouse}/draw`, type: "stock",
          stock: {warehouse, choice: "draw"}, due: year});
      }
    }
    return options.concat(corridorHazardAidOptions(scenario, run));
  }
  const preparation = mode === "preparation";
  const assessment = preparation ? corridorUpcomingAssessment(scenario, run) : null;
  if (preparation && !assessment) return [];
  if (mode === "assessment") {
    if (!scenario.strategy?.checkYears.includes(year)) return [];
    const power = run.powerPlan ?? scenario.power?.grids[run.side]?.plan;
    const operations = corridorOperatingOptions(scenario, run, year).filter(({type, id}) =>
      id !== (type === "dispatch" ? run.draft.dispatch ?? "auto" : power));
    const policies = corridorStrategyOptions(scenario, run).filter(({type}) =>
      type === "clear-policy" || (type === "policy" && !run.draft.policy));
    return [{...options[0], due: year}, ...operations, ...policies.map((choice) => ({...choice, due: year}))];
  }
  if (mode === "strategy") {
    const researchDue = run.draft.technology ? corridorResearchEnd(scenario, {id: run.draft.technology, year}) : year;
    options[0].due = Math.max(constructionDue, researchDue);
    return options.concat(corridorStrategyOptions(scenario, run).map((choice) => {
      const keepsResearch = choice.type === "policy" || choice.type === "clear-policy";
      return {...choice, due: Math.max(choice.opens, keepsResearch ? options[0].due : constructionDue)};
    }));
  }
  const clearedBuild = {...run, draft: {...run.draft, project: null}};
  for (const id of Object.keys(scenario.projects)) {
    if (!corridorProjectReason(clearedBuild, run.side, id, scenario)) {
      const opens = corridorProjectYear(scenario, {id, year});
      if (preparation && (opens > assessment || id === run.draft.project)) continue;
      options.push({key: "build/" + id, type: "build", id, opens, due: Math.max(jointDue, opens),
        ...(preparation ? {startBy: assessment - (opens - year)} : {})});
    }
  }
  if (preparation) return options;
  for (const [id, project] of Object.entries(scenario.cooperation?.projects ?? {})) {
    if (!project.partners.includes(run.side)) continue;
    const renewal = corridorSupplyRenewal(scenario, run, id, year);
    for (const contribution of (renewal ?? project).shares) {
      const offer = {id, contribution, ...(renewal ? {renewal: true} : {})};
      if (corridorJointReason(scenario, run, year, offer)) continue;
      const opens = corridorJointOpening(scenario, {id, year});
      options.push({key: `joint/${id}/${contribution}`, type: "joint", id, offer, opens, due: Math.max(buildDue, opens)});
    }
  }
  const operations = corridorMarketPlanOptions(scenario, run, options[0].due, mode === "stock");
  options.push(...operations.map(option => mode === "local" && ["draw", "standby"].includes(option.stock?.choice)
    ? {...option, due: options[0].due} : option));
  if (nextMarket) return corridorMarketPreparationChoices(scenario, run, options, nextMarket.first);
  if (mode === "orders") return corridorOrderResponseOptions(scenario, run, options);
  if (mode === "transit-response") return corridorTransitResponseOptions(scenario, run, options);
  if (mode === "closing") return corridorClosingOptions(scenario, run, options, year);
  return options;
}

function* corridorPlanBranch(scenario, run, choice, through, mode) {
  // A separate command list avoids collisions with saved command IDs.
  let trial = {...run, commands: []};
  if (run.hazardRules && !run.hazardForecastSchedule) trial.hazardForecastYear = corridorYear(run);
  const advance = (type, value, offer) => {
    const command = corridorCommand(trial, "preview-" + trial.revision, type, value, offer);
    trial = applyCorridorCommand(trial, command, scenario).game;
    return Boolean(trial);
  };
  const directOperations = mode === "cash" || mode === "assessment";
  if (directOperations) {
    for (const option of [choice, choice.pairedOperation]) {
      if (!option || option.type === "current") continue;
      const {type, value} = corridorPlanCommand(option);
      if (!advance(type, value)) return null;
    }
  } else if (choice.type === "build") {
    trial = {...trial, draft: {...trial.draft, project: null}};
    if (!advance("order", choice.id)) return null;
  } else if (choice.type === "joint" || choice.type === "feeder-package") {
    trial = {...trial, draft: {...trial.draft, joint: null}};
    if (!advance(corridorJointProposalType(choice.offer), choice.offer)) return null;
    if (choice.bookingOffer && !advance("request", null, choice.bookingOffer)) return null;
    if (mode === "supply" && choice.offer.renewal && (run.hazardForecastYear ?? corridorYear(run)) === trial.hazardForecastYear) {
      // The quote already used this year's plans and the same set of disclosed events.
      const projections = corridorRenewalProjections.get(run);
      if (projections?.scenario === scenario) corridorRenewalProjections.set(trial, projections);
    }
  } else if (choice.type === "ordinary-freight" || choice.type === "booking") {
    if (trial.draft.booking && !advance("withdraw")) return null;
    if (choice.type === "booking" && !advance("request", null, choice.offer)) return null;
  } else if (choice.type === "hazard-booking") {
    if (choice.hardening && !advance("order", choice.hardening)) return null;
    if (!advance("request", null, choice.offer)) return null;
  } else if (choice.type === "research" || choice.type === "policy") {
    const slot = choice.type === "research" ? "technology" : "policy";
    trial = {...trial, draft: {...trial.draft, [slot]: null}};
    if (!advance(choice.type, choice.id)) return null;
  } else if (choice.type === "cancel-research" || choice.type === "clear-policy") {
    if (!advance(choice.type)) return null;
  }
  const operation = directOperations ? null : corridorPlanOperation(choice.pairedOperation ?? choice);
  if (operation && !advance(operation.type, operation.value)) return null;
  const first = corridorYear(run);
  const studies = corridorPathStudies(scenario, choice.pathResearch);
  let pathResearchBlock;
  let followups;
  let phaseTwoReason;
  let bookingPlanReason;
  while (trial.completedYears < through) {
    const year = corridorYear(trial);
    if (choice.followup?.year === year && !advance("order", choice.followup.id)) return null;
    if (choice.bookingPlan?.year === year) {
      const {offer} = choice.bookingPlan;
      bookingPlanReason = corridorNetworkOfferReason(scenario, trial, year, offer);
      if (!bookingPlanReason && !advance("request", null, offer)) return null;
    }
    if (choice.phaseTwo?.year === year) {
      phaseTwoReason = corridorProjectReason(trial, run.side, choice.phaseTwo.id, scenario);
      if (!phaseTwoReason && !advance("order", choice.phaseTwo.id)) return null;
    }
    const nextStudy = studies.find(id => trial.draft.technology !== id &&
      !trial.research.some(order => order.owner === run.side && order.id === id));
    if (nextStudy) {
      const reason = corridorResearchReason(scenario, trial, run.side, nextStudy);
      if (!reason && !advance("research", nextStudy)) return null;
      // Keep the constraint in the last eligible year once the research deadline passes.
      if (reason !== "late" || !pathResearchBlock || pathResearchBlock.reason === "locked") {
        pathResearchBlock = reason ? {id: nextStudy, year, reason} : null;
      }
    }
    if (choice.assessmentDispatch?.year === year && !advance("dispatch", choice.assessmentDispatch.id)) return null;
    if (choice.stockUse?.year === year) {
      const {warehouse} = choice.stockUse;
      const available = trial.history.at(-1)?.flow.stock[warehouse]?.closing ?? 0;
      if (available > 0 && !trial.draft.stockDraw?.[warehouse] &&
          !advance("stock", {warehouse, choice: "draw-this-year"})) return null;
    }
    if (!advance("advance")) return null;
    if (choice.type === "build" && trial.completedYears === first) {
      if (mode === "freight-schedule") {
        followups = corridorAssessmentFreightWorks(scenario, trial, scenario.strategy.checkYears.at(-1)).map(({id}) => id);
        if (choice.followup && !followups.includes(choice.followup.id)) return null;
      } else if (["local", "closing"].includes(mode)) {
        followups = Object.keys(scenario.projects).filter((id) => !corridorProjectReason(trial, run.side, id, scenario));
      }
    }
    yield;
  }
  const branch = {choice, reports: trial.history.slice(run.completedYears), ...(followups ? {followups} : {}),
    ...(phaseTwoReason ? {phaseTwoReason} : {}), ...(pathResearchBlock ? {pathResearchBlock} : {}),
    ...(bookingPlanReason ? {bookingPlanReason} : {})};
  if (["strategy", "paths", "power-preparation", "closing", "expansion", "booking-adjustment", "freight-schedule", "orders"].includes(mode) &&
      corridorFinished(trial, scenario)) {
    branch.outcome = corridorOutcome(trial, scenario);
  }
  return branch;
}

function* corridorBuildReviewForecast(scenario, run, {product, keys}) {
  if (!scenario.strategy || corridorFinished(run, scenario)) return null;
  const cargo = scenario.freight?.[product];
  if (product && (cargo?.owner !== run.side || cargo.buyer)) return null;
  const choices = corridorPlanOptions(scenario, run, "local").filter(({key, type}) =>
    type === "current" || (type === "build" && keys.includes(key)));
  if (choices.length < 3) return null;
  const first = corridorYear(run);
  const last = Math.max(...choices.map(({due}) => due));
  const volume = report => cargo ? report.flow.shipments[product].delivered : corridorLongMeasure(scenario.strategy, run.side, "trade", report);
  const rows = [];
  for (const choice of choices) {
    const branch = yield* corridorPlanBranch(scenario, run, choice, last, "local");
    if (!branch) return null;
    rows.push({key: choice.key, id: choice.id, opens: choice.opens,
      lots: corridorTotal(branch.reports, volume), funds: branch.reports.at(-1).closing[run.side]});
  }
  return {first, last, rows};
}

function* corridorCashReviewForecast(scenario, run) {
  const first = corridorYear(run);
  if (!scenario.strategy || first > scenario.years) return null;
  const {side} = run;
  const rows = [];
  for (const choice of corridorCashPlanOptions(scenario, run, first)) {
    const preview = yield* corridorPlanBranch(scenario, run, choice, first, "cash");
    if (!preview) continue;
    const [report] = preview.reports;
    rows.push({key: choice.key, cash: corridorCashPosition(report, side).available,
      lots: corridorLongMeasure(scenario.strategy, side, "trade", report)});
  }
  return rows[0]?.key === "current" ? {first, rows} : null;
}

function* corridorLandfallForecast(scenario, run) {
  const year = corridorYear(run);
  const incident = corridorHazardYear(scenario, run, year);
  if (!incident || year >= incident.onset) return null;
  const preview = yield* corridorPlanBranch(scenario, run, {type: "current"}, incident.onset, "hazard");
  return preview?.reports.at(-1) ?? null;
}

function corridorHazardTestRun(scenario, run, {id, known, onset}) {
  const rules = run.hazardRules;
  const site = scenario.naturalHazards[rules].sites[id];
  const incident = {rules, id, onset, recovery: onset + site.disruption.length};
  // Only the forecast receives this calendar. It retains alerts already revealed in the campaign.
  return {...run, hazardForecastSchedule: [...known, incident]};
}

function* corridorProtectionTestForecast(scenario, run, siteId) {
  const test = corridorProtectionTestCase(scenario, run, siteId);
  if (!test) return null;
  const {hardening, buildYear, onset} = test;
  const draft = run.draft.project === hardening ? {...run.draft, project: null} : run.draft;
  const trial = {...corridorHazardTestRun(scenario, run, test), draft};
  const retrofit = {type: "current", followup: {id: hardening, year: buildYear}};
  const protectedPlan = yield* corridorPlanBranch(scenario, trial, retrofit, onset, "hazard");
  if (!protectedPlan) return null;
  const currentPlan = yield* corridorPlanBranch(scenario, trial, {type: "current"}, onset, "hazard");
  if (!currentPlan) return null;
  return {unprotected: currentPlan.reports.at(-1), protected: protectedPlan.reports.at(-1)};
}

function* corridorHazardExposureTestForecast(scenario, run, siteId) {
  const test = corridorHazardExposureTestCase(scenario, run, siteId);
  if (!test) return null;
  const {onset} = test;
  const trial = corridorHazardTestRun(scenario, run, test);
  const baseline = yield* corridorPlanBranch(scenario, {...run, hazardForecastSchedule: test.known},
    {type: "current"}, onset, "hazard");
  const affected = yield* corridorPlanBranch(scenario, trial, {type: "current"}, onset, "hazard");
  if (!baseline || !affected) return null;
  const normal = baseline.reports.at(-1);
  const impact = affected.reports.at(-1);
  const reserves = [];
  for (const [warehouse] of corridorHazardExposureWarehouses(scenario, run, normal, impact)) {
    const current = impact.flow.stock[warehouse].mode;
    const mode = current === "fill" ? "fill" : "buffer";
    const type = current === mode ? "current" : "stock";
    const supplied = yield* corridorPlanBranch(scenario, trial,
      {type, stock: {warehouse, choice: mode}, stockUse: {warehouse, year: onset}}, onset, "hazard");
    if (!supplied) continue;
    const figures = (reports) => {
      const report = reports.at(-1);
      const {opening, drawn} = report.flow.stock[warehouse];
      return {opening, drawn, delivered: corridorLongMeasure(scenario.strategy, run.side, "trade", report), cash: report.closing[run.side],
        spend: corridorTotal(reports, ({flow}) => flow.stock[warehouse].spend)};
    };
    const after = supplied.reports.at(-1);
    const downstream = Object.entries(scenario.freight).flatMap(([id, {owner, buyer}]) => {
      if (owner !== run.side || !buyer) return [];
      const a = impact.flow.shipments[id].delivered;
      const b = after.flow.shipments[id].delivered;
      return a === b ? [] : [{id, a, b}];
    });
    reserves.push({warehouse, mode, a: figures(affected.reports), b: figures(supplied.reports), downstream});
  }
  return {baseline: normal, affected: impact, reserves};
}

function* corridorBookingReviewForecast(scenario, run, offer, expansionOffer, retained) {
  const bookingReview = corridorBookingReviewWindow(scenario, run, offer);
  if (!bookingReview) return null;
  const {first} = bookingReview;
  const ordinary = {key: "ordinary-freight", type: "ordinary-freight"};
  const booked = {key: "booking", type: "booking", offer};
  let options = [ordinary, booked];
  let feederChoice;
  if (expansionOffer) {
    const checked = corridorFeederExpansionOffer(scenario, run, offer, expansionOffer);
    if (!checked || checked.id !== expansionOffer.id) return null;
    const expansion = {key: "feeder-expansion", type: "joint", id: checked.id, offer: checked};
    const both = {...expansion, key: "feeder-package", type: "feeder-package", bookingOffer: offer};
    const connection = scenario.agreements[offer.id].connection;
    const opens = corridorJointOpening(scenario, {id: checked.id, year: first});
    const through = Math.min(scenario.years, opens + scenario.cooperation.horizon - 1);
    bookingReview.last = Math.max(bookingReview.last, through);
    const {interval} = scenario.contractMarkets;
    if (bookingReview.years.length) {
      for (let year = bookingReview.years.at(-1) + interval; year <= bookingReview.last; year += interval) {
        bookingReview.years.push(year);
      }
    }
    options = [booked, expansion, ordinary, both];
    feederChoice = {connection, opens, limit: scenario.cooperation.connections[connection].limit};
  }
  const {last} = bookingReview;
  const mode = bookingReview.ending ? "closing" : undefined;
  const branches = {};
  const matchingWindow = feederChoice && retained?.first === first && retained.last === last &&
    retained.ending === bookingReview.ending;
  for (const option of options) {
    if (matchingWindow && retained.options.some(previous => JSON.stringify(previous) === JSON.stringify(option))) continue;
    const branch = yield* corridorPlanBranch(scenario, run, option, last, mode);
    if (!branch) return null;
    branches[option.key] = branch;
  }
  return {options, first, last, opening: first + 1, extendedLast: last, a: branches[options[0].key], b: branches[options[1].key], bookingReview,
    ...(feederChoice ? {feederChoice, feederPlans: branches} : {})};
}

function corridorPathExpansionDates(scenario, side, choice) {
  const path = scenario.developmentPaths?.[side]?.find(({projects}) => choice.type === "build" && projects[0] === choice.id);
  return path ? corridorExpansionDates(scenario, path.projects[1], choice.opens) : null;
}

const corridorCanSchedulePathExpansion = (dates, year) => year === undefined || year === null ||
  Boolean(dates && Number.isInteger(year) && year >= dates.firstStart && year <= dates.lastStart);

function corridorPathExpansionOrder(scenario, {id, firstStart}, year = firstStart) {
  return year === null ? null : {id, year, opens: corridorProjectYear(scenario, {id, year})};
}

const corridorPathSpecializations = (scenario) => Object.keys(scenario.strategy?.technologies ?? {})
  .filter(id => scenario.strategy.technologies[id].specialization);

function corridorSupplyComparison(scenario, left, right) {
  const b = right?.type === "joint" && scenario.cooperation.projects[right.id].qualification;
  if (!b || !left) return null;
  const a = left.type === "joint" && scenario.cooperation.projects[left.id].qualification;
  if (left.type !== "current" && (!a || a.product !== b.product || left.id === right.id)) return null;
  const last = Math.min(scenario.years, Math.max(right.opens + b.term - 1, a ? left.opens + a.term - 1 : 0));
  return {product: b.product, supplier: b.supplier, last,
    ...(right.offer.renewal ? {renewal: true} : {}),
    ...(a ? {otherSupplier: a.supplier, firstService: Math.min(left.opens, right.opens)} : {})};
}

function* corridorPlanForecast(scenario, run, leftKey, rightKey, extended, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through) {
  if (corridorFinished(run, scenario) || (mode === "strategy" && !scenario.strategy)) return null;
  const options = corridorPlanOptions(scenario, run, mode);
  let left = options.find(({key}) => key === leftKey);
  let right = options.find(({key}) => key === rightKey);
  if (!left || !right) return null;
  if (["cash", "expansion", "market-preparation", "project-operations", "feeder-operations", "transit-response"].includes(mode) && left.key !== "current") return null;
  const first = corridorYear(run);
  const assessment = mode === "preparation" ? corridorUpcomingAssessment(scenario, run) : null;
  const powerPreparation = mode === "power-preparation" ? corridorPowerPreparationYears(scenario, run) : null;
  const marketPreparation = mode === "market-preparation" ? corridorUpcomingMarket(scenario, run) : null;
  const orderWindow = mode === "orders" ? corridorOrderReviewWindow(scenario, run.side, first) : null;
  const transitResponse = mode === "transit-response" ? corridorTransitResponseWindow(scenario, run) : null;
  const freightSchedule = mode === "freight-schedule" ? corridorDispatchSchedule(scenario, run) : null;
  const closing = mode === "closing";
  const cashFollowups = mode === "cash" && right.type !== "current" ? corridorCashFollowups(scenario, run, right, first) : [];
  if (pairedOperation) {
    const pairable = mode === "cash" ? cashFollowups : corridorPairedOperatingChoices(mode, right, options);
    const operation = pairable.find(({key}) => key === pairedOperation);
    if (!operation) return null;
    right = {...right, pairedOperation: operation};
  }
  if (freightSchedule) {
    if (left.type !== "current" || !["schedule-dispatch", "build"].includes(right.type)) return null;
    const dispatch = {type: "schedule-dispatch", schedule: assessmentDispatch ?? freightSchedule};
    right = right.type === "build" ? {...right, pairedOperation: dispatch} : {...right, ...dispatch};
  } else if (assessmentDispatch && (!assessment || !Object.hasOwn(corridorDispatchOptions(scenario, run) ?? {}, assessmentDispatch))) return null;
  if (assessment && assessmentDispatch) {
    const applyDispatch = (option) => ({...option, assessmentDispatch: {id: assessmentDispatch, year: assessment}});
    const sameOption = left === right;
    left = applyDispatch(left);
    right = sameOption ? left : applyDispatch(right);
  }
  const supply = mode === "supply" && corridorSupplyComparison(scenario, left, right);
  if (mode === "supply" && (!supply || run.draft.joint)) return null;
  const {project, booking} = typeof followup === "string" ? {project: followup} : followup ?? {};
  if (followup && !project && !booking) return null;
  if (project) {
    if (!["local", "closing", "freight-schedule"].includes(mode) || right.type !== "build" || !Object.hasOwn(scenario.projects, project)) return null;
    const year = first + 1;
    const opens = corridorProjectYear(scenario, {id: project, year});
    if (opens > scenario.years) return null;
    right = {...right, followup: {id: project, year, opens}, due: Math.max(right.due, opens)};
  }
  if (booking) {
    const plan = closing && right.type === "build" && corridorBuildBookingPlan(scenario, run, right.id, booking);
    if (!plan) return null;
    right = {...right, bookingPlan: plan};
  }
  const planA = pathPlans?.a;
  const planB = pathPlans?.b;
  if (pathPlans && (mode !== "paths" || [planA?.research, planB?.research].some(id =>
    id && !corridorPathSpecializations(scenario).includes(id)))) return null;
  const datesA = mode === "paths" ? corridorPathExpansionDates(scenario, run.side, left) : null;
  const datesB = datesA ? corridorPathExpansionDates(scenario, run.side, right) : null;
  let pathPhases;
  if (datesA && datesB) {
    if (!corridorCanSchedulePathExpansion(datesA, planA?.phaseTwoYear) || !corridorCanSchedulePathExpansion(datesB, planB?.phaseTwoYear)) return null;
    const a = corridorPathExpansionOrder(scenario, datesA, planA?.phaseTwoYear);
    const b = corridorPathExpansionOrder(scenario, datesB, planB?.phaseTwoYear);
    pathPhases = {a, b, dates: {a: datesA, b: datesB}, extended};
    if (extended) {
      const samePlan = left === right && a?.year === b?.year && planA?.research === planB?.research;
      const withPath = (choice, phaseTwo, plan) => ({...choice, phaseTwo, ...(plan?.research ? {pathResearch: plan.research} : {})});
      left = withPath(left, a, planA);
      right = samePlan ? left : withPath(right, b, planB);
    }
  }
  const incident = mode === "hazard" ? corridorHazardYear(scenario, run, first) : null;
  const opening = orderWindow?.last ?? (incident ? Math.max(first, incident.onset) : assessment || powerPreparation || marketPreparation || closing || transitResponse
    ? first : Math.min(Math.max(left.due, right.due), scenario.years));
  const orderThrough = orderWindow?.serviceEnd;
  const nextMarket = scenario.marketCycles?.starts.find((year) => year > first) ?? first;
  const operations = ["project-operations", "feeder-operations"].includes(mode);
  const extendedLast = transitResponse?.last ?? (mode === "cash" || operations ? Math.min(first + 1, scenario.years)
    : marketPreparation ? Math.min(marketPreparation.first + 1, scenario.years)
    : incident?.recovery ?? assessment ?? orderThrough ?? (mode === "assessment" ? first
      : ["strategy", "closing", "expansion", "booking-adjustment", "freight-schedule"].includes(mode) || powerPreparation || pathPhases || supply ? scenario.years
        : Math.min(Math.max(opening + 3, nextMarket), scenario.years)));
  const requestedLast = ["local", "cash"].includes(mode) && Number.isInteger(through) && through >= opening && through <= scenario.years
    ? through : transitResponse?.last ?? orderThrough ?? opening;
  const last = extended || operations || booking ? Math.max(extendedLast, requestedLast)
    : supply?.renewal || supply?.otherSupplier ? supply.last : requestedLast;
  const a = yield* corridorPlanBranch(scenario, run, left, last, mode);
  const unchangedSchedule = freightSchedule && right.type === "schedule-dispatch" &&
    JSON.stringify(freightSchedule) === JSON.stringify(right.schedule);
  const b = left === right ? a : a && unchangedSchedule ? {...a, choice: right} : yield* corridorPlanBranch(scenario, run, right, last, mode);
  return a && b ? {options, first, last, opening, extendedLast: Math.max(extendedLast, last), a, b,
    ...(mode === "cash" ? {cashFollowups} : {}),
    ...(assessment ? {preparation: {year: assessment}} : {}),
    ...(marketPreparation ? {marketPreparation} : {}),
    ...(transitResponse ? {transitResponse} : {}),
    ...(orderWindow ? {orderWindow} : {}),
    ...(powerPreparation ? {powerPreparation} : {}),
    ...(freightSchedule ? {freightSchedule} : {}),
    ...(pathPhases ? {pathPhases} : {}), ...(supply ? {supply} : {})} : null;
}

function finishCorridorForecast(forecast) {
  let step = forecast.next();
  while (!step.done) step = forecast.next();
  return step.value;
}

function corridorPathTurningYear({a, b}, measure) {
  let previousLead = 0;
  let widest = null;
  for (const [index, report] of a.reports.entries()) {
    const left = measure(report);
    const right = measure(b.reports[index]);
    const gap = right - left;
    if (gap === 0) continue;
    const lead = Math.sign(gap);
    const values = {year: report.year, a: left, b: right};
    if (previousLead && lead !== previousLead) return {...values, reason: "reversal"};
    if (!widest || Math.abs(gap) > Math.abs(widest.b - widest.a)) widest = {...values, reason: "gap"};
    previousLead = lead;
  }
  return widest;
}

function compareCorridorPlans(scenario, run, leftKey, rightKey, extended = false, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through) {
  return finishCorridorForecast(corridorPlanForecast(scenario, run, leftKey, rightKey, extended, mode, followup,
    assessmentDispatch, pairedOperation, pathPlans, through));
}

function corridorPlanDifferences(a, b) {
  const from = corridorFlowRoutes(a.flow);
  const to = corridorFlowRoutes(b.flow);
  const routes = Object.entries(to).map(([id, row]) => ({id, a: from[id]?.lots ?? 0, b: row.lots}))
    .filter((row) => row.a !== row.b)
    .sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a) || corridorTie(x.id, y.id));
  const capacities = Object.entries(b.flow.limits).map(([id, amount]) => ({id, a: a.flow.limits[id], b: amount,
    usedA: a.flow.used[id], usedB: b.flow.used[id]})).filter((row) => row.a !== row.b || row.usedA !== row.usedB);
  const budgets = Object.entries(b.closing).map(([id, points]) => ({id, a: a.closing[id], b: points}));
  return {routes, capacities, budgets};
}
