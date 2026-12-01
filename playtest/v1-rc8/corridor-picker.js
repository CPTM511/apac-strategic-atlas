function corridorPickerPoint(side) {
  const {strategy, regions, projects, nodes} = activeCorridorScenario;
  const hub = strategy.roles[side].node ?? projects[regions[side].first[0]].node;
  return nodes[hub].point;
}

function corridorPickerMapState() {
  if (corridorView.opening) return corridorOpeningMapState();
  const {id, regions, theaters, theaterMarkers} = activeCorridorScenario;
  const group = theaters[corridorView.theater];
  const pins = group ? group.regions.map((side) => ({id: side, label: regions[side].label,
    point: corridorPickerPoint(side), color: group.color}))
    : Object.entries(theaters).map(([key, {color, regions: sides}]) => {
      const {label, anchor} = theaterMarkers[key];
      return {id: key, label, point: corridorPickerPoint(anchor), color, count: sides.length};
    });
  return {scenarioId: id, regions: Object.keys(regions), pins, lines: collection([]), declutter: true,
    markerType: group ? "corridor-region" : "corridor-theater", selected: corridorView.pickedRegion};
}

function renderCorridorPickerLegend() {
  if (corridorView.opening) {
    const route = activeCorridorScenario.routes[corridorView.opening.route?.id];
    $("#corridor-layers").innerHTML = "";
    $("#legend").innerHTML = `<div class="legend-title">${route ? localized(route.label) : tr("开局对比", "Compare openings")}</div>`;
    return;
  }
  const theater = activeCorridorScenario.theaters[corridorView.theater];
  $("#corridor-layers").innerHTML = theater ? `<button type="button" class="secondary" data-corridor-action="pick-theater"
    data-corridor-id="overview">${tr("亚太全图", "APAC overview")}</button>` : "";
  $("#legend").innerHTML = `<div class="legend-title">${tr("经营开局", "Starting regions")}</div><div class="legend-list">
    <span class="legend-row">${theater ? localized(theater.label) : tr("数字表示可经营地区数", "Number of playable regions")}</span></div>`;
}

function corridorPickArea(id, side = null) {
  const {regions, theaters} = activeCorridorScenario;
  const group = theaters[id];
  if ((id !== "overview" && !group) || (side && !group?.regions.includes(side))) return;
  Object.assign(corridorView, {theater: group ? id : null, pickedRegion: side,
    area: side ? regions[side].focus ?? id : id, notice: null});
  state.open = true;
  renderCorridor();
  focusCorridor();
  $("#corridor-picker-heading")?.focus({preventScroll: true});
}

function corridorPickerStartLabel(saved) {
  if (!saved) return tr("经营此地", "Manage this region");
  if (corridorFinished(saved, activeCorridorScenario)) return tr("查看结局", "View results");
  const year = corridorYearLabel(corridorYear(saved));
  return tr(`继续 · ${year}`, `Resume · ${year}`);
}

function corridorPickerPanel(campaigns) {
  if (corridorView.opening) return corridorOpeningPanel();
  const scenario = activeCorridorScenario;
  const {title, regions, theaters, years} = scenario;
  const theaterId = corridorView.theater;
  const group = theaters[theaterId];
  const side = corridorView.pickedRegion;
  const region = regions[side];
  const heading = localized(region?.chooserLabel ?? region?.label ?? group?.label ?? title);
  let body;
  if (region) {
    const saved = corridorSaves.get(side);
    body = `<section class="corridor-picker-profile">
      <p>${localized(region.intro)}</p>
      <button class="primary corridor-picker-confirm" type="button" data-corridor-action="start" data-corridor-side="${side}">${corridorPickerStartLabel(saved)}</button>
      <details class="corridor-details corridor-picker-facts"><summary>${tr("初始投资与地区资料", "First investments & regional data")}</summary>
        <div class="corridor-limit"><span>${saved ? tr("存档预算", "Saved budget") : tr("开局预算", "Opening budget")}</span>
          <strong>${budgetPoints(saved?.cash[side] ?? region.opening)}</strong></div>
        <ul>${region.first.map((id) => {
          const project = corridorProject(scenario, id, saved);
          return `<li>${localized(project.label)} · ${budgetPoints(project.cost)}</li>`;
        }).join("")}</ul>
        ${region.fact ? `<p>${localized(region.fact)} ${region.source ? corridorSourceLink(region.source, tr("资料来源", "Source")) : ""}</p>` : ""}
      </details></section>`;
  } else if (group) {
    body = `<p class="subhead">${tr("点地图上的标记或从下方选择。", "Tap a map pin or choose a region below.")}</p>
      <div class="start-list">${group.regions.map((id) => {
        const entry = regions[id];
        const saved = corridorSaves.get(id);
        return `<button class="start-option" type="button" data-corridor-action="pick-region" data-corridor-id="${id}">
          <span><strong>${localized(entry.chooserLabel ?? entry.label)}</strong>
          ${saved ? `<small>${corridorPickerStartLabel(saved)}</small>` : ""}</span><span class="start-action">${tr("查看", "View")}</span></button>`;
      }).join("")}</div>`;
  } else {
    body = `<p class="subhead">${tr(`${corridorRegionCount()} 个经营地区同步结算 ${years} 年。`, `${corridorRegionCount()} regions share ${years} annual turns.`)}</p>
      <div class="corridor-picker-grid" role="group" aria-label="${tr("经营范围", "Starting areas")}">${Object.entries(theaters).map(([id, area]) =>
      `<button class="secondary" type="button" data-corridor-action="pick-theater" data-corridor-id="${id}" style="--picker-color:${area.color}">
        <strong>${localized(area.label)}</strong><small>${tr(`${area.regions.length} 个地区`, `${area.regions.length} ${area.regions.length === 1 ? "region" : "regions"}`)}</small></button>`).join("")}</div>`;
  }
  const back = region ? `<div class="corridor-picker-actions"><button type="button" class="secondary" data-corridor-action="pick-theater"
    data-corridor-id="${theaterId}">${tr("同组地区", "Other regions nearby")}</button></div>` : "";
  const compare = activeCorridorScenario.marketCycles && activeCorridorScenario.developmentPaths
    ? `<button class="secondary corridor-picker-compare" type="button" data-corridor-action="open-opening">
      ${tr("对比地区开局", "Compare regional openings")}</button>` : "";
  return `${back}<h2 id="corridor-picker-heading" tabindex="-1">${heading}</h2>${body}${compare}
    ${!group ? `<div class="inline-actions">${campaigns}</div>` : ""}`;
}
