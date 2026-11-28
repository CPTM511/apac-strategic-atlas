const corridorFacilityCatalogs = new WeakMap();
const corridorWorksiteStyles = {
  available: {color: "#9ed4c9", fill: .14, height: 0},
  scheduled: {color: "#f4d991", fill: .32, height: 0},
  building: {color: "#f4b779", fill: .62, height: 110},
  operating: {color: "#87d3ba", fill: .75, height: 230},
};

function corridorFacilityCatalog(scenario, node) {
  if (!corridorFacilityCatalogs.has(scenario)) {
    const sites = new Map();
    const add = (id, project, key, joint) => {
      if (!sites.has(project.node)) sites.set(project.node, new Map());
      const plots = sites.get(project.node);
      if (!plots.has(key)) plots.set(key, {key, index: plots.size, joint, choices: []});
      plots.get(key).choices.push(id);
    };
    for (const [id, project] of Object.entries(scenario.projects)) add(id, project, "plot/" + project.plot, false);
    for (const [id, project] of Object.entries(scenario.cooperation?.projects ?? {})) add(id, project, "joint/" + id, true);
    corridorFacilityCatalogs.set(scenario, sites);
  }
  return corridorFacilityCatalogs.get(scenario).get(node);
}

function corridorFacilityWorksites(scenario, run, report, node) {
  const plots = corridorFacilityCatalog(scenario, node);
  if (!plots) return [];
  const settled = report.year <= run.completedYears;
  const asOf = settled ? report.year : run.completedYears;
  const staged = new Map();
  const record = (order, joint, scheduled = false) => {
    const project = joint ? scenario.cooperation.projects[order.id] : scenario.projects[order.id];
    if (project.node !== node) return;
    const key = joint ? "joint/" + order.id : "plot/" + project.plot;
    const opens = joint ? corridorJointOpening(scenario, order) : corridorProjectYear(scenario, order);
    const phase = scheduled ? "scheduled" : opens <= asOf ? "operating" : "building";
    staged.set(key, {...plots.get(key), choices: [order.id], phase, opens});
  };
  for (const order of settled ? report.projects : run.projects) record(order, false);
  for (const order of (settled ? report.cooperation?.jointProjects : run.jointProjects) ?? []) record(order, true);
  if (!settled) {
    if (run.draft.project) record({id: run.draft.project, year: report.year}, false, true);
    if (run.draft.joint) record({id: run.draft.joint.id, year: report.year}, true, true);
    for (const [key, plot] of plots) {
      if (plot.joint || staged.has(key)) continue;
      const choices = plot.choices.filter((id) => !corridorProjectReason(run, run.side, id, scenario));
      if (choices.length) staged.set(key, {...plot, choices, phase: "available"});
    }
  }
  return [...staged.values()].sort((a, b) => a.index - b.index);
}

function corridorWorksiteLabel(site) {
  if (site.choices.length > 1) return tr(`同一地块 · ${site.choices.length} 项方案`, `Shared plot · ${site.choices.length} plans`);
  const projects = site.joint ? activeCorridorScenario.cooperation.projects : activeCorridorScenario.projects;
  return localized(projects[site.choices[0]].label);
}

function corridorWorksiteStatus(site) {
  const phase = {available: ["可建设", "Available"], scheduled: site.joint ? ["拟共建", "Proposed"] : ["已安排", "Scheduled"],
    building: ["在建", "In construction"], operating: ["已投运", "Operating"]};
  return localized(phase[site.phase]);
}

function corridorWorksiteMap(works, node, selected) {
  const [lng, lat] = node.point;
  const longitudeScale = 111320 * Math.cos(lat * Math.PI / 180);
  const features = works.flatMap((site) => {
    const east = (site.index % 3 - 1) * 1180;
    const north = 1830 + Math.floor(site.index / 3) * 970;
    const ring = (x, y, width, depth) => [
      [x - width, y - depth], [x + width, y - depth], [x + width, y + depth],
      [x - width, y + depth], [x - width, y - depth],
    ].map(([a, b]) => [lng + a / longitudeScale, lat + b / 111320]);
    const style = corridorWorksiteStyles[site.phase];
    const active = site.key === selected;
    const properties = {id: site.key, phase: site.phase, name: `${corridorWorksiteLabel(site)} · ${corridorWorksiteStatus(site)}`,
      ...style, stroke: active ? "#fff2cc" : style.color, width: active ? 2.4 : 1.4};
    const polygon = (coordinates, roof, extra = {}) => ({type: "Feature", properties: {...properties, roof, ...extra},
      geometry: {type: "Polygon", coordinates: [coordinates]}});
    const parcel = polygon(ring(east, north, 490, 355), false);
    if (!style.height) return [parcel];
    return [parcel, polygon(ring(east, north + 115, 362, 155), true),
      polygon(ring(east - 115, north - 165, 242, 76), true, {height: style.height * .58})];
  });
  return collection(features);
}

