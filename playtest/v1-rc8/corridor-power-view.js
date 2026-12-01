const corridorPowerUnits = (amount) => tr(`${format(amount)} 单位`, `${format(amount)} units`);
const corridorPowerPlanLabel = (id) => localized(corridorPowerPlans[id]);
const corridorPowerLinkKey = (id) => id.startsWith("power/") ? id.slice(6) : "";

function corridorPowerGridSide(scenario, node) {
  const owner = scenario.nodes[node]?.owner;
  return owner && scenario.power?.grids[owner]?.node === node ? owner : null;
}

function corridorPowerFacilityMapped(id) {
  return corridorFacilityScene(id) && corridorGridWorksiteNodes.has(id) && Boolean(atlasWorksiteFootprints[id]);
}

function corridorPowerFacilityArea(id) {
  const {owner} = activeCorridorScenario.nodes[id];
  const focus = activeCorridorScenario.regions[owner].focus;
  return activeCorridorScenario.focusAreas?.[focus] ? focus : corridorView.area;
}

function openCorridorPowerFacility(id) {
  if (corridorView.layer !== "power" || !corridorPowerFacilityMapped(id)) return;
  const scenario = activeCorridorScenario;
  const report = corridorViewedReport();
  const plots = corridorFacilityWorksites(scenario, corridorRun, report, id).sort((a, b) => (b.opens ?? 0) - (a.opens ?? 0));
  const site = ["scheduled", "building", "operating", "available"]
    .map(phase => plots.find(plot => plot.phase === phase)).find(Boolean);
  const plot = site?.key;
  const trigger = `[data-corridor-action="power-facility"][data-corridor-id="${CSS.escape(id)}"]`;
  const origin = {...corridorReviewOrigin(trigger), node: id, area: corridorView.area, camera: corridorTerminalSnapshot().camera};
  if (origin.tab === "replay") stopCorridorReplay();
  Object.assign(corridorView, {tab: "network", layer: "flow", area: corridorPowerFacilityArea(id),
    year: report.year <= corridorRun.completedYears ? report.year : null,
    selection: {type: "corridor-node", id, ...(plot ? {plot} : {})}, powerFacilityOrigin: origin});
  state.open = true;
  renderCorridor();
  frameCorridorFacility(id, plot, true, Boolean(plot));
  focusCorridorInspectorControl($("#corridor-facility-heading"));
}

function returnCorridorPowerFacility(id) {
  if (corridorView.tab !== "network" || corridorView.selection?.id !== id || !corridorPowerFacilityMapped(id)) return;
  const origin = corridorView.powerFacilityOrigin;
  if (origin?.node === id) {
    Object.assign(corridorView, {tab: origin.tab, area: origin.area, powerFacilityOrigin: null});
    state.open = origin.open;
    restoreCorridorTerminalSnapshot(origin);
    $("#inspector").scrollTop = origin.scroll;
    $(origin.trigger)?.focus({preventScroll: true});
  } else {
    const report = corridorViewedReport();
    const settled = report.year <= corridorRun.completedYears;
    Object.assign(corridorView, {tab: settled ? "report" : "power", year: settled ? report.year : null, layer: "power"});
    selectCorridorPlace({type: "corridor-node", id}, true);
  }
}

function corridorPowerFacilitySupply(grid, report) {
  const row = (key, name, value) => `<div class="corridor-limit" data-power-facility-metric="${key}">
    <span>${name}</span><strong>${value}</strong></div>`;
  return `<div data-power-facility-year="${report.year}">
    ${row("industry", tr("产业供电／需求", "Industry supply / demand"), `${format(grid.industry)} / ${format(grid.industryDemand)}`)}
    ${row("imports", tr("跨区买电", "Power imported"), corridorPowerUnits(grid.imports))}
    ${row("spending", tr("供电支出", "Power spending"), budgetPoints(grid.spend))}
  </div>`;
}

function corridorPowerLinkPoints(scenario, {from, to, via = []}) {
  const point = (side) => scenario.nodes[scenario.power.grids[side].node].point;
  return [point(from), ...via, point(to)];
}

