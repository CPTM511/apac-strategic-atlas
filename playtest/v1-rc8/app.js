const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const countries = geography.labels.features.filter(({properties}) => properties.id !== "RFE");
const countryById = new Map(countries.map(({properties}) => [properties.id, properties]));
const portById = new Map(fieldwork.ports.map((port) => [port.id, port]));
const cityById = new Map(geography.cities.features.map((city) => [city.properties.id, city]));
const layers = [
  ["terrain", ["地形", "Terrain"]], ["shipping", ["航运", "Shipping"]], ["population", ["人口", "Population"]],
  ["economy", ["经济", "Economy"]], ["forest", ["森林", "Forest"]], ["regional", ["地方经济", "Regional data"]],
];
const atlasRegionalMetricKeys = new Set(["population", "urban", "growth", "manufacturing", "share"]);
const atlasRegionalBounds = [[45, -3], [190, 75]];
const storedAtlasMode = readLocal("apac-atlas-mode");
const freshAtlas = !storedAtlasMode && !readLocal(developmentActiveKey) && !readLocal(corridorScenarioKey);
const atlasCloseupViews = [...atlasSurfacePacks, ...(fieldwork.terrainViews ?? [])];
const atlasScenes = {
  overview: {bounds: overviewBounds, bearing: 0, pitch: 0, linear: true},
  malacca: {bounds: [[96.5, 0.35], [104.81, 5.83]], bearing: -21, maxZoom: 6.7, pitch: 31},
  singapore: {bounds: [[103.42, 1.01], [104.15, 1.53]], bearing: -16, maxZoom: 9.7, pitch: 41},
  ...Object.fromEntries(atlasCloseupViews.map(({id, center, zoom, desktopZoom}) => [id, {
    center, zoom: matchMedia("(max-width: 650px)").matches ? zoom : desktopZoom ?? zoom + 0.45, bearing: 0, pitch: 34,
  }])),
};
const requestedScene = query.get("view");
const guideLink = query.get("play") === "guide" && !reload;
const atlasPlaytestFlag = "apac-atlas-playtest-record";
const atlasReleasePlaytestFlag = "apac-atlas-playtest-release-record";
const playtestCode = query.get("playtest") ?? "";
const atlasPlaytestSample = /^(?:onboarding|campaign)-(?:0[1-9]|10)$/.test(playtestCode) ? playtestCode : null;
let atlasPlaytest;
const sceneLink = !directCorridor && !guideLink && (!reload || !storedAtlasMode || storedAtlasMode === "explore")
  && Object.hasOwn(atlasScenes, requestedScene) ? requestedScene : null;
const requestedStat = query.get("stats");
const requestedRegional = query.get("regional");
const regionalLink = !directCorridor && !guideLink && !sceneLink && (!reload || !storedAtlasMode || storedAtlasMode === "explore")
  && atlasRegionalMetricKeys.has(requestedRegional) ? requestedRegional : null;
const statLink = !directCorridor && !guideLink && !sceneLink && (!reload || !storedAtlasMode || storedAtlasMode === "explore")
  && !regionalLink && Object.hasOwn(atlasStatMetrics, requestedStat) ? requestedStat : null;
const statLinkYear = Number(query.get("year"));
const statLinkPlaces = ["a", "b"].map((key) => query.get(key)).filter((id) => atlasStatRegions.has(id));
const initialStatPlaces = statLink ? [...new Set(statLinkPlaces)] : [];
const statLayerMetrics = {population: "population", economy: "gdp", forest: "forest"};
if (statLink) statLayerMetrics[atlasStatMetrics[statLink].layer] = statLink;
const statSelection = (id) => ({type: id === "RFE" ? "region" : "country", id});
const corridorWelcomeOnEntry = !sceneLink && !statLink && !regionalLink && !directCorridor && (freshAtlas || guideLink);
const state = {
  scene: sceneLink ?? "overview", layer: regionalLink ? "regional" : statLink ? atlasStatMetrics[statLink].layer : "terrain", year: 2025,
  statistics: {
    metric: statLink || "gdp",
    year: statLink && atlasStatYears.includes(statLinkYear) ? statLinkYear : atlasStatSnapshot.lastYear,
    status: "idle",
  },
  regional: {
    metric: regionalLink ?? "population", status: "idle",
    ids: [regionalLink && query.get("a") || "CN-JS", regionalLink && (query.has("a") || query.has("b")) ? query.get("b") : "CN-HL"],
  },
  open: true, grid: false, selected: initialStatPlaces.length ? statSelection(initialStatPlaces[0]) : null,
  comparison: initialStatPlaces.length === 2 ? {type: "country", ids: initialStatPlaces} : null,
  mode: sceneLink || statLink || regionalLink ? "explore" : directCorridor || corridorWelcomeOnEntry || storedAtlasMode === "corridor" ? "corridor"
    : storedAtlasMode === "explore" ? "explore" : "develop",
};
const format = (value, digits = 0) => (Object.is(value, -0) ? 0 : value).toLocaleString(locale(), {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
});
const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => (
  {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[character]
));
const duration = (ms) => reduceMotion.matches ? 0 : ms;
const percent = (value) => `${format(value, 1)}%`;
const shortTEU = (value) => format(value / 1e6, 2);
const missing = () => tr("缺数据", "No data");
let engine;
let ready = false;
let atlasViewMode = "2d";
let atlasViewStatus = "ready";

function sourceLink(id, label, css = "") {
  const base = fieldwork.sources[id];
  const [name, url] = base ? [tr(base[0], englishSources[id] || base[0]), base[1]]
    : [localized(developmentSources[id][0]), developmentSources[id][1]];
  return `<a class="${css}" href="${escape(url)}" target="_blank" rel="noopener">${escape(label || name)}</a>`;
}

function sourceList(ids) {
  return `<ul class="source-list">${[...new Set(ids)].map((id) => `<li>${sourceLink(id)}</li>`).join("")}</ul>`;
}

function metricForLayer() {
  return statLayerMetrics[state.layer];
}

function studyMetric() {
  return metricForLayer() || (state.selected?.id === "RFE" ? "population" : state.statistics.metric);
}

function applyExploreLayer() {
  if (!ready) return;
  const metric = metricForLayer();
  const frame = metric ? atlasStatFrame(metric, state.statistics.year)
    : state.layer === "regional" && state.regional.status === "ready" ? atlasRegionalFrame(state.regional) : undefined;
  engine.layer(state.layer, frame);
}

function refreshAtlasRegional() {
  if (state.mode === "explore" && state.layer === "regional") refreshStatistics(true);
  else if (state.mode === "corridor" && typeof refreshCorridorStatStudy === "function") refreshCorridorStatStudy();
}

let atlasRegionalAssets;
function loadAtlasRegionalStatistics() {
  if (atlasRegionalAssets) return atlasRegionalAssets;
  state.regional.status = "loading";
  atlasRegionalAssets = Promise.all(["assets/regional-statistics.js", "atlas-regional-view.js"].map(loadCorridorAsset))
    .then(() => {
      if (!window.ATLAS_REGIONAL_STATISTICS?.records || typeof atlasRegionalFrame !== "function") {
        throw new Error("Regional statistics unavailable");
      }
      state.regional.ids = atlasRegionalPair(state.regional.ids);
      state.regional.status = "ready";
    }).catch(() => {
      atlasRegionalAssets = null;
      state.regional.status = "failed";
    }).finally(refreshAtlasRegional);
  refreshAtlasRegional();
  return atlasRegionalAssets;
}

function atlasRegionalLoading() {
  return state.regional.status === "failed"
    ? `<p class="fine" role="status">${tr("地方统计暂未载入。", "Regional statistics could not load.")}</p>
      <button type="button" class="secondary" data-regional-retry>${tr("重试", "Retry")}</button>`
    : `<p class="fine" role="status">${tr("正在载入地方统计", "Loading regional statistics")}</p>`;
}

function refreshStatistics(keepScroll = false) {
  if (state.mode === "corridor" && typeof refreshCorridorStatStudy === "function") {
    refreshCorridorStatStudy();
    return;
  }
  if (state.mode !== "explore") return;
  const focused = document.activeElement;
  const control = focused?.hasAttribute("data-regional-metric") && focused.closest("#legend")
    ? "data-regional-metric" : focused?.dataset?.statControl === "map"
    ? focused.hasAttribute("data-stat-year") ? "data-stat-year" : "data-stat-metric" : null;
  applyExploreLayer();
  renderLayerControls();
  renderInspector(keepScroll);
  if (control) $(`#legend [${control}]`)?.focus({preventScroll: true});
}

function loadStatisticsHistory(retry = false) {
  const stats = state.statistics;
  if (stats.status !== "idle" && !(retry && stats.status === "failed")) return;
  stats.status = "loading";
  const script = document.createElement("script");
  script.src = "assets/statistics-history.js?v=" + encodeURIComponent(atlasStatSnapshot.version);
  void loadAtlasAsset(script).then(() => {
    stats.status = atlasStatHistory() ? "ready" : "failed";
    if (stats.status === "failed") script.remove();
  }, () => { stats.status = "failed"; }).then(() => refreshStatistics(true));
  if (retry) refreshStatistics(true);
}

function setLayer(layer, keepScroll = false) {
  const changed = state.layer !== layer;
  state.layer = layer;
  if (layer === "regional") {
    state.open = true;
    if (changed && ready) engine.fitBounds(atlasRegionalBounds, {padding: padding(), duration: duration(680)});
    if (state.regional.status === "idle") {
      void loadAtlasRegionalStatistics();
      return;
    }
  }
  if (metricForLayer()) {
    state.statistics.metric = metricForLayer();
    loadStatisticsHistory();
  }
  refreshStatistics(keepScroll);
}

function setStatisticYear(year) {
  if (year === state.statistics.year || !atlasStatYears.includes(year)) return;
  state.statistics.year = year;
  refreshStatistics(true);
}

function setStatisticMetric(metric) {
  const {layer} = atlasStatMetrics[metric];
  statLayerMetrics[layer] = metric;
  setLayer(layer, true);
}