function corridorWorksiteEffects(site, report) {
  if (site.phase === "available") return "";
  const scenario = activeCorridorScenario;
  const project = (site.joint ? scenario.cooperation.projects : scenario.projects)[site.choices[0]];
  const limits = Object.entries(site.joint ? project.gains : project.limits);
  const rates = Object.values(project.rates ?? {});
  const relief = Object.entries(project.relief ?? {}).map(([id, gain]) =>
    tr(`${localized(scenario.limits[id])}减容时最多恢复 ${format(gain)} 单位`,
      `Restore up to ${format(gain)} units if ${localized(scenario.limits[id])} is disrupted`));
  const timing = site.phase === "operating" ? tr(`${corridorYearLabel(site.opens)}投运`, `Opened in ${corridorYearLabel(site.opens)}`)
    : tr(`预计${corridorYearLabel(site.opens)}投运`, `Expected in ${corridorYearLabel(site.opens)}`);
  return `<div class="corridor-worksite-effects" data-worksite-phase="${site.phase}">
    <h3 id="corridor-worksite-heading" tabindex="-1">${corridorWorksiteLabel(site)}</h3>
    <p class="fine">${corridorWorksiteStatus(site)} · ${timing}</p>
    ${limits.length ? `<p class="fine">${tr("设计增量 · 本回合已用／上限", "Design gain · Turn use / limit")}</p>
      ${limits.map(([id, gain]) => `<div class="corridor-limit" data-worksite-limit="${id}">
        <span>${localized(scenario.limits[id])} ${signedIndex(gain)}</span>
        <strong>${format(report.flow.used[id])} / ${format(report.flow.limits[id])}</strong></div>`).join("")}` : ""}
    ${rates.length ? `<p class="fine">${tr("相关运费费率变化（点／批）", "Affected freight rate changes (pts / lot)")} ·
      ${rates.map(signedIndex).join(" · ")}</p>` : ""}
    ${relief.length ? `<p class="fine">${relief.join(tr("，", ", "))}</p>` : ""}
  </div>`;
}

function corridorFacilityWorksitePanel(works, report, selected) {
  if (!works.length) return "";
  return `<section class="corridor-worksites" aria-label="${tr("工程地块示意", "Schematic project plots")}">
    <div class="section-bar"><h3>${tr("工程地块示意", "Schematic project plots")}</h3>
      ${selected ? `<button class="secondary" type="button" data-corridor-action="facility-plots-all">${tr("所有地块", "All plots")}</button>` : ""}</div>
    <div class="corridor-worksite-list">${works.map((site) => `<button type="button" class="corridor-worksite-card"
      data-corridor-action="facility-plot" data-corridor-id="${site.key}" data-worksite-status="${site.phase}"
      aria-pressed="${selected?.key === site.key}" style="--worksite-color:${corridorWorksiteStyles[site.phase].color}">
      <span>${corridorWorksiteLabel(site)}</span><strong>${corridorWorksiteStatus(site)}</strong>
    </button>`).join("")}</div>
    ${selected ? corridorWorksiteEffects(selected, report) : ""}
  </section>`;
}

function corridorPathEffects(project) {
  const labels = activeCorridorScenario.limits;
  const capacity = Object.entries(project.limits).map(([id, amount]) => `${localized(labels[id])} +${format(amount)}`);
  const protection = Object.entries(project.relief ?? {}).map(([id, amount]) =>
    tr(`${localized(labels[id])}受限时保住最多 ${format(amount)} 单位`, `Offset up to ${format(amount)} capacity lost at ${localized(labels[id])}`));
  return `<p class="corridor-path-capacity">${capacity.join(" · ")}</p>
    ${protection.length ? `<p class="corridor-path-protection">${protection.join(tr("，", ", "))}</p>` : ""}`;
}

