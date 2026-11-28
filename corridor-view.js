let corridorRun;
let activeCorridorScenario;
let corridorImport;
let corridorSaveOptions = [];
let corridorForkRequest;
let corridorBusy = false;
const corridorSaves = new Map();
const corridorView = {tab: "plan", layer: "flow", area: "overview", selection: null, offer: null, year: null, notice: null, durable: true,
  cooperationMode: "projects", jointOffer: null, planner: null, theater: null, pickedRegion: null, welcome: false, opening: null, goal: null};
const corridorTabs = {plan: ["建设", "Build"], network: ["货流与两地", "Routes & regions"],
  booking: ["运力预约", "Bookings"], report: ["结算", "Reports"]};
const corridorLayers = {geography: ["实际地理", "Geography"], flow: ["回合货流", "Freight flows"], load: ["运力负荷", "Capacity load"]};
const corridorMapChangeColors = {up: "#92ecd3", down: "#ffa987", same: "#b9cbc2"};
const corridorPlannerRouteSelection = () => corridorView.tab === "planner" && corridorView.planner?.route
  ? {type: "corridor-route", id: corridorView.planner.route} : null;
const corridorReasons = {
  ...developmentReasons,
  ownership: ["这个项目由对侧地区管理。", "This project belongs to the other region."],
  locked: ["后续回合开放。", "Unlocks in a later year."],
  plot: ["此处用地已安排项目。", "This site slot is already committed."],
  "year-limit": ["本年已安排一项投资。", "One investment is already planned this year."],
  construction: ["两项工程正在建设。", "Both construction slots are in use."],
  late: ["本局结束前来不及生效。", "This would take effect after the campaign ends."],
  completed: ["本局已完成。", "This campaign is complete."],
  "partner-loss": ["按已知订单和运力，对侧预计收益下降。", "The other region expects a lower return under the known demand and capacity."],
  capacity: ["预计无法兑现预约名额。", "No bookable capacity is expected to be available."],
  "invalid-command": ["当前无法提交这条指令。", "This action is unavailable in the current year."],
  "local-plans-unavailable": ["本年没有可比较的本地建设、通道或发运调整。", "No local construction, capacity or dispatch changes are available this year."],
  "research-prerequisite": ["先完成前置科技。", "Complete the prerequisite research first."],
  "project-prerequisite": ["先让同一路线的一期工程投运。", "Bring phase one of the same path into operation first."],
  "already-researched": ["这个科技已安排。", "This technology is already ordered."],
  specialization: ["本局已选定另一条专业化方向。", "The other specialization is already chosen."],
  "research-slot": ["本地区已有研究在进行。", "This region’s research slot is in use."],
  "policy-slot": ["本年已采用一项政策。", "An annual policy is already selected."],
  "long-agreement": ["完成联运单证互认后，下一年可发起两年协议。", "Two-year offers open the year after interoperable shipping records are completed."],
  "long-agreement-record": ["达到该合作方的履约年要求，或完成联运单证互认后，可发起两年协议。", "Reach the qualifying years with this partner or complete interoperable shipping records to offer two years."],
  "agreement-active": ["现有两年协议还覆盖下一年。届时可为之后的年份重新议价。", "The active agreement still covers next year. Negotiate for later years once its final year begins."],
  "booking-connection": ["两地签约后，可为支线开通的年份预约。", "Once both regions sign, you can book for a year in which the feeder will operate."],
  "wrong-campaign": ["这个存档属于另一个剧本。请从对应的剧本导入。", "This save belongs to another campaign. Import it from that campaign."],
  "joint-signed": ["该项目已签约。", "This project already has an agreement."],
  "joint-prerequisite": ["上一期共建项目投运后，可提出扩容。", "You can offer an expansion once the first joint project is operating."],
  "joint-partner-budget": ["对方结算后的可用余额不足。", "The partner has insufficient available funds after settlement."],
  "joint-partner-return": ["对方预计无法收回出资及维护成本。", "The partner expects to fall short of recovering funding and upkeep."],
  "joint-partner-alternative": ["对方预计能从另一项合作获得更高回报。", "The partner expects a higher return from its other project."],
  "planner-joint-draft": ["本年已有共建提案，撤回后可改提另一方案。", "Withdraw this year's joint proposal before submitting a different one."],
  "planner-load": ["投资对比暂时打不开，可以重试。", "Investment comparison could not load. You can try again."],
  "booking-review-load": ["订单评审推演暂时打不开，可以重试。", "The order review preview could not load. You can try again."],
  "opening-load": ["开局对比暂时打不开，可以重试。", "Opening comparison could not load. You can try again."],
  "real-data-load": ["现实数据暂时打不开，可以重试。", "Real data could not load. You can try again."],
  "contract-impact-load": ["订单影响暂时打不开，可以重试。", "Order impact could not load. You can try again."],
  "budget-load": ["地区收支暂时打不开，可以重试。", "Regional cash flow could not load. You can try again."],
  "opening-existing": ["已继续该地区的存档，沿用原市场日历。", "Resumed the existing game and kept its market calendar."],
  "replay-load": ["战役回放暂时打不开，可以重试。", "The campaign replay could not load. You can try again."],
  "missing-save": ["这个存档暂时无法读取，可重新选择对局。", "This save is unavailable. Choose another campaign slot."],
};
const corridorLedgerLabels = {
  sales: ["出货收入", "Export revenue"], production: ["生产成本", "Production"], freight: ["货运费用", "Freight charge"],
  background: ["背景转运收入", "Other transshipment revenue"], handling: ["转运成本", "Transshipment cost"],
  booking: ["预约费", "Booking fee"], income: ["基础收入", "Base income"], overhead: ["固定支出", "Overhead"],
  investment: ["项目投入", "Investment"], maintenance: ["维护", "Upkeep"],
  research: ["研究支出", "Research"], policy: ["政策支出", "Policy"],
  components: ["跨地区采购", "Regional input purchase"], "components-local": ["本地采购", "Local input purchase"],
  "stock-import": ["跨地区补库", "Regional replenishment"], "stock-local": ["现货补库", "Spot replenishment"],
  "joint-funding": ["共建一次性出资", "Joint project funding"], "joint-upkeep": ["共建维护", "Joint project upkeep"],
  "power-generation": ["发电支出", "Generation cost"], "power-import": ["跨区电费", "Regional power payment"],
  "power-transit": ["电力过境费", "Power transit fee"],
};
const corridorRegionName = (id) => id ? localized(activeCorridorScenario.regions[id].label) : tr("外部市场", "External market");
const corridorSigned = (value) => (value > 0 ? "+" : "") + budgetPoints(value);
const corridorBatches = (value) => `${format(value)} ${tr("批", Math.abs(value) === 1 ? "lot" : "lots")}`;
const corridorReasonText = (code) => code === "long-agreement" && activeCorridorScenario.calendarStart
  ? tr(`完成「${localized(activeCorridorScenario.strategy.technologies.recognition.label)}」后的下一年开放两年预约。`,
    `Two-year offers open the year after completing ${localized(activeCorridorScenario.strategy.technologies.recognition.label)}.`)
  : localized(corridorReasons[code] ?? corridorReasons["save-error"]);
const corridorRegionCount = () => Object.keys(activeCorridorScenario.regions).length;
const corridorCalendarYear = (year) => activeCorridorScenario.calendarStart ? activeCorridorScenario.calendarStart + year - 1 : year;
const corridorYearLabel = (year) => activeCorridorScenario.calendarStart
  ? tr(`${corridorCalendarYear(year)} 年`, String(corridorCalendarYear(year))) : developmentYearLabel(year);
const corridorSavedRunLabel = (branch) => {
  const challenge = corridorChallengeByBranch(branch);
  return challenge ? localized(challenge.title)
    : branch ? tr(`${corridorYearLabel(branch.year)}分支`, `Branch from ${corridorYearLabel(branch.year)}`) : tr("原局", "Original campaign");
};
const corridorVisibleYear = () => (corridorRun && corridorView.tab === "planner" ? corridorPlanningSnapshot()?.year : null)
  ?? corridorView.year ?? (corridorRun && corridorView.tab === "challenge" &&
    activeCorridorChallenge()?.lastYear === corridorRun.completedYears ? corridorRun.completedYears
    : corridorRun ? Math.min(corridorYear(corridorRun), activeCorridorScenario.years) : 1);

function corridorSourceLink(id, label) {
  const source = activeCorridorScenario.sources?.[id];
  if (!source) return sourceLink(id, label);
  return `<a href="${escape(source[1])}" target="_blank" rel="noopener">${escape(label || localized(source[0]))}</a>`;
}

function corridorMilestones(year) {
  return (activeCorridorScenario.commissioning ?? []).filter((entry) => entry.year === year).map((entry) =>
    `<p class="corridor-history-note"><strong>${tr("港口史实", "Port history")}</strong> · ${localized(entry.label)}
      ${corridorSourceLink(entry.source, tr("来源", "Source"))}</p>`).join("");
}

function clearCorridorOpening() {
  corridorView.opening?.controller?.abort();
  corridorView.opening = null;
}

function activateCorridor(result, {welcome = false, guided = false} = {}) {
  clearCorridorOpening();
  corridorView.contractImpact?.controller?.abort();
  corridorRun = result.game;
  if (corridorRun && !corridorRun.branch) corridorSaves.set(corridorRun.side, corridorRun);
  if (guided && corridorRun && corridorRun.completedYears <= corridorGuideYears) setCorridorGuideRun(corridorRun.runId);
  const area = activeCorridorScenario.regions[corridorRun?.side]?.focus;
  const openingArea = activeCorridorScenario.focusOnOpeningTheater ? corridorView.theater : null;
  if (area || activeCorridorScenario.industry) corridorView.area = area ?? openingArea ?? "overview";
  if (!corridorRun && activeCorridorScenario.theaterMarkers) {
    corridorView.theater = null;
    corridorView.area = "overview";
  }
  if (corridorRun && activeCorridorScenario.theaters) {
    corridorView.theater = Object.keys(activeCorridorScenario.theaters).find((id) =>
      activeCorridorScenario.theaters[id].regions.includes(corridorRun.side));
  }
  const challenge = corridorChallengeForRun(corridorRun);
  const offer = challenge?.bookingOffer && activeCorridorScenario.id === corridorChallengeScenario(challenge)
    && corridorYear(corridorRun) === challenge.year ? {...challenge.bookingOffer} : null;
  const reviewBooking = offer && !(challenge.expansion && corridorRun.draft.joint);
  const tab = corridorGuideAvailable() ? "guide" : activeCorridorChallenge() ? "challenge" : offer ? "booking"
    : corridorRun && corridorFinished(corridorRun, activeCorridorScenario) ? "report" : "plan";
  Object.assign(corridorView, {tab, welcome: welcome && !corridorRun, pickedRegion: null,
    selection: null, offer, year: null, guideRoutes: false, notice: result.reason ?? null, durable: result.durable ?? true,
    cooperationMode: reviewBooking ? "bookings" : "projects", jointOffer: null, planner: null, marketYear: null, contractImpact: null,
    routeReview: null, capacityReview: null, budget: null,
    goal: corridorRun && activeCorridorScenario.branchSaves ? loadCorridorGoalFocus() : null});
  rememberCorridorResume(activeCorridorScenario.id, corridorRun?.side ?? "", corridorRun?.branch?.id ?? "", corridorView.welcome);
}

async function initialiseCorridor(scenario, side, {create = false, welcome = false, branchId = null} = {}) {
  const sides = Object.keys(scenario.regions);
  const selected = sides.includes(side) ? side : null;
  const slots = selected ? [selected] : sides;
  const branch = selected && scenario.branchSaves && branchId ? branchId : null;
  const slotChallenge = create && corridorChallengeBySlot(branch, selected);
  const challenge = slotChallenge && corridorChallengeScenario(slotChallenge) === scenario.id ? slotChallenge : null;
  const read = challenge ? [await readOrCreateCorridorChallenge(scenario, challenge)]
    : await Promise.all(slots.map((id) => readCorridorSlot(id, create && selected === id, scenario, undefined, branch)));
  let result = selected ? read[0] : {};
  if (branch && !result.game && !create) result = {...await readCorridorSlot(selected, false, scenario), reason: "missing-save"};
  if (activeCorridorScenario !== scenario) {
    corridorView.area = "overview";
    corridorView.theater = scenario.openingTheater ?? null;
    corridorView.statMap = null;
    if (["components", "power"].includes(corridorView.layer)) corridorView.layer = "flow";
  }
  activeCorridorScenario = scenario;
  corridorSaves.clear();
  for (const {game} of read) if (game && !game.branch) corridorSaves.set(game.side, game);
  activateCorridor(result, {welcome});
  if (atlasPlaytest && result.durable && result.game) {
    const action = create && !challenge && result.write ? "new-game" : "resume";
    await atlasPlaytest.observe(action, result.game, scenario.id);
  }
}

async function useCorridorStorage(operation) {
  if (corridorBusy) return null;
  corridorBusy = true;
  try {
    return await operation();
  } catch {
    return {reason: "save-error"};
  } finally {
    corridorBusy = false;
  }
}

function corridorCameraBounds() {
  return activeCorridorScenario.focusAreas?.[corridorView.area]?.bounds ?? activeCorridorScenario.bounds;
}

function corridorPickerActive() {
  return !corridorRun && !corridorView.welcome && Boolean(activeCorridorScenario?.theaterMarkers);
}

function focusCorridor(animate = true, bounds) {
  if (!ready || state.mode !== "corridor" || !activeCorridorScenario) return;
  engine.fitBounds(bounds ?? corridorCameraBounds(), {padding: padding(), bearing: engine.map.getBearing(),
    maxZoom: activeCorridorScenario.maxZoom, duration: animate ? duration(650) : 0, linear: true});
}

function focusCorridorPath(points) {
  const x = points.map(([lng]) => lng);
  const y = points.map(([, lat]) => lat);
  focusCorridor(true, [[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]]);
}

function corridorViewedReport() {
  return corridorRun.history[corridorVisibleYear() - 1] ?? corridorResolve(corridorRun, activeCorridorScenario);
}

function openCorridorGuideRoutes(year = null, route = null, focusMap = true) {
  if (corridorBusy || corridorView.tab !== "guide" || !corridorGuideAvailable()) return;
  if (year !== null && !corridorRun.history[year - 1]) return;
  const routes = activeCorridorScenario.routes;
  if (route && !Object.hasOwn(routes, route)) return;
  Object.assign(corridorView, {guideRoutes: true, year, selection: route ? {type: "corridor-route", id: route} : null});
  if (corridorView.layer === "geography") corridorView.layer = "flow";
  state.open = true;
  renderCorridor();
  const control = route ? $(`.guide-route-choice[data-corridor-id="${CSS.escape(route)}"]`) : $("#corridor-guide-heading");
  control?.focus({preventScroll: true});
  if (focusMap) {
    if (route) focusCorridorPath(corridorGeometry(routes[route]));
    else focusCorridor();
  }
}

function corridorFacilityScene(id) {
  return activeCorridorScenario?.id === mainCorridorScenarioId && activeCorridorScenario.nodes[id]?.point &&
    Boolean(corridorFacilityCatalog(activeCorridorScenario, id));
}

function selectCorridorPlace({type, id}, focus = false) {
  if (state.mode !== "corridor") return;
  if (corridorPickerActive()) {
    if (corridorView.opening) {
      corridorOpeningMapClick(type, id);
    } else if (type === "corridor-theater") corridorPickArea(id);
    else if (type === "corridor-region" && Object.hasOwn(activeCorridorScenario.regions, id)) {
      const [theater] = Object.entries(activeCorridorScenario.theaters).find(([, area]) => area.regions.includes(id));
      corridorPickArea(theater, id);
    }
    return;
  }
  if (!corridorRun) return;
  if (type === "corridor-worksite") {
    const selected = corridorView.selection;
    if (corridorView.tab !== "network" || selected?.type !== "corridor-node" || !corridorFacilityScene(selected.id)) return;
    const plots = corridorFacilityWorksites(activeCorridorScenario, corridorRun, corridorViewedReport(), selected.id);
    if (!plots.some(({key}) => key === id)) return;
    corridorView.selection = {...selected, plot: id};
    renderCorridor();
    const choice = $("#corridor-worksite-heading") ?? $(".corridor-node-projects [data-corridor-action='order']:not(:disabled)");
    choice?.scrollIntoView({block: "nearest"});
    choice?.focus({preventScroll: true});
    if (focus) focusCorridorFacility(selected.id);
    return;
  }
  if (type === "corridor-segment") {
    if (!corridorRegionalOverviewEnabled()) return;
    const report = corridorViewedReport();
    const segment = corridorRegionalTraffic(activeCorridorScenario, report).find((item) => item.id === id);
    if (!segment) return;
    Object.assign(corridorView, {tab: "network", selection: {type, id}, notice: null});
    state.open = true;
    renderCorridor();
    const heading = $("#corridor-segment-heading");
    if (matchMedia("(max-width: 650px)").matches) heading?.scrollIntoView({block: "start"});
    heading?.focus({preventScroll: true});
    if (focus) focusCorridorPath(segment.coordinates);
    return;
  }
  const isNode = type === "corridor-node";
  const power = !isNode && activeCorridorScenario.power?.links[corridorPowerLinkKey(id)];
  const item = power || (isNode ? activeCorridorScenario.nodes : corridorRoutes(activeCorridorScenario))[id];
  if (!item?.label) return;
  const year = corridorVisibleYear();
  if (!power && (isNode ? !corridorNodeOpen(activeCorridorScenario, id, year) : !corridorRouteOpen(activeCorridorScenario, item, year))) return;
  if (corridorView.tab === "guide" && corridorGuideAvailable()) {
    const routes = isNode ? Object.entries(activeCorridorScenario.routes).filter(([, route]) => route.path.some((edge) => {
      const {from, to} = activeCorridorScenario.edges[edge];
      return from === id || to === id;
    })) : [[id, item]];
    openCorridorGuideRoutes(corridorView.year, routes.length === 1 ? routes[0][0] : null, focus);
    return;
  }
  const comparing = corridorView.tab === "planner";
  const explainingOpening = corridorView.tab === "report" && corridorView.layer === "opening-impact";
  const explainingCapacity = corridorView.tab === "capacity-impact";
  const budgeting = corridorView.tab === "budget";
  const replaying = corridorView.tab === "replay";
  const challenging = corridorView.tab === "challenge";
  if (replaying) stopCorridorReplay();
  else if (!comparing && !challenging && !explainingOpening && !explainingCapacity && !budgeting) corridorView.tab = power ? "power" : "network";
  if (power) corridorView.layer = "power";
  else if (focus && !isNode && !comparing && ["geography", "components", "power"].includes(corridorView.layer)) corridorView.layer = "flow";
  corridorView.selection = {type, id};
  corridorView.notice = null;
  state.open = true;
  renderCorridor({keepScroll: comparing || replaying || challenging || explainingOpening || explainingCapacity || budgeting});
  if (isNode && corridorView.tab === "network" && corridorFacilityScene(id) && matchMedia("(max-width: 650px)").matches) {
    $("#corridor-facility-heading")?.scrollIntoView({block: "start"});
  }
  if (comparing) $(".corridor-planning-place")?.scrollIntoView({block: "nearest"});
  if (replaying && focus) {
    const selected = $(".corridor-compare-place h3");
    selected?.scrollIntoView({block: "nearest"});
    selected?.focus({preventScroll: true});
  }
  if (challenging && focus) {
    const details = $(".corridor-challenge-detail");
    details?.scrollIntoView({block: "nearest"});
    details?.focus({preventScroll: true});
  }
  if (explainingOpening && focus && !isNode) {
    $(`.corridor-opening-routes [data-corridor-id="${CSS.escape(id)}"]`)?.focus({preventScroll: true});
  }
  if (explainingCapacity && !isNode) {
    const selected = $(`.corridor-event-impact [data-corridor-id="${CSS.escape(id)}"]`);
    selected?.scrollIntoView({block: "nearest"});
    selected?.focus({preventScroll: true});
  }
  if (budgeting && focus) {
    const details = $("#corridor-budget-place");
    details?.scrollIntoView({block: "nearest"});
    details?.focus({preventScroll: true});
  }
  if (ready && focus) {
    if (isNode) engine.map.easeTo({center: item.point, padding: padding(), duration: duration(420)});
    else {
      const pointFor = (side) => activeCorridorScenario.nodes[activeCorridorScenario.power.grids[side].node].point;
      const points = power ? [pointFor(power.from), ...(power.via ?? []), pointFor(power.to)] : corridorGeometry(item);
      focusCorridorPath(points);
    }
  }
}

