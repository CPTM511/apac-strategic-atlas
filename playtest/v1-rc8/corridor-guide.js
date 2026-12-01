const corridorGuideSide = "singapore";
const corridorGuideYears = 3;
const corridorGuideRunKey = "apac-atlas-guide-run";
let corridorGuideRun = readLocal(corridorGuideRunKey);

function setCorridorGuideRun(runId) {
  corridorGuideRun = runId;
  writeLocal(corridorGuideRunKey, runId);
}

function corridorGuideAvailable() {
  return activeCorridorScenario?.id === guideScenarioId && corridorRun?.side === corridorGuideSide
    && corridorRun.runId === corridorGuideRun && corridorRun.completedYears <= corridorGuideYears;
}

function corridorGuideChoose(side = null, dock = false) {
  const label = side === "johor" ? tr("经营柔佛", "Manage Johor") : side === "singapore" ? tr("经营新加坡", "Manage Singapore")
    : tr("选择主战役地区", "Choose a campaign region");
  return `<button type="button" class="${dock ? "primary advance-button" : "secondary"}"
    data-open-corridor data-corridor-scenario="${mainCorridorScenarioId}"${side ? ` data-corridor-side="${side}"` : ""}>${label}</button>`;
}

function corridorWelcomeActions(tutorial = "") {
  return `<div class="guide-actions">${corridorGuideChoose()}${tutorial}
    <button type="button" class="secondary" data-mode="explore">${tr("自由探索地图", "Explore the map")}</button>
    ${corridorLibraryButton()}${atlasPlaytest?.entryButton() ?? ""}</div>`;
}

function corridorCampaignWelcome() {
  const invitation = atlasPlaytest?.invitation(mainCorridorScenarioId, corridorSaves.size === 0);
  const tutorial = `<button type="button" class="secondary" data-corridor-action="guide-start">${corridorSaves.has(corridorGuideSide)
    ? tr("继续三年引导", "Resume tutorial") : tr("三年引导", "Three-year tutorial")}</button>`;
  return `<section class="corridor-guide guide-welcome" aria-labelledby="corridor-guide-heading">
    <header class="guide-welcome-title">
      <p>${tr("新加坡", "Singapore")}</p>
      <h2 id="corridor-guide-heading" tabindex="-1">${tr("大士港开局", "Tuas Port")}</h2>
    </header>
    ${invitation?.canJoin ? "" : `<p>${tr("在地图选一处大士港地块，安排工程并结算第一年。",
      "Choose a Tuas Port plot, build your first project and settle Year 1.")}</p>`}
    ${invitation?.html ?? ""}
    ${invitation?.canJoin ? "" : `<button class="primary guide-main" type="button" data-open-corridor
      data-corridor-scenario="${mainCorridorScenarioId}" data-corridor-side="${corridorGuideSide}">${tr("经营大士港", "Manage Tuas Port")}</button>`}
    ${corridorWelcomeActions(tutorial)}
  </section>`;
}

function corridorGuideWelcome() {
  const saved = corridorSaves.get(corridorGuideSide);
  const invitation = atlasPlaytest?.invitation(guideScenarioId, corridorSaves.size === 0);
  const start = !saved || saved.completedYears === 0 && saved.revision === 0
    ? tr("开始新加坡开局", "Play as Singapore")
    : corridorFinished(saved, activeCorridorScenario) ? tr("查看新加坡结局", "View Singapore results")
    : tr(`继续新加坡 · ${corridorYearLabel(corridorYear(saved))}`, `Resume Singapore · ${corridorYearLabel(corridorYear(saved))}`);
  return `<section class="corridor-guide guide-welcome" aria-labelledby="corridor-guide-heading">
    <header class="guide-welcome-title">
      <p>${tr("新加坡—柔佛走廊", "Singapore–Johor Corridor")}</p>
      <h2 id="corridor-guide-heading" tabindex="-1">${tr("第一条跨境航线", "Your First Trade Route")}</h2>
    </header>
    ${invitation?.canJoin ? "" : `<p>${tr("经营大士港，在前三年学会投资、为柔佛预约运力，并查看两地怎样结算。",
      "Run Tuas Port. Over three years, invest, book capacity for Johor and see how both regions settle their accounts.")}</p>`}
    ${invitation?.html ?? ""}
    <button class="${invitation?.canJoin ? "secondary" : "primary guide-main"}" type="button"
      data-corridor-action="guide-start" data-corridor-side="${corridorGuideSide}">${invitation?.canJoin ? tr("直接试玩", "Just play") : start}</button>
    ${corridorWelcomeActions()}
  </section>`;
}

