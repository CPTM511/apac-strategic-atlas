const atlasRegionalMetrics = {
  population: {name: ["年末人口", "Year-end population"], stops: [1e6, 5e6, 15e6, 35e6, 70e6]},
  urban: {name: ["城镇人口占比", "Urban population share"], stops: [40, 50, 60, 70, 85]},
  growth: {name: ["实际产出增速", "Real GRP growth"], stops: [0, 2, 4, 6, 10]},
  share: {name: ["组内产出占比", "Share of group output"], stops: [1, 3, 6, 12, 20]},
};
const atlasRegionalNames = ["地方经济", "Regional economies"];
const atlasRegionalOutline = ["#ffdb8e", "#9bedde"];
const atlasRegionalData = () => window.ATLAS_REGIONAL_STATISTICS;
let recentRegionalFrame;

function atlasRegionalPair(ids) {
  const {records} = atlasRegionalData();
  const [a, b] = ids;
  const first = Object.hasOwn(records, a) ? a : "CN-JS";
  return [first, b !== first && Object.hasOwn(records, b) ? b : ""];
}

function changeAtlasRegionalStudy(study, control) {
  if (control.hasAttribute("data-regional-metric") && Object.hasOwn(atlasRegionalMetrics, control.value)) {
    study.metric = control.value;
    return true;
  }
  const slot = Number(control.dataset.regionalSlot);
  if (slot !== 0 && slot !== 1) return false;
  const ids = [...study.ids];
  if (control.value && control.value === ids[1 - slot]) ids[1 - slot] = ids[slot];
  ids[slot] = control.value;
  study.ids = atlasRegionalPair(ids);
  return true;
}

function atlasRegionalFrame({metric, ids}) {
  const {records, geometry} = atlasRegionalData();
  const key = [metric, ...ids].join("/");
  if (recentRegionalFrame?.key === key) return recentRegionalFrame;
  const {stops} = atlasRegionalMetrics[metric];
  const colors = metric === "growth" ? atlasStatGrowthColors : atlasStatColors;
  const fills = {};
  const colorGroups = new Map();
  for (const [id, data] of Object.entries(records)) {
    const bin = stops.findIndex((stop) => data[metric] < stop);
    const color = colors[bin < 0 ? stops.length : bin];
    fills[id] = color;
    if (!colorGroups.has(color)) colorGroups.set(color, []);
    colorGroups.get(color).push(id);
  }
  return recentRegionalFrame = {key, fills, colorGroups, geometry, outlines: Object.fromEntries(
    ids.flatMap((id, index) => id ? [[id, atlasRegionalOutline[index]]] : []),
  )};
}

function atlasRegionalValue(metric, entry, compact = false) {
  if (metric === "population") {
    if (compact) return language === "zh" ? `${format(entry / 1e4)}万` : `${format(entry / 1e6)}M`;
    return format(entry);
  }
  return `${format(entry, compact ? 0 : metric === "growth" ? 1 : 2)}%`;
}

function atlasRegionalMetricControl(metric) {
  return `<div class="stat-controls regional-map-controls">
    <label>${tr("地图指标", "Map indicator")}<select data-regional-metric>
      ${Object.entries(atlasRegionalMetrics).map(([key, item]) => `<option value="${key}" ${key === metric ? "selected" : ""}>${localized(item.name)}</option>`).join("")}
    </select></label>
  </div>`;
}

function atlasRegionalLegend(metric, {controls = true, heading = true} = {}) {
  const {year, records} = atlasRegionalData();
  const {stops, name} = atlasRegionalMetrics[metric];
  const colors = metric === "growth" ? atlasStatGrowthColors : atlasStatColors;
  const display = (value) => atlasRegionalValue(metric, value, true);
  return `${heading ? `<div class="legend-title">${localized(atlasRegionalNames)} · ${year}</div>` : ""}
    ${controls ? atlasRegionalMetricControl(metric) : ""}
    <div class="stat-ramp" aria-hidden="true">${colors.map((color, index) => {
      const start = index > 0 ? display(stops[index - 1]) : "";
      const end = index < stops.length ? display(stops[index]) : "";
      const range = start && end ? `${start} – <${end}` : end ? `< ${end}` : `≥ ${start}`;
      return `<i class="stat-swatch" style="background:${color}" title="${escape(range)}"></i>`;
    }).join("")}</div>
    <div class="legend-range" aria-label="${localized(name)}">
      <span>&lt; ${display(stops[0])}</span><span>≥ ${display(stops.at(-1))}</span>
    </div>
    <div class="legend-detail">${tr(`${Object.keys(records).length} 个地区有数据`, `${Object.keys(records).length} divisions covered`)}</div>`;
}