function focusCorridorFacility(id, animate = true) {
  const node = activeCorridorScenario.nodes[id];
  if (!node || !(atlasSurfaceByNode.has(id) || corridorFacilityScene(id)) ||
      !corridorNodeOpen(activeCorridorScenario, id, corridorVisibleYear())) return;
  if (corridorView.tab !== "network" || corridorView.selection?.type !== "corridor-node" || corridorView.selection.id !== id) {
    selectCorridorPlace({type: "corridor-node", id});
  }
  if (ready) engine.map.easeTo({center: node.point, zoom: 10.8, padding: padding(), duration: animate ? duration(700) : 0});
}

function corridorCurrentRoute(id) {
  if (!corridorRun || corridorFinished(corridorRun, activeCorridorScenario)) return null;
  const route = corridorRoutes(activeCorridorScenario)[id];
  return route?.label && corridorRouteOpen(activeCorridorScenario, route, corridorYear(corridorRun)) ? route : null;
}

function openCurrentCorridorRoute(id) {
  if (!corridorCurrentRoute(id)) return;
  if (corridorView.tab === "report" && corridorView.layer === "opening-impact") {
    corridorView.routeReview = {id, year: corridorView.year};
    corridorView.layer = "flow";
  }
  corridorView.year = null;
  selectCorridorPlace({type: "corridor-route", id}, true);
  $("#corridor-route-heading")?.focus({preventScroll: true});
}

function returnToOpeningRoute() {
  const review = corridorView.routeReview;
  if (!review || corridorView.selection?.type !== "corridor-route" || corridorView.selection.id !== review.id ||
      !corridorSettledOpeningImpact(corridorRun?.history[review.year - 1])) return;
  Object.assign(corridorView, {tab: "report", year: review.year, layer: "opening-impact", routeReview: null});
  renderCorridor();
  const heading = $("#corridor-opening-impact-heading");
  heading?.scrollIntoView({block: "start"});
  heading?.focus({preventScroll: true});
}

function corridorCatalog() {
  if (!activeCorridorScenario) return [];
  if (corridorPickerActive()) return Object.entries(activeCorridorScenario.regions).map(([id, region]) => {
    const names = region.chooserLabel ?? region.label;
    return {id, type: "corridor-region", name: names[0], en: names[1], group: ["经营地区", "Starting region"]};
  });
  const year = corridorVisibleYear();
  return [...Object.entries(activeCorridorScenario.nodes).filter(([id, item]) => item.point && corridorNodeOpen(activeCorridorScenario, id, year))
    .map(([id, item]) => ({id, type: "corridor-node", name: item.label[0], en: item.label[1], group: ["设施", "Facility"]})),
  ...Object.entries(corridorRoutes(activeCorridorScenario)).filter(([, item]) => corridorRouteOpen(activeCorridorScenario, item, year))
    .map(([id, item]) => ({id, type: "corridor-route", name: item.label[0], en: item.label[1], group: ["路线", "Route"]}))];
}

const corridorEdgeWaypoints = (edge, id) => detailIndex.kazakhstanRail?.legs[id] ?? edge.via ?? [];

function corridorGeometry(route) {
  const points = route.path.flatMap((id) => {
    const edge = activeCorridorScenario.edges[id];
    const from = activeCorridorScenario.nodes[edge.from].point;
    return [...(from ? [from] : []), ...corridorEdgeWaypoints(edge, id)];
  });
  const destination = activeCorridorScenario.nodes[activeCorridorScenario.edges[route.path.at(-1)].to].point;
  if (destination) points.push(destination);
  return points;
}

function corridorRegionalOverviewEnabled(layer = corridorView.layer, preview = false) {
  return activeCorridorScenario?.id === mainCorridorScenarioId && layer === "flow" && !preview &&
    !["challenge", "contract-impact", "planner", "replay", "budget"].includes(corridorView.tab);
}

function syncCorridorMapScaleLabel() {
  const option = $("#corridor-layer option[data-regional-flow]");
  if (!option) return;
  const label = $("#map .atlas-renderer--active[data-corridor-overview]")
    ? tr("跨区货流", "Regional freight") : tr("回合货流", "Freight flows");
  if (option.textContent !== label) option.textContent = label;
}

function corridorMapState(report, {preview = false, layer = corridorView.layer} = {}) {
  const {selection} = corridorView;
  const {nodes, projects, freight, theaters, power} = activeCorridorScenario;
  const jointProjects = report?.cooperation?.jointProjects ?? [];
  const flow = report?.flow;
  const rows = flow && corridorFlowRoutes(flow);
  const year = report?.year ?? corridorVisibleYear();
  const showPower = layer === "power" && power;
  const lines = showPower ? corridorPowerLines(report) : [];
  const contextLines = [];
  const focusedTraffic = activeCorridorScenario.theaterMarkers && flow && !preview && layer === "flow";
  const bounds = activeCorridorScenario.focusAreas?.[corridorView.area]?.bounds;
  const near = (id) => {
    const node = nodes[id];
    if (!node.point) return false;
    if (!bounds) return node.owner === corridorRun.side;
    const [x, y] = node.point;
    return x >= bounds[0][0] && x <= bounds[1][0] && y >= bounds[0][1] && y <= bounds[1][1];
  };
  if (!showPower && layer !== "geography") for (const [id, route] of Object.entries(corridorRoutes(activeCorridorScenario))) {
    if (!corridorRouteOpen(activeCorridorScenario, route, year)) continue;
    const component = Boolean(freight?.[route.cargo]?.buyer);
    if (layer === "components" && !component) continue;
    const row = rows?.[id];
    const selected = selection?.type === "corridor-route" && selection.id === id;
    const planned = activeCorridorScenario.cooperation?.connections && corridorConnectionForRoute(id, jointProjects, year)?.planned;
    if (planned && !selected && !preview) continue;
    if (theaters && !preview && component && layer !== "components" && !selected && !row?.lots) continue;
    const hasLoad = layer === "load" && row;
    const limits = row?.limits ?? [];
    const hot = hasLoad && limits.some((limit) => flow.limits[limit] === 0 || flow.used[limit] === flow.limits[limit]);
    const width = 2.2 + Math.min(hasLoad ? (row.lots / Math.max(row.capacity, 1)) * 5 : (row?.lots ?? 0) * 0.61, 8);
    const color = planned ? "#efd59b" : hot ? "#f5a183" : route.color;
    const context = focusedTraffic && !selected && !route.path.some((edge) => {
      const {from, to} = activeCorridorScenario.edges[edge];
      return near(from) || near(to);
    });
    (context ? contextLines : lines).push(line(corridorGeometry(route), {id, name: localized(route.label), color,
      width: context ? 1 + Math.min((row?.lots ?? 0) * .15, 2) : width + (selected ? 2.8 : 0),
      opacity: context ? row?.lots ? .44 : .25 : selected || (row?.lots ?? 0) > 0 ? .98 : .65,
      ...(planned ? {planned: true} : {})}));
  }
  if (selection?.type === "corridor-route") {
    const index = lines.findIndex(({properties}) => properties.id === selection.id);
    if (index >= 0) lines.push(...lines.splice(index, 1));
  }
  const gridNames = showPower ? Object.fromEntries(Object.entries(power.grids).map(([id, grid]) =>
    [grid.node, activeCorridorScenario.regions[id].label])) : null;
  const pins = Object.entries(nodes).filter(([id, node]) => node.point && (!showPower || gridNames[id])
    && corridorNodeOpen(activeCorridorScenario, id, year)).map(([id, node]) => {
    const orders = (preview ? report?.projects : corridorRun?.projects)?.filter((p) =>
      projects[p.id].node === id && p.year <= (report?.year ?? 0)) ?? [];
    const jointOpenings = jointProjects.filter((order) => activeCorridorScenario.cooperation.projects[order.id].node === id)
      .map((order) => corridorJointOpening(activeCorridorScenario, order));
    const grid = showPower && flow?.power.grids[node.owner];
    return {id, ...node, local: node.owner === corridorRun?.side, ...(showPower ? {minZoom: 0, overviewLabel: gridNames[id]} : {}),
      building: orders.some((p) => corridorProjectYear(activeCorridorScenario, p) > year)
        || jointOpenings.some((opens) => opens > year)
        || Boolean(!preview && corridorRun?.draft.project && report?.year === corridorYear(corridorRun) && projects[corridorRun.draft.project].node === id),
      live: orders.some((p) => corridorProjectYear(activeCorridorScenario, p) <= year) || jointOpenings.some((opens) => opens <= year),
      bottleneck: Boolean(grid ? grid.essential < grid.essentialDemand || grid.industry < grid.industryDemand
        : layer === "load" && flow && flow.used[node.limit] === flow.limits[node.limit]),
    };
  });
  const detailed = [...contextLines, ...lines];
  let overviewLines;
  if (report && corridorRegionalOverviewEnabled(layer, preview)) {
    const regional = corridorRegionalMap(report, selection);
    if (selection?.type === "corridor-route") {
      const route = detailed.find(({properties}) => properties.id === selection.id);
      if (route) regional.push(route);
    } else if (selection?.type === "corridor-segment") {
      const segment = regional.find(({properties}) => properties.id === selection.id);
      if (segment) detailed.push(segment);
    }
    overviewLines = collection(regional);
  }
  const facility = selection?.type === "corridor-node" && corridorView.tab === "network" && !preview &&
    report && corridorFacilityScene(selection.id) ? selection.id : null;
  const plots = facility ? corridorFacilityWorksites(activeCorridorScenario, corridorRun, report, facility) : [];
  const worksites = plots.length ? corridorWorksiteMap(plots, nodes[facility], selection.plot) : undefined;
  return {scenarioId: activeCorridorScenario.id, pins, regions: Object.keys(activeCorridorScenario.regions),
    lines: collection(detailed), overviewLines, worksites,
    declutter: Boolean(activeCorridorScenario.theaterMarkers),
    selected: selection?.type === "corridor-node" ? selection.id : null};
}

function corridorSettledOpeningImpact(report) {
  return report && activeCorridorScenario.id === mainCorridorScenarioId ? corridorOpeningImpacts.get(report) : null;
}

function corridorMapChangeLines(lines, deltaById) {
  const selected = corridorView.selection?.id;
  return collection(lines.features.map((feature) => {
    const {properties} = feature;
    const delta = deltaById.get(properties.id) ?? 0;
    const color = delta > 0 ? corridorMapChangeColors.up : delta < 0 ? corridorMapChangeColors.down : corridorMapChangeColors.same;
    const focused = selected === properties.id;
    return {...feature, properties: {...properties, delta, color, name: delta ? `${properties.name} · ${signedIndex(delta)}` : properties.name,
      width: 2 + Math.min(Math.abs(delta) * 1.15, 6) + (focused ? 3 : 0), opacity: delta || focused ? .98 : .25}};
  }).sort((a, b) => Number(a.properties.delta < 0) - Number(b.properties.delta < 0) ||
    Number(a.properties.id === selected) - Number(b.properties.id === selected) || Math.abs(a.properties.delta) - Math.abs(b.properties.delta)));
}

function renderCorridorLegend(planning, replayComparison, openingImpact, capacityReport) {
  if (corridorPickerActive()) {
    renderCorridorPickerLegend();
    return;
  }
  const {focusAreas: areas, industry, freight, formats, theaters, bridgeColor, hubLabel, power} = activeCorridorScenario;
  const layers = capacityReport ? {"capacity-impact": ["运力调整影响", "Capacity impact"], flow: ["本年货流", "This year’s freight"]}
    : {...corridorLayers, ...(industry ? {components: ["部件货流", "Components"]} : {}),
      ...(power ? {power: ["供电与互济", "Power exchange"]} : {})};
  if (!capacityReport && industry?.materials) layers.components = ["原料与部件", "Materials & components"];
  if (openingImpact) layers["opening-impact"] = ["工程投运影响", "Opening impact"];
  const layer = planning || replayComparison ? "flow" : corridorView.layer;
  const regional = corridorRegionalOverviewEnabled(layer, Boolean(planning || replayComparison));
  const showPower = power && (layer === "power" || (planning && corridorPlanningViewsPower(planning)));
  const focus = areas ? `<select id="corridor-focus" aria-label="${tr("地图范围", "Map area")}">
      <option value="overview" ${corridorView.area === "overview" ? "selected" : ""}>${tr("联运全线", "Full route")}</option>
      ${Object.entries(areas).map(([id, area]) => `<option value="${id}" ${id === corridorView.area ? "selected" : ""}>${localized(area.label)}</option>`).join("")}</select>` : "";
  const layerControl = replayComparison ? corridorReplayComparisonLayers(replayComparison) : planning ? `<select id="corridor-plan-map" aria-label="${tr("对比地图图层", "Comparison map layer")}">
      ${[["delta", tr("差值 B − A", "Change B − A")], ["a", tr("方案 A", "Plan A")], ["b", tr("方案 B", "Plan B")]]
        .map(([id, label]) => `<option value="${id}" ${id === corridorView.planner.map ? "selected" : ""}>${label}</option>`).join("")}</select>`
    : `<label for="corridor-layer" class="visually-hidden">${tr("走廊图层", "Corridor layer")}</label>
    <select id="corridor-layer">${Object.entries(layers).map(([id, label]) =>
      `<option value="${id}" ${id === "flow" && regional ? "data-regional-flow" : ""} ${id === layer ? "selected" : ""}>${localized(label)}</option>`).join("")}</select>`;
  $("#corridor-layers").innerHTML = layerControl + focus;
  const allRoutes = Object.entries(corridorRoutes(activeCorridorScenario));
  const formatLegend = ({color, label, dashed}) => `<span class="legend-row corridor-legend-route">
    <i ${dashed ? 'class="corridor-legend-dashed"' : ""} style="--route-color:${color}"></i>${localized(label)}</span>`;
  if (replayComparison?.map === "delta" && replayComparison.frame) {
    $("#legend").innerHTML = corridorReplayComparisonLegend(formatLegend);
    return;
  }
  if ((planning && corridorView.planner.map === "delta") || ["opening-impact", "capacity-impact"].includes(layer)) {
    const labels = layer === "opening-impact"
      ? {up: ["投运后多运", "More after opening"], down: ["投运后少运 · 虚线", "Less after opening · dashed"], same: ["货量相同", "Equal freight"]}
      : layer === "capacity-impact" ? {up: ["调整后多运", "More after adjustment"], down: ["调整后少运 · 虚线", "Less after adjustment · dashed"], same: ["货量相同", "Equal freight"]}
      : showPower ? {up: ["B 输电更多", "More power in B"], down: ["B 输电更少 · 虚线", "Less power in B · dashed"], same: ["用量相同", "Equal use"]}
        : {up: ["B 多运", "More in B"], down: ["B 少运 · 虚线", "Less in B · dashed"], same: ["货量相同", "Equal freight"]};
    $("#legend").innerHTML = `<div class="legend-title">${layer === "opening-impact" ? tr("工程投运影响", "Opening impact")
      : layer === "capacity-impact" ? tr("运力变动与分流", "Capacity changes and rerouting")
      : showPower ? tr("电力互济差值", "Power exchange change") : tr("模拟货流差值", "Simulated freight change")}</div><div class="legend-list">
      ${Object.entries(corridorMapChangeColors).map(([id, color]) => formatLegend({color, label: labels[id], dashed: id === "down"})).join("")}
      </div>`;
    return;
  }
  if (showPower) {
    $("#legend").innerHTML = `<div class="legend-title">${tr("模拟电力互济", "Simulated power exchange")}</div><div class="legend-list">
      ${formatLegend({color: "#f1cf79", label: ["互济通道", "Exchange link"]})}
      ${formatLegend({color: "#ffa987", label: ["额度用尽", "At limit"]})}</div>`;
    return;
  }
  const routes = formats ? Object.values(formats).map(formatLegend).join("")
    : theaters ? layer === "components" ? "" : [...Object.values(theaters), {color: bridgeColor, label: hubLabel}]
      .map(formatLegend).join("")
    : freight ? Object.entries(freight).filter(([, cargo]) => !cargo.buyer && layer !== "components").map(([id, cargo]) => {
    const [, route] = allRoutes.find(([, entry]) => entry.cargo === id);
    return formatLegend({color: route.color, label: cargo.label});
  }).join("") : allRoutes.map(([id, route]) =>
    `<button type="button" class="legend-row corridor-legend-route" data-corridor-action="route" data-corridor-id="${id}"><i style="--route-color:${route.color}"></i>${localized(route.label)}</button>`).join("");
  const title = replayComparison ? (replayComparison.frame && replayComparison.map === "b" ? tr("对照局 B · 货流", "Save B · Freight")
    : tr("当前局 A · 货流", "Save A · Freight"))
    : planning ? tr(`方案 ${corridorView.planner.map.toUpperCase()} · 模拟货流`, `Plan ${corridorView.planner.map.toUpperCase()} · Freight`)
      : tr("模拟货运路线", "Simulated routes");
  const routeLegend = `<div class="legend-title">${title}</div><div class="legend-list">
    ${routes}${industry ? formatLegend(industry) : ""}${industry?.materials && layer === "components" ? formatLegend(industry.materials) : ""}
    ${!planning && layer === "flow" && activeCorridorScenario.theaterMarkers ? `<small class="legend-row">${tr("淡线表示其他通道", "Muted lines show other routes")}</small>` : ""}
    ${layer === "load" ? `<div class="legend-row"><span class="corridor-alert">!</span>${tr("达上限或停运", "Full or unavailable")}</div>` : ""}
    </div>`;
  $("#legend").innerHTML = regional ? `<div class="corridor-detailed-legend">${routeLegend}</div>
    <div class="corridor-regional-legend"><div class="legend-title">${tr("跨区货流 · 模拟", "Regional freight · Simulation")}</div>
      <div class="legend-list">${formatLegend({color: corridorRegionalColor, label: ["线越粗，货量越大", "Thicker lines carry more freight"]})}
        <small>${tr("点运输段查看双向货量和组成线路。", "Select a segment to see both directions and its routes.")}</small></div>
    </div>` : routeLegend;
}