function drawEmblem(canvas, layer) {
  const pen = canvas.getContext("2d");
  pen.scale(2, 2);
  pen.strokeStyle = "#e9cc91";
  pen.fillStyle = "#e9cc91";
  pen.lineCap = "round";
  pen.lineJoin = "round";
  pen.lineWidth = 1.2;
  const strokes = {
    terrain: [[[1.5, 15], [7, 5], [10.5, 11], [13, 7.5], [17, 15], [1.5, 15]], [[5, 9], [7, 10.1], [8.5, 8.5]]],
    shipping: [[[9, 2.5], [9, 15.5]], [[5.5, 6], [12.5, 6]], [[2.7, 11], [4.3, 14], [9, 15.5], [13.7, 14], [15.3, 11]]],
    regional: [[[2.5, 5], [8, 3], [15.5, 5], [15.5, 13], [10, 15.5], [2.5, 13], [2.5, 5]],
      [[8, 3], [8, 9], [10, 15.5]], [[2.5, 9], [8, 9], [15.5, 8]]],
    population: [[[2, 15], [2, 8], [6.5, 8], [6.5, 15]], [[6.5, 15], [6.5, 3], [11.4, 3], [11.4, 15]], [[11.4, 15], [11.4, 6], [16, 6], [16, 15]], [[1, 15.5], [17, 15.5]]],
    economy: [[[2, 15], [2, 11], [5.4, 11], [5.4, 15]], [[7.4, 15], [7.4, 7], [10.7, 7], [10.7, 15]], [[12.8, 15], [12.8, 3], [16.2, 3], [16.2, 15]], [[1, 15.5], [17, 15.5]]],
    forest: [[[9, 2], [6.2, 6.5], [7.4, 6.5], [4.3, 11.6], [6.1, 11.6], [3, 15], [15, 15], [11.9, 11.6], [13.7, 11.6], [10.6, 6.5], [11.8, 6.5], [9, 2]], [[9, 15], [9, 17]]],
  };
  for (const [start, ...rest] of strokes[layer]) {
    pen.beginPath();
    pen.moveTo(...start);
    rest.forEach((point) => pen.lineTo(...point));
    pen.stroke();
  }
  if (layer === "shipping") {
    pen.beginPath();
    pen.arc(9, 2.5, 1.3, 0, Math.PI * 2);
    pen.stroke();
  }
}

function renderLayerControls() {
  if (state.mode === "corridor") return;
  if (state.mode === "develop") {
    renderDevelopmentLegend();
    return;
  }
  for (const button of $$("[data-layer]")) button.setAttribute("aria-pressed", String(button.dataset.layer === state.layer));
  const legend = $("#legend");
  const metric = metricForLayer();
  const regional = state.layer === "regional";
  legend.toggleAttribute("data-statistics", Boolean(metric || regional));
  if (regional) {
    legend.innerHTML = state.regional.status === "ready" ? atlasRegionalLegend(state.regional.metric)
      : `<div class="legend-title">${tr("地方经济", "Regional economies")}</div>`;
    return;
  }
  if (metric) {
    legend.innerHTML = atlasStatLegend(metric, state.statistics.year, state.statistics.status);
    return;
  }
  if (state.layer === "terrain" && atlasSurfaceById.has(state.scene)) {
    const cover = [
      ["#336c73", tr("水面", "Water")], ["#668e63", tr("林地", "Tree cover")],
      ["#a7b578", tr("耕地", "Cropland")], ["#c1b8ad", tr("建成区", "Built-up area")],
    ];
    legend.innerHTML = `<div class="legend-title">${tr("地表 · 2021 年", "Land cover · 2021")}</div>
      <div class="legend-list">${cover.map(([color, label]) =>
        `<div class="legend-row"><span class="swatch" style="background:${color}"></span>${label}</div>`).join("")}</div>`;
    return;
  }
  legend.innerHTML = state.layer === "shipping" ? `
    <div class="legend-title">${tr("马六甲—新加坡", "Malacca–Singapore")}</div>
    <div class="legend-list">
      <div class="legend-row"><span class="swatch line"></span>${tr("主航道示意", "Indicative shipping lane")}</div>
      <div class="legend-row"><span class="swatch port"></span>${tr("样区集装箱港", "Sample container ports")}</div>
    </div>` : `
    <div class="legend-title">${tr("地形", "Terrain")}</div>
    <div class="legend-list">
      <div class="legend-row"><span class="swatch" style="background:#7d8c54"></span>${tr("陆地与山地", "Land and relief")}</div>
      <div class="legend-row"><span class="swatch" style="background:#3b7a84"></span>${tr("海洋与水系", "Oceans and waterways")}</div>
      <div class="legend-row"><span class="swatch boundary"></span>${tr("争议线及远东管区", "Disputed lines and Far Eastern district")}</div>
    </div>`;
}

function padding(scenario = typeof activeCorridorScenario !== "undefined" ? activeCorridorScenario : null,
  hasRun = typeof corridorRun !== "undefined" && corridorRun) {
  const playing = state.mode !== "explore";
  const network = state.mode === "corridor" && scenario?.focusAreas;
  if (matchMedia("(max-width: 650px)").matches) {
    if (state.mode === "corridor") {
      const map = $("#map");
      const bounds = map.getBoundingClientRect();
      const dock = $("#development-dock");
      let occupied = state.open ? Math.min(310, map.clientHeight * 0.4 + 35) : 64;
      let top = hasRun ? (network ? 166 : 145) : 73;
      if (hasRun && dock.offsetHeight) {
        // The tools sit 8px below the dock. Its resize observer may still have the previous height.
        top = Math.ceil(dock.getBoundingClientRect().bottom - bounds.top) + 8 + $(".map-left").offsetHeight + 12;
      }
      const inspector = $("#inspector");
      const overview = $("#corridor-turn-overview-panel");
      const bottomPanel = overview?.offsetHeight ? overview : inspector;
      if (bottomPanel.firstElementChild && bottomPanel.offsetHeight &&
          (hasRun || inspector.querySelector(".corridor-opening-compare"))) {
        occupied = Math.ceil(bounds.bottom - bottomPanel.getBoundingClientRect().top) + 12;
      }
      if (typeof corridorPickerActive !== "undefined" && corridorPickerActive() && corridorView.theater
          && matchMedia("(max-height: 740px)").matches) {
        top = Math.max(top, Math.ceil($(".camera").getBoundingClientRect().bottom - bounds.top) + 18);
      }
      return {top: Math.min(top, Math.max(0, map.clientHeight - occupied - 44)), left: 55, right: 24, bottom: occupied};
    }
    return {top: playing ? 50 : 91, left: 43, right: 19, bottom: state.open ? (playing ? 220 : 136) : 60};
  }
  return {
    top: 26, left: playing ? 74 : 122,
    right: state.open ? (playing ? (innerWidth <= 910 ? 343 : 411) : (innerWidth <= 880 ? 325 : 382)) : 70,
    bottom: network ? Math.max(188, $("#development-dock").offsetHeight + 61) : playing ? 124 : 36,
  };
}

function syncCorridorMapInsets() {
  requestAnimationFrame(() => {
    if (!ready || state.mode !== "corridor") return;
    const map = engine.map;
    const applied = map.getPadding();
    const insets = padding();
    if (Object.entries(insets).some(([edge, value]) => applied[edge] !== value)) {
      map.jumpTo({padding: insets});
    }
  });
}

function showScene(scene, animate = true) {
  state.scene = scene;
  state.selected = scene === "singapore" ? {type: "port", id: "singapore"} : null;
  state.comparison = null;
  state.open = true;
  const presetLayer = scene === "malacca" || scene === "singapore" ? "shipping" : "terrain";
  state.layer = presetLayer;
  for (const button of $$("[data-scene]")) button.setAttribute("aria-pressed", String(button.dataset.scene === scene));
  renderLayerControls();
  renderInspector();
  if (!ready) return;
  applyExploreLayer();
  const {bounds, ...camera} = atlasScenes[scene];
  const options = {...camera, padding: padding(), duration: animate ? duration(1350) : 0};
  if (bounds) engine.fitBounds(bounds, options);
  else engine.map.easeTo(options);
}

function focusSelected(type, id) {
  if (!ready) return;
  const map = engine.map;
  const time = duration(900);
  if (type === "port") {
    const port = portById.get(id);
    map.flyTo({center: port.point, padding: {...padding(), top: 0, bottom: 0}, zoom: Math.max(map.getZoom(), 8.9), pitch: 38, duration: time});
    return;
  }
  if (type === "city") {
    map.flyTo({center: cityById.get(id).geometry.coordinates, padding: padding(), zoom: 7.3, pitch: 30, duration: time});
    return;
  }
  if (type === "region") {
    map.flyTo({center: [143, 60.8], padding: padding(), zoom: matchMedia("(max-width: 650px)").matches ? 2.3 : 3.0, pitch: 12, bearing: 0, duration: time});
    return;
  }
  const country = countryById.get(id);
  const desktopZoom = country.rank < 3 ? 3.9 : country.rank < 5 ? 5.2 : 7;
  map.flyTo({center: country.label, padding: padding(), zoom: desktopZoom, pitch: 13, bearing: 0, duration: time});
}

function selectPlace({type, id}, focus = false) {
  if (state.layer === "regional") {
    if (type === "regional-stat") {
      const [a, b] = state.regional.ids;
      state.regional.ids = [id, id === b ? a : b];
      state.open = true;
      refreshAtlasRegional();
      return;
    }
    if (!focus) return;
    setLayer("terrain");
  }
  if (type === "country" && !countryById.has(id)) return;
  state.open = true;
  if (type === "port" || type === "strait") {
    if (state.layer !== "shipping") setLayer("shipping");
  }
  if (type === "city" && ["economy", "forest"].includes(state.layer)) setLayer("terrain");
  const compare = state.comparison;
  if (compare && (compare.type === type || (compare.type === "country" && type === "region"))) {
    if (compare.ids[0] !== id) compare.ids[1] = id;
  } else {
    state.comparison = null;
    state.selected = {type, id};
  }
  if (type === "country" || type === "region") loadStatisticsHistory();
  renderInspector();
  if (focus) focusSelected(type, id);
}

function yearControl() {
  return `<label class="year-control">${tr("年度", "Year")}
    <select data-year aria-label="${tr("港口统计年度", "Port statistics year")}">
      <option value="2025" ${state.year === 2025 ? "selected" : ""}>2025</option>
      <option value="2024" ${state.year === 2024 ? "selected" : ""}>2024</option>
    </select>
  </label>`;
}