function corridorGuideOpening() {
  const {first} = activeCorridorScenario.regions[corridorGuideSide];
  return `<div class="project-list guide-projects">${first.map((id) => corridorPlanCard(id, true)).join("")}</div>
    <div class="guide-actions"><button class="secondary" type="button" data-corridor-action="open-planner" data-corridor-id="guide">
      ${tr("对比两个项目", "Compare the two projects")}</button></div>`;
}

function corridorGuideInvestmentEffect(report) {
  const service = report.opened.some(({id}) => id === "tuas-service");
  const savings = -report.impact.freightCost;
  if (service && savings > 0 && report.year === 1) return tr(`服务中心为柔佛节省 ${budgetPoints(savings)}运费。`,
    `The services centre saved Johor ${budgetPoints(savings)} in freight.`);
  if (report.opened.some(({id}) => id === "tuas-yard")) return tr(`堆场投运，大士港可处理 ${report.flow.limits.tuas} 批。`,
    `The yard opened. Tuas can handle ${report.flow.limits.tuas} lots.`);
  const yard = report.ordered.find(({id}) => id === "tuas-yard");
  if (yard) {
    const year = corridorProjectYear(activeCorridorScenario, yard);
    return tr(`堆场在建，预计第 ${year} 年投运。`, `The yard is under construction and opens in Year ${year}.`);
  }
  return "";
}

function corridorGuidePrevious(report, detail = corridorGuideInvestmentEffect(report)) {
  const {delivered, orders} = report.flow;
  return `<div class="guide-note"><div class="guide-outcome-title">
    <strong>${tr(`第 ${report.year} 年 · 交付 ${delivered}／${orders} 批`, `Year ${report.year} · ${delivered}/${orders} lots shipped`)}</strong>
    <button type="button" class="text-button" data-corridor-action="guide-routes" data-corridor-year="${report.year}">
      ${tr("回看货流", "See result")}</button></div>${detail ? `<p>${detail}</p>` : ""}</div>`;
}

function corridorGuideBooking(projected) {
  const first = corridorRun.history[0];
  const {quote} = projected;
  const {next} = quote;
  const peak = activeCorridorScenario.events[next.year - 1].background;
  const drafted = Boolean(corridorRun.draft.booking);
  const mayBook = drafted || !quote.reason;
  const offer = quote.reason ? (quote.reason === "partner-loss"
    ? tr(`柔佛预计少赚 ${budgetPoints(-quote.delta.johor)}，会拒绝预约。可以直接结算本年。`,
      `Johor would earn ${budgetPoints(-quote.delta.johor)} less and decline. You can settle this year now.`)
    : corridorReasonText(quote.reason)) : tr(`预约后，第 ${next.year} 年柔佛预计多运 ${quote.delivered} 批。`,
    `A booking could ship ${quote.delivered} more lots in Year ${next.year}.`);
  return `${corridorGuidePrevious(first)}
    <p>${offer}</p>
    ${mayBook ? `<button class="${drafted ? "secondary" : "primary"} guide-main" type="button" data-corridor-action="${drafted ? "withdraw" : "request"}">${drafted
      ? tr("已提交 · 撤回预约", "Request saved · Withdraw") : tr(`提交 ${next.lots} 批预约`, `Request ${next.lots} lots`)}</button>` : ""}
    <details class="guide-quote"><summary>${tr("查看预约费用与两地影响", "See booking costs and effects")}</summary>
      <p>${tr(`第 ${next.year} 年大士港有 ${peak} 批其他中转订单。预约每批 ${budgetPoints(next.fee)}，按实际使用量收费。`,
        `Tuas has ${peak} other orders in Year ${next.year}. The fee is ${budgetPoints(next.fee)} per lot used.`)}</p>
      <dl class="guide-metrics" aria-label="${tr("预约预计影响", "Projected effect of booking")}">
        <div><dt>${tr("柔佛交付／其他中转", "Johor deliveries / other freight")}</dt><dd>${signedIndex(quote.delivered)} / ${signedIndex(-quote.displaced)} ${tr("批", "lots")}</dd></div>
        <div><dt>${tr("新加坡／柔佛净收入", "Singapore / Johor net income")}</dt><dd>${corridorSigned(quote.delta.singapore)} / ${corridorSigned(quote.delta.johor)}</dd></div>
      </dl>
    </details>`;
}