function corridorStatOverlayLabel(overlay) {
  const metrics = overlay.regional ? atlasRegionalMetrics : atlasStatMetrics;
  return `${localized(metrics[overlay.metric].name)} · ${overlay.year}`;
}

function renderCorridorStatControl() {
  if (!corridorRun && !corridorPickerActive()) return;
  const label = tr("现实数据", "Real data");
  const overlay = corridorView.statMap;
  const title = overlay ? corridorStatOverlayLabel(overlay) : label;
  $("#corridor-layers").insertAdjacentHTML("beforeend",
    `<button id="corridor-real-data" type="button" class="secondary" aria-haspopup="dialog"
      data-corridor-action="real-data" ${overlay ? "data-visible" : ""} title="${escape(title)}">${label}</button>`);
  if (!overlay) return;
  const {metric, year} = overlay;
  $("#legend").insertAdjacentHTML("beforeend", `<div class="corridor-stat-legend" data-corridor-stat-legend>
    <div class="legend-title">${title}</div>
    ${overlay.regional ? atlasRegionalLegend(metric, {controls: false, heading: false})
      : atlasStatLegend(metric, year, state.statistics.status, {controls: false})}</div>`);
}

function corridorChooser() {
  const {regions, theaters, title} = activeCorridorScenario;
  const campaigns = `${corridorEntryButtons(activeCorridorScenario.id, true)}
    <button type="button" class="secondary" data-corridor-action="single">${tr("单区开局", "Single-region campaigns")}</button>`;
  if (corridorPickerActive()) return corridorPickerPanel(campaigns);
  const group = theaters?.[corridorView.theater];
  const tabs = theaters ? `<div class="corridor-theaters" role="group" aria-label="${tr("开局范围", "Starting area")}">
    ${Object.entries(theaters).map(([id, area]) =>
      `<button class="secondary" type="button" data-corridor-action="theater" data-corridor-id="${id}"
        aria-pressed="${id === corridorView.theater}">${localized(area.label)}</button>`).join("")}</div>` : "";
  const sides = (group?.regions ?? Object.keys(regions)).map((id) => {
    const region = regions[id];
    const saved = corridorSaves.get(id);
    const entry = saved ? corridorFinished(saved, activeCorridorScenario) ? tr("查看结局", "Result") : tr(`继续 ${corridorYearLabel(corridorYear(saved))}`, `Resume ${corridorYearLabel(corridorYear(saved))}`)
      : tr("开始", "Start");
    return `<button type="button" class="start-option" data-corridor-action="start" data-corridor-side="${id}">
      <span><strong>${localized(region.chooserLabel ?? region.label)}</strong><small>${localized(region.intro)}</small></span><span class="start-action">${entry}</span></button>`;
  }).join("");
  const span = activeCorridorScenario.calendarStart ? `${activeCorridorScenario.calendarStart}–${corridorCalendarYear(activeCorridorScenario.years)}` : null;
  return `<h2 id="corridor-start-heading" tabindex="-1">${localized(title)}</h2>
    <p class="subhead">${span ? tr(`${span} 年 · 选择一个地区经营`, `${span} · Choose a region to manage`)
      : tr(`选择一个地区经营 · ${corridorRegionCount()} 地同步结算 ${activeCorridorScenario.years} 年`,
        `Manage one region · ${corridorRegionCount()} regions settle together for ${activeCorridorScenario.years} years`)}</p>
    ${tabs}<div class="start-list">${sides}</div>
    <div class="inline-actions">${campaigns}</div>`;
}

function corridorPlanCard(id, compact = false) {
  const {projects, nodes} = activeCorridorScenario;
  const plan = projects[id];
  const node = nodes[plan.node];
  const ordered = corridorRun.projects.find((p) => p.id === id);
  const staged = corridorRun.draft.project === id;
  const year = corridorYear(corridorRun);
  const due = corridorProjectYear(activeCorridorScenario, ordered ?? {id, year});
  const opening = tr(`${corridorYearLabel(due)}投运`, `Opens in ${corridorYearLabel(due)}`);
  const reason = corridorProjectReason(corridorRun, corridorRun.side, id, activeCorridorScenario);
  if (compact) {
    return `<button class="start-option ${staged ? "corridor-staged" : ""}" type="button"
      data-corridor-action="${staged ? "cancel" : "order"}" data-corridor-id="${id}" ${!staged && reason ? "disabled" : ""}>
      <span><strong>${localized(plan.label)}</strong>
      <small>${opening} · ${localized(plan.detail)}</small></span>
      <span class="start-action">${staged ? tr("撤回", "Cancel") : budgetPoints(plan.cost)}</span></button>`;
  }
  let action = "";
  if (staged) action = `<button class="secondary" type="button" data-corridor-action="cancel" data-corridor-id="${id}">${tr("撤回投资", "Cancel investment")}</button>`;
  else if (!ordered && !corridorFinished(corridorRun, activeCorridorScenario) && node.owner === corridorRun.side) {
    action = `<button class="primary" type="button" data-corridor-action="order" data-corridor-id="${id}"
      aria-label="${escape(tr(`安排${localized(plan.label)}`, `Schedule ${localized(plan.label)}`))}" ${reason ? "disabled" : ""}>${tr("安排建设", "Schedule")}</button>`;
  }
  const status = ordered ? due <= corridorRun.completedYears ? tr("已投运", "Operating") : tr("在建", "In construction") + " · " + opening
    : staged ? tr("已安排", "Scheduled") + " · " + opening
    : reason && node.owner === corridorRun.side ? corridorReasonText(reason) : opening;
  return `<article class="project-card corridor-project ${staged ? "corridor-staged" : ""}">
      <header><h3>${localized(plan.label)}</h3><span>${budgetPoints(plan.cost)}</span></header>
      <p>${localized(plan.detail)}</p>
      <small>${localized(node.label)} · ${tr(`维护 ${plan.upkeep} 点／年`, `${plan.upkeep} pts yearly upkeep`)}</small>
      <div class="project-actions">${action}<span class="project-status">${escape(status)}</span></div></article>`;
}

function corridorFollowupOrder() {
  if (!corridorRun || activeCorridorScenario.id !== mainCorridorScenarioId || corridorFinished(corridorRun, activeCorridorScenario)) return null;
  const year = corridorYear(corridorRun);
  const first = corridorRun.projects.find(({owner, year: started}) => owner === corridorRun.side && started === year - 1);
  const order = (project, when) => project && corridorRun.commands.findLast((command) =>
    command.type === "order" && command.project === project && command.year === when);
  const draft = order(corridorRun.draft.project, year);
  if (draft?.followup) return draft;
  const previous = order(first?.id, year - 1);
  return previous?.followup ? previous : null;
}

function corridorFollowupCard() {
  const order = corridorFollowupOrder();
  if (!order) return "";
  const {followup, year} = order;
  const next = year + 1;
  const current = next === corridorYear(corridorRun);
  const placed = corridorRun.draft.project === followup;
  const project = activeCorridorScenario.projects[followup];
  const opening = corridorProjectYear(activeCorridorScenario, {id: followup, year: next});
  const reason = current && !placed ? corridorProjectReason(corridorRun, corridorRun.side, followup, activeCorridorScenario) : null;
  const status = placed ? tr("本年已安排第二项", "Second project scheduled") : current
    ? reason ? corridorReasonText(reason) : tr("本年可确认第二项", "Confirm the second project this year")
    : tr(`首项已安排。${corridorYearLabel(next)}确认第二项。`, `First project scheduled. Confirm the second in ${corridorYearLabel(next)}.`);
  return `<section class="corridor-explanation" data-plan-followup="${followup}" data-plan-year="${next}">
    <h3 id="corridor-followup-heading" tabindex="-1">${localized(project.label)}</h3>
    <p class="fine">${escape(status)} · ${budgetPoints(project.cost)} · ${tr(`${corridorYearLabel(opening)}投运`, `Opens in ${corridorYearLabel(opening)}`)}</p>
    ${current && !placed && !reason ? `<button type="button" class="primary" data-corridor-action="followup-order"
      data-corridor-id="${followup}">${tr("安排第二项工程", "Schedule second project")}</button>` : ""}</section>`;
}

function corridorPlanPanel(report) {
  const region = activeCorridorScenario.regions[corridorRun.side];
  const year = corridorYear(corridorRun);
  const paths = activeCorridorScenario.developmentPaths?.[corridorRun.side];
  const campaignOpening = year === 1 && activeCorridorScenario.id === mainCorridorScenarioId;
  const pathProjects = paths?.flatMap(({projects}) => projects) ?? [];
  const ids = Object.keys(activeCorridorScenario.projects).filter((id) => corridorOwner(activeCorridorScenario, id) === corridorRun.side
    && activeCorridorScenario.projects[id].available <= year && !pathProjects.includes(id));
  if (year === 1) {
    const priority = new Map(region.first.map((id, index) => [id, index]));
    ids.sort((a, b) => (priority.get(a) ?? priority.size) - (priority.get(b) ?? priority.size));
  }
  const invitation = activeCorridorScenario.cooperation?.regionalOffers ? corridorInvitationNotice(report) : "";
  const news = invitation || (activeCorridorScenario.cooperation?.regionalReview ? corridorRegionalNotice(report) : "");
  const development = paths ? corridorDevelopmentPanel(paths, campaignOpening) : "";
  return `<section class="${year === 1 ? "corridor-opening" : ""}">
    ${campaignOpening ? development : ""}
    ${corridorFollowupCard()}
    ${corridorBudgetBrief(report, true)}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorEventImpactNotice(report) : ""}
    ${activeCorridorScenario.cooperation?.connections ? corridorConnectionNotice(report) : ""}
    ${corridorView.goal ? corridorGoalOverview() : ""}
    ${report.event.market ? corridorMarketBrief(report) : ""}
    ${activeCorridorScenario.contractMarkets ? corridorContractBrief(report) : ""}
    ${campaignOpening ? "" : development}
    ${paths ? news : ""}
    <div class="section-bar corridor-plan-title"><h2>${paths ? tr("其他投资", "Other investments")
      : year === 1 ? tr("首项投资", "First investment") : tr("安排投资", "Plan investment")}</h2>
      ${year <= activeCorridorScenario.years ? `<button class="secondary" type="button" data-corridor-action="open-planner">${activeCorridorScenario.dispatch
        ? tr("对比方案", "Compare plans") : tr("对比投资", "Compare investments")}</button>` : ""}</div>
    <p class="subhead">${localized(region.intro)}</p>
    ${paths ? "" : news}
    ${corridorFlowSummary(report, report.year > corridorRun.completedYears)}
    <div class="project-list corridor-projects">${ids.map((id) => corridorPlanCard(id, year === 1)).join("")}</div>
    ${report.flow.manufacturing ? corridorIndustryPlan(report) : ""}
    ${report.flow.stock ? corridorStockPlanCard(report) : ""}
    ${report.flow.power ? corridorPowerPlanCard(report) : ""}
    ${corridorMilestones(report.year)}</section>`;
}

function corridorFlowSummary(report, forecast) {
  const {flow} = report;
  const scenario = activeCorridorScenario;
  if (scenario.formats) {
    const network = corridorFormatTotals(scenario, flow);
    const local = corridorFormatTotals(scenario, flow, corridorRun.side);
    return `<div class="corridor-summary">${Object.entries(scenario.formats).map(([id, entry]) =>
      `<div><small>${localized(entry.label)} · ${forecast ? tr("全网预计", "Network forecast") : tr("全网交付", "Network delivered")}</small>
        <strong>${format(network[id].delivered)} <span>/ ${format(network[id].orders)}</span></strong>
        <small>${corridorRegionName(corridorRun.side)} · ${format(local[id].delivered)} / ${format(local[id].orders)}</small></div>`).join("")}</div>`;
  }
  if (flow.shipments || flow.background?.route) {
    const deliveries = flow.shipments ? Object.entries(flow.shipments).filter(([id]) => !scenario.freight[id].buyer).map(([id, row]) =>
      [activeCorridorScenario.freight[id].owner, row.delivered, row.orders]) : [[activeCorridorScenario.cargo.owner, flow.delivered, flow.orders],
      [activeCorridorScenario.background.owner, flow.background.delivered, flow.background.demand]];
    if (scenario.theaters) {
      const tables = Object.values(scenario.theaters).map(({label, regions}) => {
        const rows = deliveries.filter(([id]) => regions.includes(id));
        return [localized(label), corridorTotal(rows, (row) => row[1]), corridorTotal(rows, (row) => row[2])];
      });
      return `<div class="corridor-summary">${[[tr("全网", "Entire network"), flow.delivered, flow.orders], ...tables]
        .map(([label, delivered, orders]) => `<div><small>${label} · ${forecast ? tr("预计交付", "Forecast") : tr("完成交付", "Delivered")}</small>
          <strong>${format(delivered)} <span>/ ${format(orders)}</span></strong></div>`).join("")}</div>`;
    }
    return `<div class="corridor-summary">${deliveries.map(([owner, delivered, orders]) =>
      `<div><small>${corridorRegionName(owner)} · ${forecast ? tr("预计交付", "Projected deliveries") : tr("完成交付", "Delivered")}</small>
        <strong>${format(delivered)} <span>/ ${format(orders)}</span></strong></div>`).join("")}</div>`;
  }
  return `<div class="corridor-summary">
    <div><small>${forecast ? tr("本年预计交付", "Projected deliveries") : tr("本年完成交付", "Delivered this year")}</small>
      <strong>${format(flow.delivered)} <span>/ ${format(flow.orders)}</span></strong></div>
    <div><small>${tr("柔佛物流支出", "Johor freight cost")}</small><strong>${budgetPoints(flow.freightCost)}</strong></div>
  </div>`;
}

function corridorBalances(report, forecast) {
  const {opening, closing} = report;
  const table = `<table class="compare-table corridor-table">
    <thead><tr><th>${tr("地区", "Region")}</th><th>${tr("期初", "Opening")}</th><th>${forecast ? tr("预计期末", "Projected close") : tr("期末", "Closing")}</th></tr></thead>
    <tbody>${Object.keys(closing).map((id) => `<tr><th scope="row">${corridorRegionName(id)}</th><td>${format(opening[id])}</td>
      <td><strong>${format(closing[id])}</strong></td></tr>`).join("")}</tbody>
    </table>`;
  if (!activeCorridorScenario.theaters) return table;
  const id = corridorRun.side;
  return `<details class="corridor-disclosure"><summary>${tr("各地余额", "Regional balances")} · ${corridorRegionName(id)}
    ${format(opening[id])} → ${format(closing[id])}</summary>${table}</details>`;
}

function corridorRouteList(report) {
  const {flow} = report;
  const rows = corridorFlowRoutes(flow);
  const routes = Object.entries(corridorRoutes(activeCorridorScenario)).filter(([, route]) => corridorRouteOpen(activeCorridorScenario, route, report.year));
  const cards = (group) => `<div class="corridor-route-list">${group.map(([id, route]) => {
    const stats = rows[id];
    const selected = corridorView.selection?.id === id;
    const component = activeCorridorScenario.freight?.[route.cargo]?.buyer;
    const unmet = flow.shipments?.[stats.cargo]?.unmet ?? (id === flow.background?.route?.id ? flow.background.unmet : flow.unmet);
    const limiting = unmet > 0 && stats.blockers.length;
    const planned = activeCorridorScenario.cooperation?.connections &&
      corridorConnectionForRoute(id, report.cooperation.jointProjects, report.year)?.planned;
    return `<button type="button" class="corridor-route-card" data-corridor-action="route" data-corridor-id="${id}"
      aria-pressed="${selected}" style="--route-color:${route.color}">
      <span><strong>${localized(route.label)}</strong><small>${budgetPoints(stats.unitCost)}${tr("／批", "/lot")}</small></span>
      <span><strong>${format(stats.lots)} / ${format(stats.capacity)}</strong><small>${component ? tr("批 · 到厂／线路上限", "lots · received / route limit")
        : planned ? tr("待开通", "Not yet open") : limiting ? tr("有瓶颈", "Constrained")
        : flow.shipments ? tr("批 · 交付／线路上限", "lots · delivered / route limit") : tr("批 · 已用／可用", "lots · used / available")}</small></span>
    </button>`;
  }).join("")}</div>`;
  if (!activeCorridorScenario.theaters) return cards(routes);
  const {freight, edges, hubLimit} = activeCorridorScenario;
  const local = [], bridge = [], other = [];
  for (const row of routes) {
    const [, route] = row;
    const {owner, buyer} = freight[route.cargo];
    if (corridorRun.side === owner || corridorRun.side === buyer) local.push(row);
    else if (route.path.some((id) => edges[id].limit === hubLimit)) bridge.push(row);
    else other.push(row);
  }
  const group = (label, items) => !items.length ? "" : `<details class="corridor-disclosure"
    ${items.some(([id]) => corridorView.selection?.id === id) ? "open" : ""}>
    <summary>${label} · ${format(items.length)}</summary>${cards(items)}</details>`;
  return cards(local) + group(tr("南北向联运线路", "North–south routes"), bridge)
    + group(tr("其他地区线路", "Other regional routes"), other);
}

