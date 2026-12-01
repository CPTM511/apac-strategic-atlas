const corridorRegionalColor = "#e9c779";
const corridorRegionalEdges = new WeakMap();
const corridorRegionalReports = new WeakMap();
const corridorVoyageScenes = new WeakMap();
const corridorHandlingScenes = new WeakMap();
let corridorFreightPlayback;
const corridorNanzihStageLabels = {
  taiwanIntake: ["收货区", "Receiving"],
  taiwanPackaging: ["封测区", "Packaging"],
  "nanzih-wafers": ["储备库", "Reserve"],
};

function corridorFacilityRoutes(flow, limit) {
  return Object.values(corridorFlowRoutes(flow)).filter(({lots, limits}) => lots > 0 && limits.includes(limit))
    .sort((a, b) => b.lots - a.lots || corridorTie(a.id, b.id));
}

function corridorRailDepartureRows(scenario, node, flow, limit) {
  const routes = corridorRoutes(scenario);
  const rows = limit ? corridorFacilityRoutes(flow, limit) : Object.values(corridorFlowRoutes(flow));
  return rows.filter(({id, lots}) => lots > 0 && routes[id].path.some((edge) => scenario.edges[edge].from === node));
}

function corridorRailDeparturePins(scenario, site, scene, report) {
  const rows = corridorFlowRoutes(report.flow);
  const routes = corridorRoutes(scenario);
  return scene.features.flatMap(({geometry, properties}) => {
    const route = properties.terminalRoute;
    if (properties.component !== "locomotive" || !route) return [];
    const {label, color} = routes[route];
    return [{id: `train/${site}/${route}`, point: corridorTerminalStageCenter(geometry),
      label, color, minZoom: 15.2, operation: {site, route, lots: rows[route].lots, year: report.year}}];
  });
}

function corridorPortFreightPanel(report, node) {
  const scenario = activeCorridorScenario;
  const program = corridorTransitProgram(scenario, corridorRun);
  const canTrack = program?.node === node;
  const port = corridorPortFreight(scenario, report, node);
  const year = corridorYearLabel(report.year);
  const settled = report.year <= corridorRun.completedYears;
  const date = settled ? tr(`${year}实绩`, `${year} settled`) : tr(`${year}预计`, `${year} forecast`);
  const routes = corridorRoutes(scenario);
  return `<section class="corridor-explanation" aria-labelledby="corridor-port-freight-heading"
      data-port-freight="${node}" data-port-freight-year="${report.year}">
    <div class="section-bar"><h3 id="corridor-port-freight-heading" tabindex="-1">${tr("港区装卸", "Terminal handling")}</h3><small>${date}</small></div>
    <dl class="corridor-industry-lots">
      <div><dt>${tr("外地货", "Other regions")}</dt><dd data-port-external="${port.external}">${corridorBatches(port.external)}</dd></div>
      <div><dt>${tr("本地货", "Local cargo")}</dt><dd data-port-local="${port.local}">${corridorBatches(port.local)}</dd></div>
      <div><dt>${tr("运费收入", "Freight receipts")}</dt><dd data-port-receipts="${port.receipts}">${budgetPoints(port.receipts)}</dd></div>
    </dl>
    <div class="corridor-limit"><span>${tr("共用装卸", "Shared handling")}</span><strong>${format(port.used)} / ${format(port.capacity)}</strong></div>
    ${!settled && canTrack && corridorView.goal !== "transit" ? `<button class="secondary" type="button"
      data-corridor-action="track-port-hub">${tr("追踪港口枢纽目标", "Track port hub goal")}</button>` : ""}
    ${!settled && corridorView.tab === "network" && corridorView.year === null && !corridorTerminalSites[node]?.tradePlanning
      ? corridorTerminalTradeControls(node, scenario.nodes[node].limit, report.year) : ""}
    ${port.routes.length ? `<details class="corridor-details"><summary>${tr("查看货运线路", "View freight routes")}</summary>
      ${port.routes.map(({id, lots, receipts}) => `<button type="button" class="corridor-limit" data-corridor-action="locate-route" data-corridor-id="${id}">
        <span>${localized(routes[id].label)}</span><strong>${corridorBatches(lots)}${receipts ? ` · ${budgetPoints(receipts)}` : ""}</strong></button>`).join("")}
      </details>` : ""}
    <p class="fine">${corridorSourceLink((canTrack ? program.source : scenario.strategy?.transit?.[scenario.nodes[node].owner]?.source)
      ?? scenario.nodes[node].source)}</p></section>`;
}

function corridorTerminalFeederAt(node, report) {
  if (!corridorTerminalSites[node]?.voyages) return;
  const {cooperation, routes, edges} = activeCorridorScenario;
  return Object.entries(cooperation?.connections ?? {}).find(([id, link]) =>
    corridorFeederCanInspect(id, link, report) && link.routes.some(route => routes[route].path.some(leg => {
      const {limit, from, to} = edges[leg];
      return limit === link.limit && (from === node || to === node);
    })));
}

function corridorTerminalFeederPin(node, terminal, report) {
  const entry = corridorTerminalFeederAt(node, report);
  const quay = terminal.features.find(({properties}) => properties.component === "quay-apron");
  if (!entry || !quay) return;
  const [id, link] = entry;
  const {used, capacity, spare} = corridorSharedSlots(link, report.flow);
  const [corner, , opposite] = quay.geometry.coordinates[0];
  const slots = `${format(used)}/${format(capacity)}`;
  const paused = corridorFeederPauseAccepted(id, report);
  return {id: `feeder/${node}/${id}`, point: corner.map((coordinate, i) => (coordinate + opposite[i]) / 2),
    label: paused ? ["支线停航", "Feeder paused"] : [`共用舱位 · ${slots}`, `Shared slots · ${slots}`], minZoom: 13.75,
    color: paused ? "#f18b72" : "#e9c779", bottleneck: capacity > 0 && spare === 0, operation: {site: node, feeder: id}};
}

function corridorTerminalFeederPanel(node, report) {
  const entry = corridorTerminalFeederAt(node, report);
  if (!entry) return "";
  const [id, link] = entry;
  const slots = corridorSharedSlots(link, report.flow);
  const {used, capacity, booked} = slots;
  const title = localized(activeCorridorScenario.cooperation.projects[id].label);
  const status = corridorConnectionStatus(id, report);
  const period = report.year <= corridorRun.completedYears ? `${corridorYearLabel(report.year)} · ${status}` : status;
  return `<section class="corridor-connection-routes" data-terminal-feeder="${id}" data-terminal-feeder-year="${report.year}">
    <div class="corridor-limit"><span><strong>${title}</strong><small>${period}</small></span>
      <strong data-terminal-feeder-load>${format(used)} / ${format(capacity)}</strong></div>
    ${corridorSharedSlotMeter(slots)}
    ${booked > 0 ? `<div class="corridor-limit"><span>${tr("预约已用", "Booked slots used")}</span><strong>${corridorBatches(booked)}</strong></div>` : ""}
    <div class="inline-actions"><button class="secondary" type="button" data-corridor-action="inspect-feeder"
      data-corridor-id="${id}">${tr("查看双向舱位", "Inspect shared slots")}</button>
      ${corridorFeederPauseButton(id, report.year)}</div>
  </section>`;
}

function corridorStraitPorts(scenario, link) {
  const ends = link.routes.flatMap(id => scenario.routes[id].path
    .map(leg => scenario.edges[leg]).filter(({limit}) => limit === link.limit)
    .flatMap(({from, to}) => [from, to]));
  return [...new Set([link.gateway, ...ends])];
}

function corridorStraitPortLink(node) {
  const scenario = activeCorridorScenario;
  return Object.entries(scenario.cooperation?.connections ?? {}).find(([, link]) =>
    link.gateway && corridorStraitPorts(scenario, link).includes(node));
}

function corridorStraitRouteLink(row) {
  if (!row) return;
  const scenario = activeCorridorScenario;
  return Object.entries(scenario.cooperation?.connections ?? {}).find(([, link]) => link.gateway &&
    (link.routes.includes(row.id) || row.limits.includes(scenario.nodes[link.gateway].limit) &&
      link.routes.some(id => scenario.routes[id].cargo === row.cargo)));
}

function corridorStraitPanel(node, report, [connection, link]) {
  const scenario = activeCorridorScenario;
  const gateway = corridorFeederGatewayUse(scenario, link, report);
  const slots = corridorSharedSlots(link, report.flow);
  const canInspect = corridorFeederCanInspect(connection, link, report);
  const forecast = report.year > corridorRun.completedYears;
  const ownRoute = link.routes.find(id => scenario.freight[scenario.routes[id].cargo].owner === corridorRun.side);
  const booking = forecast && ownRoute && corridorPriorityOffer(ownRoute, report.year);
  const project = scenario.cooperation.projects[connection];
  const openOffer = forecast && !corridorRun.draft.joint && !corridorJointReason(scenario, corridorRun, report.year,
    {id: connection, contribution: project.shares[0]});
  const fees = corridorTotal(report.ledger, ({kind, reference, points}) =>
    kind === "booking" && link.routes.includes(reference) ? points : 0);
  const ports = corridorStraitPorts(scenario, link).map(id => {
    const port = scenario.nodes[id];
    const used = report.flow.used[port.limit];
    const capacity = report.flow.limits[port.limit];
    const funds = report.closing[port.owner];
    const name = localized(port.label);
    return `<tr data-strait-port="${id}" data-strait-used="${used}" data-strait-limit="${capacity}" data-strait-funds="${funds}"${id === node ? ' class="corridor-strait-current"' : ""}>
      <th scope="row">${id === node ? name
        : `<button type="button" data-corridor-action="strait-port" data-corridor-id="${id}">${name}</button>`}</th>
      <td>${format(used)} / ${format(capacity)}</td><td>${format(funds)}</td></tr>`;
  }).join("");
  const flows = slots.directions.map(({id, cargo, lots}) => {
    const tuas = gateway.goods.get(cargo);
    const live = tuas.routes.filter(({lots}) => lots > 0);
    const payee = scenario.routes[id].path.map(leg => scenario.edges[leg])
      .find(({limit}) => limit === link.limit).to;
    const feederFee = corridorFreightFees(report, new Set([id]), scenario.nodes[payee].owner);
    const amount = (lots, fees) => `<strong>${corridorBatches(lots)}</strong><small>${budgetPoints(fees)}</small>`;
    const gatewayAmount = amount(tuas.lots, tuas.fees);
    const paths = live.map(({id, lots}) => {
      const label = localized(scenario.routes[id].label);
      const feeLabel = live.length === 1 ? ` · ${budgetPoints(tuas.fees)}` : "";
      return `<button type="button" data-corridor-action="strait-route" data-corridor-id="${id}"
        aria-label="${label} · ${corridorBatches(lots)}${feeLabel}">
        ${live.length === 1 ? gatewayAmount : `${label}<small>${corridorBatches(lots)}</small>`}</button>`;
    }).join("");
    return `<tr data-strait-cargo="${cargo}" data-tuas-lots="${tuas.lots}" data-tuas-fees="${tuas.fees}"
        data-feeder-lots="${lots}" data-feeder-fees="${feederFee}">
      <th scope="row">${corridorRegionName(scenario.freight[cargo].owner)}</th>
      <td>${live.length > 1 ? `<details class="corridor-strait-paths"><summary>${gatewayAmount}</summary>${paths}</details>`
        : paths || gatewayAmount}</td>
      <td>${canInspect ? `<button type="button" data-corridor-action="inspect-feeder" data-corridor-id="${connection}"
        data-corridor-route="${id}" data-corridor-origin="strait"
        aria-label="${localized(scenario.routes[id].label)} · ${corridorBatches(lots)} · ${budgetPoints(feederFee)}">
        ${amount(lots, feederFee)}</button>` : amount(lots, feederFee)}</td></tr>`;
  }).join("");
  const yearControl = corridorTerminalHistory(report, false, "corridor-strait-year");
  const back = corridorView.selection.straitOrigin ? `<button class="secondary" type="button" data-corridor-action="strait-back">
    ${tr("返回原视图", "Back to original view")}</button>` : "";
  return `<section id="corridor-strait-ports" class="corridor-strait-ports" aria-labelledby="corridor-strait-heading"
      data-strait-year="${report.year}" data-strait-period="${forecast ? "forecast" : "settled"}">
    <div class="section-bar"><h3 id="corridor-strait-heading" tabindex="-1">${tr("三港联运", "Three-port corridor")}</h3>
      <small>${corridorYearLabel(report.year)} · ${forecast ? tr("预计", "Forecast") : tr("已结算", "Settled")}</small></div>
    ${yearControl || back ? `<div class="corridor-strait-controls">${yearControl}${back}</div>` : ""}
    <table class="corridor-first-capacity-table">
      <thead><tr><th scope="col">${tr("港口", "Port")}</th><th scope="col">${tr("已用／上限（批）", "Used / limit (lots)")}</th>
        <th scope="col">${tr("地区期末资金（点）", "Closing funds (pts)")}</th></tr></thead>
      <tbody>${ports}</tbody>
    </table>
    <table class="corridor-first-capacity-table corridor-strait-freight">
      <caption>${tr("成品货量和接收港运费", "Finished goods and fees paid to the receiving port")}</caption>
      <thead><tr><th scope="col">${tr("货源", "Origin")}</th><th scope="col">${tr("经大士港", "Via Tuas")}</th>
        <th scope="col">${tr("经出口支线", "Via export feeder")}</th></tr></thead>
      <tbody>${flows}</tbody>
    </table>
    <div class="corridor-limit"><span><strong>${localized(project.label)}</strong>
      <small>${corridorConnectionStatus(connection, report)}</small></span>
      <strong data-strait-slots="${slots.used}/${slots.capacity}">${format(slots.used)} / ${format(slots.capacity)}</strong></div>
    ${corridorSharedSlotMeter(slots)}
    ${canInspect ? `<div class="corridor-limit" data-strait-booked="${slots.booked}" data-strait-booking-fees="${fees}">
      <span>${tr(`已用预约 ${format(slots.booked)} 批 · 余 ${format(slots.spare)} 批`,
        `${format(slots.booked)} booked lots used · ${format(slots.spare)} spare`)}</span>
      <small>${tr("预约费", "Booking fees")} · ${budgetPoints(fees)}</small></div>` : ""}
    ${corridorFeederPauseSummary(report, connection)}
    ${booking || openOffer ? `<div class="inline-actions">
      ${booking ? `<button class="secondary" type="button" data-corridor-action="route-booking" data-corridor-id="${ownRoute}">
        ${tr("规划次年舱位", "Plan next year’s slots")}</button>` : ""}
      ${openOffer ? `<button class="secondary" type="button" data-corridor-action="open-joint" data-corridor-id="${connection}">
        ${tr("比较共建出资", "Review joint funding")}</button>` : ""}
      </div>` : ""}
  </section>`;
}

