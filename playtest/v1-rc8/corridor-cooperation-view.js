function corridorJointOptions() {
  const scenario = activeCorridorScenario;
  return Object.entries(scenario.cooperation.projects).filter(([id, project]) =>
    project.partners.includes(corridorRun.side) && corridorJointOfferSupported(scenario, corridorRun, id));
}

function corridorEditableJointOffer(id, project, contribution) {
  const renewal = corridorSupplyRenewal(activeCorridorScenario, corridorRun, id, corridorYear(corridorRun));
  const {shares} = renewal ?? project;
  return {id, contribution: shares.includes(contribution) ? contribution : shares[Math.floor(shares.length / 2)],
    ...(renewal ? {renewal: true} : {})};
}

function selectCorridorJoint(id) {
  const project = corridorJointOptions().find(([key]) => key === id)?.[1];
  if (project) corridorView.jointOffer = corridorEditableJointOffer(id, project);
}

function corridorJointOffer() {
  if (corridorRun.draft.joint) return corridorRun.draft.joint;
  const scenario = activeCorridorScenario;
  const selected = corridorView.jointOffer;
  if (selected) return corridorEditableJointOffer(selected.id, scenario.cooperation.projects[selected.id], selected.contribution);
  const options = corridorJointOptions().map(([id, project]) => corridorEditableJointOffer(id, project));
  return options.find((offer) => offer.renewal) ??
    options.find((offer) => !corridorJointReason(scenario, corridorRun, corridorYear(corridorRun), offer)) ?? options[0] ?? null;
}

function updateCorridorJointOffer(control, value) {
  if (!activeCorridorScenario?.cooperation || !corridorRun || corridorRun.draft.joint || corridorBusy) return;
  if (control === "corridor-joint-project") selectCorridorJoint(value);
  else {
    const offer = corridorJointOffer();
    if (!offer) return;
    const contribution = Number(value);
    const project = activeCorridorScenario.cooperation.projects[offer.id];
    const funding = offer.renewal ? project.qualification.renewal : project;
    if (!funding.shares.includes(contribution)) return;
    corridorView.jointOffer = {...offer, contribution};
  }
  renderCorridor({keepScroll: true});
  document.getElementById(control)?.focus();
}

function corridorQualificationDates(scenario, order) {
  const first = corridorJointOpening(scenario, order);
  const last = corridorQualificationEnd(scenario, order);
  return tr(`第 ${first}–${last} 年`, `Years ${first}–${last}`);
}

function corridorJointStatus(order, year) {
  const scenario = activeCorridorScenario;
  const opens = corridorJointOpening(scenario, order);
  if (scenario.cooperation.projects[order.id].qualification) {
    if (year < opens) return tr(`准备中 · ${corridorYearLabel(opens)}生效`, `Preparations · Starts in ${corridorYearLabel(opens)}`);
    if (corridorJointOperating(scenario, order, year)) {
      const end = corridorYearLabel(corridorQualificationEnd(scenario, order));
      return tr(`协议生效至${end}`, `Agreement in effect through ${end}`);
    }
    return tr("协议到期", "Agreement expired");
  }
  return opens <= year ? tr("已投运", "Operating")
    : tr(`在建 · ${corridorYearLabel(opens)}投运`, `Building · Opens in ${corridorYearLabel(opens)}`);
}

function corridorQualificationBrief(year, renewalOnly = false) {
  const scenario = activeCorridorScenario;
  return corridorJointOptions().filter(([, project]) => project.qualification)
    .map(([id, project]) => {
      const signed = corridorRun.jointProjects.findLast((order) => order.id === id);
      const renewal = corridorSupplyRenewal(scenario, corridorRun, id, year);
      if (renewalOnly && !renewal) return "";
      const overlap = !signed && year >= project.available && corridorQualificationOverlap(scenario, corridorRun.jointProjects, id, year);
      const draft = corridorRun.draft.joint;
      const status = draft?.id === id ? draft.renewal ? tr("已安排续签提案", "Renewal proposal scheduled") : tr("已安排提案", "Proposal scheduled")
        : renewal ? tr("本年为协议最后一年", "Final year of the agreement")
          : signed ? corridorJointStatus(signed, year) : overlap ? tr("该期限已有协议", "Term already contracted") : year < project.available
            ? tr(`${corridorYearLabel(project.available)}起可提案`, `Proposals open in ${corridorYearLabel(project.available)}`)
            : tr("可谈出资与预期回报", "Review funding and projected returns");
      return `<aside class="corridor-regional-notice" data-qualification-project="${id}"${renewal ? ' data-supply-renewal' : ""}>
        <div><small>${status}</small><strong>${localized(project.label)}</strong></div>
        <button class="secondary" type="button" data-corridor-action="open-joint" data-corridor-id="${id}">
          ${renewal && !draft ? tr("查看续签", "Review renewal")
            : renewal && draft.id !== id ? tr("查看已安排提案", "View scheduled proposal")
              : tr("查看供货协议", "View supply agreement")}</button></aside>`;
    }).join("");
}

function corridorQualificationForecast(quote) {
  if (!quote.qualified?.length) return "";
  return `<table class="compare-table corridor-table corridor-qualification-forecast">
    <caption>${tr("预计供货与达标订单", "Projected supply and qualified orders")}</caption>
    <thead><tr><th scope="col">${tr("年份", "Year")}</th><th scope="col">${tr("供货（批）", "Input lots")}</th>
      <th scope="col">${tr("达标／上限", "Qualified / cap")}</th><th scope="col">${tr("溢价（点）", "Premium (pts)")}</th></tr></thead>
    <tbody>${quote.qualified.map(({year, supplied, limit, lots, premium}) => `<tr data-qualification-year="${year}">
      <th scope="row">${corridorYearLabel(year)}</th><td>${format(supplied)}</td><td>${format(lots)}/${format(limit)}</td>
      <td>${format(lots * premium)}</td></tr>`).join("")}</tbody></table>`;
}