function corridorPathStage(id, order, expansion, compact = false) {
  const scenario = activeCorridorScenario;
  const project = scenario.projects[id];
  const year = corridorYear(corridorRun);
  const staged = corridorRun.draft.project === id;
  const finished = corridorFinished(corridorRun, scenario);
  const opening = corridorProjectYear(scenario, order ?? {id, year});
  const reason = order || staged || finished ? null : corridorProjectReason(corridorRun, corridorRun.side, id, scenario);
  const when = tr(`${corridorYearLabel(opening)}投运`, `Opens in ${corridorYearLabel(opening)}`);
  const operating = order && opening <= corridorRun.completedYears;
  const status = operating ? tr("已投运", "Operating")
    : order ? tr(`在建 · ${when}`, `In construction · ${when}`)
    : staged ? tr(`已安排 · ${when}`, `Scheduled · ${when}`)
    : finished ? tr("本局已结算", "Campaign complete")
    : reason === "locked" ? tr(`${corridorYearLabel(project.available)}可安排`, `Available in ${corridorYearLabel(project.available)}`)
    : reason ? corridorReasonText(reason) : when;
  const action = staged ? "cancel" : "order";
  const verb = staged ? tr("撤回安排", "Withdraw plan")
    : expansion ? tr("安排二期", "Schedule expansion") : tr("选择这条路线", "Choose this path");
  return `<div class="corridor-path-stage" data-path-project="${id}">
    ${compact ? "" : `<div class="section-bar"><strong>${expansion ? tr("二期", "Phase two") : tr("一期", "Phase one")} · ${localized(project.label)}</strong>
      <span>${budgetPoints(project.cost)}</span></div>`}
    ${corridorPathEffects(project)}
    <small>${tr(`工期 ${project.years} 年 · 每年维护 ${budgetPoints(project.upkeep)}`,
      `${project.years} year${project.years === 1 ? "" : "s"} to build · ${budgetPoints(project.upkeep)} yearly upkeep`)}</small>
    <div class="project-actions"><span class="project-status${operating ? " corridor-path-online" : ""}">${status}</span>
      ${order || finished ? "" : `<button class="${staged ? "secondary" : "primary"}" type="button" data-corridor-action="${action}"
        data-corridor-id="${id}" ${reason ? "disabled" : ""}>${verb}</button>`}</div>
  </div>`;
}

function corridorDevelopmentPanel(paths, opening = false) {
  const scenario = activeCorridorScenario;
  const orders = new Map(corridorRun.projects.filter(({owner}) => owner === corridorRun.side).map((order) => [order.id, order]));
  const selected = paths.find(({projects}) => orders.has(projects[0]));
  const drafted = paths.find(({projects}) => projects.includes(corridorRun.draft.project));
  const site = localized(scenario.nodes[scenario.projects[paths[0].projects[0]].node].label);
  const clearDraft = {...corridorRun, draft: {...corridorRun.draft, project: null}};
  const comparable = !selected && paths.every(({projects}) => !corridorProjectReason(clearDraft, corridorRun.side, projects[0], scenario));
  const choice = drafted && !selected ? `<p class="corridor-path-selection" role="status">${tr("本年已安排一期。结算前可撤回。", "Phase one is planned. You can withdraw before settlement.")}</p>` : "";
  return `<section class="corridor-paths" aria-labelledby="corridor-paths-heading">
    <div class="section-bar corridor-paths-header"><h3 id="corridor-paths-heading" tabindex="-1">${opening
      ? tr("首项工程", "First investment") : tr("发展路线", "Development paths")}</h3>
      ${comparable ? `<button class="${opening ? "primary" : "secondary"}" type="button" data-corridor-action="open-planner"
        data-corridor-id="paths">${opening ? tr("对比两项工程", "Compare projects") : tr("对比一期", "Compare phase one")}</button>` : ""}</div>
    <p class="fine corridor-path-site">${selected ? tr(`已为${site}选择「${localized(selected.label)}」。`, `${site} is committed to ${localized(selected.label).toLowerCase()}.`)
      : tr(`${site}两案共用用地，一期结算后锁定路线。`, `One site at ${site}. Phase one commits the path at settlement.`)}</p>
    ${choice}
    ${(selected ? [selected] : paths).map(({id, label, projects: [foundation, expansion]}) => {
      const final = scenario.projects[expansion];
      return `<article class="corridor-path${drafted?.id === id || selected?.id === id ? " corridor-path-selected" : ""}" data-development-path="${id}">
        <div class="section-bar corridor-path-title"><h4>${localized(label)}</h4>
          ${selected ? "" : `<span>${budgetPoints(scenario.projects[foundation].cost)}</span>`}</div>
        ${corridorPathStage(foundation, orders.get(foundation), false, !selected)}
        ${selected ? corridorPathStage(expansion, orders.get(expansion), true) :
          `<details class="corridor-details corridor-path-next">
            <summary>${tr(`查看二期 · ${corridorYearLabel(final.available)}起`, `Phase two · From ${corridorYearLabel(final.available)}`)}</summary>
            <p class="fine">${localized(final.detail)}</p>${corridorPathEffects(final)}
          </details>`}
      </article>`;
    }).join("")}
  </section>`;
}