function corridorGuidePeak(projected) {
  const second = corridorRun.history[1];
  const {booking, flow} = projected;
  const status = booking
    ? tr(`两地已签约，大士港优先为柔佛预留 ${booking.lots} 批。`, `Both regions agreed. Tuas gives priority to ${booking.lots} lots from Johor.`)
    : tr("本年没有预约。大士港按通常顺序分配运力。", "There is no booking this year. Tuas allocates capacity in the usual order.");
  return `${corridorGuidePrevious(second)}
    <p>${status} ${tr(`高峰期预计柔佛交付 ${flow.delivered} 批，其他中转交付 ${flow.background.delivered} 批。`,
      `At the peak, Johor is projected to deliver ${flow.delivered} lots and other shippers ${flow.background.delivered}.`)}</p>`;
}

function corridorGuideResults(report) {
  const {booking, flow} = report;
  const settled = booking
    ? tr(`柔佛使用 ${booking.used} 批预约，向新加坡付 ${budgetPoints(booking.paid)}。`,
      `Johor used ${booking.used} reserved lots and paid Singapore ${budgetPoints(booking.paid)}.`)
    : tr(`没有预约费。大士港实际处理 ${flow.used.tuas}／${flow.limits.tuas} 批。`,
      `No booking fees were paid. Tuas handled ${flow.used.tuas} of ${flow.limits.tuas} lots.`);
  const displaced = booking?.displaced > 0 ? tr(`其他中转因此少运 ${booking.displaced} 批。`, ` Other shippers moved ${booking.displaced} fewer lots.`) : "";
  return `${corridorGuidePrevious(report, settled + displaced)}
    <p>${tr("在主战役经营柔佛的产线和出口，或经营新加坡的港口。", "Manage Johor’s factories and exports or run Singapore’s port in the main campaign.")}</p>
    <div class="guide-actions">${corridorGuideChoose("singapore")}${corridorGuideChoose()}</div>
    <div class="guide-actions">
      <button type="button" class="secondary" data-corridor-action="guide-continue">
        ${tr("继续新加坡—柔佛走廊", "Continue Singapore–Johor")}</button>${corridorLibraryButton()}</div>`;
}

function corridorGuidePanel(report) {
  if (corridorView.guideRoutes) return corridorGuideRoutePanel(report);
  const finished = corridorRun.completedYears === corridorGuideYears;
  const titles = [["投资大士港", "Invest in Tuas"], ["预约下一年的运力", "Book next year’s capacity"], ["应对中转高峰", "Handle the freight peak"]];
  const stageLabels = [["投资", "Invest"], ["预约", "Book"], ["结算", "Settle"]];
  const heading = finished ? tr("前三年已完成", "First three years complete") : localized(titles[report.year - 1]);
  const stage = finished ? 0 : report.year;
  const body = finished ? corridorGuideResults(report) : [corridorGuideOpening, corridorGuideBooking, corridorGuidePeak][report.year - 1](report);
  return `<section class="corridor-guide" aria-labelledby="corridor-guide-heading">
    <ol class="guide-steps" aria-label="${tr("开局引导", "Opening guide")}">${stageLabels.map((label, index) =>
      `<li${index + 1 === stage ? ' aria-current="step"' : ""}>${localized(label)}</li>`).join("")}</ol>
    <div class="guide-heading"><h2 id="corridor-guide-heading" tabindex="-1">${heading}</h2>
      ${finished ? "" : `<button type="button" class="text-button" data-corridor-action="guide-routes">${tr("查看路线", "View routes")}</button>`}</div>
    ${body}${corridorRun.completedYears > 0 ? atlasPlaytest?.entryButton() ?? "" : ""}
    ${finished ? "" : `<button type="button" class="text-button guide-skip" data-corridor-action="guide-continue">${tr("跳过引导", "Skip guide")}</button>`}
  </section>`;
}