function corridorQualificationResult(report) {
  const scenario = activeCorridorScenario;
  const {freight, cooperation} = scenario;
  return Object.entries(report.flow.qualifiedOrders ?? {}).filter(([, {project}]) => cooperation.projects[project].partners.includes(corridorRun.side))
    .map(([product, {project, supplier, limit, lots}]) => {
      const supplied = report.flow.shipments[supplier].delivered;
      const seller = corridorRegionName(freight[supplier].owner);
      const buyer = corridorRegionName(freight[product].owner);
      const paid = report.ledger.filter(({kind, reference}) => kind === "components" && reference === supplier)
        .reduce((sum, {points}) => sum + points, 0);
      const premium = report.ledger.find(({kind, reference}) => kind === "qualified-sales" && reference === product)?.points ?? 0;
      const route = Object.values(report.flow.routes).filter((row) => row.cargo === supplier && row.lots > 0)
        .sort((a, b) => b.lots - a.lots || corridorTie(a.id, b.id))[0];
      const term = report.cooperation.jointProjects.find((order) => order.id === project &&
        corridorJointOperating(scenario, order, report.year));
      const termHeading = term?.renewal && corridorQualificationDates(scenario, term);
      return `<section class="corridor-industry-card corridor-qualification-result" data-qualification-result="${project}">
        <h3>${localized(cooperation.projects[project].label)}</h3>
        ${termHeading ? `<p class="fine" data-renewed-supply-term>${termHeading}</p>` : ""}
        <div class="corridor-limit"><span>${tr(`${seller}部件交付`, `${seller} input deliveries`)}</span><strong>${corridorBatches(supplied)}</strong></div>
        <div class="corridor-limit"><span>${tr(`${buyer}支付的采购款`, `Input payment from ${buyer}`)}</span><strong>${budgetPoints(paid)}</strong></div>
        <div class="corridor-limit"><span>${tr(`${buyer}达标交付／本年上限`, `${buyer} qualified deliveries / cap`)}</span>
          <strong>${format(lots)}/${format(limit)}</strong></div>
        <div class="corridor-limit"><span>${tr("外部市场支付的溢价", "Premium paid by the external market")}</span>
          <strong>${budgetPoints(premium)}</strong></div>
        ${route ? `<button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${route.id}">
          ${tr("在地图查看供货线路", "Locate the supply route")}</button>` : ""}</section>`;
    }).join("");
}

function corridorConnectionForRoute(id, orders, year) {
  const scenario = activeCorridorScenario;
  const connections = scenario.cooperation?.connections;
  if (!connections) return null;
  for (const [project, {limit, routes}] of Object.entries(connections)) {
    if (!routes.includes(id)) continue;
    const opens = corridorConnectionOpening(scenario, orders, project);
    return {project, limit, planned: opens === null || opens > year};
  }
  return null;
}

function corridorSharedSlots({limit, routes}, flow) {
  const directions = routes.map(id => flow.routes[id]);
  const used = flow.used[limit];
  const capacity = flow.limits[limit];
  return {used, capacity, directions, spare: capacity - used,
    booked: corridorTotal(directions, ({reserved}) => reserved),
    other: used - corridorTotal(directions, ({lots}) => lots)};
}

function corridorFreightFees(report, routes, recipient) {
  return corridorTotal(report.ledger, ({kind, to, reference, points}) =>
    kind === "freight" && to === recipient && routes.has(reference) ? points : 0);
}

function corridorFeederGatewayUse(scenario, connection, report) {
  const {limit, owner} = scenario.nodes[connection.gateway];
  const routes = Object.values(report.flow.routes).filter(route => route.limits.includes(limit));
  const cargoes = new Set(connection.routes.map(id => scenario.routes[id].cargo));
  const goods = new Map();
  for (const cargo of cargoes) {
    const lanes = routes.filter(row => row.cargo === cargo);
    goods.set(cargo, {routes: lanes, lots: corridorTotal(lanes, ({lots}) => lots),
      fees: corridorFreightFees(report, new Set(lanes.map(({id}) => id)), owner)});
  }
  return {used: report.flow.used[limit], capacity: report.flow.limits[limit], routes, goods};
}

function corridorSharedSlotConnection(scenario, route, limit) {
  return Object.entries(scenario.cooperation?.connections ?? {}).find(([, link]) =>
    link.limit === limit && link.routes.includes(route));
}

function corridorFeederPauseAccepted(id, report) {
  return report.cooperation?.feederPause?.id === id && report.cooperation.feederPause.accepted;
}

function corridorFeederCanInspect(id, link, report) {
  return report.flow.limits[link.limit] > 0 || corridorFeederPauseAccepted(id, report);
}

const corridorSharedDirectionColor = (index, id) => ["#edbc7e", "#91d1c4"][index] ?? activeCorridorScenario.routes[id].color;

function corridorBookingHistoryMapButton(report) {
  const {booking, year} = report;
  const id = booking?.connection?.id;
  const link = activeCorridorScenario.cooperation?.connections?.[id];
  if (!link || year > corridorRun.completedYears || !corridorFeederCanInspect(id, link, report)) return "";
  return `<button class="secondary corridor-booking-history-map" type="button" id="corridor-booking-slots-map"
    data-corridor-action="inspect-feeder" data-corridor-id="${id}" data-corridor-route="${booking.route}"
    data-corridor-origin="booking-history">${tr("在地图查看舱位", "Inspect slots on map")}</button>`;
}

function corridorSharedSlotMeter({directions, capacity, spare, other}) {
  if (!capacity) return "";
  const segments = directions.flatMap(({id, lots, reserved}, index) => {
    const color = corridorSharedDirectionColor(index, id);
    return [[lots - reserved, color, "ordinary"], [reserved, color, "booked"]];
  });
  segments.push([other, "#b4c5bb", "other"], [spare, "#335456", "spare"]);
  return `<div class="corridor-stage-meter" aria-hidden="true">${segments.filter(([lots]) => lots > 0)
    .map(([lots, color, kind]) => `<i data-slot-kind="${kind}" style="--part:${lots};--meter-color:${color}"></i>`).join("")}</div>`;
}

