function corridorConstructionSnapshot(run, scenario) {
  const year = corridorYear(run);
  const localOrder = (order, phase) => ({...order, phase, project: corridorProject(scenario, order.id, run),
    opens: corridorProjectYear(scenario, order)});
  const local = corridorConstructionOrders(run, run.side, scenario, year).map(order => localOrder(order, "building"));
  const draft = run.draft.project;
  if (draft) local.push(localOrder({id: draft, year}, "scheduled"));
  const through = Math.min(scenario.years, Math.max(year + 1, ...local.map(({opens}) => opens + 1)));
  const slots = Array.from({length: through - year + 1}, (_, index) => ({
    year: year + index, occupied: local.filter(({opens}) => opens >= year + index).length,
  }));
  for (const order of run.history.at(-1)?.opened ?? []) {
    if (order.owner === run.side) local.push(localOrder(order, "operating"));
  }
  const joint = [];
  const jointOrder = (order, proposed = false) => {
    const project = scenario.cooperation.projects[order.id];
    if (project.qualification || !project.partners.includes(run.side)) return;
    const opens = corridorJointOpening(scenario, order);
    if (proposed || opens >= run.completedYears) joint.push({...order, phase: proposed ? "scheduled" : opens < year ? "operating" : "building",
      project, opens, joint: true});
  };
  for (const order of run.jointProjects ?? []) jointOrder(order);
  if (run.draft.joint) jointOrder({...run.draft.joint, year}, true);
  const orderRows = (a, b) => Number(a.phase === "operating") - Number(b.phase === "operating") ||
    a.opens - b.opens || corridorTie(a.id, b.id);
  return {year, slots, local: local.sort(orderRows), joint: joint.sort(orderRows),
    limit: scenario.maxConstruction, draft, available: corridorAvailable(run, run.side, scenario)};
}

function currentCorridorConstruction() {
  if (activeCorridorScenario.id !== mainCorridorScenarioId || !corridorRun ||
      corridorFinished(corridorRun, activeCorridorScenario)) return null;
  return corridorConstructionSnapshot(corridorRun, activeCorridorScenario);
}

function corridorConstructionBrief(onReport = false) {
  const schedule = currentCorridorConstruction();
  if (!schedule || onReport && ![...schedule.local, ...schedule.joint].some(({phase}) => phase === "building")) return "";
  return `<div class="corridor-local-decision corridor-construction-entry" data-construction-turn="${schedule.year}">
    <span><strong>${tr("施工排期", "Construction schedule")}</strong>
      <small>${corridorYearLabel(schedule.year)} · ${tr("施工名额", "Construction slots")} ${schedule.slots[0].occupied} / ${schedule.limit}</small></span>
    <button type="button" class="secondary" data-corridor-action="construction-open">${tr("查看排期", "View schedule")}</button></div>`;
}

function corridorConstructionRows(rows, legend) {
  if (!rows.length) return "";
  return `<section class="corridor-construction-list"><h3>${legend}</h3>${rows.map(row => {
    const {id, year, opens, phase, joint, project} = row;
    const status = corridorWorksiteStatus(row);
    const availableMap = activeCorridorScenario.nodes[project.node].point &&
      corridorNodeOpen(activeCorridorScenario, project.node, corridorYear(corridorRun));
    const start = corridorYearLabel(year);
    const opening = corridorYearLabel(opens);
    const timing = joint && phase === "scheduled"
      ? tr(`通过后${opening}投运`, `Opens in ${opening} if accepted`)
      : tr(`${start}开工 · ${opening}投运`, `Start ${start} · Opening ${opening}`);
    return `<article class="corridor-construction-project" data-construction-project="${id}" data-construction-phase="${phase}">
      <div><strong>${localized(project.label)}</strong><small>${status} · ${timing}</small></div>
      ${availableMap || phase === "scheduled" && !joint ? `<div class="inline-actions">
        ${availableMap ? `<button type="button" class="secondary" data-corridor-action="construction-site" data-corridor-id="${id}"
          data-corridor-joint="${Boolean(joint)}">${tr("地图工地", "Map site")}</button>` : ""}
        ${phase === "scheduled" && !joint ? `<button type="button" class="text-button" data-corridor-action="construction-withdraw"
          data-corridor-id="${id}">${tr("撤回安排", "Withdraw order")}</button>` : ""}</div>` : ""}
    </article>`;
  }).join("")}</section>`;
}

