const corridorStatScope = {
  kazakhstan: "KAZ", xinjiang: "CHN", heilongjiang: "CHN", liaoning: "CHN",
  jiangsu: "CHN", sichuan: "CHN", primorye: "RFE", busan: "KOR", singapore: "SGP",
  johor: "MYS", selangor: "MYS", batam: "IDN", kyushu: "JPN", taiwan: "TWN",
  haiphong: "VNM", laos: "LAO", thailand: "THA", pilbara: "AUS", queensland: "AUS", odisha: "IND",
};
const corridorRegionalIds = {
  xinjiang: "CN-XJ", heilongjiang: "CN-HL", liaoning: "CN-LN", jiangsu: "CN-JS",
  sichuan: "CN-SC", primorye: "RU-PRI", singapore: "SGP", johor: "MY-01", selangor: "MY-10", batam: "ID-BATAM",
};
const corridorStraitStatSides = ["singapore", "johor", "batam"];
const corridorStraitStatIds = corridorStraitStatSides.map((side) => corridorRegionalIds[side]);
const corridorStatLevels = {
  strait: {label: ["走廊三地", "Strait economies"], compact: ["走廊三地", "Strait"]},
  regional: {label: ["地方经济", "Regional economies"], compact: ["地方经济", "Regions"]},
  country: {label: ["全国／管区数据", "National / district data"], compact: ["全国／管区", "National"]},
};
const corridorStatDialog = $("#development-dialog");
const corridorStatStudyBody = () => corridorStatDialog.querySelector("#corridor-statistics-study");
let corridorStatStudy;

function corridorStatStartingPair(choices) {
  if (corridorView.opening) return corridorView.opening.sides.filter((side) => choices.includes(side));
  const scenario = activeCorridorScenario;
  const selection = corridorView.selection;
  const nearby = scenario.theaters?.[corridorView.theater]?.regions ?? (choices.length === 2 ? choices : []);
  const first = corridorRun?.side ?? corridorView.pickedRegion ?? nearby[0] ?? choices[0];
  let linked = [];
  if (selection?.type === "corridor-node") {
    linked = [scenario.nodes[selection.id]?.owner];
  } else if (selection?.type === "corridor-route") {
    const route = corridorRoutes(scenario)[selection.id];
    const power = scenario.power?.links[corridorPowerLinkKey(selection.id)];
    linked = route ? route.path.flatMap((id) => {
      const {from, to} = scenario.edges[id];
      return [scenario.nodes[from].owner, scenario.nodes[to].owner];
    }) : power ? [power.from, power.to] : [];
  }
  const peer = [...linked, ...nearby].find((side) => side !== first && choices.includes(side));
  return [first, peer].filter((side) => choices.includes(side));
}

function corridorStatMeasuredScopes() {
  return [...new Set(corridorStatStudy.sides.map((side) => corridorStatScope[side]))];
}

function corridorStatMapControls(canApply) {
  const map = corridorView.statMap;
  const {level, strait} = corridorStatStudy;
  return `<div class="inline-actions corridor-stat-actions corridor-stat-levels" role="group" aria-label="${tr("统计级别", "Statistical level")}">
      ${Object.entries(corridorStatLevels).filter(([key]) => key !== "strait" || strait).map(([key, {label, compact}]) =>
        `<button type="button" class="secondary" data-corridor-stat-level="${key}" aria-pressed="${key === level}"
          title="${localized(label)}"><span>${localized(label)}</span><span class="corridor-stat-short">${localized(compact)}</span></button>`).join("")}
    </div>
    <div class="inline-actions corridor-stat-actions">
      <button class="primary" type="button" data-corridor-stat-map="apply" ${canApply ? "" : "disabled"}>
        ${tr("在地图显示", "Show on map")}</button>
      ${map ? `<button class="secondary" type="button" data-corridor-stat-map="clear">${tr("恢复地形底图", "Restore terrain")}</button>
        <small>${tr("当前底图", "On map")} · ${escape(corridorStatOverlayLabel(map))}</small>` : ""}
    </div>`;
}

