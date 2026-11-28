const atlasStatLineColors = ["#f1ca80", "#8ed4cb"];
const atlasStatChartMargin = {left: 48, right: 16, top: 14, bottom: 25};
const atlasStatDgbas = "https://eng.stat.gov.tw/News_Content.aspx?n=2336&s=236902";
const atlasStatTaiwanTables = {gdp: "1-1", growth: "1-1", perCapita: "1-2", trade: "3-3", manufacturing: "5-3"};

function atlasStatNumber(metric, value, compact = false) {
  if (value == null) return missing();
  const {unit} = atlasStatMetrics[metric];
  const amount = compact && Math.abs(value) >= 10_000 && unit !== "%"
    ? new Intl.NumberFormat(locale(), {notation: "compact", maximumFractionDigits: 2}).format(value)
    : format(value, unit === "%" ? 2 : 0);
  if (unit === "%") return amount + "%";
  if (unit === "usd" || unit === "realUsd") return tr(amount + " 美元", "US$" + amount);
  if (unit === "people") return tr(amount + " 人", amount + " people");
  return amount + " TEU";
}

function atlasStatSource(id, metric) {
  if (id === "RFE") {
    return metric === "population" ? [
      [tr("俄罗斯联邦统计局 · 远东管区", "Rosstat · Far Eastern Federal District"), fieldwork.sources.rosstat[1]],
      [tr("俄罗斯联邦统计局萨哈分局 · 表 24.1", "Rosstat Sakha · Table 24.1"),
        "https://14.rosstat.gov.ru/storage/mediabank/%D0%A0%D0%A1%28%D0%AF%29%20%D0%B2%20%D1%86%D0%B8%D1%84%D1%80%D0%B0%D1%85.pdf"],
    ] : [];
  }
  if (id === "TWN") {
    if (metric === "population") return [[tr("台湾户政司 · 人口统计年刊表 78", "Taiwan Household Registration · Demographic Fact Book, Table 78"),
      "https://www.ris.gov.tw/documents/data/5/2/Demographic_Fact_Book_113.pdf"]];
    const table = atlasStatTaiwanTables[metric];
    if (table) return [[tr(`台湾主计总处 · 国民所得表 ${table}`, `Taiwan DGBAS · National accounts, Table ${table}`), atlasStatDgbas]];
    return [];
  }
  const metrics = metric === "perCapita" ? ["gdp", "population"] : [metric];
  return metrics.map((key) => {
    const name = localized(atlasStatMetrics[key].name);
    return [tr("世界银行 WDI", "World Bank WDI") + " · " + name,
      "https://data.worldbank.org/indicator/" + atlasStatSnapshot.wdiCodes[key]];
  });
}

function atlasStatLinks(sources) {
  return [...new Map(sources.map(([label, url]) => [url, label]))].map(([url, label]) =>
    `<a href="${escape(url)}" target="_blank" rel="noopener" class="source-link">${escape(label)}</a>`).join("");
}

function atlasStatControls(metric, year, where) {
  const keys = Object.keys(atlasStatMetrics).filter((key) =>
    where !== "map" || atlasStatMetrics[key].layer === atlasStatMetrics[metric].layer);
  const hasHistory = Boolean(atlasStatHistory());
  return `<div class="stat-controls">
    <label>${tr("指标", "Indicator")}<select data-stat-control="${where}" data-stat-metric>
      ${keys.map((key) => {
        const {name, short} = atlasStatMetrics[key];
        const label = where === "map" && short ? tr(name[0], short) : localized(name);
        return `<option value="${key}" ${key === metric ? "selected" : ""}>${label}</option>`;
      }).join("")}
    </select></label>
    <label>${tr("年份", "Year")}<select data-stat-control="${where}" data-stat-year ${hasHistory || year !== atlasStatSnapshot.lastYear ? "" : "disabled"}>
      ${[...atlasStatYears].reverse().map((value) =>
        `<option value="${value}" ${value === year ? "selected" : ""} ${!hasHistory && value !== year && value !== atlasStatSnapshot.lastYear ? "disabled" : ""}>${value}</option>`).join("")}
    </select></label>
  </div>`;
}

function atlasStatLoading(status) {
  if (status === "failed") return `<div class="stat-loading" role="status">${tr("历史数据暂不可用", "History unavailable")}
    <button type="button" class="secondary" data-stat-retry>${tr("重试", "Retry")}</button></div>`;
  return status === "ready" ? "" : `<div class="stat-loading" role="status">${tr("正在载入历史数据", "Loading historical data")}</div>`;
}