function corridorFeederHistoryDock(connection, report) {
  const {used, capacity, booked, spare} = corridorSharedSlots(connection, report.flow);
  const year = corridorYearLabel(report.year);
  const slots = `${format(used)} / ${format(capacity)}`;
  const metric = (label, value) => `<div class="dock-stat"><span>${label}</span><strong>${value}</strong></div>`;
  const {bookingHistoryOrigin, terminalOrigin} = corridorView.selection ?? {};
  const back = bookingHistoryOrigin ? 'data-corridor-action="booking-history-back"'
    : terminalOrigin ? 'data-corridor-action="terminal-back"' : 'data-corridor-action="tab" data-corridor-id="report"';
  const backLabel = bookingHistoryOrigin?.tab === "replay" ? tr("返回回放", "Back to replay")
    : terminalOrigin ? tr("返回港区", "Back to terminal") : tr("返回战报", "Back to report");
  return `${corridorDockOverview(year, slots + tr(" 批舱位", " slots"), {review:"feeder"})}
    <div class="dock-turn" id="corridor-turn-description"><strong>${year} · ${tr("舱位结算", "Slot settlement")}</strong></div>
    <div class="dock-metrics" id="corridor-turn-metrics" style="--corridor-metrics:3">
      ${metric(tr("已用／上限", "Used / limit"), slots)}
      ${metric(tr("预约已用", "Booked slots used"), corridorBatches(booked))}
      ${metric(tr("可用余量", "Spare capacity"), corridorBatches(spare))}
    </div>
    <button class="primary advance-button" type="button" ${back}>${backLabel}</button>`;
}

function corridorFeederMapPath(scenario, connection, id) {
  const link = scenario.cooperation.connections[connection];
  if (!link.routes.includes(id)) return null;
  const {lines} = corridorRouteCapacityLocation(scenario, scenario.routes[id], link.limit);
  return lines.length ? lines.flat() : null;
}

function corridorConnectionStatus(id, report) {
  const opens = corridorConnectionOpening(activeCorridorScenario, report.cooperation.jointProjects, id);
  if (opens === null) return tr("待签约", "Awaiting agreement");
  if (corridorFeederPauseAccepted(id, report)) {
    return report.year > corridorRun.completedYears ? tr("预计本年停航", "Pause expected this year") : tr("本年已停航", "Paused this year");
  }
  const previous = corridorRun.history[report.year - 2]?.cooperation.feederPause;
  if (previous?.id === id && previous.accepted) return report.year > corridorRun.completedYears
    ? tr("预计本年复航", "Service expected to resume") : tr("本年已复航", "Service resumed this year");
  if (opens <= report.year) return opens > corridorRun.completedYears
    ? tr("预计本年开通", "Expected to open this year") : tr("已开通", "Operating");
  return corridorRun.jointProjects.some((order) => order.id === id)
    ? tr(`在建 · ${corridorYearLabel(opens)}开通`, `Building · Opens in ${corridorYearLabel(opens)}`)
    : tr(`预计 ${corridorYearLabel(opens)}开通`, `Expected to open in ${corridorYearLabel(opens)}`);
}

function corridorFeederPauseButton(id, year) {
  if (year !== corridorYear(corridorRun)) return "";
  const reason = corridorFeederPauseReason(activeCorridorScenario, corridorRun, id);
  if (reason === "feeder-pause-booked") return `<p class="fine" data-feeder-protected>${corridorReasonText(reason)}</p>`;
  if (reason) return "";
  const staged = corridorRun.draft.feederPause?.id === id;
  const option = staged ? "withdraw-feeder-pause" : `pause-feeder/${id}/0`;
  return `<button class="secondary" type="button" data-corridor-action="open-planner" data-corridor-id="feeder-operations"
    data-corridor-option="${option}">${staged ? tr("复核停航报价", "Review pause offer") : tr("比较支线运营", "Compare feeder operations")}</button>`;
}

function corridorFeederPauseSummary(report, id) {
  const pause = report.cooperation.feederPause;
  if (pause?.id !== id) return "";
  const {proposer, partner, paid, accepted, reason} = pause;
  const projected = report.year > corridorRun.completedYears;
  const payer = corridorRegionName(proposer);
  const receiver = corridorRegionName(partner);
  const charge = budgetPoints(paid);
  const decided = projected ? tr("待结算。", "Pending settlement.") : "";
  const next = report.year < activeCorridorScenario.years ? tr("次年恢复开航。", "Service resumes next year.") : "";
  const text = accepted ? tr(`${payer}向${receiver}补偿 ${charge}。`, `${payer} pays ${receiver} ${charge}.`)
    : `${corridorReasonText(reason)} ${tr("继续开航，补偿为 0 点。", "Service continues with zero compensation.")}`;
  return `<p class="fine" data-feeder-pause="${accepted ? "accepted" : "declined"}">${decided}${text} ${accepted ? next : ""}</p>`;
}

