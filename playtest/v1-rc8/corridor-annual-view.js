function corridorRouteTouchesRegion(scenario, route, side) {
  const {owner, buyer} = scenario.freight[route.cargo] ?? {};
  return owner === side || buyer === side || route.path.some((edge) => {
    const {from, to} = scenario.edges[edge];
    return scenario.nodes[from].owner === side || scenario.nodes[to].owner === side;
  });
}

function corridorAnnualChange(run, scenario, year) {
  if (scenario.id !== mainCorridorScenarioId || !run || year < 2) return null;
  const previous = run.history[year - 2];
  const current = run.history[year - 1];
  if (!previous || !current) return null;
  const oldRoutes = corridorFlowRoutes(previous.flow);
  const newRoutes = corridorFlowRoutes(current.flow);
  const hazardLimits = new Set([previous, current].flatMap(({hazard}) =>
    hazard && hazard.id === current.hazard?.id ? hazard.impact?.limits.map(({id}) => id) ?? [] : []));
  const changes = Object.entries(corridorRoutes(scenario)).flatMap(([id, route]) => {
    const earlier = oldRoutes[id];
    const later = newRoutes[id];
    const before = earlier?.lots ?? 0;
    const after = later?.lots ?? 0;
    if (before === after || !corridorRouteTouchesRegion(scenario, route, run.side)) return [];
    return [{id, before, after, blockers: later?.blockers ?? [], previousBlockers: earlier?.blockers ?? [],
      limits: [...new Set([...(earlier?.limits ?? []), ...(later?.limits ?? [])])]}];
  }).sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || corridorTie(a.id, b.id));
  return {previous, current, changes, hazardLimits};
}

function corridorAnnualCapacityStages({previous, current, hazardLimits}, route) {
  return route.limits.flatMap((id) => {
    const used = [previous.flow.used[id], current.flow.used[id]];
    const capacity = [previous.flow.limits[id], current.flow.limits[id]];
    if (![...used, ...capacity].every(Number.isFinite)) return [];
    const changed = Math.abs(capacity[1] - capacity[0]);
    const constrained = route.blockers.includes(id) || route.previousBlockers.includes(id);
    return [{id, used, capacity, changed, constrained, hazard: hazardLimits.has(id)}];
  }).sort((a, b) => Number(b.hazard) - Number(a.hazard) || b.changed - a.changed ||
    Number(b.constrained) - Number(a.constrained) || corridorTie(a.id, b.id));
}

function corridorAnnualHazardEntry(change, scenario) {
  if (!change?.hazardLimits.size) return null;
  const routes = corridorRoutes(scenario);
  for (const row of change.changes) {
    const stage = corridorAnnualCapacityStages(change, row).find(({id, hazard, changed}) => {
      if (!hazard || !changed) return false;
      const {facility, lines} = corridorRouteCapacityLocation(scenario, routes[row.id], id);
      return facility || lines.length;
    });
    if (stage) return {route: row.id, limit: stage.id};
  }
  return null;
}

function corridorAnnualCapacityText({used, capacity}) {
  return used.map((lots, index) => `${format(lots)}/${format(capacity[index])}`).join(" → ");
}

function corridorAnnualMap(change) {
  const {selection} = corridorView;
  const row = selection?.type === "corridor-route" && change.changes.find(({id}) => id === selection.id);
  const stage = row && selection.routeCapacity && corridorAnnualCapacityStages(change, row)
    .find(({id}) => id === selection.routeCapacity);
  const base = corridorMapState(change.current, {preview: true, layer: "flow",
    capacityStage: stage?.id, capacityColor: corridorCapacityMapColors.route,
    capacityLabel: stage && `${localized(activeCorridorScenario.limits[stage.id])} · ${corridorAnnualCapacityText(stage)}`});
  const deltas = new Map(change.changes.map(({id, before, after}) => [id, after - before]));
  const lines = base.lines.features.filter(({properties}) => properties.type === "corridor-route-capacity" || deltas.has(properties.id));
  return {...base, lines: corridorMapChangeLines(collection(lines), deltas)};
}