function openCorridorConstruction() {
  const schedule = currentCorridorConstruction();
  if (!schedule) return;
  const {local, joint, year, slots, limit, available, draft} = schedule;
  corridorDialog(tr("施工排期", "Construction schedule"), `<div id="corridor-construction">
    <p class="fine">${corridorRegionName(corridorRun.side)} · ${corridorYearLabel(year)}</p>
    ${corridorView.notice ? `<p role="status" class="development-notice">${escape(corridorReasonText(corridorView.notice))}</p>` : ""}
    <dl class="corridor-construction-budget">
      <div><dt>${tr("本年下单", "Investment orders this year")}</dt><dd data-construction-orders>${draft ? 1 : 0} / 1</dd></div>
      <div><dt>${tr("可用预算", "Available budget")}</dt><dd data-construction-budget>${budgetPoints(available)}</dd></div>
    </dl>
    <h3>${tr("本地施工名额", "Local construction slots")}</h3>
    <ul class="corridor-construction-slots">
      ${slots.map(({year: due, occupied}) => `<li data-construction-year="${due}" data-full="${occupied === limit}"><span>${corridorYearLabel(due)}</span>
        <strong>${occupied} / ${limit}</strong></li>`).join("")}</ul>
    ${corridorConstructionRows(local, tr("本地工程", "Local projects"))}
    ${corridorConstructionRows(joint, tr("共建工程", "Joint projects"))}
  </div>`);
  const dialog = $("#development-dialog");
  dialog.querySelector("[data-close-dialog]").focus({preventScroll: true});
  dialog.scrollTop = 0;
}

function showCorridorConstructionSite(id, joint) {
  if (!$("#corridor-construction")?.closest("dialog")?.open) return;
  const schedule = currentCorridorConstruction();
  const row = (joint ? schedule?.joint : schedule?.local)?.find(entry => entry.id === id);
  const node = row?.project.node;
  if (!node || !activeCorridorScenario.nodes[node].point) return;
  $("#development-dialog").close();
  Object.assign(corridorView, {year: null, layer: "flow"});
  const plot = joint ? "joint/" + id : "plot/" + row.project.plot;
  if (corridorFacilityScene(node)) {
    focusCorridorFacility(node, true, plot);
    selectCorridorPlace({type: "corridor-worksite", id: plot});
  } else selectCorridorPlace({type: "corridor-node", id: node}, true);
}

async function withdrawCorridorConstruction(id) {
  const panel = $("#corridor-construction");
  if (!panel?.closest("dialog")?.open || corridorRun.draft.project !== id) return;
  const button = panel.querySelector('[data-corridor-action="construction-withdraw"]');
  button.disabled = true;
  await submitCorridorAction("cancel", id);
  if (panel.isConnected && panel.closest("dialog").open) openCorridorConstruction();
}

const corridorInfrastructureLabel = ["建设进度", "Infrastructure"];
const corridorInfrastructurePhases = {
  opened: {label: ["本年投运", "Opened this year"], color: "#ffe1a1"},
  building: {label: ["在建", "In construction"], color: "#f3b77d"},
  scheduled: {label: ["待结算", "Pending"], color: "#a5daf2"},
  operating: {label: ["此前投运", "Opened earlier"], color: "#8ed1b6"},
};

function corridorInfrastructureAvailable() {
  return corridorRun && activeCorridorScenario.id === mainCorridorScenarioId &&
    ["plan", "network", "report", "replay"].includes(corridorView.tab);
}

function corridorInfrastructureSnapshot(scenario, run, report) {
  const pending = report.year > run.completedYears;
  const through = pending ? run.completedYears : report.year;
  const sites = new Map();
  const counts = {opened: 0, building: 0, scheduled: 0, operating: 0};
  const record = (order, joint, staged = false) => {
    const project = joint ? scenario.cooperation.projects[order.id] : corridorProject(scenario, order.id, run);
    const {node} = project;
    if (project.qualification || !scenario.nodes[node].point || !corridorNodeOpen(scenario, node, report.year)) return;
    const opens = joint ? corridorJointOpening(scenario, order) : corridorProjectYear(scenario, order);
    const phase = staged ? "scheduled" : opens > through ? "building" : opens === report.year ? "opened" : "operating";
    const standby = !joint && order.id === (pending ? run.draft.standby : report.projectStandby);
    const plot = joint ? "joint/" + order.id : "plot/" + project.plot;
    if (!sites.has(node)) sites.set(node, []);
    sites.get(node).push({id: order.id, project, joint, plot, year: order.year, opens, phase, standby});
    counts[phase]++;
  };
  for (const order of pending ? run.projects : report.projects) record(order, false);
  for (const order of (pending ? run.jointProjects : report.cooperation?.jointProjects) ?? []) record(order, true);
  if (pending && run.draft.project) record({id: run.draft.project, year: report.year}, false, true);
  if (pending && run.draft.joint) record({id: run.draft.joint.id, year: report.year}, true, true);
  return {sites, counts, pending};
}