function corridorFacilityUse(id, flow) {
  const {owner, limit} = activeCorridorScenario.nodes[id];
  const grid = activeCorridorScenario.power?.grids[owner]?.node === id ? flow.power.grids[owner] : null;
  return grid ? {label: tr("发电 · 已用／可用", "Generation · used / available"), used: grid.generated, capacity: grid.available, grid}
    : {label: localized(activeCorridorScenario.limits[limit]), used: flow.used[limit], capacity: flow.limits[limit]};
}

function corridorNodeDetails(id, report) {
  const node = activeCorridorScenario.nodes[id];
  const {label, used, capacity, grid} = corridorFacilityUse(id, report.flow);
  const scene = corridorFacilityScene(id);
  const settled = report.year <= corridorRun.completedYears;
  const works = scene ? corridorFacilityWorksites(activeCorridorScenario, corridorRun, report, id) : [];
  const plot = works.find(({key}) => key === corridorView.selection?.plot);
  const ids = scene && settled ? [] : plot ? (plot.joint ? [] : plot.choices)
    : Object.keys(activeCorridorScenario.projects).filter((p) => activeCorridorScenario.projects[p].node === id
      && activeCorridorScenario.projects[p].available <= corridorYear(corridorRun));
  const owner = node.owner ? `${corridorRegionName(node.owner)} · ${node.owner === corridorRun.side
    ? tr("你管理的设施", "Your facility") : tr("其他地区管理", "Managed by another region")}` : tr("外部转运节点", "External transfer hub");
  const figures = `<div class="corridor-limit"><span>${label}</span><strong>${format(used)} / ${format(capacity)}</strong></div>`;
  return `<h2 id="corridor-facility-heading" tabindex="-1">${localized(node.label)}</h2>
    <p class="subhead">${owner}${scene ? ` · ${corridorYearLabel(report.year)} · ${settled ? tr("已结算", "Settled") : tr("预计", "Forecast")}` : ""}</p>
    ${scene || atlasSurfaceByNode.has(id) ? `<div class="inline-actions corridor-facility-actions"><button class="secondary" type="button"
      data-corridor-action="facility-closeup" data-corridor-id="${id}">${tr("放大到设施", "Zoom to facility")}</button>
      ${scene && settled && !corridorFinished(corridorRun, activeCorridorScenario) ? `<button class="secondary" type="button"
        data-corridor-action="facility-current">${tr("规划本年", "Plan this year")}</button>` : ""}
      </div>` : ""}
    ${scene ? figures + corridorFacilityWorksitePanel(works, report, plot) : ""}
    <p>${localized(node.note)} ${corridorSourceLink(node.source, tr("来源", "Source"))}</p>
    ${scene ? "" : figures}
    ${grid ? `<div class="corridor-limit"><span>${tr("产业供电", "Industry supply")}</span><strong>${grid.industry} / ${grid.industryDemand}</strong></div>`
      : node.showUsage ? corridorNodeUsage(node, report.flow) : ""}
    ${report.cooperation && !(scene && settled) ? corridorJointNode(id, report) : ""}
    ${ids.length ? `<div class="project-list corridor-projects corridor-node-projects">${ids.map((plan) => corridorPlanCard(plan)).join("")}</div>` : ""}`;
}

function corridorNodeUsage(node, flow) {
  const entries = Object.values(corridorFlowRoutes(flow)).filter((row) => row.lots > 0 && row.limits.includes(node.limit))
    .sort((a, b) => b.lots - a.lots || corridorTie(a.id, b.id));
  if (!entries.length) return "";
  const routes = corridorRoutes(activeCorridorScenario);
  return `<details class="corridor-details corridor-node-usage" open><summary>${tr("本年运力由哪些路线使用", "Routes using this capacity")}</summary>
    ${entries.map(({id, lots, reserved}) => `<button type="button" class="corridor-limit" data-corridor-action="route" data-corridor-id="${id}">
      <span>${localized(routes[id].label)}${reserved ? `<small>${tr(`已预约 ${corridorBatches(reserved)}`, `${corridorBatches(reserved)} booked`)}</small>` : ""}</span>
      <strong>${corridorBatches(lots)}</strong></button>`).join("")}</details>`;
}

function corridorRouteInvestmentChoices(scenario, run, route, row) {
  const year = corridorYear(run);
  const cleared = {...run, draft: {...run.draft, project: null}};
  const onRoute = (effect = {}) => row.limits.filter((id) => effect[id] > 0).map((id) => [id, effect[id]]);
  const choices = [];
  for (const [id, project] of Object.entries(scenario.projects)) {
    const capacity = onRoute(project.limits);
    const relief = onRoute(project.relief);
    const rate = corridorTotal(route.rates, (key) => project.rates?.[key] ?? 0);
    if (!(capacity.length || relief.length || rate) || corridorProjectReason(cleared, run.side, id, scenario)) continue;
    choices.push({key: "build/" + id, label: project.label, capacity, relief, rate, points: project.cost,
      opens: corridorProjectYear(scenario, {id, year}), staged: run.draft.project === id});
  }
  for (const [id, project] of Object.entries(scenario.cooperation?.projects ?? {})) {
    const capacity = onRoute(project.gains);
    const staged = run.draft.joint?.id === id;
    const contribution = staged ? run.draft.joint.contribution : project.shares[0];
    if (!capacity.length || corridorJointReason(scenario, run, year, {id, contribution})) continue;
    const partner = project.partners.find((side) => side !== run.side);
    choices.push({key: `joint/${id}/${contribution}`, label: project.label, capacity, relief: [], rate: 0, points: contribution,
      opens: corridorJointOpening(scenario, {id, year}), partner, staged});
  }
  const addressesFullCapacity = ({capacity, relief}) => [...capacity, ...relief].some(([id]) => row.blockers.includes(id));
  return choices.sort((a, b) => Number(b.staged) - Number(a.staged) ||
    Number(addressesFullCapacity(b)) - Number(addressesFullCapacity(a)) || a.opens - b.opens ||
    a.points - b.points || corridorTie(a.key, b.key));
}

function corridorRouteInvestments(id, route, row, forecast, connection) {
  if (corridorFinished(corridorRun, activeCorridorScenario)) return "";
  if (!forecast) return `<div class="inline-actions">
    <button type="button" class="secondary" data-corridor-action="route-current" data-corridor-id="${id}">
      ${tr("查看本年预测", "View this turn’s forecast")}</button></div>`;
  const relevant = corridorRouteInvestmentChoices(activeCorridorScenario, corridorRun, route, row);
  const choices = connection?.planned ? relevant.filter(({key}) => key.startsWith(`joint/${connection.project}/`)) : relevant;
  if (!choices.length) return "";
  const effectLabel = (key, amount) => `${localized(activeCorridorScenario.limits[key])} +${corridorBatches(amount)}`;
  const card = ({key, label, capacity, relief, rate, points, opens, partner, staged}) => {
    const effects = capacity.map(([key, amount]) => effectLabel(key, amount));
    for (const [key, amount] of relief) effects.push(tr(`${localized(activeCorridorScenario.limits[key])}减容时最多恢复 ${corridorBatches(amount)}`,
      `Disruption relief · ${effectLabel(key, amount)}`));
    if (rate) effects.push(tr(`每批费率 ${signedIndex(rate)} 点`, `Freight rate ${signedIndex(rate)} pts per lot`));
    const timing = partner ? tr(`若签约，${corridorYearLabel(opens)}投运`, `If signed, opens in ${corridorYearLabel(opens)}`)
      : tr(`${corridorYearLabel(opens)}投运`, `Opens in ${corridorYearLabel(opens)}`);
    const funding = partner ? tr(`与${corridorRegionName(partner)}共建 · 试算出资 ${budgetPoints(points)}`,
      `With ${corridorRegionName(partner)} · Trial share ${budgetPoints(points)}`) : budgetPoints(points);
    const status = partner ? tr("提案已安排", "Proposal planned") : tr("已安排", "Scheduled");
    const action = staged ? status : tr("试算", "Preview");
    const content = `<span><strong>${localized(label)}</strong><small>${effects.join(" · ")}</small>
      <small>${funding} · ${timing}</small></span><span class="start-action">${action}</span>`;
    return staged ? `<div class="start-option corridor-staged" data-route-investment="${key}">${content}</div>`
      : `<button type="button" class="start-option" data-route-investment="${key}" data-corridor-action="open-planner"
        data-corridor-id="route" data-corridor-option="${key}">${content}</button>`;
  };
  const extra = choices.slice(2);
  return `<section class="corridor-route-investments" aria-labelledby="corridor-route-investments-heading">
    <h3 id="corridor-route-investments-heading" tabindex="-1">${tr("可比较的线路投资", "Route investments to compare")}</h3>
    <div class="start-list">${choices.slice(0, 2).map(card).join("")}</div>
    ${extra.length ? `<details class="corridor-details"><summary>${tr("其他相关投资", "Other related investments")}</summary>
      <div class="start-list">${extra.map(card).join("")}</div></details>` : ""}
  </section>`;
}

function corridorRouteDetails(id, report) {
  const route = corridorRoutes(activeCorridorScenario)[id];
  const row = corridorFlowRoutes(report.flow)[id];
  const {limits, used, background} = report.flow;
  const forecast = report.year > corridorRun.completedYears;
  const connection = activeCorridorScenario.cooperation?.connections &&
    corridorConnectionForRoute(id, report.cooperation.jointProjects, report.year);
  const reviewing = ["challenge", "budget"].includes(corridorView.tab);
  const investments = reviewing ? "" : corridorRouteInvestments(id, route, row, forecast, connection);
  const routeYear = !reviewing && forecast && activeCorridorScenario.id === mainCorridorScenarioId && !connection?.planned;
  const itinerary = activeCorridorScenario.dispatch ? [...route.path.map((edge) => activeCorridorScenario.edges[edge].from),
    activeCorridorScenario.edges[route.path.at(-1)].to].map((node) => activeCorridorScenario.nodes[node].label).filter(Boolean) : [];
  const component = activeCorridorScenario.freight?.[route.cargo];
  const project = connection && activeCorridorScenario.cooperation.projects[connection.project];
  const showProject = !reviewing && project?.partners.includes(corridorRun.side);
  const fromCapacity = forecast && corridorView.capacityReview?.route === id;
  const priority = !reviewing && forecast && (connection || fromCapacity) && corridorPriorityOffer(id, report.year, fromCapacity);
  const stored = report.flow.stock ? corridorTotal(Object.values(report.flow.stock), (row) => row.routes[id] ?? 0) : 0;
  const extraOwner = activeCorridorScenario.background && corridorRegionName(activeCorridorScenario.background.owner);
  const extra = !background ? "" : background.route ? tr(`${extraOwner}货物使用了大士港 ${background.delivered} 批运力。`,
      `${extraOwner} freight used ${background.delivered} lots of Tuas capacity.`)
    : tr(`大士港另外处理 ${background.delivered} 批背景转运，共有 ${background.demand} 批背景需求。`,
      `Tuas handled ${background.delivered} of ${background.demand} lots of other transshipment demand.`);
  const status = connection ? `${corridorConnectionStatus(connection.project, report)} · ${tr("模拟支线", "Scenario feeder")}`
    : forecast ? tr("模拟预测", "Simulation forecast") : tr("模拟结算", "Settled simulation");
  return `<h2 id="corridor-route-heading" tabindex="-1">${localized(route.label)}</h2>
    <p class="subhead">${corridorYearLabel(report.year)} · ${status}</p>
    ${routeYear ? corridorRouteYearSummary(row, report, Boolean(investments)) : ""}
    <div class="inline-actions">${priority ? `<button type="button" class="secondary" data-corridor-action="route-booking" data-corridor-id="${id}">
        ${tr("预约次年优先舱位", "Book next year’s priority slots")}</button>` : ""}
      <button type="button" class="secondary" data-corridor-action="locate-route"
      data-corridor-id="${id}">${tr("在地图追踪路线", "Trace route on map")}</button>
      ${investments && forecast && !routeYear ? `<button type="button" class="secondary" data-corridor-action="route-investments">
        ${tr("看线路投资", "View route investments")}</button>` : ""}
      ${forecast && corridorView.routeReview?.id === id ? `<button type="button" class="secondary" data-corridor-action="route-current-back">
        ${tr("返回工程影响", "Back to opening impact")}</button>` : ""}
      ${fromCapacity ? `<button type="button" class="secondary" data-corridor-action="capacity-back">
        ${tr("返回运力影响", "Back to capacity impact")}</button>` : ""}
      ${showProject ? `<button type="button" class="secondary" data-corridor-action="open-joint" data-corridor-id="${connection.project}">
        ${tr("查看共建条件", "View joint project")}</button>` : ""}</div>
    ${itinerary.length ? `<p class="fine corridor-itinerary">${itinerary.map(localized).join(" → ")}</p>` : ""}
    <p>${component?.buyer
      ? tr(`${corridorRegionName(component.buyer)}收到 ${row.lots} 批生产投入${stored ? `，其中 ${stored} 批转入库存` : ""}。采购单价 ${component.sale} 点，另计每批运费 ${row.unitCost} 点。`,
        `${corridorRegionName(component.buyer)} received ${row.lots} input lots${stored ? `, including ${stored} for storage` : ""}. Each lot costs ${component.sale} points plus ${row.unitCost} for freight.`)
      : background?.route?.id === id
      ? tr(`交付 ${row.lots}／${background.demand} 批，物流支出 ${row.cost} 点。以下为各环节合计使用量。`,
        `Delivered ${row.lots} of ${background.demand} lots at a cost of ${row.cost} points. See total use at each stage below.`)
      : tr(`这条路线交付 ${row.lots} 批，其中预约 ${row.reserved} 批，物流支出 ${row.cost} 点。`,
        `Delivered ${row.lots} lots on this route, including ${row.reserved} booked lots, at a cost of ${row.cost} points.`)}</p>
    ${row.limits.map((key) => `<div class="corridor-limit"><span>${localized(activeCorridorScenario.limits[key])}
        ${limits[key] === 0 || used[key] === limits[key] ? `<small>${connection?.planned && key === connection.limit ? tr("待开通", "Not yet open")
          : "! " + (limits[key] === 0 ? tr("停运", "Unavailable") : tr("达上限", "Full"))}</small>` : ""}</span>
      <strong>${used[key]} / ${limits[key]}</strong></div>`).join("")}
    ${investments}
    ${route.source ? `<p class="fine">${corridorSourceLink(route.source, connection ? tr("港口资料", "Port source")
      : tr("现实通道资料", "Real-world corridor source"))}</p>` : ""}
    ${id === activeCorridorScenario.booking?.route ? `<p class="fine">${extra}</p>` : ""}`;
}

function corridorNetworkPanel(report, forecast) {
  const selected = corridorView.selection;
  const regional = corridorRegionalOverviewEnabled();
  const segment = regional && selected?.type === "corridor-segment"
    ? corridorRegionalTraffic(activeCorridorScenario, report).find(({id}) => id === selected.id) : null;
  return `${selected?.type === "corridor-node" ? corridorNodeDetails(selected.id, report)
    : selected?.type === "corridor-route" ? corridorRouteDetails(selected.id, report)
    : segment ? corridorRegionalSegmentDetails(segment, report, forecast)
    : `<h2>${tr("走廊货流", "Corridor freight")}</h2><p class="subhead">${corridorYearLabel(report.year)} · ${forecast ? tr("预计", "Forecast") : tr("已结算", "Settled")}</p>`}
    ${regional && !selected && corridorView.area === "overview" ? corridorRegionalSegmentList(report) : ""}
    ${report.flow.stock ? corridorStockPanel(report, forecast, !selected) : ""}
    ${report.flow.manufacturing ? corridorIndustryPanel(report, forecast, !selected) : ""}
    ${activeCorridorScenario.dispatch ? corridorDispatchPanel(report, forecast) : ""}
    ${corridorFlowSummary(report, forecast)}${corridorRouteList(report)}${corridorBalances(report, forecast)}
    <div class="inline-actions"><button class="secondary" type="button" data-corridor-action="fit">${tr("查看全线", "Fit full route")}</button></div>`;
}