function corridorLocalActivityLabel(scenario, side) {
  const role = scenario.strategy.roles[side];
  return role.measure === null && !role.tradeMeasure ? tr("本地处理量", "Local throughput") : tr("本地交付", "Local deliveries");
}

function corridorImpactMap(report, impact) {
  const base = corridorMapState(report, {preview: true, layer: "flow"});
  const routes = new Map(impact.routes.map(({id, before, after}) => [id, after - before]));
  const limits = new Map(impact.limits.map(({id, before, after}) => [id, after - before]));
  const pins = base.pins.map((pin) => ({...pin, planningDelta: limits.get(pin.limit) ?? 0}));
  return {...base, pins, lines: corridorMapChangeLines(base.lines, routes)};
}

function toggleCorridorOpeningMap() {
  if (corridorView.tab !== "report") return;
  const report = corridorRun?.history[corridorView.year - 1];
  const impact = corridorSettledOpeningImpact(report);
  if (!impact) return;
  const showing = corridorView.layer !== "opening-impact";
  corridorView.layer = showing ? "opening-impact" : "flow";
  corridorView.selection = null;
  if (showing && impact.routes.length) {
    selectCorridorPlace({type: "corridor-route", id: impact.routes[0].id}, true);
  } else if (showing) {
    const opened = report.opened.find(({owner}) => owner === corridorRun.side);
    selectCorridorPlace({type: "corridor-node", id: activeCorridorScenario.projects[opened.id].node}, true);
  } else {
    renderCorridor({keepScroll: true});
  }
  const target = $(showing ? "#corridor-opening-impact-heading" : "#corridor-opening-map");
  target?.scrollIntoView({block: showing ? "start" : "nearest"});
  target?.focus({preventScroll: true});
}

function corridorImpactRouteCards(changes) {
  const change = (before, after) => `${format(before)} → ${format(after)}`;
  const routes = corridorRoutes(activeCorridorScenario);
  return changes.map(({id, before, after}) =>
    `<button type="button" class="corridor-route-card" data-corridor-action="locate-route" data-corridor-id="${id}"
      aria-pressed="${corridorView.selection?.id === id}" style="--route-color:${after > before ? corridorMapChangeColors.up : corridorMapChangeColors.down}">
      <span><strong>${localized(routes[id].label)}</strong><small>${tr("在地图定位", "Locate on map")}</small></span>
      <span><strong>${change(before, after)}</strong><small>${signedIndex(after - before)} ${tr("批", "lots")}</small></span>
    </button>`).join("");
}