function corridorPowerLines(report) {
  const {power, openings} = activeCorridorScenario;
  const selected = corridorView.selection?.id;
  return Object.entries(power.links).map(([id, link]) => {
    const capacity = report?.flow.power.links[id].capacity ?? openings[link.from][link.limit];
    const used = report?.flow.power.links[id].used ?? 0;
    const focus = selected === "power/" + id;
    return line(corridorPowerLinkPoints(activeCorridorScenario, link), {
      id: "power/" + id, name: localized(link.label), width: 2.5 + Math.min(used * .65, 6) + (focus ? 2.2 : 0),
      color: capacity === 0 || used === capacity ? "#ffa987" : "#f1cf79", opacity: used || focus ? .97 : .55,
    });
  });
}

function corridorPowerPlanCard(report) {
  const grid = report.flow.power?.grids[corridorRun.side];
  if (!grid) return "";
  return `<div class="corridor-sourcing-link corridor-power-card">
    <p>${tr("预计产业供电", "Projected industry power")} · ${format(grid.industry)} / ${format(grid.industryDemand)}</p>
    <button class="secondary" type="button" data-corridor-action="tab" data-corridor-id="power">${tr("安排供电", "Manage power")}</button>
  </div>`;
}

function corridorPowerReportMap(report, forecast = false) {
  if (!report.flow.power) return "";
  if (corridorView.layer === "power") return corridorPowerPanel(report, forecast);
  const grid = report.flow.power.grids[corridorRun.side];
  if (!grid) return "";
  return `<div class="corridor-local-decision corridor-power-report" data-power-report-year="${report.year}">
    <span><strong>${tr("产业供电", "Industry power")}</strong>
      <small>${format(grid.industry)} / ${corridorPowerUnits(grid.industryDemand)}</small></span>
    <button id="corridor-power-report-map" class="secondary" type="button" data-corridor-action="power-report-map">
      ${tr("查看电网", "View power map")}</button></div>`;
}

function toggleCorridorPowerReportMap() {
  const {tab, layer} = corridorView;
  if (!["report", "replay"].includes(tab) || !corridorViewedReport()?.flow.power ||
      (tab === "replay" && corridorReplayComparisonSnapshot())) return;
  if (tab === "replay") stopCorridorReplay();
  if (layer === "power") {
    Object.assign(corridorView, {layer: "flow", selection: null});
    renderCorridor();
    $("#corridor-power-report-map")?.focus({preventScroll: true});
    return;
  }
  const node = activeCorridorScenario.power.grids[corridorRun.side]?.node;
  corridorView.layer = "power";
  if (node) {
    selectCorridorPlace({type: "corridor-node", id: node}, true);
  } else {
    corridorView.selection = null;
    renderCorridor();
    $("#corridor-power-heading")?.focus({preventScroll: true});
  }
}

function corridorPowerCapacityNote(report, id) {
  const change = report.eventImpact?.limits.find((entry) => entry.id === id);
  return change ? `<small data-power-capacity-adjustment="${id}">${tr(
    `调整前 ${format(change.before)} → 本年 ${format(change.after)}`,
    `Before annual adjustment ${format(change.before)} → this year ${format(change.after)}`)}</small>` : "";
}

function corridorPowerLinkSummary(id, report) {
  const {capacity, used, forward, reverse} = report.flow.power.links[id];
  const {from, to, label, limit} = activeCorridorScenario.power.links[id];
  return `<section class="corridor-power-focus" data-power-link="${id}">
    <div class="section-bar"><h3 id="corridor-power-selection" tabindex="-1">${localized(label)}</h3>
      <span>${!capacity ? tr("暂停", "Closed") : used === capacity ? tr("额度用尽", "At limit") :
        tr(`余量 ${corridorPowerUnits(capacity - used)}`, `${corridorPowerUnits(capacity - used)} spare`)}</span></div>
    <div class="corridor-limit"><span>${tr("输电量／上限", "Flow / limit")}${corridorPowerCapacityNote(report, limit)}</span>
      <strong>${format(used)} / ${corridorPowerUnits(capacity)}</strong></div>
    <div class="corridor-limit"><span>${corridorRegionName(from)} → ${corridorRegionName(to)}</span><strong>${corridorPowerUnits(forward)}</strong></div>
    <div class="corridor-limit"><span>${corridorRegionName(to)} → ${corridorRegionName(from)}</span><strong>${corridorPowerUnits(reverse)}</strong></div>
  </section>`;
}