function corridorConnectionNotice(report) {
  const {cooperation, agreements, routes, freight} = activeCorridorScenario;
  const {side, completedYears} = corridorRun;
  const year = corridorYear(corridorRun);
  const settled = report.year <= completedYears;
  return Object.entries(cooperation.connections).filter(([id]) => cooperation.projects[id].partners.includes(side))
    .map(([id, {limit, routes: routeIds}]) => {
      const capacity = report.flow.limits[limit];
      const use = `${format(report.flow.used[limit])}/${format(capacity)}`;
      const load = settled ? tr(`已占用 ${use} 批共用舱位`, `${use} shared slots used`)
        : tr(`预计占用 ${use} 批共用舱位`, `${use} shared slots expected to be used`);
      const route = Object.values(agreements).find((offer) => offer.connection === id && offer.buyer === side)?.route;
      const paused = corridorFeederPauseAccepted(id, report);
      const canBook = (capacity > 0 || paused) && route && corridorPriorityOffer(route, year);
      const response = (route && report.dispatch?.cargo === routes[route].cargo) || report.ordered.some(({owner}) => owner === side);
      const results = settled && capacity > 0 && response ? `<dl class="corridor-feeder-results"
        aria-label="${tr("两地交付与预算", "Deliveries and budgets for both regions")}">${routeIds.map((route) => {
          const {cargo} = routes[route];
          const {owner} = freight[cargo];
          const {delivered, orders} = report.flow.shipments[cargo];
          const lots = `${format(delivered)}/${format(orders)}`;
          return `<div data-feeder-result="${owner}"><dt>${corridorRegionName(owner)}</dt><dd>
            ${tr(`交付 ${lots} 批`, `${lots} lots delivered`)}
            <small>${tr("预算", "Budget")} ${format(report.opening[owner])} → ${budgetPoints(report.closing[owner])}</small></dd></div>`;
        }).join("")}</dl>` : "";
      return `<aside class="corridor-regional-notice" data-corridor-connection="${id}">
        <div><small>${corridorConnectionStatus(id, report)}</small><strong>${localized(cooperation.projects[id].label)}</strong>
          ${capacity > 0 ? `<p>${load}</p>` : ""}${settled ? "" : corridorFeederPauseSummary(report, id)}</div>
        <div class="corridor-connection-actions">
          <button class="secondary" type="button" data-corridor-action="open-joint" data-corridor-id="${id}">
            ${tr("查看支线", "View feeder")}</button>
          ${capacity > 0 || paused ? `<button class="secondary" type="button" data-corridor-action="inspect-feeder" data-corridor-id="${id}">
            ${tr("查看舱位分配", "Inspect slot use")}</button>` : ""}
          ${canBook ? `<button class="secondary" type="button" data-corridor-action="route-booking" data-corridor-id="${route}">
            ${tr("预约次年舱位", "Book next year’s slots")}</button>` : ""}
          ${corridorFeederPauseButton(id, report.year)}
        </div>${results}
      </aside>`;
    }).join("");
}

function corridorFeederPackageDraft(report) {
  const {cooperation, agreements} = activeCorridorScenario;
  const {joint, booking} = corridorRun.draft;
  const agreement = agreements?.[booking?.id];
  const connection = cooperation?.connections?.[agreement?.connection];
  if (!connection?.expansion || connection.expansion !== joint?.id) return "";
  const expansion = report.cooperation.accepted?.id === joint.id;
  const accepted = report.request?.accepted;
  const payer = corridorRegionName(agreement.buyer);
  const hold = report.nextReservation?.held;
  return `<section class="corridor-explanation" aria-labelledby="corridor-feeder-package-draft">
    <h3 id="corridor-feeder-package-draft" tabindex="-1">${tr("本年已排定扩容与预约", "Expansion and booking queued")}</h3>
    <div class="corridor-limit"><span>${tr("共建扩容", "Joint expansion")}</span><strong>${expansion
      ? tr(`预计出资 ${budgetPoints(joint.contribution)}`, `Your expected funding ${budgetPoints(joint.contribution)}`)
      : corridorReasonText(report.cooperation.quote?.reason)}</strong></div>
    <div class="corridor-limit"><span>${tr("优先预约", "Priority booking")}</span><strong>${accepted
      ? tr(`${payer}预计锁款 ${budgetPoints(hold)}`, `${payer} expected to hold ${budgetPoints(hold)}`)
      : corridorReasonText(report.request?.reason)}</strong></div>
    <div class="inline-actions">
      <button class="secondary" type="button" data-corridor-action="withdraw-co-invest">${tr("撤回扩容", "Withdraw expansion")}</button>
      <button class="secondary" type="button" data-corridor-action="withdraw">${tr("撤回预约", "Withdraw booking")}</button></div>
  </section>`;
}

function corridorFeederChallengeBrief(report) {
  const {side, history} = corridorRun;
  const challenge = corridorChallengeForRun(corridorRun);
  const goal = challenge?.feederGoal;
  if (!goal || report.year < challenge.year || report.year > goal.last) return "";
  const deliveries = report.year >= goal.year ? history[goal.year - 1]?.flow.shipments[side].delivered : undefined;
  const funds = report.year === goal.last ? history[goal.last - 1]?.closing[side] : undefined;
  const status = funds === undefined ? "pending" : deliveries >= goal.deliveries && funds >= goal.funds ? "met" : "missed";
  const title = status === "met" ? tr("支线挑战目标达成", "Feeder challenge targets met")
    : status === "missed" ? tr("支线挑战目标未达成", "Feeder challenge targets missed") : tr("支线挑战目标", "Feeder challenge targets");
  const metric = (value, target) => value === undefined ? format(target) : `${format(value)} / ${format(target)}`;
  return `<section class="corridor-contract-panel" data-feeder-challenge-status="${status}"><h3>${title}</h3>
    <div class="corridor-limit"><span>${tr(`${corridorYearLabel(goal.year)}交付（批）`, `${corridorYearLabel(goal.year)} deliveries (lots)`)}</span>
      <strong>${metric(deliveries, goal.deliveries)}</strong></div>
    <div class="corridor-limit"><span>${tr(`${corridorYearLabel(goal.last)}期末资金（点）`, `${corridorYearLabel(goal.last)} closing funds (pts)`)}</span>
      <strong>${metric(funds, goal.funds)}</strong></div></section>`;
}

function corridorConnectionExpansion(id, limit, year) {
  const scenario = activeCorridorScenario;
  const project = scenario.cooperation.projects[id];
  if (!project?.partners.includes(corridorRun.side)) return "";
  const order = corridorRun.jointProjects.find((entry) => entry.id === id);
  const reason = corridorJointReason(scenario, corridorRun, year, {id, contribution: project.shares[0]});
  const status = order ? corridorJointStatus(order, year)
    : reason ? corridorReasonText(reason) : tr("本年可提出扩容", "Expansion offer available");
  return `<div class="corridor-limit" data-connection-expansion="${id}">
    <span>${localized(project.label)} · +${corridorBatches(project.gains[limit])}<small>${status}</small></span>
    ${!corridorRun.draft.joint && (!reason || order) ? `<button class="secondary" type="button"
      data-corridor-action="open-joint" data-corridor-id="${id}">${order ? tr("查看协议", "View deal") : tr("查看扩容报价", "View expansion offer")}</button>` : ""}
  </div>`;
}