function atlasStatLegend(metric, year, status, {controls = true} = {}) {
  const {count, available} = atlasStatFrame(metric, year);
  const {stops} = atlasStatMetrics[metric];
  const colors = atlasStatPalette(metric);
  const ranges = colors.map((color, i) => {
    const from = i > 0 ? atlasStatNumber(metric, stops[i - 1], true) : null;
    const to = i < stops.length ? atlasStatNumber(metric, stops[i], true) : null;
    const range = from && to ? from + " – <" + to : to ? "< " + to : "≥ " + from;
    return `<i class="stat-swatch" style="background:${color}" title="${range}"></i>`;
  });
  const total = atlasStatRegions.size - 1;
  return `${controls ? atlasStatControls(metric, year, "map") : ""}
    <div class="stat-ramp" aria-hidden="true">${ranges.join("")}</div>
    <div class="legend-range"><span>&lt; ${atlasStatNumber(metric, stops[0], true)}</span>
      <span>≥ ${atlasStatNumber(metric, stops.at(-1), true)}</span></div>
    ${available ? `<div class="legend-row stat-coverage" data-stat-coverage="${count}">
      <span class="swatch" style="background:${atlasStatMissingColor}"></span>
      <span>${tr(`${count}/${total} 地有数据 · 灰色缺值`, `${count}/${total} economies · grey is missing`)}</span>
    </div>` : ""}
    ${controls ? atlasStatLoading(status) : ""}`;
}

function atlasStatNotes(ids, metric) {
  const note = localized(atlasStatMetrics[metric].note);
  const notes = ids.some((id) => id !== "TWN" && id !== "RFE") ? [note] : [];
  if (ids.includes("TWN") && metric === "population") {
    notes.push(tr("台湾采用年末户籍登记人口。", "Taiwan uses its year-end registered population."));
  } else if (ids.includes("TWN") && atlasStatTaiwanTables[metric]) {
    if (!notes.length && metric !== "perCapita") notes.push(note);
    notes.push(tr("台湾采用 2026 年 11 月修订的国民所得原表。", "Taiwan uses the November 2026 revision of its national accounts."));
  }
  if (ids.includes("RFE") && metric === "population") {
    notes.push(tr("俄罗斯远东按远东联邦管区 11 个联邦主体统计，采用年末估计。2024 年原表精确到千人。",
      "The Russian Far East covers the district’s 11 federal subjects and uses year-end estimates. The 2024 source reports to the nearest thousand."));
    notes.push(tr("地图上的俄罗斯使用全国数据着色。", "Russia’s map color uses the nationwide figure."));
  }
  if (ids.includes("RFE") && metric !== "population") {
    notes.push(tr("远东管区目前收录人口序列。俄罗斯全国数据单独列示。",
      "The Far Eastern district has a population series. Russia-wide statistics are listed separately."));
  }
  if (ids.includes("RUS")) notes.push(tr("俄罗斯采用全国口径。", "Russia’s values cover the whole country."));
  const links = atlasStatLinks(ids.flatMap((id) => atlasStatSource(id, metric)));
  return `${notes.length ? `<p class="fine stat-notes">${notes.join(" ")}</p>` : ""}
    ${links ? `<div class="stat-sources">${links}</div>` : ""}`;
}

function atlasStatStudy(ids, metric, year, status) {
  const rows = ids.flatMap((id, index) => {
    const region = atlasStatRegions.get(id);
    if (!region) return [];
    const value = atlasStatValue(id, metric, year);
    const text = status !== "ready" && year !== atlasStatSnapshot.lastYear ? "—" : atlasStatNumber(metric, value, true);
    return [{region, index, value, text}];
  });
  const label = localized(atlasStatMetrics[metric].name);
  const hasHistory = status === "ready" && rows.some(({region}) =>
    atlasStatHistory()?.series[region.id]?.[metric]?.some((value) => value != null));
  return `<section class="stat-study" aria-label="${label}">
    ${atlasStatControls(metric, year, "study")}
    <div class="stat-readings" role="group" aria-label="${label} · ${year}">
      ${rows.map(({region, index, value, text}) =>
        `<div class="stat-reading" style="--stat-line:${atlasStatLineColors[index]}">
          <span>${escape(placeName(region))} · ${year}</span>
          <strong data-stat-reading="${region.id}" ${value == null ? "" : `title="${atlasStatNumber(metric, value)}"`}>${text}</strong>
        </div>`).join("")}
    </div>
    ${atlasStatLoading(status)}
    ${hasHistory ? `
      <figure class="stat-trend">
        <figcaption>${tr("年度趋势", "Annual trend")} · ${atlasStatSnapshot.firstYear}–${atlasStatSnapshot.lastYear}</figcaption>
        <canvas data-stat-chart role="img" aria-label="${label} · ${escape(rows.map(({region}) => placeName(region)).join(" / "))}"></canvas>
      </figure>
      <details class="stat-table" data-stat-details="history">
        <summary>${tr("查看逐年数值", "View annual values")}</summary>
        <table class="compare-table" aria-label="${label}">
          <thead><tr><th scope="col">${tr("年份", "Year")}</th>
            ${rows.map(({region}) => `<th scope="col">${escape(placeName(region))}</th>`).join("")}</tr></thead>
          <tbody>${[...atlasStatYears].reverse().map((valueYear) => `<tr ${valueYear === year ? 'aria-current="true"' : ""}>
            <th scope="row">${valueYear}</th>
            ${rows.map(({region}) => `<td>${atlasStatNumber(metric, atlasStatValue(region.id, metric, valueYear))}</td>`).join("")}
          </tr>`).join("")}</tbody>
        </table>
      </details>` : ""}
    ${rows.length && (status === "ready" || year === atlasStatSnapshot.lastYear) ? `
      <details class="stat-table" data-stat-details="overview">
        <summary>${tr(`查看 ${year} 年全部指标`, `All indicators for ${year}`)}</summary>
        <table class="compare-table" aria-label="${year}">
          <thead><tr><th scope="col">${tr("指标", "Indicator")}</th>
            ${rows.map(({region}) => `<th scope="col">${escape(placeName(region))}</th>`).join("")}</tr></thead>
          <tbody>${Object.entries(atlasStatMetrics).map(([key, spec]) => `<tr ${metric === key ? 'aria-current="true"' : ""}>
            <th scope="row"><button type="button" data-stat-select="${key}">${localized(spec.name)}</button></th>
            ${rows.map(({region}) => `<td>${atlasStatNumber(key, atlasStatValue(region.id, key, year), true)}</td>`).join("")}
          </tr>`).join("")}</tbody>
        </table>
      </details>` : ""}
    ${atlasStatNotes(rows.map(({region}) => region.id), metric)}
  </section>`;
}