function corridorInfrastructurePin(orders) {
  const phases = Object.entries(corridorInfrastructurePhases);
  const summary = phases.flatMap(([phase, {label}]) => {
    const count = orders.filter(entry => entry.phase === phase).length;
    return count ? [`${localized(label)} ${format(count)}`] : [];
  });
  const status = phases.find(([phase]) => orders.some(order => order.phase === phase))?.[0] ?? "unbuilt";
  return {infrastructure: status, color: corridorInfrastructurePhases[status]?.color ?? "#c0d4cc",
    infrastructureLabel: summary.join(" · ") || tr("本年尚无工程", "No projects yet"), minZoom: 0};
}

function corridorInfrastructurePanel(report, snapshot) {
  const scenario = activeCorridorScenario;
  const {selection, area, tab} = corridorView;
  const selected = selection?.type === "corridor-node" ? selection.id : null;
  const {sites, counts, pending} = snapshot;
  const totals = [
    [tr("累计投运", "Commissioned"), counts.opened + counts.operating, "commissioned"],
    [localized(corridorInfrastructurePhases.opened.label), counts.opened, "opened"],
    [localized(corridorInfrastructurePhases.building.label), counts.building, "building"],
    ...(counts.scheduled ? [[localized(corridorInfrastructurePhases.scheduled.label), counts.scheduled, "scheduled"]] : []),
  ];
  const close = (action, label) => `<button type="button" class="secondary" data-corridor-action="${action}">${label}</button>`;
  const returnLabel = {plan: ["返回本年建设", "Back to build"], report: ["返回战报", "Back to report"],
    network: ["返回货流", "Back to freight"], replay: ["货运回放", "Freight replay"]}[tab];
  const statusLabel = order => order.standby ? corridorProjectOperationLabel(true) : localized(corridorInfrastructurePhases[order.phase].label);
  const lines = (orders) => orders.map(order => {
    const {id, plot, phase, project, joint, year, opens} = order;
    const opening = corridorYearLabel(opens);
    const timing = joint && phase === "scheduled" ? tr(`通过后${opening}投运`, `Opens in ${opening} if accepted`)
      : tr(`${corridorYearLabel(year)}开工 · ${opening}投运`, `Start ${corridorYearLabel(year)} · Opening ${opening}`);
    return `<li class="corridor-infrastructure-order" data-infrastructure-project="${id}" data-infrastructure-phase="${phase}"
      style="--infrastructure-color:${corridorInfrastructurePhases[phase].color}">
      <div><strong>${localized(project.label)}</strong><small>${statusLabel(order)} · ${timing}</small></div>
      ${atlasWorksiteFootprints[selected]?.[plot] ? `<button type="button" class="secondary" data-corridor-action="infrastructure-plot"
        data-corridor-id="${escape(plot)}" aria-pressed="${selection?.plot === plot}">${tr("查看工地", "View site")}</button>` : ""}</li>`;
  }).join("");
  const siteDetails = () => {
    const orders = sites.get(selected) ?? [];
    const node = scenario.nodes[selected];
    return `<div class="corridor-infrastructure-facility">
      <div class="section-bar"><h4 id="corridor-infrastructure-facility" tabindex="-1">${localized(node.label)}</h4>
        ${close("infrastructure-overview", tr("回到总览", "Back to overview"))}</div>
      <p class="fine">${corridorRegionName(node.owner)} · ${corridorYearLabel(report.year)}</p>
      ${orders.length ? `<ul class="corridor-infrastructure-list">${lines(orders)}</ul>`
        : `<p class="fine">${tr("截至所选年份，这处设施尚无工程。", "No projects at this facility by the selected year.")}</p>`}
      ${tab !== "replay" ? `<button type="button" class="secondary" data-corridor-action="regional-map" data-corridor-id="${selected}">
        ${tr("查看设施与货流", "Facility and freight")}</button>` : ""}</div>`;
  };
  const areas = scenario.focusAreas?.[area]?.bounds;
  const facilities = [...sites].filter(([id]) => {
    if (!areas) return true;
    const [lng, lat] = scenario.nodes[id].point;
    return lng >= areas[0][0] && lng <= areas[1][0] && lat >= areas[0][1] && lat <= areas[1][1];
  }).sort(([a, aOrders], [b, bOrders]) => {
    const opened = orders => orders.some(({phase}) => phase === "opened");
    return Number(opened(bOrders)) - Number(opened(aOrders)) ||
      Number(scenario.nodes[b].owner === corridorRun.side) - Number(scenario.nodes[a].owner === corridorRun.side) ||
      corridorTie(a, b);
  });
  const facilityList = (rows) => `<ul class="corridor-infrastructure-list">${rows.map(([id, orders]) => {
    const pin = corridorInfrastructurePin(orders);
    return `<li><button type="button" class="secondary corridor-infrastructure-site" data-corridor-action="infrastructure-site"
      data-corridor-id="${id}" style="--infrastructure-color:${pin.color}">
      <strong>${localized(scenario.nodes[id].label)}</strong><small>${pin.infrastructureLabel}</small></button></li>`;
  }).join("")}</ul>`;
  return `<section class="corridor-infrastructure" aria-labelledby="corridor-infrastructure-heading">
    <div class="section-bar"><h3 id="corridor-infrastructure-heading" tabindex="-1">${localized(corridorInfrastructureLabel)}</h3>
      ${close("infrastructure-close", localized(returnLabel))}</div>
    <p class="fine">${corridorYearLabel(report.year)} · ${pending ? tr("已确认工程与本地待结算安排", "Confirmed projects and your pending orders")
      : tr("已结算的工程", "Settled projects")}</p>
    <dl class="corridor-infrastructure-totals" aria-label="${tr("全网工程", "Network projects")}">
      ${totals.map(([label, count, id]) => `<div><dt>${label}</dt><dd data-infrastructure-count="${id}">${format(count)}</dd></div>`).join("")}</dl>
    ${selected ? siteDetails() : facilities.length ? facilityList(facilities.slice(0, 6)) + (facilities.length > 6
      ? `<details class="corridor-details"><summary>${tr("更多设施", "More facilities")} · ${format(facilities.length - 6)}</summary>${facilityList(facilities.slice(6))}</details>` : "")
      : `<p class="fine">${tr("当前地图范围内没有已下单的工程。", "No project orders in this map area.")}</p>`}
  </section>`;
}