function corridorAnnualMapButton(change, compact = false) {
  if (!change?.changes.length) return "";
  const showing = corridorView.layer === "annual-change";
  const label = compact ? tr("货运图", "Map") : tr("变化地图", "Change map");
  const name = tr(`查看${corridorYearLabel(change.previous.year)}至${corridorYearLabel(change.current.year)}的货运变化`,
    `View freight changes from ${corridorYearLabel(change.previous.year)} to ${corridorYearLabel(change.current.year)}`);
  return `<button type="button" class="secondary" id="corridor-annual-map" data-corridor-action="annual-map"
    aria-pressed="${showing}"${showing ? "" : ` aria-label="${escape(name)}"`}>${showing ? corridorAnnualReturnLabel() : label}</button>`;
}

function corridorAnnualReturnLabel() {
  return corridorView.tab === "replay" ? tr("返回回放", "Back to replay") : tr("返回战报", "Back to report");
}

function corridorAnnualFigures({previous, current}) {
  const scenario = activeCorridorScenario;
  const {side} = corridorRun;
  const activity = [previous, current].map(report => corridorLongMeasure(scenario.strategy, side, "trade", report));
  return [
    {key: "activity", label: corridorLocalActivityLabel(scenario, side), value: `${format(activity[0])} → ${corridorBatches(activity[1])}`},
    {key: "budget", label: tr("期末资金", "Closing funds"), value: `${format(previous.closing[side])} → ${budgetPoints(current.closing[side])}`},
  ];
}

function corridorAnnualBrief(change) {
  return `<div class="corridor-settlement-brief" data-settled-year="${change.current.year}">
    ${corridorAnnualFigures(change).map(({key, label, value}) => `<div data-annual-${key}><span>${label}</span><strong>${value}</strong></div>`).join("")}
    ${corridorAnnualMapButton(change, true)}</div>`;
}

function corridorAnnualDock(change) {
  const {previous, current, changes} = change;
  const {selection, tab} = corridorView;
  const years = `${corridorYearLabel(previous.year)} → ${corridorYearLabel(current.year)}`;
  const row = selection?.type === "corridor-route" && changes.find(({id}) => id === selection.id);
  const route = row && tab === "report" && current.year === corridorRun.completedYears && corridorCurrentRoute(row.id);
  const [activity] = corridorAnnualFigures(change);
  const routeVolume = row && `${format(row.before)} → ${corridorBatches(row.after)}`;
  const title = tr("年度对照", "Year comparison");
  const next = route && corridorYearLabel(corridorYear(corridorRun));
  const routeName = row && localized(corridorRoutes(activeCorridorScenario)[row.id].label);
  return `${corridorDockOverview(years, routeVolume || activity.value, {review: "annual-change"})}
    <div class="dock-turn" id="corridor-turn-description"><strong>${title} · ${years}</strong></div>
    <div id="corridor-turn-metrics" class="dock-metrics" style="--corridor-metrics:1">
      <div class="dock-stat"><span>${routeName || activity.label}</span>
        <strong>${routeVolume || activity.value}</strong></div></div>
    ${route ? `<div class="corridor-opening-actions">
      <button class="secondary" type="button" data-corridor-action="annual-map" aria-label="${corridorAnnualReturnLabel()}">${tr("战报", "Report")}</button>
      <button class="primary" type="button" id="corridor-annual-route-now" data-corridor-action="route-current" data-corridor-id="${row.id}"
        aria-label="${escape(tr(`查看${next}的${routeName}`, `View ${routeName} in ${next}`))}">${tr(`${next}线路`, `${next} route`)}</button></div>`
      : `<button class="primary advance-button" type="button" data-corridor-action="annual-map">${corridorAnnualReturnLabel()}</button>`}`;
}

function corridorAnnualHazardButton(change) {
  if (corridorView.layer === "annual-change" || !corridorAnnualHazardEntry(change, activeCorridorScenario)) return "";
  return `<button type="button" class="secondary" data-corridor-action="annual-map" data-corridor-id="hazard">
    ${tr("对照上一年运力", "Compare with last year")}</button>`;
}