function toggleCorridorStraitPanel(node) {
  const {tab, selection} = corridorView;
  if (tab !== "network" || selection?.type !== "corridor-node" || selection.id !== node || !corridorStraitPortLink(node)) return;
  corridorView.selection = {...selection, straitOpen: !selection.straitOpen};
  renderCorridor({keepScroll: true});
  focusCorridorInspectorControl(corridorView.selection.straitOpen ? $("#corridor-strait-heading") : $("#corridor-strait-toggle"));
}

function openCorridorStraitPort(node) {
  const {tab, selection} = corridorView;
  if (tab !== "network") return;
  const report = corridorViewedReport();
  const entry = selection?.type === "corridor-route" ? corridorStraitRouteLink(corridorFlowRoutes(report.flow)[selection.id])
    : selection?.straitOpen && corridorStraitPortLink(selection.id);
  if (!entry || node === selection.id || !corridorStraitPorts(activeCorridorScenario, entry[1]).includes(node)) return;
  const straitOrigin = selection.straitOrigin ?? corridorTerminalSnapshot();
  Object.assign(corridorView, {layer: "flow", selection: {type: "corridor-node", id: node, straitOpen: true, straitOrigin}});
  requestCorridorTerminal(node);
  renderCorridor();
  frameCorridorFacility(node, null);
  focusCorridorInspectorControl($("#corridor-strait-heading"));
}

function returnCorridorStraitView() {
  const origin = corridorView.selection?.straitOrigin;
  if (corridorView.tab !== "network" || !origin) return;
  restoreCorridorTerminalSnapshot(origin);
  focusCorridorInspectorControl($(origin.selection.type === "corridor-route" ? "#corridor-route-heading" : "#corridor-strait-heading"));
}

function corridorTerminalVoyages(node, report, scene) {
  if (!corridorVoyageScenes.has(report)) corridorVoyageScenes.set(report, new Map());
  const cache = corridorVoyageScenes.get(report);
  const cached = cache.get(node);
  if (cached?.scene === scene) return cached;
  const scenario = activeCorridorScenario;
  const routes = corridorRoutes(scenario);
  const port = scenario.nodes[node];
  const rows = corridorFacilityRoutes(report.flow, port.limit).filter(({id}) =>
    routes[id].path.some(key => {
      const {from, to} = scenario.edges[key];
      const other = from === node ? to : to === node ? from : null;
      return other && (other === scenario.destination || scenario.nodes[other].type === "port");
    }));
  const berths = new Map();
  const pins = [];
  for (const hull of scene.features.filter(({properties}) => ["container-ship", "bulk-carrier"].includes(properties.component) &&
      Number.isInteger(properties.berth))) {
    const row = rows[pins.length];
    if (!row) break;
    const {berth} = hull.properties;
    const {label, color} = routes[row.id];
    const corners = hull.geometry.coordinates[0].slice(0, -1);
    const point = [0, 1].map(axis => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length);
    berths.set(berth, {route: row.id, color});
    pins.push({id: `voyage/${node}/${berth}/${row.id}`, point, label, color, minZoom: 13.75,
      operation: {site: node, route: row.id, lots: row.lots, year: report.year}});
  }
  const terminal = pins.length ? {...scene, features: scene.features.map(feature => {
    const {properties} = feature;
    const voyage = berths.get(properties.berth);
    if (!voyage) return feature;
    return {...feature, properties: {...properties, selectable: true, terminalRoute: voyage.route,
      color: ["container-ship", "bulk-carrier"].includes(properties.component) ? voyage.color : properties.color}};
  })} : scene;
  const frame = {scene, terminal, pins};
  cache.set(node, frame);
  return frame;
}

function corridorTerminalRestriction(report, limit) {
  const capacity = report.flow.limits[limit];
  for (const [kind, impact] of [["hazard", report.hazard?.impact], ["event", report.eventImpact]]) {
    const change = impact?.limits?.find(({id, before, after}) => id === limit && after === capacity && before > after);
    if (change) return {...change, kind};
  }
  return null;
}

function corridorTerminalCapacityNotice(node, report) {
  const {limit} = activeCorridorScenario.nodes[node];
  const restriction = corridorTerminalRestriction(report, limit);
  if (!restriction) return "";
  const {kind, before, after} = restriction;
  const canCompare = activeCorridorScenario.id === mainCorridorScenarioId &&
    (kind === "hazard" || corridorEventImpactAvailable(report));
  const title = after ? tr("限量运营", "Reduced capacity") : tr("港区停运", "Port closed");
  const comparison = kind === "hazard" ? tr("无灾害减容 → 本年", "Without disaster losses → this year")
    : tr("无运力调整 → 本年", "Without capacity changes → this year");
  return `<div class="corridor-local-decision corridor-terminal-restriction" data-terminal-restriction="${kind}">
    <span><strong>${title} · ${format(before)} → ${corridorBatches(after)}</strong><small>${comparison}</small></span>
    ${canCompare ? `<button class="secondary" type="button" id="corridor-terminal-capacity" data-corridor-action="terminal-capacity-map"
      data-corridor-id="${node}">${tr("货流对照", "Compare freight")}</button>` : ""}</div>`;
}

function corridorTerminalHandlingFrame(node, report, scene) {
  const cache = corridorHandlingScenes.get(report) ?? new Map();
  const cached = cache.get(node);
  if (cached?.scene === scene) return cached;
  const {limit} = activeCorridorScenario.nodes[node];
  const rail = Boolean(corridorTerminalSites[node]?.approach);
  const used = report.flow.used[limit];
  const capacity = report.flow.limits[limit];
  const reference = corridorTerminalRestriction(report, limit)?.before ?? capacity;
  const blocked = reference - capacity;
  const spare = Math.max(0, capacity - used);
  const state = capacity === 0 ? "closed" : blocked ? "limited" : spare === 0 ? "full" : "available";
  const fill = spare ? "#9bdcca" : "#f3c777";
  const color = state === "closed" || state === "limited" ? "#f0a485" : fill;
  const label = state === "closed" ? (rail ? ["换装停运", "Transfer closed"] : ["港区停运", "Port closed"])
    : state === "limited" ? [`限量 −${blocked}`, `Cap −${blocked}`]
    : state === "full" ? (rail ? ["换装满载", "Transfer full"] : ["港区满载", "Port full"])
    : [`余 ${spare} 批`, `${spare} spare`];
  const handling = {state, used, capacity, reference, rail, year: report.year, settled: corridorRun.history[report.year - 1] === report};
  const bands = [];
  const pins = [];
  const aprons = scene.features.filter(({properties}) => rail ? properties.component === "transfer-apron"
    : ["quay-apron", "opposite-quay"].includes(properties.component));
  for (const [index, apron] of aprons.entries()) {
    const [a, b, c, d] = apron.geometry.coordinates[0];
    // Keep each gauge inside the apron. Both Tuas quays show the same whole-port totals.
    const north = apron.properties.component === "opposite-quay";
    const [near, far] = rail ? [.12, .38] : north ? [.66, .81] : [.26, .42];
    const [start, end] = [.08, .5];
    const point = (along, across) => a.map((value, i) =>
      (value + (b[i] - value) * along) * (1 - across) + (d[i] + (c[i] - d[i]) * along) * across);
    const strip = (component, left, right, paint) => {
      const ring = [point(left, near), point(right, near), point(right, far), point(left, far), point(left, near)];
      return {type: "Feature", geometry: {type: "Polygon", coordinates: [ring]},
        properties: {component, location: "land", color: paint, height: 0, base: 0, opacity: .95, selectable: false}};
    };
    const position = (lots) => start + (end - start) * Math.min(1, lots / reference);
    bands.push(strip("handling-track", start, end, state === "closed" ? "#924f49" : "#27383b"));
    if (capacity > 0 && used > 0) {
      bands.push(strip("handling-fill", start, position(used), fill));
    }
    if (blocked) {
      bands.push(strip("handling-unavailable", position(capacity), end, "#b86851"));
    }
    pins.push({id: `handling/${node}/${index}`, point: point((start + end) / 2, (near + far) / 2), label, color,
      minZoom: 13.75, operation: {site: node}, handling});
  }
  const frame = {scene, terminal: {...scene, features: [...scene.features, ...bands]}, pins};
  cache.set(node, frame);
  corridorHandlingScenes.set(report, cache);
  return frame;
}

function corridorTerminalDirections(scenario, node, rows, limit = scenario.nodes[node].limit) {
  const routes = corridorRoutes(scenario);
  const totals = {inbound: 0, outbound: 0};
  for (const {id, lots} of rows) {
    const edge = routes[id].path.map(key => scenario.edges[key]).find(leg =>
      leg.limit === limit && (leg.from === node || leg.to === node));
    if (edge) totals[edge.from === node ? "outbound" : "inbound"] += lots;
  }
  return totals;
}

const corridorHaiphongFeederLabels = {
  inbound: ["入港货物", "Inbound"], outbound: ["出港货物", "Outbound"], spare: ["空余舱位", "Spare slots"],
};

function corridorHaiphongFeederFlow(flow, rows = corridorFacilityRoutes(flow, "haiPhongTuas")) {
  return {...corridorTerminalDirections(activeCorridorScenario, "lach-huyen", rows, "haiPhongTuas"),
    spare: flow.limits.haiPhongTuas - flow.used.haiPhongTuas};
}

const corridorRailCrossingHubs = new Set(["almaty", "urumqi"]);

function corridorRailCrossingIds() {
  return Object.keys(corridorTerminalSites).filter(id => corridorTerminalSites[id].approach);
}

function corridorRailCrossingLoad(scenario, flow, node) {
  const {limit} = scenario.nodes[node];
  const used = flow.used[limit];
  const capacity = flow.limits[limit];
  const {outbound: east, inbound: west} = corridorTerminalDirections(scenario, node, corridorFacilityRoutes(flow, limit));
  return {used, capacity, east, west, spare: capacity - used};
}

function corridorRailCrossingLinks(report, current) {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId) return "";
  const crossings = corridorRailCrossingIds();
  const limits = crossings.map(id => scenario.nodes[id].limit);
  const affectsCrossing = impact => impact?.limits?.some(({id, before, after}) => limits.includes(id) && before > after);
  const hazard = affectsCrossing(report.hazard?.impact);
  const impact = hazard ? report.hazard.impact : affectsCrossing(report.eventImpact) ? report.eventImpact : null;
  const intact = impact && corridorCapacityImpactFlows(report.flow, impact).before;
  const originId = corridorView.selection?.railOrigin?.selection.id;
  const hub = corridorRailCrossingHubs.has(originId) ? localized(scenario.nodes[originId].label) : null;
  const button = (id, name, label = name) => `<button type="button" class="secondary" data-corridor-action="terminal-rail-peer"
    data-corridor-id="${id}" aria-label="${escape(label)}">${name}</button>`;
  const occupancy = ({used, capacity}) => `${format(used)}/${format(capacity)}`;
  const cell = (before, after) => `${before != null && before !== after ? `<small>${before} →</small>` : ""}<strong>${after}</strong>`;
  const incident = report.hazard;
  const canRespond = current && corridorView.tab === "network" && corridorView.year === null &&
    report.year > corridorRun.completedYears && crossings.includes(incident?.node) && incident.owner === corridorRun.side &&
    ["impact", "recovery"].includes(incident.stage);
  return `<section class="corridor-crossing-links" data-crossing-year="${report.year}" aria-labelledby="corridor-crossing-heading">
    <h3 id="corridor-crossing-heading" tabindex="-1">${tr("南北铁路口岸", "Two rail crossings")} · ${corridorYearLabel(report.year)}</h3>
    ${intact ? `<p class="fine">${hazard ? tr("同年无灾害减容 → 本年", "Without disaster losses → this year")
      : tr("同年无运力调整 → 本年", "Without capacity changes → this year")}</p>` : ""}
    <table class="corridor-first-capacity-table" aria-labelledby="corridor-crossing-heading">
      <thead><tr><th scope="col">${tr("口岸", "Crossing")}</th><th scope="col">${tr("已用／上限", "Used / limit")}</th>
        <th scope="col">${tr("东向", "East")}</th><th scope="col">${tr("西向", "West")}</th></tr></thead>
      <tbody>${crossings.map(id => {
        const site = corridorTerminalSites[id];
        const actual = corridorRailCrossingLoad(scenario, report.flow, id);
        const baseline = intact && corridorRailCrossingLoad(scenario, intact, id);
        const name = localized(scenario.nodes[id].label);
        return `<tr data-crossing-site="${id}"${id === current ? ' data-crossing-current' : ""}>
          <th scope="row">${id === current ? name : button(id, name, originId === id
            ? tr(`返回${localized(site.label)}`, `Back to ${localized(site.label)}`) : localized(site.label))}</th>
          <td>${cell(baseline && occupancy(baseline), occupancy(actual))}
            <small>${tr(`余 ${format(actual.spare)}`, `${format(actual.spare)} free`)}</small></td>
          <td>${cell(baseline && format(baseline.east), format(actual.east))}</td>
          <td>${cell(baseline && format(baseline.west), format(actual.west))}</td>
        </tr>`;
      }).join("")}</tbody>
    </table>
    <div class="inline-actions">
      ${hub ? button(originId, tr(`返回${hub}`, `Back to ${hub}`)) : ""}
      ${canRespond ? `<button type="button" class="secondary" id="corridor-crossing-plan" data-corridor-action="open-planner"
        data-corridor-id="hazard" data-corridor-origin="rail-crossing">${tr("对比应对方案", "Compare responses")}</button>` : ""}
    </div>
  </section>`;
}

function corridorTerminalLimit(node) {
  const selection = corridorView.selection;
  const site = corridorTerminalSites[node];
  if (!site?.factory && selection?.id === node && site?.stages?.includes(selection.terminalStage)) {
    return selection.terminalStage;
  }
  return activeCorridorScenario.nodes[node].limit;
}

function corridorNanzihStageIds(report) {
  return corridorTerminalSites.nanzih.stages.filter((id) =>
    Object.hasOwn(report.flow.limits, id) || Object.hasOwn(report.flow.stock ?? {}, id));
}

function corridorNanzihActiveStage(report) {
  const chosen = corridorView.selection?.id === "nanzih" && corridorView.selection.terminalStage;
  if (corridorNanzihStageIds(report).includes(chosen)) return chosen;
  return report.flow.stock?.["nanzih-wafers"]?.owner === corridorRun.side ? "nanzih-wafers" : "taiwanPackaging";
}

function corridorNanzihRoutes(report, stage) {
  const scenario = activeCorridorScenario;
  const limit = stage === "taiwanPackaging" ? stage : "taiwanIntake";
  return Object.values(report.flow.routes).filter(({id, limits}) => limits.includes(limit)
    && corridorRouteOpen(scenario, scenario.routes[id], report.year));
}