function corridorStatStudyContent() {
  const {choices, sides, metric, year, level, regional, strait} = corridorStatStudy;
  if (level !== "country") {
    const fixedRegions = level === "strait";
    const local = fixedRegions ? strait : regional;
    const loaded = state.regional.status === "ready";
    if (loaded && !fixedRegions) regional.ids = atlasRegionalPair(regional.ids);
    return `<div id="corridor-statistics-study">
      ${corridorStatMapControls(loaded)}
      ${loaded ? atlasRegionalStudy(local, {metricControl: true, fixedRegions, locate: fixedRegions}) : atlasRegionalLoading()}
      <p class="fine">${tr("货运、电力和结算随对局推进。", "Freight, power and finances follow the game.")}</p>
    </div>`;
  }
  const {regions} = activeCorridorScenario;
  const label = (side) => localized(regions[side].chooserLabel ?? regions[side].label);
  const pick = (slot) => choices.map((side) => `<option value="${side}" ${sides[slot] === side ? "selected" : ""}>
    ${escape(label(side))}</option>`).join("");
  const selected = [...new Set(sides)];
  const scopes = corridorStatMeasuredScopes();
  const canApply = year === atlasStatSnapshot.lastYear || atlasStatHistory();
  const facts = selected.filter((side) => regions[side].fact).map((side) => {
    const {fact, source} = regions[side];
    return `<p><strong>${escape(label(side))}</strong> · ${escape(localized(fact))}
      ${source ? corridorSourceLink(source, tr("资料来源", "Source")) : ""}</p>`;
  }).join("");
  return `<div id="corridor-statistics-study">
    <p>${tr("底图可按现实年度数据着色。货运、电力和结算随对局推进。", "Annual statistics can color the map. Freight, power and finances follow the game.")}</p>
    ${corridorStatMapControls(canApply)}
    <div class="stat-controls corridor-stat-pair">
      <label>${tr("地区 A", "Region A")}<select id="corridor-stat-a">${pick(0)}</select></label>
      <label>${tr("地区 B", "Region B")}<select id="corridor-stat-b">
        <option value="" ${sides[1] ? "" : "selected"}>${tr("只看一地", "One region")}</option>${pick(1)}</select></label>
    </div>
    <ul class="corridor-stat-scopes" aria-label="${tr("统计范围", "Statistical areas")}">
      ${selected.map((side) => {
        const name = label(side);
        const id = corridorStatScope[side];
        const scope = id === "RFE" ? tr("俄罗斯远东联邦管区", "Far Eastern Federal District") : placeName(atlasStatRegions.get(id));
        return `<li data-corridor-stat-scope="${side}">${escape(name)}${name === scope ? "" : ` <span>→ ${escape(scope)}</span>`}</li>`;
      }).join("")}
    </ul>
    ${atlasStatStudy(scopes, metric, year, state.statistics.status)}
    ${facts ? `<details class="stat-table corridor-stat-facts" data-stat-details="regions">
      <summary>${tr("经营地区资料", "Playable region profiles")}</summary>${facts}</details>` : ""}
  </div>`;
}

function drawCorridorStatStudy() {
  if (!corridorStatDialog.open) return;
  const chart = corridorStatStudyBody()?.querySelector("canvas[data-stat-chart]");
  if (chart) drawAtlasStatChart(chart, corridorStatMeasuredScopes(), corridorStatStudy.metric, corridorStatStudy.year);
}

function refreshCorridorStatStudy() {
  const previous = corridorStatStudyBody();
  if (!corridorStatDialog.open || !previous) return;
  const scroll = corridorStatDialog.scrollTop;
  const expanded = [...previous.querySelectorAll("details[open]")].map((details) => details.dataset.statDetails);
  const focused = document.activeElement;
  const control = focused?.dataset?.regionalSlot != null ? `[data-regional-slot="${focused.dataset.regionalSlot}"]`
    : focused?.hasAttribute("data-regional-metric") ? "[data-regional-metric]"
    : focused?.dataset?.corridorStatLevel ? `[data-corridor-stat-level="${focused.dataset.corridorStatLevel}"]`
    : focused?.id === "corridor-stat-a" || focused?.id === "corridor-stat-b" ? "#" + focused.id
    : focused?.hasAttribute("data-stat-metric") || focused?.hasAttribute("data-stat-retry") ? "[data-stat-metric]"
      : focused?.hasAttribute("data-stat-year") ? "[data-stat-year]"
        : focused?.dataset.statSelect ? `[data-stat-select="${focused.dataset.statSelect}"]` : null;
  $("#development-dialog-body").innerHTML = corridorStatStudyContent();
  const content = corridorStatStudyBody();
  for (const name of expanded) content.querySelector(`[data-stat-details="${name}"]`)?.setAttribute("open", "");
  corridorStatDialog.scrollTop = scroll;
  if (control) content.querySelector(control)?.focus({preventScroll: true});
  drawCorridorStatStudy();
}