function corridorGuideRoutePanel(report) {
  const {flow} = report;
  const settled = report.year <= corridorRun.completedYears;
  const selected = corridorView.selection?.id;
  const {routes, limits} = activeCorridorScenario;
  const effect = settled ? corridorGuideInvestmentEffect(report) : "";
  return `<section class="corridor-guide guide-route-panel" aria-labelledby="corridor-guide-heading">
    <div class="guide-heading"><h2 id="corridor-guide-heading" tabindex="-1">${tr("柔佛两条出口路线", "Johor’s two export routes")}</h2></div>
    <div class="guide-route-list">${Object.entries(routes).map(([id, route]) => {
      const row = flow.routes[id];
      return `<button type="button" class="secondary guide-route-choice" data-corridor-action="route" data-corridor-id="${id}"
        aria-pressed="${selected === id}" style="--guide-route:${route.color}">
        <span>${localized(route.label)}<small>${tr(`基础运费 ${row.unitCost} 点／批`, `Base freight ${row.unitCost} pts/lot`)}</small></span>
        <strong>${tr(`${row.lots} 批`, `${row.lots} lots`)}</strong></button>`;
    }).join("")}</div>
    ${effect ? `<p class="guide-note">${effect}</p>` : ""}
    ${selected && flow.routes[selected].blockers.length ? `<p class="guide-route-limit">${tr("已满载", "At capacity")} ·
      ${flow.routes[selected].blockers.map((id) => `${localized(limits[id])} ${flow.used[id]}/${flow.limits[id]}`).join(" · ")}</p>` : ""}
  </section>`;
}

function corridorGuideRoutesDock(report) {
  const {flow, opening, closing} = report;
  const settled = report.year <= corridorRun.completedYears;
  const status = settled ? tr("已结算", "Settled") : tr("预计", "Projected");
  return `<div class="dock-turn"><strong>${corridorYearLabel(report.year)} · ${status}</strong><small>${localized(report.event.label)}</small></div>
    <div class="dock-metrics" style="--corridor-metrics:3" aria-label="${tr("交付和两地年初至年末预算", "Deliveries and opening to closing funds")}">
      <div class="dock-stat"><span>${tr("柔佛交付", "Johor deliveries")}</span><strong>${flow.delivered} / ${flow.orders}</strong></div>
      ${Object.keys(opening).map((side) => `<div class="dock-stat" data-guide-side="${side}"><span>${corridorRegionName(side)}${tr("预算", " funds")}</span>
        <strong>${format(opening[side])} → ${budgetPoints(closing[side])}</strong></div>`).join("")}
    </div><button type="button" class="primary advance-button" data-corridor-action="guide-routes-back">${tr("返回引导", "Back to guide")}</button>`;
}

const corridorChallengeReviewedKey = ({key}) => `apac-atlas-${key}-reviewed`;

function corridorChallengeForRun(run) {
  const challenge = corridorChallengeByBranch(run?.branch);
  return challenge && run.side === challenge.side && run.seed === challenge.seed ? challenge : null;
}

function activeCorridorChallenge() {
  const challenge = corridorChallengeForRun(corridorRun);
  if (!challenge?.lastYear || activeCorridorScenario?.id !== corridorChallengeScenario(challenge) ||
      corridorRun.completedYears < challenge.year - 1 || corridorRun.completedYears > challenge.lastYear) return null;
  return readLocal(corridorChallengeReviewedKey(challenge)) === corridorRun.runId ? null : challenge;
}

function createCorridorChallenge(scenario, challenge, runId, createdAt) {
  if (scenario.id !== corridorChallengeScenario(challenge)) return null;
  const {side, seed, year: start, branchId, sourceRunId, orders} = challenge;
  const branch = corridorBranchMetadata({id: branchId, sourceRunId, year: start, createdAt}, scenario);
  if (!branch || !corridorValidRunId(runId) || runId === branch.sourceRunId) return null;
  let run = newCorridor(side, runId, seed, scenario, challenge);
  for (let year = 1; year < start; year++) {
    for (const [type, choice, offer] of [...(orders?.[year] ?? []), ["advance"]]) {
      const command = corridorCommand(run, `${sourceRunId}/${run.revision}`, type, choice, offer);
      const {game} = applyCorridorCommand(run, command, scenario);
      if (!game) return null;
      run = game;
    }
  }
  return {...run, branch};
}

function loadCorridorChallengeStarter(challenge) {
  const file = corridorChallengeStarterFile(challenge);
  if (!file) return Promise.resolve(null);
  return loadCorridorAsset(file).then(async () => {
    const starter = globalThis.atlasChallengeStarts?.[challenge.key];
    if (challenge.starterEncoding !== "gzip") return starter;
    if (typeof starter !== "string" || typeof DecompressionStream !== "function") return null;
    const bytes = Uint8Array.from(atob(starter), (byte) => byte.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).json();
  }).catch(() => null);
}