function corridorBookingPanel(report) {
  if (activeCorridorScenario.freight) return corridorNetworkBookingPanel(report);
  const {quote, booking} = report;
  const {buyer, seller} = activeCorridorScenario.booking;
  const extraOwner = corridorRegionName(activeCorridorScenario.background.owner);
  const active = booking ? `<div class="corridor-limit"><span>${tr("本年有效预约", "Active booking")}
    <small>${tr("预计使用／约定", "Expected / reserved")}</small></span><strong>${booking.used} / ${booking.lots}</strong></div>` : "";
  const year = corridorYear(corridorRun);
  const note = quote.eligible ? tr("本年安排，次年使用。只对实际使用的预约量收费。", "Arrange this year for next year. Pay for the booked lots actually used.")
    : quote.reason === "ownership" ? tr(`${corridorRegionName(seller)}与${corridorRegionName(buyer)}可以预约运力。协议生效时先分配预约批次，${extraOwner}货物使用剩余容量。`,
      `${corridorRegionName(seller)} and ${corridorRegionName(buyer)} can book capacity. Active bookings take priority over ${extraOwner} freight.`)
    : year < activeCorridorScenario.booking.opens ? tr("第一次结算后开放运力预约。", "Bookings open after your first settlement.")
    : tr("本局的预约已截止。", "Bookings are closed for this campaign.");
  const details = !quote.eligible ? "" : `<h3>${tr(`第 ${quote.next.year} 年预约报价`, `Quote for Year ${quote.next.year}`)}</h3>
    <div class="corridor-limit"><span>${tr("预留大士港运力", "Reserve Tuas capacity")}</span><strong>${corridorBatches(quote.next.lots)}</strong></div>
    <div class="corridor-limit"><span>${tr("费用与柔佛锁款上限", "Price and maximum Johor hold")}</span><strong>${budgetPoints(quote.next.fee)}${tr("／批", "/lot")} · ${budgetPoints(quote.next.held)}</strong></div>
    <div class="corridor-limit"><span>${activeCorridorScenario.background.route
      ? tr(`${corridorRegionName(buyer)}预计多交付／${extraOwner}货物让出`, `Extra ${corridorRegionName(buyer)} deliveries / displaced ${extraOwner} lots`)
      : tr("预计多交付／让出的背景货", "Extra deliveries / displaced transshipment")}</span><strong>${quote.delivered} / ${quote.displaced}</strong></div>
    ${Object.entries(quote.delta).map(([side, points]) => `<div class="corridor-limit"><span>${corridorRegionName(side)} · ${tr("预计净收益变化", "Projected net change")}</span><strong>${corridorSigned(points)}</strong></div>`).join("")}
    <p class="fine">${quote.reason ? escape(corridorReasonText(quote.reason)) : tr("按已知需求与工程，对侧预计会同意。", "The other region is expected to agree given known demand and projects.")}</p>
    <div class="inline-actions"><button type="button" class="${corridorRun.draft.booking ? "secondary" : "primary"}"
      data-corridor-action="${corridorRun.draft.booking ? "withdraw" : "request"}">${corridorRun.draft.booking ? tr("撤回预约申请", "Withdraw request")
      : tr("提交预约申请", "Request booking")}</button></div>`;
  return `<h2>${tr("运力预约", "Capacity booking")}</h2><p>${note}</p>${active}${details}`;
}

function corridorLedger(report) {
  return `<details class="corridor-details"><summary>${tr("各地区结算流水", "Regional ledger")}</summary>
    <table class="compare-table corridor-table">
      <thead><tr><th>${tr("项目", "Entry")}</th><th>${tr("支付 → 收取", "From → to")}</th><th>${tr("点", "Pts")}</th></tr></thead>
      <tbody>${report.ledger.map(({kind, from, to, points}) => `<tr><th>${localized(corridorLedgerLabels[kind])}</th>
        <td>${corridorRegionName(from)} → ${corridorRegionName(to)}</td><td>${format(points)}</td></tr>`).join("")}</tbody>
    </table></details>`;
}

function corridorBudgetBrief(report, forecast) {
  if (activeCorridorScenario.id !== mainCorridorScenarioId) return "";
  const {side} = corridorRun;
  return `<div class="corridor-local-decision">
    <span><strong>${forecast ? tr("预计本地资金", "Projected local cash") : tr("本地资金", "Local cash")}</strong>
      <small>${format(report.opening[side])} → ${budgetPoints(report.closing[side])}</small></span>
    <button class="secondary" type="button" data-corridor-action="budget-open">${tr("查看收支", "View cash flow")}</button></div>`;
}

function corridorCapacityReport(impact) {
  if (!impact?.limits.length) return "";
  const routes = corridorRoutes(activeCorridorScenario);
  const amounts = ({before, after}) => `${format(before)} → ${format(after)} ${tr("批", "lots")}`;
  const limits = impact.limits.map((row) => `${localized(activeCorridorScenario.limits[row.id])} ${amounts(row)}`);
  const changes = impact.routes.map((row) => `<li>${localized(routes[row.id].label)} · ${amounts(row)}</li>`);
  return `<section class="corridor-explanation corridor-capacity-impact">
    <strong>${tr("运力变化怎样传导", "How the capacity change spreads")}</strong>
    <p>${limits.join(" · ")}</p>
    ${changes.length ? `<ol>${changes.join("")}</ol>` : `<p>${tr("现有订单与其他运力限制保持各线路交付量不变。", "Existing orders and other limits kept route deliveries steady.")}</p>`}
    <details><summary>${tr("查看各地账目变化", "See changes in each region’s balance")}</summary>
      <p>${tr("用本年相同订单、工程和预约重算原运力，比较货运产生的期末余额。", "Replays this year with the same orders, projects and booking at unchanged capacity to show the effect on closing balances.")}</p>
      <ul>${Object.entries(impact.cash).map(([id, amount]) => `<li>${corridorRegionName(id)} · ${corridorSigned(amount)}</li>`).join("")}</ul>
    </details></section>`;
}

function corridorLocalDecisionOrigin() {
  if (activeCorridorScenario.id !== mainCorridorScenarioId || corridorView.tab !== "report" ||
      corridorView.year !== corridorRun.completedYears || corridorFinished(corridorRun, activeCorridorScenario)) return null;
  return corridorRun.history.at(-1);
}

function corridorLocalDecisionBrief(report) {
  if (report !== corridorLocalDecisionOrigin()) return "";
  const scenario = activeCorridorScenario;
  const {side} = corridorRun;
  const products = Object.entries(scenario.freight).filter(([, item]) => item.owner === side && !item.buyer);
  if (!products.length) products.push(["", null]);
  const plans = tr("对比下年", "Compare next year");
  return `<section class="corridor-local-decisions" aria-label="${tr("本地履约与下年方案", "Local fulfilment and next-year plans")}">
    ${products.map(([id, item]) => {
      const row = report.flow.shipments[id];
      const label = item ? localized(item.label) : corridorLocalActivityLabel(scenario, side);
      const volume = item ? tr(`交付 ${row.delivered}／${row.orders} 批`, `Delivered ${row.delivered}/${row.orders} lots`)
        : corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report));
      const shortfall = row?.unmet ? tr(` · 缺 ${row.unmet} 批`, ` · ${row.unmet} unfilled`) : "";
      return `<div class="corridor-local-decision" data-local-product="${id}"><span><strong>${label}</strong><small>${volume}${shortfall}</small></span>
        <button class="secondary" type="button" data-corridor-action="open-planner" data-corridor-id="local" data-corridor-product="${id}">
          ${plans}</button></div>`;
    }).join("")}</section>`;
}

function corridorReportPanel(report, forecast) {
  const {flow, booking, request, nextReservation, impact} = report;
  const openingImpact = !forecast && corridorSettledOpeningImpact(report);
  const capacityImpactOnMap = activeCorridorScenario.id === mainCorridorScenarioId && corridorEventImpactAvailable(report);
  const displaced = flow.shipments ? tr("其他货主货物", "other shippers’ freight")
    : flow.background.route ? corridorRegionName(activeCorridorScenario.background.owner) + tr("货物", " freight")
    : tr("背景货", "other transshipment");
  const finished = corridorFinished(corridorRun, activeCorridorScenario);
  const final = finished && report.year === activeCorridorScenario.years;
  const outcome = final ? corridorOutcome(corridorRun, activeCorridorScenario) : null;
  const replay = finished && corridorView.goal;
  const finalWindow = activeCorridorScenario.strategy ? tr("末四年", "the final four years") : tr("末三年", "the final three years");
  const choices = corridorRun.history.map(({year}) => `<option value="${year}" ${!forecast && year === report.year ? "selected" : ""}>${corridorYearLabel(year)}</option>`);
  if (!finished) choices.push(`<option value="" ${forecast ? "selected" : ""}>${tr("本年预览", "Current preview")}</option>`);
  const bottlenecks = [...new Set(Object.values(flow.routes).flatMap((route) => corridorRouteOpen(activeCorridorScenario,
    activeCorridorScenario.routes[route.id], report.year) ? route.blockers : []))];
  const formatChanges = Object.entries(impact.formats ?? {}).filter(([, lots]) => lots)
    .map(([id, lots]) => `${localized(activeCorridorScenario.formats[id].label)} ${signedIndex(lots)} ${tr("批", "lots")}`);
  const capacityChanges = (impact.capacity ?? []).map(({id, before, after}) =>
    `${localized(activeCorridorScenario.limits[id])} ${before} → ${after}`);
  const effects = [
    impact.delivered ? tr(`走廊交付变化 ${signedIndex(impact.delivered)} 批`, `Corridor deliveries ${signedIndex(impact.delivered)} lots`) : null,
    impact.freightCost ? (flow.shipments ? tr("全网物流支出", "Network freight cost") : tr("柔佛物流支出", "Johor freight cost")) + " " + corridorSigned(impact.freightCost) : null,
    impact.transferred ? (flow.shipments ? tr("跨地区货运收入", "Cross-region freight income") : tr("新加坡港口收入", "Singapore port income")) + " " + corridorSigned(impact.transferred) : null,
  ].filter(Boolean);
  const explanation = report.decisions.map(({order, basis}) => {
    const name = corridorRegionName(order.owner);
    const project = localized(activeCorridorScenario.projects[order.id].label);
    return `<li>${flow.shipments
      ? tr(`${name}安排${project}。按 ${corridorYearLabel(basis.year)}需求，预计本地交付变化 ${signedIndex(basis.local)} 批，经营收益变化 ${corridorSigned(basis.cashDelta)}。`,
        `${name} chose ${project}. At ${corridorYearLabel(basis.year)} demand, projected local deliveries change by ${signedIndex(basis.local)} lots and operating income by ${corridorSigned(basis.cashDelta)}.`)
      : tr(`${name}安排${project}。按第 ${basis.year} 年的需求评估，预计交付变化 ${signedIndex(basis.more)} 批，转运变化 ${signedIndex(basis.background)} 批，本地经营收益变化 ${corridorSigned(basis.cashDelta)}。`,
        `${name} chose ${project}. Using Year ${basis.year} demand, projected change is ${signedIndex(basis.more)} delivered, ${signedIndex(basis.background)} for other transshipment and ${corridorSigned(basis.cashDelta)} in local net operating income.`)}</li>`;
  }).join("");
  const networkShortfall = flow.unmet && tr(`全网 ${flow.unmet} 批未交付`, `${flow.unmet} network lots unfilled`);
  const limits = bottlenecks.map((id) => localized(activeCorridorScenario.limits[id]));
  const pressure = limits.length ? tr(`满载环节 · ${limits.join("、")}`, `At capacity · ${limits.join(", ")}`) : "";
  const localDecision = !forecast && corridorView.layer !== "opening-impact" ? corridorLocalDecisionBrief(report) : "";
  return `<div class="section-bar corridor-report-head"><h2 tabindex="-1">${final ? tr("最终结算", "Final results") : forecast ? tr("结算预览", "Settlement preview") : tr("年度结算", "Annual settlement")}</h2>
      <select id="corridor-report-year" aria-label="${tr("报告年份", "Report year")}">${choices.join("")}</select></div>
    ${openingImpact ? "" : localDecision}
    <p class="subhead">${corridorYearLabel(report.year)} · ${localized(report.event.label)} · ${tr("模拟", "Simulation")}</p>
    ${!forecast && activeCorridorScenario.id === mainCorridorScenarioId && (report.year <= corridorGuideYears || openingImpact ||
      report.ordered.some(({owner}) => owner === corridorRun.side))
      ? corridorLocalResults(report, openingImpact) : ""}
    ${openingImpact ? localDecision : ""}
    ${localDecision ? corridorFollowupCard() : ""}
    ${corridorBudgetBrief(report, forecast)}
    ${capacityImpactOnMap && corridorView.layer !== "opening-impact" ? corridorEventImpactNotice(report) : ""}
    ${!final && corridorView.goal && report.year >= corridorRun.completedYears ? corridorGoalOverview() : ""}
    ${report.event.market ? corridorMarketBrief(report) : ""}
    ${activeCorridorScenario.contractMarkets ? corridorContractReport(report, forecast) : ""}
    ${corridorMilestones(report.year)}
    ${outcome ? `<div class="final-outcome"><strong>${outcome.delivery === null ? tr("无订单", "No orders") : percent(outcome.delivery)}</strong>
        <span>${outcome.victory ? localized((activeCorridorScenario.strategy.victories ?? corridorLongVictories)[outcome.victory])
          : outcome.met ? tr("达成走廊目标", "Corridor goal achieved") : tr("未达走廊目标", "Corridor goal missed")}</span></div>
      <p class="fine">${tr(`${finalWindow}交付 ${outcome.delivered}／${outcome.orders} 批。目标为交付率至少 ${activeCorridorScenario.goals.deliveryPercent}%，各地区期末预算均为非负。`,
        `${outcome.delivered} of ${outcome.orders} lots delivered in ${finalWindow}. The goal is ${activeCorridorScenario.goals.deliveryPercent}% delivery with no region in deficit.`)}</p>
      ${!replay && activeCorridorScenario.strategy ? corridorLongGoals(outcome) : ""}` : ""}
    ${replay ? `<div class="inline-actions"><button type="button" class="${final ? "primary" : "secondary"}" data-corridor-action="open-replay"
      data-corridor-id="${final ? 1 : report.year}">${tr("打开战役回放", "Open campaign replay")}</button></div>` : ""}
    ${final && replay ? `<details class="corridor-details"><summary>${tr("终局条件", "Victory conditions")}</summary>${corridorLongGoals(outcome)}</details>` : ""}
    ${corridorFlowSummary(report, forecast)}
    ${report.dispatch ? corridorDispatchSummary(report, forecast) : ""}
    ${activeCorridorScenario.cooperation?.regionalOffers ? corridorInvitationResult(report) : ""}
    ${activeCorridorScenario.cooperation?.trackRecord ? corridorTrackRecordSummary(report, forecast) : ""}
    ${activeCorridorScenario.cooperation?.regionalReview ? corridorRegionalNotice(report) : ""}
    ${report.cooperation ? corridorJointSummary(report) : ""}
    ${flow.manufacturing ? corridorIndustryPanel(report, forecast) : ""}
    ${flow.stock ? `<details class="corridor-details"><summary>${tr("库存流水", "Inventory report")}</summary>
      ${corridorStockPanel(report, forecast)}</details>` : ""}
    ${flow.power ? `<details class="corridor-details"><summary>${tr("供电与购电结算", "Power settlement")}</summary>
      ${corridorPowerPanel(report, forecast)}</details>` : ""}
    ${capacityImpactOnMap ? "" : corridorCapacityReport(report.eventImpact)}
    ${effects.length || capacityChanges.length || formatChanges.length ? `<div class="corridor-explanation corridor-investment-impact">
      <strong>${tr("本年投资影响", "Impact of this year’s openings")}</strong>
      ${capacityChanges.length ? `<p>${capacityChanges.join(" · ")}</p>` : ""}
      ${formatChanges.length ? `<p>${tr("交付变化", "Delivery changes")} · ${formatChanges.join(" · ")}</p>` : ""}
      ${effects.length ? `<p>${effects.join(" · ")}</p>` : ""}</div>` : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId && networkShortfall && pressure
      ? `<details class="corridor-details"><summary>${networkShortfall}</summary><p class="fine">${pressure}</p></details>`
      : networkShortfall ? `<p class="fine">${networkShortfall}${pressure ? " · " + pressure : ""}</p>` : ""}
    ${booking ? `<p class="corridor-explanation">${tr(`兑现预约 ${booking.used}／${booking.lots} 批，支付 ${booking.paid} 点，释放 ${booking.released} 点，${displaced}让出 ${booking.displaced} 批。`,
       `Used ${booking.used} of ${booking.lots} booked lots, paid ${booking.paid} points, released ${booking.released} points and displaced ${booking.displaced} lots of ${displaced}.`)}</p>` : ""}
    ${booking?.connection ? `<p class="fine">${tr("普通分配 → 已预约实际运量（批）", "Ordinary allocation → settled lots with this booking")}</p>
      ${corridorBookingConnectionBreakdown(booking.connection, report.year)}` : ""}
    ${booking?.heldNext ? `<p class="fine">${tr(`下一年仍锁定 ${booking.heldNext} 点。`, `${booking.heldNext} points stay held for next year.`)}</p>` : ""}
    ${request ? `<p>${request.accepted ? tr(`双方同意。${corridorYearLabel(nextReservation.year)}生效，${corridorRegionName(nextReservation.buyer)}锁款 ${nextReservation.held} 点。`,
      `Both sides agreed. Active in ${corridorYearLabel(nextReservation.year)}, with ${nextReservation.held} ${corridorRegionName(nextReservation.buyer)} points held.`) : corridorReasonText(request.reason)}</p>` : ""}
    ${report.developmentRelief ? corridorDevelopmentReport(report) : ""}
    ${report.operations ? corridorLongReport(report) : ""}
    ${corridorRouteList(report)}${corridorBalances(report, forecast)}
    ${report.ordered.length || report.opened.length ? `<details class="corridor-details"><summary>${tr("项目与对侧行动", "Projects & decisions")}</summary>
      <ul>${report.ordered.map((order) => `<li>${corridorRegionName(order.owner)} · ${localized(activeCorridorScenario.projects[order.id].label)} ·
       ${tr(`${corridorYearLabel(corridorProjectYear(activeCorridorScenario, order))}投运`, `Opens in ${corridorYearLabel(corridorProjectYear(activeCorridorScenario, order))}`)}</li>`).join("")}
        ${report.opened.map((order) => `<li>${localized(activeCorridorScenario.projects[order.id].label)} · ${tr("本年投运", "Opened this year")}</li>`).join("")}${explanation}</ul></details>` : ""}
    ${corridorLedger(report)}`;
}