function showCorridorStatStudy() {
  const choices = Object.keys(activeCorridorScenario.regions).filter((side) => atlasStatRegions.has(corridorStatScope[side]));
  if (!choices.length) return;
  const {metric, year} = corridorStatStudy ?? {metric: "population", year: atlasStatSnapshot.lastYear};
  const sides = corridorStatStartingPair(choices);
  if (!sides.length) sides.push(choices[0]);
  const local = sides.map((side) => corridorRegionalIds[side]).filter(Boolean);
  const overlay = corridorView.statMap;
  const regional = overlay?.regional && !overlay.strait ? {metric: overlay.metric, ids: [...overlay.ids]}
    : {metric: corridorStatStudy?.regional.metric ?? "population", ids: local.length ? local : ["CN-JS", "CN-HL"]};
  const strait = corridorStraitStatSides.every((side) => choices.includes(side)) ? {
    metric: overlay?.strait ? overlay.metric : corridorStatStudy?.strait?.metric ?? "population", ids: corridorStraitStatIds,
  } : null;
  let level = corridorRegionalIds[sides[0]] ? "regional" : "country";
  if (strait && corridorStraitStatSides.includes(sides[0])) level = "strait";
  if (overlay) level = overlay.strait ? "strait" : overlay.regional ? "regional" : "country";
  corridorStatStudy = {choices, sides, metric, year, level, regional, strait};
  corridorDialog(tr("现实数据", "Real data"), corridorStatStudyContent());
  corridorStatDialog.scrollTop = 0;
  if (level !== "country") void loadAtlasRegionalStatistics();
  else loadStatisticsHistory();
  drawCorridorStatStudy();
}

corridorStatDialog.addEventListener("change", (event) => {
  const control = event.target;
  if (!control.closest("#corridor-statistics-study")) return;
  const {level, regional, strait} = corridorStatStudy;
  if (level !== "country" && state.regional.status === "ready"
      && changeAtlasRegionalStudy(level === "strait" ? strait : regional, control)) {
    event.stopPropagation();
    refreshCorridorStatStudy();
    return;
  }
  if (control.id === "corridor-stat-a" || control.id === "corridor-stat-b") {
    const [a, b] = corridorStatStudy.sides;
    corridorStatStudy.sides = (control.id === "corridor-stat-a" ? [control.value, b] : [a, control.value]).filter(Boolean);
  } else if (control.hasAttribute("data-stat-metric")) {
    corridorStatStudy.metric = control.value;
  } else if (control.hasAttribute("data-stat-year")) {
    corridorStatStudy.year = Number(control.value);
  } else return;
  event.stopPropagation();
  refreshCorridorStatStudy();
});

corridorStatDialog.addEventListener("click", (event) => {
  const target = event.target.closest("button, canvas[data-stat-chart]");
  if (!target?.closest("#corridor-statistics-study")) return;
  if (target.hasAttribute("data-stat-retry")) {
    event.stopPropagation();
    loadStatisticsHistory(true);
    return;
  }
  if (target.hasAttribute("data-regional-retry")) {
    event.stopPropagation();
    void loadAtlasRegionalStatistics();
    return;
  }
  if (target.dataset.corridorStatLevel) {
    const level = target.dataset.corridorStatLevel;
    if (level === corridorStatStudy.level) return;
    corridorStatStudy.level = level;
    if (level !== "country") void loadAtlasRegionalStatistics();
    else loadStatisticsHistory();
    refreshCorridorStatStudy();
    return;
  }
  const {corridorStatMap: action, regionalLocate: locate} = target.dataset;
  if (action || locate) {
    event.stopPropagation();
    const {level, regional, strait, metric, year} = corridorStatStudy;
    let focus;
    if (action === "clear") corridorView.statMap = null;
    else if (level === "country") corridorView.statMap = {metric, year};
    else {
      const fixed = level === "strait";
      corridorView.statMap = {...(fixed ? strait : regional), regional: true, strait: fixed, year: atlasRegionalData().year};
      if (fixed) focus = atlasRegionalSelectionBounds(locate ? [locate] : strait.ids);
    }
    corridorStatDialog.close();
    renderCorridor({keepScroll: true});
    if (focus) focusCorridor(true, focus);
    $("#corridor-real-data")?.focus({preventScroll: true});
    return;
  }
  if (target.dataset.statSelect) corridorStatStudy.metric = target.dataset.statSelect;
  else if (target.hasAttribute("data-stat-chart")) corridorStatStudy.year = atlasStatYearAtTap(target, event.clientX);
  else return;
  event.stopPropagation();
  refreshCorridorStatStudy();
});

window.addEventListener("resize", drawCorridorStatStudy);
