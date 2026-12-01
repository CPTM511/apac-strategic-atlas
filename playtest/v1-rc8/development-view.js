let developmentRun;
const savedRuns = new Map();
let pendingImport;
const developmentView = {
  tab: "region", site: null, reportYear: null, notice: null, saved: true, busy: false,
};

const developmentLabels = {
  budget: ["预算", "Budget"], output: ["产出指数", "Output index"], jobs: ["就业指数", "Jobs index"],
  freight: ["货运运能", "Freight capacity"], freightDemand: ["货运需求", "Freight demand"],
  power: ["供电容量", "Power capacity"], powerDemand: ["用电需求", "Power demand"],
  live: ["宜居指数", "Livability"],
  headroom: ["最高容量负荷", "Peak capacity load"],
};
const developmentReasons = {
  unavailable: ["此地点无法建设该项目", "This project is unavailable at the selected site"],
  ended: ["本局已结算", "This campaign is complete"],
  duplicate: ["项目已经安排", "Project already scheduled"],
  "site-full": ["建设用地已满", "All plots at this site are in use"],
  "crew-full": ["两项在建计划已排满", "Both construction crews are assigned"],
  "too-late": ["本局结束前无法投运", "Would finish after the campaign ends"],
  budget: ["可用预算不足", "Insufficient budget"],
  locked: ["当年的计划才能撤回", "Only orders placed this year can be cancelled"],
  conflict: ["已载入另一标签页的最新存档，请核对后再下达指令。", "The latest save from another tab is loaded. Review it before issuing another order."],
  "invalid-save": ["这份存档无法读取。请检查文件格式或规则版本。", "This save could not be read. Check its format or rule version."],
  "save-error": ["存档未能提交。你可以重试或导出当前进度。", "The save could not be committed. You can retry or export the current progress."],
  "corridor-load": ["走廊资源加载失败，可在选择开局中重试。", "The corridor could not load. Try again from Choose Region."],
};

function developmentCatalog() {
  return Object.entries(developmentRegions).flatMap(([id, region]) => [
    {id, name: region.label[0], en: region.label[1], type: "dev-region", group: ["开局地区", "Starting region"]},
    ...region.sites.map((site) => ({id: site.id, owner: id, name: site.label[0], en: site.label[1], type: "dev-site", group: developmentTypes[site.type].label})),
  ]);
}

const developmentYearLabel = (year) => tr(`第 ${year} 年`, `Year ${year}`);
const budgetPoints = (value) => tr(`${format(value)} 点`, `${format(value)} pts`);
const indexValue = (value) => Number.isInteger(value) ? format(value) : format(value, 1);
const signedIndex = (value) => (value > 0 ? "+" : "") + indexValue(roundIndex(value));

function activateSavedRun(result, intro = false) {
  const game = result.game;
  developmentRun = game;
  savedRuns.set(game.regionId, game);
  Object.assign(developmentView, {tab: intro ? "intro" : gameDone(game) ? "report" : "region",
    site: intro ? "tuas" : null, reportYear: null, notice: null, saved: result.durable});
  writeLocal(developmentActiveKey, game.regionId);
}

async function initialiseDevelopment() {
  const active = readLocal(developmentActiveKey);
  const results = await Promise.all(Object.keys(developmentRegions).map((id) => readDevelopmentSlot(id)));
  for (const result of results) if (result.game) savedRuns.set(result.game.regionId, result.game);
  const existing = results.find((result) => result.game?.regionId === active)
    || (active == null ? results.find((result) => result.game) : null);
  if (existing) activateSavedRun(existing, existing.game.regionId === "singapore" && existing.game.completedYears === 0 && existing.game.commands.length === 0);
  else if (active == null && state.mode === "develop") {
    const started = await readDevelopmentSlot("singapore", true);
    if (started.game) activateSavedRun(started, true);
    else developmentView.notice = started.reason;
  }
}

async function useDevelopmentStorage(operation) {
  if (developmentView.busy) return null;
  developmentView.busy = true;
  try {
    return await operation();
  } catch {
    return {reason: "save-error"};
  } finally {
    developmentView.busy = false;
  }
}