function corridorNanzihMapPins(terminal, selected) {
  return terminal.features.filter(({properties}) => properties.component === "operation-yard" && properties.selectable)
    .map(({geometry, properties: {terminalStage: stage}}) => {
      const [corner, , opposite] = geometry.coordinates[0];
      return {id: "nanzih/" + stage, point: corner.map((coordinate, i) => (coordinate + opposite[i]) / 2),
        label: corridorNanzihStageLabels[stage], minZoom: 13.8,
        operation: {site: "nanzih", stage, selected: stage === selected}, color: "#a8dfca"};
    });
}

function corridorTerminalStagePins(node, terminal, report, impact) {
  const {stageLabels, berthLabels, stageView} = corridorTerminalSites[node];
  const labels = stageLabels ?? berthLabels ?? {};
  const stages = new Set(impact ? corridorHazardFacilityStages(node, report) : Object.keys(labels));
  const reduced = new Set(impact?.limits.filter(({before, after}) => after < before).map(({id}) => id));
  const parts = terminal.features.filter(({properties}) => stages.has(properties.terminalStage) &&
    (impact ? properties.selectable : ["berth-zone", "working-zone"].includes(properties.component)));
  const pins = impact ? [...new Map(parts.map(feature => [feature.properties.terminalStage, feature])).values()] : parts;
  const selected = corridorTerminalLimit(node);
  const {used, limits} = report.flow;
  return pins.map(({geometry, properties: {terminalStage: stage}}) => {
    const closed = limits[stage] === 0;
    const [zh, en] = labels[stage] ?? activeCorridorScenario.limits[stage];
    const use = `${format(used[stage])}/${format(limits[stage])}`;
    return {id: node + "/" + stage, point: corridorTerminalStageCenter(geometry),
      label: [`${zh} · ${closed ? "停运" : use}`, `${en} · ${closed ? "Closed" : use}`],
      color: closed || reduced.has(stage) ? "#f18b72" : "#a8dfca", minZoom: stageView?.minZoom ?? 13.8,
      operation: {site: node, stage, selected: stage === selected}};
  });
}

function corridorTerminalStageCenter(geometry) {
  const [corner, , opposite] = geometry.coordinates[0];
  return corner.map((coordinate, axis) => (coordinate + opposite[axis]) / 2);
}

function corridorNanzihOperations(report, works, forecast) {
  const scenario = activeCorridorScenario;
  const {flow} = report;
  const active = corridorNanzihActiveStage(report);
  const stock = flow.stock?.["nanzih-wafers"];
  const lotPair = (id) => id === "nanzih-wafers" ? [stock.closing, stock.capacity] : [flow.used[id], flow.limits[id]];
  const rows = corridorNanzihRoutes(report, active);
  const readyWorks = works.filter(({phase, choices}) => phase === "available" &&
    choices.some((id) => scenario.projects[id].limits?.[active] > 0 ||
      (active === "taiwanPackaging" && scenario.projects[id].limits?.taiwanLocal > 0)));
  const inputUsed = Object.entries(flow.manufacturing.taiwan.lots);
  return `<section class="corridor-factory" id="corridor-factory-operations" data-active-stage="${active}" data-factory-year="${report.year}">
    <div class="corridor-terminal-stages corridor-factory-stages" role="group"
      aria-label="${tr("楠梓的生产环节", "Nanzih operations")}">
      ${corridorNanzihStageIds(report).map(id => {
        const [used, capacity] = lotPair(id);
        return `<button type="button" class="secondary" data-corridor-action="terminal-stage" data-corridor-id="${id}"
          data-factory-stage="${id}" data-used="${used}" data-capacity="${capacity}" aria-pressed="${id === active}"
          data-full="${capacity > 0 && used >= capacity}">
          <span>${localized(corridorNanzihStageLabels[id])}</span><strong>${format(used)} / ${format(capacity)}</strong></button>`;
      }).join("")}
    </div>
    ${active === "nanzih-wafers" ? corridorFacilityStock("nanzih", report, forecast) : `
      <h3>${active === "taiwanIntake" ? tr("到厂晶圆", "Wafer arrivals") : tr("芯片出厂", "Chip shipments")}</h3>
      ${active === "taiwanPackaging" ? `<dl class="corridor-factory-inputs" aria-label="${tr("投产晶圆来源", "Wafer sources used")}">
        ${inputUsed.map(([id, lots]) => `<div data-factory-input="${id}"><dt>${corridorSourceName(id, "taiwan")}</dt><dd>${corridorBatches(lots)}</dd></div>`).join("")}</dl>` : ""}
      <div class="corridor-route-list">${rows.map(({id, lots}) =>
        `<button type="button" class="corridor-route-card" style="--route-color:${scenario.routes[id].color}" data-corridor-action="terminal-route"
          data-corridor-id="${id}"><span><strong>${localized(scenario.routes[id].label)}</strong></span>
          <strong>${corridorBatches(lots)}</strong></button>`).join("")}</div>
      ${readyWorks.length ? `<div class="inline-actions corridor-terminal-works">${readyWorks.map(({key, choices}) =>
        `<button type="button" class="secondary" data-corridor-action="facility-plot" data-corridor-id="${key}">
          ${localized(scenario.projects[choices[0]].label)}</button>`).join("")}</div>` : ""}`}
    <p class="fine">${tr("建筑和库位为游戏示意。", "Buildings and stock bays show the game layout.")}</p>
  </section>`;
}

function corridorTerminalStageChoices(node, report, selected) {
  const scenario = activeCorridorScenario;
  const {stages, transfer, industry, railDispatch, stageLabels} = corridorTerminalSites[node];
  if (!stages) return "";
  const {used, limits} = report.flow;
  const transshipment = transfer && corridorTotal(corridorFacilityRoutes(report.flow, transfer[0]),
    ({limits, lots}) => limits.includes(transfer[1]) ? lots : 0);
  const relatedWorks = corridorFacilityWorksites(scenario, corridorRun, report, node).flatMap(({key, phase, choices}) => {
    if (phase !== "available") return [];
    const project = choices.map(id => corridorProject(scenario, id, corridorRun)).find(work => work.limits?.[selected] > 0);
    return project ? [{key, label: project.label}] : [];
  });
  const label = industry ? tr("选择要查看的生产环节", "Inspect a factory stage")
    : tr("选择要查看的联运环节", "Inspect a transport stage");
  return `<div class="corridor-terminal-stages" aria-label="${label}">
    ${stages.map(stage => `<button type="button" class="secondary" data-corridor-action="terminal-stage" data-corridor-id="${stage}"
      data-terminal-stage="${stage}" data-used="${used[stage]}" data-capacity="${limits[stage]}" aria-pressed="${stage === selected}"
      data-full="${limits[stage] > 0 && used[stage] >= limits[stage]}">
      <span>${localized(railDispatch ? stageLabels[stage] : scenario.limits[stage])}</span><strong>${format(used[stage])} / ${format(limits[stage])}
        ${corridorTerminalSites[node].berthLabels?.[stage] && !limits[stage] ? ` · ${tr("停运", "Closed")}` : ""}</strong></button>`).join("")}
    </div>
    ${transfer ? `<div class="corridor-limit" data-terminal-transshipment="${transshipment}">
      <span>${tr("同时使用铁路和港口的货量", "Lots using both rail and port")}</span>
      <strong>${corridorBatches(transshipment)}</strong></div>` : ""}
    ${relatedWorks.length ? `<div class="inline-actions corridor-terminal-works">${relatedWorks.map(({key, label}) =>
      `<button type="button" class="secondary" data-corridor-action="facility-plot" data-corridor-id="${key}">
        ${localized(label)}</button>`).join("")}</div>` : ""}`;
}

function corridorTerminalHistory(report, dryPort, control = "corridor-terminal-year") {
  const {completedYears} = corridorRun;
  if (!completedYears) return "";
  const options = [];
  if (!corridorFinished(corridorRun, activeCorridorScenario)) {
    options.push(`<option value="" ${report.year > completedYears ? "selected" : ""}>
      ${corridorYearLabel(corridorYear(corridorRun))} · ${tr("预计", "Forecast")}</option>`);
  }
  for (let year = completedYears; year > 0; year--) {
    const {hazard} = corridorRun.history[year - 1];
    const label = hazard?.node === corridorView.selection?.id ? " · " + corridorHazardTitle(hazard) : "";
    options.push(`<option value="${year}" ${report.year === year ? "selected" : ""}>${corridorYearLabel(year)}${label}</option>`);
  }
  const site = corridorTerminalSites[corridorView.selection?.id];
  const label = control === "corridor-strait-year" || site?.industry ? tr("年份", "Year")
    : site?.approach ? tr("口岸年份", "Crossing year")
      : dryPort ? tr("陆港年份", "Dry port year") : tr("港区年份", "Terminal year");
  return `<label class="corridor-terminal-year" for="${control}"><span>${label}</span>
    <select id="${control}">${options.join("")}</select></label>`;
}

function selectCorridorTerminalYear(value, control = "corridor-terminal-year") {
  const {tab, selection} = corridorView;
  if (tab !== "network" || selection?.type !== "corridor-node" || !corridorTerminalSites[selection.id]?.history) return;
  const year = value === "" ? null : Number(value);
  if (year === null ? corridorFinished(corridorRun, activeCorridorScenario) : !corridorRun.history[year - 1]) return;
  corridorView.year = year;
  renderCorridor({keepScroll: true});
  $(`#${control}`)?.focus({preventScroll: true});
}

function corridorTerminalRailComparison(node, report) {
  const {railPeer: peer, transfer} = corridorTerminalSites[node];
  if (!peer || !transfer) return "";
  const pair = [node, peer];
  const hasCut = pair.some(id => report.event.limits?.[corridorTerminalSites[id].transfer[0]] < 0);
  const intact = hasCut && report.eventImpact && corridorCapacityImpactFlows(report.flow, report.eventImpact).before;
  const label = id => localized(activeCorridorScenario.nodes[id].label);
  const load = (flow, rail) => `${format(flow.used[rail])} / ${format(flow.limits[rail])}`;
  const noCut = value => tr(`无减容 ${value}`, `Without cut ${value}`);
  const rows = pair.map(id => {
    const {transfer: [rail], odishaRoute} = corridorTerminalSites[id];
    const {used, limits} = report.flow;
    const lots = report.flow.routes[odishaRoute].lots;
    const before = intact && intact.routes[odishaRoute].lots;
    const kept = report.developmentRelief?.find(row => row.id === rail)?.amount;
    return `<tr data-rail-terminal="${id}" data-rail-use="${used[rail]}" data-rail-limit="${limits[rail]}" data-odisha-lots="${lots}">
      <th scope="row">${label(id)}</th>
      <td><strong>${load(report.flow, rail)}</strong>
        ${intact && load(intact, rail) !== load(report.flow, rail) ? `<small>${noCut(load(intact, rail))}</small>` : ""}
        ${kept ? `<small data-rail-protection="${kept}">${tr(`保住 ${format(kept)} 批`, `${format(kept)} preserved`)}</small>` : ""}</td>
      <td><strong>${format(lots)}</strong>${intact && before !== lots ? `<small>${noCut(format(before))}</small>` : ""}</td>
    </tr>`;
  });
  const returning = corridorView.selection?.railOrigin?.selection.id === peer;
  const period = report.year > corridorRun.completedYears ? tr("预计", "Forecast") : tr("已结算", "Settled");
  return `<section class="corridor-terminal-rail-comparison" aria-labelledby="corridor-terminal-rail-heading" data-terminal-rail-year="${report.year}">
    <div class="corridor-terminal-rail-header">
      <div><h3 id="corridor-terminal-rail-heading">${tr("两港分流", "Port split")}</h3>
        <small>${corridorYearLabel(report.year)} · ${period}</small></div>
      <button type="button" class="secondary" data-corridor-action="terminal-rail-peer" data-corridor-id="${peer}">${returning
        ? tr(`返回${label(peer)}`, `Back to ${label(peer)}`) : tr(`查看${label(peer)}铁路`, `View ${label(peer)} rail`)}</button>
    </div>
    <table class="corridor-first-capacity-table"><thead><tr><th scope="col">${tr("港口", "Port")}</th>
      <th scope="col" aria-label="${tr("铁路已用／上限", "Rail used / limit")}">${tr("铁路 已用／上限", "Rail used / limit")}</th>
      <th scope="col">${tr("赴印煤运（批）", "Coal to India")}</th></tr></thead><tbody>${rows.join("")}</tbody></table>
  </section>`;
}

function corridorTuasAutomation(report, grid) {
  if (grid?.industryCapacity !== undefined) {
    return corridorPoweredHandlingRow(grid);
  }
  const scenario = activeCorridorScenario;
  const hub = "singapore-main-hub";
  const efficiency = corridorProject(scenario, hub, corridorRun)?.powerEfficiency;
  if (!efficiency || !report.projects.some(order => order.id === hub && corridorProjectYear(scenario, order) <= report.year)) return "";
  const id = efficiency.requiresProject;
  const service = scenario.projects[id];
  const order = report.projects.find(order => order.id === id);
  const opening = order && corridorProjectYear(scenario, order);
  if (opening && opening <= report.year) return "";
  const canInspect = report.year > corridorRun.completedYears && corridorRun.side === "singapore" && report.year >= service.available;
  const year = corridorYearLabel(opening || service.available);
  const status = opening ? tr(`联营预计 ${year} 投运`, `Coordinated services open in ${year}`)
    : tr(`${year} 起可建设干支线联营`, `Coordinated services available from ${year}`);
  return `<div class="corridor-local-decision" data-tuas-automation="pending"><span>
    <strong>${tr("码头自动化待启用", "Automation awaiting commissioning")}</strong><small>${status}</small></span>
    ${canInspect ? `<button type="button" class="secondary" data-corridor-action="facility-plot"
      data-corridor-id="plot/${service.plot}">${tr("查看联营工地", "View service site")}</button>` : ""}</div>`;
}

function corridorTerminalCargoLots(scenario, rows, owners) {
  const lotsByOwner = new Map(owners.map(side => [side, 0]));
  for (const {id, lots} of rows) {
    const side = scenario.freight[scenario.routes[id].cargo].owner;
    lotsByOwner.set(side, (lotsByOwner.get(side) ?? 0) + lots);
  }
  return lotsByOwner;
}

function corridorTerminalCargoOrigins(scenario, rows, owners) {
  const lotsByOwner = corridorTerminalCargoLots(scenario, rows, owners);
  return `<dl class="corridor-industry-lots" aria-label="${tr("按货源地区统计的运力占用", "Capacity used by cargo origin")}">
    ${[...lotsByOwner].map(([side, lots]) => `<div data-terminal-origin="${side}" data-lots="${lots}">
      <dt>${corridorRegionName(side)}</dt><dd>${corridorBatches(lots)}</dd></div>`).join("")}</dl>`;
}

