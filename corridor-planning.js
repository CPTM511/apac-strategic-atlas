function corridorPlanOptions(scenario, run, mode) {
  const year = corridorYear(run);
  const buildDue = run.draft.project ? corridorProjectYear(scenario, {id: run.draft.project, year}) : year;
  const jointDue = run.draft.joint ? corridorJointOpening(scenario, {...run.draft.joint, year}) : year;
  const constructionDue = Math.max(buildDue, jointDue);
  const options = [{key: "current", type: "current", due: constructionDue}];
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
      options.push({key: "build/" + id, type: "build", id, opens, due: Math.max(jointDue, opens)});
    }
  }
  for (const [id, project] of Object.entries(scenario.cooperation?.projects ?? {})) {
    if (!project.partners.includes(run.side)) continue;
    for (const contribution of project.shares) {
      const offer = {id, contribution};
      if (corridorJointReason(scenario, run, year, offer)) continue;
      const opens = corridorJointOpening(scenario, {id, year});
      options.push({key: `joint/${id}/${contribution}`, type: "joint", id, offer, opens, due: Math.max(buildDue, opens)});
    }
  }
  const dispatch = scenario.dispatch?.[run.side];
  if (dispatch) for (const id of ["auto", ...Object.keys(dispatch.options)]) {
    options.push({key: "dispatch/" + id, type: "dispatch", id, due: options[0].due});
  }
  if (scenario.industry?.compareSourcing) {
    for (const [product, recipe] of Object.entries(scenario.industry.recipes)) {
      if (scenario.freight[product].owner !== run.side) continue;
      for (const [input, ingredient] of corridorRecipeInputs(recipe)) {
        for (const choice of corridorSourcingChoices(ingredient)) {
          const source = {product, choice, ...(input === undefined ? {} : {input})};
          options.push({key: `source/${corridorSourceKey(source)}/${choice}`, type: "source", source, due: options[0].due});
        }
      }
    }
  }
  if (scenario.power?.grids[run.side]) {
    for (const id of Object.keys(corridorPowerPlans)) {
      options.push({key: "power/" + id, type: "power", id, due: options[0].due});
    }
  }
  for (const [warehouse, store] of Object.entries(scenario.warehouses ?? {})) {
    if (scenario.freight[store.product].owner !== run.side) continue;
    for (const choice of Object.keys(corridorStockModes)) {
      options.push({key: `stock/${warehouse}/${choice}`, type: "stock", stock: {warehouse, choice}, due: Math.max(year + 1, options[0].due)});
    }
  }
  return options;
}

function* corridorPlanBranch(scenario, run, choice, through, mode) {
  // A separate command list avoids collisions with saved command IDs.
  let trial = {...run, commands: []};
  const advance = (type, value, offer) => {
    const command = corridorCommand(trial, "preview-" + trial.revision, type, value, offer);
    trial = applyCorridorCommand(trial, command, scenario).game;
    return Boolean(trial);
  };
  if (choice.type === "build") {
    trial = {...trial, draft: {...trial.draft, project: null}};
    if (!advance("order", choice.id)) return null;
  } else if (choice.type === "joint") {
    trial = {...trial, draft: {...trial.draft, joint: null}};
    if (!advance("co-invest", choice.offer)) return null;
  } else if (choice.type === "ordinary-freight" || choice.type === "booking") {
    if (trial.draft.booking && !advance("withdraw")) return null;
    if (choice.type === "booking" && !advance("request", null, choice.offer)) return null;
  } else if (choice.type === "dispatch") {
    if (!advance("dispatch", choice.id)) return null;
  } else if (choice.type === "source") {
    if (!advance("source", choice.source)) return null;
  } else if (choice.type === "power") {
    if (!advance("power-plan", choice.id)) return null;
  } else if (choice.type === "stock") {
    if (!advance("stock", choice.stock)) return null;
  } else if (choice.type === "research" || choice.type === "policy") {
    const slot = choice.type === "research" ? "technology" : "policy";
    trial = {...trial, draft: {...trial.draft, [slot]: null}};
    if (!advance(choice.type, choice.id)) return null;
  } else if (choice.type === "cancel-research" || choice.type === "clear-policy") {
    if (!advance(choice.type)) return null;
  }
  const first = corridorYear(run);
  let followups;
  while (trial.completedYears < through) {
    if (choice.followup?.year === corridorYear(trial) && !advance("order", choice.followup.id)) return null;
    if (!advance("advance")) return null;
    if (mode === "local" && choice.type === "build" && trial.completedYears === first) {
      followups = Object.keys(scenario.projects).filter((id) => !corridorProjectReason(trial, run.side, id, scenario));
    }
    yield;
  }
  const branch = {choice, reports: trial.history.slice(run.completedYears), ...(followups ? {followups} : {})};
  if (mode === "strategy" && corridorFinished(trial, scenario)) branch.outcome = corridorOutcome(trial, scenario);
  return branch;
}