function focusDevelopment(animate = true, full = false) {
  if (!ready) return;
  const time = animate ? duration(1100) : 0;
  if (!developmentRun) {
    engine.fitBounds(gamePickerBounds, {padding: padding(), pitch: 0, bearing: 0, duration: time});
    return;
  }
  const region = developmentRegions[developmentRun.regionId];
  const hubBounds = region.hubBounds || region.bounds;
  const bounds = full ? region.bounds : hubBounds;
  engine.fitBounds(bounds, {padding: padding(), bearing: region.bearing, maxZoom: region.maxZoom, pitch: 28, duration: time});
}

async function openDevelopment(regionId, animate = true) {
  if (!Object.hasOwn(developmentRegions, regionId)) return;
  const result = await useDevelopmentStorage(() => readDevelopmentSlot(regionId, true));
  if (!result) return false;
  if (!result.game) {
    developmentView.notice = result.reason;
    renderDevelopment();
    return false;
  }
  activateSavedRun(result);
  state.open = true;
  renderDevelopment();
  if (state.mode === "develop") focusDevelopment(animate);
  return true;
}

function chooseDevelopmentSite(siteId, focus = false) {
  if (!developmentRun) return;
  const site = developmentRegions[developmentRun.regionId].sites.find((item) => item.id === siteId);
  if (!site) return;
  Object.assign(developmentView, {site: siteId, tab: "build", notice: null});
  state.open = true;
  renderDevelopment();
  if (ready && focus) {
    const map = engine.map;
    const zoom = developmentRun.regionId === "singapore" ? 10 : developmentRun.regionId === "johor" ? 8.9 : 8.6;
    map.easeTo({center: site.point, zoom: Math.max(map.getZoom(), zoom), padding: padding(), duration: duration(650)});
  }
}

function developmentStartPanel() {
  return `
    <h2>${tr("选择发展地区", "Choose a starting region")}</h2>
    <p>${tr("在地图上选择一个地区，经营十二年。项目工期、运能和电力会改变每年的结果。",
      "Choose a region on the map and develop it over twelve years. Construction time, freight and power shape each year’s results.")}</p>
    <div class="start-list">
      ${corridorEntryButtons()}
      ${Object.entries(developmentRegions).map(([id, region]) => {
        const save = savedRuns.get(id);
        const action = save ? (gameDone(save) ? tr("查看结局", "View result") : tr(`继续 · 第 ${gameYear(save)} 年`, `Resume · Year ${gameYear(save)}`))
          : tr("开始", "Start");
        return `<button type="button" class="start-option" data-dev-action="start" data-dev-region="${id}">
          <span><strong>${localized(region.label)}</strong><small>${localized(region.orientation)}</small></span>
          <span class="start-action">${action}</span>
        </button>`;
      }).join("")}
    </div>
  `;
}

function introductionPanel(current) {
  const options = [
    ["digital", ["本年投运，先赚服务收入", "Open this year and start earning service revenue"]],
    ["dock", ["第二年投运，增加货运容量", "Open in Year 2 and add freight capacity"]],
  ];
  return `
    <h2>${tr("新加坡的第一年", "Singapore · Year 1")}</h2>
    <p class="subhead">${tr("大士港 · 选择第一项投资", "Tuas Port · Choose your first investment")}</p>
    <div class="start-list opening-choices">${options.map(([id, hint]) => {
      const plan = projectPlans[id];
      const chosen = current.ordered.some((order) => order.site === "tuas" && order.plan === id);
      const reason = projectEligibility(developmentRun, "tuas", id, current);
      return `<button type="button" class="start-option" data-dev-action="${chosen ? "cancel" : "build"}"
          data-dev-site="tuas" data-dev-plan="${id}" ${!chosen && reason ? "disabled" : ""}>
        <span><strong>${localized(plan.label)}</strong><small>${localized(hint)}</small></span>
        <span class="start-action">${chosen ? tr("撤回", "Cancel") : budgetPoints(plan.cost)}</span>
      </button>`;
    }).join("")}</div>
    ${current.ordered.length ? `<div class="inline-actions"><button type="button" class="primary" data-dev-action="advance">
      ${tr("结算第一年", "Settle Year 1")}</button></div>` : ""}
    <p class="fine">${tr("点地图上的其他地点也可以安排建设。", "Select other sites on the map to see more projects.")}</p>`;
}

