const atlasRegionalMetrics = {
  population: {name: ["人口", "Population"], stops: [1e6, 5e6, 15e6, 35e6, 70e6]},
  urban: {name: ["城镇人口占比", "Urban population share"], stops: [40, 50, 60, 70, 85]},
  growth: {name: ["实际产出增速", "Real output growth"], stops: [0, 2, 4, 6, 10]},
  manufacturing: {name: ["制造业占实际产出", "Manufacturing share of real output"], stops: [5, 15, 25, 35, 45]},
  share: {name: ["组内产出占比", "Share of group output"], stops: [1, 3, 6, 12, 20]},
};
const atlasRegionalNames = ["地方经济", "Regional economies"];
const atlasRegionalOutline = ["#ffdb8e", "#9bedde", "#e1bcff"];
const atlasRegionalCommonMetrics = ["population", "growth"];
const atlasRegionalData = () => window.ATLAS_REGIONAL_STATISTICS;
let recentRegionalFrame;

function atlasRegionalPair(ids) {
  const {records} = atlasRegionalData();
  const [a, b] = ids;
  const first = Object.hasOwn(records, a) ? a : "CN-JS";
  return [first, b !== first && Object.hasOwn(records, b) ? b : ""];
}

function atlasRegionalSelectionBounds(ids) {
  const {geometry, records} = atlasRegionalData();
  const anchor = records[ids[0]].point[0];
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const feature of geometry.features) {
    if (!ids.includes(feature.properties.id)) continue;
    const {type, coordinates} = feature.geometry;
    const polygons = type === "Polygon" ? [coordinates] : coordinates;
    for (const [ring] of polygons) for (const [lng, lat] of ring) {
      const nearest = lng + 360 * Math.round((anchor - lng) / 360);
      west = Math.min(west, nearest);
      south = Math.min(south, lat);
      east = Math.max(east, nearest);
      north = Math.max(north, lat);
    }
  }
  return [[west, south], [east, north]];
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
    const value = data[metric];
    const bin = stops.findIndex((stop) => value < stop);
    const color = Number.isFinite(value) ? colors[bin < 0 ? stops.length : bin] : atlasStatMissingColor;
    fills[id] = color;
    if (!colorGroups.has(color)) colorGroups.set(color, []);
    colorGroups.get(color).push(id);
  }
  return recentRegionalFrame = {key, fills, colorGroups, geometry, outlines: Object.fromEntries(
    ids.flatMap((id, index) => id ? [[id, atlasRegionalOutline[index]]] : []),
  )};
}

function atlasRegionalValue(metric, entry, compact = false) {
  if (!Number.isFinite(entry)) return "—";
  if (metric === "population") {
    if (compact) return language === "zh" ? `${format(entry / 1e4)}万` : `${format(entry / 1e6)}M`;
    return format(entry);
  }
  const tenths = metric === "manufacturing" || (metric === "growth" && Number.isInteger(entry * 10));
  const digits = compact ? 0 : tenths ? 1 : 2;
  return `${format(entry, digits)}%`;
}

function atlasRegionalMetricControl(metric, keys = Object.keys(atlasRegionalMetrics)) {
  return `<div class="stat-controls regional-map-controls">
    <label>${tr("地图指标", "Map indicator")}<select data-regional-metric>
      ${keys.map((key) => `<option value="${key}" ${key === metric ? "selected" : ""}>${localized(atlasRegionalMetrics[key].name)}</option>`).join("")}
    </select></label>
  </div>`;
}