function corridorTerminalTradePlan(node) {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId || scenario.nodes[node]?.owner !== corridorRun.side ||
      !corridorClosingWindow(scenario, corridorRun)) return null;
  if (node === "urumqi") return {builds: {xinReceipts: "xinjiang-dry-port"}};
  const site = corridorTerminalSites[node]?.tradePlanning;
  if (site) return site;
  const program = corridorTransitProgram(scenario, corridorRun);
  if (program?.node !== node) return null;
  const hub = corridorRun.projects.some(({id, owner}) => id === program.project && owner === corridorRun.side);
  const project = hub && program.nextConstruction ? program.nextConstruction : program.project;
  return {builds: {[scenario.nodes[node].limit]: project}};
}

function corridorTerminalTradeOffer(plan) {
  if (!plan?.booking || corridorRun.draft.booking) return null;
  const scenario = activeCorridorScenario;
  const edited = corridorView.offer;
  if (edited?.id === plan.booking && corridorBookingReviewWindow(scenario, corridorRun, edited)) return edited;
  const terms = scenario.agreements[plan.booking];
  const offer = terms && corridorInitialOffer([plan.booking, terms]);
  return corridorBookingReviewWindow(scenario, corridorRun, offer) ? offer : null;
}

function corridorTerminalTradeControls(node, limit, year) {
  const plan = corridorTerminalTradePlan(node);
  if (!plan) return "";
  const scenario = activeCorridorScenario;
  const project = [plan.builds[limit], ...Object.values(plan.builds)].find(id =>
    id && !corridorProjectReason(corridorRun, corridorRun.side, id, scenario));
  const offer = corridorTerminalTradeOffer(plan);
  return `<div class="inline-actions" data-terminal-trade-actions>
    <button id="corridor-terminal-closing" type="button" class="secondary" data-corridor-action="open-planner"
      data-corridor-id="closing" data-corridor-origin="terminal-closing"${project ? ` data-corridor-option="build/${project}"` : ""}>
      ${node === "urumqi" ? tr("对比陆港经营方案", "Compare dry port plans") : tr("对比港区经营方案", "Compare port plans")}</button>
    ${offer ? `<button id="corridor-terminal-booking" type="button" class="secondary" data-corridor-action="open-planner"
      data-corridor-id="booking" data-corridor-origin="terminal-booking">
      ${tr(`对比第 ${year + 1} 年订舱`, `Compare Year ${year + 1} booking`)}</button>` : ""}</div>`;
}

let corridorTerminalActivity;

async function toggleCorridorTerminalActivity(node) {
  if (corridorTerminalActivity?.node === node) {
    corridorTerminalActivity.stop();
    return;
  }
  corridorTerminalActivity?.stop();
  if (!ready || reduceMotion.matches || !corridorTerminalSites[node]?.yardActivity) return;

  const run = corridorRun;
  const year = corridorVisibleYear();
  const current = () => state.mode === "corridor" && corridorView.tab === "network" &&
    corridorRun === run && corridorVisibleYear() === year && corridorView.selection?.id === node && !reduceMotion.matches;
  if (!current()) return;
  let frame;
  let active = true;
  const button = () => document.querySelector('[data-corridor-action="terminal-yard-activity"]');
  function stop() {
    active = false;
    if (frame !== undefined) cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", stop);
    engine.setTerminalVehicles(undefined);
    corridorTerminalActivity = undefined;
    button()?.setAttribute("aria-pressed", "false");
  }
  corridorTerminalActivity = {node, stop};
  button()?.setAttribute("aria-pressed", "true");
  document.addEventListener("visibilitychange", stop, {once: true});

  await requestCorridorTerminal(node);
  if (!active) return;
  const vehicles = engine.terminalVehicles;
  if (!current() || !vehicles || document.hidden) {
    stop();
    return;
  }
  const map = engine.map;
  const {clientWidth, clientHeight} = document.querySelector("#map");
  const {left, right, top, bottom} = padding();
  const visible = map.getZoom() >= atlasWorksiteFocusZoom && vehicles.features.some(({geometry}) => {
    const {x, y} = map.project(geometry.coordinates[0][0]);
    return x > left && x < clientWidth - right && y > top && y < clientHeight - bottom;
  });
  if (!visible || map.getZoom() < atlasCloseupZoom - .1) {
    const center = visible ? map.getCenter().toArray() : corridorTerminalSites[node].center;
    frameCorridorFacility(node, null, false, false, {center, zoom: atlasCloseupZoom});
  }
  let start, lastFrame = -Infinity;
  function paint(time) {
    start ??= time;
    const elapsed = time - start;
    if (!current() || document.hidden || engine.terminalVehicles !== vehicles || engine.map.getZoom() < atlasWorksiteShoreZoom ||
        elapsed >= atlasTerminalActivityDuration) {
      stop();
      return;
    }
    if (time - lastFrame >= 62) {
      lastFrame = time;
      engine.setTerminalVehicles(atlasTerminalActivityFrame(vehicles, elapsed));
    }
    frame = requestAnimationFrame(paint);
  }
  frame = requestAnimationFrame(paint);
}

function corridorTerminalTraffic(node, report) {
  const scenario = activeCorridorScenario;
  const {flow} = report;
  const limit = corridorTerminalLimit(node);
  const {used, limits} = flow;
  const capacity = limits[limit];
  const handled = used[limit];
  const routes = corridorRoutes(scenario);
  const {approach: rail, stages, transfer, voyages, quays, history, sources, dryPort, industry, powerGrid, railDispatch,
    freightOwners, yardActivity} = corridorTerminalSites[node];
  const rows = railDispatch ? corridorRailDepartureRows(scenario, node, flow, limit) : corridorFacilityRoutes(flow, limit);
  const localLots = corridorTotal(rows, ({lots}) => lots);
  const remainder = handled - localLots;
  const segments = remainder < 0 ? [[handled, "#a4c3ae"]]
    : [...rows.map(({id, lots}) => [lots, routes[id].color]), [remainder, "#a4c3ae"]];
  const settled = report.year <= corridorRun.completedYears;
  const grid = flow.power?.grids[powerGrid];
  const preparePower = !settled && freightOwners && powerGrid === corridorRun.side && scenario.id === mainCorridorScenarioId &&
    corridorPowerPreparationYears(scenario, corridorRun).length;
  const directions = rail && scenario.id !== mainCorridorScenarioId && corridorTerminalDirections(scenario, node, rows);
  const haiphongFeeder = node === "lach-huyen" && limit === "haiPhongTuas" && corridorHaiphongFeederFlow(flow, rows);
  const batamSourcing = ["batu-ampar", "batam-industry"].includes(node) && scenario.industry?.compareSourcing &&
    scenario.industry.recipes.batam && corridorRun.side === "batam";
  const sourceProduct = batamSourcing ? "batam" : haiphongFeeder && corridorRun.side === "haiphong" ? "haiphong" : null;
  const open = settled || stages || (history && corridorRun.completedYears) || (rail && corridorView.selection?.railOrigin);
  return `<details class="corridor-details corridor-terminal-traffic" id="corridor-terminal-traffic"
      data-terminal-year="${report.year}" data-active-stage="${limit}" data-handled="${handled}" data-capacity="${capacity}"${open ? " open" : ""}>
    <summary>${railDispatch ? tr("铁路港发运", "Rail departures") : transfer ? tr("海铁联运", "Rail and sea freight") : rail ? tr("口岸换装货流", "Crossing freight")
      : dryPort ? tr("陆港货运", "Dry port freight") : industry ? tr("工厂货流", "Factory freight") : tr("港区货流", "Terminal freight")}</summary>
    <div class="inline-actions"><button type="button" class="secondary" data-corridor-action="terminal-quay"
      data-corridor-id="${node}">${railDispatch ? tr("定位铁路场站", "Locate rail yard") : transfer ? tr("定位海铁场站", "Locate rail and sea terminal")
        : rail ? tr("定位换装场", "Locate transfer yard") : dryPort ? tr("查看陆港", "View dry port")
        : industry ? tr("查看园区", "View industrial park") : tr("定位泊位", "Locate berths")}</button>
      ${yardActivity && used[scenario.nodes[node].limit] > 0 ? `<button type="button" class="secondary"
        data-corridor-action="terminal-yard-activity" data-corridor-id="${node}"
        aria-pressed="${corridorTerminalActivity?.node === node}">${tr("场内作业演示", "Yard activity")}</button>` : ""}
      ${quays ? Object.entries(quays).map(([id, {label}]) => `<button type="button" class="secondary"
        data-corridor-action="terminal-quay-view" data-corridor-id="${id}">${localized(label)}</button>`).join("") : ""}
      ${corridorView.selection?.hazardOrigin ? `<button type="button" class="secondary" data-corridor-action="hazard-berths-back">
        ${tr("返回灾情", "Back to event")}</button>` : ""}</div>
    ${history ? corridorTerminalHistory(report, dryPort || rail || railDispatch) : ""}
    ${corridorTerminalRailComparison(node, report)}
    ${limit === "jiangsuModules" ? corridorModuleSupplyPanel(report) : ""}
    ${corridorTerminalStageChoices(node, report, limit)}
    ${freightOwners ? corridorTerminalCargoOrigins(scenario, rows, freightOwners) : ""}
    ${railDispatch ? `<div class="corridor-limit" data-rail-local-lots="${localLots}">
      <span>${tr("本站发运", "Departures from this yard")}</span><strong>${corridorBatches(localLots)}</strong></div>` : ""}
    ${haiphongFeeder ? `<dl class="corridor-industry-lots" data-haiphong-feeder="${report.year}"
      aria-label="${tr("大士港双向舱位", "Two-way Tuas slots")}">
      ${Object.entries(corridorHaiphongFeederLabels).map(([key, label]) =>
        `<div><dt>${localized(label)}</dt><dd data-feeder-direction="${key}">${corridorBatches(haiphongFeeder[key])}</dd></div>`).join("")}
    </dl>` : ""}
    ${!settled && sourceProduct ? `<div class="inline-actions">
      <button class="secondary" type="button" id="corridor-terminal-sourcing" data-corridor-action="open-planner"
        data-corridor-id="source" data-corridor-product="${sourceProduct}" data-corridor-origin="terminal"
        ${batamSourcing ? 'data-corridor-option="source/batam/local"' : ""}>
        ${batamSourcing ? tr("对比本地采购", "Compare local sourcing") : tr("对比部件采购", "Compare component sourcing")}</button></div>` : ""}
    ${grid ? `<div class="corridor-limit" data-terminal-industry-power="${grid.industry}" data-terminal-imported-power="${grid.imports}">
      <span>${tr("区域产业供电／需求", "Regional industry supply / demand")}<small>
        ${tr(`跨区购电 ${corridorPowerUnits(grid.imports)}`, `Imported power ${corridorPowerUnits(grid.imports)}`)}</small></span>
      <strong>${format(grid.industry)} / ${format(grid.industryDemand)}</strong></div>` : ""}
    ${node !== "tuas" && grid ? corridorPoweredHandlingRow(grid) : ""}
    ${!settled && corridorView.year === null && corridorTerminalSites[node].tradePlanning ?
      corridorTerminalTradeControls(node, limit, report.year) : ""}
    ${preparePower ? `<div class="inline-actions"><button id="corridor-terminal-power-prepare" type="button" class="secondary"
      data-corridor-action="open-planner" data-corridor-id="power-preparation" data-corridor-origin="terminal-power">
      ${tr("对比供电考核方案", "Compare power assessment plans")}</button></div>` : ""}
    ${rail ? `<p class="fine">${tr("哈方 1,520 毫米与中方 1,435 毫米轨道在口岸衔接。场站为游戏示意，批次按本局计算。",
      "Kazakhstan’s 1,520 mm tracks meet China’s 1,435 mm tracks at the border. Yard layout and cargo lots are simulated.")}
      <a href="https://www.adb.org/sites/default/files/institutional-document/227176/carec-railway-strategy-2017-2030.pdf"
      target="_blank" rel="noopener noreferrer">${tr("轨距来源", "Gauge source")}</a></p>` : ""}
    ${directions ? `
      <div class="corridor-limit" data-rail-direction="eastbound" data-lots="${directions.outbound}">
        <span>${tr("东向进入中国", "Eastbound into China")}</span><strong>${corridorBatches(directions.outbound)}</strong></div>
      <div class="corridor-limit" data-rail-direction="westbound" data-lots="${directions.inbound}">
        <span>${tr("西向进入哈萨克斯坦", "Westbound into Kazakhstan")}</span><strong>${corridorBatches(directions.inbound)}</strong></div>` : ""}
    ${capacity ? `<div class="corridor-terminal-meter" role="img" aria-label="${tr(`使用 ${handled}／${capacity} 批处理能力`,
      `${handled} of ${capacity} handling lots used`)}">
      ${segments.filter(([lots]) => lots).map(([lots, color]) => `<span style="--share:${100 * lots / capacity}%;--route-color:${color}"></span>`).join("")}
    </div>` : ""}
    ${voyages && rows.length ? `<p class="fine">${quays
      ? tr("泊船按当年处理量分档显示。点船追踪线路及其货运批次。",
        "The number of ships reflects activity this year. Select one to trace its route and cargo.")
      : tr("点港区货轮追踪主要海运线路。船旁数字为整条线路本年的批次。",
        "Select a ship to trace a major route. Its label shows total lots carried on the route this year.")}</p>` : ""}
    ${rows.length ? `<div class="corridor-route-list">${rows.map(({id, lots}) => `<button type="button" class="corridor-route-card"
      style="--route-color:${routes[id].color}" data-corridor-action="terminal-route" data-corridor-id="${id}">
      <span><strong>${localized(routes[id].label)}</strong></span><strong>${corridorBatches(lots)}</strong></button>`).join("")}</div>`
      : industry && handled ? "" : `<p class="fine">${tr("本年没有货物经此处处理。", "No freight uses this terminal this year.")}</p>`}
    ${remainder > 0 ? `<div class="corridor-limit"${railDispatch ? ` data-rail-other-lots="${remainder}"` : ""}><span>${industry && limit === "batamLocal"
      ? tr("进入本地生产", "Used in local production") : railDispatch ? tr("通道其他占用", "Other traffic on this corridor")
        : tr("其他占用", "Other uses")}</span><strong>${corridorBatches(remainder)}</strong></div>` : ""}
    ${sources ? `<p class="fine">${railDispatch ? tr("场站为游戏示意。点列车可查看当年线路和货量。",
      "The yard is schematic. Select a train to trace its route and freight for this year.") : dryPort ? tr("场站为游戏示意，列车和集卡随当年货量分档显示。",
      "The yards are schematic. Trains and trucks indicate the relative freight volumes for the year.")
      : industry ? tr("园区与车辆为示意，车辆密度随当年货量变化。", "The park is schematic. Loading activity reflects freight volumes for the year.")
      : tr("泊位和设备沿岸线作游戏示意。", "Berths and equipment follow the shoreline in the game layout.")}
      ${sources.map(id => corridorSourceLink(id)).join(" · ")}</p>` : ""}
  </details>`;
}