function objectivesTable(region, metrics, budget) {
  const rows = developmentObjectives(region, metrics, budget);
  return `<table class="compare-table objective-table" aria-label="${tr("发展目标", "Development objectives")}">
    <thead><tr><th scope="col">${tr("目标", "Objective")}</th><th scope="col">${tr("当前", "Current")}</th><th scope="col">${tr("达标线", "Target")}</th></tr></thead>
    <tbody>${rows.map((row) => {
      const units = row.key === "headroom" ? "%" : "";
      return `<tr class="${row.met ? "met" : ""}">
        <th scope="row">${localized(developmentLabels[row.key])}</th>
        <td>${indexValue(row.value)}${units}</td>
        <td>${row.key === "headroom" ? "≤" : "≥"} ${row.target}${units}</td></tr>`;
    }).join("")}</tbody></table>`;
}

function developmentRegionPanel(region, current) {
  const facts = region.facts.map(([label, value, source]) =>
    `<dt>${sourceLink(source, localized(label))}</dt><dd>${localized(value)}</dd>`).join("");
  const [zh, en] = region.label;
  return `
    <h2>${tr(zh, en)}</h2>
    <p class="subhead">${tr(en, zh)} · ${localized(region.orientation)}</p>
    <p>${localized(region.description)}</p>
    <section class="development-facts">
      <h3>${tr("2024 年真实基线", "Observed 2024 baseline")}</h3>
      <dl class="kv">${facts}</dl>
    </section>
    <h3>${tr("第 12 年发展目标", "Year 12 objectives")}</h3>
    ${objectivesTable(region, current.metrics, current.budget)}
    <p class="fine">${tr("目标、容量和预算采用模拟数值。点击基线指标可核对原始统计。", "Targets, capacities and budgets are simulation values. Select a baseline indicator to open its source.")}</p>
    <div class="inline-actions">
      <button type="button" class="primary" data-dev-action="tab" data-dev-tab="build">${tr("选择建设地点", "Choose a project site")}</button>
      <button type="button" class="secondary" data-dev-action="fit">${tr("全区视角", "Fit region")}</button>
      <button type="button" class="secondary" data-dev-action="restart">${tr("重新开局", "Restart")}</button>
    </div>`;
}

function projectCard(site, planId, current) {
  const plan = projectPlans[planId];
  const order = developmentRun.projects.find((entry) => entry.site === site.id && entry.plan === planId);
  const reason = projectEligibility(developmentRun, site.id, planId, current);
  const effects = Object.entries(plan.effects).map(([key, amount]) =>
    `<li>${localized(developmentLabels[key])} ${signedIndex(amount)}</li>`).join("");
  let action;
  if (order) {
    const due = projectFinish(order);
    const finished = due <= developmentRun.completedYears;
    const label = finished ? tr(`第 ${due} 年投运`, `Opened in Year ${due}`)
      : tr(`排定第 ${due} 年投运`, `Opens in Year ${due}`);
    action = `<div class="project-actions">
      <span class="project-status ${finished ? "live" : "building"}">${label}</span>
      ${!gameDone(developmentRun) && order.year === current.year ? `<button type="button" class="secondary"
        data-dev-action="cancel" data-dev-plan="${planId}" data-dev-site="${site.id}">${tr("撤回", "Cancel order")}</button>` : ""}
    </div>`;
  } else {
    action = `<div class="project-actions"><button type="button" class="primary"
      data-dev-action="build" data-dev-plan="${planId}" data-dev-site="${site.id}" ${reason ? "disabled" : ""}>
      ${tr("安排建设", "Schedule")}
    </button>${reason ? `<small>${localized(developmentReasons[reason])}</small>` : ""}</div>`;
  }
  return `<article class="project-card" data-project="${planId}">
    <h3>${localized(plan.label)}</h3>
    <p class="project-cost">${tr(`${budgetPoints(plan.cost)} · 工期 ${plan.years} 年 · 年维护 ${plan.upkeep} 点`,
      `${budgetPoints(plan.cost)} · ${plan.years} yr build · ${plan.upkeep} pts/yr upkeep`)}</p>
    <p>${localized(plan.blurb)}</p>
    <ul class="effect-tags" aria-label="${tr("投运后影响", "Effects after opening")}">${effects}</ul>
    ${action}</article>`;
}