function corridorAnnualCapacityPanel(change, row) {
  const scenario = activeCorridorScenario;
  const routes = corridorRoutes(scenario);
  const stages = corridorAnnualCapacityStages(change, row);
  if (!stages.length) return "";
  const active = stages.find(({id}) => id === corridorView.selection.routeCapacity);
  const card = (stage) => {
    const {id, used, capacity, hazard} = stage;
    const {facility, lines} = corridorRouteCapacityLocation(scenario, routes[row.id], id);
    const details = `<span><strong>${localized(scenario.limits[id])}</strong>
      ${hazard ? `<small>${tr("受灾环节", "Disaster-affected stage")}</small>` : ""}</span>
      <span class="corridor-stage-volume">${corridorAnnualCapacityText(stage)}</span>`;
    const style = `class="corridor-stage" data-stage-tone="${capacity[1] === used[1] ? "full" : "open"}" data-annual-capacity="${id}"`;
    return facility || lines.length ? `<button type="button" ${style} data-corridor-action="route-capacity"
      data-corridor-id="${id}" aria-pressed="${active === stage}">${details}</button>` : `<div ${style}>${details}</div>`;
  };
  const visible = stages.slice(0, 3);
  const rest = stages.slice(3);
  const use = active && corridorCapacityUseComparison({before: change.previous.flow, after: change.current.flow}, active.id);
  const renderMeter = (year, index) => {
    const slot = index === 0 ? "before" : "after";
    const onRoute = use.routes.find(({id}) => id === row.id)?.[slot] ?? 0;
    const total = use.used[index];
    const limit = use.capacity[index];
    return `<div class="corridor-response-meter" data-annual-use-year="${year}">
      <span>${corridorYearLabel(year)} <b>${format(total)}/${format(limit)}</b></span>
      ${limit > 0 ? `<div class="corridor-stage-meter" aria-hidden="true">
        <i style="--part:${onRoute};--meter-color:${corridorCapacityMapColors.route}"></i>
        <i style="--part:${total - onRoute};--meter-color:${corridorCapacityMapColors.alternative}"></i>
        <i style="--part:${limit - total}"></i></div>` : ""}</div>`;
  };
  const users = use && [...use.routes].sort((a, b) => Number(b.id === row.id) - Number(a.id === row.id) ||
    Math.max(b.before, b.after) - Math.max(a.before, a.after) || corridorTie(a.id, b.id));
  const volume = (before, after) => `${format(before)} → ${format(after)}`;
  return `<div class="corridor-annual-capacity">
    <div class="section-bar"><h4>${tr("线路运力", "Route capacity")}</h4>
      <small class="fine">${tr("已用／上限（批）", "Used / limit (lots)")}</small></div>
    <div class="corridor-stage-list">${visible.map(card).join("")}</div>
    ${rest.length ? `<details class="corridor-details" ${rest.includes(active) ? "open" : ""}>
      <summary>${tr("其他环节", "Other stages")}</summary><div class="corridor-stage-list">${rest.map(card).join("")}</div></details>` : ""}
    ${use ? `<section class="corridor-stage-use" id="corridor-annual-capacity-detail"
        aria-labelledby="corridor-annual-stage-heading" data-annual-stage="${active.id}" tabindex="-1">
      <h4 id="corridor-annual-stage-heading">${localized(scenario.limits[active.id])}</h4>
      <div class="corridor-response-meters">${renderMeter(change.previous.year, 0)}${renderMeter(change.current.year, 1)}</div>
      ${users.map(({id, before, after}) => `<div class="corridor-limit" data-annual-capacity-user="${id}">
        <span>${localized(routes[id].label)}${id === row.id ? `<small>${tr("所选线路", "Selected route")}</small>` : ""}</span>
        <strong>${volume(before, after)}</strong></div>`).join("")}
      ${use.other.some(Boolean) ? `<div class="corridor-limit"><span>${tr("其他用途", "Other uses")}</span>
        <strong>${volume(...use.other)}</strong></div>` : ""}
      <div class="corridor-limit"><span>${tr("空余运力", "Spare capacity")}</span>
        <strong>${volume(...use.capacity.map((limit, index) => limit - use.used[index]))}</strong></div>
    </section>` : ""}</div>`;
}