function corridorOpeningImpactPanel(impact) {
  const scenario = activeCorridorScenario;
  const change = (before, after) => `${format(before)} → ${format(after)}`;
  const routeList = corridorImpactRouteCards(impact.routes);
  const limits = impact.limits.map(({id, before, after}) =>
    `<div class="corridor-limit" data-opening-limit="${id}"><span>${localized(scenario.limits[id])}</span>
      <strong>${change(before, after)}</strong></div>`).join("");
  const regional = Object.entries(impact.cash).filter(([id, amount]) => id !== corridorRun.side && amount)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || corridorTie(a[0], b[0]));
  return `<section class="corridor-explanation corridor-opening-impact" aria-labelledby="corridor-opening-impact-heading">
    <h3 id="corridor-opening-impact-heading" tabindex="-1">${tr("工程投运影响", "Opening impact")}</h3>
    <p class="fine">${tr("沿用同一年的订单和已生效预约，比较未投运与实际结算。", "Compare settlement with the same year’s orders and active bookings, with and without the openings.")}</p>
    ${routeList ? `<p class="fine">${tr("线路货量 · 未投运 → 实际（批）", "Route volume · without opening → settled (lots)")}</p>
      <div class="corridor-route-list corridor-opening-routes">${routeList}</div>`
      : `<p class="fine">${tr("本年各线路货量相同。", "Route volumes were unchanged this year.")}</p>`}
    ${limits ? `<h4>${tr("运力 · 未投运 → 实际", "Capacity · without opening → settled")}</h4>${limits}` : ""}
    ${regional.length ? `<h4>${tr("其他地区经营收支变化", "Operating balance changes in other regions")}</h4>
      ${regional.map(([id, amount]) => `<div class="corridor-limit" data-opening-region="${id}">
        <span>${corridorRegionName(id)}</span><strong>${corridorSigned(amount)}</strong></div>`).join("")}` : ""}
  </section>`;
}

function corridorOpeningImpactDock(report, impact) {
  const {selection} = corridorView;
  const route = impact.routes.find(({id}) => id === selection?.id);
  const current = selection?.type === "corridor-route" && corridorCurrentRoute(selection.id);
  const next = corridorYearLabel(corridorYear(corridorRun));
  const back = current ? tr("结算", "Results") : tr("返回结算", "Back to results");
  const regions = Object.entries(impact.cash).filter(([id, amount]) => id !== corridorRun.side && amount).length;
  return `<div class="dock-turn"><strong>${corridorYearLabel(report.year)} · ${tr("工程影响", "Opening impact")}</strong>
    <small>${tr("未投运 → 实际", "Without opening → settled")}</small></div>
    <div class="dock-metrics corridor-planning-metrics" style="--corridor-metrics:2">
      <div class="dock-stat"><span>${route ? tr("选中线路货量（批）", "Selected route volume (lots)") : tr("货量变化线路", "Routes with volume changes")}</span>
        <strong>${route ? `${format(route.before)} → ${format(route.after)}` : format(impact.routes.length)}</strong></div>
      <div class="dock-stat"><span>${tr("其他地区收支变化", "Other regions with balance changes")}</span>
        <strong>${format(regions)} ${tr("地", regions === 1 ? "region" : "regions")}</strong></div>
    </div>
    <div class="corridor-opening-actions">
      <button type="button" class="${current ? "secondary" : "primary"}" aria-label="${tr("返回结算", "Back to results")}"
        data-corridor-action="opening-map">${back}</button>
      ${current ? `<button type="button" class="primary" data-corridor-action="route-current" data-corridor-id="${selection.id}">
        ${tr(`规划${next}`, `Plan ${next}`)}</button>` : ""}
    </div>`;
}

function corridorEventImpactAvailable(report) {
  return activeCorridorScenario.id === mainCorridorScenarioId && corridorEventMeasures.has(report) &&
    Object.values(report.event.limits).some((delta) => delta < 0);
}

function corridorEventRoutes(report) {
  const {freight, nodes, edges} = activeCorridorScenario;
  const routes = corridorRoutes(activeCorridorScenario);
  const relevant = (id) => {
    const route = routes[id];
    const cargo = freight[route.cargo];
    return cargo?.owner === corridorRun.side || cargo?.buyer === corridorRun.side || route.path.some((key) =>
      [edges[key].from, edges[key].to].some((node) => nodes[node].owner === corridorRun.side));
  };
  return [...report.eventImpact.routes].sort((a, b) => Number(relevant(b.id)) - Number(relevant(a.id)) ||
    Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || b.before - a.before || corridorTie(a.id, b.id));
}

function corridorEventImpactNotice(report) {
  if (!corridorEventImpactAvailable(report)) return "";
  const {local} = corridorEventMeasures.get(report);
  const change = local[1] - local[0];
  return `<div class="corridor-local-decision corridor-event-notice">
    <span><strong>${tr("本年运力变动", "Capacity changes")}</strong><small>${corridorLocalActivityLabel(activeCorridorScenario, corridorRun.side)} ·
      ${signedIndex(change)} ${tr("批", "lots")}</small></span>
    <button type="button" class="secondary" data-corridor-action="capacity-map">${tr("在地图查看", "View on map")}</button></div>`;
}