function developmentBuildPanel(region, current) {
  const site = region.sites.find((item) => item.id === developmentView.site);
  const status = tr(`在建或待开工 ${current.active.length} / ${constructionLimit}`, `Construction crews ${current.active.length} / ${constructionLimit}`);
  if (!site) {
    const items = region.sites.map((item) => {
      const orders = developmentRun.projects.filter((order) => order.site === item.id);
      return `<button type="button" class="start-option site-option" data-dev-action="site" data-dev-site="${item.id}">
        <span><strong>${localized(item.label)}</strong><small>${localized(developmentTypes[item.type].label)}</small></span>
        <span class="start-action">${orders.length} / ${item.capacity}</span>
      </button>`;
    }).join("");
    return `<h2>${tr("选择建设地点", "Choose a project site")}</h2>
      <p class="subhead">${status}</p>
      <p>${tr("点地图标记或下方地点，查看可建项目和实际地理资料。", "Select a map marker or a site below to see available projects and place evidence.")}</p>
      <div class="start-list">${items}</div>`;
  }
  const used = developmentRun.projects.filter((order) => order.site === site.id).length;
  return `
    <button type="button" class="text-button" data-dev-action="sites">${tr("全部建设地点", "All project sites")}</button>
    <h2>${localized(site.label)}</h2>
    <p class="subhead">${tr(site.label[1], site.label[0])} · ${localized(developmentTypes[site.type].label)}</p>
    <p>${localized(site.fact)}</p>
    ${sourceLink(site.source, tr("核对地点资料", "Check site source"), "source-link")}
    <p class="fine plot-count">${status} · ${tr(`本地用地 ${used} / ${site.capacity}`, `Site plots ${used} / ${site.capacity}`)}</p>
    <div class="project-list">${site.plans.map((id) => projectCard(site, id, current)).join("")}</div>`;
}

function financeTable(report) {
  const rows = [
    [tr("期初预算", "Opening budget"), report.openingBudget],
    [tr("本年建设投入", "Project investment"), -report.investment],
    [tr("经营收入", "Operating revenue"), report.metrics.revenue],
    [tr("项目维护", "Project upkeep"), -report.metrics.upkeep],
    [tr("期末预算", "Closing budget"), report.endingBudget],
  ];
  return `<dl class="kv turn-finance">${rows.map(([label, value], index) =>
    `<dt>${label}</dt><dd>${index > 0 && index < 4 && value > 0 ? "+" : ""}${budgetPoints(value)}</dd>`).join("")}</dl>`;
}