function focusCorridorTerminalTraffic() {
  const factory = $("#corridor-factory-operations");
  if (factory) {
    factory.querySelector('button[aria-pressed="true"]')?.focus({preventScroll: true});
    factory.scrollIntoView({block: "nearest"});
    return;
  }
  const panel = $("#corridor-terminal-traffic");
  if (!panel) return;
  panel.open = true;
  panel.scrollIntoView({block: "nearest"});
  panel.querySelector("summary")?.focus({preventScroll: true});
}

function selectCorridorTerminalStage(node, stage) {
  const selection = corridorView.selection;
  if (corridorView.tab !== "network" || selection?.type !== "corridor-node" || selection.id !== node) return;
  const site = corridorTerminalSites[node];
  const stages = site?.factory ? corridorNanzihStageIds(corridorViewedReport()) : site?.stages;
  const leavePlot = (site?.factory || site?.industry) && selection.plot;
  if (stages?.includes(stage) && (stage !== selection.terminalStage || leavePlot)) {
    const next = {...selection, terminalStage: stage};
    if (leavePlot) {
      delete next.plot;
      delete next.projectPreview;
    }
    corridorView.selection = next;
    renderCorridor({keepScroll: true});
  }
  const restriction = !stage && $("#corridor-terminal-capacity");
  if (restriction) focusCorridorInspectorControl(restriction, restriction.closest(".corridor-terminal-restriction"));
  else if (site?.approach && $("#corridor-crossing-heading")) focusCorridorInspectorControl($("#corridor-crossing-heading"));
  else if (stage === "jiangsuModules") focusCorridorInspectorControl($("#corridor-module-supply-heading"));
  else if (site?.portAccounting && stage === activeCorridorScenario.nodes[node].limit) {
    const heading = $("#corridor-port-freight-heading");
    focusCorridorInspectorControl(heading, heading?.closest("[data-port-freight]"));
  } else focusCorridorTerminalTraffic();
  if (stages?.includes(stage)) focusCorridorTerminalStage(node, stage);
}

function focusCorridorTerminalStage(node, stage) {
  const view = corridorTerminalSites[node]?.stageView;
  if (!ready || !view) return false;
  const scene = corridorMapState(corridorViewedReport()).terminal;
  const areas = scene?.features.filter(({properties}) => properties.selectable && properties.terminalStage);
  const area = areas?.find(({properties}) => properties.terminalStage === stage)
    ?? areas?.find(({properties}) => properties.component === "berth-zone");
  if (!area) return false;
  engine.map.easeTo({center: corridorTerminalStageCenter(area.geometry),
    zoom: Math.max(engine.map.getZoom(), view.inspectZoom), padding: padding(), duration: duration(520)});
  return true;
}

function openCorridorRailPeer(peer) {
  const {tab, selection} = corridorView;
  if (tab !== "network" || selection?.type !== "corridor-node") return;
  const origin = selection.railOrigin;
  const fromHub = activeCorridorScenario.id === mainCorridorScenarioId && corridorRailCrossingHubs.has(selection.id);
  const returning = origin?.selection.id === peer;
  const linked = fromHub ? corridorTerminalSites[peer]?.approach : corridorTerminalSites[selection.id]?.railPeer === peer;
  if (!returning && !linked) return;
  if (returning) {
    restoreCorridorTerminalSnapshot(origin);
  } else {
    const [terminalStage] = corridorTerminalSites[peer].transfer ?? [];
    const railOrigin = corridorRailCrossingHubs.has(origin?.selection.id) ? origin : corridorTerminalSnapshot();
    corridorView.selection = {type: "corridor-node", id: peer, terminalStage, railOrigin};
    requestCorridorTerminal(peer);
    renderCorridor();
    if (!focusCorridorTerminalStage(peer, terminalStage)) frameCorridorFacility(peer, null);
  }
  const comparison = $(".corridor-terminal-rail-comparison") ?? $(".corridor-crossing-links");
  if (comparison) focusCorridorInspectorControl(
    comparison.querySelector(returning ? `button[data-corridor-id="${CSS.escape(selection.id)}"]` : "button") ??
      comparison.querySelector("button"), comparison);
}

function openCorridorTerminalRoute(id, strait = false) {
  const {selection, tab} = corridorView;
  if (tab !== "network" || selection?.type !== "corridor-node" || !Object.hasOwn(corridorTerminalSites, selection.id)) return;
  const report = corridorViewedReport();
  const site = corridorTerminalSites[selection.id];
  const entry = strait && selection.straitOpen && corridorStraitPortLink(selection.id);
  if (strait && !entry) return;
  const rows = entry ? [...corridorFeederGatewayUse(activeCorridorScenario, entry[1], report).goods.values()].flatMap(({routes}) => routes)
    : site.factory ? corridorNanzihRoutes(report, corridorNanzihActiveStage(report))
      : site.railDispatch ? corridorRailDepartureRows(activeCorridorScenario, selection.id, report.flow)
      : corridorFacilityRoutes(report.flow, corridorTerminalLimit(selection.id));
  const row = rows.find((row) => row.id === id);
  if (!row || strait && !row.lots) return;
  if (selection.routeStop?.selection.id === id) return returnCorridorRouteStop();
  const route = corridorRoutes(activeCorridorScenario)[id];
  const settled = corridorRun.history[report.year - 1] === report;
  const terminalOrigin = corridorTerminalSnapshot();
  if (strait) terminalOrigin.strait = true;
  if (selection.routeStop) {
    const {routeStop, ...terminal} = selection;
    terminalOrigin.selection = terminal;
  }
  Object.assign(corridorView, {layer: "flow", selection: {
    id, type: "corridor-route", freightPath: settled, terminalOrigin,
  }});
  renderCorridor();
  $("#corridor-route-heading")?.focus({preventScroll: true});
  focusCorridorPath(corridorGeometry(route));
  if (settled && row.lots) void showCorridorFreight(report, [{...row, route}], true);
}

function returnCorridorTerminalRoute() {
  const origin = corridorView.selection?.terminalOrigin;
  if (corridorView.tab !== "network" || !origin) return;
  restoreCorridorTerminalSnapshot(origin);
  if (origin.strait) {
    focusCorridorInspectorControl($("#corridor-strait-heading"));
    return;
  }
  const feeder = origin.feeder && $("[data-terminal-feeder]");
  if (feeder) focusCorridorInspectorControl(feeder.querySelector("[data-corridor-action='inspect-feeder']"), feeder);
  else focusCorridorTerminalTraffic();
}

function corridorTerminalSnapshot() {
  const {selection, year, layer} = corridorView;
  const viewport = $("#map");
  const camera = ready && {center: engine.map.getCenter().toArray(), zoom: engine.map.getZoom(),
    bearing: engine.map.getBearing(), pitch: engine.map.getPitch(), mode: engine.mode,
    padding: engine.map.getPadding(), width: viewport.clientWidth, height: viewport.clientHeight};
  return {selection, year, layer, camera};
}

function restoreCorridorTerminalSnapshot(origin) {
  const {selection, year, layer, camera} = origin;
  Object.assign(corridorView, {selection, year, layer});
  renderCorridor();
  if (ready && camera) {
    const viewport = $("#map");
    const sameMode = camera.mode === engine.mode;
    const sameViewport = sameMode && viewport.clientWidth === camera.width && viewport.clientHeight === camera.height;
    engine.map.easeTo({center: camera.center, zoom: camera.zoom,
      ...(sameMode ? {bearing: camera.bearing, pitch: camera.pitch} : {}),
      padding: sameViewport ? camera.padding : padding(), duration: duration(600)});
  }
}

function openCorridorHazardBerths(node) {
  const {tab} = corridorView;
  if (!["plan", "report", "replay"].includes(tab) || !corridorTerminalSites[node]?.history) return;
  const report = corridorViewedReport();
  if (report.hazard?.node !== node) return;
  if (tab === "replay") stopCorridorReplay();
  const hazardOrigin = {...corridorTerminalSnapshot(), tab};
  const year = report.year <= corridorRun.completedYears ? report.year : null;
  Object.assign(corridorView, {tab: "network", layer: "flow", year, selection: {type: "corridor-node", id: node, hazardOrigin}});
  state.open = true;
  renderCorridor();
  requestCorridorTerminal(node);
  frameCorridorFacility(node, null);
  focusCorridorTerminalTraffic();
}

function returnCorridorHazardBerths() {
  const origin = corridorView.selection?.hazardOrigin;
  if (corridorView.tab !== "network" || !origin) return;
  corridorView.tab = origin.tab;
  restoreCorridorTerminalSnapshot(origin);
  focusCorridorInspectorControl($('[data-corridor-action="hazard-berths"]'));
}

function corridorRouteTerminalStops(scenario, route, year, from) {
  if (scenario.id !== mainCorridorScenarioId) return [];
  const cargo = scenario.freight[route.cargo];
  const plant = cargo?.buyer && cargo.destination;
  const nodes = route.path.flatMap((leg) => [scenario.edges[leg].from, scenario.edges[leg].to]);
  return [...new Set(nodes)].filter((id) => id !== from &&
    (Object.hasOwn(corridorTerminalSites, id) || id === plant && corridorFacilityCatalog(scenario, id)) &&
    corridorNodeOpen(scenario, id, year));
}

function openCorridorRouteStop(id) {
  const {selection, tab} = corridorView;
  if (tab !== "network" || selection?.type !== "corridor-route") return;
  const scenario = activeCorridorScenario;
  const route = corridorRoutes(scenario)[selection.id];
  if (!route || !corridorRouteTerminalStops(scenario, route, corridorViewedReport().year,
    selection.terminalOrigin?.selection.id).includes(id)) return;
  const routeStop = corridorTerminalSnapshot();
  Object.assign(corridorView, {layer: "flow", selection: {type: "corridor-node", id, routeStop}});
  requestCorridorTerminal(id);
  renderCorridor();
  frameCorridorFacility(id, null);
  const supply = $("#corridor-module-supply-heading");
  if (supply || !corridorTerminalSites[id]) focusCorridorInspectorControl(supply ?? $("#corridor-facility-heading"));
  else focusCorridorTerminalTraffic();
}

function returnCorridorRouteStop() {
  const {id, routeStop} = corridorView.selection ?? {};
  if (corridorView.tab !== "network" || !routeStop) return;
  if (routeStop.hazard) corridorView.area = routeStop.area;
  restoreCorridorTerminalSnapshot(routeStop);
  if (routeStop.hazard) {
    focusCorridorInspectorControl($(`[data-corridor-action="route-hazard"][data-corridor-id="${CSS.escape(routeStop.hazard)}"]`));
  } else $(`[data-corridor-action="terminal-stop"][data-corridor-id="${CSS.escape(id)}"]`)?.focus({preventScroll: true});
}

function corridorSettledFreightRoutes(scenario, run, report) {
  if (run.history[report.year - 1] !== report) return [];
  const routes = corridorRoutes(scenario);
  const previous = run.history[report.year - 2];
  const baseline = previous && corridorFlowRoutes(previous.flow);
  return Object.values(corridorFlowRoutes(report.flow)).filter(({lots}) => lots > 0).flatMap(({id, lots}) => {
    const route = routes[id];
    const cargo = scenario.freight[route.cargo];
    const local = cargo.owner === run.side || cargo.buyer === run.side;
    const connected = route.path.some((leg) => {
      const {from, to} = scenario.edges[leg];
      return scenario.nodes[from].owner === run.side || scenario.nodes[to].owner === run.side;
    });
    return local || connected ? [{id, lots, route, local, change: baseline ? lots - (baseline[id]?.lots ?? 0) : 0}] : [];
  }).sort((a, b) => Number(b.local) - Number(a.local) || Math.abs(b.change) - Math.abs(a.change) ||
    b.lots - a.lots || corridorTie(a.id, b.id)).slice(0, 3);
}

function corridorSettledFreightPanel(report) {
  if (activeCorridorScenario.id !== mainCorridorScenarioId) return "";
  const routes = corridorSettledFreightRoutes(activeCorridorScenario, corridorRun, report);
  if (!routes.length) return "";
  return `<details class="corridor-details corridor-freight-paths"${corridorView.selection?.freightPath ? " open" : ""}>
    <summary>${tr("本地货运轨迹", "Local freight paths")}</summary>
    <div class="corridor-route-list" aria-label="${tr("选线路在地图查看发运方向", "Choose a route to see shipment direction on the map")}">
      ${routes.map(({id, route, lots}) => `<button type="button" data-freight-path="${id}" class="corridor-route-card"
        style="--route-color:${route.color}" data-corridor-action="freight-path" data-corridor-id="${id}"
        aria-pressed="${Boolean(corridorView.selection?.freightPath && corridorView.selection.id === id)}">
        <span><strong>${localized(route.label)}</strong></span><strong>${corridorBatches(lots)}</strong></button>`).join("")}
    </div></details>`;
}

function selectCorridorFreightPath(id) {
  if (!["report", "replay"].includes(corridorView.tab) || activeCorridorScenario.id !== mainCorridorScenarioId) return;
  const report = corridorViewedReport();
  const path = corridorSettledFreightRoutes(activeCorridorScenario, corridorRun, report).find((row) => row.id === id);
  if (!path) return;
  if (corridorView.tab === "replay") stopCorridorReplay();
  Object.assign(corridorView, {layer: "flow", selection: {type: "corridor-route", id, freightPath: true}});
  renderCorridor({keepScroll: true});
  $(`[data-freight-path="${CSS.escape(id)}"]`)?.focus({preventScroll: true});
  focusCorridorPath(corridorGeometry(path.route));
  void showCorridorFreight(report, [path], true);
}

async function showCorridorFreight(report, paths, selected = false) {
  if (!ready || activeCorridorScenario.id !== mainCorridorScenarioId || document.hidden) return;
  const {tab, layer} = corridorView;
  const reduced = reduceMotion.matches;
  if (!["flow", "load"].includes(layer) || (!selected && reduced)) return;
  const scenario = activeCorridorScenario;
  const result = paths ?? corridorSettledFreightRoutes(scenario, corridorRun, report);
  const lines = result.map(({route, lots}) => ({
    points: corridorGeometry(route), color: route.color, label: corridorBatches(lots),
  })).filter(({points}) => points.length > 1);
  if (!lines.length) return;
  corridorFreightPlayback?.cancel?.();
  const playback = {};
  corridorFreightPlayback = playback;
  const release = () => {
    if (playback === corridorFreightPlayback) corridorFreightPlayback = undefined;
  };
  const current = () => playback === corridorFreightPlayback && state.mode === "corridor" && tab === corridorView.tab &&
    layer === corridorView.layer && activeCorridorScenario === scenario && corridorVisibleYear() === report.year &&
    corridorRun?.history[report.year - 1] === report && (selected ? corridorView.selection?.id === paths[0].id : !corridorView.selection);
  try {
    await loadCorridorAsset("map-freight-motion.js");
    if (!current() || document.hidden) return release();
    playback.cancel = animateAtlasFreight($("#map"), engine, lines, {
      insets: padding, current, year: report.year, selected, reduced: () => reduceMotion.matches, release,
    });
  } catch {
    release();
  }
}

