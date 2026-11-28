function corridorOpeningFit(points) {
  const x = points.map(([lng]) => lng);
  const y = points.map(([, lat]) => lat);
  focusCorridor(true, [[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]]);
}

function corridorOpeningMapState() {
  const {id, regions} = activeCorridorScenario;
  const {sides, route} = corridorView.opening;
  const pins = sides.map((side) => ({id: side, label: regions[side].label, point: corridorPickerPoint(side),
    color: "#d8be81"}));
  const features = route ? [line(corridorGeometry(activeCorridorScenario.routes[route.id]), {
    id: route.id, name: localized(activeCorridorScenario.routes[route.id].label), width: 4,
    color: "#f2ce86", opacity: .96,
  })] : [];
  return {scenarioId: id, regions: Object.keys(regions), pins, lines: collection(features), declutter: true,
    markerType: "corridor-region", selected: route?.side};
}

function corridorOpeningMapClick(type, id) {
  if (type === "corridor-region" && corridorView.opening.sides.includes(id)) {
    const heading = $(`[data-opening-region="${id}"] h3`);
    heading?.focus();
  }
}

function startCorridorOpening() {
  const scenario = activeCorridorScenario;
  const area = scenario.theaters[corridorView.theater];
  const first = corridorView.pickedRegion ?? area?.regions[0] ?? "singapore";
  const second = area?.regions.find((id) => id !== first) ?? (first === "singapore" ? "kazakhstan" : "singapore");
  const catalog = corridorOpeningCalendars(scenario);
  corridorView.opening = {catalog, market: scenario.marketCycles.conditions[0].id, sides: [first, second], year: 1,
    cache: new Map(), results: null, route: null, failed: false};
  prepareCorridorOpening();
  corridorOpeningFit([first, second].map(corridorPickerPoint));
  $("#corridor-opening-heading")?.focus({preventScroll: true});
}

function corridorOpeningYears() {
  return [1, activeCorridorScenario.marketCycles.starts[1]];
}

async function prepareCorridorOpening(keepScroll = false) {
  const opening = corridorView.opening;
  const scenario = activeCorridorScenario;
  const controller = new AbortController();
  const {signal} = controller;
  const current = () => !signal.aborted && state.mode === "corridor" && opening === corridorView.opening;
  opening.controller?.abort();
  opening.controller = controller;
  opening.failed = false;
  renderCorridor({keepScroll});
  const results = {};
  const {seed} = opening.catalog.get(opening.market);
  const key = (side) => `${seed}/${side}`;
  const missing = opening.sides.filter((side) => !opening.cache.get(key(side))?.[opening.year]);
  try {
    if (missing.length) {
      const extended = opening.year > 1;
      const inputs = extended ? {scenario, opening: {sides: missing, seed}} : null;
      const updates = await runCorridorForecast(inputs, signal,
        () => corridorOpeningPairForecast(scenario, missing, seed, extended));
      if (!current()) return;
      if (!updates) throw new Error("Opening forecast unavailable");
      for (const side of missing) opening.cache.set(key(side), updates[side]);
    }
    for (const side of opening.sides) results[side] = opening.cache.get(key(side));
    opening.results = results;
  } catch {
    if (!current()) return;
    opening.failed = true;
  }
  opening.controller = null;
  const focused = document.activeElement?.id;
  renderCorridor({keepScroll: true});
  if (focused) document.getElementById(focused)?.focus({preventScroll: true});
  $("#development-announcement").textContent = opening.failed
    ? tr("开局对比暂时不可用。", "Opening comparison unavailable.")
    : tr("两地开局对比已就绪。", "Opening comparison is ready.");
}

function updateCorridorOpening(element) {
  const {corridorOpeningInput: input} = element.dataset;
  const opening = corridorView.opening;
  const value = element.value;
  const sides = [...opening.sides];
  let market = opening.market;
  if (input === "market") {
    if (!opening.catalog.has(value) || market === value) return;
    market = value;
  } else {
    const index = input === "left" ? 0 : 1;
    if (!Object.hasOwn(activeCorridorScenario.regions, value) || sides.includes(value)) return;
    sides[index] = value;
  }
  corridorView.opening = {...opening, market, sides, results: null, route: null};
  prepareCorridorOpening(true);
  if (input !== "market") corridorOpeningFit(sides.map(corridorPickerPoint));
  document.getElementById(element.id)?.focus({preventScroll: true});
}