function routeBody() {
  const {oil, worldOil, period} = fieldwork.strait;
  return `
    <h2>${tr("马六甲海峡", "Malacca Strait")}</h2>
    <p class="subhead">${tr("印度洋、南海及西太平洋之间的海上通道", "A sea passage between the Indian Ocean, South China Sea and western Pacific")}</p>
    <div class="focus-stat">
      <div class="metric-number">${tr(format(oil * 100), format(oil, 1))}</div>
      <div class="metric-unit">${tr(`万桶 / 日 · ${period}`, "Million barrels a day · First half of 2025")}</div>
    </div>
    <p>${tr(`该海峡通过的原油及石油产品流量，约占同期全球海运石油流量的 ${format(oil / worldOil * 100)}%。`,
      `Crude oil and petroleum products moving through the strait accounted for about ${format(oil / worldOil * 100)}% of global seaborne oil flows in the same period.`)}</p>
    ${sourceLink("eia", tr("核对 EIA 石油流量表", "Check the EIA oil flow table"), "source-link")}
    <p class="fine">${tr("金色虚线为地图尺度的航道示意。航线规划请查阅航海资料。", "The dashed gold line shows the approximate channel. Consult nautical charts for navigation.")}</p>
    ${sourceLink("straitrep", tr("查看海峡船舶报告制度", "See the vessel reporting system"), "source-link")}
    ${state.scene === "overview" ? enterMalacca() : portDirectory()}`;
}

function enterMalacca() {
  return `<div class="inline-actions"><button class="primary" data-scene="malacca">${tr("进入马六甲海峡", "Enter Malacca Strait")}</button></div>`;
}

function portDirectory() {
  const options = fieldwork.ports.map((port) => (
    `<button type="button" data-port="${port.id}"><span>${escape(placeName(port))}</span><span>${shortTEU(port.throughput[state.year])}</span></button>`
  )).join("");
  return `<div class="section-bar"><h3>${tr("样区港口 · 百万 TEU", "Sample ports · Million TEU")}</h3>${yearControl()}</div><div class="port-list">${options}</div>`;
}

function surfaceDirectory(current) {
  const options = atlasCloseupViews.filter(({id}) => id !== current);
  if (!options.length) return "";
  return `<details class="surface-directory">
    <summary>${tr("地图近景", "Map close-ups")}</summary>
    <div class="port-list">${options.map(({id, label}) =>
      `<button type="button" data-scene="${id}">${escape(localized(label))}</button>`).join("")}</div>
  </details>`;
}

function surfacePanel(area) {
  const facility = area.facilities?.[0];
  const subtitle = facility ? tr("卫星地表分类 · ESA WorldCover 2021", "Satellite land cover · ESA WorldCover 2021")
    : tr("山地地形", "Mountain terrain");
  return `<section data-surface-scene="${area.id}">
    <h2>${localized(area.label)}</h2>
    <p class="subhead">${subtitle}</p>
    <p>${localized(area.detail)}</p>
    <div class="inline-actions">
      <a class="primary surface-play" href="?market=${area.start}${facility ? `&amp;facility=${facility.id}` : ""}">${tr("进入经营地图", "Play this corridor")}</a>
    </div>
    ${surfaceDirectory(area.id)}
    ${facility ? sourceLink("worldCover", undefined, "source-link") : sourceList(area.sources)}
  </section>`;
}

function defaultPanel() {
  const metric = metricForLayer();
  if (metric) {
    return `<h2>${localized(atlasStatMetrics[metric].name)}</h2>
      <p class="subhead">${tr("亚太年度统计", "Asia–Pacific annual statistics")} · ${state.statistics.year}</p>
      <p>${localized(atlasStatMetrics[metric].note)}</p>
      <p class="fine">${tr("选择地图上的地区，查看历年趋势或对比两地。", "Select a region on the map to view its trend or compare two places.")}</p>
      ${atlasStatLinks(atlasStatSource("CHN", metric))}`;
  }
  const closeup = atlasCloseupViews.find(({id}) => id === state.scene);
  if (closeup) return surfacePanel(closeup);
  if (state.scene === "overview") {
    return `
      <h2>${tr("马六甲海峡", "Malacca Strait")}</h2>
      <p class="subhead">${tr("首个详绘样区", "Detailed study area")}</p>
      <p>${tr("从亚太全景进入马来半岛与苏门答腊岛之间的海峡，沿航道查看五座港口和逐年吞吐量。", "Zoom into the passage between the Malay Peninsula and Sumatra to examine five ports and compare annual throughput.")}</p>
      <div class="focus-stat">
        <div class="metric-number">${tr(format(fieldwork.strait.oil * 100), format(fieldwork.strait.oil, 1))}</div>
        <div class="metric-unit">${tr(`万桶 / 日 · ${fieldwork.strait.period}海运石油流量`, "Million barrels a day · Seaborne oil in H1 2025")}</div>
      </div>
      ${enterMalacca()}
      ${surfaceDirectory()}
      ${sourceLink("eia", tr("来源 · 美国能源信息署", "Source · US Energy Information Administration"), "source-link")}`;
  }
  return `
    <h2>${tr("马六甲海峡", "Malacca Strait")}</h2>
    <p class="subhead">${tr("从安达曼海到新加坡海峡", "From the Andaman Sea to the Singapore Strait")}</p>
    <p>${tr("点击金色航道查看海峡流量，点击地图上的港口或下方名称比较集装箱吞吐量。", "Select the gold lane for strait traffic or pick a port to compare container throughput.")}</p>
    ${portDirectory()}
    <div class="inline-actions"><button class="secondary" data-scene="singapore">${tr("飞到新加坡近景", "Fly to Singapore")}</button></div>`;
}

function portShare(port, year) {
  if (port.transshipment?.[year] != null) return percent(port.transshipment[year] / port.throughput[year] * 100);
  return port.approximateShare?.[year] == null ? tr("未列", "Not reported")
    : tr(`约 ${port.approximateShare[year]}%`, `About ${port.approximateShare[year]}%`);
}

function yearChange(port) {
  return (port.throughput[2025] / port.throughput[2024] - 1) * 100;
}

function signedChange(change) {
  return `${change > 0 ? "+" : ""}${percent(change)}`;
}

function portPanel(port) {
  const {year} = state;
  const change = yearChange(port);
  const country = port.id === "singapore" ? tr("新加坡", "Singapore") : tr("马来西亚", "Malaysia");
  const [scope, note] = tr([port.scope, port.note], englishPorts[port.id]);
  return `
    <h2>${escape(placeName(port))}</h2>
    <p class="subhead">${escape(alternateName(port))} · ${country}</p>
    <div class="focus-stat">
      <div class="section-bar">
        <div><div class="metric-number" title="${format(port.throughput[year])} TEU${port.source === "mpa" ? tr("（按发布精度换算）", " (rounded as published)") : ""}">${shortTEU(port.throughput[year])}</div>
        <div class="metric-unit">${tr("百万 TEU · 全年集装箱吞吐量", "Million TEU · Annual container throughput")}</div></div>
        ${yearControl()}
      </div>
    </div>
    <dl class="kv">
      <dt>${tr("中转箱量比例", "Transshipment share")}</dt><dd>${portShare(port, year)}</dd>
      ${year === 2025 ? `<dt>${tr("较 2024 年", "Change from 2024")}</dt><dd class="${change < 0 ? "negative" : "positive"}">${signedChange(change)}</dd>` : ""}
    </dl>
    <p class="fine">${escape(scope)}</p>
    <p>${escape(note)}</p>
    <div class="inline-actions">
      <button class="primary" data-action="compare">${tr("对比港口", "Compare Ports")}</button>
      <button class="secondary" data-action="locate">${tr("定位港口", "Locate port")}</button>
      <button class="secondary" data-action="return-scene">${tr("港口列表", "Port list")}</button>
    </div>
    ${sourceLink(port.source + year, undefined, "source-link")}`;
}

function countryPanel(country) {
  const {id} = country;
  const {year, status} = state.statistics;
  const subtitle = id === "RFE" ? tr("远东联邦管区 · 俄罗斯", "Far Eastern Federal District · Russia")
    : id === "RUS" ? tr("俄罗斯全国统计", "Russia-wide statistics") : escape(alternateName(country));
  return `
    <h2>${escape(placeName(country))}</h2>
    <p class="subhead">${subtitle}</p>
    <div class="inline-actions">
      <button class="primary" data-action="compare">${tr("对比地区", "Compare Regions")}</button>
      <button class="secondary" data-action="locate">${tr("地图定位", "Locate on map")}</button>
      ${id === "RFE" ? `<button class="secondary" data-country="RUS">${tr("俄罗斯全国", "Russia-wide")}</button>` : ""}
      ${id === "RUS" ? `<button class="secondary" data-region="RFE">${tr("远东管区", "Far Eastern district")}</button>` : ""}
      ${id === "AUS" ? `<button class="secondary" data-open-corridor data-corridor-scenario="apac-steel">${tr("经营澳洲原料港", "Manage Australian bulk ports")}</button>` : ""}
      ${id === "IND" ? `<button class="secondary" data-open-corridor data-corridor-scenario="apac-stock">${tr("经营奥迪沙", "Manage Odisha")}</button>` : ""}
    </div>
    ${atlasStatStudy([id], studyMetric(), year, status)}`;
}

function cityPanel(id) {
  const city = cityById.get(id);
  const place = city.properties;
  const [lon, lat] = city.geometry.coordinates;
  return `
    <h2>${escape(placeName(place))}</h2>
    <p class="subhead">${escape(alternateName(place))} · ${tr("城市节点", "City")}</p>
    <dl class="kv"><dt>${tr("坐标", "Coordinates")}</dt><dd>${Math.abs(lat).toFixed(2)}°${lat < 0 ? "S" : "N"} · ${Math.abs(lon).toFixed(2)}°${lon < 0 ? "W" : "E"}</dd></dl>
    <div class="inline-actions"><button class="secondary" data-action="locate">${tr("定位城市", "Locate city")}</button></div>
    ${sourceLink("naturalEarth", tr("Natural Earth 城市点位", "Natural Earth city location"), "source-link")}`;
}