function corridorRegionalIndex(scenario) {
  const rail = detailIndex.kazakhstanRail;
  const cached = corridorRegionalEdges.get(scenario);
  if (cached?.index && cached.rail === rail) return cached.index;
  const theaterByRegion = new Map(Object.entries(scenario.theaters).flatMap(([id, theater]) =>
    theater.regions.map((region) => [region, id])));
  const geometries = new Map();
  const index = new Map();
  for (const [id, edge] of Object.entries(scenario.edges)) {
    const a = scenario.nodes[edge.from];
    const b = scenario.nodes[edge.to];
    const areaA = theaterByRegion.get(a.owner);
    const areaB = theaterByRegion.get(b.owner);
    if (!a.point || !b.point || !areaA || !areaB || areaA === areaB) continue;
    const reversed = corridorTie(edge.from, edge.to) > 0;
    const [from, to] = reversed ? [edge.to, edge.from] : [edge.from, edge.to];
    const waypoints = edge.via ?? [];
    const key = JSON.stringify([from, to, reversed ? [...waypoints].reverse() : waypoints]);
    if (!geometries.has(key)) {
      const coordinates = [a.point, ...corridorEdgeWaypoints(edge, id), b.point];
      if (reversed) coordinates.reverse();
      geometries.set(key, {id, from, to, coordinates});
    }
    index.set(id, {segment: geometries.get(key), direction: reversed ? "reverse" : "forward"});
  }
  corridorRegionalEdges.set(scenario, {rail, index});
  return index;
}

function corridorRegionalTraffic(scenario, report) {
  const index = corridorRegionalIndex(scenario);
  const cached = corridorRegionalReports.get(report);
  if (cached?.index === index) return cached.segments;
  const routes = corridorRoutes(scenario);
  const traffic = new Map();
  for (const {id, lots} of Object.values(corridorFlowRoutes(report.flow))) {
    if (!lots) continue;
    for (const edge of routes[id].path) {
      const leg = index.get(edge);
      if (!leg) continue;
      const {segment, direction} = leg;
      if (!traffic.has(segment.id)) traffic.set(segment.id, {...segment, lots: 0, forward: 0, reverse: 0, routes: new Map()});
      const counter = traffic.get(segment.id);
      const key = id + "/" + direction;
      const contribution = counter.routes.get(key) ?? {id, direction, lots: 0};
      contribution.lots += lots;
      counter.routes.set(key, contribution);
      counter[direction] += lots;
      counter.lots += lots;
    }
  }
  const byVolume = (a, b) => b.lots - a.lots || corridorTie(a.id, b.id);
  const segments = [...traffic.values()].sort(byVolume).map((segment) =>
    ({...segment, routes: [...segment.routes.values()].sort(byVolume)}));
  corridorRegionalReports.set(report, {index, segments});
  return segments;
}

function corridorRegionalSegmentLabel(segment) {
  const {nodes} = activeCorridorScenario;
  return `${localized(nodes[segment.from].label)} ↔ ${localized(nodes[segment.to].label)}`;
}

function corridorRegionalMap(report, selection) {
  return corridorRegionalTraffic(activeCorridorScenario, report).slice().reverse().map((segment) => {
    const selected = selection?.type === "corridor-segment" && selection.id === segment.id;
    return line(segment.coordinates, {id: segment.id, type: "corridor-segment",
      name: `${corridorRegionalSegmentLabel(segment)} · ${corridorBatches(segment.lots)}`,
      color: selected ? "#ffe4a9" : corridorRegionalColor, opacity: selected ? 1 : .84,
      width: 1.7 + Math.min(Math.sqrt(segment.lots) * 1.15, 6) + (selected ? 2.1 : 0)});
  });
}

function corridorRegionalSegmentList(report) {
  const segments = corridorRegionalTraffic(activeCorridorScenario, report);
  return `<details class="corridor-details" open><summary>${tr("跨区运输段", "Regional freight segments")}</summary>
    <p class="fine">${tr("跨经营区组的运输段，按两向合计货量排序。", "Transport segments between operating groups, ranked by combined volume.")}</p>
    <div class="corridor-route-list">${segments.map((segment) => `<button type="button" class="corridor-route-card"
      data-corridor-action="regional-segment" data-corridor-id="${segment.id}" style="--route-color:${corridorRegionalColor}">
      <span><strong>${corridorRegionalSegmentLabel(segment)}</strong></span><span><strong>${corridorBatches(segment.lots)}</strong></span>
    </button>`).join("")}</div>
  </details>`;
}

function corridorRegionalSegmentDetails(segment, report, forecast) {
  const {nodes} = activeCorridorScenario;
  const from = localized(nodes[segment.from].label);
  const to = localized(nodes[segment.to].label);
  const direction = {forward: `${from} → ${to}`, reverse: `${to} → ${from}`};
  const routes = corridorRoutes(activeCorridorScenario);
  return `<section class="corridor-regional-detail" data-corridor-segment="${segment.id}">
    <h2 id="corridor-segment-heading" tabindex="-1">${corridorRegionalSegmentLabel(segment)}</h2>
    <p class="subhead">${corridorYearLabel(report.year)} · ${forecast ? tr("模拟预测", "Simulation forecast") : tr("模拟结算", "Settled simulation")}</p>
    <div class="corridor-summary">
      ${Object.entries(direction).map(([key, label]) => `<div><small>${label}</small>
        <strong data-segment-direction="${key}">${corridorBatches(segment[key])}</strong></div>`).join("")}
    </div>
    <div class="corridor-route-list" role="group" aria-label="${tr("组成线路", "Contributing routes")}">
      ${segment.routes.map(({id, direction: key, lots}) => `<button type="button" class="corridor-route-card" data-corridor-action="locate-route"
        data-corridor-id="${id}" style="--route-color:${routes[id].color}">
        <span><strong>${localized(routes[id].label)}</strong><small>${direction[key]}</small></span>
        <span><strong>${corridorBatches(lots)}</strong></span>
      </button>`).join("")}
    </div>
  </section>`;
}

function corridorDispatchLabel(id) {
  if (id === "auto") return tr("按成本自动分流", "Cheapest available routes");
  return localized(activeCorridorScenario.dispatch[corridorRun.side].options[id].label);
}

function corridorDispatchSummary(report, forecast = false) {
  if (!report.dispatch) return "";
  const {id, preferred, total} = report.dispatch;
  const route = corridorDispatchLabel(id);
  const main = corridorBatches(preferred);
  const other = corridorBatches(total - preferred);
  return `<p class="corridor-dispatch-summary">${forecast
    ? tr(`预计「${route}」发运 ${main}，其他线路 ${other}。`, `${route} is projected to carry ${main}. Other routes carry ${other}.`)
    : tr(`「${route}」发运 ${main}，其他线路 ${other}。`, `${route} carried ${main}. Other routes carried ${other}.`)}</p>`;
}

function corridorDispatchPanel(report, forecast) {
  const options = corridorDispatchOptions(activeCorridorScenario, corridorRun);
  if (!options || !forecast) return corridorDispatchSummary(report);
  const preferred = corridorRun.draft.dispatch ?? "auto";
  return `<section class="corridor-dispatch">
    <div class="section-bar"><label for="corridor-dispatch-choice">${tr("本年发运方向", "Dispatch this year")}</label>
      <button class="secondary" type="button" data-corridor-action="open-planner">${tr("对比方案", "Compare plans")}</button></div>
    <select id="corridor-dispatch-choice">${["auto", ...Object.keys(options)].map((id) =>
      `<option value="${id}" ${id === preferred ? "selected" : ""}>${corridorDispatchLabel(id)}</option>`).join("")}</select>
    <p class="fine">${tr("先执行预约。其余货物优先走所选方向，满载后改走其他可用路线。",
      "Bookings go first. Other freight uses your preferred routes first, then switches to available alternatives.")}</p>
    ${corridorDispatchSummary(report, true)}
  </section>`;
}

function corridorRouteDispatchAlternative(row, year) {
  const scenario = activeCorridorScenario;
  const dispatch = scenario.dispatch?.[corridorRun.side];
  if (!dispatch || dispatch.cargo !== row.cargo) return null;
  const routes = corridorRoutes(scenario);
  const current = corridorRun.draft.dispatch;
  const choices = Object.entries(corridorDispatchOptions(scenario, corridorRun)).filter(([id, option]) => id !== current &&
    option.routes.some((id) => corridorRouteOpen(scenario, routes[id], year)));
  const alternative = choices.find(([, option]) => !option.routes.includes(row.id)) ?? choices[0];
  return alternative?.[0] ?? (current ? "auto" : null);
}

function corridorRouteCapacityStages(flow, route) {
  return route.limits.map((id) => {
    const capacity = flow.limits[id], used = flow.used[id];
    return {id, capacity, used, spare: capacity - used};
  }).sort((a, b) => a.spare - b.spare || a.capacity - b.capacity);
}

function corridorRouteCapacityLocation(scenario, route, limit) {
  const legs = route.path.filter((id) => corridorEdgeLimits(scenario.edges[id]).includes(limit));
  const endpoints = legs.flatMap((id) => {
    const {from, to} = scenario.edges[id];
    return [from, to];
  });
  const facility = endpoints.find((id) => scenario.nodes[id].limit === limit && scenario.nodes[id].point);
  const lines = legs.map((id) => {
    const edge = scenario.edges[id];
    return [scenario.nodes[edge.from].point, ...corridorEdgeWaypoints(edge, id), scenario.nodes[edge.to].point].filter(Boolean);
  }).filter((points) => points.length >= 2);
  return {facility, lines};
}

function corridorRouteCapacityUse(flow, route, limit) {
  const users = Object.values(corridorFlowRoutes(flow)).filter(({id, lots, limits}) =>
    id !== route.id && lots > 0 && limits.includes(limit))
    .sort((a, b) => b.lots - a.lots || corridorTie(a.id, b.id));
  const other = flow.used[limit] - route.lots;
  return {users, other, remainingUse: other - corridorTotal(users, ({lots}) => lots)};
}

function corridorComparedRouteCapacity(result, kind) {
  const {selection} = corridorView;
  const route = selection?.type === "corridor-route" && corridorFlowRoutes(result.after)[selection.id];
  if (!route) return "";
  const scenario = activeCorridorScenario;
  const beforeRoute = corridorFlowRoutes(result.before)[route.id];
  const name = id => localized(corridorRoutes(scenario)[id].label);
  const move = (before, after) => `${format(before)} → ${format(after)}`;
  const stage = selection.routeCapacity;
  const row = stage && corridorCapacityUseComparison(result, stage);
  const users = row && [...row.routes].sort((a, b) => Number(b.id === route.id) - Number(a.id === route.id) ||
    Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || b.after - a.after || corridorTie(a.id, b.id));
  const shock = kind === "event" || kind === "hazard";
  const afterShock = shock && (corridorView.capacityReview?.landfall ? tr("登陆预估", "Landfall forecast")
    : corridorVisibleYear() > corridorRun.completedYears ? tr("本年预估", "Year forecast") : tr("本年结算", "Settled year"));
  const periods = kind === "hazard" ? [tr("无灾害减容", "No disaster losses"), afterShock]
    : kind === "event" ? [tr("无运力调整", "Unadjusted capacity"), afterShock]
    : kind === "project" ? [tr("剔除工程", "Without project"), tr("计入工程", "With project")]
    : kind === "investment" ? [tr("未投运", "Without commissioning"), tr("投运后", "With commissioning")]
    : [tr("原安排", "Ordinary"), tr("调整后", "After response")];
  const meter = (label, index, lots) => `<div class="corridor-response-meter"><span>${label}
      <b>${format(row.used[index])}/${format(row.capacity[index])}</b></span>
    ${row.capacity[index] ? `<div class="corridor-stage-meter" aria-hidden="true">
      <i style="--part:${lots};--meter-color:${corridorCapacityMapColors.route}"></i>
      <i style="--part:${row.used[index] - lots};--meter-color:${corridorCapacityMapColors.alternative}"></i>
      <i style="--part:${row.capacity[index] - row.used[index]}"></i></div>` : ""}</div>`;
  return `<section class="corridor-response-route">
    ${shock ? "" : `<h3 id="corridor-response-route" tabindex="-1">${name(route.id)}</h3>
    <p class="fine">${tr("本路线货量", "Lots on this route")} · ${move(beforeRoute.lots, route.lots)}</p>`}
    <div class="section-bar"><h4>${tr("线路的共用运力", "Shared capacity on this route")}</h4>
      ${shock ? `<small class="fine">${tr("已用／上限", "Used / limit")}</small>` : ""}</div>
    <div class="corridor-response-stages">${route.limits.map(id => {
      const {before, after} = result;
      const used = [before, after].map(flow => `${format(flow.used[id])}/${format(flow.limits[id])}`);
      const tone = !after.limits[id] ? "closed" : after.used[id] === after.limits[id] ? "full" : "open";
      return `<button type="button" class="corridor-stage" data-corridor-action="route-capacity" data-corridor-id="${id}"
        aria-pressed="${id === stage}" data-stage-tone="${tone}">
        <span><strong>${localized(scenario.limits[id])}</strong></span><span class="corridor-stage-volume">${used.join(" → ")}</span></button>`;
    }).join("")}</div>
    ${row ? `<div id="corridor-response-capacity" class="corridor-stage-use" data-response-capacity="${stage}" tabindex="-1">
      <strong>${localized(scenario.limits[stage])} · ${tr("运力占用（批）", "Capacity use (lots)")}</strong>
      <div class="corridor-response-meters" data-response-total="${stage}">
        ${meter(periods[0], 0, beforeRoute.lots)}${meter(periods[1], 1, route.lots)}</div>
      <small>${tr("金色为所选线路。", "Gold marks the selected route.")}</small>
      ${users.map(({id, before, after}) => {
        const contents = `<span>${name(id)}${id === route.id ? `<small>${tr("所选线路", "Selected route")}</small>` : ""}</span>
          <strong>${move(before, after)}</strong>`;
        const attributes = `class="corridor-limit" data-response-user="${id}"`;
        return shock && id !== route.id && before !== after
          ? `<button type="button" ${attributes} data-corridor-action="capacity-user" data-corridor-id="${id}">${contents}</button>`
          : `<div ${attributes}>${contents}</div>`;
      }).join("")}
      ${row.other.some(Boolean) ? `<div class="corridor-limit"><span>${tr("其他用途", "Other uses")}</span>
        <strong>${move(...row.other)}</strong></div>` : ""}
      ${shock ? `<div class="corridor-limit" data-response-spare><span>${tr("空余运力", "Spare capacity")}</span>
        <strong>${move(...row.capacity.map((limit, index) => limit - row.used[index]))}</strong></div>` : ""}</div>` : ""}
    ${!shock && corridorCurrentRoute(route.id) ? `<button class="secondary" type="button" data-corridor-action="contract-impact-current"
      data-corridor-id="${route.id}">${tr("查看本年可选行动", "View current options")}</button>` : ""}
  </section>`;
}