function corridorAnnualPanel(change) {
  const {previous, current, changes} = change;
  const focused = corridorView.layer === "annual-change";
  const scenario = activeCorridorScenario;
  const date = `${corridorYearLabel(previous.year)} → ${corridorYearLabel(current.year)}`;
  const routes = corridorRoutes(scenario);
  const volume = ({before, after}) => `${format(before)} → ${corridorBatches(after)}`;
  const rows = focused ? changes.map((row) => {
    const route = routes[row.id];
    const selected = corridorView.selection?.type === "corridor-route" && corridorView.selection.id === row.id;
    const color = corridorMapChangeColors[row.after > row.before ? "up" : "down"];
    return `<button class="corridor-route-card" type="button" data-corridor-action="locate-route" data-corridor-id="${row.id}"
      aria-pressed="${selected}" style="--route-color:${color}"><span><strong>${localized(route.label)}</strong></span>
      <strong>${volume(row)}</strong></button>
      ${selected ? corridorAnnualCapacityPanel(change, row) : ""}`;
  }).join("") : "";
  return `<section class="corridor-annual" aria-labelledby="corridor-annual-heading">
    <div class="section-bar"><h3 id="corridor-annual-heading" tabindex="-1">${date}</h3>
      ${focused || corridorView.tab === "replay" ? corridorAnnualMapButton(change) : ""}</div>
    ${corridorAnnualFigures(change).map(({key, label, value}) =>
      `<div class="corridor-limit" data-annual-${key}><span>${label}</span><strong>${value}</strong></div>`).join("")}
    ${rows ? `<div class="corridor-route-list corridor-annual-routes">${rows}</div>` : ""}
  </section>`;
}

function toggleCorridorAnnualMap(source) {
  if (!["report", "replay"].includes(corridorView.tab)) return;
  const change = corridorAnnualChange(corridorRun, activeCorridorScenario, corridorView.year);
  if (!change?.changes.length) return;
  const showing = corridorView.layer !== "annual-change";
  const entry = source === "hazard" && corridorAnnualHazardEntry(change, activeCorridorScenario);
  corridorView.layer = showing ? "annual-change" : "flow";
  corridorView.selection = null;
  if (showing) {
    selectCorridorPlace({type: "corridor-route", id: entry?.route ?? change.changes[0].id}, !entry);
    if (entry) {
      focusCorridorAnnualCapacity(entry.limit);
      return;
    }
  } else renderCorridor({keepScroll: true});
  const target = $(showing ? "#corridor-annual-heading" : "#corridor-annual-map");
  target?.scrollIntoView({block: showing ? "start" : "nearest"});
  target?.focus({preventScroll: true});
}

function focusCorridorAnnualCapacity(id) {
  const scenario = activeCorridorScenario;
  const selection = corridorView.selection;
  if (selection?.type !== "corridor-route") return;
  const change = corridorAnnualChange(corridorRun, scenario, corridorView.year);
  const row = change?.changes.find((route) => route.id === selection.id);
  if (!row || !corridorAnnualCapacityStages(change, row).some((stage) => stage.id === id)) return;
  const location = corridorRouteCapacityLocation(scenario, corridorRoutes(scenario)[row.id], id);
  if (!location.facility && !location.lines.length) return;
  if (corridorView.tab === "replay") stopCorridorReplay();
  corridorView.selection = {...selection, routeCapacity: id};
  renderCorridor({keepScroll: true});
  $("#corridor-annual-change-overview")?.setAttribute("aria-expanded", "false");
  focusCorridorInspectorControl($("#corridor-annual-capacity-detail"));
  focusCorridorCapacityLocation(location);
}