function drawAtlasStatChart(canvas, ids, metric, year) {
  if (!canvas?.clientWidth || !atlasStatHistory()) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const brush = canvas.getContext("2d");
  brush.scale(scale, scale);
  const {left, right, top, bottom} = atlasStatChartMargin;
  const yLast = height - bottom;
  const firstYear = atlasStatYears[0];
  const lastYear = atlasStatYears.at(-1);
  const xAt = (valueYear) => left + (valueYear - firstYear) * (width - left - right) / (lastYear - firstYear);
  const series = ids.map((id) => atlasStatYears.map((valueYear) => atlasStatValue(id, metric, valueYear)));
  const values = series.flat().filter((value) => value != null);
  if (!values.length) return;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(1, Math.abs(max) * 0.2);
  const magnitude = 10 ** Math.floor(Math.log10(span / 3));
  const step = magnitude * [1, 2, 5, 10].find((factor) => factor * magnitude >= span / 3);
  const low = Math.floor((min - span * 0.03) / step);
  const high = Math.ceil((max + span * 0.03) / step);
  const yAt = (value) => top + (high - value / step) * (yLast - top) / (high - low);
  const percentUnit = atlasStatMetrics[metric].unit === "%";
  const compact = new Intl.NumberFormat(locale(), {notation: "compact", maximumFractionDigits: 2});
  const percentTicks = new Intl.NumberFormat(locale(), {maximumFractionDigits: Math.max(0, -Math.floor(Math.log10(step)))});
  brush.font = '11px ui-monospace, monospace';
  brush.textAlign = "right";
  brush.textBaseline = "middle";
  for (let index = low; index <= high; index++) {
    const tick = index * step;
    const y = yAt(tick);
    brush.fillStyle = "#b8ceca";
    const label = percentUnit ? percentTicks.format(tick) + "%" : compact.format(tick);
    brush.fillText(label, left - 6, y, left - 7);
    brush.fillStyle = index === 0 ? "#a3d4ce64" : "#a3d4ce28";
    brush.fillRect(left, y, width - left - right, 1);
  }
  brush.textAlign = "center";
  brush.fillStyle = "#b8ceca";
  for (const tick of [firstYear, Math.floor((firstYear + lastYear) / 2), lastYear]) {
    brush.fillText(String(tick), xAt(tick), yLast + 14);
  }
  brush.fillStyle = "#e5ebd953";
  brush.fillRect(xAt(year) - 0.5, top, 1, yLast - top + 2);
  series.forEach((record, index) => {
    brush.fillStyle = brush.strokeStyle = atlasStatLineColors[index];
    brush.lineWidth = 1.9;
    brush.beginPath();
    record.forEach((value, i) => {
      if (value == null) return;
      const x = xAt(atlasStatYears[i]);
      const y = yAt(value);
      if (record[i - 1] == null) brush.moveTo(x, y);
      else brush.lineTo(x, y);
    });
    brush.stroke();
    record.forEach((value, i) => {
      if (value == null) return;
      const chosen = atlasStatYears[i] === year;
      if (chosen || (record[i - 1] == null && record[i + 1] == null)) {
        brush.beginPath();
        brush.arc(xAt(atlasStatYears[i]), yAt(value), chosen ? 3.7 : 2.7, 0, 2 * Math.PI);
        brush.fill();
      }
    });
  });
}

function atlasStatYearAtTap(canvas, x) {
  const {left, right} = atlasStatChartMargin;
  const {width, left: offset} = canvas.getBoundingClientRect();
  const fraction = Math.max(0, Math.min(1, (x - offset - left) / Math.max(1, width - left - right)));
  return atlasStatYears[Math.round(fraction * (atlasStatYears.length - 1))];
}