function corridorOpeningAction(action, data) {
  const opening = corridorView.opening;
  if (action === "close-opening") {
    clearCorridorOpening();
    renderCorridor();
    focusCorridor();
    $("[data-corridor-action='open-opening']")?.focus({preventScroll: true});
    return;
  }
  if (action === "retry-opening" && opening.failed) {
    prepareCorridorOpening(true);
    return;
  }
  const id = data.corridorId;
  if (action === "opening-year") {
    const year = Number(id);
    if (!corridorOpeningYears().includes(year) || year === opening.year) return;
    opening.year = year;
    opening.results = null;
    opening.route = null;
    prepareCorridorOpening(true);
    $(".corridor-opening-years [aria-pressed='true']")?.focus({preventScroll: true});
  } else if (action === "opening-route") {
    const side = data.corridorSide;
    if (!opening.results?.[side]?.[opening.year]?.routes.some((route) => route.id === id)) return;
    opening.route = {side, id};
    renderCorridor({keepScroll: true});
    corridorOpeningFit(corridorGeometry(activeCorridorScenario.routes[id]));
    $(".corridor-opening-route[aria-pressed='true']")?.focus({preventScroll: true});
  }
}

function corridorOpeningRegionSelect(id, label, index) {
  const {sides} = corridorView.opening;
  const {regions, theaters} = activeCorridorScenario;
  return `<label for="corridor-opening-${id}"><span>${label}</span>
    <select id="corridor-opening-${id}" data-corridor-opening-input="${id}">
      ${Object.values(theaters).map((area) => `<optgroup label="${escape(localized(area.label))}">
        ${area.regions.map((side) => `<option value="${side}" ${side === sides[index] ? "selected" : ""}
          ${side === sides[1 - index] ? "disabled" : ""}>${escape(localized(regions[side].chooserLabel ?? regions[side].label))}</option>`).join("")}</optgroup>`).join("")}
    </select></label>`;
}

function corridorOpeningCard(side, opening) {
  const scenario = activeCorridorScenario;
  const region = scenario.regions[side];
  const [left, right] = region.first.map((id) => scenario.projects[id]);
  const [pathA, pathB] = scenario.developmentPaths[side];
  const saved = corridorSaves.get(side);
  const data = opening.results?.[side]?.[opening.year];
  const delivered = ({local, orders}) => orders ? `${format(local)} / ${format(orders)}` : "—";
  const row = (label, a, b) => `<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`;
  return `<article class="corridor-opening-region" data-opening-region="${side}">
    <h3 tabindex="-1">${localized(region.chooserLabel ?? region.label)}</h3>
    <p>${localized(region.intro)}</p>
    ${data ? `<table class="compare-table corridor-opening-metrics" aria-label="${tr("两项一期工程的年末结果", "Year-end results for the two phase-one investments")}">
      <thead><tr><th scope="col">${tr("模拟结果", "Simulation")}</th>
      <th scope="col">${localized(pathA.label)}</th><th scope="col">${localized(pathB.label)}</th></tr></thead>
      <tbody>${row(tr("工程投入", "Build cost"), budgetPoints(left.cost), budgetPoints(right.cost))}
        ${row(tr("本地交付／订单", "Local lots / orders"), delivered(data.a), delivered(data.b))}
        ${row(tr("全网交付（批）", "Network lots"), format(data.a.network), format(data.b.network))}
        ${row(tr("期末预算", "Closing budget"), budgetPoints(data.a.cash), budgetPoints(data.b.cash))}</tbody></table>
      ${!data.a.orders && !data.b.orders ? `<p class="fine">${tr("本年无本地出货订单。", "There are no local export orders this year.")}</p>` : ""}
      ${data.routes.length ? `<div class="corridor-opening-routes" role="group" aria-label="${tr("相关线路", "Related routes")}">
        ${data.routes.map(({id, a, b}) => `<button type="button" class="secondary corridor-opening-route"
          data-corridor-action="opening-route" data-corridor-id="${id}" data-corridor-side="${side}" aria-pressed="${opening.route?.side === side && opening.route.id === id}">
          <span>${localized(scenario.routes[id].label)}</span><strong>${format(a)} / ${format(b)} ${tr("批", "lots")}</strong>
        </button>`).join("")}</div>` : ""}` : ""}
    <button type="button" class="primary corridor-opening-start" data-corridor-action="start" data-corridor-side="${side}"
      data-corridor-opening="true" ${!data && !saved ? "disabled" : ""}>
      ${saved ? corridorPickerStartLabel(saved) : tr("按此市场开局", "Start with this market")}</button>
    ${saved ? `<p class="fine">${tr("已有存档，继续时沿用原市场日历。", "Resume keeps this region’s saved market calendar.")}</p>` : ""}
    ${region.fact ? `<details class="corridor-details"><summary>${tr("真实地区资料", "Regional sources")}</summary>
      <p>${localized(region.fact)} ${region.source ? corridorSourceLink(region.source, tr("资料来源", "Source")) : ""}</p></details>` : ""}</article>`;
}