function atlasRegionalStudy(study, {locate = false, metricControl = false} = {}) {
  const {year, groups, records} = atlasRegionalData();
  const {metric, ids} = study;
  const choices = (index) => Object.entries(groups).map(([group, props]) =>
    `<optgroup label="${escape(localized(props.label))}">${Object.entries(records).filter(([, data]) => data.group === group)
      .map(([id, data]) => `<option value="${id}" ${ids[index] === id ? "selected" : ""}>${escape(localized(data.label))}</option>`).join("")}</optgroup>`).join("");
  const visible = ids.filter(Boolean);
  const groupIds = [...new Set(visible.map((id) => records[id].group))];
  const rows = [
    ["population", atlasRegionalMetrics.population.name], ["urban", atlasRegionalMetrics.urban.name],
    ["growth", atlasRegionalMetrics.growth.name], ["grp", ["名义地区生产总值", "Nominal GRP"]],
    ["share", atlasRegionalMetrics.share.name],
  ];
  const value = (id, key) => {
    const entry = records[id];
    if (key !== "grp") return atlasRegionalValue(key, entry[key]);
    const currency = groups[entry.group].currency;
    return language === "zh" ? `${format(entry.grp / 1e8, 1)} 亿 ${currency}` : `${format(entry.grp / 1e9, 1)} bn ${currency}`;
  };
  return `<div class="regional-study">
    <p class="fine regional-scope">${year} · ${tr("中国大陆、哈萨克斯坦、俄罗斯远东", "Mainland China, Kazakhstan and the Russian Far East")}</p>
    ${metricControl ? atlasRegionalMetricControl(metric) : ""}
    <div class="stat-controls regional-pair">
      <label>${tr("地区 A", "Region A")}<select data-regional-slot="0">${choices(0)}</select></label>
      <label>${tr("地区 B", "Region B")}<select data-regional-slot="1">
        <option value="" ${ids[1] ? "" : "selected"}>${tr("只看一地", "One region")}</option>${choices(1)}</select></label>
    </div>
    <table class="compare-table regional-table">
      <thead><tr><th scope="col">${tr("指标", "Indicator")}</th>${visible.map((id, i) =>
        `<th scope="col" style="--region-color:${atlasRegionalOutline[i]}">${escape(localized(records[id].label))}
          ${locate ? `<button type="button" data-regional-locate="${id}" aria-label="${escape(tr(`定位${records[id].label[0]}`, `Locate ${records[id].label[1]}`))}">${tr("定位", "Locate")}</button>` : ""}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(([key, label]) => `<tr data-regional-reading="${key}" ${metric === key ? 'aria-current="true"' : ""}>
        <th scope="row">${localized(label)}</th>${visible.map((id) => `<td data-regional-id="${id}" data-value="${records[id][key]}">${value(id, key)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>
    <details class="stat-table" data-stat-details="regional-sources">
      <summary>${tr("统计口径与来源", "Definitions and sources")}</summary>
      <p class="fine">${tr("哈萨克斯坦和俄罗斯的人口口径为次年 1 月 1 日。实际产出增速以地方生产总值的官方不变价指数计算。名义产出以当地货币列示。组内产出占比以各自这组地区的产出合计为分母（中国大陆 31 地、哈萨克斯坦 20 地、远东 11 地）。",
        "Kazakhstan and Russia use 1 January of the following year for population. Real growth uses official constant-price volume indices. Nominal product is in local currency. Output shares use each group's subtotal (31 mainland Chinese, 20 Kazakh and 11 Russian Far Eastern divisions).")}</p>
      <div class="stat-sources">${groupIds.flatMap((id) => groups[id].sources.map(([label, url]) =>
        `<a class="source-link" href="${escape(url)}" target="_blank" rel="noopener">${escape(localized(label))}</a>`)).join("")}</div>
      <p class="fine">${tr("中国大陆和俄罗斯远东边界使用 Natural Earth。哈萨克斯坦边界使用 2023 年数据，由 OCHA、UNHCR 和 OpenStreetMap 贡献者提供，按 CC BY 3.0 IGO 许可简化显示。",
        "Mainland China and Russian Far East outlines use Natural Earth. Kazakhstan outlines displayed here are simplified from the 2023 OCHA/UNHCR and OpenStreetMap contributor data under CC BY 3.0 IGO.")}</p>
      <div class="stat-sources">
        <a class="source-link" href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noopener">Natural Earth</a>
        <a class="source-link" href="https://data.humdata.org/dataset/cod-ab-kaz" target="_blank" rel="noopener">Kazakhstan COD-AB</a>
        <a class="source-link" href="https://creativecommons.org/licenses/by/3.0/igo/" target="_blank" rel="noopener">CC BY 3.0 IGO</a>
      </div>
    </details>
  </div>`;
}