function corridorDock(projected, guided = false) {
  const {flow} = projected;
  const done = corridorFinished(corridorRun, activeCorridorScenario);
  const regions = corridorRegionCount();
  const freight = flow.background?.route ? flow.background : {delivered: 0, demand: 0};
  const hub = activeCorridorScenario.hubLimit ?? activeCorridorScenario.background.limit;
  const showFunds = regions > 3 ? [corridorRun.side] : Object.keys(corridorRun.cash);
  const phase = activeCorridorScenario.strategy ? localized(corridorPhase(activeCorridorScenario, projected.year).label) : null;
  const turnLabel = activeCorridorScenario.calendarStart ? `${corridorYearLabel(projected.year)} · ${phase}`
    : tr(`${phase ?? regions + " 地"} · 第 ${projected.year}／${activeCorridorScenario.years} 年`, `${phase ?? regions + " regions"} · Year ${projected.year} of ${activeCorridorScenario.years}`);
  const reviewed = guided && corridorRun.completedYears === corridorGuideYears;
  const advance = done ? "result" : "advance";
  const advanceLabel = done ? tr("查看结局", "View result")
    : guided ? tr(`结算第 ${projected.year} 年`, `Settle Year ${projected.year}`)
    : activeCorridorScenario.theaters ? tr("结算本年", "Settle year")
    : regions === 2 ? tr("结算两地", "Settle both") : tr("结算各地", "Settle all regions");
  const forecastTag = done || reviewed ? tr("已结算", "Settled") : tr("预计", "Projected");
  const stat = (label, value, css = "") => `<div class="dock-stat ${css}"><span>${label}</span><strong>${value}</strong></div>`;
  return `<div class="dock-turn"><strong>${done ? tr("走廊经营结束", "Corridor complete")
    : turnLabel}</strong>
    <small>${reviewed ? tr("前三年已结算", "First three years settled") : localized(projected.event.label)}</small></div>
    <div class="dock-metrics ${regions === 3 ? "corridor-dock-expanded" : ""}" style="--corridor-metrics:${showFunds.length + 2}" aria-label="${tr("模拟指标", "Simulation metrics")}">
      ${stat(tr(`${forecastTag}交付`, `${forecastTag} lots`), `${flow.delivered + freight.delivered} / ${flow.orders + freight.demand}`)}
      ${showFunds.map((id) => stat(corridorRegionName(id) + tr("预算", " funds"),
        budgetPoints(done || reviewed ? corridorRun.cash[id] : corridorAvailable(corridorRun, id, activeCorridorScenario)))).join("")}
      ${stat(activeCorridorScenario.hubLabel ? localized(activeCorridorScenario.hubLabel) : tr("大士港负荷", "Tuas load"),
        `${flow.used[hub]} / ${flow.limits[hub]}`, "corridor-dock-capacity")}
    </div>${reviewed ? corridorGuideChoose("johor", true) :
      `<button class="primary advance-button" type="button" data-corridor-action="${advance}">${advanceLabel}</button>`}`;
}

function renderCorridor({keepScroll = false} = {}) {
  if (state.mode !== "corridor" || !activeCorridorScenario) return;
  const inspector = $("#inspector");
  const previousScroll = inspector.scrollTop;
  const planning = corridorRun && corridorView.tab === "planner" ? corridorPlanningSnapshot() : null;
  const impact = corridorView.tab === "contract-impact" ? corridorView.contractImpact : null;
  if (!impact) corridorView.contractImpact?.controller?.abort();
  if (!planning && typeof cancelCorridorForecast === "function") cancelCorridorForecast();
  const replaying = corridorView.tab === "replay";
  if (!replaying && typeof stopCorridorReplay === "function") {
    stopCorridorReplay();
    if (typeof clearCorridorReplayComparison === "function") clearCorridorReplayComparison();
  }
  const replayComparison = replaying ? corridorReplayComparisonSnapshot() : null;
  if (corridorView.tab === "planner" && !planning) corridorView.tab = "plan";
  const guideAvailable = corridorGuideAvailable();
  if (corridorView.tab === "guide" && !guideAvailable) corridorView.tab = "plan";
  const guided = guideAvailable && corridorView.tab === "guide";
  const challenge = corridorView.tab === "challenge" ? activeCorridorChallenge() : null;
  if (corridorView.tab === "challenge" && !challenge) corridorView.tab = "plan";
  const budgeting = corridorView.tab === "budget" && corridorView.budget;
  const openingImpact = corridorView.tab === "report" && corridorSettledOpeningImpact(corridorRun?.history[corridorView.year - 1]);
  if (corridorView.layer === "opening-impact" && !openingImpact) {
    corridorView.layer = "flow";
    corridorView.selection = null;
  }
  const capacityReport = corridorRun && corridorView.tab === "capacity-impact" ? corridorViewedReport() : null;
  renderCorridorLegend(planning, replayComparison, openingImpact, capacityReport);
  renderCorridorStatControl();
  const statMap = corridorView.statMap;
  const statFrame = statMap?.regional ? atlasRegionalFrame(statMap)
    : statMap ? atlasStatFrame(statMap.metric, statMap.year) : undefined;
  $("#development-dock").hidden = !corridorRun;
  const heading = localized(activeCorridorScenario.shortTitle ?? activeCorridorScenario.title);
  const notice = corridorView.notice ? `<p role="status" class="development-notice">${escape(corridorReasonText(corridorView.notice))}</p>` : "";
  if (!corridorRun) {
    if (ready) {
      const map = corridorPickerActive() ? corridorPickerMapState() : corridorMapState(null);
      engine.setCorridor({...map, statFrame});
    }
    const welcome = corridorView.welcome;
    const pickerHeading = corridorView.opening ? tr("开局对比", "Compare openings") + " · " + corridorYearLabel(corridorView.opening.year)
      : activeCorridorScenario.theaters ? tr("选择经营地区", "Choose a region") : heading;
    showInspector(welcome ? tr("试玩入口", "Playtest") : pickerHeading,
      notice + (welcome ? corridorGuideWelcome() : corridorChooser()));
    inspector.scrollTop = keepScroll ? previousScroll : 0;
    return;
  }
  const challengeSettled = challenge && corridorRun.completedYears === challenge.lastYear;
  const projected = challengeSettled || corridorFinished(corridorRun, activeCorridorScenario)
    ? corridorRun.history.at(-1) : corridorResolve(corridorRun, activeCorridorScenario);
  const reportYear = corridorView.year ?? (guided && corridorRun.completedYears === corridorGuideYears ? corridorGuideYears : null);
  const selected = reportYear ? corridorRun.history[reportYear - 1] ?? projected : projected;
  const forecast = selected.year > corridorRun.completedYears;
  if (ready) {
    const map = replayComparison ? corridorReplayComparisonMap(selected, replayComparison)
      : planning ? corridorPlanningMapState(planning)
        : corridorView.layer === "opening-impact" ? corridorImpactMap(selected, openingImpact)
          : capacityReport && corridorView.layer === "capacity-impact" ? corridorImpactMap(capacityReport, capacityReport.eventImpact)
            : corridorMapState(selected);
    engine.setCorridor({...map, statFrame});
    syncCorridorMapScaleLabel();
  }
  const powered = Boolean(activeCorridorScenario.power);
  const tabOptions = {...(guideAvailable ? {guide: ["引导", "Guide"]} : {}), ...corridorTabs, ...(powered ? {power: ["供电", "Power"]} : {}),
    ...(activeCorridorScenario.strategy ? {strategy: ["战略", "Strategy"]} : {})};
  const tabs = Object.entries(tabOptions).map(([id, label]) =>
    `<button type="button" aria-pressed="${corridorView.tab === id || (id === "plan" && corridorView.tab === "market") ||
      (corridorView.tab === "planner" && id === corridorView.planner.returnTab)}" data-corridor-action="tab" data-corridor-id="${id}">
      ${id === "network" && activeCorridorScenario.strategy ? tr("货流", "Freight")
        : id === "network" && corridorRegionCount() > 2 ? tr("货流与地区", "Routes & regions")
        : id === "booking" && activeCorridorScenario.cooperation
          ? tr("合作", activeCorridorScenario.theaters ? "Deals" : "Cooperation") : localized(label)}</button>`).join("");
  const panel = {
    plan: () => corridorPlanPanel(projected), network: () => corridorNetworkPanel(selected, forecast),
    booking: () => (corridorView.capacityReview?.route && corridorView.cooperationMode === "bookings"
      ? `<button type="button" class="secondary" data-corridor-action="capacity-back">${tr("返回运力影响", "Back to capacity impact")}</button>` : "") +
      (projected.cooperation ? corridorCooperationPanel(projected) : corridorBookingPanel(projected)),
    report: () => corridorReportPanel(selected, forecast), strategy: () => corridorLongPanel(projected),
    power: () => corridorPowerPanel(selected, forecast, true),
    planner: () => corridorPlanningPanel(planning),
    market: () => corridorMarketPanel(projected),
    "contract-impact": () => corridorContractImpactPanel(impact),
    "capacity-impact": () => corridorEventImpactPanel(capacityReport),
    budget: () => corridorBudgetPanel(selected),
    replay: () => corridorReplayPanel(selected, replayComparison),
    challenge: () => corridorChallengePanel(challenge, selected, challengeSettled),
  }[corridorView.tab];
  const fallback = corridorView.durable ? "" : `<p class="development-notice">${tr("本局只保留在当前标签页，可导出存档。", "This session stays in this tab. Export it to keep a copy.")}</p>`;
  const nav = guided || replaying || challenge || capacityReport || budgeting || planning && corridorView.planner.local ? "" : `<nav class="development-tabs corridor-tabs ${activeCorridorScenario.strategy || guideAvailable ? "corridor-tabs-long" : ""} ${powered ? "corridor-tabs-power" : ""}" aria-label="${tr("走廊操作", "Corridor actions")}">${tabs}</nav>`;
  const runTitle = heading + " · " + corridorRegionName(corridorRun.side) + (corridorRun.branch ? " · " + corridorSavedRunLabel(corridorRun.branch) : "");
  showInspector(runTitle, nav + notice + fallback + (guided ? corridorGuidePanel(selected) : panel()));
  inspector.scrollTop = keepScroll ? previousScroll : 0;
  $("#development-dock").innerHTML = replaying ? corridorReplayDock(selected, replayComparison)
    : challenge ? corridorChallengeDock(challenge, selected, challengeSettled)
      : budgeting ? corridorBudgetDock(selected)
      : planning ? corridorPlanningDock(planning) : impact ? corridorContractImpactDock(impact) : capacityReport ? corridorEventImpactDock(capacityReport)
        : openingImpact && corridorView.layer === "opening-impact" ? corridorOpeningImpactDock(selected, openingImpact)
          : guided && corridorView.guideRoutes ? corridorGuideRoutesDock(selected) : corridorDock(guided ? selected : projected, guided);
}

function corridorDialog(title, content) {
  $("#development-title").textContent = title;
  $("#development-dialog-body").innerHTML = content;
  if (!$("#development-dialog").open) $("#development-dialog").showModal();
}

function showCorridorRules() {
  const facts = Object.values(activeCorridorScenario.regions).map((region) => `<p>${localized(region.fact)} ${corridorSourceLink(region.source, tr("来源", "Source"))}</p>`).join("");
  const route = activeCorridorScenario.background?.route;
  const sources = Object.keys(activeCorridorScenario.sources ?? {}).map((id) => `<li>${corridorSourceLink(id)}</li>`).join("");
  corridorDialog(tr("走廊规则", "Corridor rules"), `<h3>${tr(`${corridorRegionCount()} 个地区，同一回合`, `${corridorRegionCount()} regions, one turn`)}</h3>
    <p>${tr("每年最多安排一项投资，可同时在建两项工程。你管理一个地区，其他地区参考上一年的需求和容量行动。每次结算同时更新各地预算和实际交付。",
      "Plan at most one investment per year and have up to two projects underway. You manage one region. Others act on the previous year’s demand and capacity. Each settlement updates all budgets and deliveries.")}</p>
    <p>${activeCorridorScenario.dispatch ? tr("先兑现已生效的预约。随后各货主轮流发运，每轮一批，每年轮换先发方。每组路线内先用成本较低且有余量的线路。",
      "Active bookings go first. Shippers then take one lot per pass, rotating the starting shipper each year. Within each group, cheaper available routes go first.")
      : activeCorridorScenario.freight ? tr("先为已生效的预约分配货运。余量由各货主轮流从可用的最低成本线路获得，每轮各发一批，每年轮换先发方。预约报价会根据另一方预期收益、舱位和可锁资金确定。",
      "Active bookings are filled first. Shippers then take one lot per pass on their cheapest available route. The starting shipper rotates each year. An offer depends on the partner’s projected return, capacity and the buyer’s hold.")
      : route ? tr(`先分配已生效的预约，再分配${localized(route.label)}。柔佛剩余订单从成本较低的路线开始分配，直到达到供货或通道上限。`,
      `Active bookings are filled first, followed by ${localized(route.label)}. Remaining Johor orders take the cheapest route until production or route capacity runs out.`)
      : tr("先分配已生效的预约，再处理大士港背景转运。剩下的柔佛订单先走成本较低的路线，受生产、通道与港口容量限制。",
        "Active bookings are filled first, then other Tuas transshipment. The remaining Johor orders take the cheapest route, subject to production and route capacity.")}</p>
    ${activeCorridorScenario.dispatch ? `<p>${tr("在货流页可为本地货物指定本年优先发运方向。预约先执行，其余货物在优先路线用满后自动分流。下一年会恢复按成本自动分流。",
      "Set this year’s dispatch preference for your own freight in the Freight tab. Bookings retain priority and overflow uses available routes. Each new year starts with automatic routing.")}</p>` : ""}
    ${activeCorridorScenario.power ? `<p>${tr("电力先于货运结算。基本用电优先分配，分给产业的电力限制相关工厂和港区今年能处理的批次。电费按调度量入账。",
      "Power clears before freight. Essential use has priority. Industry power limits the lots that affected factories and ports can handle. Power bills follow the dispatched amounts.")}</p>` : ""}
    ${activeCorridorScenario.industry ? `<p>${activeCorridorScenario.dispatch
      ? tr("每批电子成品需要一批部件。预约先执行，之后依次按优先发运路线、优先来源和总成本分配。只有部件到厂与成品出货都可行才占用运力并结算。部件到厂量与最终出口量分别统计。",
        "Each finished electronics lot needs one module lot. Bookings come first, followed by dispatch preference, sourcing preference and total cost. Both legs require capacity before settlement. Module receipts and final exports are counted separately.")
      : tr("每批电子成品需要一批部件。优先尝试你指定的部件来源，再比较可用组合的部件与出货总成本。两段都可行时一起占用运力，成交后同步记入买卖双方账目。部件到厂量与最终出口量分别统计。",
        "Each finished electronics lot needs one module lot. The game checks your preferred source first, then compares the combined cost of feasible sourcing and export routes. Both legs commit capacity together and completed trades update both sides. Module receipts and final exports are counted separately.")}</p>` : ""}
    ${Object.values(activeCorridorScenario.industry?.recipes ?? {}).some((recipe) => recipe.inputs)
      ? `<p>${tr("钢材每批各用一批铁矿和冶金煤，可分别选择来源。系统找到两种原料进厂与成品出货的可行组合后，才一起占用运力并结算。",
        "Each steel lot uses one lot of iron ore and one of metallurgical coal. Set their preferences separately. The game commits capacity and charges only when both materials and the finished lot can move together.")}</p>` : ""}
    ${activeCorridorScenario.warehouses ? `<p>${tr("先用可取得的当年货源，再在缺口时领用往年库存。选择优先动用可先领用已付款的库存。补库按各仓轮流安排，用本年订单分配后的剩余运力和可用余额。",
      "Use available current supplies first, then draw on paid stock for shortages. Use stock first reverses that priority. Warehouses take turns replenishing with the capacity and funds left after current orders.")}</p>` : ""}
    ${Object.values(activeCorridorScenario.industry?.recipes ?? {}).some((recipe) => recipe.additionalOutputs?.length)
      ? `<p>${tr("部分装配部件要先用晶圆封测。放行成品前，系统会逐段检查供货、加工和出货。每段分别使用运力并支付货款，结算会显示实际经过的供应链。",
        "Some assembly components first need wafers and packaging. The game checks each stage before shipping the final product. Each leg uses capacity and settles its invoice, and the report shows the supply chains used.")}</p>` : ""}
    ${activeCorridorScenario.cooperation ? `<p>${tr("共建提案在本年结算确认。双方须有可用资金，对方的预计净收益须覆盖出资与维护。签约时一次性出资，完工后持续提供运力并收取年度维护费。结局按实际年度收益判断是否回本。",
      "Joint proposals settle at year end. Both regions need available funds, and the partner expects to recover funding and upkeep. Accepted projects are funded once. They add capacity and incur upkeep after opening. The final result uses realized annual returns.")}</p>` : ""}
    <h3>${tr(`现实基础 · ${activeCorridorScenario.baselineYear}`, `Real-world baseline · ${activeCorridorScenario.baselineYear}`)}</h3>
    ${activeCorridorScenario.context ? `<p>${localized(activeCorridorScenario.context)}</p>` : ""}${facts}
    ${sources ? `<ul class="source-list">${sources}</ul>` : ""}
    ${activeCorridorScenario.calendarStart ? `<p class="fine">${tr("港口投运年份和吞吐量里程碑来自档案。底图使用现代地理资料，年度订单、工程与扰动是剧本设定。",
      "Port opening dates and throughput milestones come from historical records. The base map uses modern geography. Annual orders, projects and disruptions are scenario assumptions.")}</p>` : ""}
    <p class="fine">${tr("走廊线路为示意，货运批次、容量和预算点用于游戏模拟。", "Routes are schematic. Freight lots, capacity and budget points are game values.")}</p>`);
}