function compareSelects(title, candidates, ids) {
  return `<div class="comparison-selects">${ids.map((id, index) => (
    `<label>${title} ${index === 0 ? "A" : "B"}
      <select data-compare-index="${index}" aria-label="${title} ${index === 0 ? "A" : "B"}">
        <option value="">${tr(`选择${title}`, `Select ${title.toLowerCase()}`)}</option>
        ${candidates.map((candidate) => `<option value="${escape(candidate.id)}"
          ${candidate.id === id ? "selected" : ""} ${candidate.id === ids[1 - index] ? "disabled" : ""}>${escape(placeName(candidate))}</option>`).join("")}
      </select>
    </label>`
  )).join("")}</div>`;
}

function compareBars(rows) {
  const max = Math.max(...rows.map((row) => row[1] || 0), 1);
  return `<div class="compare-bars">${rows.map(([label, value, display]) => `
    <div class="compare-bar">
      <div class="compare-bar-label"><span>${escape(label)}</span><strong>${escape(display)}</strong></div>
      <div class="compare-bar-track" aria-hidden="true"><i style="width:${value == null ? 0 : value / max * 100}%"></i></div>
    </div>`).join("")}</div>`;
}

function comparePortPanel(ids) {
  const {year} = state;
  const selected = ids.map((id) => portById.get(id));
  const pair = selected.every(Boolean);
  const picks = selected.filter(Boolean);
  const dominant = pair && [...picks].sort((a, b) => b.throughput[year] - a.throughput[year]);
  const multiple = pair ? format(dominant[0].throughput[year] / dominant[1].throughput[year], 2) : "";
  const volumeLine = pair ? tr(`${dominant[0].name}的吞吐量约为${dominant[1].name}的 ${multiple} 倍。`,
    `${dominant[0].en} handled about ${multiple} times the volume of ${dominant[1].en}.`) : "";
  return `
    <h2>${tr("港口对比", "Port Comparison")}</h2>
    <p class="subhead">${tr("同一公历年 · 全年集装箱吞吐量", "Annual container throughput · Same calendar year")}</p>
    ${compareSelects(tr("港口", "Port"), fieldwork.ports, ids)}
    <div class="section-bar"><h3>${tr("百万 TEU", "Million TEU")}</h3>${yearControl()}</div>
    ${compareBars(picks.map((port) => [placeName(port), port.throughput[year], shortTEU(port.throughput[year])]))}
    ${pair ? `
      <table class="compare-table" aria-label="${tr("港口结构指标", "Port indicators")}">
        <tbody>
          <tr><th scope="row">${tr("中转比例", "Transshipment")}</th>${picks.map((port) => `<td>${portShare(port, year)}</td>`).join("")}</tr>
          ${year === 2025 ? `<tr><th scope="row">${tr("较 2024 年", "Change from 2024")}</th>${picks.map((port) => `<td>${signedChange(yearChange(port))}</td>`).join("")}</tr>` : ""}
        </tbody>
      </table>
      <p class="insight">${escape(volumeLine)}</p>
    ` : `<p class="fine">${tr("选择第二座港口，或在地图上点另一座港口。", "Select a second port here or on the map.")}</p>`}
    ${picks.length ? `<p class="fine">${picks.map((port) => `${escape(placeName(port))} · ${escape(tr(port.scope, englishPorts[port.id][0]).split(" · ")[0])}`).join("<br>")}</p>` : ""}
    <div class="inline-actions"><button class="secondary" data-action="back">${tr("返回港口详情", "Back to port details")}</button></div>
    ${sourceList(picks.map((port) => port.source + year))}`;
}

function compareCountryPanel(ids) {
  const {year, status} = state.statistics;
  const options = [...atlasStatRegions.values()].sort((a, b) => placeName(a).localeCompare(placeName(b), locale()));
  return `
    <h2>${tr("地区对比", "Region Comparison")}</h2>
    ${compareSelects(tr("地区", "Region"), options, ids)}
    ${ids.every(Boolean) ? "" : `<p class="fine">${tr("选择第二个地区，或在地图上点另一个地区。", "Select a second region here or on the map.")}</p>`}
    ${atlasStatStudy(ids, studyMetric(), year, status)}
    <div class="inline-actions"><button class="secondary" data-action="back">${tr("返回地区详情", "Back to region details")}</button></div>`;
}

function paintStatisticsChart() {
  const canvas = $("#inspector [data-stat-chart]");
  if (canvas) drawAtlasStatChart(canvas, state.comparison?.ids || [state.selected?.id], studyMetric(), state.statistics.year);
}

function renderInspector(keepScroll = false) {
  if (state.mode === "corridor" && typeof renderCorridor !== "undefined") {
    renderCorridor();
    return;
  }
  if (state.mode === "develop") {
    renderDevelopment();
    return;
  }
  if (state.layer === "regional") {
    const inspector = $("#inspector");
    const scroll = inspector.scrollTop;
    const slot = document.activeElement?.dataset?.regionalSlot;
    const expanded = inspector.querySelector(".regional-study details[open]");
    const loaded = state.regional.status === "ready";
    showInspector(tr("地方经济", "Regional economies"), loaded ? atlasRegionalStudy(state.regional, {locate: true}) : atlasRegionalLoading());
    if (expanded) inspector.querySelector(".regional-study details")?.setAttribute("open", "");
    if (keepScroll) inspector.scrollTop = scroll;
    if (slot != null) inspector.querySelector(`[data-regional-slot="${slot}"]`)?.focus({preventScroll: true});
    if (ready) engine.highlight(null, []);
    return;
  }
  const selection = state.selected;
  let body = "";
  let label = tr("地区导览", "Regional guide");
  if (state.comparison) {
    const {type, ids} = state.comparison;
    label = tr("数据对比", "Data comparison");
    body = type === "port" ? comparePortPanel(ids) : compareCountryPanel(ids);
  } else if (selection?.type === "port") {
    label = tr("港口档案", "Port profile");
    body = portPanel(portById.get(selection.id));
  } else if (selection?.type === "country" || selection?.type === "region") {
    label = tr("地区档案", "Regional profile");
    body = countryPanel(atlasStatRegions.get(selection.id));
  } else if (selection?.type === "strait") {
    label = tr("航道档案", "Shipping lane");
    body = routeBody();
  } else if (selection?.type === "city") {
    label = tr("城市位置", "City location");
    body = cityPanel(selection.id);
  } else {
    body = defaultPanel();
  }
  const selectedIndex = document.activeElement?.dataset?.compareIndex;
  const selectedYear = document.activeElement?.hasAttribute("data-year");
  const selectedStat = document.activeElement?.dataset?.statControl === "study"
    ? document.activeElement.hasAttribute("data-stat-year") ? "data-stat-year" : "data-stat-metric" : null;
  const inspector = $("#inspector");
  const scroll = inspector.scrollTop;
  const openDetails = keepScroll ? [...inspector.querySelectorAll("[data-stat-details][open]")]
    .map((element) => element.dataset.statDetails) : [];
  showInspector(label, body);
  for (const name of openDetails) inspector.querySelector(`[data-stat-details="${name}"]`)?.setAttribute("open", "");
  if (keepScroll) inspector.scrollTop = scroll;
  if (selectedIndex != null) inspector.querySelector(`[data-compare-index="${selectedIndex}"]`)?.focus({preventScroll: keepScroll});
  if (selectedYear) inspector.querySelector("[data-year]")?.focus();
  if (selectedStat) inspector.querySelector(`[${selectedStat}]`)?.focus({preventScroll: true});
  paintStatisticsChart();
  if (ready) {
    const type = state.comparison?.type || selection?.type;
    const ids = state.comparison?.ids.filter(Boolean) || (selection ? [selection.id] : []);
    engine.highlight(type, ids);
  }
}

function showInspector(label, body) {
  $("#inspector").innerHTML = `
    <div class="inspector-head">
      <span>${label}</span>
      <button type="button" data-action="toggle" aria-label="${state.open ? tr("收起详情", "Collapse details") : tr("展开详情", "Expand details")}" aria-expanded="${state.open}">${state.open ? "−" : "+"}</button>
    </div>
    <div class="inspector-body" ${state.open ? "" : "hidden"}>${body}</div>`;
}

function changeCameraControls(map) {
  $("#compass").style.setProperty("--needle-angle", `${-map.getBearing()}deg`);
  const scale = $("#scale");
  const metersPerPixel = 40075016.7 * Math.cos(map.getCenter().lat * Math.PI / 180) / (512 * 2 ** map.getZoom());
  const maximum = 98 * metersPerPixel;
  const place = 10 ** Math.floor(Math.log10(maximum));
  const meters = [5, 2, 1].find((value) => value * place <= maximum) * place;
  scale.textContent = meters >= 1000 ? `${meters / 1000} km` : `${meters} m`;
  scale.style.width = `${meters / metersPerPixel}px`;
  if (state.mode === "corridor") syncCorridorMapScaleLabel();
}

function updateViewControls(mode, status) {
  atlasViewMode = mode;
  atlasViewStatus = status;
  const isTerrain = mode === "3d";
  const loading = status === "loading";
  const button = $("#pitch");
  const label = loading ? tr("取消加载 3D", "Cancel loading 3D")
    : isTerrain ? tr("切换到 2D", "Switch to 2D") : tr("切换到 3D", "Switch to 3D");
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-pressed", String(isTerrain));
  button.title = label;
  button.textContent = loading ? "…" : isTerrain ? "2D" : "3D";
  $("#compass").disabled = !isTerrain;
  $(".mouse-help").textContent = isTerrain ? localized(interfaceLabels.mouse)
    : tr("拖动平移 · 滚轮缩放", "Drag to pan · Scroll to zoom");
  const message = $("#view-status");
  message.hidden = status === "ready";
  message.textContent = loading ? tr("正在加载三维地形", "Loading 3D terrain") : status === "unavailable"
    ? tr("可以继续使用二维地图。点按 3D 重试。", "Keep playing in 2D. Select 3D to try again.") : "";
}

const catalog = [
  ...fieldwork.ports.map(({id, name, en}) => ({type: "port", id, name, en, group: ["港口", "Port"]})),
  ...atlasCloseupViews.map(({id, label: [name, en]}) => ({type: "surface", id, name, en, group: ["地图近景", "Map close-up"]})),
  {type: "region", id: "RFE", name: "俄罗斯远东", en: "Russian Far East", group: ["地区", "Region"]},
  ...countries.map(({properties}) => ({type: "country", ...properties, group: ["国家或地区", "Country or territory"]})),
  ...geography.cities.features.map(({properties}) => ({type: "city", ...properties, group: ["城市", "City"]})),
];