function corridorRouteSharedSlots(connection, link, report, route) {
  const slots = corridorSharedSlots(link, report.flow);
  const scenario = activeCorridorScenario;
  const year = corridorYear(corridorRun);
  const straitHistory = corridorView.selection?.terminalOrigin?.strait && report.year <= corridorRun.completedYears;
  const offer = !straitHistory && link.expansion && slots.capacity > 0 && !slots.spare && report.year >= corridorRun.completedYears &&
    corridorView.tab === "network" && corridorPriorityOffer(route, year);
  const canPlan = offer && corridorBookingReviewWindow(scenario, corridorRun, offer) &&
    corridorFeederExpansionOffer(scenario, corridorRun, offer, corridorView.jointOffer);
  const title = tr(`${corridorYearLabel(report.year)} · 双向共用舱位`, `${corridorYearLabel(report.year)} · Shared slots`);
  return `<div class="corridor-stage-use" data-capacity-stage="${link.limit}" data-shared-slots-year="${report.year}" tabindex="-1">
    <div class="section-bar"><strong>${title}</strong><b>${format(slots.used)} / ${format(slots.capacity)}</b></div>
    ${corridorSharedSlotMeter(slots)}
    <div class="corridor-stage-users">
      ${slots.directions.map(({id, lots, reserved}, index) => `<button type="button" class="corridor-stage-user corridor-feeder-direction"
        style="--feeder-direction-color:${corridorSharedDirectionColor(index, id)}" data-corridor-action="inspect-feeder"
        data-corridor-id="${connection}" data-corridor-route="${id}" data-feeder-direction="${id}" aria-pressed="${id === route}">
        <span>${localized(activeCorridorScenario.routes[id].label)} <small>${tr(
          `普通 ${format(lots - reserved)} 批 · 预约 ${format(reserved)} 批`,
          `${format(lots - reserved)} ordinary · ${format(reserved)} booked`)}</small></span>
        <b>${corridorBatches(lots)}</b></button>`).join("")}
      ${slots.other > 0 ? `<div class="corridor-stage-user"><span>${tr("其他使用", "Other use")}</span><b>${corridorBatches(slots.other)}</b></div>` : ""}
      <div class="corridor-stage-user"><span>${tr("本年剩余", "Spare this year")}</span><b>${corridorBatches(slots.spare)}</b></div>
    </div>${corridorFeederPauseAccepted(connection, report) ? corridorFeederPauseSummary(report, connection) : ""}
    ${canPlan ? `<button type="button" class="secondary corridor-feeder-plan-entry"
      data-corridor-action="route-booking" data-corridor-id="${route}">${tr(`比较${corridorYearLabel(year + 1)}运力方案`,
        `Compare capacity plans for ${corridorYearLabel(year + 1)}`)}</button>` : ""}</div>`;
}

function corridorRouteCapacityPanel(route, row, report) {
  const scenario = activeCorridorScenario;
  const routes = corridorRoutes(scenario);
  const {flow} = report;
  const stages = corridorRouteCapacityStages(flow, row);
  const active = stages.find(({id}) => id === corridorView.selection?.routeCapacity);
  const card = ({id, used, capacity, spare}) => {
    const location = corridorRouteCapacityLocation(scenario, route, id);
    const selectable = location.facility || location.lines.length;
    const tone = !capacity ? "closed" : !spare ? "full" : "open";
    const status = !capacity ? tr("停运", "Unavailable") : !spare ? tr("满载", "Full") : tr("有余量", "Spare capacity");
    const content = `<span><strong>${localized(scenario.limits[id])}</strong><small>${status}</small></span>
      <span class="corridor-stage-volume">${format(used)} / ${format(capacity)}</span>`;
    return selectable ? `<button type="button" class="corridor-stage" data-stage-tone="${tone}"
      data-corridor-action="route-capacity" data-corridor-id="${id}" aria-pressed="${active?.id === id}">${content}</button>`
      : `<div class="corridor-stage" data-stage-tone="${tone}">${content}</div>`;
  };
  const directReview = active && corridorView.routeReview?.turnCapacity && corridorView.routeReview.id === row.id;
  const split = Math.max(1, Math.min(3, stages.filter(({spare}) => !spare).length));
  const visible = directReview ? [active] : stages.slice(0, split);
  const rest = directReview ? stages.filter(stage => stage !== active) : stages.slice(split);
  const shared = active && scenario.cooperation?.connections && corridorSharedSlotConnection(scenario, row.id, active.id);
  const breakdown = active && !shared && corridorRouteCapacityUse(flow, row, active.id);
  const activeName = active && localized(scenario.limits[active.id]);
  const activeStage = breakdown && `<div class="corridor-stage-use" data-capacity-stage="${active.id}" tabindex="-1"
      role="group" aria-label="${escape(activeName)}">
      ${directReview ? "" : `<strong>${activeName}</strong>`}
      ${active.capacity ? `<div class="corridor-stage-meter" aria-hidden="true">
        <i style="--part:${row.lots};--meter-color:#91cec0"></i><i style="--part:${breakdown.other};--meter-color:#efb383"></i>
        <i style="--part:${active.spare};--meter-color:#335456"></i></div>` : ""}
      <ul class="corridor-stage-shares">
        <li><span>${tr("本线", "This route")}</span><b>${corridorBatches(row.lots)}</b></li>
        <li><span>${tr("其他使用", "Other use")}</span><b>${corridorBatches(breakdown.other)}</b></li>
        <li><span>${tr("本年剩余", "Spare this year")}</span><b>${corridorBatches(active.spare)}</b></li>
      </ul>
      ${breakdown.users.length || breakdown.remainingUse > 0 ? `<div class="corridor-stage-users" aria-label="${tr("其他使用明细", "Other users")}">
        ${breakdown.users.map((user) => `<button type="button" class="corridor-stage-user" data-corridor-action="locate-route"
          data-corridor-id="${user.id}"><span>${localized(routes[user.id].label)}</span><b>${corridorBatches(user.lots)}</b></button>`).join("")}
        ${breakdown.remainingUse > 0 ? `<div class="corridor-stage-user"><span>${tr("其他用途", "Other uses")}</span>
          <b>${corridorBatches(breakdown.remainingUse)}</b></div>` : ""}</div>` : ""}
    </div>`;
  const usage = shared ? corridorRouteSharedSlots(...shared, report, row.id) : activeStage || "";
  return `<section class="corridor-route-capacity" aria-labelledby="corridor-route-capacity-heading">
    <div class="section-bar"><h3 id="corridor-route-capacity-heading">${tr("线路运力", "Route capacity")}</h3>
      <span class="fine">${tr("已用 / 上限（批）", "Used / limit (lots)")}</span></div>
    <div class="corridor-stage-list">${visible.map(card).join("")}</div>
    ${directReview ? usage : ""}
    ${rest.length ? `<details class="corridor-details" ${rest.includes(active) ? "open" : ""}><summary>${tr("其他环节", "Other stages")}</summary>
      <div class="corridor-stage-list">${rest.map(card).join("")}</div></details>` : ""}
    ${directReview ? "" : usage}</section>`;
}

function corridorRouteAlternatives(row, report, forecast) {
  const scenario = activeCorridorScenario;
  const {flow, year} = report;
  const routes = corridorRoutes(scenario);
  const alternatives = Object.values(corridorFlowRoutes(flow)).filter((other) => {
    const route = routes[other.id];
    const link = corridorConnectionForRoute(other.id, report.cooperation.jointProjects, year);
    return other.id !== row.id && other.cargo === row.cargo && corridorRouteOpen(scenario, route, year) && !link?.planned &&
      (!route.dispatchOnly || forecast || other.capacity > 0);
  }).map((option) => ({...option, spare: Math.min(...option.limits.map((limit) => flow.limits[limit] - flow.used[limit]))}))
    .sort((a, b) => b.spare - a.spare || b.lots - a.lots || a.unitCost - b.unitCost || corridorTie(a.id, b.id));
  if (!alternatives.length) return "";
  const policy = scenario.dispatch?.[corridorRun.side];
  const directions = forecast && policy?.cargo === row.cargo ? Object.entries(corridorDispatchOptions(scenario, corridorRun)).filter(([id, option]) =>
    id !== corridorRun.draft.dispatch && alternatives.some(({id}) => option.routes.includes(id))) : [];
  return `<details class="corridor-details corridor-route-alternatives" ${flow.shipments[row.cargo].unmet > 0 ? "open" : ""}>
    <summary>${tr("同货品的替代线路", "Other routes for this cargo")} · ${format(alternatives.length)}</summary>
    <div class="corridor-stage-list">${alternatives.map(({id, lots, unitCost, spare}) => `<button type="button" class="corridor-route-alt"
      data-corridor-action="locate-route" data-corridor-id="${id}"><strong>${localized(routes[id].label)}</strong>
      <span data-route-alternate="${id}">${routes[id].dispatchOnly && !flow.routes[id].capacity
        ? tr("选择对应发运方向后分配运力", "Choose this dispatch direction to allocate freight")
        : tr(`已运 ${format(lots)} 批 · 余 ${format(spare)} 批 · 运费 ${format(unitCost)} 点/批`,
          `Carrying ${format(lots)} · ${format(spare)} spare · Freight ${format(unitCost)} pts/lot`)}</span></button>`).join("")}</div>
    ${directions.length ? `<div class="corridor-stage-directions">
      ${directions.map(([id, option]) => `<button type="button" class="secondary" data-corridor-action="open-planner"
        data-corridor-id="route" data-corridor-option="dispatch/${id}">${tr("试算", "Compare")} · ${localized(option.label)}</button>`).join("")}
    </div>` : ""}</details>`;
}

function corridorRouteYearSummary(row, report, investments) {
  const {flow, year} = report;
  const shipment = flow.shipments[row.cargo];
  const dispatch = corridorRouteDispatchAlternative(row, year);
  const remaining = Math.min(...row.limits.map((id) => flow.limits[id] - flow.used[id]));
  return `<section class="corridor-route-year" data-corridor-route-year="${year}" aria-label="${tr("本年线路预测", "Current route forecast")}">
    <div class="corridor-summary">
      <div><small>${tr("线路货量", "Route volume")}</small><strong data-route-year-volume>${corridorBatches(row.lots)}</strong></div>
      <div><small title="${tr("本货品交付／订单", "Product deliveries / orders")}">${tr("货品交付", "Orders filled")}</small>
        <strong data-route-year-orders>${format(shipment.delivered)} / ${format(shipment.orders)}</strong></div>
      <div><small title="${tr("取沿线各环节的最小余量", "Spare capacity at the tightest stage")}">${tr("运力余量", "Capacity left")}</small>
        <strong data-route-year-capacity>${corridorBatches(remaining)}</strong></div>
    </div>
    ${dispatch || investments ? `<div class="inline-actions corridor-route-year-actions">
      ${dispatch ? `<button type="button" class="primary" data-corridor-action="open-planner" data-corridor-id="route"
        data-corridor-option="dispatch/${dispatch}">${tr("对比发运", "Compare dispatch")}</button>` : ""}
      ${investments ? `<button type="button" class="${dispatch ? "secondary" : "primary"}" data-corridor-action="route-investments">
        ${tr("看线路投资", "View investments")}</button>` : ""}
    </div>` : ""}
  </section>`;
}

function corridorFreightPressureNotice(report) {
  const scenario = activeCorridorScenario;
  const {freight} = scenario;
  const {shipments, routes} = report.flow;
  const production = corridorProductionConstraints.get(report.flow);
  const candidates = Object.values(routes).filter(({id, cargo, blockers}) =>
    freight[cargo].owner === corridorRun.side && !freight[cargo].buyer && blockers.length && shipments[cargo].unmet && !production?.has(cargo) &&
    corridorRouteOpen(scenario, scenario.routes[id], report.year) &&
    !corridorConnectionForRoute(id, report.cooperation.jointProjects, report.year)?.planned);
  const route = candidates.sort((a, b) => shipments[b.cargo].unmet - shipments[a.cargo].unmet ||
    b.lots - a.lots || corridorTie(a.id, b.id))[0];
  if (!route) return "";
  const {delivered, orders} = shipments[route.cargo];
  return `<div class="corridor-local-decision" data-freight-pressure>
    <span><strong>${localized(freight[route.cargo].label)}</strong><small>${tr(`预计交付 ${delivered}／${orders} 批`,
      `Projected deliveries ${delivered}/${orders} lots`)}</small></span>
    <button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${route.id}">
      ${tr("查看线路瓶颈", "Inspect bottleneck")}</button>
  </div>`;
}

function corridorOfferEntries() {
  return Object.entries(activeCorridorScenario.agreements).filter(([, terms]) =>
    terms.buyer === corridorRun.side || terms.seller === corridorRun.side);
}

function corridorInitialOffer([id, terms]) {
  return {id, fee: terms.fees[0], ...(activeCorridorScenario.strategy ? {duration: 1} : {}),
    ...(Array.isArray(terms.lots) ? {lots: terms.lots[0]} : {})};
}

function corridorPriorityOffer(route, year, includeStandard = false) {
  if (corridorRun.draft.booking) return null;
  const entry = corridorOfferEntries().find(([, terms]) => (terms.connection || includeStandard) && terms.route === route);
  if (!entry) return null;
  const offer = corridorInitialOffer(entry);
  return corridorNetworkOfferReason(activeCorridorScenario, corridorRun, year, offer) ? null : offer;
}

function corridorBookingRenewalOffer() {
  const scenario = activeCorridorScenario;
  const active = corridorExpiringBooking(scenario, corridorRun);
  const terms = active && scenario.agreements[active.id];
  if (!terms || corridorRun.draft.booking) return null;
  const {id, fee, lots} = active;
  const offer = {...corridorInitialOffer([id, terms]), fee, ...(Array.isArray(terms.lots) ? {lots} : {})};
  return corridorNetworkOfferReason(scenario, corridorRun, corridorYear(corridorRun), offer) ? null : offer;
}