function developmentReportPanel(region, current) {
  if (!current.latest) return `<h2>${tr("年度结算", "Annual report")}</h2>
    <p>${tr("结算第一年后，这里会显示资金流、投运项目和指标变化。", "Settle Year 1 to see cash flow, openings and changes in performance.")}</p>`;
  const report = current.history.find(({year}) => year === developmentView.reportYear) || current.latest;
  const {year, metrics, previous, completed} = report;
  const final = year === developmentYears;
  const objectives = developmentObjectives(region, metrics, report.endingBudget);
  const met = objectives.filter((entry) => entry.met).length;
  const isLimited = metrics.output < metrics.potential;
  const cause = metrics.freightLoad >= metrics.powerLoad ? tr("货运超载", "Freight congestion") : tr("供电负荷过高", "Power congestion");
  const links = completed.map((order) => {
    const site = region.sites.find(({id}) => id === order.site);
    return `<li><button type="button" class="text-button" data-dev-action="site" data-dev-site="${site.id}">
      ${localized(projectPlans[order.plan].label)} · ${localized(site.label)}</button></li>`;
  }).join("");
  return `
    <div class="section-bar">
      <h2>${final ? tr("最终结算", "Campaign result") : tr("年度结算", "Annual report")}</h2>
      <select data-report-year aria-label="${tr("结算年度", "Report year")}">
        ${[...current.history].reverse().map((entry) => `<option value="${entry.year}" ${entry.year === year ? "selected" : ""}>${developmentYearLabel(entry.year)}</option>`).join("")}
      </select>
    </div>
    <p class="subhead">${tr("模拟情景", "Simulated conditions")} · ${localized(developmentEvents[year - 1].label)}</p>
    ${final ? `<div class="final-outcome"><strong>${met} / ${objectives.length}</strong>
      <span>${met === objectives.length ? tr("全部发展目标达成", "All objectives achieved") : tr("发展目标达成", "Objectives achieved")}</span></div>` : ""}
    <h3>${tr("财政流水", "Budget ledger")}</h3>
    ${financeTable(report)}
    <h3>${tr("本年变化", "Year-over-year change")}</h3>
    <dl class="kv">
      ${["output", "jobs", "live"].map((key) => `<dt>${localized(developmentLabels[key])}</dt><dd>${indexValue(metrics[key])} <small>(${signedIndex(metrics[key] - previous[key])})</small></dd>`).join("")}
      <dt>${tr("货运需求 / 运能", "Freight demand / capacity")}</dt><dd>${metrics.freightDemand} / ${metrics.freight}</dd>
      <dt>${tr("用电需求 / 容量", "Power demand / capacity")}</dt><dd>${metrics.powerDemand} / ${metrics.power}</dd>
    </dl>
    <p class="insight">${isLimited
      ? tr(`${cause}压低了可兑现产出。本年潜在产出指数为 ${indexValue(metrics.potential)}，实际为 ${indexValue(metrics.output)}。`,
        `${cause} limited output. The potential index was ${indexValue(metrics.potential)} and the realised index was ${indexValue(metrics.output)}.`)
      : tr("本年货运和电力均在容量内，产出按项目和市场需求兑现。", "Freight and power stayed within capacity. Output reflected open projects and market demand.")}</p>
    <h3>${tr("本年投运", "Opened this year")}</h3>
    ${completed.length ? `<ul class="completed-list">${links}</ul>` : `<p class="fine">${tr("本年没有新项目投运。", "No projects opened this year.")}</p>`}
    ${final ? `<h3>${tr("发展目标", "Objectives")}</h3>${objectivesTable(region, metrics, report.endingBudget)}
      <div class="inline-actions"><button type="button" class="primary" data-dev-action="regions">${tr("选择另一个开局", "Choose another region")}</button>
      <button type="button" class="secondary" data-dev-action="restart">${tr("重新开局", "Restart")}</button></div>`
      : `<div class="inline-actions"><button type="button" class="secondary" data-dev-action="tab" data-dev-tab="build">${tr("返回建设", "Back to construction")}</button></div>`}`;
}

function loadMeter(label, demand, capacity) {
  const load = demand / capacity * 100;
  return `<div class="dock-stat ${load > 100 ? "over-capacity" : ""}">
    <span>${label}</span><strong>${demand} / ${capacity}</strong>
    <div class="capacity-meter" title="${percent(load)}"><i style="width:${Math.min(load, 100)}%"></i></div>
  </div>`;
}

function renderDevelopmentDock(current) {
  const done = gameDone(developmentRun);
  const firstInvestment = developmentView.tab === "intro" && !current.ordered.length;
  const next = developmentEvents[current.year - 1];
  const {metrics, forecast} = current;
  const changes = [next.market ? tr(`订单 ${signedIndex(next.market)}%`, `Orders ${signedIndex(next.market)}%`) : "",
    next.freight ? tr(`货运需求 ${signedIndex(next.freight)}`, `Freight demand ${signedIndex(next.freight)}`) : "",
    next.power ? tr(`用电需求 ${signedIndex(next.power)}`, `Power demand ${signedIndex(next.power)}`) : ""].filter(Boolean).join(" · ");
  $("#development-dock").innerHTML = `
    <div class="dock-turn">
      <strong>${done ? tr("经营结束", "Campaign complete") : tr(`第 ${current.year} / ${developmentYears} 年`, `Year ${current.year} of ${developmentYears}`)}</strong>
      <small>${done ? tr("已结算 12 年", "12 years settled") : localized(next.label)}${!done && changes ? ` · ${changes}` : ""}</small>
    </div>
    <div class="dock-metrics" aria-label="${tr("模拟指标", "Simulation metrics")}">
      <div class="dock-stat"><span>${tr("可用预算", "Budget")}</span><strong>${budgetPoints(current.budget)}</strong></div>
      <div class="dock-stat"><span>${localized(developmentLabels.output)}</span><strong>${indexValue(metrics.output)}</strong></div>
      <div class="dock-stat"><span>${localized(developmentLabels.jobs)}</span><strong>${indexValue(metrics.jobs)}</strong></div>
      ${loadMeter(tr(done ? "货运负荷" : "预计货运", done ? "Freight load" : "Expected freight"), forecast.freightDemand, forecast.freight)}
      ${loadMeter(tr(done ? "用电负荷" : "预计用电", done ? "Power load" : "Expected power"), forecast.powerDemand, forecast.power)}
    </div>
    <button type="button" class="primary advance-button" data-dev-action="${done ? "result" : "advance"}" ${firstInvestment ? "disabled" : ""}>
      ${done ? tr("查看结局", "View result") : tr("结算本年", "Settle year")}
    </button>`;
}