function searchResults() {
  const query = $("#search").value.trim().toLowerCase();
  const inGame = state.mode === "develop";
  const corridor = state.mode === "corridor" && typeof corridorCatalog !== "undefined";
  const searchCatalog = corridor ? corridorCatalog() : inGame ? developmentCatalog() : catalog;
  const suggestions = corridor ? searchCatalog.map(({id}) => id) : inGame ? Object.keys(developmentRegions) : ["CHN", "RFE", "KAZ", "singapore", "klang", "pelepas"];
  const results = query ? searchCatalog.filter((item) => (
    [item.name, item.en, item.id].some((name) => String(name).toLowerCase().includes(query))
  )).slice(0, 10) : suggestions.map((id) => searchCatalog.find((item) => item.id === id)).filter(Boolean);
  $("#search-results").innerHTML = results.length ? results.map((result) => (
    `<button type="button" data-result-type="${result.type}" data-result-id="${escape(result.id)}" data-owner="${escape(result.owner)}"><span>${escape(placeName(result))}</span><small>${localized(result.group)}</small></button>`
  )).join("") : `<p class="fine" role="status">${tr("未查到地点", "No matching places")}</p>`;
}

function showSources() {
  $("#sources-body").innerHTML = `
    <h3>${tr("地形与地名", "Terrain and place names")}</h3>
    <p>${tr("Mapzen 汇编公开高程数据，Natural Earth II 提供底图色调。阴影使用连续的高程样本计算，细地形覆盖区边缘逐步过渡到较粗地形。3D 陆地高差放大 1.38 倍。",
      "Mapzen combines public elevation datasets and Natural Earth II supplies land colors. Shading uses continuous elevation samples. Regions with detailed terrain blend into broader terrain at their edges. 3D land relief is exaggerated 1.38×.")}</p>
    ${sourceList(["terrain", "terrainInputs", "landColors", "naturalEarth"])}
    <p class="fine">${tr("亚太高程数据来自 Mapzen Terrain Tiles。全球数据源包括 USGS 的 GMTED2010、SRTM 和 NOAA 的 ETOPO1。澳大利亚地形 © Commonwealth of Australia（Geoscience Australia），2017。新西兰地形 © Crown copyright（Land Information New Zealand and the New Zealand Government），2011。",
      "Asia–Pacific elevation is derived from Mapzen Terrain Tiles, including USGS GMTED2010 and SRTM, and NOAA ETOPO1. Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017. New Zealand terrain data © Crown copyright, Land Information New Zealand and the New Zealand Government, 2011.")}
      <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener noreferrer">${tr("高程数据完整致谢", "Full elevation credits")}</a></p>
    <p>${tr("亚太湖泊与水库使用 Natural Earth 的 1∶1000 万数据，放大时按视野加载。伊塞克湖、卡普恰盖水库、阿拉湖与艾比湖采用 ESA WorldCover 2021 年的永久水面分类。",
      "Asia–Pacific lake and reservoir outlines use Natural Earth’s 1:10 million data and load as you zoom. Issyk-Kul, Kapchagay Reservoir, Alakol and Ebinur use ESA WorldCover’s 2021 permanent water classification.")}</p>
    ${sourceList(["naturalEarthLakes"])}
    <p>${tr("阿拉木图到阿腾科里及多斯特克的线路示意采用 HOT 提供的 2026 年 10 月 12 日 OpenStreetMap 铁路快照。",
      "The indicative routes from Almaty to Altynkol and Dostyk follow HOT’s 12 October 2026 OpenStreetMap railway snapshot.")}</p>
    ${sourceList(["kazakhRailGeometry", "openStreetMap"])}
    <p class="fine">${tr("© OpenStreetMap 贡献者。简化后的线路坐标按开放数据库许可提供。", "© OpenStreetMap contributors. Simplified route coordinates are available under the Open Database License.")}
      <a href="assets/kazakhstan-railways.geojson" download>${tr("线路 GeoJSON", "Route GeoJSON")}</a>
      <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL 1.0</a></p>
    <h3>${tr("地表与岸线近景", "Land cover and shoreline close-ups")}</h3>
    <p>${tr("马六甲三片样区以及中亚、东北亚的铁路与港口近景采用 ESA WorldCover 2021 年地表分类。水面、植被与建成区随缩放加载，2D 与 3D 共用底图。新加坡另用 2025 年 6 月岸线和水系图形补绘，包括大士港及樟宜一带的填海。",
      "The three Malacca areas and selected Central and Northeast Asian rail and port sites use ESA WorldCover 2021. Both views load the same water, vegetation and built-up detail on zoom. June 2025 survey polygons update Singapore’s shoreline and waterways, including reclamation around Tuas and Changi.")}</p>
    <p class="fine">© ESA WorldCover project 2021. Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.</p>
    <p class="fine"><a href="https://doi.org/10.5281/zenodo.7254221" target="_blank" rel="noopener noreferrer">Zanaga et al. (2022) · ESA WorldCover 10 m 2021 v200</a></p>
    <p class="fine">${tr("使用新加坡土地管理局的 National Map Polygon，经重新投影和着色。2026 年 11 月 28 日取得。", "Contains information from the Singapore Land Authority’s National Map Polygon, accessed 28 November 2026, reprojected and recoloured.")}
      ${sourceLink("singaporeOpenData")}</p>
    ${sourceList(["worldCover", "worldCoverLicence", "singaporeCoast"])}
    <h3>${tr("亚太统计", "Asia–Pacific statistics")}</h3>
    <p>${tr("12 项年度指标涵盖 2000–2024 年，底图标示每项指标在 59 个国家和地区中的覆盖。数据来自世界银行 WDI、台湾主计总处与户政司，并单列俄罗斯远东联邦管区的人口。地图上的灰色和趋势图中的断点表示缺值。",
      "Twelve annual indicators span 2000–2024. The map shows coverage across 59 countries and territories. Sources include World Bank WDI, Taiwan’s DGBAS and Household Registration, and Rosstat’s separate population series for the Far Eastern Federal District. Grey and gaps mark missing observations.")}</p>
    <p>${tr(`WDI 数据修订日期 ${atlasStatSnapshot.wdiRelease}。查看地区统计可打开指标原表和具体统计口径。`,
      `WDI revision ${atlasStatSnapshot.wdiRelease}. Open a regional profile to find the original table and its definition.`)}</p>
    <p class="fine">${tr("地图展示部分《世界发展指标》和年份，并转换显示单位。", "The atlas presents selected World Development Indicators and years with display units adapted for the map.")}
      <a href="https://datacatalog.worldbank.org/infrastructure-data/search/dataset/0037712/world-development-indicators" target="_blank" rel="noopener noreferrer">World Development Indicators · CC BY 4.0</a></p>
    <div class="stat-sources">${atlasStatLinks([
      ...atlasStatSource("CHN", "gdp"), ...atlasStatSource("TWN", "gdp"), ...atlasStatSource("TWN", "population"),
      ...atlasStatSource("RFE", "population"),
    ])}</div>
    <h3>${tr("港口与航道", "Ports and shipping lanes")}</h3>
    <p>${tr("五座港口使用公历年全港或港区的集装箱吞吐量。TEU 为二十英尺标准箱。新加坡原文以百万 TEU 报告，点位为码头群代表位置。中转比例为同港同年中转箱量除以总箱量，新加坡 2024 年采用官方约数。",
      "The five figures cover calendar-year throughput for each whole port or terminal district. TEU means twenty-foot equivalent unit. Singapore publishes totals in millions of TEU and its marker represents a terminal group. Transshipment share divides transshipment TEU by total TEU, using Singapore’s official estimate for 2024.")}</p>
    <p>${tr("金色虚线为航道示意。EIA 的日均流量包含原油和石油产品。", "The dashed gold line is indicative. The EIA’s daily flow estimate covers crude oil and petroleum products.")}</p>
    ${sourceList(["mpa2025", "mpa2024", "mot2025", "mot2024", "terminal", "pelepasLocation", "straitrep", "eia"])}
    <h3>${tr("发展模式资料", "Development sources")}</h3>
    <p>${tr("地区档案和具体地点提供原始资料链接，数据以 2024 年为基线。预算、用地、容量和回合结果是游戏设定。", "Region profiles link to 2024 baseline data and site evidence. Budgets, land slots, capacities and annual outcomes are simulation rules.")}</p>
    ${sourceList(["sgPeople", "sgAir", "johorPeople", "johorGDP", "sichuanGDP", "sichuanStats"])}
  `;
  $("#sources-dialog").showModal();
}

function openSearch() {
  const dialog = $("#search-dialog");
  if (dialog.open) return;
  $("#search").value = "";
  searchResults();
  dialog.showModal();
  $("#search").focus();
}

function renderChrome() {
  localizeChrome();
  updateCountryShapesStatus($("#country-shapes-status")?.dataset.status);
  updateViewControls(atlasViewMode, atlasViewStatus);
  $("#layer-buttons").innerHTML = layers.map(([id, label]) =>
    `<button type="button" data-layer="${id}" aria-pressed="false"><canvas class="layer-emblem" width="36" height="36" aria-hidden="true"></canvas>${localized(label)}</button>`,
  ).join("");
  for (const button of $$("[data-layer]")) drawEmblem(button.firstElementChild, button.dataset.layer);
  updateModeControls();
  renderLayerControls();
  renderInspector();
  if (ready) engine.setLabelLanguage();
}

function updateModeControls() {
  const playing = state.mode !== "explore";
  const corridor = state.mode === "corridor";
  if (ready) engine.setExploring?.(!playing);
  document.body.classList.toggle("development-mode", playing);
  document.body.classList.toggle("corridor-mode", corridor);
  if (playing) $("#legend").removeAttribute("data-statistics");
  $("#explore-layers").hidden = playing;
  $("#corridor-layers").hidden = !corridor;
  if (!corridor) closeCorridorMapTools();
  $("#scene-nav").hidden = playing;
  $("#development-nav").hidden = !playing;
  $("#development-dock").hidden = !playing || !(corridor ? typeof corridorRun !== "undefined" && corridorRun : developmentRun);
  const sound = corridor && typeof activeCorridorScenario !== "undefined" && activeCorridorScenario?.id === mainCorridorScenarioId &&
    typeof renderCorridorSoundControl === "function";
  if (sound) renderCorridorSoundControl();
  else $("#corridor-sound").hidden = true;
  $("#search").placeholder = corridor ? tr("地区、设施或路线", "Region, facility or route")
    : playing ? tr("开局地区或建设地点", "Starting region or project site") : localized(interfaceLabels.query);
  $("#search").setAttribute("aria-label", $("#search").placeholder);
  for (const button of $$("[data-mode]")) button.setAttribute("aria-pressed", String(button.dataset.mode === (playing ? "develop" : "explore")));
}