function* corridorBookingReviewForecast(scenario, run, offer, expansionOffer) {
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
    const connection = scenario.agreements[offer.id].connection;
    const opens = corridorJointOpening(scenario, {id: checked.id, year: first});
    const through = Math.min(scenario.years, opens + scenario.cooperation.horizon - 1);
    bookingReview.last = Math.max(bookingReview.last, through);
    const {interval} = scenario.contractMarkets;
    for (let year = bookingReview.years.at(-1) + interval; year <= bookingReview.last; year += interval) {
      bookingReview.years.push(year);
    }
    options = [booked, expansion];
    feederChoice = {connection, opens, limit: scenario.cooperation.connections[connection].limit};
  }
  const {last} = bookingReview;
  const a = yield* corridorPlanBranch(scenario, run, options[0], last);
  const b = yield* corridorPlanBranch(scenario, run, options[1], last);
  return a && b ? {options, first, last, opening: first + 1, extendedLast: last, a, b, bookingReview,
    ...(feederChoice ? {feederChoice} : {})} : null;
}

function* corridorPlanForecast(scenario, run, leftKey, rightKey, extended, mode, followup) {
  if (corridorFinished(run, scenario) || (mode === "strategy" && !scenario.strategy)) return null;
  const options = corridorPlanOptions(scenario, run, mode);
  const left = options.find(({key}) => key === leftKey);
  let right = options.find(({key}) => key === rightKey);
  if (!left || !right) return null;
  const first = corridorYear(run);
  if (followup) {
    if (mode !== "local" || right.type !== "build" || !Object.hasOwn(scenario.projects, followup)) return null;
    const year = first + 1;
    const opens = corridorProjectYear(scenario, {id: followup, year});
    if (opens > scenario.years) return null;
    right = {...right, followup: {id: followup, year, opens}, due: Math.max(right.due, opens)};
  }
  const opening = Math.min(Math.max(left.due, right.due), scenario.years);
  const nextMarket = scenario.marketCycles?.starts.find((year) => year > first) ?? first;
  const extendedLast = mode === "strategy" ? scenario.years : Math.min(Math.max(opening + 3, nextMarket), scenario.years);
  const last = extended ? extendedLast : opening;
  const a = yield* corridorPlanBranch(scenario, run, left, last, mode);
  const b = left === right ? a : yield* corridorPlanBranch(scenario, run, right, last, mode);
  return a && b ? {options, first, last, opening, extendedLast, a, b} : null;
}

function finishCorridorForecast(forecast) {
  let step = forecast.next();
  while (!step.done) step = forecast.next();
  return step.value;
}

function compareCorridorPlans(scenario, run, leftKey, rightKey, extended = false, mode, followup) {
  return finishCorridorForecast(corridorPlanForecast(scenario, run, leftKey, rightKey, extended, mode, followup));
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