function openCorridorEventImpact() {
  if (!["plan", "report"].includes(corridorView.tab)) return;
  const report = corridorView.tab === "plan" ? corridorResolve(corridorRun, activeCorridorScenario) : corridorViewedReport();
  if (!corridorEventImpactAvailable(report)) return;
  const origin = {tab: corridorView.tab, year: corridorView.year, layer: corridorView.layer, selection: corridorView.selection,
    scroll: $("#inspector").scrollTop};
  const year = report.year <= corridorRun.completedYears ? report.year : null;
  const route = corridorEventRoutes(report)[0]?.id;
  Object.assign(corridorView, {tab: "capacity-impact", layer: "capacity-impact", year, selection: null,
    capacityReview: {origin, year}});
  if (route) selectCorridorPlace({type: "corridor-route", id: route}, true);
  else renderCorridor();
  $("#corridor-capacity-impact-heading")?.focus({preventScroll: true});
}

function returnCorridorEventImpact() {
  const review = corridorView.capacityReview;
  if (!review) return;
  if (corridorView.tab === "capacity-impact") {
    Object.assign(corridorView, {tab: review.origin.tab, year: review.origin.year, layer: review.origin.layer,
      selection: review.origin.selection, capacityReview: null});
    renderCorridor();
    $("#inspector").scrollTop = review.origin.scroll;
    $('[data-corridor-action="capacity-map"]')?.focus({preventScroll: true});
  } else if (["network", "booking"].includes(corridorView.tab) && review.route) {
    Object.assign(corridorView, {tab: "capacity-impact", year: review.year, layer: "capacity-impact",
      selection: {type: "corridor-route", id: review.route}});
    renderCorridor();
    $("#corridor-capacity-impact-heading")?.focus({preventScroll: true});
  }
}

function corridorEventImpactPanel(report) {
  const {eventImpact: impact, event} = report;
  const routes = corridorEventRoutes(report);
  const limits = [...impact.limits].sort((a, b) => (a.after - a.before) - (b.after - b.before));
  const cash = Object.entries(impact.cash).filter(([, delta]) => delta).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const season = event.market && activeCorridorScenario.marketCycles.conditions.find(({id}) => id === event.market.id);
  return `<section class="corridor-event-impact">
    <h2 id="corridor-capacity-impact-heading" tabindex="-1">${tr("运力变动与分流", "Capacity changes and rerouting")}</h2>
    <p class="subhead">${localized(event.label)}${season ? ` · ${localized(season.label)}` : ""}</p>
    ${routes.length ? `<div class="corridor-route-list">${corridorImpactRouteCards(routes)}</div>` :
      `<p class="fine">${tr("两种运力下，各线路货量相同。", "Both capacity cases carry the same volume on each route.")}</p>`}
    ${limits.length ? `<details class="corridor-details"${routes.length ? "" : " open"}><summary>${tr("各环节的运力上限", "Capacity by stage")}</summary>
      ${limits.map(({id, before, after}) => `<div class="corridor-limit" data-capacity-limit="${id}"><span>${localized(activeCorridorScenario.limits[id])}</span>
        <strong>${format(before)} → ${format(after)}</strong></div>`).join("")}</details>` : ""}
    ${cash.length ? `<details class="corridor-details"><summary>${tr("各地经营收支变化", "Changes in regional operating cash")}</summary>
      ${cash.map(([id, delta]) => `<div class="corridor-limit" data-capacity-cash="${id}"><span>${corridorRegionName(id)}</span>
        <strong>${corridorSigned(delta)}</strong></div>`).join("")}</details>` : ""}
    <p class="fine">${tr("对照只取消本年运力调整，保留同样的订单、工程和生效预约。图中的运力变化含年度事件和市场周期。",
      "The comparison removes this year’s capacity adjustments and keeps orders, projects and active bookings fixed. Capacity adjustments include annual events and market conditions.")}</p>
  </section>`;
}