function updateCountryShapesStatus(status) {
  const notice = $("#country-shapes-status");
  if (!notice || !status || (notice.dataset.status === status && notice.lang === locale())) return;
  notice.dataset.status = status;
  notice.lang = locale();
  notice.hidden = status === "idle" || status === "ready";
  if (notice.hidden) return;
  notice.querySelector("span").textContent = status === "unavailable"
    ? tr("国家轮廓暂时不可用", "Country shapes are temporarily unavailable") : tr("正在加载国家轮廓", "Loading country shapes");
  const retry = $("#retry-country-shapes");
  retry.textContent = tr("重试", "Retry");
  retry.hidden = status !== "unavailable";
}

$("#retry-country-shapes")?.addEventListener("click", () => engine?.retryCountryShapes?.());

let exploreCamera;
let lastPlayMode = state.mode === "corridor" || readLocal("apac-atlas-play-mode") === "corridor" ? "corridor" : "develop";
let corridorAssets;
const corridorFileAssets = new Map();
const corridorScenarioAssets = new Map();
let openingCorridor = false;

const corridorLibraryButton = () => `<button type="button" class="secondary" data-open-campaigns aria-haspopup="dialog">
  ${tr("剧本与挑战", "Campaigns & challenges")}</button>`;

function corridorStartCard({title, intro}, action) {
  return `<button type="button" class="start-option" ${action}>
    <span><strong>${localized(title)}</strong><small>${localized(intro)}</small></span>
    <span class="start-action">${tr("进入", "Enter")}</span></button>`;
}

function corridorEntryButtons(current, compact = false) {
  const campaign = corridorCampaigns.find(({id}) => id === mainCorridorScenarioId);
  const action = `data-open-corridor data-corridor-scenario="${campaign.id}"`;
  const main = current === campaign.id ? "" : compact
    ? `<button type="button" class="secondary" ${action}>${localized(campaign.title)}</button>`
    : corridorStartCard(campaign, action);
  return main + corridorLibraryButton();
}

function showCorridorLibrary() {
  const dialog = $("#development-dialog");
  if (dialog.open || openingCorridor || (typeof corridorBusy !== "undefined" && corridorBusy) || developmentView.busy) return;
  const main = corridorCampaigns.find(({id}) => id === mainCorridorScenarioId);
  const tutorial = {title: ["快速开局", "Quick start"], intro: [
    "在新加坡—柔佛的前三年学会建设、预约和结算。", "Learn to build, book capacity and settle a turn in the first three years of Singapore–Johor.",
  ]};
  const campaignCard = (campaign) => corridorStartCard(campaign, `data-open-corridor data-corridor-scenario="${campaign.id}"`);
  const historical = corridorCampaigns.filter(({historical}) => historical);
  const other = corridorCampaigns.filter(({id, historical}) => id !== main.id && !historical);
  const categories = [
    ["challenges", tr("挑战", "Challenges")],
    ["history", tr("历史剧本", "Historical")],
    ["modern", tr("当代剧本", "Modern")],
  ];
  $("#development-title").textContent = tr("选择剧本", "Choose a campaign");
  $("#development-dialog-body").innerHTML = `<div class="campaign-library">
    <div class="start-list">${campaignCard(main)}${corridorStartCard(tutorial, "data-open-guide")}</div>
    <div class="development-tabs campaign-library-tabs" role="group" aria-label="${tr("剧本分类", "Campaign categories")}">
      ${categories.map(([id, label]) => `<button type="button" id="campaign-category-${id}" data-campaign-category="${id}"
        aria-controls="campaign-list-${id}" aria-pressed="${id === "challenges"}">${label}</button>`).join("")}
    </div>
    <section id="campaign-list-challenges" data-campaign-list="challenges" aria-labelledby="campaign-category-challenges">
      <label class="visually-hidden" for="campaign-library-search">${tr("搜索挑战", "Search challenges")}</label>
      <input id="campaign-library-search" type="search" autocomplete="off" aria-controls="campaign-challenge-results"
        placeholder="${tr("搜索挑战", "Search challenges")}">
      <div class="start-list" id="campaign-challenge-results">${corridorChallenges.map((challenge) => corridorStartCard(challenge,
        `data-open-corridor data-corridor-challenge="${challenge.key}"`)).join("")}</div>
      <p class="fine" role="status" data-campaign-no-results hidden>${tr("没有匹配的挑战。", "No matching challenges.")}</p>
    </section>
    <section id="campaign-list-history" data-campaign-list="history" aria-labelledby="campaign-category-history" hidden>
      <div class="start-list">${historical.map(campaignCard).join("")}</div>
    </section>
    <section id="campaign-list-modern" data-campaign-list="modern" aria-labelledby="campaign-category-modern" hidden>
      <div class="start-list">${other.map(campaignCard).join("")}</div>
    </section>
  </div>`;
  const library = dialog.querySelector(".campaign-library");
  const tabs = [...library.querySelectorAll("[data-campaign-category]")];
  const lists = library.querySelectorAll("[data-campaign-list]");
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      if (tab.getAttribute("aria-pressed") === "true") return;
      const category = tab.dataset.campaignCategory;
      for (const other of tabs) other.setAttribute("aria-pressed", String(other === tab));
      for (const list of lists) list.hidden = list.dataset.campaignList !== category;
      dialog.scrollTop = 0;
    });
  }
  const search = library.querySelector("#campaign-library-search");
  const empty = library.querySelector("[data-campaign-no-results]");
  const normalize = (text) => text.normalize("NFKC").toLowerCase();
  const challenges = [...library.querySelectorAll("[data-corridor-challenge]")].map(card => {
    const {key, side, title, intro} = corridorChallengeByKey(card.dataset.corridorChallenge);
    return {card, text: normalize([side, key.replaceAll("-", " "), ...title, ...intro].join(" "))};
  });
  search.addEventListener("input", () => {
    const terms = normalize(search.value).trim().split(/\s+/);
    for (const {card, text} of challenges) card.hidden = !terms.every(term => text.includes(term));
    empty.hidden = challenges.some(({card}) => !card.hidden);
  });
  dialog.showModal();
  dialog.scrollTop = 0;
  library.querySelector("button").focus({preventScroll: true});
}

function loadCorridorAsset(file) {
  if (corridorFileAssets.has(file)) return corridorFileAssets.get(file);
  const css = file.endsWith(".css");
  const element = document.createElement(css ? "link" : "script");
  element.id = file;
  if (css) {
    element.rel = "stylesheet";
    element.href = file;
  } else {
    element.src = file;
  }
  const pending = loadAtlasAsset(element).catch((error) => { corridorFileAssets.delete(file); throw error; });
  corridorFileAssets.set(file, pending);
  return pending;
}

function loadCorridorAssets() {
  if (!corridorAssets) {
    // A previously cached campaign catalog can still open using the original scripts.
    const files = typeof corridorCoreFiles === "undefined"
      ? ["corridor-data.js", "corridor-model.js", "corridor-storage.js", "corridor-view.js", "corridor-guide.js"]
      : corridorCoreFiles;
    const bundle = typeof corridorCoreBundle === "undefined" ? null : corridorCoreBundle;
    const style = loadCorridorAsset("corridor.css");
    const core = bundle && !files.some(file => corridorFileAssets.has(file))
      ? loadCorridorBundle(bundle, [files]) : loadCorridorGroups([files]);
    corridorAssets = Promise.all([style, core]).then(() => validateCorridorScenario(corridorScenario))
      .catch((error) => { corridorAssets = null; throw error; });
  }
  return corridorAssets;
}

async function loadCorridorGroups(groups) {
  for (const group of groups) await Promise.all(group.map(loadCorridorAsset));
}

function loadCorridorBundle(bundle, groups) {
  const files = groups.flat();
  const loading = loadCorridorAsset(bundle).catch(() => {
    for (const file of files) {
      if (corridorFileAssets.get(file) === loading) corridorFileAssets.delete(file);
    }
    return loadCorridorGroups(groups);
  });
  for (const file of files) corridorFileAssets.set(file, loading);
  return loading;
}

async function loadCorridorScenario(id) {
  const original = loadCorridorAssets();
  const campaign = corridorCampaigns.find((entry) => entry.id === id);
  if (!campaign?.files) return original;
  if (!corridorScenarioAssets.has(id)) {
    const load = (async () => {
      // Fetch scenario scripts alongside the common entry point. Execute dependency groups in order.
      const hints = preloadCorridorCampaign(campaign, corridorFileAssets);
      try {
        await original;
        const bundle = corridorStartupBundle(campaign, corridorFileAssets);
        await (bundle ? loadCorridorBundle(bundle, campaign.files) : loadCorridorGroups(campaign.files));
        return validateCorridorScenario(campaign.scenario());
      } finally {
        for (const link of hints) link.remove();
      }
    })().catch((error) => { corridorScenarioAssets.delete(id); throw error; });
    corridorScenarioAssets.set(id, load);
  }
  return corridorScenarioAssets.get(id);
}

async function openCorridor(resume = false, scenarioId, openWelcome = false, challenge = null, side = null, enrollPlaytest = false) {
  if (openingCorridor || (typeof corridorBusy !== "undefined" && corridorBusy)) return;
  openingCorridor = true;
  const previous = state.mode;
  try {
    const saved = resume ? readCorridorResume() : null;
    const scenario = await loadCorridorScenario(challenge ? corridorChallengeScenario(challenge) : saved?.scenarioId ?? scenarioId);
    if (state.mode !== previous) return;
    const welcome = openWelcome ? "guide" : scenario.id === guideScenarioId ? saved?.welcome ?? null : null;
    await initialiseCorridor(scenario, challenge?.side ?? saved?.side ?? side, {
      welcome, create: Boolean(challenge || side), branchId: challenge?.branchId ?? (welcome ? null : saved?.branchId), enrollPlaytest,
    });
    if (state.mode === previous) {
      state.open = true;
      setAtlasMode("corridor");
      return true;
    }
  } catch (error) {
    if (state.mode === previous) {
      if (state.mode === "corridor") corridorView.notice = "corridor-load";
      else developmentView.notice = "corridor-load";
      if (state.mode === "explore") setAtlasMode("develop");
      else renderInspector();
    }
    console.error(error);
  } finally {
    openingCorridor = false;
  }
}

