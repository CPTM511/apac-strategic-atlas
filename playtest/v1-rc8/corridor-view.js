let corridorRun;
let activeCorridorScenario;
let corridorImport;
let corridorSaveOptions = [];
let corridorForkRequest;
let corridorBusy = false;
const corridorSaves = new Map();
const corridorView = {tab: "plan", layer: "flow", area: "overview", selection: null, offer: null, year: null, notice: null, durable: true,
  cooperationMode: "projects", jointOffer: null, planner: null, theater: null, pickedRegion: null, welcome: null, opening: null, goal: null,
  powerFacilityOrigin: null, receiptBefore: null};
const corridorTabs = {plan: ["建设", "Build"], network: ["货流与两地", "Routes & regions"],
  booking: ["运力预约", "Bookings"], report: ["战报", "Reports"]};
const corridorLayers = {geography: ["实际地理", "Geography"], flow: ["回合货流", "Freight flows"], load: ["运力负荷", "Capacity load"]};
const corridorCapacityMapColors = {route: "#ffe1a3", alternative: "#a2e1d3", stage: "#ffae93", background: "#a6b4ac"};
const corridorMapChangeColors = {up: "#92ecd3", down: "#ffa987", same: "#b9cbc2"};
const corridorOrderPlannerTrigger = '#inspector [data-corridor-action="open-planner"][data-corridor-id="orders"]';
const corridorCapacityOrderPlannerTrigger = "#corridor-capacity-order-compare";
const corridorClosingTrigger = (origin) => origin === "closing-dock" ? '#development-dock [data-corridor-origin="closing-dock"]'
  : origin ? `#inspector [data-corridor-id="closing"][data-corridor-origin="${CSS.escape(origin)}"]`
    : '.corridor-closing-entry [data-corridor-id="closing"]';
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
  "feeder-pause-unavailable": ["支线尚不可安排停航。", "A pause is unavailable for this feeder."],
  "feeder-pause-booked": ["本年有已签舱位，支线照常开航。", "Booked slots keep the feeder in service this year."],
  capacity: ["预计无法兑现预约名额。", "No bookable capacity is expected to be available."],
  "invalid-command": ["当前无法提交这条指令。", "This action is unavailable in the current year."],
  "local-plans-unavailable": ["本年没有可比较的本地建设、通道或发运调整。", "No local construction, capacity or dispatch changes are available this year."],
  "research-prerequisite": ["先完成前置科技。", "Complete the prerequisite research first."],
  "project-prerequisite": ["先让同一路线的一期工程投运。", "Bring phase one of the same path into operation first."],
  "project-operation-unavailable": ["已投运的本地二期才能安排待命。", "Set standby for your own operating expansion."],
  "hazard-unavailable": ["此开局没有这项灾害工程。", "This campaign does not offer these disaster works."],
  "hazard-repair": ["发生受损且仍在恢复期时可以安排抢修。", "Emergency repairs are available while the facility is recovering from damage."],
  "hazard-aid-unavailable": ["复产报价在受灾当年向受影响的贸易伙伴开放。", "Restart offers open to affected trading partners in the year of the disaster."],
  "hazard-aid-partner-budget": ["对方本年可用资金不足以支付分摊。", "The partner has too little available cash for its share."],
  "hazard-aid-no-gain": ["按本年安排，临时复产预计无法增加这条供应线的交付。", "The restart is projected to deliver no additional lots on this supply link."],
  "hazard-aid-partner-return": ["对方预计新增货流收益低于其出资。", "The partner's projected trade gain falls short of its share."],
  "hazard-past": ["已经来不及为这次灾害加固。", "This work would open too late for this event."],
  "landfall-forecast-unavailable": ["暂时无法预估登陆年货运。可再次打开预览重试。", "Landfall forecasts are temporarily unavailable. Open the preview again to retry."],
  "already-researched": ["这个科技已安排。", "This technology is already ordered."],
  specialization: ["本局已选定另一条专业化方向。", "The other specialization is already chosen."],
  "research-slot": ["本地区已有研究在进行。", "This region’s research slot is in use."],
  "policy-slot": ["本年已采用一项政策。", "An annual policy is already selected."],
  "long-agreement": ["完成联运单证互认后，下一年可发起两年协议。", "Two-year offers open the year after interoperable shipping records are completed."],
  "long-agreement-record": ["达到该合作方的履约年要求，或完成联运单证互认后，可发起两年协议。", "Reach the qualifying years with this partner or complete interoperable shipping records to offer two years."],
  "agreement-active": ["现有两年协议还覆盖下一年。届时可为之后的年份重新议价。", "The active agreement still covers next year. Negotiate for later years once its final year begins."],
  "booking-adjustment-unavailable": ["两年期预约进入最后一个服务年后，双方可以提交有效的退舱报价。", "Both parties can offer to release slots in the final service year of a two-year booking."],
  "booking-connection": ["两地签约后，可为支线开通的年份预约。", "Once both regions sign, you can book for a year in which the feeder will operate."],
  "wrong-campaign": ["当前版本未收录这个存档的剧本。", "This save’s campaign is unavailable in this version."],
  "save-campaign-load": ["存档对应的剧本暂时无法加载。可重新选择文件重试。", "The saved campaign could not load. Choose the file again to retry."],
  "import-conflict": ["目标存档在预览后有更新。请重新选择文件并核对最新进度。", "The destination save changed after the preview. Choose the file again to review the latest progress."],
  "rematch-load": ["开局市场暂时无法加载。请再点一次「再玩一局」。", "Opening markets could not load. Select Play again to retry."],
  "replay-source-missing": ["当前浏览器中找不到匹配的来源对局。可导入来源存档，或在回放中选择其他对照局。", "The matching source campaign is unavailable here. Import its save or choose another replay comparison."],
  "joint-signed": ["该项目已签约。", "This project already has an agreement."],
  "supply-overlap": ["已有供货协议覆盖拟签期限。", "An existing supply agreement covers the proposed term."],
  "supply-rules": ["当前战役的规则未开放该供货协议。", "This campaign’s rules do not include this supply agreement."],
  "supply-renewal-window": ["续签须在现有协议最后一年提出，下一期须在战役结束前完成。", "Propose renewal in the final year of the current term, with time to complete another term before the campaign ends."],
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
  "response-impact-load": ["地区应对地图暂时打不开，可以重试。", "The regional response map could not load. You can try again."],
  "investment-impact-load": ["工程投运对照暂时打不开，可以重试。", "The commissioning comparison could not load. You can try again."],
  "project-impact-load": ["工程收益暂时打不开，可以重试。", "Project performance could not load. You can try again."],
  "budget-load": ["地区收支暂时打不开，可以重试。", "Regional cash flow could not load. You can try again."],
  "opening-existing": ["已继续该地区的存档，沿用原市场日历。", "Resumed the existing game and kept its market calendar."],
  "replay-load": ["战役回放暂时打不开，可以重试。", "The campaign replay could not load. You can try again."],
  "missing-save": ["这个存档暂时无法读取，可重新选择对局。", "This save is unavailable. Choose another campaign slot."],
};
const corridorLedgerLabels = {
  sales: ["出货收入", "Export revenue"], production: ["生产成本", "Production"], freight: ["货运费用", "Freight charge"],
  "qualified-sales": ["达标订单溢价", "Qualified order premium"],
  background: ["背景转运收入", "Other transshipment revenue"], handling: ["转运成本", "Transshipment cost"],
  booking: ["预约费", "Booking fee"], "booking-adjustment": ["退舱补偿", "Slot release compensation"],
  "feeder-pause": ["支线停航补偿", "Feeder pause compensation"],
  income: ["基础收入", "Base income"], overhead: ["固定支出", "Overhead"],
  investment: ["项目投入", "Investment"], maintenance: ["维护", "Upkeep"],
  research: ["研究支出", "Research"], policy: ["政策支出", "Policy"],
  components: ["跨地区采购", "Regional input purchase"], "components-local": ["本地采购", "Local input purchase"],
  "stock-import": ["跨地区补库", "Regional replenishment"], "stock-local": ["现货补库", "Spot replenishment"],
  "joint-funding": ["共建一次性出资", "Joint project funding"], "joint-upkeep": ["共建维护", "Joint project upkeep"],
  "hazard-aid": ["临时复产出资", "Temporary restart funding"],
  "power-generation": ["发电支出", "Generation cost"], "power-import": ["跨区电费", "Regional power payment"],
  "power-transit": ["电力过境费", "Power transit fee"],
};
const corridorRegionName = (id) => id ? localized(activeCorridorScenario.regions[id].label) : tr("外部市场", "External market");
const corridorSigned = (value) => (value > 0 ? "+" : "") + budgetPoints(value);
const corridorBatches = (value) => `${format(value)} ${tr("批", Math.abs(value) === 1 ? "lot" : "lots")}`;

function corridorLocalActivityLabel(scenario, side) {
  const role = scenario.strategy.roles[side];
  return role.measure === null && !role.tradeMeasure ? tr("本地处理量", "Local throughput") : tr("本地交付", "Local deliveries");
}
const corridorReasonText = (code) => code === "long-agreement" && activeCorridorScenario.calendarStart
  ? tr(`完成「${localized(activeCorridorScenario.strategy.technologies.recognition.label)}」后的下一年开放两年预约。`,
    `Two-year offers open the year after completing ${localized(activeCorridorScenario.strategy.technologies.recognition.label)}.`)
  : localized(corridorReasons[code] ?? corridorReasons["save-error"]);
const corridorRegionCount = () => Object.keys(activeCorridorScenario.regions).length;
const corridorCalendarYear = (year, scenario = activeCorridorScenario) => scenario.calendarStart ? scenario.calendarStart + year - 1 : year;
const corridorYearLabel = (year, scenario = activeCorridorScenario) => scenario.calendarStart
  ? tr(`${corridorCalendarYear(year, scenario)} 年`, String(corridorCalendarYear(year, scenario))) : developmentYearLabel(year);
const corridorSavedRunLabel = (branch, scenario = activeCorridorScenario) => {
  const challenge = corridorChallengeByBranch(branch);
  return challenge ? localized(challenge.title)
    : branch?.kind === "market" ? tr("换市场开局", "New market campaign")
    : branch ? tr(`${corridorYearLabel(branch.year, scenario)}分支`, `Branch from ${corridorYearLabel(branch.year, scenario)}`) : tr("原局", "Original campaign");
};
const corridorVisibleYear = () => (corridorRun && corridorView.tab === "planner" ? corridorPlanningSnapshot()?.year : null)
  ?? (corridorView.tab === "capacity-impact" ? corridorView.capacityReview?.landfall?.year : null)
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

function activateCorridor(result, {welcome = null, guided = false} = {}) {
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
  Object.assign(corridorView, {tab, welcome: corridorRun ? null : welcome, pickedRegion: null,
    selection: null, offer, year: null, guideRoutes: false, notice: result.reason ?? null, durable: result.durable ?? true,
    cooperationMode: reviewBooking ? "bookings" : "projects", jointOffer: null, planner: null, marketYear: null, contractImpact: null,
    routeReview: null, capacityReview: null, budget: null, advanceSummary: null, receiptBefore: null,
    goal: corridorRun && activeCorridorScenario.branchSaves ? loadCorridorGoalFocus() : null});
  rememberCorridorResume(activeCorridorScenario.id, corridorRun?.side ?? "", corridorRun?.branch?.id ?? "", corridorView.welcome);
}

function setCorridorScenario(scenario) {
  if (activeCorridorScenario === scenario) return;
  corridorView.area = "overview";
  corridorView.theater = scenario.openingTheater ?? null;
  corridorView.statMap = null;
  if (["components", "power"].includes(corridorView.layer)) corridorView.layer = "flow";
  activeCorridorScenario = scenario;
  corridorSaves.clear();
}