function renderDevelopmentLegend() {
  const run = developmentRun;
  const types = run ? [...new Set(developmentRegions[run.regionId].sites.map((site) => site.type))] : [];
  $("#legend").innerHTML = `<div class="legend-title">${run ? tr("建设地点", "Project sites") : tr("可选开局", "Starting regions")}</div>
    <div class="legend-list">${types.map((type) => `
      <div class="legend-row"><span class="swatch" style="background:${developmentTypes[type].color}"></span>${localized(developmentTypes[type].label)}</div>`).join("")}
      <div class="legend-row"><span class="swatch boundary game-boundary-swatch"></span>${tr("地区范围", "Region extent")}</div>
    </div>`;
}

function renderDevelopment({keepScroll = false} = {}) {
  if (state.mode !== "develop") return;
  const panel = $("#inspector");
  const originalScroll = panel.scrollTop;
  $("#development-dock").hidden = !developmentRun || state.mode !== "develop";
  renderDevelopmentLegend();
  if (ready) engine.setDevelopment(true, developmentRun, developmentView.site);
  if (!developmentRun) {
    showInspector(tr("发展模式", "Development"), `
      ${developmentView.notice ? `<p class="development-notice" role="status">${localized(developmentReasons[developmentView.notice])}</p>` : ""}
      ${developmentStartPanel()}`);
    panel.scrollTop = 0;
    return;
  }
  const region = developmentRegions[developmentRun.regionId];
  const current = developmentState(developmentRun);
  const tabs = {region: ["地区", "Region"], build: ["建设", "Build"], report: ["结算", "Reports"]};
  const tab = developmentView.tab;
  const panelForTab = {intro: introductionPanel, build: (value) => developmentBuildPanel(region, value),
    report: (value) => developmentReportPanel(region, value), region: (value) => developmentRegionPanel(region, value)};
  const body = panelForTab[tab](current);
  showInspector(localized(region.label), `
    <nav class="development-tabs" aria-label="${tr("发展操作", "Development actions")}">
      ${Object.entries(tabs).map(([id, label]) => `<button type="button" data-dev-action="tab" data-dev-tab="${id}"
        aria-pressed="${tab === id || tab === "intro" && id === "build"}">${localized(label)}</button>`).join("")}
    </nav>
    ${developmentView.notice ? `<p class="development-notice" role="status">${localized(developmentReasons[developmentView.notice])}</p>` : ""}
    ${developmentView.saved ? "" : `<p class="development-notice" role="status">${tr("浏览器未启用本地存档，本局保留在当前标签页。", "Local saving is unavailable. This campaign is kept in this tab.")}</p>`}
    ${body}`);
  panel.scrollTop = keepScroll ? originalScroll : 0;
  renderDevelopmentDock(current);
}