function corridorBookingExpiryNotice() {
  const offer = corridorView.advanceSummary?.boundary.kind !== "booking" && corridorBookingRenewalOffer();
  const adjustment = corridorAdjustableBooking(activeCorridorScenario, corridorRun);
  if (!offer && !adjustment) return "";
  const {route, lots, year} = corridorRun.reservation;
  return `<div class="corridor-local-decision corridor-event-notice" data-booking-expiry="${year}">
    <span><strong>${tr(`${corridorYearLabel(year)}预约到期`, `Booking expires in ${corridorYearLabel(year)}`)}</strong>
    <small>${localized(activeCorridorScenario.routes[route].label)} · ${corridorBatches(lots)}</small></span>
    <div class="inline-actions">
      ${adjustment ? corridorBookingAdjustmentButton() : ""}
      ${offer ? `<button type="button" class="secondary" data-corridor-action="renew-booking">${tr("查看续订", "Review renewal")}</button>` : ""}
    </div>
  </div>`;
}

function corridorBookingAdjustmentButton() {
  return `<button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="booking-adjustment">
    ${tr("对比退舱", "Compare slot release")}</button>`;
}

function corridorBookingAdjustmentStatus(terms, forecast) {
  if (terms.reason) return tr("调整未达成", "Adjustment declined");
  return forecast ? tr("预计同意调整", "Adjustment expected to pass") : tr("预约调整已结算", "Booking adjustment settled");
}

function corridorBookingAdjustmentDetail(terms) {
  if (terms.reason) return `${corridorReasonText(terms.reason)} ${tr("按原约履行。补偿为零。", "Original terms apply. Compensation is zero.")}`;
  const slots = corridorBatches(terms.released);
  const hold = budgetPoints(terms.unlocked);
  const payment = budgetPoints(terms.paid);
  const from = corridorRegionName(terms.proposer);
  const to = corridorRegionName(terms.partner);
  return tr(`退回 ${slots}，买方锁款释放 ${hold}。${from}向${to}支付补偿 ${payment}。`,
    `Released ${slots}, freeing ${hold} of the buyer’s hold. ${from} pays ${payment} in compensation to ${to}.`);
}

function corridorBookingAdjustmentResult(report, forecast) {
  const terms = report.bookingAdjustment;
  if (!terms || ![terms.buyer, terms.seller].includes(corridorRun.side)) return "";
  return `<section class="corridor-explanation" data-booking-adjustment="${terms.reason ? "declined" : forecast ? "proposed" : "settled"}">
    <h3>${corridorBookingAdjustmentStatus(terms, forecast)}</h3>
    <p>${corridorBookingAdjustmentDetail(terms)}</p>
  </section>`;
}

function selectedCorridorOffer() {
  if (corridorRun.draft.booking) return corridorRun.draft.booking;
  if (corridorView.offer) return corridorView.offer;
  const first = corridorOfferEntries()[0];
  return first ? corridorInitialOffer(first) : null;
}

function updateCorridorOffer(control, value) {
  if (!activeCorridorScenario?.freight || !corridorRun || corridorRun.draft.booking || corridorBusy) return;
  const current = selectedCorridorOffer();
  const entries = corridorOfferEntries();
  const id = control === "corridor-offer" ? value : current?.id;
  const terms = entries.find(([key]) => id === key)?.[1];
  if (!terms) return;
  const fee = control === "corridor-fee" ? Number(value) : control === "corridor-offer" ? terms.fees[0] : current.fee;
  if (!terms.fees.includes(fee)) return;
  const duration = control === "corridor-duration" ? Number(value) : current?.duration ?? 1;
  if (![1, 2].includes(duration)) return;
  const options = Array.isArray(terms.lots) ? terms.lots : null;
  const lots = control === "corridor-booking-lots" ? Number(value) : control === "corridor-offer" ? options?.[0] : current?.lots;
  if (options && !options.includes(lots)) return;
  corridorView.offer = {id, fee, ...(activeCorridorScenario.strategy ? {duration} : {}), ...(options ? {lots} : {})};
  renderCorridor({keepScroll: true});
  document.getElementById(control)?.focus();
}

function corridorBookingConnectionBreakdown(connection, year) {
  const {capacity, routes} = connection;
  return `<section class="corridor-booking-directions" data-booking-directions="${year}">
    <h3>${tr(`${corridorYearLabel(year)} · 共用舱位 ${capacity} 批`, `${corridorYearLabel(year)} · ${capacity} shared slots`)}</h3>
    ${routes.map(({id, before, after, reserved}) => `<div class="corridor-limit" data-booking-direction="${id}">
      <span>${localized(activeCorridorScenario.routes[id].label)}${reserved ? `<small>${tr(`其中预约 ${reserved} 批`, `${reserved} booked lots`)}</small>` : ""}</span>
      <strong>${format(before)} → ${format(after)}</strong></div>`).join("")}
  </section>`;
}

function corridorNetworkBookingPanel(report) {
  const scenario = activeCorridorScenario;
  const offers = corridorOfferEntries();
  const selected = selectedCorridorOffer();
  const staged = Boolean(corridorRun.draft.booking);
  const active = report.booking;
  const heading = `<h2>${tr("运力报价", "Capacity offers")}</h2>`;
  const running = (active ? `<div class="corridor-limit"><span>${localized(scenario.routes[active.route].label)}
    <small>${tr("本年预约预计使用／约定", "This year’s expected use / reserved")}</small></span><strong>${active.used} / ${active.lots}</strong></div>
    ${active.heldNext ? `<p class="fine">${tr(`下一年仍锁定 ${active.heldNext} 点。`, `${active.heldNext} points stay held for next year.`)}</p>` : ""}` : "") +
    (corridorAdjustableBooking(scenario, corridorRun) ? corridorBookingAdjustmentButton() : "") +
    corridorBookingAdjustmentResult(report, true);
  if (!selected) return heading + running + `<p>${tr("本地区可通过投资影响运力，目前没有可签的预约线路。",
    "This region can influence capacity through investment. It has no bookable route in this scenario.")}</p>`;

  const terms = scenario.agreements[selected.id];
  const year = corridorYear(corridorRun);
  if (year >= scenario.years) return heading + running + `<p>${tr("本局的次年预约已截止。", "Next-year reservations are closed for this campaign.")}</p>`;
  if (year < terms.opens) return heading + running + `<p>${tr(`${corridorYearLabel(terms.opens)}起可选预约线路和每批报价。`,
    `Choose a route and a fee per lot from ${corridorYearLabel(terms.opens)}.`)}</p>`;
  if (corridorRun.reservation?.remainingYears > 1) return heading + running + `<p>${corridorReasonText("agreement-active")}</p>`;

  const reason = corridorNetworkOfferReason(scenario, corridorRun, year, selected);
  const operating = report.operations ? {...corridorRun, research: report.operations.research, activePolicy: report.operations.policy} : corridorRun;
  const observed = corridorObserveDeliveries(scenario, operating, year, report.flow);
  const quoteRun = corridorNextBookingRun(observed, year, report.flow, report.cooperation?.jointProjects);
  const previewQuote = (offer) => corridorNetworkQuote(scenario, quoteRun, report.projects, report.closing, year, offer);
  const quote = staged ? report.quote : reason ? {eligible: false, reason}
    : previewQuote(selected);
  const alternativeFee = !staged && terms.connection && quote.reason === "partner-loss"
    ? terms.fees.filter((fee) => fee > selected.fee).sort((a, b) => a - b).find((fee) => {
        const alternative = previewQuote({...selected, fee});
        return alternative.eligible && !alternative.reason;
      })
    : undefined;
  const routeOptions = offers.map(([id, entry]) => {
    const label = localized(scenario.routes[entry.route].label);
    return `<option value="${id}" ${id === selected.id ? "selected" : ""}>${label}</option>`;
  }).join("");
  const feeOptions = terms.fees.map((fee) => `<option value="${fee}" ${fee === selected.fee ? "selected" : ""}>${budgetPoints(fee)}</option>`).join("");
  const {buyer, seller} = terms;
  const namedBuyer = corridorRegionName(buyer);
  const namedSeller = corridorRegionName(seller);
  const track = scenario.cooperation?.trackRecord;
  const recordedYears = track ? corridorTrackRecord(scenario, corridorRun.history, [buyer, seller], year).years.length : 0;
  const earlyTerm = track && recordedYears >= track.termYears;
  const termNote = track ? `<p class="fine corridor-booking-record" data-record-years="${recordedYears}">
    ${earlyTerm ? tr(`双方已有 ${recordedYears} 个履约年，达到两年协议的履约要求。`, `Both sides have ${recordedYears} qualifying years and meet the record requirement for a two-year term.`)
      : tr(`近 ${track.window} 年双方已有 ${recordedYears}／${track.termYears} 个履约年。达标即可签两年协议。`,
        `${recordedYears} of ${track.termYears} qualifying years in the last ${track.window}. Meet the requirement to offer two years.`)}
  </p>` : "";
  const duration = selected.duration ?? 1;
  const lotControl = Array.isArray(terms.lots) ? `<label>${tr("每年预约批次", "Lots reserved per year")}
    <select id="corridor-booking-lots" ${staged ? "disabled" : ""}>${terms.lots.map((lots) =>
      `<option value="${lots}" ${lots === selected.lots ? "selected" : ""}>${corridorBatches(lots)}</option>`).join("")}</select></label>` : "";
  const durationControl = scenario.strategy ? `<label>${tr("协议期限", "Agreement term")}<select id="corridor-duration" ${staged ? "disabled" : ""}>
      <option value="1" ${duration === 1 ? "selected" : ""}>${tr("一年", "One year")}</option>
      <option value="2" ${duration === 2 ? "selected" : ""}>${tr("连续两年", "Two years")}</option></select></label>` : "";
  const message = quote.reason ? corridorReasonText(quote.reason)
    : tr("按已知订单和工程，合作方预计同意。结算时确认协议。", "The partner is expected to accept at known demand and capacity. Settlement confirms the booking.");
  const next = corridorCalendarYear(year + 1);
  const period = duration === 1 ? String(next) : `${next}–${corridorCalendarYear(year + duration)}`;
  const years = scenario.calendarStart ? tr(`${period} 年`, period) : tr(`第 ${period} 年`, `Year ${period}`);
  const review = scenario.contractMarkets && quote.eligible && corridorBookingReviewWindow(scenario, corridorRun, selected);
  const expansion = review && terms.connection && corridorFeederExpansionOffer(scenario, corridorRun, selected, corridorView.jointOffer);
  const challenge = corridorChallengeForRun(corridorRun);
  const example = challenge?.bookingOffer && year === challenge.year && selected.id === challenge.bookingOffer.id;
  const earlyExpansion = expansion && example && challenge.expansion;
  const compare = expansion ? `<button type="button" class="${earlyExpansion ? "primary" : "secondary"}" id="corridor-feeder-comparison"
    data-corridor-action="feeder-comparison">${tr("比较支线运力方案", "Compare feeder capacity plans")}</button>` : "";
  const reviewPrompt = example
    ? `<p class="subhead">${challenge.expansion
      ? tr("第 9 年 · 支线满载。比较维持现状、预约、扩容，以及同时扩容和预约。",
        "Year 9 · The feeder is full. Compare ordinary allocation, booking, expansion, and combining both.")
      : tr("第 9 年 · 比较普通分配与优先预约，看看下一轮订单怎样分给柔佛和巴淡。",
        "Year 9 · Compare ordinary allocation with priority booking to see how the next orders are split between Johor and Batam.")}</p>` : "";
  return `${heading}${reviewPrompt}${earlyExpansion ? `<div class="inline-actions">${compare}</div>` : ""}
    ${challenge?.feederGoal ? corridorFeederChallengeBrief(report) : ""}${running}
    <p>${tr(`为${years}出货议价。结算后锁定最高费用，各年按实际使用付费。`,
    `Negotiate for ${years}. Settlement holds the maximum fee. Pay for actual use each year.`)}</p>
    <div class="comparison-selects corridor-offer-controls">
      <label>${tr("预约线路", "Booking route")}<select id="corridor-offer" ${staged ? "disabled" : ""}>${routeOptions}</select></label>
      <label>${tr("每批报价", "Fee per lot")}<select id="corridor-fee" ${staged ? "disabled" : ""}>${feeOptions}</select></label>
      ${durationControl}
      ${lotControl}
    </div>
    ${review ? `<div class="inline-actions">
      ${earlyExpansion ? "" : compare}
      <button type="button" class="secondary" id="corridor-booking-review"
        data-corridor-action="booking-review">${review.ending ? tr("比较预约对终局的影响", "Compare booking outcomes")
        : review.renewal ? tr("对比续订与到期", "Compare renewal and expiry") : tr("推演订单评审", "Preview order review")}</button></div>` : ""}
    <p class="subhead">${tr(`${namedBuyer}买方 · ${namedSeller}承运方`, `${namedBuyer} buys · ${namedSeller} hosts`)}</p>${termNote}
    ${quote.eligible ? `<div class="corridor-limit"><span>${tr("预计使用／预约批次", "Expected use / reserved lots")}</span><strong>${quote.lots} / ${quote.next.lots * duration}</strong></div>
    <div class="corridor-limit"><span>${tr("最高锁款", "Maximum hold")}</span><strong>${budgetPoints(quote.next.held)}</strong></div>
    <div class="corridor-limit"><span>${tr("买方新增交付／其他货主让出", "Extra buyer deliveries / other lots displaced")}</span><strong>${signedIndex(quote.delivered)} / ${quote.displaced}</strong></div>
    ${terms.connection ? `<p class="fine">${tr("普通分配 → 预约后的运量（批）", "Ordinary allocation → lots with priority booking")}</p>
      ${quote.periods.map(({year, connection}) => corridorBookingConnectionBreakdown(connection, year)).join("")}
      ${[buyer, seller].map((side) => `<div class="corridor-limit"><span>${tr(`${corridorRegionName(side)}预计收益变化`,
        `${corridorRegionName(side)} projected balance change`)}</span><strong>${corridorSigned(quote.delta[side])}</strong></div>`).join("")}`
      : `<div class="corridor-limit"><span>${tr("你的预期收益变化", "Your projected balance change")}</span><strong>${corridorSigned(quote.delta[corridorRun.side])}</strong></div>`}
    <details class="corridor-details"><summary>${tr("各地预期收益变化", "Projected balance changes")}</summary>
      <ul>${Object.entries(quote.delta).map(([id, points]) => `<li>${corridorRegionName(id)} · ${corridorSigned(points)}</li>`).join("")}</ul></details>` : ""}
    <p class="${quote.reason ? "development-notice" : "fine"}" role="status">${message}</p>
    <div class="inline-actions">${alternativeFee === undefined ? "" : `<button type="button" class="primary"
      data-corridor-action="preview-booking-fee" data-corridor-id="${alternativeFee}">
      ${tr(`以 ${budgetPoints(alternativeFee)}／批试算`, `Preview ${budgetPoints(alternativeFee)} per lot`)}</button>`}
      <button type="button" class="${staged || alternativeFee !== undefined ? "secondary" : "primary"}"
      data-corridor-action="${staged ? "withdraw" : "request"}" ${!staged && quote.reason ? "disabled" : ""}>
      ${staged ? tr("撤回本年报价", "Withdraw this offer") : tr("提交预约报价", "Submit offer")}</button></div>`;
}