function setAtlasMode(mode, animate = true) {
  const previous = state.mode;
  if (previous === "explore" && mode !== "explore" && ready) {
    const map = engine.map;
    exploreCamera = {center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), padding: map.getPadding()};
  }
  state.mode = mode;
  writeLocal("apac-atlas-mode", mode);
  if (mode !== "explore") {
    lastPlayMode = mode;
    writeLocal("apac-atlas-play-mode", mode);
  }
  if (previous === "corridor" && mode !== "corridor") {
    if (typeof closeCorridorAudio === "function") closeCorridorAudio();
    if (typeof cancelCorridorForecast === "function") cancelCorridorForecast();
    if (corridorView.protectionTest) closeCorridorProtectionTest();
    corridorView.contractImpact?.controller?.abort();
    if (typeof stopCorridorReplay === "function") stopCorridorReplay();
    clearCorridorOpening();
    if (ready) engine.setCorridor(null);
  }
  updateModeControls();
  if (mode === "corridor") {
    if (ready) engine.setDevelopment(false);
    renderCorridor();
    if (ready) focusCorridorEntry(animate);
    return;
  }
  if (mode === "develop") {
    renderLayerControls();
    renderDevelopment();
    if (ready) focusDevelopment(animate);
    return;
  }
  if (ready) {
    engine.setDevelopment(false);
    if (exploreCamera) {
      applyExploreLayer();
      renderLayerControls();
      renderInspector();
      engine.map.easeTo({...exploreCamera, duration: animate ? duration(700) : 0});
      return;
    }
  }
  showScene(state.scene, animate);
}

$("#corridor-sound").addEventListener("click", () => {
  if (state.mode === "corridor" && activeCorridorScenario?.id === mainCorridorScenarioId) toggleCorridorSound();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && typeof closeCorridorAudio === "function") closeCorridorAudio();
});

document.addEventListener("click", async (event) => {
  const chart = event.target.closest("[data-stat-chart]");
  if (chart) {
    setStatisticYear(atlasStatYearAtTap(chart, event.clientX));
    return;
  }
  const button = event.target.closest("button");
  if (!button) return;
  const {mode, scene, layer, action, port, country, region, resultType, resultId, owner, devAction, corridorAction} = button.dataset;
  if (button.id === "language") {
    language = language === "zh" ? "en" : "zh";
    writeLocal("apac-atlas-language", language);
    renderChrome();
  } else if (mode) {
    const target = mode === "develop" ? lastPlayMode : mode;
    if (target !== state.mode) {
      if (target === "corridor") await openCorridor(true);
      else setAtlasMode(target);
    }
  } else if (button.hasAttribute("data-open-campaigns")) {
    showCorridorLibrary();
  } else if (button.hasAttribute("data-open-guide") || button.hasAttribute("data-open-corridor")) {
    const guide = button.hasAttribute("data-open-guide");
    const dialog = button.closest("#development-dialog");
    dialog?.close();
    button.setAttribute("aria-busy", "true");
    try {
      const opened = await openCorridor(false, guide ? guideScenarioId : button.dataset.corridorScenario, guide,
        corridorChallengeByKey(button.dataset.corridorChallenge), button.dataset.corridorSide, button.hasAttribute("data-playtest-enroll"));
      if (opened) $("#corridor-guide-heading, #corridor-picker-heading, #corridor-start-heading, #corridor-challenge-heading, #corridor-first-build-heading, #corridor-paths-heading, #corridor-trade-challenge-heading")?.focus({preventScroll: true});
    } finally {
      button.removeAttribute("aria-busy");
    }
  } else if (corridorAction) {
    if (corridorAction !== "turn-capacity" && button.closest("#development-dock") &&
        typeof closeCorridorTurnOverview === "function") closeCorridorTurnOverview(false);
    await handleCorridorAction(corridorAction, button.dataset);
  } else if (devAction) {
    if (state.mode === "corridor" && typeof handleCorridorAction !== "undefined") await handleCorridorAction(devAction);
    else await handleDevelopmentAction(button.dataset);
  } else if (scene) showScene(scene);
  else if (layer) setLayer(layer);
  else if (button.hasAttribute("data-stat-retry")) loadStatisticsHistory(true);
  else if (button.hasAttribute("data-regional-retry")) void loadAtlasRegionalStatistics();
  else if (button.dataset.regionalLocate && ready) {
    const [lng, lat] = atlasRegionalData().records[button.dataset.regionalLocate].point;
    const map = engine.map;
    const nearest = lng + 360 * Math.round((map.getCenter().lng - lng) / 360);
    map.easeTo({center: [nearest, lat], zoom: 5.3, padding: padding(), duration: duration(600)});
  }
  else if (button.dataset.statSelect) {
    setStatisticMetric(button.dataset.statSelect);
    $(`[data-stat-select="${button.dataset.statSelect}"]`)?.focus({preventScroll: true});
  }
  else if (button.hasAttribute("data-sources")) showSources();
  else if (button.hasAttribute("data-close-dialog")) button.closest("dialog").close();
  else if (port) selectPlace({type: "port", id: port}, true);
  else if (country) selectPlace({type: "country", id: country});
  else if (region) selectPlace({type: "region", id: region});
  else if (resultType) {
    $("#search-dialog").close();
    if (resultType.startsWith("corridor-")) selectCorridorPlace({type: resultType, id: resultId}, true);
    else if (resultType === "surface") showScene(resultId);
    else if (resultType === "dev-region") await openDevelopment(resultId);
    else if (resultType === "dev-site") {
      if (developmentRun?.regionId !== owner && !await openDevelopment(owner, false)) return;
      chooseDevelopmentSite(resultId, true);
    } else selectPlace({type: resultType, id: resultId}, true);
  } else if (action === "corridor-turn-overview") {
    const expanded = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(expanded));
    if (button.getAttribute("aria-controls") === "corridor-turn-overview-panel") {
      syncCorridorMapInsets();
      if (expanded) $("#corridor-turn-overview-heading")?.focus({preventScroll: true});
    }
  } else if (action === "corridor-turn-overview-close") {
    closeCorridorTurnOverview();
  } else if (action === "toggle") {
    state.open = !state.open;
    renderInspector();
    $("[data-action=toggle]").focus({preventScroll: true});
  } else if (action === "compare") {
    const {type, id} = state.selected;
    state.comparison = {type: type === "region" ? "country" : type, ids: [id, ""]};
    renderInspector();
    $("[data-compare-index='1']").focus();
  } else if (action === "back") {
    state.comparison = null;
    renderInspector();
    $("[data-action=compare]").focus();
  } else if (action === "locate") {
    focusSelected(state.selected.type, state.selected.id);
  } else if (action === "return-scene") {
    showScene("malacca");
  }
});

document.addEventListener("change", (event) => {
  const element = event.target;
  if (element.id === "development-save-file") {
    void previewDevelopmentImport(element.files[0]);
  } else if (element.id === "corridor-save-file") {
    void previewCorridorImport(element.files[0]);
  } else if (element.id === "corridor-layer") {
    if (element.value === "hazard-risk") showCorridorHazardRisk();
    else if (element.value === "infrastructure") openCorridorInfrastructure();
    else if (element.value === "campaign-results") showCorridorCampaignResults();
    else {
      if ([corridorView.layer, element.value].some(layer => ["annual-change", "power", "campaign-results"].includes(layer))) {
        corridorView.selection = null;
      }
      corridorView.layer = element.value;
      renderCorridor({keepScroll: true});
    }
    $("#corridor-layer")?.focus({preventScroll: true});
  } else if (element.id === "corridor-contract-review") {
    void handleCorridorAction("market-cycle", {corridorId: element.value, corridorContractReview: true});
  } else if (element.id === "corridor-project-impact-year") {
    void handleCorridorAction("project-impact-year", {corridorId: element.value});
  } else if (element.id === "corridor-terminal-year" || element.id === "corridor-strait-year") {
    selectCorridorTerminalYear(element.value, element.id);
  } else if (element.id === "corridor-report-year") {
    corridorView.year = element.value ? Number(element.value) : null;
    if (["opening-impact", "annual-change"].includes(corridorView.layer) || corridorView.selection?.freightPath) corridorView.selection = null;
    renderCorridor({keepScroll: true});
    $("#corridor-report-year")?.focus();
  } else if (element.id === "corridor-rematch-market") {
    selectCorridorRematchMarket(element.value);
  } else if (["corridor-budget-year", "corridor-budget-region", "corridor-budget-source"].includes(element.id)) {
    if (corridorView.tab === "budget") changeCorridorBudget(element);
  } else if (element.id === "corridor-focus") {
    corridorView.area = element.value;
    if (activeCorridorScenario.theaterMarkers) {
      renderCorridor({keepScroll: true});
      $("#corridor-focus")?.focus({preventScroll: true});
    }
    focusCorridor();
  } else if (["corridor-offer", "corridor-fee", "corridor-duration", "corridor-booking-lots"].includes(element.id)) {
    updateCorridorOffer(element.id, element.value);
  } else if (element.hasAttribute("data-feeder-term")) {
    void updateCorridorFeederTerms(element);
  } else if (element.hasAttribute("data-corridor-product")) {
    void changeCorridorSource(element);
  } else if (element.hasAttribute("data-stock-warehouse")) {
    void changeCorridorStock(element);
  } else if (element.id === "corridor-dispatch-choice") {
    void handleCorridorAction("dispatch", {corridorId: element.value});
  } else if (element.id === "corridor-power-choice") {
    void handleCorridorAction("power-plan", {corridorId: element.value});
  } else if (["corridor-joint-project", "corridor-joint-share"].includes(element.id)) {
    updateCorridorJointOffer(element.id, element.value);
  } else if (["corridor-plan-a", "corridor-plan-b", "corridor-plan-year", "corridor-plan-map", "corridor-plan-followup",
    "corridor-plan-booking",
    "corridor-plan-assessment-dispatch", "corridor-plan-assessment-operation", "corridor-plan-closing-operation", "corridor-plan-order-operation",
    "corridor-plan-cash-operation", "corridor-plan-research-a", "corridor-plan-research-b",
    "corridor-plan-phase-two-a", "corridor-plan-phase-two-b"].includes(element.id) || element.hasAttribute("data-freight-schedule-year")) {
    updateCorridorPlanner(element.id, element.value);
  } else if (element.hasAttribute("data-corridor-opening-input") && corridorView.opening) {
    updateCorridorOpening(element);
  } else if (element.hasAttribute("data-year")) {
    state.year = Number(element.value);
    renderInspector();
  } else if (element.hasAttribute("data-compare-index")) {
    state.comparison.ids[Number(element.dataset.compareIndex)] = element.value;
    renderInspector();
  } else if (state.mode === "explore" && state.layer === "regional" && state.regional.status === "ready"
      && changeAtlasRegionalStudy(state.regional, element)) {
    refreshAtlasRegional();
  } else if (element.hasAttribute("data-stat-metric")) {
    setStatisticMetric(element.value);
  } else if (element.hasAttribute("data-stat-year")) {
    setStatisticYear(Number(element.value));
  } else if (element.hasAttribute("data-report-year")) {
    selectDevelopmentReport(Number(element.value));
  }
});