function corridorConnectionPanel(id, report, offerId) {
  const scenario = activeCorridorScenario;
  const connection = scenario.cooperation.connections?.[id];
  if (!connection) return "";
  const {limit, expansion} = connection;
  const slots = corridorSharedSlots(connection, report.flow);
  return `<section class="corridor-connection-routes" data-connection-status="${id}">
    <div class="corridor-limit"><span>${tr("双向共用舱位", "Shared slots in both directions")}</span>
      <strong>${format(slots.used)} / ${format(slots.capacity)}</strong></div>
    ${corridorSharedSlotMeter(slots)}
    <div class="inline-actions">${slots.directions.map(({id: route, lots, reserved}) => `<button class="secondary" type="button"
      data-corridor-action="locate-route" data-corridor-id="${route}">${localized(scenario.routes[route].label)}
      · ${corridorBatches(lots)}${reserved ? ` · ${tr(`预约 ${format(reserved)} 批`, `${format(reserved)} booked`)}` : ""}</button>`).join("")}</div>
    ${expansion && expansion !== offerId ? corridorConnectionExpansion(expansion, limit, report.year) : ""}
    ${corridorFeederPauseSummary(report, id)}${corridorFeederPauseButton(id, report.year)}
  </section>`;
}

function corridorJointNode(id, report) {
  const links = corridorJointOptions().filter(([, project]) => project.node === id);
  if (!links.length) return "";
  return `<section class="corridor-joint-node"><h3>${tr("此处可共建", "Joint projects here")}</h3>
    ${links.map(([key, project]) => {
      const order = report.cooperation.jointProjects.find((entry) => entry.id === key);
      return `<button type="button" class="secondary" data-corridor-action="open-joint" data-corridor-id="${key}">${localized(project.label)}
        ${order ? " · " + corridorJointStatus(order, report.year) : ""}</button>`;
    }).join("")}</section>`;
}

function corridorCooperationPanel(report) {
  const regional = Boolean(activeCorridorScenario.cooperation.regionalReview);
  const offers = activeCorridorScenario.cooperation.regionalOffers;
  const track = activeCorridorScenario.cooperation.trackRecord;
  const modes = {...(offers ? {offers: ["邀约", "Offers"]} : {}), projects: ["共建项目", "Joint projects"], bookings: ["运力预约", "Capacity bookings"],
    ...(regional ? {regional: ["地区动向", "Regional activity"]} : {}), ...(track ? {record: ["履约记录", "Track record"]} : {})};
  const mode = corridorView.cooperationMode;
  const buttons = Object.entries(modes).map(([id, label]) => `<button type="button" class="secondary" data-corridor-action="cooperation-mode"
    data-corridor-id="${id}" aria-pressed="${mode === id}">${localized(label)}</button>`).join("");
  return `<div class="corridor-cooperation-modes${track ? " corridor-cooperation-track" : offers ? " corridor-cooperation-offers"
    : regional ? " corridor-cooperation-regional" : ""}" role="group"
    aria-label="${tr("合作方式", "Cooperation options")}">${buttons}</div>${mode === "regional" ? corridorRegionalPanel(report)
    : mode === "offers" ? corridorInvitationPanel(report) : mode === "bookings" ? corridorBookingPanel(report)
    : mode === "record" ? corridorTrackRecordPanel(report) : corridorJointPanel(report)}`;
}

function corridorRegionalNotice(report) {
  const {initiative, effects} = report.cooperation;
  const thirdPartyOpening = effects.find(({id, opened}) => opened && !activeCorridorScenario.cooperation.projects[id].partners.includes(corridorRun.side));
  if (!initiative && !thirdPartyOpening) return "";
  const project = activeCorridorScenario.cooperation.projects[initiative?.order.id ?? thirdPartyOpening.id];
  const name = localized(project.label);
  const projected = report.year > corridorRun.completedYears;
  const heading = initiative ? projected ? tr("地区预计签约", "Regional agreement expected") : tr("地区已签约", "Regional agreement signed")
    : projected ? tr("地区项目预计投运", "Regional project opening expected") : tr("地区项目已投运", "Regional project opened");
  const effect = (initiative?.operating ?? thirdPartyOpening.operating)[corridorRun.side];
  const local = effect ? (initiative ? tr(`投运后 ${initiative.last - initiative.first + 1} 年，本地预计净收入变化 ${corridorSigned(effect)}。`,
    `Your projected net income changes by ${corridorSigned(effect)} over ${initiative.last - initiative.first + 1} operating years.`)
    : tr(`本年本地净收入变化 ${corridorSigned(effect)}。`, `Your net income changes by ${corridorSigned(effect)} this year.`)) : "";
  return `<aside class="corridor-regional-notice">
    <div><small>${heading}</small><strong>${name}</strong>${local ? `<p>${local}</p>` : ""}</div>
    <button type="button" class="secondary" data-corridor-action="cooperation-mode" data-corridor-id="regional">${tr("地区动向", "Regional activity")}</button>
  </aside>`;
}