function showDevelopmentRules(restart = false) {
  $("#development-title").textContent = restart ? tr("重新开局", "Restart campaign") : tr("发展模式规则", "Development Rules");
  $("#development-dialog-body").innerHTML = restart ? `
    <p>${tr("这会替换当前地区的本地存档。", "This will replace the local save for this region.")}</p>
    <div class="inline-actions"><button type="button" class="primary" data-dev-action="confirm-restart">${tr("确认重新开局", "Confirm restart")}</button>
    <button type="button" class="secondary" data-close-dialog>${tr("取消", "Cancel")}</button></div>` : `
    <h3>${tr("建设与年度结算", "Construction and settlement")}</h3>
    <p>${tr("一局 12 年。下达指令时扣除项目费用，当年可撤回。全区最多有两个在建计划。工期从安排的年份算起，项目在预定年份末投运并计入该年结算。维护费用从投运当年起计算。",
      "A campaign lasts 12 years. Orders spend budget immediately and may be cancelled in the same year. Two projects can be underway at once. Construction starts in the order year. Projects enter service and charge upkeep in their completion year.")}</p>
    <h3>${tr("产出、就业与容量", "Output, jobs and capacity")}</h3>
    <p>${tr("产出和就业以开局指数 100 为基准。产出潜力来自开局和投运项目，再受外部订单影响。若货运或用电需求超过容量，较紧的瓶颈按容量与需求之比压低产出。就业和宜居也会受拥堵影响。",
      "Output and jobs start at an index of 100. Open projects add potential output, and external orders adjust it. If freight or power demand exceeds capacity, the tighter bottleneck reduces output in proportion to capacity divided by demand. Congestion also affects jobs and livability.")}</p>
    <p>${tr("期末预算等于期初预算减建设投入、加经营收入、减维护。经营收入按地区基础收入加每多 1 点产出约 0.24 点计算。",
      "Closing budget equals opening budget minus investment, plus operating revenue, minus upkeep. Each extra output point adds about 0.24 budget points to base revenue.")}</p>
    <h3>${tr("资料与存档", "Evidence and saves")}</h3>
    <p>${tr("地区卡片链接真实统计，项目、资金、容量和事件是模拟设定。每个地区单独在当前浏览器存档。",
      "Region cards link to observed statistics. Projects, finance, capacity and events are simulated. Each region has its own save in this browser.")}</p>`;
  $("#development-dialog").showModal();
}

function selectDevelopmentReport(year) {
  developmentView.reportYear = year;
  renderDevelopment();
  $("#inspector [data-report-year]")?.focus();
}

function showDevelopmentSaves(notice = null) {
  const dialog = $("#development-dialog");
  $("#development-title").textContent = tr("存档", "Campaign saves");
  $("#development-dialog-body").innerHTML = `
    <p>${tr("每个地区在当前浏览器保存一局。可以导出 JSON，将进度带到另一台设备、浏览器或网址。",
      "Each region saves one campaign in this browser. Export JSON to move a campaign to another device, browser or address.")}</p>
    ${notice ? `<p class="development-notice" role="status">${localized(developmentReasons[notice])}</p>` : ""}
    ${pendingImport ? `<p>${tr("导入地区", "Import region")} <strong>${localized(developmentRegions[pendingImport.game.regionId].label)}</strong>
      · ${tr(`已结算 ${pendingImport.game.completedYears} 年`, `${pendingImport.game.completedYears} years settled`)}</p>
      ${pendingImport.expected ? `<p>${tr("确认后将替换浏览器中该地区的存档。", "Confirm to replace the existing save for this region.")}</p>` : ""}
      <button type="button" class="primary" data-dev-action="confirm-import">${tr("确认导入", "Confirm import")}</button>`
      : `<div class="inline-actions">
        <button type="button" class="primary" data-dev-action="export" ${developmentRun ? "" : "disabled"}>${tr("导出当前局", "Export campaign")}</button>
        <button type="button" class="secondary" data-dev-action="pick-import">${tr("选择文件导入", "Choose a save file")}</button>
        <input id="development-save-file" type="file" accept=".json,application/json" hidden>
      </div>`}`;
  if (!dialog.open) dialog.showModal();
}

async function previewDevelopmentImport(file) {
  if (!file) return;
  pendingImport = null;
  const result = await useDevelopmentStorage(async () => {
    try {
      const game = restoreDevelopment(JSON.parse(await file.text()));
      if (!game) return {reason: "invalid-save"};
      const existing = await readDevelopmentSlot(game.regionId);
      return existing.reason ? existing : {import: {game, expected: existing.game}};
    } catch {
      return {reason: "invalid-save"};
    }
  });
  if (!result || !$("#development-dialog").open) return;
  pendingImport = result.import;
  showDevelopmentSaves(result.reason);
}

