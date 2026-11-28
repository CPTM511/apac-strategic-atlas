const developmentVersions = Object.freeze({
  schemaVersion: 2,
  rulesetVersion: "annual-v1",
  scenarioVersion: "baseline-2024-v1",
  mapDataVersion: "natural-earth-5.1.2-v1",
});

function newDevelopment(regionId, runId, seed) {
  return {
    ...developmentVersions, regionId, runId, seed,
    revision: 0, completedYears: 0, projects: [], commands: [],
  };
}

function projectFinish(order) {
  return order.year + projectPlans[order.plan].years - 1;
}

const gameDone = (game) => game.completedYears >= developmentYears;
const gameYear = (game) => Math.min(game.completedYears + 1, developmentYears);
const roundIndex = (value) => Math.round(value * 10) / 10;

function developmentMetrics(region, orders, year) {
  const baseline = region.start;
  const event = year === 0 ? developmentEvents[0] : developmentEvents[year - 1];
  const added = {output: 0, jobs: 0, freight: 0, freightDemand: 0, power: 0, powerDemand: 0, live: 0};
  let upkeep = 0;
  for (const order of orders) {
    if (projectFinish(order) > year) continue;
    const plan = projectPlans[order.plan];
    for (const [metric, amount] of Object.entries(plan.effects)) added[metric] += amount;
    upkeep += plan.upkeep;
  }
  const freight = baseline.freight + added.freight;
  const freightDemand = Math.max(1, baseline.freightDemand + added.freightDemand + event.freight);
  const power = baseline.power + added.power;
  const powerDemand = Math.max(1, baseline.powerDemand + added.powerDemand + event.power);
  const availability = Math.min(1, freight / freightDemand, power / powerDemand);
  const potential = (baseline.output + added.output) * (1 + event.market * baseline.exposure / 100);
  const output = roundIndex(potential * availability);
  return {
    output, potential: roundIndex(potential),
    jobs: roundIndex((baseline.jobs + added.jobs) * (0.75 + 0.25 * availability)),
    freight, freightDemand, freightLoad: roundIndex(freightDemand / freight * 100),
    power, powerDemand, powerLoad: roundIndex(powerDemand / power * 100),
    live: roundIndex(baseline.live + added.live - (1 - availability) * 18),
    revenue: Math.max(0, baseline.revenue + Math.round((output - baseline.output) * 0.24)),
    upkeep,
  };
}

function developmentHistory(game) {
  const region = developmentRegions[game.regionId];
  let funds = region.start.budget;
  let previous = developmentMetrics(region, [], 0);
  const history = [];
  for (let year = 1; year <= game.completedYears; year++) {
    const metrics = developmentMetrics(region, game.projects, year);
    const booked = game.projects.filter((order) => order.year === year);
    const investment = booked.reduce((sum, order) => sum + projectPlans[order.plan].cost, 0);
    const completed = game.projects.filter((order) => projectFinish(order) === year);
    const endingBudget = funds - investment + metrics.revenue - metrics.upkeep;
    history.push({year, openingBudget: funds, investment, endingBudget, metrics, previous, completed});
    funds = endingBudget;
    previous = metrics;
  }
  return history;
}

function developmentState(game) {
  const region = developmentRegions[game.regionId];
  const history = developmentHistory(game);
  const latest = history.at(-1);
  const year = gameYear(game);
  const ordered = gameDone(game) ? [] : game.projects.filter((order) => order.year === year);
  const active = gameDone(game) ? [] : game.projects.filter((order) => projectFinish(order) >= year);
  const cost = ordered.reduce((sum, order) => sum + projectPlans[order.plan].cost, 0);
  return {
    year, history, latest, ordered, active,
    budget: (latest?.endingBudget ?? region.start.budget) - cost,
    metrics: latest?.metrics ?? developmentMetrics(region, [], 0),
    forecast: gameDone(game) ? latest.metrics : developmentMetrics(region, game.projects, year),
  };
}

function projectEligibility(game, siteId, planId, current = developmentState(game)) {
  const site = developmentRegions[game.regionId].sites.find((site) => site.id === siteId);
  if (!site?.plans.includes(planId)) return "unavailable";
  const plan = projectPlans[planId];
  if (gameDone(game)) return "ended";
  if (game.projects.some((order) => order.site === siteId && order.plan === planId)) return "duplicate";
  if (game.projects.filter((order) => order.site === siteId).length >= site.capacity) return "site-full";
  if (current.active.length >= constructionLimit) return "crew-full";
  if (current.year + plan.years - 1 > developmentYears) return "too-late";
  if (current.budget < plan.cost) return "budget";
  return null;
}