function corridorRegionalCard(initiative, report, forecast = false) {
  const {order, first, last, net, operating, deliveries, routes} = initiative;
  const project = activeCorridorScenario.cooperation.projects[order.id];
  const title = forecast ? tr("本年预计签约", "Expected to sign this year") : `${corridorYearLabel(order.year)} · ${corridorJointStatus(order, corridorRun.completedYears)}`;
  const result = report.cooperation.effects.find(({id}) => id === order.id);
  const local = operating[corridorRun.side];
  const parties = project.partners.map(corridorRegionName).join(tr("与", " and "));
  const changes = Object.entries(routes).filter(([, value]) => value)
    .sort(([a, x], [b, y]) => Math.abs(y) - Math.abs(x) || corridorTie(a, b));
  const definitions = corridorRoutes(activeCorridorScenario);
  return `<article class="corridor-joint-card corridor-regional-card" data-regional-project="${order.id}">
    <div class="section-bar"><strong>${localized(project.label)}</strong><span>${title}</span></div>
    <p>${parties} · ${tr(`${corridorYearLabel(first)}投运`, `Opens in ${corridorYearLabel(first)}`)}</p>
    ${initiative.recordPoints ? `<p class="fine">${tr(`两地的履约记录为地区评审加 ${format(initiative.recordPoints)} 分。`,
      `Their shared track record adds ${format(initiative.recordPoints)} to the regional review score.`)}</p>` : ""}
    ${local ? `<p class="fine corridor-regional-local">${tr(`同一预测中，本地净收入变化 ${corridorSigned(local)}。`,
      `Your projected net income changes by ${corridorSigned(local)} over the same period.`)}</p>` : ""}
    ${result ? `<p>${report.year > corridorRun.completedYears
      ? tr(`本年预计交付变化 ${signedIndex(result.deliveries)} 批，本地净收入变化 ${corridorSigned(result.operating[corridorRun.side])}。`,
        `This year’s forecast changes deliveries by ${signedIndex(result.deliveries)} lots and your net income by ${corridorSigned(result.operating[corridorRun.side])}.`)
      : tr(`${corridorYearLabel(report.year)}实际交付变化 ${signedIndex(result.deliveries)} 批，本地净收入变化 ${corridorSigned(result.operating[corridorRun.side])}。`,
        `In ${corridorYearLabel(report.year)}, deliveries changed by ${signedIndex(result.deliveries)} lots and your net income by ${corridorSigned(result.operating[corridorRun.side])}.`)}</p>` : ""}
    <button type="button" class="secondary" data-corridor-action="regional-map" data-corridor-id="${project.node}">${tr("在地图查看", "View on map")}</button>
    <details class="corridor-details"><summary>${tr("查看出资和货流预测", "See funding and freight forecast")}</summary>
      <p class="fine">${Object.entries(order.contributions).map(([id, value]) => `${corridorRegionName(id)} ${budgetPoints(value)}`).join(" · ")}</p>
      <p class="fine">${tr(`签约时预测投运后 ${last - first + 1} 年，净收益已扣出资和维护。`,
        `The forecast at signing covers ${last - first + 1} operating years. Net returns include funding and upkeep.`)}</p>
      ${corridorJointFigures(net, deliveries)}
      ${changes.length ? `<h3>${tr("预计路线货量变化", "Projected route changes")}</h3>
        <div class="corridor-regional-routes">${changes.map(([id, value]) => `<button type="button" class="corridor-limit"
          data-corridor-action="locate-route" data-corridor-id="${id}"><span>${localized(definitions[id].label)}</span>
          <strong>${signedIndex(value)} ${tr("批", "lots")}</strong></button>`).join("")}</div>` : ""}
      ${corridorJointExternalEffects(project, operating)}
    </details>
  </article>`;
}

function corridorRegionalPanel(report) {
  const {first, interval} = activeCorridorScenario.cooperation.regionalReview;
  const forecast = report.year > corridorRun.completedYears ? report.cooperation.initiative : null;
  const history = corridorRun.history.flatMap(({cooperation}) => cooperation.initiative ? [cooperation.initiative] : []).reverse();
  const waiting = corridorRegionalReviewYear(activeCorridorScenario, report.year) && report.year > corridorRun.completedYears
    ? tr("本轮没有满足出资和双方回本条件的项目。", "No project meets the funding and cost recovery conditions this year.")
    : !history.length ? tr("尚无地区共建签约。", "No regional agreements have been signed yet.") : "";
  return `<section class="corridor-regional-panel"><h2>${tr("地区动向", "Regional activity")}</h2>
    ${forecast ? corridorRegionalCard(forecast, report, true) : waiting ? `<p class="fine">${waiting}</p>` : ""}
    ${history.length ? `<h3>${tr("已签约项目", "Agreements signed")}</h3>${history.map((item) => corridorRegionalCard(item, report)).join("")}` : ""}
    <details class="corridor-details"><summary>${tr("地区如何达成共建", "How regions agree to build")}</summary>
      <p>${tr(`从第 ${first} 年起每 ${interval} 年评审一次。其他地区有足够预算、双方均预计能回本时，可以共建。`,
        `Every ${interval} years from Year ${first}, other regions can agree to build if both sides can fund their share and expect to recover costs.`)}</p></details>
  </section>`;
}