function corridorSaveList() {
  if (!activeCorridorScenario.branchSaves || !corridorSaveOptions.length) return "";
  const date = new Intl.DateTimeFormat(locale(), {month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit"});
  const rows = corridorSaveOptions.map(({side, branch, completedYears}) => {
    const id = branch?.id ?? "";
    const current = corridorRun?.side === side && (corridorRun.branch?.id ?? "") === id;
    const title = `${corridorRegionName(side)} · ${corridorSavedRunLabel(branch)}`;
    const progress = completedYears >= activeCorridorScenario.years ? tr("已结局", "Completed")
      : tr(`下一回合 ${corridorYearLabel(completedYears + 1)}`, `Next turn ${corridorYearLabel(completedYears + 1)}`);
    return `<li class="corridor-save-slot" data-save-slot="${id || "original"}" data-save-current="${current}">
      <div><strong>${title}</strong><small>${progress}${branch ? " · " + date.format(branch.createdAt) : ""}</small></div>
      ${current ? `<span>${tr("当前对局", "Current game")}</span>` : `<button type="button" class="secondary" data-corridor-action="switch-save"
        data-corridor-id="${id}" data-corridor-side="${side}">${tr("打开", "Open")}</button>`}</li>`;
  });
  return `<ul class="corridor-save-list" aria-label="${tr("已保存的对局", "Saved campaigns")}">${rows.join("")}</ul>`;
}

function showCorridorSaves(notice) {
  const pending = corridorImport;
  const branches = activeCorridorScenario.branchSaves;
  corridorDialog(tr("走廊存档", "Corridor saves"), `
    <p>${branches ? tr("可在这里切换原局与分支。导入或导出 JSON 可迁移所选对局。", "Switch between the original campaign and your branches. Import or export a JSON file to move a save.")
    : tr("每个剧本的各个开局在此浏览器各保留一局。导入或导出 JSON 可迁移整局进度。", "Each region in each campaign has one local save. Import or export a JSON file to move the whole campaign.")}</p>
    ${notice ? `<p class="development-notice" role="status">${escape(corridorReasonText(notice))}</p>` : ""}
    ${pending ? `<p><strong>${corridorRegionName(pending.game.side)}${branches ? " · " + corridorSavedRunLabel(pending.game.branch) : ""}</strong> · ${tr(`已结算 ${pending.game.completedYears} 年`, `${pending.game.completedYears} years settled`)}
      · ${tr("规则版本", "Rules")} ${corridorRulesVersion(activeCorridorScenario)}</p>
      ${pending.expected ? `<p>${pending.game.branch ? tr("确认后替换这个分支的存档。", "Confirm to replace this branch’s save.")
        : tr("确认后替换这个地区的原局存档。", "Confirm to replace the original save for this region.")}</p>` : ""}
      <button type="button" class="primary" data-corridor-action="confirm-import">${tr("确认导入", "Confirm import")}</button>` :
      `${corridorSaveList()}<div class="inline-actions">
        <button type="button" class="primary" data-corridor-action="export" ${corridorRun ? "" : "disabled"}>${tr("导出当前局", "Export campaign")}</button>
        <button type="button" class="secondary" data-corridor-action="pick-import">${tr("选择走廊存档", "Choose a corridor save")}</button>
        ${corridorRun ? `<button type="button" class="secondary" data-corridor-action="restart">${corridorRun.branch
          ? tr("重开本分支", "Restart branch") : tr("重新开局", "Restart")}</button>` : ""}
        ${atlasPlaytest?.entryButton() ?? ""}
        <input id="corridor-save-file" type="file" accept=".json,application/json" hidden>
      </div>`}`);
}

async function openCorridorSaves() {
  corridorImport = null;
  corridorForkRequest = null;
  corridorSaveOptions = [];
  if (corridorView.tab === "replay") {
    stopCorridorReplay();
    renderCorridor({keepScroll: true});
  }
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  const result = scenario.branchSaves ? await useCorridorStorage(async () => ({options: await listCorridorSaves(scenario, run?.side)})) : {};
  if (!result || state.mode !== "corridor" || activeCorridorScenario !== scenario || corridorRun !== run) return;
  corridorSaveOptions = result.options ?? [];
  showCorridorSaves(result.reason);
}

function openSavedCorridor(result) {
  activateCorridor(result);
  $("#development-dialog").close();
  state.open = true;
  renderCorridor();
  focusCorridor();
  $(".corridor-tabs button[aria-pressed='true']")?.focus({preventScroll: true});
}

async function switchCorridorSave(side, id) {
  const scenario = activeCorridorScenario;
  const saved = corridorSaveOptions.find((entry) => entry.side === side && (entry.branch?.id ?? "") === id);
  if (!saved || !scenario.branchSaves || !$("#development-dialog").open) return;
  const result = await useCorridorStorage(() => readCorridorSlot(side, false, scenario, undefined, saved.branch?.id));
  if (!result || state.mode !== "corridor" || activeCorridorScenario !== scenario || !$("#development-dialog").open) return;
  if (result.game) openSavedCorridor(result);
  else showCorridorSaves(result.reason ?? "missing-save");
}

function showCorridorFork(year, notice) {
  const title = tr(`从${corridorYearLabel(year)}另开一局`, `Start a branch from ${corridorYearLabel(year)}`);
  const history = year === 1 ? tr("分支使用同一个开局和市场日历，从第 1 年开始。", "Start in Year 1 with the same region and market calendar.")
    : tr(`前 ${year - 1} 年的结算、工程和协议会带入分支。你可以重做${corridorYearLabel(year)}的决定。`,
      `The first ${year - 1} years of accounts, projects and agreements carry over. Make your choices again in ${corridorYearLabel(year)}.`);
  const {side, history: reports} = corridorRun;
  const opening = reports[year - 1].opening[side];
  const booking = reports[year - 2]?.nextReservation;
  const hold = booking?.buyer === side ? `<div class="corridor-limit"><span>${tr("预约锁款", "Held for bookings")}</span>
    <strong>${budgetPoints(booking.held)}</strong></div>` : "";
  corridorDialog(title, `<p>${history}</p><div class="corridor-limit"><span>${tr("本地期初预算", "Local opening budget")}</span>
    <strong>${budgetPoints(opening)}</strong></div>${hold}
    <p>${tr("原局和分支分别保存，可在「存档」切换。", "Both campaigns are saved separately. Switch between them in Saves.")}</p>
    ${notice ? `<p class="development-notice" role="status">${escape(corridorReasonText(notice))}</p>` : ""}
    <button type="button" class="primary" data-corridor-action="confirm-fork">${tr("创建分支", "Create branch")}</button>`);
}

async function createCorridorFork() {
  const request = corridorForkRequest;
  const scenario = activeCorridorScenario;
  if (!request || request.run !== corridorRun || corridorView.tab !== "replay" || !$("#development-dialog").open) return;
  const button = $('[data-corridor-action="confirm-fork"]');
  button.disabled = true;
  button.textContent = tr("正在创建…", "Creating…");
  const result = await useCorridorStorage(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const branch = forkCorridor(request.run, request.year, newDevelopmentId(), Date.now(), scenario);
    return branch ? replaceCorridor(null, branch, scenario) : {reason: "invalid-save"};
  });
  if (!result || corridorRun !== request.run || activeCorridorScenario !== scenario || state.mode !== "corridor" || !$("#development-dialog").open) return;
  if (result.reason) { showCorridorFork(request.year, result.reason); return; }
  corridorForkRequest = null;
  openSavedCorridor(result);
}

async function previewCorridorImport(file) {
  if (!file) return;
  corridorImport = null;
  const scenario = activeCorridorScenario;
  const result = await useCorridorStorage(async () => {
    let game;
    try {
      const record = file.size <= 1048576 && JSON.parse(await file.text());
      if (record?.scenarioId && record.scenarioId !== scenario.id) return {reason: "wrong-campaign"};
      game = restoreCorridor(record, scenario);
    } catch { game = null; }
    if (!game) return {reason: "invalid-save"};
    const existing = await readCorridorSlot(game.side, false, scenario, undefined, game.branch?.id);
    return existing.reason ? existing : {preview: {game, expected: existing.game}};
  });
  if (!result || activeCorridorScenario !== scenario || state.mode !== "corridor" || !$("#development-dialog").open) return;
  corridorImport = result.preview;
  showCorridorSaves(result.reason);
}

async function submitCorridorAction(type, project, nextTab, followup) {
  const route = nextTab === "network" ? corridorPlannerRouteSelection() : null;
  const offer = activeCorridorScenario.freight && type === "request" ? selectedCorridorOffer() : undefined;
  const command = corridorCommand(corridorRun, newDevelopmentId(), type, project, offer);
  if (followup) command.followup = followup;
  const result = await useCorridorStorage(() => commitCorridor(corridorRun, command, activeCorridorScenario));
  if (!result) return;
  if (result.game) {
    const replaced = corridorRun.runId !== result.game.runId;
    corridorRun = result.game;
    if (replaced) {
      corridorView.routeReview = null;
      corridorView.capacityReview = null;
      if (corridorView.goal) corridorView.goal = loadCorridorGoalFocus();
    }
    if (!corridorRun.branch) corridorSaves.set(corridorRun.side, corridorRun);
    corridorView.durable = result.durable;
  }
  corridorView.notice = result.reason ?? null;
  if (!result.reason) {
    if (type === "advance") {
      if (atlasPlaytest && result.durable && result.write) {
        await atlasPlaytest.observe("settlement", result.game, activeCorridorScenario.id);
      }
      const guided = ["guide", "challenge"].includes(corridorView.tab);
      if (corridorView.layer === "opening-impact") corridorView.layer = "flow";
      Object.assign(corridorView, {tab: guided ? corridorView.tab : "report", year: guided ? null : corridorRun.completedYears,
        selection: null, routeReview: null, capacityReview: null, guideRoutes: false});
      $("#development-announcement").textContent = tr(`${corridorRegionCount()} 地已同步结算 ${corridorYearLabel(corridorRun.completedYears)}`,
        `${corridorRegionCount()} regions settled ${corridorYearLabel(corridorRun.completedYears)}`);
    } else {
      corridorView.year = null;
      if (nextTab) {
        corridorView.tab = nextTab;
        corridorView.selection = route;
        if (nextTab === "booking") corridorView.cooperationMode = type === "request" ? "bookings" : "projects";
        if (nextTab === "power") corridorView.layer = "power";
      }
      $("#development-announcement").textContent = tr("已保存本年安排", "This year’s plan is saved");
    }
    state.open = true;
  }
  renderCorridor({keepScroll: type !== "advance" && !nextTab});
  if (!result.reason && ["order", "cancel"].includes(type) && corridorView.tab === "network" &&
      corridorView.selection?.type === "corridor-node" && corridorFacilityScene(corridorView.selection.id)) {
    const plot = "plot/" + activeCorridorScenario.projects[project].plot;
    const card = $(`.corridor-worksite-card[data-corridor-id="${CSS.escape(plot)}"]`);
    card?.scrollIntoView({block: "nearest"});
    card?.focus({preventScroll: true});
  }
  if (!result.reason && route) $("#corridor-route-heading")?.focus({preventScroll: true});
  if (!result.reason && followup) $("#corridor-followup-heading")?.focus({preventScroll: true});
  if (!result.reason && type === "advance" && corridorView.tab === "report") {
    const followup = $(`[data-plan-year="${corridorYear(corridorRun)}"]`);
    if (followup) {
      if (matchMedia("(max-width: 650px)").matches) followup.scrollIntoView({block: "start"});
      followup.querySelector("h3")?.focus({preventScroll: true});
    } else if ($(".corridor-early-result")) $(".corridor-report-head h2")?.focus({preventScroll: true});
  }
  if (!result.reason && state.mode === "corridor" && corridorView.tab === "guide") {
    if (type === "advance") $("#corridor-guide-heading")?.focus({preventScroll: true});
    else if (type === "order" || type === "request") $("#development-dock .advance-button")?.focus({preventScroll: true});
    else if (type === "cancel") $(".corridor-guide [data-corridor-action='order']")?.focus({preventScroll: true});
    else if (type === "withdraw") $(".corridor-guide [data-corridor-action='request']")?.focus({preventScroll: true});
  }
  if (!result.reason && state.mode === "corridor" && corridorView.tab === "challenge") {
    if (type === "advance") $("#corridor-challenge-heading")?.focus({preventScroll: true});
    else $("#corridor-challenge-next")?.focus({preventScroll: true});
  }
}

function corridorBudgetOrigin() {
  const {tab, year, layer, selection} = corridorView;
  return {tab, year, layer, selection, scroll: $("#inspector").scrollTop};
}

async function openCorridorBudget() {
  const run = corridorRun;
  const origin = corridorBudgetOrigin();
  const button = $('[data-corridor-action="budget-open"]');
  if (!button || button.disabled) return;
  const active = () => corridorRun === run && state.mode === "corridor" && corridorView.tab === origin.tab &&
    corridorView.year === origin.year && button.isConnected;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    await loadCorridorAsset("corridor-budget-view.js");
    if (!active()) return;
    Object.assign(corridorView, {tab: "budget", layer: "flow", selection: null, notice: null, budget: {origin, side: run.side}});
    renderCorridor();
    $("#corridor-budget-heading")?.focus({preventScroll: true});
  } catch {
    if (active()) {
      corridorView.notice = "budget-load";
      renderCorridor({keepScroll: true});
      $('[data-corridor-action="budget-open"]')?.focus({preventScroll: true});
    }
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }
}

async function openCorridorPlanner(type, data) {
  if (!corridorRun || corridorFinished(corridorRun, activeCorridorScenario)) return;
  const run = corridorRun;
  const tab = corridorView.tab;
  const selection = corridorView.selection;
  const reportYear = corridorView.year;
  const bookingComparison = type === "booking" || type === "feeder";
  const button = bookingComparison ? $(type === "feeder" ? "#corridor-feeder-comparison" : "#corridor-booking-review") : null;
  if (bookingComparison && (!button || button.disabled)) return;
  const buttonLabel = button?.textContent;
  const active = () => corridorRun === run && corridorView.tab === tab && state.mode === "corridor" &&
    (type !== "route" || selection === corridorView.selection) && (type !== "local" || reportYear === corridorView.year) &&
    (tab !== "budget" || (reportYear === corridorView.year && corridorView.budget?.side === run.side)) &&
    (!button || button.isConnected);
  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = tr("正在推演…", "Calculating…");
  }
  try {
    await Promise.all(["corridor-planning.js", "corridor-planning-view.js", "corridor-planning.css", "corridor-forecast.js"].map(loadCorridorAsset));
    if (!active()) return;
    if (bookingComparison) {
      const offer = selectedCorridorOffer();
      const expansion = type === "feeder" ? corridorFeederExpansionOffer(activeCorridorScenario, run, offer, corridorView.jointOffer) : null;
      if (type === "booking" || expansion) await startCorridorBookingReview(offer, active, expansion);
    } else if (startCorridorPlanner(type, data)) {
      corridorView.notice = null;
      renderCorridor();
      $(type === "local" ? "#corridor-local-plan-heading" : "#corridor-plan-b")?.focus({preventScroll: true});
    } else if (type === "local") {
      corridorView.notice = "local-plans-unavailable";
      renderCorridor({keepScroll: true});
      $(`.corridor-local-decision [data-corridor-product="${CSS.escape(data.corridorProduct ?? "")}"]`)?.focus({preventScroll: true});
    }
  } catch {
    if (active()) {
      corridorView.notice = button ? "booking-review-load" : "planner-load";
      renderCorridor({keepScroll: Boolean(button)});
    }
  } finally {
    if (button?.isConnected) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.textContent = buttonLabel;
    }
  }
}

async function openCorridorContractImpact(group, year) {
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const {tab, year: selectedYear, marketYear} = corridorView;
  if (!run || !["market", "report"].includes(tab) || !Object.hasOwn(scenario?.contractMarkets?.groups ?? {}, group) ||
    !Number.isInteger(year) || year < 1 || year > Math.min(scenario.years, corridorYear(run))) return;
  const current = () => state.mode === "corridor" && run === corridorRun && scenario === activeCorridorScenario &&
    tab === corridorView.tab && selectedYear === corridorView.year && marketYear === corridorView.marketYear;
  try {
    await Promise.all(["corridor-forecast.js", "corridor-contract-impact-view.js"].map(loadCorridorAsset));
  } catch {
    if (current()) {
      corridorView.notice = "contract-impact-load";
      renderCorridor({keepScroll: true});
    }
    return;
  }
  if (current()) await showCorridorContractImpact(scenario, run, year, group);
}

async function openCorridorReplay(year) {
  const run = corridorRun;
  if (!run || !corridorView.goal || !corridorFinished(run, activeCorridorScenario) || !run.history[year - 1]) return;
  const active = () => state.mode === "corridor" && corridorView.tab === "report" && corridorRun === run;
  try {
    await Promise.all(["corridor-replay.js", "corridor-replay-comparison.js", "corridor-replay.css"].map(loadCorridorAsset));
  } catch {
    if (active()) {
      corridorView.notice = "replay-load";
      renderCorridor({keepScroll: true});
    }
    return;
  }
  if (active()) startCorridorReplay(year);
}

async function openCorridorOpening() {
  const scenario = activeCorridorScenario;
  const {theater, pickedRegion} = corridorView;
  const active = () => state.mode === "corridor" && corridorPickerActive() && scenario === activeCorridorScenario
    && theater === corridorView.theater && pickedRegion === corridorView.pickedRegion && !corridorView.opening;
  try {
    await Promise.all(["corridor-planning.js", "corridor-opening.js", "corridor-opening-view.js", "corridor-opening.css",
      "corridor-forecast.js"].map(loadCorridorAsset));
  } catch {
    if (active()) {
      corridorView.notice = "opening-load";
      renderCorridor();
    }
    return;
  }
  if (active()) {
    corridorView.notice = null;
    startCorridorOpening();
  }
}

async function openCorridorStatistics() {
  const button = $("#corridor-real-data");
  const dialog = $("#development-dialog");
  if (!button || button.hasAttribute("aria-busy") || dialog.open) return;
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  const {tab, selection, theater, pickedRegion, opening} = corridorView;
  const current = () => state.mode === "corridor" && scenario === activeCorridorScenario && run === corridorRun &&
    tab === corridorView.tab && selection === corridorView.selection && theater === corridorView.theater &&
    pickedRegion === corridorView.pickedRegion && opening === corridorView.opening && !dialog.open;
  button.setAttribute("aria-busy", "true");
  try {
    await loadCorridorAsset("corridor-statistics.js");
  } catch {
    if (current()) {
      corridorView.notice = "real-data-load";
      renderCorridor({keepScroll: true});
      $("#corridor-real-data")?.focus({preventScroll: true});
    }
    return;
  } finally {
    button.removeAttribute("aria-busy");
  }
  if (current()) {
    if (corridorView.notice === "real-data-load") {
      corridorView.notice = null;
      renderCorridor({keepScroll: true});
    }
    $("#corridor-real-data")?.focus({preventScroll: true});
    showCorridorStatStudy();
  }
}