function corridorPoweredHandlingRow(grid) {
  if (grid.industryCapacity === undefined) return "";
  const savings = corridorPowerUnits(grid.industryPowerSaving);
  return `<div class="corridor-limit" data-powered-handling="${grid.industryCapacity}" data-power-saved="${grid.industryPowerSaving}">
    <span>${tr("可供电的处理量", "Powered handling")}<small>
      ${tr(`自动化节省 ${savings}`, `Automation saves ${savings}`)}</small></span>
    <strong>${corridorBatches(grid.industryCapacity)}</strong></div>`;
}

function corridorPowerGridDetails(side, grid, report, selected) {
  const statistic = (label, supply, demand) => `<div data-power-shortfall="${demand - supply}"><small>${label}</small>
    <strong>${format(supply)} / ${format(demand)}</strong></div>`;
  const shortfall = grid.industryDemand - grid.industry;
  const basicShortfall = grid.essentialDemand - grid.essential;
  const node = activeCorridorScenario.power.grids[side].node;
  const seeSite = corridorView.layer === "power" && corridorPowerFacilityMapped(node);
  return `<section class="corridor-power-grid" data-power-grid="${side}">
    <div class="section-bar"><h3 ${selected ? 'id="corridor-power-selection" tabindex="-1"' : ""}>${corridorRegionName(side)}</h3>
      ${basicShortfall || shortfall ? `<span class="corridor-power-warning">${basicShortfall
        ? tr(`基本用电缺 ${corridorPowerUnits(basicShortfall)}`, `Essential shortfall ${corridorPowerUnits(basicShortfall)}`)
        : tr(`产业用电缺 ${corridorPowerUnits(shortfall)}`, `Industry shortfall ${corridorPowerUnits(shortfall)}`)}</span>` : ""}</div>
    ${seeSite ? `<button class="secondary corridor-grid-facility-link" type="button" data-corridor-action="power-facility"
      data-corridor-id="${node}">${tr("查看电力工程", "View power worksites")}</button>` : ""}
    <div class="corridor-summary">
      ${statistic(tr("基本供电／需求", "Essential supply / demand"), grid.essential, grid.essentialDemand)}
      ${statistic(tr("产业供电／需求", "Industry supply / demand"), grid.industry, grid.industryDemand)}
      <div><small>${tr("买入／卖出", "Imported / exported")}</small><strong>${format(grid.imports)} / ${format(grid.exports)}</strong></div>
      <div><small>${tr("供电支出", "Power spending")}</small><strong>${budgetPoints(grid.spend)}</strong></div>
    </div>
    ${corridorPoweredHandlingRow(grid)}
    <details class="corridor-disclosure" ${selected ? "open" : ""}><summary>${tr("发电与互济收入", "Generation and power income")}</summary>
      ${Object.entries(grid.generation).map(([id, used]) => `<div class="corridor-limit" data-power-plant="${id}">
        <span>${localized(activeCorridorScenario.limits[id])}${corridorPowerCapacityNote(report, id)}</span>
        <strong>${format(used)} / ${corridorPowerUnits(report.flow.limits[id])}</strong></div>`).join("")}
      <div class="corridor-limit"><span>${tr("未调度电量", "Undispatched supply")}</span><strong>${corridorPowerUnits(grid.spare)}</strong></div>
      <div class="corridor-limit"><span>${tr("售电与过境收入", "Sales and transit income")}</span><strong>${budgetPoints(grid.revenue)}</strong></div>
    </details>
  </section>`;
}