function corridorJointPanel(report) {
  const scenario = activeCorridorScenario;
  const offer = corridorJointOffer();
  if (!offer) return `<p>${tr("本地区暂无可共建项目。", "There are no joint projects for this region.")}</p>`;
  const project = scenario.cooperation.projects[offer.id];
  const signed = corridorRun.jointProjects.findLast((order) => order.id === offer.id);
  const renewal = offer.renewal;
  const funding = renewal ? project.qualification.renewal : project;
  const staged = Boolean(corridorRun.draft.joint);
  const finished = corridorFinished(corridorRun, scenario);
  const partner = project.partners.find((side) => side !== corridorRun.side);
  const gains = Object.entries(project.gains).map(([id, amount]) => `${localized(scenario.limits[id])} +${format(amount)}`);
  const closing = report.cooperation.beforeFunding;
  const operating = report.operations ? {...corridorRun, research: report.operations.research,
    ...(scenario.cooperation.regionalOffers ? {activePolicy: report.operations.policy} : {})} : corridorRun;
  const projection = corridorObserveDeliveries(scenario, operating, report.year, report.flow);
  const quote = !finished && (!signed || renewal) ? report.cooperation.quote ?? corridorJointQuote(scenario, projection, report.projects,
    closing, report.year, offer, corridorAgreementRemainder(corridorRun.reservation), report.cooperation.rival, corridorRun) : null;
  const isOpen = quote?.order;
  const qualification = project.qualification;
  const alternate = qualification && isOpen && !staged && corridorJointOptions().filter(([id, candidate]) =>
    id !== offer.id && candidate.qualification?.product === qualification.product)
    .map(([id, candidate]) => corridorEditableJointOffer(id, candidate))
    .find((candidate) => !corridorJointReason(scenario, corridorRun, report.year, candidate));
  const expansion = qualification?.supplierExpansion;
  return `<h2>${tr("跨地区共建", "Joint investment")}</h2>
    <div class="comparison-selects corridor-joint-controls">
      <label>${tr("共建项目", "Joint project")}<select id="corridor-joint-project" ${staged ? "disabled" : ""}>
        ${corridorJointOptions().map(([id, entry]) => `<option value="${id}" ${offer.id === id ? "selected" : ""}>${localized(entry.label)}</option>`).join("")}</select></label>
    </div>
    <article class="corridor-joint-card">
      <div class="section-bar"><strong>${localized(project.label)}</strong><span>${corridorRegionName(partner)}</span></div>
      <p>${localized(project.detail)} ${corridorSourceLink(project.source, tr("背景", "Context"))}</p>
      ${expansion ? `<p class="fine" data-qualified-supplier-expansion>${tr(`以下任一工程投运后，年度认证上限增加 ${corridorBatches(expansion.extraLots)}。`,
        `Either of these completed projects raises the annual qualification cap by ${corridorBatches(expansion.extraLots)}.`)}
        ${expansion.projects.map((id) => localized(scenario.projects[id].label)).join(" · ")}</p>` : ""}
      ${corridorConnectionPanel(project.requires ?? offer.id, report, offer.id)}
      ${gains.length ? `<p class="fine">${gains.join(" · ")}</p>` : ""}
      <p class="fine">${renewal ? tr(`本年续签共需 ${budgetPoints(funding.capital)}。现有协议本年到期，续签从明年生效，延续 ${project.qualification.term} 年。`,
        `Renewal costs ${budgetPoints(funding.capital)} in total. The current term ends this year. A renewal starts next year and runs for ${project.qualification.term} years.`)
        : project.qualification ? tr(`总出资 ${budgetPoints(project.capital)}。准备 ${project.years} 年，协议有效 ${project.qualification.term} 年，有效期内双方每年支出 ${budgetPoints(project.upkeep[corridorRun.side])}／${budgetPoints(project.upkeep[partner])}。`,
        `Total funding ${budgetPoints(project.capital)}. After ${project.years} year of preparation, the agreement runs for ${project.qualification.term} years. Annual costs are ${budgetPoints(project.upkeep[corridorRun.side])} for you and ${budgetPoints(project.upkeep[partner])} for your partner.`)
        : tr(`总出资 ${budgetPoints(project.capital)}，工期 ${project.years} 年。投运后各方每年维护 ${budgetPoints(project.upkeep[corridorRun.side])}／${budgetPoints(project.upkeep[partner])}。`,
          `Total funding ${budgetPoints(project.capital)}. Construction takes ${project.years} years. Your annual upkeep is ${budgetPoints(project.upkeep[corridorRun.side])}, and the partner pays ${budgetPoints(project.upkeep[partner])} once open.`)}</p>
      ${signed ? `<p><strong>${corridorJointStatus(signed, report.year)}</strong> · ${tr("你的出资", "Your contribution")} ${budgetPoints(signed.contributions[corridorRun.side])}</p>` : ""}
      ${signed && !renewal ? "" : !isOpen ? `<p class="development-notice" role="status">${finished ? tr("本局已结束。", "Campaign complete.")
          : quote?.reason === "locked" ? tr(`${corridorYearLabel(project.available)}可提案。`, `Proposals open in ${corridorYearLabel(project.available)}.`) : corridorReasonText(quote?.reason)}</p>`
        : `<div class="comparison-selects corridor-joint-controls"><label>${tr("你的出资", "Your contribution")}
            <select id="corridor-joint-share" ${staged ? "disabled" : ""}>
              ${funding.shares.map((amount) => `<option value="${amount}" ${offer.contribution === amount ? "selected" : ""}>${budgetPoints(amount)}</option>`).join("")}
            </select></label></div>
          <p class="fine">${tr(`${corridorRegionName(partner)}出资 ${budgetPoints(quote.order.contributions[partner])}。预计 ${corridorYearLabel(quote.first)}投运。`,
            `${corridorRegionName(partner)} contributes ${budgetPoints(quote.order.contributions[partner])}. Expected to open in ${corridorYearLabel(quote.first)}.`)}</p>
          ${corridorJointFigures(quote.net, quote.deliveries)}
          ${corridorQualificationForecast(quote)}
          ${project.qualification && !staged ? `<button type="button" class="secondary" id="corridor-supply-comparison"
            data-corridor-action="open-planner" data-corridor-id="supply" data-corridor-option="joint/${offer.id}/${offer.contribution}">
            ${renewal ? tr("对照续签与到期", "Compare renewal and expiry") : tr("对照签约与当前计划", "Compare with current plan")}</button>` : ""}
          ${alternate ? `<button type="button" class="secondary" id="corridor-supplier-switch-comparison"
            data-corridor-action="open-planner" data-corridor-id="supply" data-corridor-option="joint/${alternate.id}/${alternate.contribution}"
            data-corridor-compare-option="joint/${offer.id}/${offer.contribution}">${tr("比较另一家供应商", "Compare another supplier")}</button>` : ""}
          ${quote.record ? corridorTrackRecordComparison(quote.record, quote.net[partner], quote.reason) : ""}
          ${corridorJointExternalEffects(project, quote.operating)}
          <p class="fine">${renewal ? tr("模拟续签和到期两案至新一期末。净收益包含续签出资、维护及后续订单评审的影响。",
            "Simulates renewal and expiry through the end of the new term. Net returns include funding, upkeep and subsequent order reviews.")
            : tr(`比较投运后 ${quote.last - quote.first + 1} 年。净收益已扣出资和维护。沿用已知订单、工程及航线。`,
            `Compares the first ${quote.last - quote.first + 1} operating years at known orders, projects and routes. Net return includes funding and upkeep.`)}</p>
          <p role="status" class="${quote.reason ? "development-notice" : "fine"}">${quote.reason ? corridorReasonText(quote.reason) :
            tr("对方预计同意。实际签约和出资在本年结算确认。", "The partner is expected to accept. Settlement confirms funding and acceptance.")}</p>
          <button type="button" class="${staged ? "secondary" : "primary"}" data-corridor-action="${staged ? "withdraw-co-invest" : corridorJointProposalType(offer)}"
            ${!staged && quote.reason ? "disabled" : ""}>${staged ? tr("撤回本年提案", "Withdraw proposal")
              : renewal ? tr("提交续签提案", "Propose renewal") : tr("提交共建提案", "Propose joint investment")}</button>`}
    </article>
    ${corridorJointSummary(report, false)}`;
}

