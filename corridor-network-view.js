const corridorRegionalColor = "#e9c779";
const corridorRegionalEdges = new WeakMap();
const corridorRegionalReports = new WeakMap();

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
  const plan = activeCorridorScenario.dispatch[corridorRun.side];
  if (!plan || !forecast) return corridorDispatchSummary(report);
  const preferred = corridorRun.draft.dispatch ?? "auto";
  return `<section class="corridor-dispatch">
    <div class="section-bar"><label for="corridor-dispatch-choice">${tr("本年发运方向", "Dispatch this year")}</label>
      <button class="secondary" type="button" data-corridor-action="open-planner">${tr("对比方案", "Compare plans")}</button></div>
    <select id="corridor-dispatch-choice">${["auto", ...Object.keys(plan.options)].map((id) =>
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
  const choices = Object.entries(dispatch.options).filter(([id, option]) => id !== current &&
    option.routes.some((id) => corridorRouteOpen(scenario, routes[id], year)));
  const alternative = choices.find(([, option]) => !option.routes.includes(row.id)) ?? choices[0];
  return alternative?.[0] ?? (current ? "auto" : null);
}

function corridorRouteYearSummary(row, report, investments) {
  const {flow, year} = report;
  const shipment = flow.shipments[row.cargo];
  const dispatch = corridorRouteDispatchAlternative(row, year);
  const labels = activeCorridorScenario.limits;
  const remaining = Math.min(...row.limits.map((id) => flow.limits[id] - flow.used[id]));
  const full = row.blockers.map((id) => localized(labels[id])).join(tr("、", ", "));
  return `<section class="corridor-route-year" data-corridor-route-year="${year}" aria-label="${tr("本年线路预测", "Current route forecast")}">
    <div class="corridor-summary">
      <div><small>${tr("线路货量", "Route volume")}</small><strong data-route-year-volume>${corridorBatches(row.lots)}</strong></div>
      <div><small title="${tr("本货品交付／订单", "Product deliveries / orders")}">${tr("货品交付", "Orders filled")}</small>
        <strong data-route-year-orders>${format(shipment.delivered)} / ${format(shipment.orders)}</strong></div>
      <div><small>${tr("最小运力余量", "Spare capacity")}</small><strong data-route-year-capacity>${corridorBatches(remaining)}</strong></div>
    </div>
    ${dispatch || investments ? `<div class="inline-actions corridor-route-year-actions">
      ${dispatch ? `<button type="button" class="primary" data-corridor-action="open-planner" data-corridor-id="route"
        data-corridor-option="dispatch/${dispatch}">${tr("对比发运", "Compare dispatch")}</button>` : ""}
      ${investments ? `<button type="button" class="${dispatch ? "secondary" : "primary"}" data-corridor-action="route-investments">
        ${tr("看线路投资", "View investments")}</button>` : ""}
    </div>` : ""}
    ${full ? `<p class="fine" data-route-year-pressure>${tr(`没有剩余运力的环节 · ${full}`, `No spare capacity at ${full}`)}</p>` : ""}
  </section>`;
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
  const running = active ? `<div class="corridor-limit"><span>${localized(scenario.routes[active.route].label)}
    <small>${tr("本年预约预计使用／约定", "This year’s expected use / reserved")}</small></span><strong>${active.used} / ${active.lots}</strong></div>
    ${active.heldNext ? `<p class="fine">${tr(`下一年仍锁定 ${active.heldNext} 点。`, `${active.heldNext} points stay held for next year.`)}</p>` : ""}` : "";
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
  const quote = staged ? report.quote : reason ? {eligible: false, reason}
    : corridorNetworkQuote(scenario, quoteRun, report.projects, report.closing, year, selected);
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
    data-corridor-action="feeder-comparison">${tr("对比预约与扩容", "Compare booking and expansion")}</button>` : "";
  const reviewPrompt = example
    ? `<p class="subhead">${challenge.expansion
      ? tr("第 9 年 · 支线满载。比较预约现有舱位与出资扩容，看看两地接下来的交付、订单和预算。",
        "Year 9 · The feeder is full. Compare booking existing slots with co-funding an expansion.")
      : tr("第 9 年 · 比较普通分配与优先预约，看看下一轮订单怎样分给柔佛和巴淡。",
        "Year 9 · Compare ordinary allocation with priority booking to see how the next orders are split between Johor and Batam.")}</p>` : "";
  return `${heading}${reviewPrompt}${earlyExpansion ? `<div class="inline-actions">${compare}</div>` : ""}${running}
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
        data-corridor-action="booking-review">${tr("推演订单评审", "Preview order review")}</button></div>` : ""}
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
    <div class="inline-actions"><button type="button" class="${staged ? "secondary" : "primary"}"
      data-corridor-action="${staged ? "withdraw" : "request"}" ${!staged && quote.reason ? "disabled" : ""}>
      ${staged ? tr("撤回本年报价", "Withdraw this offer") : tr("提交预约报价", "Submit offer")}</button></div>`;
}