function atlasRegionalLegend(metric, {controls = true, heading = true} = {}) {
  const {year, records} = atlasRegionalData();
  const {stops, name} = atlasRegionalMetrics[metric];
  const colors = metric === "growth" ? atlasStatGrowthColors : atlasStatColors;
  const entries = Object.values(records);
  const observed = entries.filter((entry) => Number.isFinite(entry[metric])).length;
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
    <div class="legend-detail">${tr(`${observed}／${entries.length} 地有数据`, `${observed} of ${entries.length} divisions covered`)}</div>
    ${observed < entries.length ? `<div class="legend-row legend-detail">
      <i class="swatch" style="background:${atlasStatMissingColor}"></i>${tr("暂无数据", "No data")}</div>` : ""}`;
}

function atlasRegionalStudy(study, {locate = false, metricControl = false, fixedRegions = false} = {}) {
  const {year, groups, records} = atlasRegionalData();
  const {metric, ids} = study;
  const choices = (index) => Object.entries(groups).map(([group, props]) =>
    `<optgroup label="${escape(localized(props.label))}">${Object.entries(records).filter(([, data]) => data.group === group)
      .map(([id, data]) => `<option value="${id}" ${ids[index] === id ? "selected" : ""}>${escape(localized(data.label))}</option>`).join("")}</optgroup>`).join("");
  const visible = ids.filter(Boolean);
  const groupIds = [...new Set(visible.map((id) => records[id].group))];
  const rows = [
    ["population", atlasRegionalMetrics.population.name], ["urban", atlasRegionalMetrics.urban.name],
    ["growth", fixedRegions ? ["实际增速", "Real growth"] : atlasRegionalMetrics.growth.name],
    ["grp", ["名义产出", "Nominal output"]],
    ["share", atlasRegionalMetrics.share.name],
    ["manufacturing", atlasRegionalMetrics.manufacturing.name],
  ].filter(([key]) => fixedRegions ? key === "grp" || atlasRegionalCommonMetrics.includes(key)
    : key !== "manufacturing" || metric === key || visible.some((id) => Number.isFinite(records[id][key])))
    .sort(([a], [b]) => Number(b === metric) - Number(a === metric));
  const value = (id, key) => {
    const entry = records[id];
    if (key !== "grp") return atlasRegionalValue(key, entry[key]);
    const currency = groups[entry.group].currency;
    if (fixedRegions) {
      const large = entry.grp >= 1e12;
      const [divisor, unit] = large ? [1e12, tr("万亿", "tn")] : language === "zh" ? [1e8, "亿"] : [1e9, "bn"];
      return `${format(entry.grp / divisor, large ? 2 : 1)} ${unit}<small class="regional-currency">${currency}</small>`;
    }
    return language === "zh" ? `${format(entry.grp / 1e8, 1)} 亿 ${currency}` : `${format(entry.grp / 1e9, 1)} bn ${currency}`;
  };
  const usesNaturalEarth = groupIds.some((id) => ["CHN", "RFE", "MYS"].includes(id));
  const usesKazakhstan = groupIds.includes("KAZ");
  return `<div class="regional-study">
    <p class="fine regional-scope">${year} · ${fixedRegions ? tr("城邦、州及市", "City-state, state and municipality")
      : groupIds.map((id) => localized(groups[id].label)).join(" · ")}</p>
    ${metricControl ? atlasRegionalMetricControl(metric, fixedRegions ? atlasRegionalCommonMetrics : undefined) : ""}
    ${fixedRegions ? "" : `<div class="stat-controls regional-pair">
      <label>${tr("地区 A", "Region A")}<select data-regional-slot="0">${choices(0)}</select></label>
      <label>${tr("地区 B", "Region B")}<select data-regional-slot="1">
        <option value="" ${ids[1] ? "" : "selected"}>${tr("只看一地", "One region")}</option>${choices(1)}</select></label>
    </div>`}
    <table class="compare-table regional-table${fixedRegions ? " regional-table-fixed" : ""}">
      <thead><tr><th scope="col">${tr("指标", "Indicator")}</th>${visible.map((id, i) =>
        `<th scope="col" style="--region-color:${atlasRegionalOutline[i]}">${escape(localized(records[id].label))}
          ${locate ? `<button type="button" data-regional-locate="${id}" aria-label="${escape(tr(`定位${records[id].label[0]}`, `Locate ${records[id].label[1]}`))}">${tr("定位", "Locate")}</button>` : ""}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(([key, label]) => `<tr data-regional-reading="${key}" ${metric === key ? 'aria-current="true"' : ""}>
        <th scope="row">${localized(label)}</th>${visible.map((id) => `<td data-regional-id="${id}" data-value="${records[id][key] ?? ""}"
          ${Number.isFinite(records[id][key]) ? "" : `aria-label="${tr("暂无数据", "No data")}"`}>${value(id, key)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>
    <details class="stat-table" data-stat-details="regional-sources">
      <summary>${tr("统计口径与来源", "Definitions and sources")}</summary>
      <p class="fine">${fixedRegions ? tr("各地采用本币列示名义 GDP 或地区生产总值。实际增速按各统计机构的物价口径计算。",
        "Nominal GDP or regional product is shown in local currency. Real growth uses each statistical agency’s published price basis.")
      : tr("中国大陆采用年末人口，哈萨克斯坦和俄罗斯采用次年 1 月 1 日人口。实际产出增速采用官方不变价统计。名义产出以当地货币列示，组内占比以该组的名义产出合计为分母。",
        "Mainland China uses year-end population. Kazakhstan and Russia use 1 January of the following year. Real growth uses official constant-price figures. Nominal product is in local currency, and each group's nominal subtotal is the denominator for output shares.")}</p>
      ${groupIds.map((id) => groups[id].note ? `<p class="fine">${localized(groups[id].note)}</p>` : "").join("")}
      <div class="stat-sources">${groupIds.flatMap((id) => groups[id].sources.map(([label, url]) =>
        `<a class="source-link" href="${escape(url)}" target="_blank" rel="noopener">${escape(localized(label))}</a>`)).join("")}</div>
      ${usesNaturalEarth || usesKazakhstan ? `<div class="stat-sources">
        ${usesNaturalEarth ? '<a class="source-link" href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noopener">Natural Earth</a>' : ""}
        ${usesKazakhstan ? `<p class="fine">${tr("哈萨克斯坦边界采用 OCHA、UNHCR 和 OpenStreetMap 贡献者提供的 2023 年数据，按 CC BY 3.0 IGO 许可简化显示。",
          "Kazakhstan outlines are simplified from the 2023 OCHA/UNHCR and OpenStreetMap contributor data under CC BY 3.0 IGO.")}</p>
          <a class="source-link" href="https://data.humdata.org/dataset/cod-ab-kaz" target="_blank" rel="noopener">Kazakhstan COD-AB</a>
          <a class="source-link" href="https://creativecommons.org/licenses/by/3.0/igo/" target="_blank" rel="noopener">CC BY 3.0 IGO</a>` : ""}
      </div>` : ""}
    </details>
  </div>`;
}