$("#search-open").addEventListener("click", openSearch);
$("#search").addEventListener("input", searchResults);
$("#search-dialog").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && document.activeElement === $("#search")) {
    event.preventDefault();
    $("#search-results button")?.click();
  }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const buttons = $$("#search-results button");
    if (!buttons.length) return;
    event.preventDefault();
    const current = buttons.indexOf(document.activeElement);
    const next = Math.max(0, Math.min(buttons.length - 1, current + (event.key === "ArrowDown" ? 1 : -1)));
    buttons[next].focus();
  }
});
const mapTools = $("#map-tools");

function closeCorridorMapTools(restoreFocus = false) {
  if (mapTools.getAttribute("aria-expanded") !== "true") return;
  mapTools.setAttribute("aria-expanded", "false");
  if (restoreFocus && mapTools.getClientRects().length) mapTools.focus({preventScroll: true});
}

mapTools.addEventListener("click", () => {
  if (mapTools.getAttribute("aria-expanded") === "true") {
    closeCorridorMapTools();
  } else {
    mapTools.setAttribute("aria-expanded", "true");
    $("#corridor-layers select, #corridor-layers button")?.focus({preventScroll: true});
  }
});
$("#corridor-layers").addEventListener("change", () => closeCorridorMapTools(true));
$("#corridor-layers").addEventListener("click", (event) => {
  if (event.target.closest("button")) closeCorridorMapTools();
});
document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest(".map-left")) closeCorridorMapTools();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mapTools.getAttribute("aria-expanded") === "true" && !$("dialog[open]")) {
    event.preventDefault();
    closeCorridorMapTools(true);
    return;
  }
  if (event.key === "Escape" && !$("dialog[open]") &&
      typeof closeCorridorTurnOverview === "function" && closeCorridorTurnOverview()) {
    event.preventDefault();
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !$("#sources-dialog").open && !$("#development-dialog").open) {
    event.preventDefault();
    openSearch();
  }
});

$("#zoom-in").addEventListener("click", () => engine?.map.zoomIn({duration: duration(420)}));
$("#zoom-out").addEventListener("click", () => engine?.map.zoomOut({duration: duration(420)}));
$("#compass").addEventListener("click", () => engine?.map.easeTo({bearing: 0, duration: duration(560)}));
$("#pitch").addEventListener("click", () => {
  closeCorridorMapTools();
  engine?.toggleView();
});
$("#grid").addEventListener("click", () => {
  if (!ready) return;
  state.grid = !state.grid;
  $("#grid").setAttribute("aria-pressed", String(state.grid));
  engine.toggleGrid(state.grid);
});

if (typeof ResizeObserver !== "undefined") {
  const dock = $("#development-dock");
  const atlas = $(".atlas");
  let frame = 0;
  let dockHeight;
  new ResizeObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const height = dock.offsetHeight;
      if (height === dockHeight) return;
      dockHeight = height;
      atlas.style.setProperty("--dock-height", `${height}px`);
    });
  }).observe(dock);
}

$("#inspector").addEventListener("toggle", ({target}) => {
  if (target.open && target.matches(".corridor-opening-account") && matchMedia("(max-width: 650px)").matches) {
    target.querySelector("[data-opening-entry]")?.scrollIntoView({block: "nearest"});
  }
}, true);

function buildAtlasRenderer(camera, insets = padding()) {
  return createAtlasRenderer($("#map"), {...camera, padding: insets},
    selectAtlasPlace, changeCameraControls, updateViewControls, updateCountryShapesStatus);
}

async function startAtlas() {
  updateModeControls();
  const playtestInvitation = atlasPlaytestSample?.startsWith("campaign-")
    ? state.mode === "corridor" && !guideLink && (corridorWelcomeOnEntry || readCorridorResume().welcome === "campaign")
    : atlasPlaytestSample;
  const playtest = playtestInvitation || readLocal(atlasPlaytestFlag) || readLocal(atlasReleasePlaytestFlag)
    ? loadCorridorAsset("atlas-playtest.js")
      .then(() => createAtlasPlaytest(atlasPlaytestSample, atlasPlaytestFlag)).catch(() => null)
    : null;
  let earlyMap;
  let earlyBounds;
  if (state.mode === "corridor") {
    try {
      const saved = readCorridorResume();
      const entryWelcome = guideLink || atlasPlaytestSample?.startsWith("onboarding-") ? "guide" : "campaign";
      const startupScenario = corridorWelcomeOnEntry ? guideScenarioId : directCorridor ? corridorLink.scenario : saved.scenarioId;
      const startupWelcome = corridorWelcomeOnEntry ? entryWelcome : !directCorridor && startupScenario === guideScenarioId ? saved.welcome : null;
      if (startupWelcome === "campaign" && !navigator.connection?.saveData) {
        preloadCorridorCampaign(corridorCampaigns.find(({id}) => id === mainCorridorScenarioId));
      }
      const starterFile = corridorChallengeStarterFile(challengeLink);
      if (starterFile && saved.branchId !== challengeLink.branchId) {
        void loadCorridorAsset(starterFile).catch(() => null);
      }
      const scenario = await loadCorridorScenario(startupScenario);
      const welcome = corridorWelcomeOnEntry ? entryWelcome : !directCorridor && scenario.id === guideScenarioId ? saved.welcome : null;
      const side = welcome ? null : directCorridor ? corridorLink.side === "choose" ? null : corridorLink.side : saved.side;
      const branchId = challengeLink?.branchId ?? (!directCorridor && !welcome ? saved.branchId : null);
      if (scenario.branchSaves && corridorChallengeBySlot(branchId, side)) {
        earlyBounds = scenario.focusAreas?.[scenario.regions[side].focus]?.bounds ?? scenario.bounds;
        // Request map tiles while the checkpoint is being read or reconstructed.
        try {
          earlyMap = buildAtlasRenderer({bounds: earlyBounds, maxZoom: scenario.maxZoom}, padding(scenario, true));
        } catch {
          earlyMap = null;
        }
      }
      if (playtest) atlasPlaytest = await playtest;
      await initialiseCorridor(scenario, side, {create: Boolean(directCorridor && side != null), welcome,
        branchId});
      writeLocal("apac-atlas-mode", "corridor");
      writeLocal("apac-atlas-play-mode", "corridor");
    } catch (error) {
      state.mode = lastPlayMode = "develop";
      developmentView.notice = "corridor-load";
      console.error(error);
    }
  }
  try {
    await initialiseDevelopment();
  } catch {
    developmentView.notice = "save-error";
  }
  if (playtest && !atlasPlaytest) atlasPlaytest = await playtest;
  const region = developmentRegions[developmentRun?.regionId];
  const bounds = state.mode === "corridor" ? corridorCameraBounds()
    : state.mode === "develop" ? region?.hubBounds || region?.bounds || gamePickerBounds
      : regionalLink ? atlasRegionalBounds : atlasScenes[state.scene].bounds;
  const maxZoom = state.mode === "corridor" ? activeCorridorScenario.maxZoom
    : state.mode === "develop" ? region?.maxZoom : atlasScenes[state.scene].maxZoom;
  const openingSite = state.mode === "corridor" && corridorOpeningMapSite();
  if (openingSite) renderCorridor();
  try {
    const localCamera = state.mode === "explore" && atlasScenes[state.scene].center
      ? atlasScenes[state.scene] : {bounds, maxZoom, center: openingSite?.point};
    engine = earlyMap ?? buildAtlasRenderer(localCamera);
    if (earlyMap && bounds !== earlyBounds) {
      const options = {...localCamera, padding: padding(), duration: 0};
      if (bounds) engine.fitBounds(bounds, options);
      else engine.map.jumpTo(options);
    }
    ready = true;
    $("#map-status").hidden = true;
  } catch (error) {
    $("#map-status").dataset.text = "map-error";
    console.error(error);
  }
  if (statLink) loadStatisticsHistory();
  if (regionalLink) {
    void loadAtlasRegionalStatistics().then(() => {
      if (!ready || state.mode !== "explore" || state.layer !== "regional" ||
          state.regional.status !== "ready" || query.get("a") !== state.regional.ids[0]) return;
      engine.fitBounds(atlasRegionalSelectionBounds(state.regional.ids), {padding: padding(), maxZoom: 6.5, duration: 0});
    });
  }
  renderChrome();
  if (ready && state.mode === "corridor" && corridorRun) {
    const facility = directCorridor && query.get("facility");
    const focused = facility && focusCorridorFacility(facility, false);
    const applied = engine.map.getPadding();
    // The first map can load relief tiles before the campaign controls have their final size.
    if (!focused && Object.entries(padding()).some(([edge, value]) => applied[edge] !== value)) {
      focusCorridorEntry(false);
    }
  }
  if (sceneLink || statLink || regionalLink) {
    writeLocal("apac-atlas-mode", "explore");
    if (sceneLink) showScene(sceneLink, false);
    else applyExploreLayer();
  }
}

window.addEventListener("resize", paintStatisticsChart);
void startAtlas();