function corridorJointFigures(points, deliveries) {
  return `<dl class="corridor-joint-figures">
    ${Object.entries(points).map(([side, amount]) => `<div><dt>${corridorRegionName(side)}</dt><dd>${corridorSigned(amount)}</dd></div>`).join("")}
    <div><dt>${tr("成品交付变化", "Delivery change")}</dt><dd>${deliveries > 0 ? "+" : ""}${corridorBatches(deliveries)}</dd></div>
  </dl>`;
}

function corridorJointExternalEffects(project, points) {
  const changes = Object.entries(points).filter(([side, amount]) => !project.partners.includes(side) && amount !== 0);
  return changes.length ? `<details class="corridor-details"><summary>${tr("其他地区收益变化", "Balance changes in other regions")}</summary>
    <ul>${changes.map(([side, amount]) => `<li>${corridorRegionName(side)} · ${corridorSigned(amount)}</li>`).join("")}</ul></details>` : "";
}

function corridorJointGoalTotals(returns) {
  return returns.length ? `<details class="corridor-details"><summary>${tr("共建累计回报", "Cumulative joint returns")}</summary>
    ${returns.map((result) => `<p>${localized(activeCorridorScenario.cooperation.projects[result.id].label)}
      · ${result.recovered ? tr("双方已回本", "Both regions recovered costs") : tr("回本进度", "Cost recovery in progress")}</p>
      ${corridorJointFigures(result.net, result.deliveries)}`).join("")}</details>` : "";
}

function corridorJointOpeningOrders(report) {
  if (!report.cooperation) return [];
  const scenario = activeCorridorScenario;
  return report.cooperation.jointProjects.filter(order =>
    scenario.cooperation.projects[order.id].partners.includes(corridorRun.side) &&
    corridorJointOpening(scenario, order) === report.year &&
    report.cooperation.effects.some(({id, opened}) => opened && id === order.id));
}

function corridorJointResultCard(report, order, opening = false) {
  const scenario = activeCorridorScenario;
  const project = scenario.cooperation.projects[order.id];
  const effect = corridorJointOperating(scenario, order, report.year) ? report.cooperation.effects.find(({id}) => id === order.id) : null;
  const capacities = opening ? Object.keys(project.gains).filter(id => Object.hasOwn(report.flow.used, id)) : [];
  const status = effect?.opened && !project.qualification
    ? opening ? tr(`${corridorYearLabel(report.year)}投运`, `Opened in ${corridorYearLabel(report.year)}`) : tr("本年投运", "Opened this year")
    : report.cooperation.feederPause?.id === order.id ? corridorConnectionStatus(order.id, report) : corridorJointStatus(order, report.year);
  const funding = `<p class="fine">${project.qualification ? corridorQualificationDates(scenario, order) + " · " : ""}${Object.entries(order.contributions)
    .map(([side, amount]) => `${corridorRegionName(side)} ${budgetPoints(amount)}`).join(" · ")}</p>`;
  const basis = effect ? `<p class="fine">${tr("与本年未投运相比，收益已扣维护。", "Compared with no project this year, after upkeep.")}</p>` : "";
  const results = effect ? corridorJointFigures(Object.fromEntries(project.partners.map(side => [side, effect.operating[side]])), effect.deliveries) : "";
  const next = corridorView.tab === "report" && report.year === corridorRun.completedYears
    ? corridorFeederPauseButton(order.id, report.year + 1) : "";
  return `<article class="corridor-joint-card" data-corridor-joint-stage="${order.id}"${opening
    ? ` id="corridor-joint-opening-${order.id}" tabindex="-1"` : ""}>
    <div class="section-bar"><strong>${localized(project.label)}</strong><span>${status}</span></div>
    ${opening ? results + basis + funding : funding + basis + results}
    ${corridorFeederPauseSummary(report, order.id)}
    ${effect ? corridorJointExternalEffects(project, effect.operating) : ""}
    ${next}
    ${capacities.length ? `<div class="corridor-joint-capacity" aria-label="${tr("已用量／上限", "Used / capacity")}">
      <p class="fine">${tr("已用量／上限", "Used / capacity")}</p>
      ${capacities.map(id => `<div class="corridor-limit" data-joint-limit="${id}">
        <span>${localized(scenario.limits[id])}</span><strong>${format(report.flow.used[id])} / ${format(report.flow.limits[id])}</strong></div>`).join("")}</div>` : ""}
    ${opening ? `<button type="button" class="secondary" data-corridor-action="regional-map" data-corridor-id="${project.node}">
      ${tr("在地图查看", "View on map")}</button>` : ""}
  </article>`;
}

function corridorJointOpenings(report, orders) {
  if (!orders.length) return "";
  return `<section class="corridor-joint-summary" data-joint-openings-year="${report.year}">
    <h3>${tr("本年投运的共建", "Joint projects opened this year")}</h3>
    ${orders.map(order => corridorJointResultCard(report, order, true)).join("")}</section>`;
}

function corridorJointSummary(report, showProposal = true, openings = []) {
  const {cooperation} = report;
  const quote = showProposal ? cooperation.quote : null;
  const orders = (showProposal ? cooperation.jointProjects : corridorRun.jointProjects).filter(order => !openings.includes(order));
  if (!orders.length && !quote) return "";
  const forecast = report.year > corridorRun.completedYears;
  return `<section class="corridor-joint-summary">
    <h3>${tr("共建进度与收益", "Joint project progress and returns")}</h3>
    ${quote ? cooperation.accepted ? `<p class="fine"${cooperation.accepted.renewal ? ' data-supply-renewal-signed' : ""}>${cooperation.accepted.renewal
      ? forecast ? tr("预计续签", "Expected renewal") : tr("本年已续签", "Renewed this year")
      : forecast ? tr("预计签约", "Expected agreement") : tr("本年已签约", "Signed this year")}
      · ${localized(activeCorridorScenario.cooperation.projects[cooperation.accepted.id].label)}</p>`
      : `<p class="fine">${corridorReasonText(quote.reason)}</p>` : ""}
    ${orders.map(order => corridorJointResultCard(report, order)).join("")}
  </section>`;
}