function openCorridorInfrastructure() {
  if (!corridorInfrastructureAvailable()) return;
  if (corridorView.tab === "replay") stopCorridorReplay();
  corridorView.layer = "infrastructure";
  const {selection} = corridorView;
  corridorView.selection = selection?.type === "corridor-node" ? {type: selection.type, id: selection.id} : null;
  state.open = true;
  renderCorridor();
}

function selectCorridorInfrastructureSite(id, focus) {
  const node = activeCorridorScenario.nodes[id];
  if (!node?.point || !corridorNodeOpen(activeCorridorScenario, id, corridorVisibleYear())) return;
  if (corridorView.tab === "replay") stopCorridorReplay();
  corridorView.selection = {type: "corridor-node", id};
  state.open = true;
  renderCorridor({keepScroll: true});
  if (focus && ready) engine.map.easeTo({center: node.point, padding: padding(), duration: duration(420)});
  focusCorridorInspectorControl($("#corridor-infrastructure-facility"));
}

function selectCorridorInfrastructurePlot(plot) {
  const {selection} = corridorView;
  if (selection?.type !== "corridor-node" || !atlasWorksiteFootprints[selection.id]?.[plot]) return;
  const report = corridorViewedReport();
  const snapshot = corridorInfrastructureSnapshot(activeCorridorScenario, corridorRun, report);
  if (!snapshot.sites.get(selection.id)?.some(order => order.plot === plot)) return;
  if (corridorView.tab === "replay") stopCorridorReplay();
  corridorView.selection = {...selection, plot};
  renderCorridor({keepScroll: true});
  requestCorridorTerminal(selection.id);
  frameCorridorFacility(selection.id, plot, true, true);
  focusCorridorInspectorControl($(`[data-corridor-action="infrastructure-plot"][data-corridor-id="${CSS.escape(plot)}"]`));
}