function corridorPowerHistoryDock(report, facility) {
  const {grids, links} = report.flow.power;
  const pick = corridorView.selection;
  const link = pick?.type === "corridor-route" && links[corridorPowerLinkKey(pick.id)];
  const side = (pick?.type === "corridor-node" && corridorPowerGridSide(activeCorridorScenario, pick.id)) || corridorRun.side;
  const grid = grids[side];
  const pair = (used, limit) => `${format(used)} / ${format(limit)}`;
  const metrics = link ? [[tr("输电量／上限", "Flow / limit"), pair(link.used, link.capacity)],
    [tr("可用余量", "Spare capacity"), corridorPowerUnits(link.capacity - link.used)]]
    : grid ? [[tr("基本供电／需求", "Essential supply / demand"), pair(grid.essential, grid.essentialDemand)],
      [tr("产业供电／需求", "Industry supply / demand"), pair(grid.industry, grid.industryDemand)]] : [];
  const year = corridorYearLabel(report.year);
  const label = report.year > corridorRun.completedYears ? tr("供电预计", "Power forecast") : tr("供电结算", "Power settlement");
  const control = facility ? `data-corridor-action="power-facility-grid" data-corridor-id="${facility}"`
    : 'data-corridor-action="power-report-map"';
  const back = !facility ? tr("返回货流", "Back to freight") : corridorView.powerFacilityOrigin
    ? tr("返回电网", "Back to power map") : tr("本年电网", "Power map");
  const canPlan = corridorView.tab === "report" && report.year === corridorRun.completedYears &&
    !corridorFinished(corridorRun, activeCorridorScenario);
  const next = canPlan ? corridorYearLabel(corridorYear(corridorRun)) : null;
  return `${corridorDockOverview(year, label, {review: "power"})}
    <div class="dock-turn" id="corridor-turn-description"><strong>${year} · ${label}</strong></div>
    <div id="corridor-turn-metrics" class="dock-metrics" style="--corridor-metrics:2">
      ${metrics.map(([label, amount]) => `<div class="dock-stat"><span>${label}</span><strong>${amount}</strong></div>`).join("")}
    </div>
    <button class="${next ? "secondary" : "primary advance-button"}" type="button" ${control}>${back}</button>
    ${next ? `<button class="primary advance-button" type="button" data-corridor-action="tab" data-corridor-id="plan">
      ${tr(`安排${next}`, `Plan ${next}`)}</button>` : ""}`;
}