function editDevelopment(game, action, siteId, planId) {
  const year = gameYear(game);
  if (gameDone(game)) return {reason: "ended"};
  if (action === "build") {
    const reason = projectEligibility(game, siteId, planId);
    if (reason) return {reason};
    return {game: {...game, revision: game.revision + 1, projects: [...game.projects, {site: siteId, plan: planId, year}]}};
  }
  if (action === "cancel") {
    const projects = game.projects.filter((order) => order.site !== siteId || order.plan !== planId || order.year !== year);
    if (projects.length === game.projects.length) return {reason: "locked"};
    return {game: {...game, revision: game.revision + 1, projects}};
  }
  if (action === "advance") return {game: {...game, revision: game.revision + 1, completedYears: game.completedYears + 1}};
  return {reason: "unavailable"};
}

function applyDevelopmentCommand(game, input) {
  if (typeof input?.id !== "string" || !input.id) return {reason: "invalid-save"};
  const command = input.action === "advance" ? {id: input.id, action: input.action}
    : {id: input.id, action: input.action, site: input.site, plan: input.plan};
  const previous = game.commands.find(({id}) => id === command.id);
  if (previous) {
    if (previous.action !== command.action || previous.site !== command.site || previous.plan !== command.plan) {
      return {reason: "invalid-save"};
    }
    return {game, repeated: true};
  }
  const result = editDevelopment(game, command.action, command.site, command.plan);
  if (!result.game) return result;
  return {game: {...result.game, commands: [...game.commands, command]}};
}

function developmentRecord(game) {
  const {schemaVersion, rulesetVersion, scenarioVersion, mapDataVersion, regionId, runId, seed, commands} = game;
  return {schemaVersion, rulesetVersion, scenarioVersion, mapDataVersion, regionId, runId, seed, commands};
}

function restoreDevelopment(raw) {
  if (!raw || !Object.hasOwn(developmentRegions, raw.regionId) || typeof raw.runId !== "string" || !raw.runId) return null;
  if (raw.schema === 1) return migrateDevelopment(raw);
  if (!Object.entries(developmentVersions).every(([field, value]) => raw[field] === value)
    || !Number.isInteger(raw.seed) || raw.seed < 0 || raw.seed > 0xffffffff || !Array.isArray(raw.commands)) return null;
  let game = newDevelopment(raw.regionId, raw.runId, raw.seed);
  for (const command of raw.commands) {
    const result = applyDevelopmentCommand(game, command);
    if (!result.game || result.repeated) return null;
    game = result.game;
  }
  return game;
}

function migrateDevelopment(raw) {
  if (!Number.isInteger(raw.completedYears) || raw.completedYears < 0 || raw.completedYears > developmentYears
    || !Array.isArray(raw.projects)) return null;
  let game = newDevelopment(raw.regionId, raw.runId, 0);
  const lastYear = Math.min(raw.completedYears + 1, developmentYears);
  if (raw.projects.some((order) => !Number.isInteger(order?.year) || order.year < 1 || order.year > lastYear)) return null;
  for (let year = 1; year <= lastYear; year++) {
    for (const entry of raw.projects.filter((order) => order.year === year)) {
      const result = applyDevelopmentCommand(game, {id: `legacy-${game.revision}`, action: "build", site: entry.site, plan: entry.plan});
      if (!result.game) return null;
      game = result.game;
    }
    if (year <= raw.completedYears) game = applyDevelopmentCommand(game, {id: `legacy-${game.revision}`, action: "advance"}).game;
  }
  return game;
}

function developmentObjectives(region, metrics, budget) {
  return [
    {key: "output", value: metrics.output, target: region.goals.output, met: metrics.output >= region.goals.output},
    {key: "jobs", value: metrics.jobs, target: region.goals.jobs, met: metrics.jobs >= region.goals.jobs},
    {key: "live", value: metrics.live, target: region.goals.live, met: metrics.live >= region.goals.live},
    {key: "budget", value: budget, target: region.goals.budget, met: budget >= region.goals.budget},
    {key: "headroom", value: Math.max(metrics.freightLoad, metrics.powerLoad), target: 100, met: metrics.freightLoad <= 100 && metrics.powerLoad <= 100},
  ];
}