function corridorOpeningPanel() {
  const opening = corridorView.opening;
  const {market} = opening;
  const {calendar} = opening.catalog.get(market);
  const years = corridorOpeningYears();
  return `<section class="corridor-opening-compare" aria-labelledby="corridor-opening-heading">
    <button type="button" class="secondary corridor-opening-back" data-corridor-action="close-opening">${tr("返回地图选区", "Back to region map")}</button>
    <h2 id="corridor-opening-heading" tabindex="-1">${tr("开局对比", "Compare openings")}</h2>
    <div class="corridor-opening-controls">
      <label for="corridor-opening-market"><span>${tr("共同开局市场", "Shared opening market")}</span>
        <select id="corridor-opening-market" data-corridor-opening-input="market">
          ${activeCorridorScenario.marketCycles.conditions.filter(({id}) => opening.catalog.has(id))
            .map(({id, label}) => `<option value="${id}" ${market === id ? "selected" : ""}>${localized(label)}</option>`).join("")}</select>
      </label>
      <div class="corridor-opening-pair">${corridorOpeningRegionSelect("left", tr("地区一", "Region one"), 0)}
        ${corridorOpeningRegionSelect("right", tr("地区二", "Region two"), 1)}</div>
    </div>
    <details class="corridor-details corridor-opening-calendar"><summary>${tr("本局市场日历", "Market calendar")}</summary>
      <ul>${calendar.map(({first, last, condition}) =>
        `<li><span>${first}–${last}</span><strong>${localized(condition.label)}</strong></li>`).join("")}</ul></details>
    <div class="corridor-opening-years" role="group" aria-label="${tr("对比年份", "Comparison year")}">
      ${years.map((year) => `<button type="button" id="corridor-opening-year-${year}" class="secondary" data-corridor-action="opening-year" data-corridor-id="${year}"
        aria-pressed="${year === opening.year}">${corridorYearLabel(year)}</button>`).join("")}</div>
    ${opening.failed ? `<p role="status">${tr("开局对比暂时不可用。", "Opening comparison unavailable.")}</p>
      <button type="button" class="secondary" data-corridor-action="retry-opening">${tr("重试", "Retry")}</button>` :
    opening.results ? `<p class="fine">${tr("推演仅在首年安排一期工程。点一条线路可在地图定位，两列批数对应表中的两项工程。", "Each forecast schedules its phase-one build in Year 1. Select a route to locate it on the map. The two lot counts follow the table columns.")}</p>`
      : `<p role="status">${tr(`正在推演第 ${opening.year} 年…`, `Calculating Year ${opening.year}…`)}</p>`}
    ${opening.sides.map((side) => corridorOpeningCard(side, opening)).join("")}</section>`;
}