function corridorPowerPanel(report, forecast, interactive = false) {
  const {grids, links, transfers} = report.flow.power;
  const pick = corridorView.selection;
  const selected = pick?.type === "corridor-route" ? corridorPowerLinkKey(pick.id) : "";
  const selectedSide = pick?.type === "corridor-node" ? corridorPowerGridSide(activeCorridorScenario, pick.id) : null;
  const side = selectedSide ?? corridorRun.side;
  const grid = grids[side];
  const editable = interactive && forecast && side === corridorRun.side && grid;
  const reportMap = ["report", "replay"].includes(corridorView.tab) && corridorView.layer === "power";
  const prepare = editable && activeCorridorScenario.id === mainCorridorScenarioId &&
    corridorPowerPreparationYears(activeCorridorScenario, corridorRun).length;
  const shownTransfers = transfers.filter(({buyer, seller, path}) => selected ? path.includes(selected)
    : !grid || buyer === side || seller === side);
  const transferRows = shownTransfers.map(({seller, units, cost, path}) => {
    const regions = [seller];
    for (const id of path) {
      const {from, to} = activeCorridorScenario.power.links[id];
      regions.push(from === regions.at(-1) ? to : from);
    }
    return `<li class="corridor-chain" data-power-transfer-path="${path.join(" ")}">
      <span>${regions.map(corridorRegionName).join(" → ")}</span>
      <strong>${corridorPowerUnits(units)} · ${budgetPoints(units * cost)}</strong></li>`;
  }).join("");
  const rows = Object.entries(grids).map(([id, entry]) => `<tr><th scope="row">${interactive || reportMap
    ? `<button type="button" class="secondary corridor-grid-locate" data-corridor-action="power-grid" data-corridor-id="${id}"
      aria-pressed="${selectedSide === id}">${corridorRegionName(id)}</button>` : corridorRegionName(id)}</th>
    <td>${format(entry.essential)} / ${format(entry.essentialDemand)}</td><td>${format(entry.industry)} / ${format(entry.industryDemand)}</td>
    <td>${format(entry.imports)} / ${format(entry.exports)}</td></tr>`).join("");
  return `<section class="corridor-power-panel" data-power-year="${report.year}" data-power-forecast="${forecast}">
    <div class="section-bar"><h2 id="corridor-power-heading" tabindex="-1">${tr("区域供电", "Regional power")}</h2>
      ${reportMap && corridorView.tab === "replay"
        ? `<button type="button" class="secondary" data-corridor-action="power-report-map">${tr("返回货流", "Back to freight")}</button>` : ""}</div>
    <p class="subhead">${corridorYearLabel(report.year)} · ${forecast ? tr("预计", "Forecast") : tr("已结算", "Settled")}</p>
    ${selected && links[selected] ? corridorPowerLinkSummary(selected, report) : ""}
    ${grid && !selected ? corridorPowerGridDetails(side, grid, report, Boolean(selectedSide)) : ""}
    ${editable ? `<div class="corridor-industry-card">
      <label for="corridor-power-choice">${tr("供电安排", "Power plan")}</label>
      <select id="corridor-power-choice">${Object.keys(corridorPowerPlans).map((id) =>
        `<option value="${id}" ${id === grid.preference ? "selected" : ""}>${corridorPowerPlanLabel(id)}</option>`).join("")}</select>
      <div class="inline-actions"><button id="corridor-power-compare" type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="power">
        ${tr("对比供电方案", "Compare power plans")}</button>
        ${prepare ? `<button id="corridor-power-prepare" type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="power-preparation">
          ${tr("筹备供电考核", "Prepare for power assessments")}</button>` : ""}</div>
      <p class="fine">${tr("基本用电先分配。跨区优先会先为产业购电。保留后备会减少可售余电。",
        "Essential use clears first. Regional first buys power for industry first. Keeping a reserve reduces available exports.")}</p>
      <p class="fine">${tr("供电安排会沿用至下次调整。", "Your choice stays in place until you change it.")}</p>
    </div>` : ""}
    ${transferRows ? `<details class="corridor-disclosure" open><summary>${tr("购电路径与付款", "Power paths and payments")}</summary>
      <ul class="corridor-power-transfers">${transferRows}</ul></details>` : (selected || selectedSide)
        ? `<p class="fine">${tr("本年没有相关跨区交易。", "There are no related power trades this year.")}</p>` : ""}
    <details class="corridor-disclosure" open><summary>${tr("互济通道", "Exchange links")}</summary>
      ${Object.entries(links).map(([id, link]) =>
        `<button type="button" class="corridor-route-card corridor-power-link" data-corridor-action="locate-route" data-corridor-id="power/${id}"
          aria-pressed="${selected === id}" data-power-full="${link.used === link.capacity}">
          <span>${localized(activeCorridorScenario.power.links[id].label)}</span>
          <strong>${format(link.used)} / ${format(link.capacity)}</strong></button>`).join("")}
    </details>
    <details class="corridor-disclosure"><summary>${tr("各地供电", "Supply by region")}</summary>
      <table class="compare-table corridor-table"><thead><tr><th>${tr("地区", "Region")}</th><th>${tr("基本", "Essential")}</th>
        <th>${tr("产业", "Industry")}</th><th>${tr("进／出", "In / out")}</th></tr></thead><tbody>${rows}</tbody></table>
    </details>
    <p class="fine">${tr("电力单位与跨区连线用于游戏结算。", "Power units and connections are modeled.")} ${corridorSourceLink(activeCorridorScenario.power.source)}</p>
  </section>`;
}