async function handleCorridorAction(action, data = {}) {
  if (corridorBusy || openingCorridor || state.mode !== "corridor") return;
  const id = data.corridorId;
  if (action === "real-data") {
    await openCorridorStatistics();
  } else if (action === "budget-open" && corridorRun && ["plan", "report"].includes(corridorView.tab) &&
      activeCorridorScenario.id === mainCorridorScenarioId) {
    await openCorridorBudget();
  } else if (action === "budget-back" && corridorView.tab === "budget") {
    closeCorridorBudget();
  } else if (action === "open-opening" && corridorPickerActive() && activeCorridorScenario.marketCycles
      && activeCorridorScenario.developmentPaths) {
    await openCorridorOpening();
  } else if (corridorView.opening && ["close-opening", "retry-opening", "opening-year", "opening-route"].includes(action)) {
    corridorOpeningAction(action, data);
  } else if ((action === "pick-theater" || action === "pick-region") && corridorPickerActive()) {
    selectCorridorPlace({type: action === "pick-theater" ? "corridor-theater" : "corridor-region", id});
  } else if (action === "start" || action === "guide-start") {
    const guided = action === "guide-start" && corridorView.welcome && activeCorridorScenario.id === guideScenarioId;
    if (action === "guide-start" && !guided) return;
    const side = guided ? corridorGuideSide : data.corridorSide;
    const opening = data.corridorOpening ? corridorView.opening : null;
    const saved = corridorSaves.has(side);
    if (data.corridorOpening && (!opening?.sides.includes(side) || (!opening.results && !saved))) return;
    const seed = opening?.catalog.get(opening.market).seed;
    const result = await useCorridorStorage(() => readCorridorSlot(side, true, activeCorridorScenario, seed));
    if (!result) return;
    if (corridorPickerActive() && !result.game && result.reason) {
      corridorView.notice = result.reason;
      renderCorridor();
      return;
    }
    activateCorridor(result, {guided, welcome: guided});
    if (atlasPlaytest && result.durable && result.write) {
      if (guided && Object.hasOwn(data, "playtestEnroll")) await atlasPlaytest.enroll(result.game);
      else await atlasPlaytest.observe("new-game", result.game, activeCorridorScenario.id);
    }
    if (opening && !saved && result.game && result.game.seed !== seed) corridorView.notice = "opening-existing";
    state.open = true;
    renderCorridor();
    focusCorridor();
    if (guided || opening) $("#corridor-guide-heading, .corridor-tabs button[aria-pressed='true']")?.focus({preventScroll: true});
  } else if (action === "guide-routes") {
    openCorridorGuideRoutes(data.corridorYear ? Number(data.corridorYear) : null);
  } else if (action === "guide-routes-back" && corridorView.tab === "guide" && corridorView.guideRoutes) {
    Object.assign(corridorView, {guideRoutes: false, selection: null, year: null});
    renderCorridor();
    focusCorridor();
    $("#corridor-guide-heading")?.focus({preventScroll: true});
  } else if (action === "guide-continue" && corridorGuideAvailable()) {
    setCorridorGuideRun("");
    Object.assign(corridorView, {tab: "plan", selection: null, year: null, guideRoutes: false});
    state.open = true;
    renderCorridor();
    $(".corridor-tabs button[aria-pressed='true']")?.focus({preventScroll: true});
  } else if (action === "challenge-continue" && corridorView.tab === "challenge") {
    const challenge = activeCorridorChallenge();
    if (challenge && corridorRun.completedYears === challenge.lastYear) continueCorridorChallenge(challenge);
  } else if (action === "challenge-stock" && corridorView.tab === "challenge") {
    const challenge = activeCorridorChallenge();
    if (challenge?.warehouse && corridorYear(corridorRun) < challenge.lastYear &&
        Object.hasOwn(corridorReserveChallengeModes, id) &&
        id !== (corridorRun.stockPlans[challenge.warehouse] ?? "standby")) {
      await submitCorridorAction("stock", {warehouse: challenge.warehouse, choice: id});
    }
  } else if (action === "single") {
    setAtlasMode("develop", false);
    await handleDevelopmentAction({devAction: "regions"});
  } else if (action === "regions") {
    await openCorridor(false, activeCorridorScenario.id);
  } else if (action === "theater" && !corridorRun && Object.hasOwn(activeCorridorScenario.theaters ?? {}, id)) {
    corridorView.theater = id;
    corridorView.area = id;
    renderCorridor({keepScroll: true});
    focusCorridor();
    $(".corridor-theaters [aria-pressed='true']")?.focus({preventScroll: true});
  } else if (action === "rules") {
    showCorridorRules();
  } else if (action === "saves") {
    await openCorridorSaves();
  } else if (action === "playtest-review") {
    if (atlasPlaytest) await atlasPlaytest.open();
  } else if (action === "switch-save") {
    await switchCorridorSave(data.corridorSide, id);
  } else if (action === "export" && corridorRun) {
    const branch = corridorRun.branch ? `-branch-${corridorRun.branch.id.slice(0, 8)}` : "";
    downloadAtlasJson(`apac-${activeCorridorScenario.id}-${corridorRun.side}${branch}-year-${corridorRun.completedYears}.json`,
      corridorRecord(corridorRun, activeCorridorScenario));
  } else if (action === "pick-import") {
    $("#corridor-save-file")?.click();
  } else if ((action === "confirm-import" && corridorImport) || (action === "confirm-restart" && corridorRun)) {
    const scenario = activeCorridorScenario;
    const {game, expected} = action === "confirm-import" ? corridorImport
      : {game: corridorRun.branch ? corridorBranchStart(corridorRun, corridorRun.branch, newDevelopmentId(), scenario)
        : corridorIdentity(corridorRun.side, scenario), expected: corridorRun};
    const result = game ? await useCorridorStorage(() => replaceCorridor(expected, game, scenario)) : {reason: "invalid-save"};
    if (!result || activeCorridorScenario !== scenario || state.mode !== "corridor" || !$("#development-dialog").open) return;
    corridorImport = null;
    if (result.reason) { showCorridorSaves(result.reason); return; }
    if (action === "confirm-restart" && atlasPlaytest && result.durable && result.write) {
      await atlasPlaytest.observe("new-game", result.game, scenario.id);
    }
    openSavedCorridor(result);
  } else if (action === "restart" && corridorRun) {
    const branch = corridorRun.branch;
    const year = branch && corridorYearLabel(branch.year);
    corridorDialog(branch ? tr("重开本分支", "Restart branch") : tr("重新开局", "Restart campaign"),
      `<p>${branch ? tr(`本分支将回到${year}开始时的状态。`, `This branch will restart at the beginning of ${year}.`)
        : tr("确认替换本侧走廊的存档？", "Replace this side’s corridor save?")}</p>
      <button type="button" class="primary" data-corridor-action="confirm-restart">${tr("确认重新开局", "Confirm restart")}</button>`);
  } else if (action === "opening-map") {
    toggleCorridorOpeningMap();
  } else if (action === "capacity-map" && corridorRun) {
    openCorridorEventImpact();
  } else if (action === "capacity-back") {
    returnCorridorEventImpact();
  } else if (action === "capacity-response" && corridorView.tab === "capacity-impact" &&
      corridorView.selection?.id === id && corridorCurrentRoute(id)) {
    corridorView.capacityReview.route = id;
    Object.assign(corridorView, {tab: "network", layer: "flow"});
    openCurrentCorridorRoute(id);
  } else if (action === "route" || action === "locate-route") {
    selectCorridorPlace({type: "corridor-route", id}, action === "locate-route");
  } else if (action === "regional-segment") {
    selectCorridorPlace({type: "corridor-segment", id}, true);
  } else if (action === "route-booking" && corridorRun && activeCorridorScenario.freight) {
    const offer = corridorPriorityOffer(id, corridorYear(corridorRun), corridorView.capacityReview?.route === id);
    if (!offer) return;
    Object.assign(corridorView, {offer, tab: "booking", cooperationMode: "bookings", year: null});
    renderCorridor();
    $("#corridor-offer")?.focus({preventScroll: true});
  } else if (action === "route-investments") {
    const heading = $("#corridor-route-investments-heading");
    heading?.scrollIntoView({block: "start"});
    heading?.focus({preventScroll: true});
  } else if (action === "route-current" && (corridorView.tab === "network" ||
      (corridorView.tab === "report" && corridorView.layer === "opening-impact")) &&
      corridorView.selection?.type === "corridor-route" && id === corridorView.selection.id) {
    openCurrentCorridorRoute(id);
  } else if (action === "route-current-back" && corridorView.tab === "network") {
    returnToOpeningRoute();
  } else if (action === "facility-closeup" && corridorRun) {
    focusCorridorFacility(id);
  } else if (action === "facility-plot") {
    selectCorridorPlace({type: "corridor-worksite", id}, true);
  } else if (action === "facility-opened" && corridorView.tab === "report" && corridorFacilityScene(id)) {
    if (corridorView.layer === "opening-impact") corridorView.layer = "flow";
    focusCorridorFacility(id);
    selectCorridorPlace({type: "corridor-worksite", id: data.corridorPlot});
  } else if (["facility-plots-all", "facility-current"].includes(action) && corridorView.tab === "network" &&
      corridorView.selection?.type === "corridor-node" && corridorFacilityScene(corridorView.selection.id)) {
    const {type, id} = corridorView.selection;
    corridorView.selection = {type, id};
    if (action === "facility-current") corridorView.year = null;
    renderCorridor();
    $("#corridor-facility-heading")?.focus({preventScroll: true});
  } else if (action === "regional-map" && activeCorridorScenario.cooperation?.regionalReview) {
    corridorView.layer = "flow";
    selectCorridorPlace({type: "corridor-node", id}, true);
  } else if (action === "stage-invitation" && corridorRun && activeCorridorScenario.cooperation?.regionalOffers &&
      !corridorRun.draft.joint && !corridorFinished(corridorRun, activeCorridorScenario)) {
    const offer = corridorResolve(corridorRun, activeCorridorScenario).cooperation.invitation;
    const contribution = Number(data.corridorShare);
    if (offer?.id === id && offer.terms.some((term) => term.contribution === contribution && !term.reason)) {
      await submitCorridorAction("co-invest", {id, contribution});
      $(".corridor-invitation [data-corridor-action='withdraw-co-invest']")?.focus({preventScroll: true});
    }
  } else if (action === "open-planner") {
    await openCorridorPlanner(id, data);
  } else if ((action === "booking-review" || action === "feeder-comparison") && corridorView.tab === "booking") {
    await openCorridorPlanner(action === "feeder-comparison" ? "feeder" : "booking", data);
  } else if (action === "contract-impact") {
    await openCorridorContractImpact(id, Number(data.corridorYear));
  } else if (corridorView.tab === "contract-impact" && action === "contract-impact-back") {
    closeCorridorContractImpact();
  } else if (corridorView.tab === "contract-impact" && action === "contract-impact-retry") {
    await calculateCorridorContractImpact(corridorView.contractImpact);
  } else if (corridorView.tab === "contract-impact" && action === "contract-impact-current") {
    openCurrentCorridorRoute(id);
  } else if (action === "open-replay" && corridorView.tab === "report") {
    await openCorridorReplay(Number(id));
  } else if (corridorView.tab === "replay" && action === "replay-toggle") {
    toggleCorridorReplay();
  } else if (corridorView.tab === "replay" && action === "replay-year") {
    selectCorridorReplayYear(Number(id), data.corridorReplayJump === "true");
  } else if (corridorView.tab === "replay" && activeCorridorScenario.branchSaves &&
      ["replay-compare", "replay-compare-load", "replay-compare-exit"].includes(action)) {
    await handleCorridorReplayComparison(action, id);
  } else if (corridorView.tab === "replay" && action === "fork-year" && activeCorridorScenario.branchSaves) {
    stopCorridorReplay();
    renderCorridorReplay();
    corridorForkRequest = {run: corridorRun, year: corridorView.year};
    showCorridorFork(corridorForkRequest.year);
  } else if (action === "confirm-fork") {
    await createCorridorFork();
  } else if (corridorView.tab === "replay" && action === "replay-report") {
    corridorView.tab = "report";
    corridorView.selection = null;
    renderCorridor();
    $("#corridor-report-year")?.focus({preventScroll: true});
  } else if (corridorView.goal && corridorView.tab === "strategy" && action === "goal-focus") {
    if (!corridorGoalIds(activeCorridorScenario, corridorRun.side).includes(id)) return;
    saveCorridorGoalFocus(id);
    renderCorridor({keepScroll: true});
    $(".corridor-goal-choices [aria-pressed='true']")?.focus({preventScroll: true});
    if (matchMedia("(max-width: 650px)").matches) $(".corridor-goal-progress > strong")?.scrollIntoView({block: "nearest"});
  } else if (corridorView.goal && corridorView.tab === "strategy" && action === "goal-research") {
    const card = document.getElementById("corridor-technology-" + id);
    if (!card) return;
    card.closest("details").open = true;
    card.focus();
  } else if (corridorView.tab === "planner" && action === "extend-forecast") {
    await extendCorridorForecast();
  } else if (corridorView.tab === "planner" && action === "forecast-year") {
    updateCorridorPlanner("corridor-plan-year", id);
  } else if (corridorRun && activeCorridorScenario.marketCycles && (action === "market-cycle" || action === "market-map")) {
    const year = Number(id);
    if (!Number.isInteger(year) || year < 1 || year > activeCorridorScenario.years) return;
    const locating = action === "market-map";
    corridorView.marketYear = year;
    corridorView.tab = "market";
    corridorView.year = null;
    state.open = true;
    if (locating) {
      const {condition} = corridorMarketSchedule(activeCorridorScenario, corridorRun.seed).find(({last}) => year <= last);
      corridorView.area = condition.focus;
      corridorView.layer = "flow";
    }
    renderCorridor({keepScroll: locating});
    if (locating) focusCorridor();
    const control = data.corridorContractReview ? "#corridor-contract-review"
      : locating ? '[data-corridor-action="market-map"]' : '.corridor-market-dates [aria-pressed="true"]';
    $(control)?.focus({preventScroll: true});
  } else if (action === "apply-planner" && corridorView.tab === "planner") {
    await applyCorridorPlanner(id);
  } else if (action === "followup-order" && corridorRun && ["plan", "report"].includes(corridorView.tab)) {
    const order = corridorFollowupOrder();
    if (order?.followup !== id || order.year + 1 !== corridorYear(corridorRun)) return;
    await submitCorridorAction("order", id, "plan");
    $("#corridor-followup-heading")?.focus({preventScroll: true});
  } else if (action === "local-plan-preset" && corridorView.tab === "planner") {
    const key = corridorView.planner.local?.groups[id]?.[0];
    if (key) updateCorridorPlanner("corridor-plan-b", key);
  } else if (action === "local-plan-back" && corridorView.tab === "planner" && corridorView.planner.local) {
    const {product, origin} = corridorView.planner.local;
    Object.assign(corridorView, {tab: "report", year: origin.year, layer: origin.layer, selection: origin.selection, planner: null});
    renderCorridor();
    $("#inspector").scrollTop = origin.scroll;
    $(`.corridor-local-decision [data-corridor-product="${CSS.escape(product)}"]`)?.focus({preventScroll: true});
  } else if (corridorRun && activeCorridorScenario.dispatch && action === "dispatch") {
    await submitCorridorAction("dispatch", id);
    $("#corridor-dispatch-choice")?.focus({preventScroll: true});
  } else if (corridorRun && activeCorridorScenario.power && action === "power-plan") {
    await submitCorridorAction("power-plan", id);
    $("#corridor-power-choice")?.focus({preventScroll: true});
  } else if (action === "fit") {
    corridorView.area = "overview";
    renderCorridor({keepScroll: true});
    focusCorridor();
  } else if (corridorRun && activeCorridorScenario.cooperation && (action === "open-joint" || action === "cooperation-mode")) {
    if (action === "open-joint" && !corridorRun.draft.joint) selectCorridorJoint(id);
    corridorView.tab = "booking";
    const regional = id === "regional" && activeCorridorScenario.cooperation.regionalReview;
    const offers = id === "offers" && activeCorridorScenario.cooperation.regionalOffers;
    const record = id === "record" && activeCorridorScenario.cooperation.trackRecord;
    corridorView.cooperationMode = action === "cooperation-mode" && (id === "bookings" || regional || offers || record) ? id : "projects";
    corridorView.year = null;
    renderCorridor();
    $(".corridor-cooperation-modes [aria-pressed='true']")?.focus({preventScroll: true});
  } else if (action === "tab" && id === "budget") {
    if (corridorView.tab === "planner" && corridorView.planner?.budgetOrigin) returnToCorridorBudget();
  } else if (corridorRun && (action === "tab" || action === "result")) {
    if (id === "guide" && !corridorGuideAvailable()) return;
    const returningToOffer = id === "booking" && corridorView.tab === "planner" && corridorView.planner?.type === "booking";
    const offerControl = corridorView.planner?.b === "feeder-expansion" ? "#corridor-feeder-comparison" : "#corridor-booking-review";
    const route = id === "network" ? corridorPlannerRouteSelection() : null;
    corridorView.tab = action === "result" ? "report" : id;
    if (action === "result") corridorView.year = activeCorridorScenario.years;
    if (id === "plan" || id === "booking" || id === "guide") corridorView.year = null;
    if (id === "network") {
      corridorView.selection = route;
      corridorView.year = null;
      if (corridorView.layer === "power") corridorView.layer = "flow";
    }
    if (id === "power") {
      corridorView.selection = null;
      corridorView.year = null;
      corridorView.layer = "power";
      corridorView.area = activeCorridorScenario.openingTheater;
    }
    state.open = true;
    renderCorridor();
    if (route) $("#corridor-route-heading")?.focus({preventScroll: true});
    if (returningToOffer) $(offerControl)?.focus({preventScroll: true});
    if (id === "guide") $("#corridor-guide-heading")?.focus({preventScroll: true});
    if (id === "power") focusCorridor();
    if (corridorView.goal && (id === "strategy" || id === "plan" || id === "power")) {
      $('.corridor-tabs button[aria-pressed="true"]')?.focus({preventScroll: true});
    }
  } else if (corridorRun && (corridorActions.includes(action) || (activeCorridorScenario.strategy && corridorLongActions.includes(action))
    || (activeCorridorScenario.cooperation && corridorJointActions.includes(action)))) {
    await submitCorridorAction(action, action === "co-invest" ? corridorJointOffer() : id);
  }
}