function corridorChallengeStart(scenario, challenge, runId, createdAt, starter) {
  const run = starter?.run;
  if (scenario.id === corridorChallengeScenario(challenge) &&
      corridorRecordMatches({...starter, schemaVersion: starter?.schemaVersion ?? 1, commands: run?.commands}, scenario) &&
      run && corridorSameRuleCalendar(run, challenge) &&
      corridorChallengeForRun(run) === challenge && run.completedYears === challenge.year - 1) {
    const branch = corridorBranchMetadata({...run.branch, createdAt}, scenario);
    const capacityHistory = Array.isArray(run.history) && run.history.every(({eventImpact, hazard}) =>
      [eventImpact, hazard?.impact].every(impact => !impact || Object.hasOwn(impact, "usedBefore")));
    if (branch && corridorValidRunId(runId) && runId !== branch.sourceRunId && capacityHistory) {
      const pair = (values) => Array.isArray(values) && values.length === 2 && values.every((value) => Number.isSafeInteger(value) && value >= 0);
      if (Array.isArray(starter.eventMeasures)) run.history.forEach((report, index) => {
        const measures = starter.eventMeasures[index];
        if (report.eventImpact && pair(measures?.local) && pair(measures?.network)) corridorEventMeasures.set(report, measures);
      });
      return {...run, runId, branch};
    }
  }
  return createCorridorChallenge(scenario, challenge, runId, createdAt);
}

async function readOrCreateCorridorChallenge(scenario, challenge) {
  const {side, branchId} = challenge;
  const checked = (result) => !result.game || corridorChallengeForRun(result.game) === challenge ? result : {reason: "invalid-save"};
  const existing = checked(await readCorridorSlot(side, false, scenario, undefined, branchId, {purpose: "resume"}));
  if (existing.reason || existing.game) return existing;
  const starter = await loadCorridorChallengeStarter(challenge);
  const game = corridorChallengeStart(scenario, challenge, newDevelopmentId(), Date.now(), starter);
  if (!game) return {reason: "invalid-save"};
  const result = await replaceCorridor(null, game, scenario);
  return checked(result.reason === "conflict" && result.game ? {...result, reason: null} : result);
}

function continueCorridorChallenge(challenge) {
  writeLocal(corridorChallengeReviewedKey(challenge), corridorRun.runId);
  Object.assign(corridorView, {tab: "plan", selection: null, year: null, notice: null});
  state.open = true;
  renderCorridor();
  $(".corridor-tabs button[aria-pressed='true']")?.focus({preventScroll: true});
}

function corridorChallengeFigures(report, {side, policy} = corridorChallengeForRun(corridorRun)) {
  const {strategy} = activeCorridorScenario;
  const local = corridorLongMeasure(strategy, side, "reserve", report);
  const {reserveTarget: target} = strategy.roles[side];
  const extra = report.flow.background?.route ? report.flow.background : {delivered: 0, demand: 0};
  const delivered = report.flow.delivered + extra.delivered;
  const orders = report.flow.orders + extra.demand;
  const fee = report.ledger.find(({from, kind, reference}) => from === side && kind === "policy" && reference === policy)?.points ?? 0;
  return {local, target, delivered, orders, fee};
}

function corridorChallengeRoutes(report, {side}) {
  const scenario = activeCorridorScenario;
  const rows = corridorFlowRoutes(report.flow);
  const routes = Object.entries(corridorRoutes(scenario)).filter(([, route]) => route.cargo === side)
    .sort(([a], [b]) => rows[b].lots - rows[a].lots || corridorTie(a, b));
  const links = routes.filter(([id]) => rows[id].lots > 0).map(([id, route]) =>
    `<button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${id}"
      aria-pressed="${corridorView.selection?.id === id}"><span>${localized(route.label)}</span><strong>${corridorBatches(rows[id].lots)}</strong></button>`);
  return `${links.length ? `<div class="corridor-challenge-routes" aria-label="${tr("定位实际承运路线", "Locate freight routes")}">${links.join("")}</div>` : ""}
    ${corridorChallengePlace(report)}`;
}

function corridorChallengePlace(report) {
  const scenario = activeCorridorScenario;
  const selection = corridorView.selection;
  const power = selection?.type === "corridor-route" && scenario.power && corridorPowerLinkKey(selection.id);
  const details = power ? corridorPowerLinkSummary(power, report) : selection?.type === "corridor-route" ? corridorRouteDetails(selection.id, report)
    : selection?.type === "corridor-node" ? corridorNodeUsage(scenario.nodes[selection.id], report.flow) : "";
  return details ? `<div class="corridor-challenge-detail" tabindex="-1">${details}</div>` : "";
}