function corridorEventImpactDock(report) {
  const {local, network} = corridorEventMeasures.get(report);
  const id = corridorView.selection?.type === "corridor-route" ? corridorView.selection.id : null;
  const response = id && corridorCurrentRoute(id);
  const forecast = report.year > corridorRun.completedYears;
  const metric = (label, pair, kind) => `<div class="dock-stat" data-capacity-${kind}><span>${label}</span>
    <strong>${format(pair[0])} → ${format(pair[1])}</strong></div>`;
  return `<div class="dock-turn"><strong>${corridorYearLabel(report.year)} · ${forecast ? tr("预计影响", "Projected impact") : tr("结算影响", "Settled impact")}</strong>
    <small>${tr("无运力调整 → 本年", "Without capacity changes → this year")}</small></div>
    <div class="dock-metrics corridor-planning-metrics" style="--corridor-metrics:2">
      ${metric(corridorLocalActivityLabel(activeCorridorScenario, corridorRun.side), local, "local")}
      ${metric(tr("全网交付（批）", "Network deliveries (lots)"), network, "network")}</div>
    <div class="corridor-opening-actions">
      <button type="button" class="${response ? "secondary" : "primary"}" data-corridor-action="capacity-back">${tr("返回", "Back")}</button>
      ${response ? `<button type="button" class="primary" data-corridor-action="capacity-response" data-corridor-id="${id}">
        ${forecast ? tr("应对方案", "Compare responses") : tr("本年可选方案", "Current options")}</button>` : ""}
    </div>`;
}

function corridorLocalResults(report, openingImpact) {
  const scenario = activeCorridorScenario;
  const side = corridorRun.side;
  const opened = report.opened.filter(({owner}) => owner === side);
  const names = opened.map(({id}) => localized(scenario.projects[id].label)).join(tr("、", ", "));
  const order = report.ordered.find(({id, owner}) => owner === side && !opened.some((project) => project.id === id));
  const label = order && localized(scenario.projects[order.id].label);
  const due = order && corridorYearLabel(corridorProjectYear(scenario, order));
  const activity = order ? [...opened, order] : opened;
  const showing = corridorView.layer === "opening-impact";
  const next = corridorYearLabel(corridorYear(corridorRun));
  const plan = report.year === corridorRun.completedYears && !corridorFinished(corridorRun, scenario);
  return `<section class="corridor-early-result" data-opening-result-year="${report.year}">
    <div class="corridor-summary">
      <div><small>${corridorLocalActivityLabel(scenario, side)}</small>
        <strong>${corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report))}</strong></div>
      <div><small>${tr("本地期末预算", "Local closing budget")}</small><strong>${budgetPoints(report.closing[side])}</strong></div>
    </div>
    ${openingImpact || plan ? `<div class="inline-actions corridor-early-actions">
      ${openingImpact ? `<button type="button" class="secondary" id="corridor-opening-map" aria-pressed="${showing}"
        data-corridor-action="opening-map">${tr("在地图看工程影响", "Map opening impact")}</button>` : ""}
      ${plan ? `<button class="primary" type="button" data-corridor-action="tab" data-corridor-id="plan">${tr(`安排${next}`, `Plan ${next}`)}</button>` : ""}
    </div>` : ""}
    ${names ? `<p class="fine">${tr(`${names}已投运。`, `${names} opened.`)}</p>` : ""}
    ${order ? `<p class="fine">${tr(`${label}已开工，预计${due}投运。`, `${label} began construction and is due in ${due}.`)}</p>` : ""}
    ${activity.length ? `<div class="inline-actions corridor-opened-facilities">${activity.map(({id}) => {
        const project = scenario.projects[id];
        return `<button type="button" class="secondary" data-corridor-action="facility-opened" data-corridor-id="${project.node}"
          data-corridor-plot="plot/${project.plot}">${tr(`查看${localized(scenario.nodes[project.node].label)}`, `View ${localized(scenario.nodes[project.node].label)}`)}</button>`;
      }).join("")}</div>` : ""}
    ${showing && openingImpact ? corridorOpeningImpactPanel(openingImpact) : ""}
  </section>`;
}

function corridorDevelopmentReport(report) {
  const retained = report.developmentRelief.map(({id, amount}) => `${localized(activeCorridorScenario.limits[id])} +${format(amount)}`);
  return `<p class="corridor-explanation corridor-path-disruption">${tr(`应急枢纽本年抵消的减容 · ${retained.join(" · ")}`,
    `Continuity hub capacity preserved this year · ${retained.join(" · ")}`)}</p>`;
}
