const atlasStatSnapshot = window.ATLAS_INDICATORS;
const atlasStatYears = Array.from({length: atlasStatSnapshot.lastYear - atlasStatSnapshot.firstYear + 1},
  (_, index) => atlasStatSnapshot.firstYear + index);
const atlasStatRegions = new Map(labels.filter(({properties}) => properties.scope)
  .map(({properties}) => [properties.id, properties]));
const atlasStatMetrics = {
  population: {name: ["总人口", "Population"], layer: "population", unit: "people", stops: [1e6, 10e6, 50e6, 200e6, 1e9],
    note: ["世界银行采用年中估计。", "The World Bank uses midyear estimates."]},
  urban: {name: ["城镇人口比重", "Urban population share"], layer: "population", unit: "%", stops: [20, 40, 60, 80, 95],
    short: "Urban share", note: ["城镇定义随各地统计口径而异。", "Urban definitions vary by reporting economy."]},
  gdp: {name: ["名义 GDP", "Nominal GDP"], layer: "economy", unit: "usd", stops: [1e10, 1e11, 5e11, 3e12, 10e12],
    note: ["按当年美元计。跨年变化包含通胀及汇率变动。", "In current US dollars. Changes include inflation and exchange-rate movements."]},
  perCapita: {name: ["人均名义 GDP", "Nominal GDP per capita"], layer: "economy", unit: "usd", stops: [1e3, 5e3, 1e4, 2.5e4, 5e4],
    short: "GDP per capita", note: ["WDI 人均值由同年名义 GDP 除以人口。", "WDI values divide nominal GDP by population in the same year."]},
  realPerCapita: {name: ["人均实际 GDP", "Real GDP per capita"], layer: "economy", unit: "realUsd", stops: [1e3, 5e3, 1e4, 2.5e4, 5e4],
    short: "Real GDP / capita", note: ["按 2015 年不变美元计。", "In constant 2015 US dollars."]},
  growth: {name: ["实际 GDP 增速", "Real GDP growth"], layer: "economy", unit: "%", stops: [-5, 0, 2, 5, 8],
    note: ["按不变价格计算的年度增长率。", "Annual growth in GDP at constant prices."]},
  manufacturing: {name: ["制造业占 GDP", "Manufacturing share of GDP"], layer: "economy", unit: "%", stops: [5, 10, 20, 30, 40],
    short: "Manufacturing %", note: ["制造业增加值占 GDP 的比重。", "Manufacturing value added as a share of GDP."]},
  trade: {name: ["贸易占 GDP", "Trade as a share of GDP"], layer: "economy", unit: "%", stops: [25, 50, 80, 120, 180], short: "Trade / GDP",
    note: ["货物及服务进出口额之和除以 GDP，可超过 100%。", "Goods and services exports plus imports divided by GDP. The ratio can exceed 100%."]},
  internet: {name: ["互联网使用率", "Internet use"], layer: "economy", unit: "%", stops: [20, 40, 60, 80, 95],
    note: ["使用互联网的人口比例。", "Share of the population using the Internet."]},
  electricity: {name: ["通电率", "Access to electricity"], layer: "economy", unit: "%", stops: [50, 70, 85, 95, 99], short: "Electricity access",
    note: ["可获得电力的人口比例。", "Share of the population with access to electricity."]},
  containers: {name: ["集装箱吞吐量", "Container port traffic"], layer: "economy", unit: "teu", stops: [1e5, 1e6, 5e6, 2e7, 5e7], short: "Container traffic",
    note: ["按国家或地区汇总。TEU 为二十英尺标准箱。", "Aggregated by economy. TEU means twenty-foot equivalent unit."]},
  forest: {name: ["森林覆盖率", "Forest cover"], layer: "forest", unit: "%", stops: [15, 30, 50, 65, 80],
    note: ["森林面积占陆地面积的比重。", "Forest area as a share of land area."]},
};
const atlasStatMissingColor = "#596b68";
const atlasStatColors = ["#739598", "#66ad9e", "#8cc38e", "#d3c77b", "#e6aa66", "#ef8166"];
const atlasStatGrowthColors = ["#e2716a", "#bc8880", "#9fa69a", "#74b9ab", "#89cc95", "#ddd57e"];
const atlasStatForestColors = ["#b49970", "#c8c17f", "#a8ba7e", "#6cb98b", "#45aa84", "#32a886"];
const atlasStatOpacity = 0.62;
const atlasStatMissingOpacity = 0.32;
const atlasStatHistory = () => window.ATLAS_STAT_HISTORY?.version === atlasStatSnapshot.version ? window.ATLAS_STAT_HISTORY : null;

function atlasStatValue(id, metric, year) {
  return year === atlasStatSnapshot.lastYear ? atlasStatSnapshot.values[id]?.[metric] ?? null
    : atlasStatHistory()?.series[id]?.[metric]?.[year - atlasStatSnapshot.firstYear] ?? null;
}

function atlasStatPalette(metric) {
  if (metric === "growth") return atlasStatGrowthColors;
  if (metric === "forest") return atlasStatForestColors;
  return atlasStatColors;
}

let atlasLastStatFrame;
function atlasStatFrame(metric, year) {
  const available = year === atlasStatSnapshot.lastYear || Boolean(atlasStatHistory());
  if (atlasLastStatFrame?.metric === metric && atlasLastStatFrame.year === year && atlasLastStatFrame.available === available) {
    return atlasLastStatFrame;
  }
  const {stops} = atlasStatMetrics[metric];
  const colors = atlasStatPalette(metric);
  const colorGroups = new Map();
  const fills = {};
  let count = 0;
  for (const id of atlasStatRegions.keys()) {
    if (id === "RFE") continue;
    const value = atlasStatValue(id, metric, year);
    if (value == null) continue;
    const index = stops.findIndex((stop) => value < stop);
    const color = index === -1 ? colors.at(-1) : colors[index];
    fills[id] = color;
    if (!colorGroups.has(color)) colorGroups.set(color, []);
    colorGroups.get(color).push(id);
    count++;
  }
  atlasLastStatFrame = {metric, year, available, fills, count, colorGroups};
  return atlasLastStatFrame;
}