function corridorChallengePanel(challenge, report, settled) {
  if (challenge.project) return corridorJointChallengePanel(challenge, report, settled);
  if (challenge.warehouse) return corridorReserveChallengePanel(challenge, report, settled);
  const {policy, title, side} = challenge;
  const {local, target, delivered, orders, fee} = corridorChallengeFigures(report, challenge);
  const order = activeCorridorScenario.strategy.policies[policy];
  const selected = corridorRun.draft.policy === policy;
  const label = localized(order.label);
  const actualPolicy = report.operations.policy?.id;
  const choice = settled ? `<p class="guide-note" data-challenge-goal="${local >= target ? "met" : "missed"}">
    <strong>${local >= target ? tr("达成本年目标", "Year goal met") : tr("本年未达目标", "Year goal missed")}</strong>
    ${fee ? tr(`已支付 ${budgetPoints(fee)}应急调度费。政策随本年结算结束。`, `Paid ${budgetPoints(fee)} for emergency diversion. The policy ends with this settlement.`)
    : actualPolicy ? localized(activeCorridorScenario.strategy.policies[actualPolicy].label)
      : tr("本年按原安排调度。", "This year followed the existing routing plan.")}</p>`
    : `<p>${tr(`多条线路遇到临时减容。本年的目标是让至少 ${target} 批本地货物送达。选是否调度，再结算。`,
      `Several routes lose capacity. Deliver at least ${target} local lots this year. Choose a response, then settle.`)}</p>
      <div id="corridor-challenge-choices" class="guide-actions" aria-label="${tr("本年调度", "This year’s routing")}">
        <button class="secondary" type="button" data-corridor-action="clear-policy" aria-pressed="${!corridorRun.draft.policy}"
          ${!corridorRun.draft.policy ? "disabled" : ""}>${tr("维持原安排", "Keep existing routing")}</button>
        <button class="secondary" type="button" data-corridor-action="policy" data-corridor-id="${policy}" aria-pressed="${selected}"
          ${corridorPolicyReason(activeCorridorScenario, corridorRun, policy) ? "disabled" : ""}>${label} · ${budgetPoints(order.cost)}</button>
      </div><p class="fine">${localized(order.detail)}</p>`;
  const figures = [
    [tr("本地交付／目标", "Local lots / target"), `${local} / ${target}`, "local"],
    [tr("全网交付／订单", "Network lots / orders"), `${delivered} / ${orders}`, "network"],
    [tr("本年调度费", "Diversion cost"), budgetPoints(fee), "fee"],
    [tr("本地期末资金", "Local closing funds"), budgetPoints(report.closing[side]), "closing"],
  ];
  return `<section class="corridor-guide corridor-challenge" aria-labelledby="corridor-challenge-heading">
    <header class="guide-welcome-title"><p>${corridorRegionName(side)} · ${corridorYearLabel(report.year)}</p>
      <h2 id="corridor-challenge-heading" tabindex="-1">${settled ? tr("挑战结算", "Challenge result") : localized(title)}</h2></header>
    ${choice}
    <h3>${settled ? tr("已结算", "Settled") : tr("本年预计", "This year’s forecast")}</h3>
    <dl class="guide-metrics">${figures.map(([name, value, id]) => `<div data-challenge-metric="${id}"><dt>${name}</dt><dd>${value}</dd></div>`).join("")}</dl>
    ${corridorChallengeRoutes(report, challenge)}
  </section>`;
}

function corridorChallengeDock(challenge, report, settled) {
  if (challenge.project) return corridorJointChallengeDock(challenge, report, settled);
  if (challenge.warehouse) return corridorReserveChallengeDock(challenge, report, settled);
  const {local, target, fee} = corridorChallengeFigures(report, challenge);
  const status = settled ? tr("实际", "Actual") : tr("预计", "Projected");
  return `<div class="dock-turn"><strong>${corridorYearLabel(report.year)} · ${localized(challenge.title)}</strong>
    <small>${localized(report.event.label)}</small></div>
    <div class="dock-metrics" style="--corridor-metrics:2">
      <div class="dock-stat"><span>${status} · ${tr("本地／目标", "Local / target")}</span><strong>${local} / ${target}</strong></div>
      <div class="dock-stat"><span>${tr("调度费", "Diversion cost")}</span><strong>${budgetPoints(fee)}</strong></div>
    </div><button id="corridor-challenge-next" class="primary advance-button" type="button" data-corridor-action="${settled ? "challenge-continue" : "advance"}">
      ${settled ? tr("继续长局", "Continue campaign") : tr("结算挑战", "Settle challenge")}</button>`;
}