async function initialiseCorridor(scenario, side, {create = false, welcome = null, branchId = null, enrollPlaytest = false} = {}) {
  const selected = side && Object.hasOwn(scenario.regions, side) ? side : null;
  const branch = selected && scenario.branchSaves && branchId ? branchId : null;
  const slotChallenge = create && corridorChallengeBySlot(branch, selected);
  const challenge = slotChallenge && corridorChallengeScenario(slotChallenge) === scenario.id ? slotChallenge : null;
  const saves = selected ? [] : await listCorridorSaves(scenario);
  let result = {};
  const readSavedGame = (create, branchId = null) =>
    readCorridorSlot(selected, create, scenario, undefined, branchId, {purpose: "resume"});
  if (selected) result = challenge ? await readOrCreateCorridorChallenge(scenario, challenge) : await readSavedGame(create, branch);
  if (branch && !result.game && !create) result = {...await readSavedGame(false), reason: "missing-save"};
  setCorridorScenario(scenario);
  corridorSaves.clear();
  for (const save of saves) if (!save.branch) corridorSaves.set(save.side, save);
  activateCorridor(result, {welcome});
  if (atlasPlaytest && result.durable && result.game) {
    const action = create && !challenge && result.write ? "new-game" : "resume";
    if (enrollPlaytest && action === "new-game") await atlasPlaytest.enroll(result.game, scenario);
    else await atlasPlaytest.observe(action, result.game, scenario);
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

async function readCorridorInDialog(dialog, current, read) {
  const controller = new AbortController();
  let finish;
  const closed = new Promise(resolve => { finish = resolve; });
  const cancel = () => {
    if (current()) return;
    controller.abort();
    finish(null);
  };
  dialog.addEventListener("close", cancel);
  try {
    return await Promise.race([read({current, signal: controller.signal}), closed]);
  } catch {
    return {reason: "save-error"};
  } finally {
    dialog.removeEventListener("close", cancel);
  }
}

function corridorCameraBounds() {
  if (corridorView.layer === "hazard-risk" && corridorView.area === "overview") {
    const points = corridorHazardRiskSites().map(({node}) => activeCorridorScenario.nodes[node].point);
    if (points.length > 1) return corridorPathBounds(points);
  }
  return activeCorridorScenario.focusAreas?.[corridorView.area]?.bounds ?? activeCorridorScenario.bounds;
}

function corridorPickerActive() {
  return !corridorRun && !corridorView.welcome && Boolean(activeCorridorScenario?.theaterMarkers);
}

function corridorOpeningMapSite() {
  if (!corridorRun || activeCorridorScenario.id !== mainCorridorScenarioId || corridorView.tab !== "plan") return null;
  const project = corridorFirstBuildProject();
  return project ? {id: project.node, point: activeCorridorScenario.nodes[project.node].point, plot: "plot/" + project.plot} : null;
}

function corridorFirstReceiptSite(report, layer = corridorView.layer) {
  if (activeCorridorScenario.id !== mainCorridorScenarioId || corridorView.tab !== "report" ||
      layer !== "flow" || corridorView.selection || report?.year !== 1 || !corridorRun?.completedYears) return null;
  const order = report.ordered.find(({owner}) => owner === corridorRun.side);
  if (!order) return null;
  const {node, plot} = activeCorridorScenario.projects[order.id];
  return corridorFacilityScene(node) ? {id: node, plot: "plot/" + plot, project: order.id} : null;
}

function corridorReceiptComparison(report, receipt = corridorFirstReceiptSite(report)) {
  if (!receipt || !report.opened.some(({id, owner}) => id === receipt.project && owner === corridorRun.side)) return null;
  const flow = corridorSettledOpeningImpact(report)?.beforeFlow;
  return flow ? {flow, before: corridorView.receiptBefore === report} : null;
}

function setCorridorReceiptPhase(phase, moveFocus) {
  const report = corridorViewedReport();
  const comparison = corridorReceiptComparison(report);
  if (!comparison || !["before", "operating"].includes(phase) || comparison.before === (phase === "before")) return;
  corridorView.receiptBefore = phase === "before" ? report : null;
  renderCorridor({keepScroll: true});
  if (moveFocus) $(`[data-corridor-action="receipt-phase"][data-corridor-id="${phase}"]`)?.focus({preventScroll: true});
}

function corridorFirstYearReport(report) {
  return activeCorridorScenario.id === mainCorridorScenarioId && corridorView.tab === "report" &&
    corridorRun?.completedYears === 1 && report?.year === 1;
}

function focusCorridor(animate = true, bounds, center) {
  if (!ready || state.mode !== "corridor" || !activeCorridorScenario) return;
  engine.fitBounds(bounds ?? corridorCameraBounds(), {center, padding: padding(), bearing: engine.map.getBearing(),
    maxZoom: activeCorridorScenario.maxZoom, duration: animate ? duration(650) : 0, linear: true});
}

function focusCorridorEntry(animate = true) {
  focusCorridor(animate, undefined, corridorOpeningMapSite()?.point);
}

function corridorPathBounds(points) {
  const x = points.map(([lng]) => lng);
  const y = points.map(([, lat]) => lat);
  return [[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]];
}

function focusCorridorPath(points) {
  focusCorridor(true, corridorPathBounds(points));
}

function showCorridorHazardRisk() {
  if (!corridorHazardRiskSites().length) return;
  Object.assign(corridorView, {tab: "network", layer: "hazard-risk", area: "overview", selection: null});
  state.open = true;
  renderCorridor();
  focusCorridor();
}

function corridorViewedReport() {
  const budget = corridorView.tab === "budget" && corridorView.budget;
  if (budget?.comparison) return budget.comparison.frames[corridorView.year - 1][budget.leg];
  if (corridorView.tab === "capacity-impact") {
    const {firstBuild, landfall} = corridorView.capacityReview ?? {};
    if (firstBuild) return firstBuild.choices[firstBuild.project].report;
    if (landfall) return landfall;
  }
  return corridorRun.history[corridorVisibleYear() - 1] ?? corridorResolve(corridorRun, activeCorridorScenario);
}

function corridorHasFreightImpactMap(kind) {
  return kind === "response" || corridorProjectImpactKind(kind);
}

function corridorProjectImpactKind(kind) {
  return kind === "investment" || kind === "project";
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

function corridorStatMapFrame() {
  const map = corridorView.statMap;
  return map?.regional ? atlasRegionalFrame(map) : map ? atlasStatFrame(map.metric, map.year) : undefined;
}

function focusCorridorInspectorControl(control, anchor = control) {
  if (!control) return;
  const inspector = $("#inspector");
  const header = inspector.querySelector(".inspector-head");
  if (matchMedia("(max-width: 650px)").matches && header) {
    const top = header.getBoundingClientRect().bottom + 6;
    const bottom = inspector.getBoundingClientRect().bottom - 6;
    const target = control.getBoundingClientRect();
    const anchorOffset = anchor.getBoundingClientRect().top - top;
    inspector.scrollTop += Math.min(target.top - top, Math.max(anchorOffset, target.bottom - bottom));
  } else {
    anchor.scrollIntoView({block: "nearest"});
  }
  control.focus({preventScroll: true});
}

function focusCorridorReviewTrigger(control) {
  if (control?.closest(".corridor-turn-shortcuts")) {
    $("#development-dock .corridor-dock-overview")?.setAttribute("aria-expanded", "true");
  }
  control?.focus({preventScroll: true});
}

function selectCorridorPlace({type, id, stage, terminalRoute, feeder: terminalFeeder}, focus = false) {
  if (corridorView.layer === "campaign-results") {
    if (type === "corridor-route") selectCorridorCampaignResultRoute(id);
    return;
  }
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
  closeCorridorTurnOverview(false);
  if (corridorView.layer === "infrastructure") {
    if (type === "corridor-node") selectCorridorInfrastructureSite(id, focus);
    else if (type === "corridor-worksite") selectCorridorInfrastructurePlot(id);
    return;
  }
  if (type === "corridor-route-capacity") {
    focusCorridorRouteCapacity(id);
    return;
  }
  if (type === "corridor-terminal") {
    if (corridorView.tab === "capacity-impact" && selectCorridorHazardFacilityStage(id, stage)) return;
    if (terminalFeeder && corridorView.selection?.id === id) {
      inspectCorridorFeeder(terminalFeeder);
      return;
    }
    if (terminalRoute && corridorView.selection?.id === id) {
      openCorridorTerminalRoute(terminalRoute);
      return;
    }
    const receipt = corridorView.tab === "report" && corridorFirstReceiptSite(corridorViewedReport());
    if (receipt?.id === id) selectCorridorPlace({type: "corridor-node", id});
    selectCorridorTerminalStage(id, stage);
    return;
  }
  if (type === "corridor-worksite") {
    const report = corridorViewedReport();
    const receipt = corridorFirstReceiptSite(report);
    const comparison = receipt?.plot === id && corridorReceiptComparison(report, receipt);
    if (comparison) {
      setCorridorReceiptPhase(comparison.before ? "operating" : "before", false);
      return;
    }
    if (receipt?.plot === id) selectCorridorPlace({type: "corridor-node", id: receipt.id});
    const selected = corridorView.selection;
    if (corridorView.tab !== "network" || selected?.type !== "corridor-node" || !corridorFacilityScene(selected.id)) return;
    const plots = corridorFacilityWorksites(activeCorridorScenario, corridorRun, report, selected.id);
    if (!plots.some(({key}) => key === id)) return;
    corridorView.selection = {...selected, plot: id};
    state.open = true;
    renderCorridor();
    const heading = $("#corridor-worksite-heading");
    const choice = heading ?? $(".corridor-node-projects [data-corridor-action='order']:not(:disabled)");
    focusCorridorInspectorControl(choice);
    if (focus || receipt?.plot === id) {
      focusCorridorFacility(selected.id, true, id, Boolean(receipt) || corridorGridWorksiteNodes.has(selected.id));
    }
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
  const grid = isNode && activeCorridorScenario.power && corridorPowerGridSide(activeCorridorScenario, id);
  const comparing = corridorView.tab === "planner";
  const comparison = comparing ? corridorPlanningSnapshot() : null;
  const powerPlace = power || (grid && (corridorView.layer === "power" || comparison && corridorPlanningViewsPower(comparison)));
  const feeder = comparison?.comparison.feederChoice;
  const item = power || (isNode ? activeCorridorScenario.nodes : corridorRoutes(activeCorridorScenario))[id];
  if (!item?.label) return;
  const year = comparison?.year ?? corridorVisibleYear();
  if (!power && (isNode ? !corridorNodeOpen(activeCorridorScenario, id, year) : !corridorRouteOpen(activeCorridorScenario, item, year))) return;
  if (corridorView.tab === "guide" && corridorGuideAvailable()) {
    const routes = isNode ? Object.entries(activeCorridorScenario.routes).filter(([, route]) => route.path.some((edge) => {
      const {from, to} = activeCorridorScenario.edges[edge];
      return from === id || to === id;
    })) : [[id, item]];
    openCorridorGuideRoutes(corridorView.year, routes.length === 1 ? routes[0][0] : null, focus);
    return;
  }
  const explainingOpening = corridorView.tab === "report" && corridorView.layer === "opening-impact";
  const explainingAnnual = corridorView.layer === "annual-change" && ["report", "replay"].includes(corridorView.tab);
  const explainingCapacity = corridorView.tab === "capacity-impact";
  const explainingFreight = corridorView.tab === "contract-impact" && corridorHasFreightImpactMap(corridorView.contractImpact?.kind);
  const budgeting = corridorView.tab === "budget";
  const replaying = corridorView.tab === "replay";
  const challenging = corridorView.tab === "challenge";
  const reviewingPower = powerPlace && corridorView.tab === "report";
  if (explainingCapacity && isNode && openCorridorHazardFacility(id)) return;
  if (explainingCapacity && !isNode && corridorView.selection?.hazardFacility) {
    corridorView.capacityReview.inspectionOrigin = {...corridorTerminalSnapshot(), scroll: $("#inspector").scrollTop};
  }
  if (replaying) stopCorridorReplay();
  else if (!comparing && !challenging && !explainingOpening && !explainingAnnual && !explainingCapacity && !explainingFreight &&
      !budgeting && !reviewingPower) {
    corridorView.tab = powerPlace ? "power" : "network";
  }
  if (power) corridorView.layer = "power";
  else if (corridorView.layer === "hazard-risk" &&
      (!isNode || !corridorHazardRiskSites(year).some(({node}) => node === id))) corridorView.layer = "flow";
  else if (focus && !isNode && !comparing && ["geography", "components", "power"].includes(corridorView.layer)) corridorView.layer = "flow";
  if (corridorView.selection?.id !== id || !corridorView.selection?.terminalOrigin || type !== "corridor-route") {
    corridorView.selection = {type, id};
  }
  corridorView.notice = null;
  state.open = true;
  renderCorridor({keepScroll: comparing || replaying || challenging || explainingOpening || explainingAnnual || explainingCapacity || explainingFreight || budgeting});
  if (isNode && corridorView.tab === "network") {
    const scene = corridorFacilityScene(id);
    if (scene) requestCorridorTerminal(id);
    const alert = $("[data-facility-hazard] #corridor-hazard-title");
    if ((alert || scene) && matchMedia("(max-width: 650px)").matches) {
      $("#corridor-facility-heading")?.scrollIntoView({block: "start"});
    }
    alert?.focus({preventScroll: true});
  }
  const feederControl = feeder && $(`[data-feeder-place="${CSS.escape(id)}"]`);
  if (feederControl) {
    feederControl.scrollIntoView({block: "nearest"});
    feederControl.focus({preventScroll: true});
  } else if (comparing) {
    const terminalRoute = $('[data-terminal-plan] [data-corridor-action="locate-route"][aria-pressed="true"]');
    const tradePlace = $('[data-closing-trade-year] [aria-pressed="true"]');
    if (terminalRoute || tradePlace) focusCorridorInspectorControl(terminalRoute ?? tradePlace);
    else ($(".corridor-planning-place") ?? $("#corridor-power-plan-result"))?.scrollIntoView({block: "nearest"});
  }
  if (powerPlace) {
    const heading = $(comparing ? power ? "#corridor-power-plan-link" : "#corridor-power-plan-result h3"
      : "#corridor-power-selection");
    focusCorridorInspectorControl(heading, heading?.closest(".section-bar") ?? heading);
  }
  if (replaying && focus && !powerPlace) {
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
  if (explainingAnnual && focus && !isNode) {
    $(`.corridor-annual-routes [data-corridor-id="${CSS.escape(id)}"]`)?.focus({preventScroll: true});
  }
  if (explainingCapacity && !isNode) {
    const selected = $(`.corridor-event-impact [data-corridor-id="${CSS.escape(id)}"]`);
    selected?.scrollIntoView({block: "nearest"});
    selected?.focus({preventScroll: true});
  }
  if (explainingFreight && !isNode) {
    const details = $("#corridor-response-route");
    details?.scrollIntoView({block: "start"});
    details?.focus({preventScroll: true});
  }
  if (budgeting && focus) {
    const details = $("#corridor-budget-place");
    details?.scrollIntoView({block: "nearest"});
    details?.focus({preventScroll: true});
  }
  if (ready && focus) {
    if ((comparing || replaying || explainingOpening || explainingAnnual || explainingCapacity) && matchMedia("(max-width: 650px)").matches) {
      $("#development-dock [data-review-overview]")?.setAttribute("aria-expanded", "false");
    }
    const site = isNode && corridorTerminalSites[id];
    if (site && corridorView.tab === "network" && (site.railDispatch || site.portAccounting) && corridorFacilityScene(id)) {
      frameCorridorFacility(id, null);
    } else if (isNode) engine.map.easeTo({center: item.point, padding: padding(), duration: duration(420)});
    else {
      const sharedPath = feeder && corridorFeederMapPath(activeCorridorScenario, feeder.connection, id);
      const points = power ? corridorPowerLinkPoints(activeCorridorScenario, power) : sharedPath || corridorGeometry(item);
      focusCorridorPath(points);
    }
  }
}

function focusCorridorRouteCapacity(id) {
  if (corridorView.layer === "annual-change" && ["report", "replay"].includes(corridorView.tab)) {
    focusCorridorAnnualCapacity(id);
    return;
  }
  if (corridorView.tab === "planner") {
    focusCorridorOrderCapacity(id);
    return;
  }
  const selection = corridorView.selection;
  const impact = corridorView.tab === "contract-impact" && corridorHasFreightImpactMap(corridorView.contractImpact?.kind) && corridorView.contractImpact.result;
  const review = corridorView.tab === "capacity-impact" && corridorView.capacityReview;
  const opening = corridorView.tab === "report" && corridorView.layer === "opening-impact" && corridorView.year === 1;
  if (corridorView.tab !== "network" && !impact && !review && !opening || selection?.type !== "corridor-route") return;
  const scenario = activeCorridorScenario;
  const report = corridorViewedReport();
  const row = corridorFlowRoutes(report.flow)[selection.id];
  if (!row?.limits.includes(id)) return;
  const location = corridorRouteCapacityLocation(scenario, corridorRoutes(scenario)[selection.id], id);
  const comparison = impact || review && !review.firstBuild;
  if (!comparison && !location.facility && !location.lines.length) return;
  if (!impact && !review && !opening && !["load", "flow"].includes(corridorView.layer)) corridorView.layer = "load";
  corridorView.selection = {...selection, routeCapacity: id};
  renderCorridor({keepScroll: true});
  const breakdown = $(comparison ? "#corridor-response-capacity" : ".corridor-stage-use");
  if (comparison || opening || breakdown?.dataset.sharedSlotsYear) focusCorridorInspectorControl(breakdown);
  else {
    breakdown?.scrollIntoView({block: "nearest"});
    breakdown?.focus({preventScroll: true});
  }
  focusCorridorCapacityLocation(location);
}

function focusCorridorCapacityLocation(location) {
  if (!ready) return;
  if (location.facility) {
    const {point} = activeCorridorScenario.nodes[location.facility];
    engine.map.easeTo({center: point, zoom: Math.max(8.5, engine.map.getZoom()), padding: padding(), duration: duration(540)});
  } else if (location.lines.length) {
    focusCorridorPath(location.lines.flat());
  }
}

function inspectCorridorFeeder(id, route, source) {
  const scenario = activeCorridorScenario;
  const link = scenario.cooperation?.connections?.[id];
  const {tab, selection} = corridorView;
  const fromHistory = source === "booking-history" && ["report", "replay"].includes(tab);
  if (!link || (!fromHistory && !["plan", "report", "network"].includes(tab))) return;
  const report = corridorViewedReport();
  if (!corridorFeederCanInspect(id, link, report)) return;
  const chosen = route ?? link.routes.find(id => scenario.freight[scenario.routes[id].cargo].owner === corridorRun.side) ?? link.routes[0];
  if (!link.routes.includes(chosen)) return;
  const year = report.year <= corridorRun.completedYears ? report.year : null;
  if (fromHistory && (!year || report.booking?.connection?.id !== id)) return;
  if (tab === "replay") stopCorridorReplay();
  const bookingHistoryOrigin = fromHistory ? {...corridorTerminalSnapshot(), tab, scroll: $("#inspector").scrollTop}
    : selection?.bookingHistoryOrigin;
  const fromStrait = source === "strait";
  const portLink = !fromHistory && selection?.type === "corridor-node" && (fromStrait
    ? selection.straitOpen && corridorStraitPortLink(selection.id) : corridorTerminalFeederAt(selection.id, report));
  if (fromStrait && portLink?.[0] !== id) return;
  let terminalOrigin = selection?.terminalOrigin;
  if (portLink?.[0] === id) {
    const {routeStop, ...site} = selection;
    terminalOrigin = {...corridorTerminalSnapshot(), selection: site, feeder: id, strait: fromStrait};
  }
  Object.assign(corridorView, {tab: "network", layer: "load", year,
    selection: {type: "corridor-route", id: chosen, ...(bookingHistoryOrigin ? {bookingHistoryOrigin}
      : terminalOrigin ? {terminalOrigin} : {})}});
  state.open = true;
  focusCorridorRouteCapacity(link.limit);
}

function returnCorridorBookingHistory() {
  const origin = corridorView.selection?.bookingHistoryOrigin;
  if (corridorView.tab !== "network" || !origin) return;
  corridorView.tab = origin.tab;
  state.open = true;
  restoreCorridorTerminalSnapshot(origin);
  $("#inspector").scrollTop = origin.scroll;
  $("#corridor-booking-slots-map")?.focus({preventScroll: true});
}

function focusCorridorFacility(id, animate = true, plot, detail = false) {
  const node = activeCorridorScenario.nodes[id];
  if (!node || !(atlasSurfaceByNode.has(id) || corridorFacilityScene(id)) ||
      !corridorNodeOpen(activeCorridorScenario, id, corridorVisibleYear())) return false;
  if (corridorView.tab !== "network" || corridorView.selection?.type !== "corridor-node" || corridorView.selection.id !== id) {
    selectCorridorPlace({type: "corridor-node", id});
  } else if (corridorFacilityScene(id)) requestCorridorTerminal(id);
  frameCorridorFacility(id, plot ?? corridorView.selection?.plot, animate, detail);
  return true;
}

function openCorridorFirstWorksite(projectId) {
  const scenario = activeCorridorScenario;
  if (corridorRun?.completedYears !== 0 || !scenario.regions[corridorRun.side].first.includes(projectId)) return false;
  const {node, plot} = scenario.projects[projectId];
  if (!corridorFacilityScene(node) || corridorProjectReason(corridorRun, corridorRun.side, projectId, scenario)) return false;
  const worksite = "plot/" + plot;
  Object.assign(corridorView, {tab: "network", layer: "flow", year: null,
    selection: {type: "corridor-node", id: node, plot: worksite, projectPreview: projectId}});
  state.open = true;
  renderCorridor();
  focusCorridorFacility(node, true, worksite, true);
  const heading = $("#corridor-worksite-heading");
  if (heading) focusCorridorInspectorControl(heading);
  else focusCorridorInspectorControl($(`#inspector [data-corridor-action="order"][data-corridor-id="${CSS.escape(projectId)}"]`));
  return true;
}

function frameCorridorFacility(id, plot, animate = true, detail = false, quay) {
  if (!ready) return;
  const {map, mode} = engine;
  const footprints = atlasWorksiteFootprints[id];
  const site = corridorTerminalSites[id];
  const footprint = plot ? footprints?.[plot] : footprints?.["plot/development-yard"]
    ?? (footprints && !site ? Object.values(footprints)[0] : undefined);
  const terminal = activeCorridorScenario.id === mainCorridorScenarioId && site &&
    (plot === null || !plot && (site.railDispatch || site.portAccounting || !footprint)) ? quay ?? site : null;
  const inspection = detail && plot && footprint;
  const firstTuasYard = inspection && id === "tuas" && plot === "plot/development-yard";
  const mobile = matchMedia("(max-width: 650px)").matches;
  const compact = mobile && matchMedia("(max-height: 600px)").matches;
  const terminalCenter = (mobile && terminal?.mobileCenter) || terminal?.center;
  let center = firstTuasYard ? [footprint.center[0], footprint.center[1] + .00108]
    : (terminal && (terminalCenter ?? corridorRailApproach(id)?.at(-1))) || footprint?.center || activeCorridorScenario.nodes[id].point;
  const terminalZoom = (compact ? terminal?.compactZoom : undefined) ?? (mobile ? terminal?.mobileZoom : undefined) ?? terminal?.zoom;
  const factoryZoom = terminal?.factory && detail ? atlasCloseupZoom - (mobile ? .15 : 0) : null;
  const inspectingGrid = inspection && activeCorridorScenario.id === mainCorridorScenarioId && corridorGridWorksiteNodes.has(id);
  let zoom = firstTuasYard ? mobile ? 14.55 : atlasCloseupZoom - .1
    : inspection ? (inspectingGrid ? 15 : atlasWorksiteDetailZoom) : factoryZoom ?? terminalZoom ?? (footprint ? atlasWorksiteFocusZoom : 10.8);
  const cameraPadding = padding();
  if (inspection && compact) {
    const [lng, lat] = footprint.center;
    const width = footprint.halfWidth / (111320 * Math.cos(lat * Math.PI / 180));
    const depth = footprint.halfDepth / 111320;
    const bounds = [[lng - width, lat - depth], [lng + width, lat + depth]];
    const fit = map.cameraForBounds(bounds, {padding: cameraPadding});
    if (fit && fit.zoom < zoom) {
      zoom = fit.zoom;
      center = footprint.center;
    }
  }
  map.easeTo({center, zoom,
    ...((inspection || terminal) && mode === "3d" ? {pitch: 54, bearing: -24} : {}),
    padding: cameraPadding, duration: animate ? duration(700) : 0});
  if (mode !== "3d" || (!footprint && !terminal) || !map.getTerrain()) return;

  // A flight from a regional view can retain its old target elevation, leaving an inland plot below the HUD.
  const alignElevation = () => {
    if (engine.map !== map || Math.abs(map.getZoom() - zoom) > .03) return;
    const {lng, lat} = map.getCenter();
    if (Math.abs(lng - center[0]) > .00005 || Math.abs(lat - center[1]) > .00005) return;
    const ground = map.queryTerrainElevation(center);
    if (Number.isFinite(ground) && Math.abs(map.getCenterElevation() - ground) > 1) map.setCenterElevation(ground);
  };
  const afterFlight = () => {
    alignElevation();
    if (!map.loaded()) map.once("idle", alignElevation);
  };
  if (map.isMoving()) map.once("moveend", afterFlight);
  else afterFlight();
}

function corridorCurrentRoute(id) {
  if (!corridorRun || corridorFinished(corridorRun, activeCorridorScenario)) return null;
  const route = corridorRoutes(activeCorridorScenario)[id];
  return route?.label && corridorRouteOpen(activeCorridorScenario, route, corridorYear(corridorRun)) ? route : null;
}

function openCurrentCorridorRoute(id) {
  if (!corridorCurrentRoute(id)) return;
  const {tab, layer, year} = corridorView;
  if (tab === "report") {
    if (layer === "annual-change" && year !== corridorRun.completedYears) return;
    corridorView.routeReview = {id, ...corridorTerminalSnapshot(), scroll: $("#inspector").scrollTop};
    corridorView.layer = "flow";
  }
  corridorView.year = null;
  selectCorridorPlace({type: "corridor-route", id}, true);
  $("#corridor-route-heading")?.focus({preventScroll: true});
}

function openCorridorTurnCapacity(id, limit) {
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  if (!run || scenario.id !== mainCorridorScenarioId || corridorFinished(run, scenario) ||
      !["plan", "report"].includes(corridorView.tab)) return;
  const report = corridorResolve(run, scenario);
  const route = corridorTurnCapacityRoute(report);
  if (!route || route.id !== id || route.limit !== limit) return;
  const expanded = $("#development-dock [data-review-overview]")?.getAttribute("aria-expanded") === "true";
  closeCorridorTurnOverview(false);
  corridorView.routeReview = {id, ...corridorTerminalSnapshot(), tab: corridorView.tab, open: state.open,
    scroll: $("#inspector").scrollTop, turnCapacity: limit, expanded};
  Object.assign(corridorView, {tab: "network", year: null, layer: "flow", notice: null,
    selection: {type: "corridor-route", id, routeCapacity: limit}});
  state.open = true;
  renderCorridor();
  focusCorridorCapacityLocation(route.location);
  focusCorridorInspectorControl($("#corridor-route-heading"));
}

function returnToCorridorRouteOrigin() {
  const review = corridorView.routeReview;
  if (!review || corridorView.selection?.type !== "corridor-route" || corridorView.selection.id !== review.id) return;
  if (review.turnCapacity) {
    const collapse = review.expanded && matchMedia("(max-width: 650px)").matches;
    Object.assign(corridorView, {tab: review.tab, routeReview: null});
    state.open = review.open;
    restoreCorridorTerminalSnapshot(review);
    $("#inspector").scrollTop = review.scroll;
    const overview = $("#development-dock [data-review-overview]");
    if (review.expanded && !collapse) overview?.setAttribute("aria-expanded", "true");
    (collapse ? overview : $("#corridor-turn-capacity") ?? overview)?.focus({preventScroll: true});
    return;
  }
  if (review.layer === "annual-change") {
    const change = corridorAnnualChange(corridorRun, activeCorridorScenario, review.year);
    if (!change?.changes.some(({id}) => id === review.id)) return;
    Object.assign(corridorView, {tab: "report", routeReview: null});
    restoreCorridorTerminalSnapshot(review);
    $("#inspector").scrollTop = review.scroll;
    ($("#corridor-annual-route-now") ?? $("#corridor-annual-heading"))?.focus({preventScroll: true});
    return;
  }
  if (!corridorSettledOpeningImpact(corridorRun?.history[review.year - 1])) return;
  Object.assign(corridorView, {tab: "report", routeReview: null});
  restoreCorridorTerminalSnapshot(review);
  $("#inspector").scrollTop = review.scroll;
  ($("#corridor-opening-route-now") ?? $("#corridor-opening-impact-heading"))?.focus({preventScroll: true});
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
    !(corridorView.tab === "capacity-impact" && corridorView.capacityReview?.landfall) &&
    !["challenge", "contract-impact", "planner", "replay", "budget"].includes(corridorView.tab);
}

function syncCorridorMapScaleLabel() {
  const option = $("#corridor-layer option[data-regional-flow]");
  if (!option) return;
  const label = $("#map .atlas-renderer--active[data-corridor-overview]")
    ? tr("跨区货流", "Regional freight") : tr("回合货流", "Freight flows");
  if (option.textContent !== label) option.textContent = label;
}

function corridorCapacitySelection(layer) {
  const {selection, tab} = corridorView;
  const historical = selection?.orderService && ["report", "replay"].includes(tab) &&
    selection.orderServiceYear === corridorVisibleYear();
  return (tab === "network" || historical) && ["flow", "load"].includes(layer) &&
    selection?.type === "corridor-route" && selection.routeCapacity ? selection : null;
}

function corridorFreightPathSelected(layer) {
  const {tab, selection} = corridorView;
  return layer === "flow" && selection?.freightPath &&
    (["report", "replay"].includes(tab) || tab === "network" && selection.terminalOrigin);
}

function corridorMapState(report, {preview = false, layer = corridorView.layer, capacityStage,
    capacityLabel, capacityColor = corridorCapacityMapColors.stage, infrastructure, forecastWorksite} = {}) {
  const {selection} = corridorView;
  const {nodes, projects, freight, theaters, power} = activeCorridorScenario;
  const receipt = !infrastructure && !preview && corridorFirstReceiptSite(report, layer);
  const receiptView = receipt && corridorReceiptComparison(report, receipt);
  const siteReport = report;
  if (receiptView?.before) {
    const projects = report.projects.filter(order => order.id !== receipt.project || order.owner !== corridorRun.side);
    report = {...report, flow: receiptView.flow, projects};
  }
  const jointProjects = report?.cooperation?.jointProjects ?? [];
  const flow = report?.flow;
  const hazard = report?.hazard;
  const landfall = corridorView.tab === "capacity-impact" && corridorView.capacityReview?.landfall === report;
  const rows = flow && corridorFlowRoutes(flow);
  const year = report?.year ?? corridorVisibleYear();
  const ordersInView = preview || report?.year <= corridorRun?.completedYears ? report?.projects : corridorRun?.projects;
  const showPower = layer === "power" && power;
  const openingSite = report && !preview ? corridorOpeningMapSite() : null;
  const riskSites = layer === "hazard-risk" ? corridorHazardRiskSites(year) : null;
  const freightPath = !preview && corridorFreightPathSelected(layer);
  const limit = capacityStage ?? (!preview && corridorCapacitySelection(layer)?.routeCapacity);
  const capacityLocation = limit && selection?.type === "corridor-route" && (capacityLabel || rows?.[selection.id]?.limits.includes(limit))
    ? corridorRouteCapacityLocation(activeCorridorScenario, corridorRoutes(activeCorridorScenario)[selection.id], limit) : null;
  const capacitySummary = capacityLocation && (capacityLabel ??
    `${localized(activeCorridorScenario.limits[limit])} · ${format(flow.used[limit])} / ${format(flow.limits[limit])}`);
  const capacityLines = capacityLocation?.lines.map((points) => line(points, {
    type: "corridor-route-capacity", id: limit, name: capacitySummary, width: capacityLabel ? 5 : 7, opacity: 1, color: capacityColor,
  })) ?? [];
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
  const localRegion = activeCorridorScenario.regions[corridorRun?.side];
  const regionalView = corridorRun?.completedYears && !selection && !preview && layer === "flow" &&
    activeCorridorScenario.id === mainCorridorScenarioId && corridorView.area === localRegion?.focus;
  const homeSites = regionalView ? new Set(localRegion.first.map((id) => projects[id].node)) : null;
  const homeLimit = regionalView && activeCorridorScenario.strategy.roles[corridorRun.side]?.primary;
  if (!infrastructure && !showPower && !riskSites && layer !== "geography") for (const [id, route] of Object.entries(corridorRoutes(activeCorridorScenario))) {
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
    const focusCapacity = capacityLocation && !preview;
    const alternative = focusCapacity && !selected && route.cargo === rows[selection.id].cargo;
    const background = (focusCapacity || freightPath) && !selected && !alternative;
    const color = focusCapacity ? corridorCapacityMapColors[selected ? "route" : alternative ? "alternative" : "background"]
      : freightPath ? selected ? corridorCapacityMapColors.route : corridorCapacityMapColors.background
        : planned ? "#efd59b" : hot ? "#f5a183" : route.color;
    const context = background || (focusedTraffic && !selected && !alternative && !route.path.some((edge) => {
      const {from, to} = activeCorridorScenario.edges[edge];
      return near(from) || near(to);
    }));
    (context ? contextLines : lines).push(line(corridorGeometry(route), {id, name: localized(route.label), color,
      width: context ? 1 + Math.min((row?.lots ?? 0) * .15, 2) : width + (selected ? 2.8 : 0),
      opacity: background ? .24 : context ? row?.lots ? .44 : .25 : selected || (row?.lots ?? 0) > 0 ? .98 : .65,
      ...(planned ? {planned: true} : {})}));
  }
  if (selection?.type === "corridor-route") {
    const index = lines.findIndex(({properties}) => properties.id === selection.id);
    if (index >= 0) lines.push(...lines.splice(index, 1));
  }
  const gridNames = showPower ? Object.fromEntries(Object.entries(power.grids).map(([id, grid]) =>
    [grid.node, activeCorridorScenario.regions[id].label])) : null;
  const pins = Object.entries(nodes).filter(([id, node]) => node.point && (!showPower || gridNames[id])
    && (!infrastructure || infrastructure.sites.has(id) || selection?.type === "corridor-node" && selection.id === id)
    && (!riskSites || riskSites.some((site) => site.node === id)) && corridorNodeOpen(activeCorridorScenario, id, year)).map(([id, node]) => {
    if (infrastructure) return {id, ...node, local: node.owner === corridorRun.side,
      ...corridorInfrastructurePin(infrastructure.sites.get(id) ?? [])};
    const orders = ordersInView?.filter((p) =>
      projects[p.id].node === id && p.year <= (report?.year ?? 0)) ?? [];
    const jointOpenings = jointProjects.filter((order) => activeCorridorScenario.cooperation.projects[order.id].node === id)
      .map((order) => corridorJointOpening(activeCorridorScenario, order));
    const grid = showPower && flow?.power.grids[node.owner];
    const risk = riskSites?.find((site) => site.node === id);
    const local = node.owner === corridorRun?.side;
    const home = local && homeSites && (homeSites.has(id) || (homeLimit && node.limit === homeLimit)) && near(id);
    return {id, ...node, local, ...(home ? {minZoom: 0} : {}),
      ...(showPower ? {minZoom: 0, overviewLabel: gridNames[id]} : {}),
      ...(openingSite?.id === id ? {openingBase: true, minZoom: 0} : {}),
      ...(risk ? {hazardRisk: risk.kind, hazardRiskLabel: localized(corridorHazardRiskLabels[risk.kind]),
        color: corridorHazardRiskColors[risk.kind], minZoom: 0} : {}),
      ...(capacityLocation?.facility === id ? {routeCapacityLabel: capacitySummary, minZoom: 0} : {}),
      ...(hazard?.node === id && hazard.stage !== "restored" ?
        {hazardStage: hazard.stage, hazardKind: hazard.kind,
          hazardLabel: landfall ? tr("台风影响预估", "Projected typhoon impact") : corridorHazardTitle(hazard), minZoom: 0} : {}),
      building: orders.some((p) => corridorProjectYear(activeCorridorScenario, p) > year)
        || jointOpenings.some((opens) => opens > year)
        || Boolean(!preview && corridorRun?.draft.project && report?.year === corridorYear(corridorRun) && projects[corridorRun.draft.project].node === id),
      live: orders.some((p) => corridorProjectYear(activeCorridorScenario, p) <= year) || jointOpenings.some((opens) => opens <= year),
      bottleneck: Boolean(grid ? grid.essential < grid.essentialDemand || grid.industry < grid.industryDemand
        : layer === "load" && flow && flow.used[node.limit] === flow.limits[node.limit]),
    };
  });
  const detailed = [...contextLines, ...lines, ...capacityLines];
  let overviewLines;
  if (report && !capacityLocation && !freightPath && corridorRegionalOverviewEnabled(layer, preview)) {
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
  const hazardFacility = preview && corridorView.tab === "capacity-impact" ? corridorHazardFacility(report) : null;
  const facility = forecastWorksite?.id ?? receipt?.id ?? hazardFacility ?? (selection?.type === "corridor-node" && (corridorView.tab === "network" || infrastructure) && !preview &&
    report && corridorFacilityScene(selection.id) ? selection.id : null);
  const footprints = facility && atlasWorksiteFootprints[facility];
  const sites = facility ? corridorFacilityWorksites(activeCorridorScenario, corridorRun, siteReport, facility,
    {fromProjection: Boolean(forecastWorksite || hazardFacility)}) : [];
  const plots = forecastWorksite ? sites.filter(({key}) => key === forecastWorksite.plot)
    : infrastructure || hazardFacility ? sites.filter(site => site.phase !== "available" && footprints?.[site.key]) : sites;
  const first = facility && corridorFirstBuildProject();
  const firstPlot = receipt?.plot ?? (first?.node === facility ? "plot/" + first.plot : undefined);
  const worksiteSelection = receipt ? {type: "corridor-node", id: receipt.id, plot: receiptView?.before ? undefined : receipt.plot} : selection;
  if (receiptView?.before) {
    const index = plots.findIndex(({key}) => key === firstPlot);
    if (index >= 0) plots[index] = {...plots[index], phase: "available"};
  }
  const worksites = plots.length
    ? corridorWorksiteMap(activeCorridorScenario, plots, nodes[facility], worksiteSelection, footprints, firstPlot, corridorRun) : undefined;
  const openingPlot = !hazardFacility && (receipt || (!selection?.plot && layer === "flow")) && plots.find(({key}) => key === firstPlot);
  const anchor = openingPlot && footprints?.[firstPlot]?.center;
  const commissioned = Boolean(receipt && openingPlot?.phase === "operating" && openingPlot.opens === report.year);
  const usage = receiptView && nodes[facility].limit;
  const occupancy = usage && `${format(flow.used[usage])}/${format(flow.limits[usage])}`;
  const receiptPhase = receiptView && (receiptView.before ? "before" : "operating");
  const status = openingPlot && (receiptView ? (receiptView.before ? tr("未投运", "Before opening") : tr("已投运", "Operating")) + ` · ${occupancy}`
    : commissioned ? tr("本年投运", "Opened this year") : corridorWorksiteStatus(openingPlot));
  const plotTarget = anchor && {id: firstPlot, point: anchor, phase: openingPlot.phase, color: corridorWorksiteStyles[openingPlot.phase].color,
    commissioned, receiptPhase, label: !receiptView && openingPlot.phase === "available" ? ["选择建设地块", "Select build plot"] : [status, status]};
  const worksiteShore = facility === "tuas" ? window.ATLAS_TUAS_WORKSITE_SHORE : undefined;
  const port = facility && corridorTerminalSites[facility];
  const factory = port?.factory;
  const stage = factory ? corridorNanzihActiveStage(report) : null;
  const operating = port?.railDispatch ? {departures: Object.fromEntries(port.stages.map(limit =>
    [limit, corridorRailDepartureRows(activeCorridorScenario, facility, flow, limit)]))} : port?.berthLabels && {capacity: flow.limits,
    protected: report.projects.some(order => order.id === port.hardening &&
      corridorProjectYear(activeCorridorScenario, order) <= report.year),
    repair: report.opened.some(({id}) => id === port.repair)};
  let terminal = facility && !showPower ? window.ATLAS_TERMINAL_SCENES?.[facility]?.(flow.used[nodes[facility].limit],
    flow.used, stage ?? corridorTerminalLimit(facility), factory && flow.stock?.["nanzih-wafers"], operating || undefined) : undefined;
  if (factory && terminal && !selection?.plot) pins.push(...corridorNanzihMapPins(terminal, stage));
  if (hazardFacility && terminal) pins.push(...corridorTerminalStagePins(facility, terminal, report, hazard.impact));
  else if ((port?.berthLabels || port?.stageLabels) && terminal && corridorView.tab === "network" && layer === "flow" && !selection?.plot) {
    pins.push(...corridorTerminalStagePins(facility, terminal, report));
    if (port.railDispatch) pins.push(...corridorRailDeparturePins(activeCorridorScenario, facility, terminal, report));
  }
  if (terminal && corridorTerminalSites[facility]?.voyages && corridorView.tab === "network" && layer === "flow" &&
      (report.year !== 1 || corridorRun.completedYears || !selection?.plot)) {
    const voyages = corridorTerminalVoyages(facility, report, terminal);
    terminal = voyages.terminal;
    pins.push(...voyages.pins);
  }
  if (terminal && (port?.handling || port?.approach)) {
    const handling = corridorTerminalHandlingFrame(facility, report, terminal);
    terminal = handling.terminal;
    if (corridorView.tab === "network" && layer === "flow" && !selection?.plot) pins.push(...handling.pins);
  }
  if (terminal && corridorView.tab === "network" && layer === "flow" && !selection?.plot) {
    const feeder = corridorTerminalFeederPin(facility, terminal, report);
    if (feeder) pins.push(feeder);
  }
  const closeupLines = footprints && (terminal && !corridorTerminalSites[facility]?.approach ? collection([]) : collection(detailed.map((feature) => ({...feature,
    properties: {...feature.properties, width: 1.5, opacity: Math.min(.28, feature.properties.opacity)}}))));
  return {scenarioId: activeCorridorScenario.id, pins, regions: Object.keys(activeCorridorScenario.regions),
    lines: collection(detailed), overviewLines, worksites, worksiteShore, terminal, closeupLines, plotTarget,
    declutter: Boolean(activeCorridorScenario.theaterMarkers),
    selected: facility ?? (selection?.type === "corridor-node" ? selection.id : null)};
}

function corridorSettledOpeningImpact(report) {
  return report && activeCorridorScenario.id === mainCorridorScenarioId ? corridorOpeningImpacts.get(report) : null;
}

function corridorMapChangeLines(lines, deltaById) {
  const selected = corridorView.selection?.id;
  const stages = lines.features.filter(({properties}) => properties.type === "corridor-route-capacity");
  const routes = lines.features.filter(({properties}) => properties.type !== "corridor-route-capacity").map((feature) => {
    const {properties} = feature;
    const delta = deltaById.get(properties.id) ?? 0;
    const color = delta > 0 ? corridorMapChangeColors.up : delta < 0 ? corridorMapChangeColors.down : corridorMapChangeColors.same;
    const focused = selected === properties.id;
    return {...feature, properties: {...properties, delta, color, name: delta ? `${properties.name} · ${signedIndex(delta)}` : properties.name,
      width: 2 + Math.min(Math.abs(delta) * 1.15, 6) + (focused ? 3 : 0), opacity: delta || focused ? .98 : .25}};
  }).sort((a, b) => Number(a.properties.id === selected) - Number(b.properties.id === selected) ||
    Number(a.properties.delta < 0) - Number(b.properties.delta < 0) || Math.abs(a.properties.delta) - Math.abs(b.properties.delta));
  return collection([...routes, ...stages]);
}

function renderCorridorLegend(planning, replayComparison, openingImpact, capacityImpact, annualChange, impactKind) {
  if (corridorPickerActive()) {
    renderCorridorPickerLegend();
    return;
  }
  const {focusAreas: areas, industry, freight, formats, theaters, bridgeColor, hubLabel, power} = activeCorridorScenario;
  const hazard = capacityImpact?.hazard;
  const firstBuild = capacityImpact?.firstBuild;
  const landfall = capacityImpact && corridorView.capacityReview?.landfall;
  const capacityLayer = firstBuild ? ["首建货运变化", "First investment freight"]
    : hazard ? ["灾害货流变化", "Disaster freight impact"] : ["运力调整影响", "Capacity impact"];
  const investment = corridorProjectImpactKind(impactKind);
  const project = impactKind === "project";
  const mapImpact = corridorHasFreightImpactMap(impactKind);
  const layers = project ? {"response-impact": ["工程货流差值", "Project freight change"],
    "response-before": ["剔除工程", "Without project"], flow: ["计入工程", "With project"]}
    : investment ? {"response-impact": ["投运差值", "Commissioning change"],
    "response-before": ["工程未投运", "Without commissioning"], flow: ["工程投运", "With commissioning"]}
    : mapImpact ? {"response-impact": ["应对前后差值", "Response change"],
    "response-before": ["各地原安排", "Ordinary operations"], flow: ["地区调整后", "After response"]}
    : capacityImpact ? {"capacity-impact": capacityLayer, flow: landfall ? ["登陆年预估货流", "Projected landfall freight"] : ["本年货流", "This year’s freight"]}
    : {...corridorLayers, ...(industry ? {components: ["部件货流", "Components"]} : {}),
      ...(power ? {power: ["供电与互济", "Power exchange"]} : {})};
  if (!mapImpact && !capacityImpact && industry?.materials) layers.components = ["原料与部件", "Materials & components"];
  if (activeCorridorScenario.naturalHazards && ["plan", "network", "report"].includes(corridorView.tab) && corridorHazardRiskSites().length) {
    layers["hazard-risk"] = ["灾害风险", "Disaster risk"];
  }
  if (openingImpact) layers["opening-impact"] = ["工程投运影响", "Opening impact"];
  if (annualChange?.changes.length) layers["annual-change"] = ["年度货量变化", "Year-over-year freight"];
  if (corridorView.tab === "replay" && !replayComparison && activeCorridorScenario.id === mainCorridorScenarioId) {
    layers["campaign-results"] = ["经营成果", "Campaign results"];
  }
  if (activeCorridorScenario.id === mainCorridorScenarioId && corridorInfrastructureAvailable()) {
    layers.infrastructure = corridorInfrastructureLabel;
  }
  const layer = planning || replayComparison ? "flow" : corridorView.layer;
  const regional = corridorRegionalOverviewEnabled(layer, Boolean(planning || replayComparison));
  const showPower = power && (layer === "power" || (planning && corridorPlanningViewsPower(planning)));
  const focus = areas ? `<select id="corridor-focus" aria-label="${tr("地图范围", "Map area")}">
      <option value="overview" ${corridorView.area === "overview" ? "selected" : ""}>${["hazard-risk", "infrastructure"].includes(layer)
        ? tr("全部设施", "All sites") : tr("联运全线", "Full route")}</option>
      ${Object.entries(areas).map(([id, area]) => `<option value="${id}" ${id === corridorView.area ? "selected" : ""}>${localized(area.label)}</option>`).join("")}</select>` : "";
  const layerControl = firstBuild ? "" : replayComparison ? corridorReplayComparisonLayers(replayComparison)
    : planning ? `<select id="corridor-plan-map" aria-label="${tr("对比地图图层", "Comparison map layer")}">
      ${[["delta", tr("差值 B − A", "Change B − A")], ["a", tr("方案 A", "Plan A")], ["b", tr("方案 B", "Plan B")]]
        .map(([id, label]) => `<option value="${id}" ${id === corridorView.planner.map ? "selected" : ""}>${label}</option>`).join("")}</select>`
    : `<label for="corridor-layer" class="visually-hidden">${tr("走廊图层", "Corridor layer")}</label>
    <select id="corridor-layer">${Object.entries(layers).map(([id, label]) =>
      `<option value="${id}" ${id === "flow" && regional ? "data-regional-flow" : ""} ${id === layer ? "selected" : ""}>${localized(label)}</option>`).join("")}</select>`;
  $("#corridor-layers").innerHTML = layerControl + focus;
  const allRoutes = Object.entries(corridorRoutes(activeCorridorScenario));
  const formatLegend = ({color, label, dashed}) => `<span class="legend-row corridor-legend-route">
    <i ${dashed ? 'class="corridor-legend-dashed"' : ""} style="--route-color:${color}"></i>${localized(label)}</span>`;
  const orderStageLegend = planning?.orderStages?.some(({id}) => id === corridorView.selection?.routeCapacity)
    ? formatLegend({color: corridorCapacityMapColors.route, label: ["所查运力环节", "Selected capacity stage"]}) : "";
  if (layer === "infrastructure") {
    $("#legend").innerHTML = `<div class="legend-title">${localized(corridorInfrastructureLabel)}</div><div class="legend-list">
      ${Object.entries(corridorInfrastructurePhases).map(([phase, {color, label}]) => `<span class="legend-row corridor-infrastructure-key"
        data-infrastructure-phase="${phase}" style="--infrastructure-color:${color}"><i></i>${localized(label)}</span>`).join("")}</div>`;
    return;
  }
  if (layer === "hazard-risk") {
    const kinds = new Set(corridorHazardRiskSites().map(({kind}) => kind));
    $("#legend").innerHTML = `<div class="legend-title">${localized(layers["hazard-risk"])}</div><div class="legend-list">
      ${[...kinds].map((kind) => formatLegend({color: corridorHazardRiskColors[kind], label: corridorHazardRiskLabels[kind]})).join("")}</div>`;
    return;
  }
  if (replayComparison?.map === "delta" && replayComparison.frame) {
    $("#legend").innerHTML = corridorReplayComparisonLegend(formatLegend);
    return;
  }
  if (layer === "campaign-results") {
    $("#legend").innerHTML = `<div class="legend-title">${tr("相关线路货量变化", "Connected route changes")}</div><div class="legend-list">
      ${formatLegend({color: corridorMapChangeColors.up, label: ["货量增加", "More freight"]})}
      ${formatLegend({color: corridorMapChangeColors.down, label: ["货量减少", "Less freight"], dashed: true})}</div>`;
    return;
  }
  if (layer === "annual-change") {
    $("#legend").innerHTML = `<div class="legend-title">${tr("年度货量变化", "Year-over-year freight")}</div><div class="legend-list">
      ${formatLegend({color: corridorMapChangeColors.up, label: ["本年多运", "More this year"]})}
      ${formatLegend({color: corridorMapChangeColors.down, label: ["本年少运 · 虚线", "Less this year · dashed"], dashed: true})}
      ${corridorView.selection?.routeCapacity ? formatLegend({color: corridorCapacityMapColors.route,
        label: ["所选运力环节", "Selected capacity stage"]}) : ""}</div>`;
    return;
  }
  if ((planning && corridorView.planner.map === "delta") || ["opening-impact", "capacity-impact", "response-impact"].includes(layer)) {
    const labels = layer === "opening-impact" || firstBuild || investment
      ? {up: ["投运后多运", "More after opening"], down: ["投运后少运 · 虚线", "Less after opening · dashed"], same: ["货量相同", "Equal freight"]}
      : layer === "response-impact"
        ? {up: ["应对后多运", "More after response"], down: ["应对后少运 · 虚线", "Less after response · dashed"], same: ["货量相同", "Equal freight"]}
      : layer === "capacity-impact" ? hazard
        ? {up: ["因灾多运", "More after disruption"], down: ["因灾少运 · 虚线", "Less after disruption · dashed"], same: ["货量相同", "Equal freight"]}
        : {up: ["调整后多运", "More after adjustment"], down: ["调整后少运 · 虚线", "Less after adjustment · dashed"], same: ["货量相同", "Equal freight"]}
      : showPower ? {up: ["B 输电更多", "More power in B"], down: ["B 输电更少 · 虚线", "Less power in B · dashed"], same: ["用量相同", "Equal use"]}
        : {up: ["B 多运", "More in B"], down: ["B 少运 · 虚线", "Less in B · dashed"], same: ["货量相同", "Equal freight"]};
    $("#legend").innerHTML = `<div class="legend-title">${layer === "opening-impact" ? tr("工程投运影响", "Opening impact")
      : layer === "capacity-impact" ? hazard || firstBuild ? localized(capacityLayer) : tr("运力变动与分流", "Capacity changes and rerouting")
      : layer === "response-impact" ? project ? tr("工程货流贡献", "Project freight contribution")
        : investment ? tr("地区工程投运影响", "Regional commissioning impact")
        : tr("地区应对的货流差值", "Freight change from responses")
        : showPower ? tr("电力互济差值", "Power exchange change") : tr("模拟货流差值", "Simulated freight change")}</div><div class="legend-list">
      ${Object.entries(corridorMapChangeColors).map(([id, color]) => formatLegend({color, label: labels[id], dashed: id === "down"})).join("")}
      ${orderStageLegend}
      ${(mapImpact || capacityImpact) && corridorView.selection?.routeCapacity ? formatLegend({color: corridorCapacityMapColors.stage,
        label: ["所查运力环节", "Selected capacity stage"]}) : ""}
      </div>`;
    return;
  }
  if (showPower) {
    $("#legend").innerHTML = `<div class="legend-title">${tr("模拟电力互济", "Simulated power exchange")}</div><div class="legend-list">
      ${formatLegend({color: "#f1cf79", label: ["互济通道", "Exchange link"]})}
      ${formatLegend({color: "#ffa987", label: ["额度用尽", "At limit"]})}</div>`;
    return;
  }
  if (corridorCapacitySelection(layer)) {
    const colors = corridorCapacityMapColors;
    $("#legend").innerHTML = `<div class="legend-title">${tr("线路瓶颈", "Route bottleneck")}</div><div class="legend-list">
      ${formatLegend({color: colors.route, label: ["所选线路", "Selected route"]})}
      ${formatLegend({color: colors.alternative, label: ["同货品线路", "Other routes for this cargo"]})}
      ${formatLegend({color: colors.stage, label: ["所查环节", "Selected stage"]})}</div>`;
    return;
  }
  if (!replayComparison && corridorFreightPathSelected(layer)) {
    $("#legend").innerHTML = `<div class="legend-title">${tr("已结算货运", "Settled freight")}</div><div class="legend-list">
      ${formatLegend({color: corridorCapacityMapColors.route, label: ["所选发运线路", "Selected shipment route"]})}</div>`;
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
    ${orderStageLegend}${routes}${industry ? formatLegend(industry) : ""}${industry?.materials && layer === "components" ? formatLegend(industry.materials) : ""}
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
  const places = overlay.strait ? atlasRegionalData().records : null;
  const legend = $("#legend");
  if (places && legend.childElementCount) {
    const key = document.createElement("details");
    key.className = "corridor-stat-game-key";
    key.innerHTML = `<summary>${tr("游戏图例", "Game legend")}</summary><div class="control-surface corridor-stat-game-key-body"></div>`;
    key.lastElementChild.append(...legend.childNodes);
    legend.append(key);
  }
  legend.insertAdjacentHTML(places ? "afterbegin" : "beforeend", `<div class="corridor-stat-legend" data-corridor-stat-legend>
    <div class="legend-title">${title}</div>
    ${overlay.regional ? atlasRegionalLegend(metric, {controls: false, heading: false})
      : atlasStatLegend(metric, year, state.statistics.status, {controls: false})}
    ${places ? `<div class="corridor-stat-places">${overlay.ids.map((id, index) => `<span class="legend-row">
      <i class="swatch" style="background:${atlasRegionalOutline[index]}"></i>${escape(localized(places[id].label))}</span>`).join("")}</div>` : ""}
    </div>`);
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
  const {nodes} = activeCorridorScenario;
  const plan = corridorProject(activeCorridorScenario, id, corridorRun);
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
  const upkeep = tr(`维护 ${plan.upkeep} 点／年`, `${plan.upkeep} pts yearly upkeep`);
  return `<article class="project-card corridor-project ${staged ? "corridor-staged" : ""}">
      <header><h3>${localized(plan.label)}</h3><span>${budgetPoints(plan.cost)}</span></header>
      <p>${localized(plan.detail)}</p><small>${localized(node.label)} · ${upkeep}</small>
      <div class="project-actions">${action}<span class="project-status">${escape(status)}</span></div></article>`;
}

function corridorFollowupCard() {
  const order = corridorFollowupOrder(activeCorridorScenario, corridorRun);
  if (!order) return "";
  const {followup, year} = order;
  const next = year + 1;
  const current = next === corridorYear(corridorRun);
  const placed = corridorRun.draft.project === followup;
  const project = corridorProject(activeCorridorScenario, followup, corridorRun);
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

function corridorPlannedBookingCards() {
  const scenario = activeCorridorScenario;
  const current = corridorYear(corridorRun);
  return corridorPlannedBookings(scenario, corridorRun).map(({project, year, offer}) => {
    const route = scenario.agreements[offer.id].route;
    const title = localized(scenario.routes[route].label);
    const work = localized(corridorProject(scenario, project, corridorRun).label);
    const fee = budgetPoints(offer.fee);
    const due = year === current;
    const staged = due && corridorRun.draft.booking?.id === offer.id;
    const status = staged ? tr("已安排本年报价", "Offer scheduled") : due ? tr("本年确认报价", "Review this year’s offer")
      : tr(`${corridorYearLabel(year)}确认报价`, `Review in ${corridorYearLabel(year)}`);
    return `<section class="corridor-explanation" data-planned-booking="${offer.id}" data-plan-year="${year}">
      <h3>${tr("订舱计划", "Planned booking")} · ${title}</h3>
      <p class="fine">${work} · ${status} · ${tr(`每批 ${fee}`, `${fee} per lot`)}</p>
      ${due && !corridorRun.draft.booking ? `<button type="button" class="secondary" data-corridor-action="planned-booking"
        data-corridor-id="${offer.id}">${tr("查看本年报价", "Review offer")}</button>` : ""}
    </section>`;
  }).join("");
}

function corridorPlanPanel(report, openingPlanChallenge) {
  const region = activeCorridorScenario.regions[corridorRun.side];
  const year = corridorYear(corridorRun);
  const paths = activeCorridorScenario.developmentPaths?.[corridorRun.side];
  const campaignOpening = year === 1 && activeCorridorScenario.id === mainCorridorScenarioId;
  const pathProjects = paths?.flatMap(({projects}) => projects) ?? [];
  const hazardConfig = activeCorridorScenario.naturalHazards?.[corridorRun.hazardRules];
  const hazardSites = hazardConfig?.sites;
  const cashGap = activeCorridorScenario.id === mainCorridorScenarioId && corridorCashDecision(corridorRun, report);
  const ids = Object.entries(activeCorridorScenario.projects).filter(([id, project]) =>
    corridorOwner(activeCorridorScenario, id) === corridorRun.side && project.available <= year && !pathProjects.includes(id) &&
    (!project.hazard || hazardSites?.[project.hazard]?.hardening === id && report.hazard?.id !== project.hazard))
    .map(([id]) => id);
  if (year === 1) {
    const priority = new Map(region.first.map((id, index) => [id, index]));
    ids.sort((a, b) => (priority.get(a) ?? priority.size) - (priority.get(b) ?? priority.size));
  }
  const invitation = activeCorridorScenario.cooperation?.regionalOffers ? corridorInvitationNotice(report) : "";
  const stop = corridorView.advanceSummary?.boundary;
  const invitationStop = stop?.kind === "invitation" && stop.year === report.year;
  const news = !invitation && activeCorridorScenario.cooperation?.regionalReview ? corridorRegionalNotice(report) : "";
  const development = paths ? corridorDevelopmentPanel(paths, campaignOpening) : "";
  const finalService = activeCorridorScenario.id === mainCorridorScenarioId && corridorClosingOrderServices(report)[0];
  const tradeChallenge = activeCorridorScenario.id === mainCorridorScenarioId ? corridorTradeChallengeBrief(report) : "";
  return `<section class="${year === 1 ? "corridor-opening" : ""}">
    ${corridorView.goal ? corridorGoalReviewBrief() : ""}
    ${tradeChallenge}
    ${campaignOpening ? corridorFirstBuildBrief(report) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorFirstYearHandoff(report, ids) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorOpeningPlanBrief(openingPlanChallenge) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorResearchDeadlineBrief() : ""}
    ${campaignOpening ? development : ""}
    ${finalService ? corridorClosingBrief(finalService) : ""}
    ${["kazakhstan", "xinjiang"].includes(corridorRun.side) ? corridorRailCrossingLinks(report) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorAdvanceSummary(report) : ""}
    ${invitationStop ? "" : invitation}
    ${report.hazard ? corridorHazardPanel(report, true) : ""}
    ${cashGap && corridorView.advanceSummary?.boundary.kind !== "cash-gap" ? corridorBudgetBrief(report, true) : ""}
    ${corridorView.goal ? corridorAssessmentBrief(report, true) + corridorAssessmentPreparationBrief() : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorBookingExpiryNotice() : ""}
    ${report.bookingAdjustment ? corridorBookingAdjustmentResult(report, true) : ""}
    ${activeCorridorScenario.cooperation?.connections ? corridorFeederPackageDraft(report) : ""}
    ${activeCorridorScenario.cooperation?.connections ? corridorFeederChallengeBrief(report) : ""}
    ${report.event.market ? corridorMarketPreparationBrief() : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId && report.flow.stock ? corridorReserveWatchPanel(report) : ""}
    ${activeCorridorScenario.contractMarkets ? corridorOrderPreparationCard() + corridorOrderTargetCard(report) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorTransitChallengeBrief(report) : ""}
    ${report.contractResponses ? corridorContractResponsePanel(report, true) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorCommissioningBrief(report, true) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId && (!campaignOpening || corridorRun.draft.project)
      ? corridorConstructionBrief() : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorProjectOperationBrief() : ""}
    ${hazardConfig && !campaignOpening ? corridorHazardPreparationNotice(report, hazardConfig) : ""}
    ${corridorView.goal ? corridorFreightScheduleBrief() : ""}
    ${!finalService && !tradeChallenge && activeCorridorScenario.id === mainCorridorScenarioId ? corridorClosingBrief() : ""}
    ${corridorFollowupCard()}${corridorPlannedBookingCards()}
    ${cashGap ? "" : corridorBudgetBrief(report, true)}
    ${!campaignOpening && activeCorridorScenario.id === mainCorridorScenarioId ? corridorRegionalIndustryPanel(report, true) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorEventImpactNotice(report) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorProductionPressurePanel(report, true) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId && !campaignOpening && !report.hazard ? corridorFreightPressureNotice(report) : ""}
    ${activeCorridorScenario.cooperation?.connections ? corridorConnectionNotice(report) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId ? corridorQualificationBrief(report.year) : ""}
    ${corridorView.goal ? corridorGoalOverview() : ""}
    ${report.event.market ? corridorMarketBrief(report) : ""}
    ${activeCorridorScenario.contractMarkets ? corridorContractBrief(report) : ""}
    ${report.flow.manufacturing && activeCorridorScenario.id === mainCorridorScenarioId ? corridorSupplyBrief(report) : ""}
    ${campaignOpening ? "" : development}
    ${paths ? news : ""}
    <div class="section-bar corridor-plan-title"><h2>${paths ? tr("其他投资", "Other investments")
      : year === 1 ? tr("首项投资", "First investment") : tr("安排投资", "Plan investment")}</h2>
      ${year <= activeCorridorScenario.years ? `<button class="secondary" type="button" data-corridor-action="open-planner">${activeCorridorScenario.dispatch
        ? tr("对比方案", "Compare plans") : tr("对比投资", "Compare investments")}</button>` : ""}</div>
    ${campaignOpening ? "" : `<p class="subhead">${localized(region.intro)}</p>`}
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
  const routes = Object.entries(corridorRoutes(activeCorridorScenario)).filter(([id, route]) =>
    rows[id] && corridorRouteOpen(activeCorridorScenario, route, report.year));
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
  const mappedPower = grid && corridorPowerFacilityMapped(id);
  const scene = corridorFacilityScene(id);
  const terminal = scene && Object.hasOwn(corridorTerminalSites, id);
  const factory = terminal && corridorTerminalSites[id].factory;
  const settled = report.year <= corridorRun.completedYears;
  const works = scene ? corridorFacilityWorksites(activeCorridorScenario, corridorRun, report, id) : [];
  const plot = works.find(({key}) => key === corridorView.selection?.plot);
  const expansion = plot && !settled && corridorExpansionOpportunity(activeCorridorScenario, corridorRun);
  const expansionPlot = expansion && plot.choices.includes(expansion.id);
  const expansionPlan = expansionPlot && corridorOpeningPlan(activeCorridorScenario, corridorRun);
  const firstSite = !settled && scene && corridorFirstBuildProject()?.node === id;
  const firstChoices = firstSite ? corridorFirstBuildOptions(plot, report) : null;
  const preview = firstChoices && corridorWorksitePreview(plot, corridorView.selection?.projectPreview);
  const hazardSites = activeCorridorScenario.naturalHazards?.[corridorRun.hazardRules]?.sites;
  const riskLens = corridorView.layer === "hazard-risk";
  const crossings = terminal && !plot && !riskLens && corridorTerminalSites[id].approach ? corridorRailCrossingLinks(report, id) : "";
  const hazard = !plot && report.hazard?.node === id ? corridorHazardPanel(report, !settled, {atFacility: true}) : "";
  const protection = hazardSites && (!hazard || riskLens) ? corridorFacilityHazardRisk(id, hazardSites, works, report, plot) : "";
  const canZoom = scene || atlasSurfaceByNode.has(id);
  const ids = scene && settled ? [] : plot ? (plot.joint ? [] : plot.choices)
    : Object.keys(activeCorridorScenario.projects).filter((p) => activeCorridorScenario.projects[p].node === id
      && activeCorridorScenario.projects[p].available <= corridorYear(corridorRun));
  const owner = node.owner ? `${corridorRegionName(node.owner)} · ${node.owner === corridorRun.side
    ? tr("你管理的设施", "Your facility") : tr("其他地区管理", "Managed by another region")}` : tr("外部转运节点", "External transfer hub");
  const figures = `<div class="corridor-limit"><span>${label}</span><strong>${format(used)} / ${format(capacity)}</strong></div>`;
  const projects = firstChoices ? corridorFirstBuildBoard(firstChoices, preview)
    : ids.length ? `<div class="project-list corridor-projects corridor-node-projects">
    ${expansionPlot ? `<div class="section-bar">
      <h3 id="corridor-expansion-site-heading" tabindex="-1">${tr("二期扩建", "Phase-two expansion")}</h3>
      ${corridorExpansionButton(true)}</div>` : ""}
    ${expansionPlan ? `<p class="fine" data-expansion-site-plan="${expansionPlan.phaseTwoYear ?? "none"}">
      ${corridorExpansionTargetLabel(expansionPlan.phaseTwoYear)}</p>` : ""}
    ${ids.map((plan) => corridorPlanCard(plan)).join("")}</div>` : "";
  const selectedFirstPlot = firstSite && plot;
  const selectedPriorityPlot = selectedFirstPlot || expansionPlot;
  const routeStop = corridorView.selection?.routeStop;
  const senaiSupply = scene && !plot && id === "senai" &&
    (!routeStop || activeCorridorScenario.routes[routeStop.selection.id]?.cargo === "jiangsu-johor-modules");
  const strait = terminal && !plot && !riskLens && corridorStraitPortLink(id);
  const showStrait = strait && corridorView.selection.straitOpen;
  const gateway = !plot && !riskLens && (terminal && corridorTerminalSites[id].portAccounting ||
    corridorTransitProgram(activeCorridorScenario, corridorRun)?.node === id);
  return `<h2 id="corridor-facility-heading" tabindex="-1">${localized(node.label)}</h2>
    <p class="subhead">${owner}${scene ? ` · ${corridorYearLabel(report.year)} · ${settled ? tr("已结算", "Settled") : tr("预计", "Forecast")}` : ""}</p>
    ${canZoom || riskLens || routeStop ? `<div class="inline-actions corridor-facility-actions">
      ${routeStop ? `<button class="secondary" type="button" data-corridor-action="terminal-stop-back">${tr("返回货运线路", "Back to freight route")}</button>` : ""}
      ${riskLens ? `<button class="secondary corridor-risk-back" type="button" data-corridor-action="hazard-risk-overview">${tr("全部风险设施", "All risk sites")}</button>` : ""}
      ${canZoom ? `<button class="secondary" type="button" data-corridor-action="facility-closeup"
        data-corridor-id="${id}">${tr("放大到设施", "Zoom to facility")}</button>` : ""}
      ${terminal && !plot && id === "lianyungang" ? `<button class="secondary corridor-module-link" type="button"
        data-corridor-action="terminal-stage" data-corridor-id="jiangsuModules">${tr("部件集货", "Module consolidation")}</button>` : ""}
      ${strait ? `<button class="secondary" id="corridor-strait-toggle" type="button" data-corridor-action="strait-toggle"
        data-corridor-id="${id}" aria-expanded="${Boolean(showStrait)}"${showStrait ? ' aria-controls="corridor-strait-ports"' : ""}>
        ${tr("三港联运", "Three-port corridor")}</button>` : ""}
      ${mappedPower && !settled ? `<button class="secondary corridor-grid-facility-link" type="button" data-corridor-action="power-facility-grid"
        data-corridor-id="${id}">${corridorView.powerFacilityOrigin?.node === id ? tr("返回电网", "Back to power map")
          : tr("本年供电账目", "Power for this year")}</button>` : ""}
      ${scene && settled && !corridorFinished(corridorRun, activeCorridorScenario) ? `<button class="secondary" type="button"
        data-corridor-action="facility-current">${tr("规划本年", "Plan this year")}</button>` : ""}
      </div>` : ""}
    ${firstSite && !plot && !riskLens ? `<p class="corridor-first-plot-tip">${tr("选地图上描边的建设地块，再挑一项工程。",
      "Select an outlined plot on the map, then choose a project.")}</p>` : ""}
    ${riskLens && !plot ? protection : ""}
    ${crossings}
    ${hazard}
    ${showStrait ? corridorStraitPanel(id, report, strait) : ""}
    ${scene && !factory && !crossings && !gateway ? figures : ""}
    ${terminal && !plot && corridorTerminalSites[id].handling ? corridorTerminalCapacityNotice(id, report) : ""}
    ${terminal && id === "tuas" ? corridorTuasAutomation(report, report.flow.power?.grids.singapore) : ""}
    ${terminal && !plot ? corridorTerminalFeederPanel(id, report) : ""}
    ${id === "urumqi" && !plot && !riskLens && !settled ? corridorTerminalTradeControls(id, node.limit, report.year) : ""}
    ${gateway ? corridorPortFreightPanel(report, id) : ""}
    ${senaiSupply ? corridorModuleSupplyPanel(report) : ""}
    ${mappedPower ? corridorPowerFacilitySupply(grid, report) : ""}
    ${scene && !plot && report.flow.stock && !factory ? corridorFacilityStock(id, report, !settled) : ""}
    ${factory && !plot ? corridorNanzihOperations(report, works, !settled) : ""}
    ${scene ? corridorFacilityWorksitePanel(works, report, plot) : ""}
    ${selectedPriorityPlot ? projects : ""}
    ${terminal && !factory ? corridorTerminalTraffic(id, report) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId && corridorRailCrossingHubs.has(id) ? corridorRailCrossingLinks(report) : ""}
    ${riskLens && !plot ? "" : protection}
    <p>${localized(node.note)} ${corridorSourceLink(node.source, tr("来源", "Source"))}
      ${terminal && id === "tuas" && report.flow.power?.grids.singapore.industryCapacity !== undefined
        ? corridorSourceLink("tuasAutomation") : ""}</p>
    ${mappedPower ? `<p class="fine">${tr("工程与设施布置为游戏示意。", "The facility and its layout are schematic.")}</p>` : ""}
    ${scene ? "" : figures}
    ${grid && !mappedPower ? `<div class="corridor-limit"><span>${tr("产业供电", "Industry supply")}</span><strong>${grid.industry} / ${grid.industryDemand}</strong></div>`
      : !grid && node.showUsage && !terminal ? corridorNodeUsage(node, report.flow) : ""}
    ${report.cooperation && !(scene && settled) ? corridorJointNode(id, report) : ""}
    ${selectedPriorityPlot ? "" : projects}`;
}

function corridorNodeUsage(node, flow) {
  const entries = corridorFacilityRoutes(flow, node.limit);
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
  for (const id of Object.keys(scenario.projects)) {
    const project = corridorProject(scenario, id, run);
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
  const capacityTrace = corridorView.tab === "network" && activeCorridorScenario.id === mainCorridorScenarioId && !connection?.planned;
  const itinerary = activeCorridorScenario.dispatch ? [...route.path.map((edge) => activeCorridorScenario.edges[edge].from),
    activeCorridorScenario.edges[route.path.at(-1)].to].map((node) => activeCorridorScenario.nodes[node].label).filter(Boolean) : [];
  const component = activeCorridorScenario.freight?.[route.cargo];
  const project = connection && activeCorridorScenario.cooperation.projects[connection.project];
  const origin = corridorView.tab === "network" && corridorView.selection?.terminalOrigin;
  const showProject = !reviewing && (forecast || !origin?.strait) && project?.partners.includes(corridorRun.side);
  const fromCapacity = forecast && corridorView.capacityReview?.route === id;
  const routeReview = forecast && corridorView.routeReview?.id === id && corridorView.routeReview;
  const turnCapacity = routeReview?.turnCapacity;
  const standardOffer = fromCapacity || Boolean(turnCapacity) || routeReview?.layer === "opening-impact";
  const priority = !reviewing && forecast && (connection || standardOffer) && corridorPriorityOffer(id, report.year, standardOffer);
  const stored = report.flow.stock ? corridorTotal(Object.values(report.flow.stock), (row) => row.routes[id] ?? 0) : 0;
  const extraOwner = activeCorridorScenario.background && corridorRegionName(activeCorridorScenario.background.owner);
  const extra = !background ? "" : background.route ? tr(`${extraOwner}货物使用了大士港 ${background.delivered} 批运力。`,
      `${extraOwner} freight used ${background.delivered} lots of Tuas capacity.`)
    : tr(`大士港另外处理 ${background.delivered} 批背景转运，共有 ${background.demand} 批背景需求。`,
      `Tuas handled ${background.delivered} of ${background.demand} lots of other transshipment demand.`);
  const status = connection ? `${corridorConnectionStatus(connection.project, report)} · ${tr("模拟支线", "Scenario feeder")}`
    : forecast ? tr("模拟预测", "Simulation forecast") : tr("模拟结算", "Settled simulation");
  const originSite = origin && corridorTerminalSites[origin.selection.id];
  const strait = corridorView.tab === "network" && !origin?.strait && corridorStraitRouteLink(row);
  const stops = corridorView.tab === "network"
    ? corridorRouteTerminalStops(activeCorridorScenario, route, report.year, origin?.selection.id) : [];
  const annualReturn = routeReview?.layer === "annual-change";
  const heading = `<h2 id="corridor-route-heading" tabindex="-1">${localized(route.label)}</h2>`;
  const returnYear = routeReview && corridorYearLabel(routeReview.year);
  const turnReturn = routeReview?.tab === "report" ? tr("返回战报", "Back to report") : tr("返回本年", "Back to turn");
  const returnLabel = turnCapacity ? turnReturn : annualReturn ? tr(`返回${returnYear}货运图`, `Back to ${returnYear} freight map`)
    : tr(`返回${returnYear}工程影响`, `Back to ${returnYear} opening impact`);
  const capacity = capacityTrace ? corridorRouteCapacityPanel(route, row, report) : "";
  return `${routeReview ? `<div class="corridor-route-return">${heading}
    <button type="button" class="secondary" data-corridor-action="route-current-back"
      aria-label="${escape(returnLabel)}">${turnCapacity ? turnReturn : tr("返回货运图", "Back to map")}</button>
    </div>` : heading}
    <p class="subhead">${corridorYearLabel(report.year)} · ${status}</p>
    ${turnCapacity ? capacity : ""}
    ${routeYear ? corridorRouteYearSummary(row, report, Boolean(investments)) : ""}
    ${routeYear && corridorView.tab === "network" ? corridorRouteHazardLinks(route, report.year) : ""}
    ${corridorView.tab === "network" && report.hazard && !corridorView.capacityReview ? corridorRouteDisasterImpact(id, report) : ""}
    <div class="inline-actions">${origin
      ? `<button type="button" class="secondary" data-corridor-action="terminal-back">${originSite?.factory ? tr("返回封测园区", "Back to the plant")
        : originSite?.approach ? tr("返回换装场", "Back to transfer yard") : tr("返回港区", "Back to terminal")}</button>` : ""}
      ${priority ? `<button type="button" class="secondary" data-corridor-action="route-booking" data-corridor-id="${id}">
        ${tr("预约次年优先舱位", "Book next year’s priority slots")}</button>` : ""}
      <button type="button" class="secondary" data-corridor-action="locate-route"
      data-corridor-id="${id}">${tr("在地图追踪路线", "Trace route on map")}</button>
      ${strait ? `<button type="button" class="secondary" data-corridor-action="strait-port" data-corridor-id="${strait[1].gateway}">
        ${tr("查看三港联运", "View three-port corridor")}</button>` : ""}
      ${stops.map((stop) => {
        const name = localized(activeCorridorScenario.nodes[stop].label);
        return `<button type="button" class="secondary" data-corridor-action="terminal-stop" data-corridor-id="${stop}">
          ${tr(`查看${name}`, `Inspect ${name}`)}</button>`;
      }).join("")}
      ${investments && forecast && !routeYear ? `<button type="button" class="secondary" data-corridor-action="route-investments">
        ${tr("看线路投资", "View route investments")}</button>` : ""}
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
    ${component?.buyer && !reviewing && activeCorridorScenario.id === mainCorridorScenarioId ? corridorSupplierMarket(route.cargo, report) : ""}
    ${capacityTrace ? (turnCapacity ? "" : capacity) + corridorRouteAlternatives(row, report, forecast)
      : row.limits.map((key) => `<div class="corridor-limit"><span>${localized(activeCorridorScenario.limits[key])}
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
  if (corridorView.layer === "hazard-risk") {
    return selected?.type === "corridor-node" ? corridorNodeDetails(selected.id, report)
      : corridorHazardRiskOverview(corridorHazardRiskSites(report.year));
  }
  const regional = corridorRegionalOverviewEnabled();
  const segment = regional && selected?.type === "corridor-segment"
    ? corridorRegionalTraffic(activeCorridorScenario, report).find(({id}) => id === selected.id) : null;
  return `${selected?.type === "corridor-node" ? corridorNodeDetails(selected.id, report)
    : selected?.type === "corridor-route" ? corridorRouteDetails(selected.id, report)
    : segment ? corridorRegionalSegmentDetails(segment, report, forecast)
    : `<h2>${tr("走廊货流", "Corridor freight")}</h2><p class="subhead">${corridorYearLabel(report.year)} · ${forecast ? tr("预计", "Forecast") : tr("已结算", "Settled")}</p>`}
    ${regional && !selected && corridorView.area === "overview" ? corridorRegionalSegmentList(report) : ""}
    ${report.flow.stock ? corridorStockPanel(report, forecast, !selected, selected?.type === "corridor-node" && !selected.plot
      && corridorFacilityScene(selected.id) ? selected.id : null) : ""}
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

function corridorLedgerSubject(scenario, kind, reference) {
  const route = ["freight", "booking", "booking-adjustment"].includes(kind) && scenario.routes?.[reference];
  if (kind === "hazard-aid") {
    const site = Object.values(scenario.naturalHazards).find(({sites}) => sites[reference]?.aid)?.sites[reference];
    return scenario.nodes[site?.node]?.label;
  }
  return route?.label ?? scenario.freight?.[reference]?.label ?? corridorProject(scenario, reference, corridorRun)?.label
    ?? scenario.cooperation?.projects[reference]?.label ?? scenario.warehouses?.[reference]?.label
    ?? scenario.strategy?.technologies[reference]?.label ?? scenario.strategy?.policies[reference]?.label
    ?? scenario.power?.links[reference]?.label ?? scenario.limits[reference];
}

function corridorBudgetBrief(report, forecast) {
  if (activeCorridorScenario.id !== mainCorridorScenarioId) return "";
  const {side} = corridorRun;
  const {closing, held, available} = corridorCashPosition(report, side);
  const gap = forecast && available < 0;
  return `<div class="corridor-local-decision"${gap ? " data-cash-gap" : ""}>
    <span><strong>${gap ? tr("预计预算缺口", "Projected cash shortfall")
      : forecast ? tr("预计本地资金", "Projected local cash") : tr("本地资金", "Local cash")}</strong>
      <small>${gap ? tr(`缺 ${budgetPoints(-available)}`, `${budgetPoints(-available)} shortfall`)
        : held ? tr(`扣除锁款后可用 ${budgetPoints(available)}`, `${budgetPoints(available)} available after hold`)
          : `${format(report.opening[side])} → ${budgetPoints(closing)}`}</small></span>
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

function corridorLocalDecisionBrief(report, previous) {
  if (report !== corridorLocalDecisionOrigin()) return "";
  const scenario = activeCorridorScenario;
  const {side} = corridorRun;
  const products = Object.entries(scenario.freight).filter(([, item]) => item.owner === side && !item.buyer);
  if (!products.length) products.push(["", null]);
  const plans = tr("对比下年", "Compare next year");
  const shortages = corridorProductionConstraints.get(report.flow);
  return `<section class="corridor-local-decisions" aria-label="${tr("本地履约与下年方案", "Local fulfilment and next-year plans")}">
    ${products.map(([id, item]) => {
      const row = report.flow.shipments[id];
      const label = item ? localized(item.label) : corridorLocalActivityLabel(scenario, side);
      const old = previous?.flow.shipments[id];
      const volume = old ? tr(`交付／订单 ${old.delivered}／${old.orders} → ${row.delivered}／${row.orders} 批`,
        `Delivered / orders ${old.delivered}/${old.orders} → ${row.delivered}/${row.orders}`)
        : item ? tr(`交付 ${row.delivered}／${row.orders} 批`, `Delivered ${row.delivered}/${row.orders} lots`)
        : corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report));
      const shortfall = row?.unmet ? tr(` · 缺 ${row.unmet} 批`, ` · ${row.unmet} unfilled`) : "";
      const shortage = shortages?.get(id);
      return `<div class="corridor-local-decision" data-local-product="${id}"><span><strong>${label}</strong><small>${volume}${shortfall}</small>
        ${shortage ? `<small data-local-shortage>${corridorProductionShortageText(scenario.industry.recipes[id], shortage.missing)}</small>` : ""}</span>
        <button class="secondary" type="button" data-corridor-action="open-planner" data-corridor-id="local" data-corridor-product="${id}">
          ${plans}</button></div>`;
    }).join("")}</section>`;
}

function corridorUpcomingReportCards(next) {
  const service = corridorClosingOrderServices(next)[0];
  const closing = corridorClosingBrief(service);
  return {fulfilment: service ? closing : "", invitation: corridorInvitationNotice(next), closing: service ? "" : closing};
}

function corridorReportPanel(report, forecast, annualChange, next) {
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
    const project = localized(corridorProject(activeCorridorScenario, order.id, corridorRun).label);
    return `<li>${flow.shipments
      ? tr(`${name}安排${project}。按 ${corridorYearLabel(basis.year)}需求，预计本地交付变化 ${signedIndex(basis.local)} 批，经营收益变化 ${corridorSigned(basis.cashDelta)}。`,
        `${name} chose ${project}. At ${corridorYearLabel(basis.year)} demand, projected local deliveries change by ${signedIndex(basis.local)} lots and operating income by ${corridorSigned(basis.cashDelta)}.`)
      : tr(`${name}安排${project}。按第 ${basis.year} 年的需求评估，预计交付变化 ${signedIndex(basis.more)} 批，转运变化 ${signedIndex(basis.background)} 批，本地经营收益变化 ${corridorSigned(basis.cashDelta)}。`,
        `${name} chose ${project}. Using Year ${basis.year} demand, projected change is ${signedIndex(basis.more)} delivered, ${signedIndex(basis.background)} for other transshipment and ${corridorSigned(basis.cashDelta)} in local net operating income.`)}</li>`;
  }).join("");
  const networkShortfall = flow.unmet && tr(`全网 ${flow.unmet} 批未交付`, `${flow.unmet} network lots unfilled`);
  const limits = bottlenecks.map((id) => localized(activeCorridorScenario.limits[id]));
  const pressure = limits.length ? tr(`满载环节 · ${limits.join("、")}`, `At capacity · ${limits.join(", ")}`) : "";
  const localDecision = !forecast && corridorView.layer !== "opening-impact"
    ? corridorLocalDecisionBrief(report, annualChange?.previous) : "";
  const construction = activeCorridorScenario.id === mainCorridorScenarioId && !forecast &&
    report.year > 1 && report.year === corridorRun.completedYears ? corridorConstructionBrief(true) : "";
  const firstReceipt = corridorFirstYearReport(report);
  const marketRematchReview = !finished && !forecast && corridorView.layer === "flow" &&
    corridorRun.branch?.kind === "market" && corridorCanCompareSource(corridorRun);
  const earlyResult = !forecast && activeCorridorScenario.id === mainCorridorScenarioId &&
    (report.year <= corridorGuideYears || openingImpact || report.ordered.some(({owner}) => owner === corridorRun.side) ||
      report.opened.some(({owner}) => owner === corridorRun.side)) ? corridorLocalResults(report, openingImpact) : "";
  const annualMap = corridorView.layer === "annual-change";
  const campaignReport = activeCorridorScenario.id === mainCorridorScenarioId && !forecast && !annualMap;
  const settlement = annualChange && campaignReport && !final && corridorView.layer === "flow";
  const annual = annualChange && !settlement ? corridorAnnualPanel(annualChange) : "";
  const upcoming = campaignReport && !finished && report.year === corridorRun.completedYears;
  const advanceStop = upcoming ? corridorAdvanceSummary(report) : "";
  const showCooperation = campaignReport && corridorView.layer !== "opening-impact";
  const upcomingCards = upcoming && next ? corridorUpcomingReportCards(next) : null;
  const upcomingCard = (id) => upcomingCards ? upcomingCards[id] : `<div hidden data-corridor-next-year-card="${id}"></div>`;
  const upcomingInvitation = upcoming && showCooperation && !corridorRun.draft.joint &&
    corridorRegionalReviewYear(activeCorridorScenario, corridorYear(corridorRun));
  const upcomingClosing = upcoming && corridorClosingWindow(activeCorridorScenario, corridorRun);
  const invitationResult = activeCorridorScenario.cooperation?.regionalOffers ? corridorInvitationResult(report) : "";
  const commissioned = showCooperation ? corridorJointOpeningOrders(report) : [];
  const bookingExpiry = activeCorridorScenario.id === mainCorridorScenarioId && !forecast && !finished && !annualMap && !openingImpact && !replay &&
    report.year === corridorRun.completedYears ? corridorBookingExpiryNotice() : "";
  const renewed = request?.accepted && booking?.id && booking.id === nextReservation?.id;
  const bookingDecision = request && (request.accepted
    ? (renewed ? forecast ? tr("预计续订。", "Renewal expected. ") : tr("续订已确认。", "Renewal confirmed. ")
      : tr("双方同意。", "Both sides agreed. ")) +
      tr(`${corridorYearLabel(nextReservation.year)}生效，${corridorRegionName(nextReservation.buyer)}锁款 ${nextReservation.held} 点。`,
        `Active in ${corridorYearLabel(nextReservation.year)}, with ${nextReservation.held} ${corridorRegionName(nextReservation.buyer)} points held.`)
    : corridorReasonText(request.reason));
  const expansion = activeCorridorScenario.id === mainCorridorScenarioId && !forecast && !finished && !annualMap && !openingImpact &&
    report.year === corridorRun.completedYears && corridorExpansionOpportunity(activeCorridorScenario, corridorRun);
  const orderReview = activeCorridorScenario.contractMarkets ? corridorContractReport(report, forecast) : "";
  const reviewFirst = report.nextReview && !forecast && !annualMap;
  const controls = `<div class="corridor-report-controls">
    <select id="corridor-report-year" aria-label="${tr("报告年份", "Report year")}">${choices.join("")}</select>
    ${annualChange && !annualMap && !settlement ? corridorAnnualMapButton(annualChange) : ""}</div>`;
  const ending = replay && outcome && activeCorridorScenario.id === mainCorridorScenarioId
    ? corridorCampaignVerdict(outcome, false, annualMap ? "" : controls) : "";
  return `${!ending || annualMap ? `<div class="section-bar corridor-report-head${settlement ? " corridor-settlement-head" : ""}">
      <h2 tabindex="-1">${final ? tr("最终结算", "Final results") : forecast ? tr("结算预览", "Settlement preview") : tr("年度结算", "Annual settlement")}</h2>
      ${controls}</div>` : ""}
    ${settlement ? corridorAnnualBrief(annualChange) : ""}
    ${annualMap ? annual : ""}
    ${ending}
    ${marketRematchReview ? `<div class="inline-actions corridor-market-rematch-action">
      <button class="secondary" type="button" data-corridor-action="replay-source" data-corridor-id="${report.year}">
        ${tr("对照原市场", "Compare original market")}</button></div>` : ""}
    ${firstReceipt ? earlyResult : ""}
    ${advanceStop}
    ${upcoming && corridorView.goal && corridorView.layer === "flow" ? corridorGoalReviewBrief() : ""}
    ${upcomingClosing ? upcomingCard("fulfilment") : ""}
    ${upcoming && corridorView.layer === "flow" ? corridorOrderPreparationCard() : ""}
    ${showCooperation ? corridorJointOpenings(report, commissioned) + invitationResult : ""}
    ${upcomingInvitation ? upcomingCard("invitation") : ""}
    ${campaignReport ? corridorTransitChallengeBrief(report) + corridorFeederChallengeBrief(report) : ""}
    ${report.contractResponses && !annualMap ? corridorContractResponsePanel(report, forecast) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId && !annualMap ? corridorCommissioningBrief(report, forecast) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId && !annualMap ? corridorProjectPerformanceBrief(report) : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId && !annualMap ? corridorProjectOperationReport(report) : ""}
    ${campaignReport && corridorView.layer === "flow" ? corridorOrderServiceEvidence(report) : ""}
    ${reviewFirst ? orderReview : ""}
    ${bookingExpiry}
    ${report.bookingAdjustment ? corridorBookingAdjustmentResult(report, forecast) : ""}
    ${renewed ? `<p class="corridor-explanation" data-booking-renewed="${!forecast}">${bookingDecision}</p>` : ""}
    ${expansion ? corridorExpansionBrief(expansion) : ""}
    ${upcomingClosing ? upcomingCard("closing") : ""}
    ${activeCorridorScenario.id === mainCorridorScenarioId && !finished && !forecast && report.year === corridorRun.completedYears
      ? corridorQualificationBrief(corridorYear(corridorRun), true) : ""}
    ${openingImpact ? "" : localDecision}
    ${annualMap ? "" : annual}
    ${construction}
    <p class="subhead">${corridorYearLabel(report.year)} · ${localized(report.event.label)} · ${tr("模拟", "Simulation")}</p>
    ${report.hazard ? corridorHazardPanel(report, forecast, {annualChange}) : ""}
    ${flow.power && !annualMap && corridorView.layer !== "opening-impact" ? corridorPowerReportMap(report, forecast) : ""}
    ${ending ? "" : replay && outcome ? corridorCampaignVerdict(outcome) : corridorView.goal ? corridorAssessmentBrief(report, forecast) : ""}
    ${!finished && corridorView.goal && report.year >= corridorRun.completedYears ? corridorAssessmentPreparationBrief() : ""}
    ${!forecast && !finished && !annualMap && corridorView.goal && report.year === corridorRun.completedYears ? corridorFreightScheduleBrief() : ""}
    ${firstReceipt ? "" : earlyResult}
    ${openingImpact ? localDecision : ""}
    ${!forecast && corridorView.layer !== "opening-impact" && activeCorridorScenario.id === mainCorridorScenarioId
      ? corridorRegionalIndustryPanel(report) + corridorProductionPressurePanel(report) + corridorSettledFreightPanel(report) : ""}
    ${localDecision ? corridorFollowupCard() : ""}
    ${corridorBudgetBrief(report, forecast)}
    ${!forecast && flow.qualifiedOrders ? corridorQualificationResult(report) : ""}
    ${capacityImpactOnMap && corridorView.layer !== "opening-impact" ? corridorEventImpactNotice(report) : ""}
    ${localDecision && activeCorridorScenario.cooperation?.connections ? corridorConnectionNotice(report) : ""}
    ${!final && corridorView.goal && report.year >= corridorRun.completedYears ? corridorGoalOverview() : ""}
    ${report.event.market ? corridorMarketBrief(report) : ""}
    ${reviewFirst ? "" : orderReview}
    ${corridorMilestones(report.year)}
    ${outcome && !replay ? `<div class="final-outcome"><strong>${outcome.delivery === null ? tr("无订单", "No orders") : percent(outcome.delivery)}</strong>
        <span>${outcome.victory ? localized((activeCorridorScenario.strategy.victories ?? corridorLongVictories)[outcome.victory])
          : outcome.met ? tr("达成走廊目标", "Corridor goal achieved") : tr("未达走廊目标", "Corridor goal missed")}</span></div>
      <p class="fine">${tr(`${finalWindow}交付 ${outcome.delivered}／${outcome.orders} 批。目标为交付率至少 ${activeCorridorScenario.goals.deliveryPercent}%，各地区期末预算均为非负。`,
        `${outcome.delivered} of ${outcome.orders} lots delivered in ${finalWindow}. The goal is ${activeCorridorScenario.goals.deliveryPercent}% delivery with no region in deficit.`)}</p>
      ${activeCorridorScenario.strategy ? corridorLongGoals(outcome) : ""}` : ""}
    ${replay && !final ? `<div class="inline-actions"><button type="button" class="secondary" data-corridor-action="open-replay"
      data-corridor-id="${report.year}">${tr("打开战役回放", "Open campaign replay")}</button></div>` : ""}
    ${corridorFlowSummary(report, forecast)}
    ${report.dispatch ? corridorDispatchSummary(report, forecast) : ""}
    ${showCooperation ? "" : invitationResult}
    ${activeCorridorScenario.cooperation?.trackRecord ? corridorTrackRecordSummary(report, forecast) : ""}
    ${activeCorridorScenario.cooperation?.regionalReview ? corridorRegionalNotice(report) : ""}
    ${report.cooperation ? corridorJointSummary(report, true, commissioned) : ""}
    ${flow.manufacturing ? corridorIndustryPanel(report, forecast) : ""}
    ${flow.stock ? `<details class="corridor-details"><summary>${tr("库存流水", "Inventory report")}</summary>
      ${corridorStockPanel(report, forecast)}</details>` : ""}
    ${flow.power && corridorView.layer !== "power" ? `<details class="corridor-details"><summary>${tr("供电与购电结算", "Power settlement")}</summary>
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
      ${corridorBookingConnectionBreakdown(booking.connection, report.year)}
      ${corridorBookingHistoryMapButton(report)}` : ""}
    ${booking?.heldNext ? `<p class="fine">${tr(`下一年仍锁定 ${booking.heldNext} 点。`, `${booking.heldNext} points stay held for next year.`)}</p>` : ""}
    ${bookingDecision && !renewed ? `<p>${bookingDecision}</p>` : ""}
    ${report.developmentRelief ? corridorDevelopmentReport(report) : ""}
    ${report.operations ? corridorLongReport(report) : ""}
    ${corridorRouteList(report)}${corridorBalances(report, forecast)}
    ${report.ordered.length || report.opened.length ? `<details class="corridor-details"><summary>${tr("项目与对侧行动", "Projects & decisions")}</summary>
      <ul>${report.ordered.map((order) => `<li>${corridorRegionName(order.owner)} · ${localized(corridorProject(activeCorridorScenario, order.id, corridorRun).label)} ·
       ${tr(`${corridorYearLabel(corridorProjectYear(activeCorridorScenario, order))}投运`, `Opens in ${corridorYearLabel(corridorProjectYear(activeCorridorScenario, order))}`)}</li>`).join("")}
        ${report.opened.map((order) => `<li>${localized(corridorProject(activeCorridorScenario, order.id, corridorRun).label)} · ${tr("本年投运", "Opened this year")}</li>`).join("")}${explanation}</ul></details>` : ""}
    ${corridorLedger(report)}`;
}

function corridorDockOverview(title, label, {review, accessibleTitle, panel = false} = {}) {
  return `<button type="button" class="secondary corridor-dock-overview" data-action="corridor-turn-overview"
    aria-expanded="false" aria-controls="${panel ? "corridor-turn-overview-panel" : "corridor-turn-description corridor-turn-metrics"}"
    ${review ? `id="corridor-${review}-overview" data-review-overview="${review}"` : ""}
    ${accessibleTitle ? `aria-label="${escape(accessibleTitle + " · " + label)}"` : ""}>
    <strong>${title}</strong><span>${label}</span></button>`;
}

function closeCorridorTurnOverview(restoreFocus = true) {
  const panel = $("#corridor-turn-overview-panel");
  const trigger = panel?.getClientRects().length && $('[aria-controls="corridor-turn-overview-panel"][aria-expanded="true"]');
  if (!trigger) return false;
  trigger.setAttribute("aria-expanded", "false");
  syncCorridorMapInsets();
  if (restoreFocus) trigger.focus({preventScroll: true});
  return true;
}

function replaceCorridorDock(markup) {
  const dock = $("#development-dock");
  const previousOverview = dock.querySelector("[data-review-overview]");
  const focused = document.activeElement;
  const previousPanel = dock.querySelector("#corridor-turn-overview-panel");
  const panelWasFocused = previousPanel?.contains(focused);
  const panelScroll = previousPanel?.scrollTop;
  const forecastWasFocused = dock.contains(focused) &&
    (focused?.hasAttribute("data-corridor-forecast-plan") || previousOverview === focused &&
      dock.querySelector("[data-corridor-forecast-plan]"));
  dock.innerHTML = markup;
  const overview = dock.querySelector("[data-review-overview]");
  if (overview && overview.id === previousOverview?.id) {
    overview.setAttribute("aria-expanded", previousOverview.getAttribute("aria-expanded"));
    const panel = dock.querySelector("#corridor-turn-overview-panel");
    if (panel?.getClientRects().length) {
      panel.scrollTop = panelScroll ?? 0;
      syncCorridorMapInsets();
      if (panelWasFocused) {
        const control = focused.id && document.getElementById(focused.id);
        (control || $("#corridor-turn-overview-heading"))?.focus({preventScroll: true});
      }
    }
    if (focused === previousOverview) {
      overview.focus({preventScroll: true});
      return;
    }
  }
  if (forecastWasFocused) {
    const plan = dock.querySelector("[data-corridor-forecast-plan]") ??
      $('#inspector .corridor-tabs [data-corridor-id="plan"]');
    plan?.focus({preventScroll: true});
  }
}

function corridorDock(projected, guided = false) {
  const {flow} = projected;
  const done = corridorFinished(corridorRun, activeCorridorScenario);
  const mainTurn = !done && !guided && activeCorridorScenario.id === mainCorridorScenarioId;
  const hazard = !done && !guided && projected.hazard ? corridorDockHazard(projected) : null;
  const decisions = mainTurn ? corridorTurnDecisions(projected) : [];
  const stop = corridorView.tab === "plan" ? corridorView.advanceSummary?.boundary : null;
  const summarized = stop?.year === projected.year ? stop.kind === "order-review" ? "order-risk" : stop.kind : null;
  const decision = !hazard && decisions.find(({kind}) => kind !== summarized);
  const assessment = mainTurn && corridorTurnAssessment(projected);
  const primary = hazard || decision;
  const alert = primary || assessment;
  const batch = mainTurn && corridorAdvanceAvailable(projected);
  const assessmentInOverview = primary && assessment;
  const secondary = decisions.filter(choice => choice !== decision);
  const shortcuts = `${assessmentInOverview ? corridorAssessmentTurnButton(assessment, true) : ""}${
    secondary.map(choice => corridorTurnDecisionButton(choice, true)).join("")}${
    alert && batch ? corridorAdvanceTurnButton(true) : ""}`;
  const regions = corridorRegionCount();
  const freight = flow.background?.route ? flow.background : {delivered: 0, demand: 0};
  const networkVolume = `${format(flow.delivered + freight.delivered)} / ${format(flow.orders + freight.demand)}`;
  const role = mainTurn ? activeCorridorScenario.strategy.roles[corridorRun.side] : null;
  const localVolume = role && corridorLongMeasure(activeCorridorScenario.strategy, corridorRun.side, "trade", projected);
  const localOrders = role ? corridorLocalTradeOrders(activeCorridorScenario.strategy, corridorRun.side, projected) : null;
  const localActivity = role && (localOrders === null ? corridorBatches(localVolume) : `${format(localVolume)} / ${format(localOrders)}`);
  const localLabel = role && corridorLocalActivityLabel(activeCorridorScenario, corridorRun.side);
  const overviewLots = role && (localOrders === null ? localActivity : `${localActivity} ${tr("批", "lots")}`);
  const hub = role?.primary ?? activeCorridorScenario.hubLimit ?? activeCorridorScenario.background.limit;
  const used = flow.used[hub], capacity = flow.limits[hub];
  const capacityValue = `${format(used)} / ${format(capacity)}`;
  const capacityName = role ? localized(activeCorridorScenario.limits[hub]) : activeCorridorScenario.hubLabel
    ? localized(activeCorridorScenario.hubLabel) : tr("大士港负荷", "Tuas load");
  const capacityRoute = role && corridorTurnCapacityRoute(projected);
  const showFunds = regions > 3 ? [corridorRun.side] : Object.keys(corridorRun.cash);
  const phase = activeCorridorScenario.strategy ? localized(corridorPhase(activeCorridorScenario, projected.year).label) : null;
  const yearOfCampaign = tr(`第 ${projected.year}／${activeCorridorScenario.years} 年`,
    `Year ${projected.year} of ${activeCorridorScenario.years}`);
  const turnLabel = activeCorridorScenario.calendarStart ? `${corridorYearLabel(projected.year)} · ${phase}`
    : `${phase ?? tr(`${regions} 地`, `${regions} regions`)} · ${yearOfCampaign}`;
  const reviewed = guided && corridorRun.completedYears === corridorGuideYears;
  const advance = done ? "result" : "advance";
  const advanceLabel = done ? tr("查看结局", "View result")
    : guided ? tr(`结算第 ${projected.year} 年`, `Settle Year ${projected.year}`)
    : activeCorridorScenario.id === mainCorridorScenarioId && projected.year === 1 ? tr("结算第一年", "Settle Year 1")
    : activeCorridorScenario.theaters ? tr("结算本年", "Settle year")
    : regions === 2 ? tr("结算两地", "Settle both") : tr("结算各地", "Settle all regions");
  const forecastTag = done || reviewed ? tr("已结算", "Settled") : tr("预计", "Projected");
  const stat = (label, value, css = "") => `<div class="dock-stat ${css}"><span>${label}</span><strong>${value}</strong></div>`;
  const capacityLabel = tr(`定位${capacityName} · 已用／上限 ${capacityValue} 批`,
    `Locate ${capacityName} · ${capacityValue} lots used`);
  const capacityCard = capacityRoute ? `<button class="dock-stat corridor-turn-capacity" id="corridor-turn-capacity" type="button"
    data-corridor-action="turn-capacity" data-corridor-id="${capacityRoute.id}" data-corridor-limit="${hub}"
    data-capacity-tone="${!capacity ? "closed" : used >= capacity ? "full" : "open"}" aria-label="${escape(capacityLabel)}" title="${escape(capacityLabel)}">
    <span>${escape(capacityName)}</span><strong>${capacityValue}</strong><i aria-hidden="true">›</i></button>`
    : stat(capacityName, capacityValue, "corridor-dock-capacity");
  const overviewYear = done ? tr("最终结果", "Final results") : activeCorridorScenario.calendarStart
    ? corridorYearLabel(projected.year) : yearOfCampaign;
  const eventLabel = hazard ? localized(activeCorridorScenario.nodes[hazard.node].label)
    : reviewed ? tr("前三年已结算", "First three years settled") : localized(projected.event.label);
  const overviewLabel = secondary.length ? tr("本年事项", "Decisions")
    : assessmentInOverview ? tr("考核与概览", "Assessment") : overviewLots || tr("回合概览", "Turn overview");
  const turnAction = alert || batch;
  const overviewName = role ? `${overviewYear} · ${localLabel}${overviewLabel === overviewLots ? "" : ` · ${overviewLots}`}`
    : turnAction ? overviewYear : null;
  const overview = guided ? "" : corridorDockOverview(turnAction ? corridorYearLabel(projected.year) : overviewYear, overviewLabel,
    {accessibleTitle: overviewName, panel: mainTurn, ...((mainTurn || shortcuts || capacityRoute) ? {review: `turn-${projected.year}`} : {})});
  const opening = !guided && !alert && activeCorridorScenario.id === mainCorridorScenarioId && corridorOpeningBuildStep(projected);
  const openingActions = opening && {site: ["找工地", "Find site"], plot: ["打开地块", "Open plot"], project: ["选择工程", "Projects"]};
  const choice = opening?.choice && localized(corridorProject(activeCorridorScenario, opening.choice, corridorRun).label);
  const heading = mainTurn ? `${phase}<span class="corridor-turn-overview-date"> · ${overviewYear}</span>`
    : done ? tr("走廊经营结束", "Corridor complete") : turnLabel;
  const description = `<div class="dock-turn" id="corridor-turn-description">
    <strong ${mainTurn ? 'id="corridor-turn-overview-heading" tabindex="-1"' : ""}>${heading}</strong>
    <small>${eventLabel}</small>
    ${role ? `<small data-turn-network>${tr("全网预计交付", "Projected network deliveries")} ${networkVolume}</small>` : ""}
    ${shortcuts ? `<div class="corridor-turn-shortcuts" role="group" aria-label="${tr("同回合其他事项", "Other decisions this turn")}">
      ${shortcuts}</div>` : ""}</div>`;
  const metrics = `<div class="dock-metrics ${regions === 3 ? "corridor-dock-expanded" : ""}" id="corridor-turn-metrics"
      style="--corridor-metrics:${showFunds.length + 2}" aria-label="${tr("模拟指标", "Simulation metrics")}">
      ${role ? stat(localLabel + " · " + forecastTag, localActivity, "corridor-dock-local")
        : stat(tr(`${forecastTag}交付`, `${forecastTag} lots`), networkVolume)}
      ${showFunds.map((id) => stat(mainTurn ? tr("当前可用资金", "Funds now") : corridorRegionName(id) + tr("预算", " funds"),
        budgetPoints(done || reviewed ? corridorRun.cash[id] : corridorAvailable(corridorRun, id, activeCorridorScenario)))).join("")}
      ${capacityCard}
    </div>`;
  const details = mainTurn ? `<section id="corridor-turn-overview-panel" class="control-surface corridor-turn-overview-panel"
    aria-labelledby="corridor-turn-overview-heading">
      <button type="button" id="corridor-turn-overview-close" class="secondary corridor-turn-overview-close"
        data-action="corridor-turn-overview-close" aria-label="${tr("关闭回合概览", "Close turn overview")}">×</button>
      ${description}${metrics}
    </section>` : description + metrics;
  return `${overview}${details}
    ${hazard ? corridorHazardTurnButton(projected, hazard) : decision ? corridorTurnDecisionButton(decision)
      : assessment ? corridorAssessmentTurnButton(assessment) : batch ? corridorAdvanceTurnButton() : ""}
    ${reviewed ? corridorGuideChoose("johor", true)
      : opening ? `<button class="secondary advance-button corridor-opening-advance" type="button" data-corridor-action="advance"
          aria-label="${tr("跳过首项建设，结算第一年", "Skip construction and settle Year 1")}">${tr("跳过建设", "Skip build")}</button>
        ${choice ? `<button class="primary corridor-opening-primary" type="button" data-corridor-action="order"
          data-corridor-id="${opening.choice}" aria-label="${escape(tr(`安排${choice}`, `Schedule ${choice}`))}">${tr("安排建设", "Build")}</button>`
          : `<button class="primary corridor-opening-primary" type="button" data-corridor-action="opening-build"
            data-opening-step="${opening.stage}">${localized(openingActions[opening.stage])}</button>`}`
      : `<button class="primary advance-button" type="button" data-corridor-action="${advance}">${advanceLabel}</button>`}`;
}

function renderCorridor({keepScroll = false} = {}) {
  if (state.mode !== "corridor" || !activeCorridorScenario) return;
  if (corridorView.powerFacilityOrigin && (corridorView.tab !== "network" ||
      corridorView.selection?.id !== corridorView.powerFacilityOrigin.node)) corridorView.powerFacilityOrigin = null;
  if (corridorView.hazardTest && !corridorHazardTestActive(corridorView.hazardTest)) closeCorridorHazardTest();
  const inspector = $("#inspector");
  const dock = $("#development-dock");
  const previousScroll = inspector.scrollTop;
  const planning = corridorRun && corridorView.tab === "planner" ? corridorPlanningSnapshot() : null;
  const pendingPlan = !planning && corridorView.tab === "planner" ? corridorPendingComparison() : null;
  const impact = corridorView.tab === "contract-impact" ? corridorView.contractImpact : null;
  const mapImpact = corridorHasFreightImpactMap(impact?.kind);
  if (!impact) corridorView.contractImpact?.controller?.abort();
  if (!mapImpact && ["response-impact", "response-before"].includes(corridorView.layer)) corridorView.layer = "flow";
  if (!planning && !pendingPlan && typeof cancelCorridorForecast === "function") cancelCorridorForecast();
  const replaying = corridorView.tab === "replay";
  const budgeting = corridorView.tab === "budget" && corridorView.budget;
  if (!replaying && typeof stopCorridorReplay === "function") {
    stopCorridorReplay();
    if (!budgeting?.comparison && typeof clearCorridorReplayComparison === "function") clearCorridorReplayComparison();
  }
  const replayComparison = replaying ? corridorReplayComparisonSnapshot() : null;
  if (corridorView.layer === "infrastructure" && (!corridorInfrastructureAvailable() || replayComparison)) corridorView.layer = "flow";
  if (corridorView.layer === "campaign-results" && (!replaying || replayComparison)) {
    Object.assign(corridorView, {layer: "flow", selection: null});
  }
  if (corridorView.tab === "planner" && !planning && !pendingPlan) corridorView.tab = "plan";
  const guideAvailable = corridorGuideAvailable();
  if (corridorView.tab === "guide" && !guideAvailable) corridorView.tab = "plan";
  const guided = guideAvailable && corridorView.tab === "guide";
  if (corridorView.layer === "hazard-risk" && (corridorView.tab !== "network" || !corridorHazardRiskSites().length)) {
    corridorView.layer = "flow";
  }
  const challenge = corridorView.tab === "challenge" ? activeCorridorChallenge() : null;
  if (corridorView.tab === "challenge" && !challenge) corridorView.tab = "plan";
  const openingImpact = corridorView.tab === "report" && corridorSettledOpeningImpact(corridorRun?.history[corridorView.year - 1]);
  const annualChange = activeCorridorScenario.id === mainCorridorScenarioId && (corridorView.tab === "report" || replaying && !replayComparison)
    ? corridorAnnualChange(corridorRun, activeCorridorScenario, corridorView.year) : null;
  if (corridorView.layer === "opening-impact" && !openingImpact || corridorView.layer === "annual-change" && !annualChange?.changes.length) {
    corridorView.layer = "flow";
    corridorView.selection = null;
  }
  const capacityReport = corridorRun && corridorView.tab === "capacity-impact" ? corridorViewedReport() : null;
  const capacityImpact = capacityReport && corridorCapacityImpactBasis(capacityReport, corridorView.capacityReview?.kind);
  if (capacityReport && !capacityImpact) {
    if (corridorView.capacityReview) returnCorridorEventImpact();
    else {
      Object.assign(corridorView, {tab: "plan", layer: "flow", year: null, selection: null});
      renderCorridor();
    }
    return;
  }
  renderCorridorLegend(planning, replayComparison, openingImpact, capacityImpact, annualChange, impact?.kind);
  renderCorridorStatControl();
  const statFrame = corridorStatMapFrame();
  dock.hidden = !corridorRun;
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
    const campaign = welcome === "campaign";
    const title = campaign ? tr("主战役", "Main campaign") : welcome ? tr("试玩入口", "Playtest") : pickerHeading;
    const panel = campaign ? corridorCampaignWelcome() : welcome ? corridorGuideWelcome() : corridorChooser();
    showInspector(title, notice + panel);
    inspector.scrollTop = keepScroll ? previousScroll : 0;
    if (typeof updateCorridorTurnForecast === "function") updateCorridorTurnForecast();
    return;
  }
  const challengeSettled = challenge && corridorRun.completedYears === challenge.lastYear;
  // Resolve the next year only for views that use its forecast.
  let projection;
  const projected = () => projection ??= (challengeSettled || corridorFinished(corridorRun, activeCorridorScenario)
    ? corridorRun.history.at(-1) : corridorResolve(corridorRun, activeCorridorScenario));
  const reportYear = corridorView.year ?? (guided && corridorRun.completedYears === corridorGuideYears ? corridorGuideYears : null);
  const selected = budgeting?.comparison ? corridorViewedReport()
    : reportYear ? corridorRun.history[reportYear - 1] ?? projected() : projected();
  const forecast = selected.year > corridorRun.completedYears;
  const settledMainReport = activeCorridorScenario.id === mainCorridorScenarioId && corridorView.tab === "report" &&
    !forecast && !corridorFinished(corridorRun, activeCorridorScenario);
  const nextReport = settledMainReport ? cachedCorridorForecast(corridorRun, activeCorridorScenario) : null;
  const infrastructure = corridorView.layer === "infrastructure"
    ? corridorInfrastructureSnapshot(activeCorridorScenario, corridorRun, selected) : null;
  const historicPowerFacility = !forecast && selected.flow.power && corridorView.tab === "network" &&
    corridorView.layer === "flow" && corridorView.selection?.type === "corridor-node" &&
    corridorPowerFacilityMapped(corridorView.selection.id) && corridorView.selection.id;
  const stage = !forecast && corridorCapacitySelection(corridorView.layer);
  const settledFeeder = stage && activeCorridorScenario.cooperation?.connections &&
    corridorSharedSlotConnection(activeCorridorScenario, stage.id, stage.routeCapacity);
  if (ready) {
    const map = replayComparison ? corridorReplayComparisonMap(selected, replayComparison)
      : planning ? corridorPlanningMapState(planning)
        : mapImpact ? corridorContractFreightMap(selected, impact)
        : corridorView.layer === "opening-impact" ? corridorImpactMap(selected, openingImpact, corridorView.selection?.routeCapacity)
          : capacityImpact ? (corridorView.layer === "capacity-impact" ? corridorImpactMap(capacityReport, capacityImpact.impact,
            corridorView.selection?.routeCapacity)
            : corridorMapState(capacityReport))
            : corridorView.layer === "annual-change" ? corridorAnnualMap(annualChange)
              : corridorView.layer === "campaign-results" ? corridorCampaignResultsMap(selected) : corridorMapState(selected, {infrastructure});
    engine.setCorridor({...map, statFrame});
    syncCorridorMapScaleLabel();
  }
  const powered = Boolean(activeCorridorScenario.power);
  const tabOptions = {...(guideAvailable ? {guide: ["引导", "Guide"]} : {}), ...corridorTabs, ...(powered ? {power: ["供电", "Power"]} : {}),
    ...(activeCorridorScenario.strategy ? {strategy: ["战略", "Strategy"]} : {})};
  const tabs = Object.entries(tabOptions).map(([id, label]) =>
    `<button type="button" aria-pressed="${(corridorView.tab === id && corridorView.layer !== "hazard-risk") || (id === "plan" && corridorView.tab === "market") ||
      (corridorView.tab === "planner" && id === corridorView.planner.returnTab)}" data-corridor-action="tab" data-corridor-id="${id}">
      ${id === "network" && activeCorridorScenario.strategy ? tr("货流", "Freight")
        : id === "network" && corridorRegionCount() > 2 ? tr("货流与地区", "Routes & regions")
        : id === "booking" && activeCorridorScenario.cooperation
          ? tr("合作", activeCorridorScenario.theaters ? "Deals" : "Cooperation") : localized(label)}</button>`).join("");
  const authoredChallenge = corridorChallengeForRun(corridorRun);
  const openingPlanChallenge = authoredChallenge?.openingPlan && authoredChallenge.year === corridorYear(corridorRun) ? authoredChallenge : null;
  const panel = {
    plan: () => corridorPlanPanel(projected(), openingPlanChallenge), network: () => corridorNetworkPanel(selected, forecast),
    booking: () => {
      const forecastReport = projected();
      const back = corridorView.capacityReview?.route && corridorView.cooperationMode === "bookings"
        ? `<button type="button" class="secondary" data-corridor-action="capacity-back">${tr("返回运力影响", "Back to capacity impact")}</button>` : "";
      return back + (forecastReport.cooperation ? corridorCooperationPanel(forecastReport) : corridorBookingPanel(forecastReport));
    },
    report: () => corridorReportPanel(selected, forecast, annualChange, nextReport), strategy: () => corridorLongPanel(projected()),
    power: () => corridorPowerPanel(selected, forecast, true),
    planner: () => pendingPlan ? corridorPendingComparisonPanel(pendingPlan) : corridorPlanningPanel(planning),
    market: () => corridorMarketPanel(projected()),
    "contract-impact": () => corridorContractImpactPanel(impact),
    "capacity-impact": () => capacityImpact.firstBuild ? corridorFirstBuildImpactPanel(capacityImpact.firstBuild)
      : corridorEventImpactPanel(capacityReport, capacityImpact),
    budget: () => corridorBudgetPanel(selected),
    replay: () => corridorReplayPanel(selected, replayComparison, annualChange, infrastructure),
    challenge: () => corridorChallengePanel(challenge, selected, challengeSettled),
  }[corridorView.tab];
  const fallback = corridorView.durable ? "" : `<p class="development-notice">${tr("本局只保留在当前标签页，可导出存档。", "This session stays in this tab. Export it to keep a copy.")}</p>`;
  const focusedPlan = (planning || pendingPlan) && (corridorView.planner.orderOrigin ||
    corridorView.planner.powerBuild || corridorView.planner.openingInvestment ||
    ["cash", "expansion", "project-operations", "transit-response"].includes(corridorView.planner.type));
  const nav = guided || replaying || challenge || capacityReport || budgeting || impact?.kind === "project" || focusedPlan || planning && corridorView.planner.local
    ? "" : `<nav class="development-tabs corridor-tabs ${activeCorridorScenario.strategy || guideAvailable ? "corridor-tabs-long" : ""} ${powered ? "corridor-tabs-power" : ""}" aria-label="${tr("走廊操作", "Corridor actions")}">${tabs}</nav>`;
  const namedChallenge = authoredChallenge?.tradePreparation ? authoredChallenge : corridorView.tab === "plan" ? openingPlanChallenge : null;
  const runTitle = namedChallenge ? localized(namedChallenge.title)
    : heading + " · " + corridorRegionName(corridorRun.side) + (corridorRun.branch ? " · " + corridorSavedRunLabel(corridorRun.branch) : "");
  showInspector(runTitle, nav + notice + fallback + (guided ? corridorGuidePanel(selected)
    : infrastructure && !replaying ? corridorInfrastructurePanel(selected, infrastructure) : panel()));
  inspector.scrollTop = keepScroll ? previousScroll : 0;
  const orderServiceCapacity = corridorCapacitySelection(corridorView.layer)?.orderService;
  replaceCorridorDock(orderServiceCapacity ? corridorOrderServiceDock(selected)
    : annualChange && corridorView.layer === "annual-change" ? corridorAnnualDock(annualChange)
      : replaying ? corridorReplayDock(selected, replayComparison)
    : challenge ? corridorChallengeDock(challenge, selected, challengeSettled)
      : budgeting ? corridorBudgetDock(selected)
      : planning ? corridorPlanningDock(planning) : pendingPlan ? corridorPendingComparisonDock(pendingPlan)
        : impact ? corridorContractImpactDock(impact)
        : capacityReport ? corridorEventImpactDock(capacityReport, capacityImpact)
        : openingImpact && corridorView.layer === "opening-impact" ? corridorOpeningImpactDock(selected, openingImpact)
          : historicPowerFacility ? corridorPowerHistoryDock(selected, historicPowerFacility)
          : selected.flow.power && corridorView.tab === "report" && corridorView.layer === "power" ? corridorPowerHistoryDock(selected)
          : settledFeeder ? corridorFeederHistoryDock(settledFeeder[1], selected)
          : corridorFirstYearReport(selected) ? corridorSettledTurnDock(selected)
          : guided && corridorView.guideRoutes ? corridorGuideRoutesDock(selected)
          : settledMainReport && !nextReport ? corridorSettledTurnDock(selected, true)
          : corridorDock(guided ? selected : nextReport ?? projected(), guided));
  if (typeof updateCorridorTurnForecast === "function") updateCorridorTurnForecast();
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
    ${activeCorridorScenario.dispatch ? `<p>${tr("在货流页可为本地货物指定本年优先发运方向。预约先执行，优先路线满载后按成本分流。未指定方向的年份按成本分流。",
      "Set your own freight’s dispatch preference in the Freight tab. Bookings go first, then overflow uses the cheapest available routes. Years without a preference use automatic routing.")}</p>` : ""}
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

function corridorSaveList(entries, region, date) {
  const rows = entries.map(({side, branch, seed, completedYears}) => {
    const id = branch?.id ?? "";
    const current = corridorRun?.side === side && (corridorRun.branch?.id ?? "") === id;
    const label = corridorSavedRunLabel(branch);
    const title = region ? label : `${corridorRegionName(side)} · ${label}`;
    const progress = completedYears >= activeCorridorScenario.years ? tr("已结局", "Completed")
      : tr(`下一回合 ${corridorYearLabel(completedYears + 1)}`, `Next turn ${corridorYearLabel(completedYears + 1)}`);
    const market = activeCorridorScenario.id === mainCorridorScenarioId && Number.isInteger(seed)
      ? " · " + localized(corridorMarketSchedule(activeCorridorScenario, seed)[0].condition.label) : "";
    return `<li class="corridor-save-slot" data-save-slot="${id || "original"}" data-save-current="${current}">
      <div><strong>${escape(title)}</strong><small>${progress}${market}${branch ? " · " + date.format(branch.createdAt) : ""}</small></div>
      ${current ? `<span>${tr("当前对局", "Current game")}</span>` : `<button type="button" class="secondary" data-corridor-action="switch-save"
        data-corridor-id="${id}" data-corridor-side="${side}">${tr("打开", "Open")}</button>`}</li>`;
  });
  return `<ul class="corridor-save-list" aria-label="${escape(region ?? tr("已保存的对局", "Saved campaigns"))}">${rows.join("")}</ul>`;
}

function corridorSaveGroups() {
  if (!activeCorridorScenario.branchSaves || !corridorSaveOptions.length) return "";
  const date = new Intl.DateTimeFormat(locale(), {month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit"});
  const regions = new Map();
  for (const entry of corridorSaveOptions) {
    if (!regions.has(entry.side)) regions.set(entry.side, []);
    regions.get(entry.side).push(entry);
  }
  if (regions.size === 1) return corridorSaveList(corridorSaveOptions, null, date);
  const currentSide = corridorRun?.side;
  const sides = [...regions.keys()].sort((a, b) => Number(b === currentSide) - Number(a === currentSide) ||
    corridorRegionName(a).localeCompare(corridorRegionName(b), locale()));
  return sides.map((side) => {
    const entries = regions.get(side);
    const name = corridorRegionName(side);
    return `<details class="corridor-save-group" data-save-side="${side}" ${side === currentSide ? "open" : ""}>
      <summary>${escape(name)} <small>${tr(`${format(entries.length)} 局`, `${format(entries.length)} saved`)}</small></summary>
      ${corridorSaveList(entries, name, date)}
    </details>`;
  }).join("");
}

function showCorridorSaves(notice) {
  const pending = corridorImport;
  const branches = activeCorridorScenario.branchSaves;
  const campaign = activeCorridorScenario.id === mainCorridorScenarioId;
  const withSource = corridorRun?.branch && corridorSaveOptions.some(saved => corridorBranchSourceMatches(corridorRun, saved));
  corridorDialog(campaign ? tr("战役存档", "Campaign saves") : tr("走廊存档", "Corridor saves"), `
    ${pending ? "" : `<p>${campaign ? tr("按地区打开本机保存的原局、挑战或分支。导入或导出 JSON 可迁移存档。",
      "Open local campaigns, challenges or branches by region. Import or export a JSON file to move a save.")
    : branches ? tr("可在这里切换原局与分支。导入或导出 JSON 可迁移所选对局。", "Switch between the original campaign and your branches. Import or export a JSON file to move a save.")
    : tr("每个剧本的各个开局在此浏览器各保留一局。导入或导出 JSON 可迁移整局进度。", "Each region in each campaign has one local save. Import or export a JSON file to move the whole campaign.")}</p>`}
    ${notice ? `<p class="development-notice" role="status">${escape(corridorReasonText(notice))}</p>` : ""}
    ${pending ? corridorImportSummary(pending) :
      `<div class="inline-actions corridor-save-actions">
        <button type="button" class="primary" data-corridor-action="export" ${corridorRun ? "" : "disabled"}>${tr("导出当前局", "Export campaign")}</button>
        ${withSource ? `<button type="button" class="secondary" data-corridor-action="export-with-source">
          ${tr("导出本局和来源", "Export both saves")}</button>` : ""}
        <button type="button" class="secondary" data-corridor-action="pick-import">${tr("选择走廊存档", "Choose a corridor save")}</button>
        ${corridorRun ? `<button type="button" class="secondary" data-corridor-action="restart">${corridorRun.branch
          ? tr("重开本分支", "Restart branch") : tr("重新开局", "Restart")}</button>` : ""}
        ${atlasPlaytest?.entryButton() ?? ""}
        <input id="corridor-save-file" type="file" accept=".json,application/json" hidden>
      </div><p id="corridor-import-status" role="status" class="fine" hidden></p>${corridorSaveGroups()}`}`);
}

function corridorImportEntry({game, expected, rulesetVersion}, scenario, paired = false) {
  const {side, branch, completedYears} = game;
  const label = localized(scenario.regions[side].label) + (scenario.branchSaves ? " · " + corridorSavedRunLabel(branch, scenario) : "");
  const progress = tr(`已结算 ${completedYears}／${scenario.years} 年`, `${completedYears} of ${scenario.years} years settled`);
  const replacing = expected && (paired
    ? tr(`将替换本机已结算 ${expected.completedYears} 年的记录。`, `Replaces the local save with ${expected.completedYears} years settled.`)
    : branch
    ? tr(`本分支的现有存档已结算 ${expected.completedYears} 年。确认后会替换这份存档。`,
      `This branch has a local save with ${expected.completedYears} of ${scenario.years} years settled. Confirm to replace it.`)
    : tr(`该剧本中同地区的现有原局已结算 ${expected.completedYears} 年。确认后会替换这份存档。`,
      `This region has an original save in this campaign with ${expected.completedYears} of ${scenario.years} years settled. Confirm to replace it.`));
  return `<p><strong>${label}</strong><br>${progress} · ${tr("规则版本", "Rules")} ${escape(rulesetVersion)}</p>
    ${replacing ? `<p class="fine" data-import-overwrite>${replacing}</p>` : ""}`;
}

function corridorImportSummary(pending) {
  const {scenario, source} = pending;
  const entry = (save, key, label) => {
    const identical = sameCorridorRevision(save.game, save.expected, scenario);
    return `<div class="corridor-import-saved-run" data-import-pair-side="${key}">
      <h4>${label}</h4>${corridorImportEntry(identical ? {...save, expected: null} : save, scenario, true)}
      ${identical ? `<small>${tr("此浏览器已保存相同进度。", "This browser already has this progress.")}</small>` : ""}</div>`;
  };
  return `<section aria-labelledby="corridor-import-heading" data-import-campaign="${scenario.id}"${source ? " data-import-pair" : ""}>
    <h3 id="corridor-import-heading" tabindex="-1">${localized(scenario.title)}</h3>
    ${source ? entry(pending, "current", tr("导入后打开", "Open after import")) + entry(source, "source", tr("来源对局", "Source campaign"))
      : corridorImportEntry(pending, scenario)}
    <div class="inline-actions">
      <button type="button" class="secondary" data-corridor-action="cancel-import">${tr("取消", "Cancel")}</button>
      <button type="button" class="primary" data-corridor-action="confirm-import">${source
        ? tr("导入两局", "Import both") : tr("确认并打开", "Import and open")}</button>
    </div>
  </section>`;
}

async function exportCorridorWithSource() {
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const button = $('[data-corridor-action="export-with-source"]');
  const dialog = button?.closest("dialog");
  const status = $("#corridor-import-status");
  const current = () => button?.isConnected && dialog.open && run === corridorRun && scenario === activeCorridorScenario &&
    state.mode === "corridor";
  if (!current() || !run?.branch || !status || corridorBusy || button.disabled) return;
  button.disabled = true;
  status.hidden = false;
  status.textContent = tr("正在读取来源存档…", "Reading the source save…");
  const result = await useCorridorStorage(() => readCorridorBranchSource(run, scenario, {current}));
  if (!current()) return;
  button.disabled = false;
  if (!result?.game) {
    status.textContent = corridorReasonText(result?.reason ?? "save-error");
    return;
  }
  downloadAtlasJson(`apac-${scenario.id}-${run.side}-comparison.json`, {
    format: corridorSavePairFormat, version: 1, campaign: corridorRecord(run, scenario), source: corridorRecord(result.game, scenario),
  });
  status.textContent = tr("下载文件包含两局存档。", "The download contains both saves.");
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
  const side = scenario.id === mainCorridorScenarioId ? undefined : run?.side;
  const result = scenario.branchSaves ? await useCorridorStorage(async () => ({options: await listCorridorSaves(scenario, side)})) : {};
  if (!result || state.mode !== "corridor" || activeCorridorScenario !== scenario || corridorRun !== run) return;
  corridorSaveOptions = result.options ?? [];
  showCorridorSaves(result.reason);
}

function openSavedCorridor(result, scenario = activeCorridorScenario, projectId) {
  setCorridorScenario(scenario);
  activateCorridor(result);
  $("#development-dialog").close();
  if (projectId && openCorridorFirstWorksite(projectId)) return;
  const project = scenario.projects[projectId];
  if (project) {
    const selection = {type: "corridor-node", id: project.node, plot: "plot/" + project.plot};
    Object.assign(corridorView, {tab: "network", layer: "flow", selection});
  }
  state.open = true;
  renderCorridor();
  if (project) {
    focusCorridorFacility(project.node, true, corridorView.selection.plot, true);
    const heading = $("#corridor-worksite-heading") ?? $("#corridor-facility-heading");
    heading?.scrollIntoView({block: "nearest"});
    heading?.focus({preventScroll: true});
  } else {
    focusCorridorEntry();
    $(".corridor-tabs button[aria-pressed='true']")?.focus({preventScroll: true});
  }
}

async function switchCorridorSave(side, id) {
  const scenario = activeCorridorScenario;
  const saved = corridorSaveOptions.find((entry) => entry.side === side && (entry.branch?.id ?? "") === id);
  const dialog = $("#development-dialog");
  if (!saved || !scenario.branchSaves || !dialog.open) return;
  const button = dialog.querySelector(`[data-corridor-action="switch-save"][data-corridor-side="${CSS.escape(side)}"][data-corridor-id="${CSS.escape(id)}"]`);
  const run = corridorRun;
  const current = () => dialog.open && button?.isConnected && corridorRun === run &&
    state.mode === "corridor" && activeCorridorScenario === scenario;
  if (!current()) return;
  const label = button.textContent;
  button.disabled = true;
  button.textContent = tr("正在打开…", "Opening…");
  const result = await useCorridorStorage(() => readCorridorInDialog(dialog, current, options =>
    readCorridorSlot(side, false, scenario, undefined, saved.branch?.id, {
      ...options, purpose: "resume",
      onSettlement: year => { button.textContent = tr(`已还原 ${year} 年…`, `${year} years restored…`); },
    })));
  button.disabled = false;
  button.textContent = label;
  if (!result || !current()) return;
  if (result.game) openSavedCorridor(result);
  else showCorridorSaves(result.reason ?? "missing-save");
}

function showCorridorFork({run, year, project: projectId, review, expansion, research, storm}, notice) {
  const title = tr(`从${corridorYearLabel(year)}另开一局`, `Start a branch from ${corridorYearLabel(year)}`);
  const history = year === 1 ? tr("分支使用同一个开局和市场日历，从第 1 年开始。", "Start in Year 1 with the same region and market calendar.")
    : tr(`前 ${year - 1} 年的结算、工程和协议会带入分支。你可以重做${corridorYearLabel(year)}的决定。`,
      `The first ${year - 1} years of accounts, projects and agreements carry over. Make your choices again in ${corridorYearLabel(year)}.`);
  const {side, history: reports} = run;
  const opening = reports[year - 1].opening[side];
  const booking = reports[year - 2]?.nextReservation;
  const hold = booking?.buyer === side ? `<div class="corridor-limit"><span>${tr("预约锁款", "Held for bookings")}</span>
    <strong>${budgetPoints(booking.held)}</strong></div>` : "";
  const project = activeCorridorScenario.projects[projectId];
  const protection = project ? `<div class="corridor-limit"><span>${localized(project.label)}
    <small>${tr("创建后打开防护地块。两局经历相同的灾害。", "Opens the protection site. Both campaigns face the same disasters.")}</small></span>
    <strong>${budgetPoints(project.cost)}</strong></div>` : "";
  const construction = expansion && activeCorridorScenario.projects[expansion.project];
  const opens = construction && corridorYearLabel(corridorProjectYear(activeCorridorScenario, {id: expansion.project, year}));
  const preparation = construction ? `<div class="corridor-limit" data-fork-expansion-year="${expansion.assessment}">
    <span>${localized(construction.label)}<small>${tr(
      `创建后对比工期。本年开工可于${opens}投运，赶上${corridorYearLabel(expansion.assessment)}考核。`,
      `Compare schedules in the branch. Starting this year opens the hub in ${opens}, in time for the ${corridorYearLabel(expansion.assessment)} assessment.`)}</small></span>
    <strong>${budgetPoints(construction.cost)}</strong></div>` : "";
  const watch = storm ? `<div class="corridor-limit" data-fork-storm-assessment="${storm.assessment.year}">
    <span>${localized(activeCorridorScenario.nodes[storm.node].label)} · ${corridorYearLabel(storm.assessment.year)}
    <small>${tr(`原局 ${corridorBatches(storm.assessment.value)} · 移除本次减运的同年对照 ${corridorBatches(storm.withoutLoss)} · 考核门槛 ${corridorBatches(storm.assessment.target)}`,
      `Original ${corridorBatches(storm.assessment.value)} · Same year without typhoon losses ${corridorBatches(storm.withoutLoss)} · Target ${corridorBatches(storm.assessment.target)}`)}</small></span></div>
    <p>${tr("分支从台风预警开始，可比较登陆前的安排及恢复期的考核。", "The branch starts during the typhoon watch. Compare preparations and the assessments through recovery.")}</p>` : "";
  const allocation = review ? `<p data-fork-order-award="${review.year}">${year < review.last ? tr(
    `分支会打开${corridorYearLabel(review.year)}订单评审的准备方案，比较工程、共建及获配后的履约。`,
    `The branch opens preparation for ${corridorYearLabel(review.year)} orders. Compare construction, shared investment and deliveries after the review.`) : tr(
    `重做最后一个取样回合。分支会打开${corridorYearLabel(review.year)}的订单应对。`,
    `Replay the last sample year. The branch opens the response planner for ${corridorYearLabel(review.year)} orders.`)}</p>` : "";
  const studies = research ? `<section data-fork-research="${research.goal}">
    <p>${tr(`分支会打开首项研究。按以下年份安排，可在终局前完成「${corridorGoalLabel(research.goal)}」所需研究。`,
      `The branch opens the first study. Start each study on schedule to finish the research for ${corridorGoalLabel(research.goal)}.`)}</p>
    ${research.studies.map(({id, year: start, ready}) => {
      const tech = activeCorridorScenario.strategy.technologies[id];
      return `<div class="corridor-limit" data-fork-study="${id}"><span>${localized(tech.label)}<small>${tr(
        `${corridorYearLabel(start)}启动 · ${corridorYearLabel(ready)}完成`,
        `Start ${corridorYearLabel(start)} · Ready ${corridorYearLabel(ready)}`)}</small></span><strong>${budgetPoints(tech.cost)}</strong></div>`;
    }).join("")}</section>` : "";
  corridorDialog(title, `<p>${history}</p>${protection}${preparation}${watch}${allocation}${studies}<div class="corridor-limit"><span>${tr("本地期初预算", "Local opening budget")}</span>
    <strong>${budgetPoints(opening)}</strong></div>${hold}
    <p>${tr("原局和分支分别保存，可在「存档」切换。", "Both campaigns are saved separately. Switch between them in Saves.")}</p>
    ${notice ? `<p class="development-notice" role="status">${escape(corridorReasonText(notice))}</p>` : ""}
    ${year > 1 ? `<div class="corridor-fork-progress" hidden>
      <label for="corridor-fork-progress">${tr("正在还原已结算回合", "Restoring settled turns")}</label>
      <progress id="corridor-fork-progress" max="${year - 1}" value="0"></progress></div>` : ""}
    <button type="button" class="primary" data-corridor-action="confirm-fork">${tr("创建分支", "Create branch")}</button>`);
}

async function createCorridorFork(request, button, showError) {
  const scenario = activeCorridorScenario;
  const dialog = button?.closest("dialog");
  const current = () => request && request.run === corridorRun && activeCorridorScenario === scenario && state.mode === "corridor" &&
    corridorView.tab === request.tab && button?.isConnected && dialog?.open;
  if (!current() || corridorBusy) return;
  const progress = dialog.querySelector("#corridor-fork-progress");
  const close = dialog.querySelector("[data-close-dialog]");
  const preventCancel = event => { if (close.disabled) event.preventDefault(); };
  button.disabled = true;
  button.textContent = tr("正在创建…", "Creating…");
  dialog.addEventListener("cancel", preventCancel);
  const result = await useCorridorStorage(async () => {
    const steps = forkCorridorSteps(request.run, request.year, newDevelopmentId(), Date.now(), scenario, request.seed);
    const branch = await replayCorridorHistory(steps, current, progress ? (year) => {
      progress.parentElement.hidden = false;
      progress.value = year;
    } : undefined);
    if (!current()) return null;
    if (!branch) return {reason: "invalid-save"};
    const project = request.project ?? request.expansion?.project ?? request.storm?.project;
    const study = request.research?.studies[0].id;
    const reason = project ? corridorProjectReason(branch, branch.side, project, scenario)
      : study ? corridorResearchReason(scenario, branch, branch.side, study) : null;
    if (reason) return {reason};
    close.disabled = true;
    button.textContent = tr("正在保存…", "Saving…");
    return replaceCorridor(null, branch, scenario);
  });
  close.disabled = false;
  dialog.removeEventListener("cancel", preventCancel);
  if (!result || !current()) return;
  if (result.reason) { showError(result.reason); return; }
  if (atlasPlaytest && result.durable && result.write) await atlasPlaytest.observe("new-game", result.game, scenario);
  if (current()) {
    corridorForkRequest = null;
    openSavedCorridor(result, scenario, request.project);
    if (request.review) await openCorridorPlanner("orders", {});
    else if (request.storm) {
      saveCorridorGoalFocus("reserve");
      await openCorridorPlanner("hazard", {corridorOption: "build/" + request.storm.project,
        corridorAssessmentYear: request.storm.assessment.year});
    }
    else if (request.expansion) {
      saveCorridorGoalFocus(request.expansion.goal);
      await openCorridorPlanner("expansion", {corridorOption: "build/" + request.expansion.project,
        corridorAssessmentYear: request.expansion.assessment});
    } else if (request.research) {
      saveCorridorGoalFocus(request.research.goal);
      Object.assign(corridorView, {tab: "strategy", year: null, selection: null});
      renderCorridor();
      focusCorridorTechnology(request.research.studies[0].id);
    }
  }
}

async function openCorridorRematch() {
  const {id, branchSaves} = activeCorridorScenario;
  const run = corridorRun;
  if (id !== mainCorridorScenarioId || !branchSaves || !run || corridorView.tab !== "report" ||
      !corridorFinished(run, activeCorridorScenario)) return;
  const trigger = $('[data-corridor-action="rematch"]');
  const current = () => trigger?.isConnected && corridorRun === run && state.mode === "corridor" &&
    corridorView.tab === "report" && !$("#development-dialog").open;
  if (!current() || trigger.disabled) return;
  trigger.disabled = true;
  trigger.setAttribute("aria-busy", "true");
  try {
    await Promise.all(["corridor-opening.js", "corridor-rematch.js"].map(loadCorridorAsset));
    if (current()) {
      if (corridorView.notice === "rematch-load") {
        corridorView.notice = null;
        renderCorridor({keepScroll: true});
      }
      beginCorridorRematch(run, activeCorridorScenario);
    }
  } catch {
    if (!current()) return;
    corridorView.notice = "rematch-load";
    renderCorridor({keepScroll: true});
    $('[data-corridor-action="rematch"]')?.focus({preventScroll: true});
  } finally {
    trigger.disabled = false;
    trigger.removeAttribute("aria-busy");
  }
}

async function readCorridorImport(file, origin, isCurrent) {
  const saveSizeLimit = 1048576;
  if (file.size > saveSizeLimit * 3) return {reason: "invalid-save"};
  let fileRecord;
  try { fileRecord = JSON.parse(await file.text()); }
  catch { return {reason: "invalid-save"}; }
  const pair = fileRecord?.format === corridorSavePairFormat;
  const record = pair ? fileRecord.campaign : fileRecord;
  if (pair ? fileRecord.version !== 1 || fileRecord.source?.scenarioId !== record?.scenarioId : file.size > saveSizeLimit) {
    return {reason: "invalid-save"};
  }
  if (typeof record?.scenarioId !== "string") return {reason: "invalid-save"};
  if (!isCurrent()) return null;
  let scenario = origin;
  if (record.scenarioId !== origin.id) {
    if (!corridorCampaigns.some(({id}) => id === record.scenarioId)) return {reason: "wrong-campaign"};
    try { scenario = await loadCorridorScenario(record.scenarioId); }
    catch { return {reason: "save-campaign-load"}; }
  }
  if (!isCurrent()) return null;
  const game = await replayCorridorHistory(restoreCorridorSteps(record, scenario), isCurrent);
  if (!isCurrent()) return null;
  if (!game) return {reason: "invalid-save"};
  const source = pair ? await replayCorridorHistory(restoreCorridorSteps(fileRecord.source, scenario), isCurrent) : null;
  if (!isCurrent()) return null;
  if (pair && (!source || !corridorBranchSourceValid(game, source, scenario))) return {reason: "invalid-save"};
  return useCorridorStorage(async () => {
    const readSlot = run => readCorridorSlot(run.side, false, scenario, undefined, run.branch?.id, {current: isCurrent});
    const [existing, prior] = await Promise.all([readSlot(game), source ? readSlot(source) : null]);
    if (!isCurrent()) return null;
    if (existing.reason || prior?.reason) return {reason: existing.reason ?? prior?.reason};
    return {preview: {game, expected: existing.game, scenario, rulesetVersion: record.rulesetVersion,
      ...(source ? {source: {game: source, expected: prior.game, rulesetVersion: fileRecord.source.rulesetVersion}} : {})}};
  });
}

async function previewCorridorImport(file) {
  const input = $("#corridor-save-file");
  if (!file || !input || input.disabled || corridorBusy) return;
  const dialog = input.closest("dialog");
  const origin = activeCorridorScenario;
  const isCurrent = () => dialog.open && input.isConnected && state.mode === "corridor" && activeCorridorScenario === origin;
  corridorImport = null;
  input.disabled = true;
  dialog.querySelector('[data-corridor-action="pick-import"]').disabled = true;
  const status = $("#corridor-import-status");
  status.hidden = false;
  status.textContent = tr("正在核对存档…", "Checking save…");
  let result;
  try { result = await readCorridorImport(file, origin, isCurrent); }
  catch { result = {reason: "invalid-save"}; }
  if (!isCurrent()) return;
  corridorImport = result?.preview;
  showCorridorSaves(result?.reason ?? (result ? undefined : "save-error"));
  $(corridorImport ? "#corridor-import-heading" : '[data-corridor-action="pick-import"]')?.focus({preventScroll: true});
}

async function confirmCorridorPairImport(dialog, pending) {
  const button = dialog.querySelector('[data-corridor-action="confirm-import"]');
  const controls = [...dialog.querySelectorAll('[data-close-dialog], [data-corridor-action="cancel-import"], [data-corridor-action="confirm-import"]')];
  const preventCancel = event => event.preventDefault();
  dialog.addEventListener("cancel", preventCancel);
  controls.forEach(control => { control.disabled = true; });
  button.textContent = tr("正在保存两局…", "Saving both…");
  try {
    return await replaceCorridorWithSource(pending, pending.scenario);
  } finally {
    controls.forEach(control => { control.disabled = false; });
    dialog.removeEventListener("cancel", preventCancel);
  }
}

function adoptCorridorMutation(result) {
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
}

function announceCorridorSettlement(scenario, run, sound, summary) {
  const revealed = scenario.naturalHazards && corridorRevealedHazard(scenario, run);
  const settled = tr(`${corridorRegionCount()} 地已同步结算 ${corridorYearLabel(run.completedYears)}`,
    `${corridorRegionCount()} regions settled ${corridorYearLabel(run.completedYears)}`);
  const alert = revealed && [corridorYearLabel(corridorYear(run)), corridorHazardTitle(revealed),
    localized(scenario.nodes[revealed.node].label)].join(" · ");
  const message = summary ?? settled;
  $("#development-announcement").textContent = alert && alert !== message ? message + " · " + alert : message;
  sound?.(corridorSettlementSound(run.history.at(-1), run.side, revealed));
}

async function submitCorridorAction(type, project, nextTab, {followup, pathPlan, bookingOffer, bookingPlan} = {}, operation) {
  const scenario = activeCorridorScenario;
  const sound = scenario.id === mainCorridorScenarioId && !corridorBusy && ["order", "advance"].includes(type)
    ? prepareCorridorSound() : null;
  const selectedFacility = corridorView.tab === "network" && corridorView.selection?.type === "corridor-node"
    ? corridorView.selection : null;
  const facility = type === "order" ? selectedFacility : null;
  const route = nextTab === "network" ? corridorPlannerRouteSelection() : null;
  const powerOrigin = nextTab === "power" && corridorView.tab === "planner" ? corridorView.planner?.powerOrigin : null;
  const offer = activeCorridorScenario.freight && type === "request" ? bookingOffer ?? selectedCorridorOffer() : undefined;
  const command = corridorCommand(corridorRun, newDevelopmentId(), type, project, offer);
  if (followup) command.followup = followup;
  if (pathPlan) command.pathPlan = pathPlan;
  if (bookingPlan) command.bookingPlan = bookingPlan;
  const paired = operation && {...operation, id: newDevelopmentId()};
  const result = await useCorridorStorage(() => commitCorridor(corridorRun, command, scenario, paired));
  if (!result) return;
  adoptCorridorMutation(result);
  if (!result.reason) {
    corridorView.advanceSummary = null;
    if (type === "advance") {
      if (atlasPlaytest && result.durable && result.write) {
        await atlasPlaytest.observe("settlement", result.game, activeCorridorScenario);
      }
      const guided = ["guide", "challenge"].includes(corridorView.tab);
      const selection = corridorView.layer === "infrastructure" ? corridorView.selection : null;
      if (["opening-impact", "annual-change"].includes(corridorView.layer)) corridorView.layer = "flow";
      Object.assign(corridorView, {tab: guided ? corridorView.tab : "report", year: guided ? null : corridorRun.completedYears,
        selection, routeReview: null, capacityReview: null, guideRoutes: false});
    } else {
      if (atlasPlaytest && result.durable && result.write && (type === "order" || type === "cancel" || operation?.type === "cancel")) {
        await atlasPlaytest.noteWorksite(result.game, activeCorridorScenario, facility);
      }
      corridorView.year = null;
      if (nextTab) {
        corridorView.tab = nextTab;
        corridorView.selection = route ?? powerOrigin?.selection ?? null;
        if (nextTab === "booking") corridorView.cooperationMode =
          ["request", "withdraw", "adjust-booking", "withdraw-booking-adjustment"].includes(type) ? "bookings" : "projects";
        if (nextTab === "power") corridorView.layer = "power";
      }
      $("#development-announcement").textContent = type === "plan-expansion" ? tr("已保存二期计划", "Expansion plan saved")
        : tr("已保存本年安排", "This year’s plan is saved");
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
  if (!result.reason && powerOrigin) $("#corridor-power-heading")?.focus({preventScroll: true});
  if (!result.reason && followup) $("#corridor-followup-heading")?.focus({preventScroll: true});
  if (!result.reason && pathPlan) focusCorridorInspectorControl($("#corridor-opening-plan-heading"));
  if (result.write && !result.reason && result.game === corridorRun &&
      state.mode === "corridor" && activeCorridorScenario === scenario) {
    if (type === "advance") announceCorridorSettlement(scenario, corridorRun, sound);
    else if (type === "order") sound?.("order");
  }
  if (!result.reason && type === "advance" && corridorView.tab === "report") {
    const receipt = corridorView.layer !== "infrastructure" && corridorFirstReceiptSite(corridorRun.history.at(-1));
    if (receipt) {
      if (selectedFacility?.id === receipt.id && selectedFacility.plot === receipt.plot && ready &&
          engine.map.getZoom() >= atlasWorksiteShoreZoom) requestCorridorTerminal(receipt.id);
      else focusCorridorFirstReceipt(receipt);
    }
    const alert = $("#development-dock .corridor-turn-alert");
    const followup = $(`[data-plan-year="${corridorYear(corridorRun)}"]`);
    const firstResult = $("#corridor-first-result-heading");
    if (alert) {
      alert.focus({preventScroll: true});
    } else if (followup) {
      if (matchMedia("(max-width: 650px)").matches) followup.scrollIntoView({block: "start"});
      followup.querySelector("h3")?.focus({preventScroll: true});
    } else if (firstResult) {
      focusCorridorInspectorControl(firstResult, firstResult.closest("[data-first-build]"));
    } else if ($(".corridor-early-result, .corridor-campaign-verdict, .corridor-assessment, .corridor-annual")) {
      $("#corridor-campaign-ending, .corridor-report-head h2")?.focus({preventScroll: true});
    }
    if (!alert && typeof rememberCorridorTurnAlertFocus === "function") rememberCorridorTurnAlertFocus();
    if (result.write && activeCorridorScenario.id === mainCorridorScenarioId && state.mode === "corridor") {
      void showCorridorFreight(corridorRun.history.at(-1));
    }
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

function corridorReviewOrigin(trigger) {
  const {tab, year, layer, selection} = corridorView;
  return {tab, year, layer, selection, trigger, open: state.open, scroll: $("#inspector").scrollTop};
}

async function openCorridorBudget(trigger = '[data-corridor-action="budget-open"]', {year, side, compare = false} = {}) {
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const origin = corridorReviewOrigin(trigger);
  const button = $(trigger);
  if (!button || button.disabled) return;
  const comparison = compare ? corridorReplayComparisonSnapshot() : null;
  if (compare && !comparison?.frame) return;
  if (comparison) {
    origin.area = corridorView.area;
    if (ready) origin.camera = {center: engine.map.getCenter().toArray(), zoom: engine.map.getZoom(),
      bearing: engine.map.getBearing(), pitch: engine.map.getPitch(), mode: engine.mode};
  }
  const active = () => corridorRun === run && activeCorridorScenario === scenario && state.mode === "corridor" && corridorView.tab === origin.tab &&
    corridorView.year === origin.year && button.isConnected;
  if (origin.tab === "replay") stopCorridorReplay();
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    await loadCorridorAsset("corridor-budget-view.js");
    if (!active()) return;
    Object.assign(corridorView, {tab: "budget", year: year === undefined ? origin.year : year, layer: "flow", selection: null, notice: null,
      budget: {origin, side: side ?? run.side, ...(comparison ? {comparison, leg: "a"} : {})}});
    state.open = true;
    renderCorridor();
    $("#corridor-budget-heading")?.focus({preventScroll: true});
  } catch {
    if (active()) {
      corridorView.notice = "budget-load";
      renderCorridor({keepScroll: true});
      $(trigger)?.focus({preventScroll: true});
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
  const reviewGoal = data.corridorReviewGoal;
  if (reviewGoal && (type !== "closing" || !["plan", "report"].includes(tab) ||
      (tab === "report" && reportYear !== run.completedYears) ||
      !corridorGoalReview()?.choices.some(({id}) => id === reviewGoal))) return;
  const bookingComparison = type === "booking" || type === "feeder";
  const worksitePower = type === "power" && data.corridorOrigin === "worksite-power";
  const terminalPower = type === "power-preparation" && data.corridorOrigin === "terminal-power";
  const terminalClosing = type === "closing" && data.corridorOrigin === "terminal-closing";
  const terminalBooking = type === "booking" && data.corridorOrigin === "terminal-booking";
  const railResponse = type === "hazard" && data.corridorOrigin === "rail-crossing";
  if (railResponse && (tab !== "network" || reportYear !== null || selection?.type !== "corridor-node" ||
      !corridorTerminalSites[selection.id]?.approach)) return;
  const terminalOffer = terminalBooking && tab === "network" && reportYear === null && selection?.type === "corridor-node"
    && corridorTerminalTradeOffer(corridorTerminalTradePlan(selection.id));
  if (terminalBooking && !terminalOffer) return;
  const fromFeederTurn = type === "feeder" && data.corridorOrigin === "feeder-turn";
  const feederTurn = fromFeederTurn && corridorFeederTurnOpportunity(corridorResolve(run, activeCorridorScenario));
  if (fromFeederTurn && !feederTurn) return;
  const triggers = {booking: terminalBooking ? "#corridor-terminal-booking" : "#corridor-booking-review", feeder: "#corridor-feeder-comparison",
    supply: data.corridorCompareOption ? "#corridor-supplier-switch-comparison" : "#corridor-supply-comparison",
    orders: data.corridorOrigin === "capacity-orders" ? corridorCapacityOrderPlannerTrigger : corridorOrderPlannerTrigger,
    closing: corridorClosingTrigger(data.corridorOrigin),
    ...(railResponse ? {hazard: "#corridor-crossing-plan"} : {}),
    "transit-response": '#development-dock [data-corridor-id="transit-response"]',
    "booking-adjustment": '[data-corridor-action="open-planner"][data-corridor-id="booking-adjustment"]',
    cash: "#corridor-cash-planner", expansion: "#corridor-expansion-preview", "market-preparation": "#corridor-market-preparation",
    "freight-schedule": "#corridor-freight-schedule",
    power: worksitePower ? "#corridor-worksite-power-compare" : "#corridor-power-compare",
    ...(tab === "network" ? {"feeder-operations": '[data-terminal-feeder] [data-corridor-id="feeder-operations"]'} : {}),
    ...(type === "source" && data.corridorOrigin === "terminal" ? {source: "#corridor-terminal-sourcing"} : {}),
    ...(tab === "plan" ? {"project-operations": "#corridor-operation-preview"} : {}),
    ...(terminalPower ? {"power-preparation": "#corridor-terminal-power-prepare"}
      : tab === "power" ? {"power-preparation": "#corridor-power-prepare"} : {})};
  const trigger = fromFeederTurn ? '#development-dock [data-turn-decision="feeder-capacity"]'
    : data.corridorOrigin === "opening-investment" ? "#corridor-opening-investment-compare"
      : Object.hasOwn(triggers, type) ? triggers[type] : null;
  const button = trigger && $(trigger);
  if (trigger && (!button || button.disabled)) return;
  const buttonLabel = button?.textContent;
  const fromTerminal = terminalClosing || terminalBooking || railResponse;
  const active = () => corridorRun === run && corridorView.tab === tab && state.mode === "corridor" &&
    (!(type === "route" || tab === "network" && (["expansion", "hazard", "feeder-operations"].includes(type) ||
      data.corridorOrigin === "terminal" || worksitePower || terminalPower || fromTerminal)) || selection === corridorView.selection) &&
    (!(reviewGoal || worksitePower || terminalPower || fromTerminal || ["local", "expansion", "booking-adjustment", "project-operations", "feeder-operations"].includes(type)) ||
      reportYear === corridorView.year) &&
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
      const offer = terminalOffer || (feederTurn ? feederTurn.offer : selectedCorridorOffer());
      const expansion = feederTurn ? feederTurn.proposal
        : type === "feeder" ? corridorFeederExpansionOffer(activeCorridorScenario, run, offer, corridorView.jointOffer) : null;
      const origin = feederTurn ? {...corridorReviewOrigin(trigger), camera: corridorTerminalSnapshot().camera} : null;
      const terminalOrigin = terminalBooking ? corridorMapPlannerOrigin(trigger) : null;
      if (type === "booking" || expansion) await startCorridorBookingReview(offer, active, expansion, origin, terminalOrigin);
    } else if (startCorridorPlanner(type, data)) {
      corridorView.notice = null;
      renderCorridor();
      if (type === "expansion" && tab === "network") focusCorridor();
      const headings = {local: "#corridor-local-plan-heading", hazard: "#corridor-hazard-plan-heading",
        orders: "#corridor-order-response-heading", cash: "#corridor-cash-plan-heading", source: "#corridor-sourcing-heading",
        ...(corridorView.planner.powerBuild ? {power: "#corridor-opening-power-heading"} : {}),
        "booking-adjustment": "#corridor-booking-adjustment-heading"};
      const heading = corridorView.planner.openingInvestment ? "#corridor-opening-investment-heading"
        : corridorBackgroundComparisons.get(type)?.heading ?? headings[type] ?? "#corridor-plan-b";
      ($(heading) ??
        $("#corridor-forecast-waiting"))?.focus({preventScroll: true});
    } else if (type === "local") {
      corridorView.notice = "local-plans-unavailable";
      renderCorridor({keepScroll: true});
      const trigger = data.corridorOrigin === "feeder" ? "#corridor-feeder-fallback"
        : `.corridor-local-decision [data-corridor-product="${CSS.escape(data.corridorProduct ?? "")}"]`;
      $(trigger)?.focus({preventScroll: true});
    }
  } catch {
    if (active()) {
      corridorView.notice = bookingComparison ? "booking-review-load" : "planner-load";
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

async function openCorridorContractImpact(group, year, kind = "award", fromTurn = false) {
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const {tab, year: selectedYear, marketYear} = corridorView;
  if (!run || !Number.isInteger(year) || year < 1 || year > Math.min(scenario.years, corridorYear(run))) return;
  if (kind === "project") {
    if (scenario.id !== mainCorridorScenarioId || !["report", "network", "replay"].includes(tab)) return;
    const through = Math.min(corridorViewedReport().year, run.completedYears);
    if (through !== year || !corridorOperatingProject(scenario, run, year, group)) return;
    if (tab === "replay") stopCorridorReplay();
  } else if (corridorHasFreightImpactMap(kind)) {
    if (!["plan", "report", "replay"].includes(tab)) return;
    if (fromTurn && (scenario.id !== mainCorridorScenarioId || year !== corridorYear(run))) return;
    const report = fromTurn || tab === "plan" ? corridorResolve(run, scenario) : corridorViewedReport();
    if (fromTurn && (!corridorCurrentTurnVisible(report) || !corridorPortResponseDecision(report))) return;
    if (report.year !== year) return;
    if (kind === "response" ? !report.contractResponses?.length : scenario.id !== mainCorridorScenarioId ||
      !report.opened.some(({id, owner}) => id === group && owner !== run.side)) return;
    if (tab === "replay") stopCorridorReplay();
  } else {
    if (!["market", "report", "replay"].includes(tab) || !Object.hasOwn(scenario.contractMarkets?.groups ?? {}, group)) return;
    if (tab === "replay") {
      if (selectedYear !== year || !corridorRecordedOrderReviews(scenario, run, year).some(({id, applied, ours}) =>
        applied && id === group && ours.change)) return;
      stopCorridorReplay();
    }
  }
  const current = () => state.mode === "corridor" && run === corridorRun && scenario === activeCorridorScenario &&
    tab === corridorView.tab && selectedYear === corridorView.year && marketYear === corridorView.marketYear;
  const portResponse = kind === "response" && (fromTurn || tab === "plan") && scenario.strategy?.roles[run.side]?.measure === null;
  try {
    const assets = ["corridor-forecast.js", "corridor-contract-impact-view.js"];
    if (portResponse) assets.push("corridor-planning.js");
    await Promise.all(assets.map(loadCorridorAsset));
  } catch {
    if (current()) {
      corridorView.notice = corridorHasFreightImpactMap(kind) ? kind + "-impact-load" : "contract-impact-load";
      renderCorridor({keepScroll: true});
    }
    return;
  }
  if (current()) await showCorridorContractImpact(scenario, run, year, group, kind, fromTurn);
}

function corridorCanCompareSource(run) {
  return Boolean(run?.branch && (!run.branch.kind || run.branch.kind === "market") &&
    run.completedYears >= run.branch.year && !corridorChallengeForRun(run));
}

function loadCorridorReplayAssets() {
  return Promise.all(["corridor-replay.js", "corridor-replay-comparison.js", "corridor-replay.css"].map(loadCorridorAsset));
}

async function openCorridorReplay(year, jump = false, {marketSource = false} = {}) {
  const run = corridorRun;
  if (!run || !corridorView.goal || !run.history[year - 1] ||
      (!corridorFinished(run, activeCorridorScenario) && !(marketSource && run.branch?.kind === "market"))) return;
  const fromYear = corridorView.year;
  const active = () => state.mode === "corridor" && corridorView.tab === "report" && corridorRun === run && corridorView.year === fromYear;
  try {
    await loadCorridorReplayAssets();
  } catch {
    if (active()) {
      corridorView.notice = "replay-load";
      renderCorridor({keepScroll: true});
    }
    return;
  }
  if (!active()) return false;
  startCorridorReplay(year, jump);
  return true;
}

async function openCorridorMarketReplay() {
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const challenge = corridorChallengeForRun(run);
  const alternate = corridorChallengeByKey(challenge?.tradeAlternate);
  const button = $('[data-corridor-action="replay-markets"]');
  const dialog = $("#development-dialog");
  if (!alternate || !button || dialog.open || !corridorFinished(run, scenario)) return;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  const active = () => state.mode === "corridor" && corridorView.tab === "report" && corridorRun === run &&
    activeCorridorScenario === scenario && button.isConnected;
  const title = tr("对照市场", "Compare markets");
  const showStatus = (message, action = "") => corridorDialog(title, `<p role="status">${escape(message)}</p>${action}`);
  try {
    try {
      await loadCorridorReplayAssets();
    } catch {
      if (active() && !dialog.open) showStatus(corridorReasonText("replay-load"));
      return;
    }
    if (!active() || dialog.open) return;
    corridorDialog(title, corridorReplayReadStatus(tr("正在还原另一局市场存档…", "Restoring the other market’s save…")));
    const status = $("#corridor-compare-loading");
    const pending = () => active() && dialog.open && status.isConnected;
    const saved = await readCorridorReplaySave(status, pending,
      options => readCorridorSlot(run.side, false, scenario, undefined, alternate.branchId, options));
    if (!pending()) return;
    if (!saved || saved.reason) {
      showStatus(corridorReasonText(saved?.reason ?? "save-error"));
      return;
    }
    if (!saved.game || !corridorFinished(saved.game, scenario)) {
      const end = corridorYearLabel(scenario.years);
      const reached = saved.game?.completedYears;
      const progress = reached >= alternate.year
        ? tr(`另一局已结算至${corridorYearLabel(reached)}。`, `The other run has settled ${corridorYearLabel(reached)}. `)
        : tr("另一局还未结算接手后的回合。", "The other run has no settled turns since takeover. ");
      showStatus(progress + tr(`两局结算至${end}后可对照。`, `Finish ${end} in both runs to compare results.`),
        corridorTradeMarketSwitch(challenge));
      return;
    }
    const comparison = compareCorridorMarketReplays(scenario, run, saved.game);
    if (!comparison) {
      showStatus(tr("这个存档与对应市场的剧本规则不匹配。", "This save does not match the other market’s scenario rules."));
      return;
    }
    dialog.close();
    startCorridorReplay(comparison.marketStart);
    showCorridorReplayComparison(comparison);
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}

function loadCorridorOpeningAssets() {
  return Promise.all(["corridor-planning.js", "corridor-opening.js", "corridor-opening-view.js", "corridor-opening.css",
    "corridor-forecast.js"].map(loadCorridorAsset));
}

async function openCorridorOpening() {
  const scenario = activeCorridorScenario;
  const {theater, pickedRegion} = corridorView;
  const active = () => state.mode === "corridor" && corridorPickerActive() && scenario === activeCorridorScenario
    && theater === corridorView.theater && pickedRegion === corridorView.pickedRegion && !corridorView.opening;
  try {
    await loadCorridorOpeningAssets();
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
  } else if (action === "ending-budget" && corridorRun && activeCorridorScenario.id === mainCorridorScenarioId &&
      corridorFinished(corridorRun, activeCorridorScenario) && ["report", "replay"].includes(corridorView.tab)) {
    const deficit = corridorEndingDeficits(corridorRun).find(({side}) => side === id);
    if (deficit) await openCorridorBudget(`#corridor-deficit-${CSS.escape(id)}`, {year: deficit.firstYear, side: id});
  } else if (action === "replay-budget" && corridorView.tab === "replay" && (!id || Object.hasOwn(activeCorridorScenario.regions, id))) {
    const trigger = id ? `#corridor-compare-account-${CSS.escape(id)}` : "#corridor-replay-budget";
    await openCorridorBudget(trigger, {side: id, compare: true});
  } else if (action === "budget-back" && corridorView.tab === "budget") {
    closeCorridorBudget();
  } else if (action === "open-opening" && corridorPickerActive() && activeCorridorScenario.marketCycles
      && activeCorridorScenario.developmentPaths) {
    await openCorridorOpening();
  } else if (corridorView.opening && ["close-opening", "retry-opening", "opening-year", "opening-route", "opening-project"].includes(action)) {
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
    const result = await useCorridorStorage(() => readCorridorSlot(side, true, activeCorridorScenario, seed, null, {purpose: "resume"}));
    if (!result) return;
    if (corridorPickerActive() && !result.game && result.reason) {
      corridorView.notice = result.reason;
      renderCorridor();
      return;
    }
    activateCorridor(result, {guided, welcome: guided ? corridorView.welcome : null});
    if (atlasPlaytest && result.durable && result.write) {
      if (guided && Object.hasOwn(data, "playtestEnroll")) await atlasPlaytest.enroll(result.game, activeCorridorScenario);
      else await atlasPlaytest.observe("new-game", result.game, activeCorridorScenario);
    }
    if (opening && !saved && result.game && result.game.seed !== seed) corridorView.notice = "opening-existing";
    if (opening && !saved && result.write && openCorridorFirstWorksite(data.corridorOpeningProject)) return;
    state.open = true;
    renderCorridor();
    focusCorridorEntry();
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
    await atlasPlaytest?.noteRules(corridorRun, activeCorridorScenario);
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
  } else if (action === "export-with-source") {
    await exportCorridorWithSource();
  } else if (action === "pick-import") {
    $("#corridor-save-file")?.click();
  } else if (action === "cancel-import" && corridorImport && !corridorBusy) {
    corridorImport = null;
    showCorridorSaves();
    $('[data-corridor-action="pick-import"]')?.focus({preventScroll: true});
  } else if ((action === "confirm-import" && corridorImport) || (action === "confirm-restart" && corridorRun)) {
    const origin = activeCorridorScenario;
    const pending = action === "confirm-import" ? corridorImport : null;
    const scenario = pending?.scenario ?? origin;
    const {game, expected} = pending ?? {game: corridorRun.branch
      ? corridorBranchStart(corridorRun, corridorRun.branch, newDevelopmentId(), scenario)
      : corridorIdentity(corridorRun.side, scenario), expected: corridorRun};
    const dialog = $("#development-dialog");
    const result = game ? await useCorridorStorage(() => pending?.source ? confirmCorridorPairImport(dialog, pending)
      : replaceCorridor(expected, game, scenario)) : {reason: "invalid-save"};
    if (!result || activeCorridorScenario !== origin || state.mode !== "corridor" || !dialog.open ||
        (pending && corridorImport !== pending)) return;
    corridorImport = null;
    if (result.reason) {
      showCorridorSaves(pending && result.reason === "conflict" ? "import-conflict" : result.reason);
      return;
    }
    if (action === "confirm-restart" && atlasPlaytest && result.durable && result.write) {
      await atlasPlaytest.observe("new-game", result.game, scenario);
    }
    openSavedCorridor(result, scenario);
  } else if (action === "restart" && corridorRun) {
    const branch = corridorRun.branch;
    const year = branch && corridorYearLabel(branch.year);
    corridorDialog(branch ? tr("重开本分支", "Restart branch") : tr("重新开局", "Restart campaign"),
      `<p>${branch ? tr(`本分支将回到${year}开始时的状态。`, `This branch will restart at the beginning of ${year}.`)
        : tr("确认替换本侧走廊的存档？", "Replace this side’s corridor save?")}</p>
      <button type="button" class="primary" data-corridor-action="confirm-restart">${tr("确认重新开局", "Confirm restart")}</button>`);
  } else if (action === "opening-map") {
    toggleCorridorOpeningMap();
  } else if (action === "receipt-phase") {
    setCorridorReceiptPhase(id, true);
  } else if (action === "first-build-map") {
    openCorridorFirstBuildImpact();
  } else if (action === "first-build-choice") {
    changeCorridorFirstBuildImpact(id);
  } else if (action === "annual-map") {
    toggleCorridorAnnualMap(id);
  } else if (action === "hazard-landfall-map") {
    await openCorridorLandfallImpact();
  } else if (action === "hazard-berths" && corridorRun) {
    openCorridorHazardBerths(id);
  } else if (action === "hazard-berths-back") {
    returnCorridorHazardBerths();
  } else if (action === "hazard-prepare" && corridorView.tab === "capacity-impact" && corridorView.capacityReview?.landfall) {
    returnCorridorEventImpact();
    await openCorridorPlanner("hazard", data);
  } else if (action === "hazard-withdraw-booking" && corridorRun?.draft.booking?.id === id) {
    const year = corridorYear(corridorRun);
    const warning = corridorHazardYear(activeCorridorScenario, corridorRun, year);
    if (warning?.onset === year + 1) await submitCorridorAction("withdraw", null, "plan");
  } else if (action === "route-hazard" && corridorRun && activeCorridorScenario.naturalHazards) {
    openCorridorRouteHazard(id);
  } else if (["protection-test", "hazard-exposure-test"].includes(action) && corridorRun && activeCorridorScenario.naturalHazards) {
    await openCorridorHazardTest(id, action === "hazard-exposure-test");
  } else if (action === "protection-test-close" && corridorView.hazardTest?.id === id) {
    closeCorridorHazardTest();
    renderCorridor({keepScroll: true});
    $('[data-corridor-action="protection-test"], [data-corridor-action="hazard-exposure-test"]')?.focus({preventScroll: true});
  } else if (corridorView.layer === "hazard-risk" && action === "hazard-risk-overview") {
    showCorridorHazardRisk();
    $("#corridor-risk-heading")?.focus({preventScroll: true});
  } else if (corridorView.layer === "hazard-risk" && action === "hazard-risk-site" &&
      corridorHazardRiskSites().some(({node}) => node === id)) {
    selectCorridorPlace({type: "corridor-node", id}, true);
    $("#corridor-facility-heading")?.focus({preventScroll: true});
  } else if (["capacity-map", "hazard-map"].includes(action) && corridorRun) {
    openCorridorEventImpact(action === "hazard-map" ? "hazard" : "event");
  } else if (action === "terminal-capacity-map" && corridorRun && corridorView.tab === "network" &&
      corridorView.selection?.type === "corridor-node" && id === corridorView.selection.id && corridorTerminalSites[id]?.handling) {
    const report = corridorViewedReport();
    const {limit} = activeCorridorScenario.nodes[id];
    const change = corridorTerminalRestriction(report, limit);
    if (change) openCorridorEventImpact(change.kind, {terminalLimit: limit});
  } else if (action === "hazard-site" && corridorView.tab === "capacity-impact" && corridorView.capacityReview?.kind === "hazard") {
    const hazard = corridorViewedReport().hazard;
    if (!hazard) return;
    selectCorridorPlace({type: "corridor-node", id: hazard.node}, true);
    $('[data-corridor-action="hazard-site"]')?.focus({preventScroll: true});
  } else if (action === "hazard-facility-back") {
    returnCorridorHazardFacility();
  } else if (action === "hazard-facility-stage" && corridorView.tab === "capacity-impact") {
    selectCorridorHazardFacilityStage(corridorView.selection?.id, id);
  } else if (action === "capacity-back") {
    returnCorridorEventImpact();
  } else if (action === "capacity-user" && corridorView.tab === "capacity-impact" && corridorView.selection?.routeCapacity) {
    const stage = corridorView.selection.routeCapacity;
    const report = corridorViewedReport();
    const basis = corridorCapacityImpactBasis(report, corridorView.capacityReview?.kind);
    if (basis?.impact.routes.some(route => route.id === id) && corridorFlowRoutes(report.flow)[id]?.limits.includes(stage)) {
      corridorView.selection = {type: "corridor-route", id, routeCapacity: stage};
      focusCorridorRouteCapacity(stage);
    }
  } else if (action === "hazard-supply-plan" && corridorView.tab === "capacity-impact" &&
      corridorView.capacityReview?.kind === "hazard" && corridorView.capacityReview.year == null && !corridorView.capacityReview.landfall) {
    returnCorridorEventImpact();
    await openCorridorPlanner("hazard", data);
  } else if (action === "capacity-response" && corridorView.tab === "capacity-impact" &&
      !corridorView.capacityReview?.firstBuild && !corridorView.capacityReview?.landfall &&
      corridorView.selection?.id === id && corridorCurrentRoute(id)) {
    corridorView.capacityReview.route = id;
    corridorView.capacityReview.responseOrigin = corridorTerminalSnapshot();
    Object.assign(corridorView, {tab: "network", layer: "flow"});
    openCurrentCorridorRoute(id);
  } else if (action === "route" || action === "locate-route") {
    selectCorridorPlace({type: "corridor-route", id}, action === "locate-route");
  } else if (action === "locate-node") {
    selectCorridorPlace({type: "corridor-node", id}, true);
  } else if (action === "power-grid" && ["power", "report", "replay"].includes(corridorView.tab)) {
    const node = activeCorridorScenario.power?.grids[id]?.node;
    if (node) {
      corridorView.layer = "power";
      selectCorridorPlace({type: "corridor-node", id: node}, true);
    }
  } else if (action === "power-facility") {
    openCorridorPowerFacility(id);
  } else if (action === "power-facility-grid") {
    returnCorridorPowerFacility(id);
  } else if (action === "power-report-map" && activeCorridorScenario.power) {
    toggleCorridorPowerReportMap();
  } else if (action === "route-capacity") {
    focusCorridorRouteCapacity(id);
  } else if (action === "turn-capacity") {
    openCorridorTurnCapacity(id, data.corridorLimit);
  } else if (action === "inspect-feeder" && corridorRun) {
    inspectCorridorFeeder(id, data.corridorRoute, data.corridorOrigin);
  } else if (action === "booking-history-back") {
    returnCorridorBookingHistory();
  } else if (action === "freight-path" && corridorRun && activeCorridorScenario.id === mainCorridorScenarioId) {
    selectCorridorFreightPath(id);
  } else if (action === "regional-segment") {
    selectCorridorPlace({type: "corridor-segment", id}, true);
  } else if (["route-booking", "renew-booking"].includes(action) && corridorRun && activeCorridorScenario.freight) {
    const standard = action === "renew-booking" ? corridorBookingRenewalOffer() : corridorPriorityOffer(id, corridorYear(corridorRun), true);
    if (!standard) return;
    const edited = corridorView.tab === "planner" && corridorView.planner?.terminalPlanOrigin && corridorView.offer;
    const offer = edited?.id === standard.id ? edited : standard;
    if (corridorView.tab === "planner") cancelCorridorForecast();
    Object.assign(corridorView, {offer, tab: "booking", cooperationMode: "bookings", year: null});
    renderCorridor();
    $("#corridor-offer")?.focus({preventScroll: true});
  } else if (action === "route-investments") {
    const heading = $("#corridor-route-investments-heading");
    heading?.scrollIntoView({block: "start"});
    heading?.focus({preventScroll: true});
  } else if (action === "route-current" && (corridorView.tab === "network" ||
      (corridorView.tab === "report" && ["opening-impact", "annual-change"].includes(corridorView.layer))) &&
      corridorView.selection?.type === "corridor-route" && id === corridorView.selection.id) {
    openCurrentCorridorRoute(id);
  } else if (action === "route-current-back" && corridorView.tab === "network") {
    returnToCorridorRouteOrigin();
  } else if (action === "advance-open" && activeCorridorScenario.id === mainCorridorScenarioId) {
    openCorridorAdvance();
  } else if (action === "advance-several" && activeCorridorScenario.id === mainCorridorScenarioId) {
    await advanceCorridorToDecision();
  } else if (action === "advance-capacity" && corridorRun && activeCorridorScenario.id === mainCorridorScenarioId &&
      !corridorFinished(corridorRun, activeCorridorScenario)) {
    const handoff = data.turnDecision ? "#development-dock [data-turn-decision='capacity']"
      : ".corridor-advance-summary [data-corridor-action='advance-capacity']";
    openCorridorEventImpact("event", {handoff});
  } else if (action === "advance-order" && corridorRun && activeCorridorScenario.id === mainCorridorScenarioId &&
      !corridorFinished(corridorRun, activeCorridorScenario)) {
    openCorridorOrderDecision();
  } else if (action === "advance-assessment" && corridorRun && activeCorridorScenario.id === mainCorridorScenarioId &&
      !corridorFinished(corridorRun, activeCorridorScenario)) {
    focusCorridorAssessmentDecision();
  } else if (action === "advance-followup" && corridorRun && ["plan", "report"].includes(corridorView.tab)) {
    if (!corridorFollowupDue(activeCorridorScenario, corridorRun)) return;
    Object.assign(corridorView, {tab: "plan", year: null, layer: "flow", selection: null});
    state.open = true;
    renderCorridor();
    const heading = $("#corridor-followup-heading");
    focusCorridorInspectorControl(heading, heading?.closest("[data-plan-followup]"));
  } else if (action === "planned-booking" && corridorRun && !corridorRun.draft.booking &&
      ["plan", "report"].includes(corridorView.tab)) {
    const year = corridorYear(corridorRun);
    const plan = corridorPlannedBookings(activeCorridorScenario, corridorRun).find(plan => plan.year === year && plan.offer.id === id);
    if (!plan) return;
    Object.assign(corridorView, {tab: "booking", offer: plan.offer, cooperationMode: "bookings", year: null, selection: null});
    state.open = true;
    renderCorridor();
    if ($("#corridor-booking-review")) await openCorridorPlanner("booking", {});
    else $("#corridor-offer")?.focus({preventScroll: true});
  } else if (action === "advance-expansion" && corridorRun && activeCorridorScenario.id === mainCorridorScenarioId &&
      ["plan", "report"].includes(corridorView.tab)) {
    await openCorridorExpansionSite();
  } else if (action === "advance-budget" && corridorRun && activeCorridorScenario.id === mainCorridorScenarioId &&
      ["plan", "report"].includes(corridorView.tab) && !corridorFinished(corridorRun, activeCorridorScenario)) {
    const trigger = data.turnDecision ? '#development-dock [data-turn-decision="cash-gap"]'
      : '[data-advance-stop="cash-gap"] [data-corridor-action="advance-budget"]';
    await openCorridorBudget(trigger, {year: null});
  } else if (action === "advance-hazard") {
    await openCorridorTurnHazard(data.turnHazard);
  } else if (action === "hazard-response" && corridorView.tab === "capacity-impact" &&
      corridorView.capacityReview?.kind === "hazard" && corridorView.capacityReview.year === null) {
    showCorridorHazardPlan();
  } else if (action === "construction-open" && ["plan", "report"].includes(corridorView.tab)) {
    openCorridorConstruction();
  } else if (action === "construction-site") {
    showCorridorConstructionSite(id, data.corridorJoint === "true");
  } else if (action === "construction-withdraw") {
    await withdrawCorridorConstruction(id);
  } else if (action === "infrastructure-open") {
    openCorridorInfrastructure();
    focusCorridorInspectorControl($("#corridor-infrastructure-heading"));
  } else if (corridorView.layer === "infrastructure" && action === "infrastructure-site") {
    selectCorridorInfrastructureSite(id, true);
  } else if (corridorView.layer === "infrastructure" && action === "infrastructure-plot") {
    selectCorridorInfrastructurePlot(id);
  } else if (corridorView.layer === "infrastructure" && ["infrastructure-overview", "infrastructure-close"].includes(action)) {
    const overview = action === "infrastructure-overview";
    if (corridorView.tab === "replay") stopCorridorReplay();
    corridorView.selection = null;
    if (!overview) corridorView.layer = "flow";
    renderCorridor({keepScroll: overview});
    if (overview) focusCorridor();
    focusCorridorInspectorControl($(overview ? "#corridor-infrastructure-heading" : "#corridor-layer"));
  } else if (action === "cancel-stock-draw" && corridorRun.draft.stockDraw?.[id]) {
    await submitCorridorAction("stock", {warehouse: id, choice: "cancel-draw"});
    focusCorridorInspectorControl($(`#inspector [data-stock-warehouse="${CSS.escape(id)}"]`));
  } else if (action === "opening-build") {
    openCorridorBuildStep();
  } else if (action === "facility-closeup" && corridorRun) {
    focusCorridorFacility(id, true, data.corridorPlot, !data.corridorPlot && corridorView.tab === "network");
    const warehouse = data.corridorWarehouse && $(`#inspector [data-stock-warehouse="${CSS.escape(data.corridorWarehouse)}"]`);
    if (warehouse) focusCorridorInspectorControl(warehouse);
    else $("#corridor-facility-heading")?.focus({preventScroll: true});
  } else if (action === "facility-plot") {
    selectCorridorPlace({type: "corridor-worksite", id}, true);
  } else if (action === "terminal-route") {
    openCorridorTerminalRoute(id);
  } else if (action === "track-port-hub" && corridorView.tab === "network" && corridorView.selection?.type === "corridor-node" &&
      corridorTransitProgram(activeCorridorScenario, corridorRun)?.node === corridorView.selection?.id) {
    saveCorridorGoalFocus("transit");
    Object.assign(corridorView, {tab: "strategy", selection: null});
    renderCorridor();
    $('[data-corridor-action="goal-focus"][data-corridor-id="transit"]')?.focus();
  } else if (action === "strait-route") {
    openCorridorTerminalRoute(id, true);
  } else if (action === "strait-toggle") {
    toggleCorridorStraitPanel(id);
  } else if (action === "strait-port") {
    openCorridorStraitPort(id);
  } else if (action === "strait-back") {
    returnCorridorStraitView();
  } else if (action === "terminal-stage") {
    selectCorridorTerminalStage(corridorView.selection?.id, id);
  } else if (action === "terminal-rail-peer") {
    openCorridorRailPeer(id);
  } else if (action === "terminal-stop") {
    openCorridorRouteStop(id);
  } else if (action === "terminal-stop-back") {
    returnCorridorRouteStop();
  } else if (action === "terminal-quay" && corridorView.tab === "network" &&
      corridorView.selection?.id === id && Object.hasOwn(corridorTerminalSites, id)) {
    requestCorridorTerminal(id);
    frameCorridorFacility(id, null);
  } else if (action === "terminal-yard-activity") {
    void toggleCorridorTerminalActivity(id);
  } else if (action === "terminal-quay-view" && corridorView.tab === "network" && corridorView.selection?.type === "corridor-node") {
    const node = corridorView.selection.id;
    const views = corridorTerminalSites[node]?.quays;
    if (!views || !Object.hasOwn(views, id)) return;
    requestCorridorTerminal(node);
    frameCorridorFacility(node, null, true, false, views[id]);
  } else if (action === "terminal-back") {
    returnCorridorTerminalRoute();
  } else if (action === "worksite-preview" && corridorView.tab === "network" && corridorView.selection?.plot) {
    const {selection} = corridorView;
    const report = corridorViewedReport();
    const plots = corridorFacilityWorksites(activeCorridorScenario, corridorRun, report, selection.id);
    const plot = plots.find(({key, phase}) => key === selection.plot && phase === "available");
    if (!plot?.choices.includes(id)) return;
    corridorView.selection = {...selection, projectPreview: id};
    renderCorridor({keepScroll: true});
    $(`[data-corridor-action="worksite-preview"][data-corridor-id="${CSS.escape(id)}"]`)?.focus({preventScroll: true});
  } else if (action === "facility-opened" && ["plan", "report"].includes(corridorView.tab) && corridorFacilityScene(id)) {
    const mappedPower = corridorPowerFacilityMapped(id);
    if (corridorView.layer === "opening-impact" || (mappedPower && corridorView.layer === "power")) corridorView.layer = "flow";
    if (mappedPower) corridorView.area = corridorPowerFacilityArea(id);
    focusCorridorFacility(id, true, data.corridorPlot, true);
    selectCorridorPlace({type: "corridor-worksite", id: data.corridorPlot});
  } else if (["facility-plots-all", "facility-current"].includes(action) && corridorView.tab === "network" &&
      corridorView.selection?.type === "corridor-node" && corridorFacilityScene(corridorView.selection.id)) {
    const {type, id, terminalStage} = corridorView.selection;
    const factory = corridorTerminalSites[id]?.factory;
    corridorView.selection = {type, id, ...(factory && terminalStage ? {terminalStage} : {})};
    if (action === "facility-current") corridorView.year = null;
    renderCorridor();
    if (factory && action === "facility-plots-all") frameCorridorFacility(id);
    $("#corridor-facility-heading")?.focus({preventScroll: true});
  } else if (action === "regional-map" && activeCorridorScenario.cooperation?.regionalReview) {
    corridorView.layer = "flow";
    selectCorridorPlace({type: "corridor-node", id}, true);
  } else if (action === "review-joint-opening" && corridorView.tab === "report" && typeof id === "string") {
    const card = document.getElementById("corridor-joint-opening-" + id);
    card?.scrollIntoView({block: "nearest"});
    card?.focus({preventScroll: true});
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
  } else if (action === "preview-booking-fee" && corridorView.tab === "booking") {
    updateCorridorOffer("corridor-fee", id);
  } else if ((action === "booking-review" || action === "feeder-comparison") && corridorView.tab === "booking") {
    await openCorridorPlanner(action === "feeder-comparison" ? "feeder" : "booking", data);
  } else if (action === "feeder-turn-back" && corridorView.tab === "planner" && corridorView.planner?.feederTurnOrigin) {
    closeCorridorFeederTurn();
  } else if (["feeder-overview", "feeder-option"].includes(action) && corridorView.tab === "planner" && corridorView.planner?.feeder) {
    setCorridorFeederOverview(action === "feeder-option" ? id : null);
  } else if (action === "feeder-terms" && corridorView.tab === "planner" && corridorView.planner?.feeder) {
    toggleCorridorFeederTerms();
  } else if (action === "contract-impact") {
    await openCorridorContractImpact(id, Number(data.corridorYear));
  } else if (action === "response-impact") {
    await openCorridorContractImpact(null, Number(data.corridorYear), "response", data.turnDecision === "port-response");
  } else if (action === "investment-impact") {
    await openCorridorContractImpact(id, Number(data.corridorYear), "investment");
  } else if (action === "project-impact") {
    await openCorridorContractImpact(id, Number(data.corridorYear), "project");
  } else if (action === "project-impact-year" && corridorView.tab === "contract-impact") {
    await selectCorridorProjectImpactYear(Number(id));
  } else if (corridorView.tab === "contract-impact" && action === "contract-impact-back") {
    closeCorridorContractImpact();
  } else if (corridorView.tab === "contract-impact" && action === "contract-impact-retry") {
    await calculateCorridorContractImpact(corridorView.contractImpact);
  } else if (corridorView.tab === "contract-impact" && action === "contract-impact-current") {
    if (corridorHasFreightImpactMap(corridorView.contractImpact.kind) && corridorCurrentRoute(id)) {
      Object.assign(corridorView, {tab: "network", layer: "flow"});
    }
    openCurrentCorridorRoute(id);
  } else if (corridorView.tab === "contract-impact" && action === "commission-site") {
    const {kind, group, result} = corridorView.contractImpact;
    const site = corridorProjectImpactKind(kind) && result && activeCorridorScenario.projects[group].node;
    if (site) {
      selectCorridorPlace({type: "corridor-node", id: site}, true);
      $("[data-corridor-action='commission-site']")?.focus({preventScroll: true});
    }
  } else if (corridorView.tab === "contract-impact" && action === "investment-plan") {
    const product = corridorCommissioningPlanProduct(corridorView.contractImpact);
    if (product === null) return;
    closeCorridorContractImpact();
    await openCorridorPlanner("local", {corridorProduct: product});
  } else if (corridorView.tab === "contract-impact" && action === "project-operations-next") {
    if (!corridorProjectOperationsFromImpact(corridorView.contractImpact)) return;
    closeCorridorContractImpact();
    await openCorridorPlanner("project-operations", data);
  } else if (corridorView.tab === "contract-impact" && action === "response-plan") {
    if (corridorView.contractImpact.origin.tab !== "plan") return;
    closeCorridorContractImpact();
    await openCorridorPlanner("orders", data);
  } else if (action === "campaign-results" && activeCorridorScenario.id === mainCorridorScenarioId) {
    if (corridorView.tab === "report") await openCorridorReplay(corridorRun.completedYears, "campaign-results");
    else if (corridorView.tab === "replay") showCorridorCampaignResults();
  } else if (corridorView.layer === "campaign-results" && action === "campaign-results-overview") {
    showCorridorCampaignResults(false);
  } else if (corridorView.layer === "campaign-results" && action === "campaign-result-route") {
    selectCorridorCampaignResultRoute(id);
  } else if (corridorView.layer === "campaign-results" && action === "campaign-result-year") {
    openCorridorCampaignResultYear(Number(id), data.corridorReplayJump);
  } else if (action === "open-replay" && corridorView.tab === "report") {
    await openCorridorReplay(Number(id), data.corridorReplayJump);
  } else if (action === "replay-source" && corridorView.tab === "report" && corridorCanCompareSource(corridorRun)) {
    const marketSource = corridorRun.branch.kind === "market";
    const year = marketSource && id ? Number(id) : corridorRun.branch.year;
    if (await openCorridorReplay(year, false, {marketSource})) await openCorridorReplaySource();
  } else if (action === "replay-source" && corridorView.tab === "replay" && corridorRun.branch?.kind === "market" &&
      corridorCanCompareSource(corridorRun)) {
    stopCorridorReplay();
    await openCorridorReplaySource();
  } else if (action === "replay-markets" && corridorView.tab === "report") {
    await openCorridorMarketReplay();
  } else if (action === "rematch") {
    await openCorridorRematch();
  } else if (action === "rematch-project" && typeof selectCorridorRematchProject === "function") {
    selectCorridorRematchProject(id);
  } else if (action === "rematch-start" && typeof startCorridorRematch === "function") {
    await startCorridorRematch();
  } else if (action === "rematch-regions" && typeof compareCorridorRematchRegions === "function") {
    await compareCorridorRematchRegions();
  } else if (corridorView.tab === "replay" && action === "replay-toggle") {
    toggleCorridorReplay();
  } else if (corridorView.tab === "replay" && action === "replay-year") {
    selectCorridorReplayYear(Number(id), data.corridorReplayJump);
  } else if (corridorView.tab === "replay" && activeCorridorScenario.branchSaves &&
      ["replay-compare", "replay-compare-load", "replay-compare-exit"].includes(action)) {
    await handleCorridorReplayComparison(action, id);
  } else if (corridorView.tab === "replay" && action === "fork-year" && activeCorridorScenario.branchSaves) {
    stopCorridorReplay();
    renderCorridorReplay();
    corridorForkRequest = {run: corridorRun, year: corridorView.year, tab: "replay"};
    showCorridorFork(corridorForkRequest);
  } else if (["order-service-stage", "fork-order-preparation"].includes(action) && activeCorridorScenario.id === mainCorridorScenarioId) {
    handleCorridorOrderService(action, data);
  } else if (action === "order-service-back" && activeCorridorScenario.id === mainCorridorScenarioId) {
    returnCorridorOrderService();
  } else if (["order-review-year", "fork-order-review"].includes(action) && ["report", "replay"].includes(corridorView.tab) &&
      corridorRun && activeCorridorScenario.id === mainCorridorScenarioId) {
    const current = corridorRun.history[corridorVisibleYear() - 1];
    const review = current && corridorOrderReviewsAtReport(current).find(({id, year}) =>
      id === data.corridorMarket && year === Number(data.corridorAwardYear));
    if (!review) return;
    if (action === "fork-order-review") {
      if (!activeCorridorScenario.branchSaves || !review.ours.change) return;
      if (corridorView.tab === "replay") {
        stopCorridorReplay();
        renderCorridorReplay();
      }
      corridorForkRequest = {run: corridorRun, year: review.last, tab: corridorView.tab, review};
      showCorridorFork(corridorForkRequest);
    } else {
      const year = Number(id);
      if (year === current.year || (year !== review.last && !(review.applied && year === review.year))) return;
      if (corridorView.tab === "replay") selectCorridorReplayYear(year, "order-review");
      else {
        Object.assign(corridorView, {year, selection: null, layer: "flow"});
        renderCorridor();
        const heading = $("#corridor-order-review-heading");
        const sample = heading?.closest("details");
        if (sample) {
          sample.open = true;
          sample.closest("[data-contract-report]").open = true;
        }
        focusCorridorInspectorControl(heading);
      }
    }
  } else if (["fork-result-year", "fork-expansion-preparation", "fork-ending-research", "fork-typhoon-preparation"].includes(action) && corridorRun && corridorView.tab === "report" &&
      activeCorridorScenario.id === mainCorridorScenarioId && corridorFinished(corridorRun, activeCorridorScenario) &&
      corridorVisibleYear() === activeCorridorScenario.years) {
    const year = Number(id);
    if (!Number.isInteger(year) || !corridorRun.history[year - 1]) return;
    const request = {run: corridorRun, year, tab: "report"};
    if (action === "fork-expansion-preparation" || action === "fork-typhoon-preparation") {
      const goal = corridorView.goal;
      const scenario = activeCorridorScenario;
      const outcome = corridorOutcome(corridorRun, scenario);
      if (outcome.victory || corridorRun.cash[corridorRun.side] < 0) return;
      const assessment = outcome[goal]?.checks?.find(({met}) => !met);
      if (action === "fork-typhoon-preparation") {
        const storm = goal === "reserve" && corridorTyphoonAssessmentRetry(scenario, corridorRun, assessment);
        if (storm?.year !== year) return;
        request.storm = storm;
      } else {
        const expansion = corridorExpansionRetry(scenario, corridorRun, goal, assessment);
        if (expansion?.year !== year) return;
        request.expansion = expansion;
      }
    } else if (action === "fork-ending-research") {
      const scenario = activeCorridorScenario;
      const outcome = corridorOutcome(corridorRun, scenario);
      const research = corridorEndingResearchRetry(scenario, corridorRun, outcome, corridorView.goal);
      if (research?.year !== year) return;
      request.research = research;
    }
    corridorForkRequest = request;
    showCorridorFork(corridorForkRequest);
  } else if (action === "fork-hazard-protection" && corridorRun && ["report", "replay"].includes(corridorView.tab)) {
    const report = corridorRun.history[Number(id) - 1];
    const retry = report && report.year === corridorVisibleYear() &&
      corridorHazardProtectionRetry(activeCorridorScenario, corridorRun, report);
    if (!retry) return;
    if (corridorView.tab === "replay") {
      stopCorridorReplay();
      renderCorridorReplay();
    }
    corridorForkRequest = {run: corridorRun, ...retry, tab: corridorView.tab};
    showCorridorFork(corridorForkRequest);
  } else if (action === "confirm-fork") {
    const request = corridorForkRequest;
    await createCorridorFork(request, $('[data-corridor-action="confirm-fork"]'),
      (reason) => showCorridorFork(request, reason));
  } else if (corridorView.tab === "replay" && action === "replay-report") {
    corridorView.tab = "report";
    corridorView.selection = null;
    renderCorridor();
    $("#corridor-report-year")?.focus({preventScroll: true});
  } else if (corridorView.goal && corridorView.tab === "strategy" && action === "goal-focus") {
    if (!corridorGoalIds(activeCorridorScenario, corridorRun).includes(id)) return;
    saveCorridorGoalFocus(id);
    renderCorridor({keepScroll: true});
    $(".corridor-goal-choices [aria-pressed='true']")?.focus({preventScroll: true});
    if (matchMedia("(max-width: 650px)").matches) $(".corridor-goal-progress > strong")?.scrollIntoView({block: "nearest"});
  } else if (action === "goal-review-track" && corridorView.tab === "planner" && id === corridorView.planner?.reviewGoal) {
    saveCorridorGoalFocus(id);
    renderCorridor({keepScroll: true});
    $("#corridor-reviewed-goal")?.focus({preventScroll: true});
  } else if (action === "research-deadline" && corridorRun && corridorView.tab === "plan" &&
      activeCorridorScenario.id === mainCorridorScenarioId) {
    if (corridorResearchDeadline(activeCorridorScenario, corridorRun, corridorView.goal)?.id !== id) return;
    corridorView.tab = "strategy";
    corridorView.selection = null;
    renderCorridor();
    focusCorridorTechnology(id);
  } else if (corridorView.goal && corridorView.tab === "strategy" && action === "goal-research") {
    const card = document.getElementById("corridor-technology-" + id);
    if (!card) return;
    card.closest("details").open = true;
    card.focus();
  } else if (corridorView.tab === "planner" && action === "extend-forecast") {
    await extendCorridorForecast();
  } else if (corridorView.tab === "planner" && action === "cash-forecast-ending") {
    openCorridorLongCashForecast();
  } else if (corridorView.tab === "planner" && action === "forecast-retry") {
    const pending = corridorPendingComparison();
    if (!pending?.failed) return;
    const calculation = calculateCorridorComparison(pending);
    renderCorridor({keepScroll: true});
    $("#corridor-forecast-waiting")?.focus({preventScroll: true});
    await calculation;
  } else if (corridorView.tab === "planner" && action === "forecast-worksite") {
    showCorridorForecastWorksite();
  } else if (corridorView.tab === "planner" && action === "expansion-deadline") {
    previewCorridorExpansionDeadline(Number(id));
  } else if (corridorView.tab === "planner" && action === "forecast-year") {
    updateCorridorPlanner("corridor-plan-year", id);
    if (data.corridorForecastJump === "final-service") document.getElementById(
      `corridor-final-service-${data.corridorMarket}-${id}`)?.focus({preventScroll: true});
    if (data.corridorForecastJump === "true") $("#corridor-strategy-year")?.focus();
    if (data.corridorForecastJump === "expansion-check") document.getElementById(`corridor-expansion-check-${id}`)?.focus({preventScroll: true});
    if (data.corridorForecastJump === "closing-trade") focusCorridorInspectorControl($("#corridor-closing-trade-year"));
    if (data.corridorForecastJump === "destinations") focusCorridorInspectorControl($("[data-freight-destinations]"));
    if (data.corridorForecastJump === "path-routes") focusCorridorInspectorControl($("#corridor-path-route-year"));
    if (data.corridorForecastJump === "cash") {
      const ledger = $("#corridor-cash-ledger");
      if (ledger) {
        ledger.open = true;
        focusCorridorInspectorControl(ledger.querySelector("summary"));
      }
    }
  } else if (corridorRun && activeCorridorScenario.marketCycles && (action === "market-cycle" || action === "market-map")) {
    const year = Number(id);
    if (!Number.isInteger(year) || year < 1 || year > activeCorridorScenario.years) return;
    const locating = action === "market-map";
    const orderWindow = data.corridorOrderWindow && corridorOrderWindows(activeCorridorScenario, corridorRun)
      .find(window => window.id === data.corridorOrderWindow && year >= window.first && year <= window.last);
    corridorView.marketYear = year;
    corridorView.tab = "market";
    corridorView.year = null;
    state.open = true;
    if (locating) {
      const {condition} = corridorMarketSchedule(activeCorridorScenario, corridorRun.seed).find(({last}) => year <= last);
      corridorView.area = orderWindow ? orderWindow.focus : condition.focus;
      corridorView.layer = "flow";
    }
    renderCorridor({keepScroll: locating});
    if (locating) focusCorridor();
    const control = data.corridorContractReview ? "#corridor-contract-review"
      : orderWindow ? `[data-corridor-order-window="${CSS.escape(orderWindow.id)}"]`
      : locating ? '[data-corridor-action="market-map"]' : '.corridor-market-dates [aria-pressed="true"]';
    $(control)?.focus({preventScroll: true});
  } else if (action === "apply-planner" && corridorView.tab === "planner") {
    await applyCorridorPlanner(id);
  } else if (action === "combine-closing-plans" && corridorView.tab === "planner") {
    combineCorridorClosingPlans();
  } else if (action === "opening-plan" && corridorRun) {
    focusCorridorOpeningPlan();
  } else if (action === "opening-plan-research" && corridorRun) {
    focusCorridorOpeningPlanResearch(id);
  } else if (action === "cash-review" && corridorView.tab === "planner") {
    await toggleCorridorCashReview();
  } else if (action === "cash-review-choice" && corridorView.tab === "planner") {
    const planner = corridorView.planner;
    const review = planner.cashReview;
    if (planner.type !== "cash" || review?.run !== corridorRun || !review.result?.rows.some(row => row.key === id && id !== "current")) return;
    review.open = false;
    updateCorridorPlanner("corridor-plan-b", id);
  } else if (action === "withdraw-hazard-aid" && corridorRun?.draft.hazardAid) {
    await submitCorridorAction("withdraw-hazard-aid", null, "plan");
  } else if (action === "expansion-back" && corridorView.tab === "planner" && corridorView.planner.expansionOrigin) {
    closeCorridorExpansionPlanner();
  } else if (action === "feeder-operations-back" && corridorView.tab === "planner" && corridorView.planner.feederOrigin) {
    const {feederOrigin} = corridorView.planner;
    cancelCorridorForecast();
    Object.assign(corridorView, {tab: "network", planner: null});
    restoreCorridorTerminalSnapshot(feederOrigin);
    focusCorridorInspectorControl($('[data-terminal-feeder] [data-corridor-id="feeder-operations"]'));
  } else if (action === "orders-back" && corridorView.tab === "planner" && corridorView.planner.orderOrigin) {
    closeCorridorOrderPlanner();
  } else if (action === "transit-response-back" && corridorView.tab === "planner" && corridorView.planner.transitOrigin) {
    closeCorridorTransitPlanner();
  } else if (action === "followup-order" && corridorRun && ["plan", "report"].includes(corridorView.tab)) {
    if (corridorFollowupDue(activeCorridorScenario, corridorRun) !== id) return;
    await submitCorridorAction("order", id, "plan");
    $("#corridor-followup-heading")?.focus({preventScroll: true});
  } else if (action === "local-plan-preset" && corridorView.tab === "planner") {
    const key = corridorView.planner.local?.groups[id]?.[0];
    if (key) updateCorridorPlanner("corridor-plan-b", key);
  } else if (action === "review-builds" && corridorView.tab === "planner") {
    await toggleCorridorBuildReview();
  } else if (action === "review-build-map" && corridorView.tab === "planner") {
    selectCorridorBuildReview(id);
  } else if (action === "local-plan-back" && corridorView.tab === "planner" && corridorView.planner.local) {
    closeCorridorLocalPlanner();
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
  } else if (action === "tab" && corridorView.tab === "planner" &&
      (corridorView.planner?.reviewGoalOrigin?.tab === id || corridorView.planner?.terminalPlanOrigin?.tab === id ||
        corridorView.planner?.powerOrigin?.tab === id)) {
    const {reviewGoalOrigin, terminalPlanOrigin, powerOrigin} = corridorView.planner;
    const fallback = reviewGoalOrigin && (id === "report" ? "#corridor-report-year" : '.corridor-tabs [data-corridor-id="plan"]');
    closeCorridorMapPlanner(reviewGoalOrigin ?? terminalPlanOrigin ?? powerOrigin, fallback);
  } else if (action === "tab" && id === "network" && corridorView.tab === "planner" && corridorView.planner?.sourceOrigin) {
    returnToCorridorTerminalSourcing(corridorView.planner.sourceOrigin);
  } else if (corridorRun && (action === "tab" || action === "result")) {
    if (id === "guide" && !corridorGuideAvailable()) return;
    if (id === "plan" && corridorView.tab === "report" && typeof pendingCorridorPlan === "function") {
      const pending = pendingCorridorPlan();
      if (pending && !await pending) return;
    }
    const latestReport = id === "report" && corridorView.tab !== "report" && corridorView.year === null &&
      activeCorridorScenario.id === mainCorridorScenarioId && corridorRun.completedYears > 0;
    const leavingFirstImpact = id === "plan" && corridorView.layer === "opening-impact" &&
      corridorFirstYearReport(corridorViewedReport());
    const returningToMarketPreparation = corridorView.tab === "planner" && corridorView.planner.type === "market-preparation" &&
      id === corridorView.planner.returnTab;
    const stage = id === "report" && corridorView.year !== null && corridorCapacitySelection(corridorView.layer);
    const returningFromFeeder = stage && activeCorridorScenario.cooperation?.connections &&
      corridorSharedSlotConnection(activeCorridorScenario, stage.id, stage.routeCapacity);
    if (["hazard-risk", "infrastructure"].includes(corridorView.layer)) corridorView.layer = "flow";
    const returningToOffer = id === "booking" && corridorView.tab === "planner" && ["booking", "supply"].includes(corridorView.planner?.type);
    const offerControl = corridorView.planner?.type === "supply"
      ? corridorView.planner.a === "current" ? "#corridor-supply-comparison" : "#corridor-supplier-switch-comparison"
      : corridorView.planner?.feeder ? "#corridor-feeder-comparison" : "#corridor-booking-review";
    const route = id === "network" ? corridorPlannerRouteSelection() : null;
    corridorView.tab = action === "result" ? "report" : id;
    if (action === "result") corridorView.year = activeCorridorScenario.years;
    if (latestReport) Object.assign(corridorView, {year: corridorRun.completedYears, selection: null, routeReview: null, layer: "flow"});
    if (returningFromFeeder) Object.assign(corridorView, {selection: null, layer: "flow"});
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
    if (leavingFirstImpact) focusCorridor();
    if (latestReport) {
      const report = corridorRun.history.at(-1);
      if (corridorFirstYearReport(report)) focusCorridorFirstReceipt(corridorFirstReceiptSite(report));
      const firstResult = $("#corridor-first-result-heading");
      if (firstResult) focusCorridorInspectorControl(firstResult, firstResult.closest("[data-first-build]"));
      else $(".corridor-report-head h2, #corridor-campaign-ending")?.focus({preventScroll: true});
    }
    if (route) $("#corridor-route-heading")?.focus({preventScroll: true});
    if (returningToOffer) $(offerControl)?.focus({preventScroll: true});
    if (returningToMarketPreparation) $("#corridor-market-preparation")?.focus({preventScroll: true});
    if (returningFromFeeder) $("#corridor-report-year")?.focus({preventScroll: true});
    if (id === "guide") $("#corridor-guide-heading")?.focus({preventScroll: true});
    if (id === "power") focusCorridor();
    const yearTwo = id === "plan" && $("#corridor-year-two-heading");
    if (yearTwo) focusCorridorInspectorControl(yearTwo, yearTwo.closest("[data-first-year-handoff]"));
    else if (corridorView.goal && (id === "strategy" || id === "plan" || id === "power")) {
      $('.corridor-tabs button[aria-pressed="true"]')?.focus({preventScroll: true});
    }
  } else if (corridorRun && (corridorActions.includes(action) || (activeCorridorScenario.strategy && corridorLongActions.includes(action))
    || (activeCorridorScenario.cooperation && corridorJointActions.includes(action)))) {
    await submitCorridorAction(action, ["co-invest", "renew-supply"].includes(action) ? corridorJointOffer() : id);
  }
}