function downloadAtlasJson(filename, record) {
  const contents = JSON.stringify(record, null, 2);
  const url = URL.createObjectURL(new Blob([contents], {type: "application/json"}));
  const link = document.createElement("a");
  link.download = filename;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportDevelopment() {
  if (developmentRun) {
    downloadAtlasJson(`apac-atlas-${developmentRun.regionId}-year-${developmentRun.completedYears}.json`, developmentRecord(developmentRun));
  }
}

async function handleDevelopmentAction(data) {
  const {devAction: action, devRegion: regionId, devSite: siteId, devPlan: planId, devTab: tab} = data;
  if (developmentView.busy || state.mode !== "develop") return;
  if (action === "regions") {
    developmentRun = null;
    developmentView.notice = null;
    writeLocal(developmentActiveKey, "");
    state.open = true;
    renderDevelopment();
    focusDevelopment();
  } else if (action === "rules") {
    showDevelopmentRules();
  } else if (action === "saves") {
    pendingImport = null;
    showDevelopmentSaves();
  } else if (action === "export") {
    exportDevelopment();
  } else if (action === "pick-import") {
    $("#development-save-file").click();
  } else if (action === "confirm-import" && pendingImport) {
    const {game, expected} = pendingImport;
    const result = await useDevelopmentStorage(() => replaceDevelopment(expected, game));
    if (!result) return;
    pendingImport = null;
    if (result.reason) { showDevelopmentSaves(result.reason); return; }
    activateSavedRun(result);
    $("#development-dialog").close();
    state.open = true;
    renderDevelopment();
    focusDevelopment();
  } else if (action === "start") {
    await openDevelopment(regionId);
  } else if (action === "site") {
    chooseDevelopmentSite(siteId, true);
  } else if (action === "sites" || action === "tab" || action === "result") {
    developmentView.notice = null;
    developmentView.tab = action === "tab" ? tab : action === "result" ? "report" : "build";
    if (action === "sites") developmentView.site = null;
    if (action === "result") developmentView.reportYear = developmentYears;
    state.open = true;
    renderDevelopment();
    $("#inspector [aria-pressed='true']")?.focus({preventScroll: true});
  } else if (action === "fit") {
    focusDevelopment(true, true);
  } else if (action === "restart") {
    showDevelopmentRules(true);
  } else if (action === "confirm-restart" && developmentRun) {
    const before = developmentRun;
    const result = await useDevelopmentStorage(() => replaceDevelopment(before, developmentIdentity(before.regionId)));
    if (!result) return;
    $("#development-dialog").close();
    if (result.game) activateSavedRun(result);
    developmentView.notice = result.reason ?? null;
    renderDevelopment();
    focusDevelopment();
  } else if (developmentRun && ["build", "cancel", "advance"].includes(action)) {
    const run = developmentRun;
    const command = {id: newDevelopmentId(), action, site: siteId, plan: planId};
    const result = await useDevelopmentStorage(() => commitDevelopment(run, command));
    if (!result) return;
    if (result.reason) {
      if (result.reason === "conflict" && result.game) activateSavedRun(result);
      developmentView.notice = result.reason;
      renderDevelopment({keepScroll: true});
      return;
    }
    developmentRun = result.game;
    savedRuns.set(result.game.regionId, result.game);
    developmentView.notice = null;
    developmentView.saved = result.durable;
    if (action === "advance") {
      developmentView.tab = "report";
      developmentView.reportYear = developmentRun.completedYears;
      state.open = true;
    }
    $("#development-announcement").textContent = action === "advance"
      ? tr(`已结算第 ${developmentRun.completedYears} 年`, `Year ${developmentRun.completedYears} settled`)
      : (action === "build" ? tr("已安排建设", "Project scheduled") : tr("已撤回建设", "Project cancelled")) + " · " + localized(projectPlans[planId].label);
    renderDevelopment({keepScroll: action !== "advance"});
    if (action === "advance") $("#development-dock .advance-button")?.focus({preventScroll: true});
  }
}

function selectAtlasPlace(selection) {
  if (state.mode === "corridor") {
    const site = selection.type === "corridor-node" && corridorOpeningMapSite();
    if (site?.id === selection.id) {
      void handleCorridorAction("facility-closeup", {corridorId: site.id, corridorPlot: site.plot});
    } else selectCorridorPlace(selection);
  } else if (selection.type === "dev-region") void openDevelopment(selection.id);
  else if (selection.type === "dev-site") chooseDevelopmentSite(selection.id);
  else if (state.mode === "explore") selectPlace(selection);
}
