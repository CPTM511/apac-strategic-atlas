function corridorJointOptions() {
  return Object.entries(activeCorridorScenario.cooperation.projects).filter(([, project]) => project.partners.includes(corridorRun.side));
}

function selectCorridorJoint(id) {
  const project = corridorJointOptions().find(([key]) => key === id)?.[1];
  if (project) corridorView.jointOffer = {id, contribution: project.shares[Math.floor(project.shares.length / 2)]};
}

function corridorJointOffer() {
  if (corridorRun.draft.joint) return corridorRun.draft.joint;
  if (corridorView.jointOffer) return corridorView.jointOffer;
  const options = corridorJointOptions();
  if (!options.length) return null;
  const year = corridorYear(corridorRun);
  const [id, project] = options.find(([key, value]) => value.available <= year &&
    corridorJointPrerequisite(activeCorridorScenario, corridorRun, value, year) &&
    !corridorRun.jointProjects.some((order) => order.id === key)) ?? options[0];
  return {id, contribution: project.shares[Math.floor(project.shares.length / 2)]};
}

function updateCorridorJointOffer(control, value) {
  if (!activeCorridorScenario?.cooperation || !corridorRun || corridorRun.draft.joint || corridorBusy) return;
  if (control === "corridor-joint-project") selectCorridorJoint(value);
  else {
    const offer = corridorJointOffer();
    if (!offer) return;
    const contribution = Number(value);
    if (!activeCorridorScenario.cooperation.projects[offer.id].shares.includes(contribution)) return;
    corridorView.jointOffer = {...offer, contribution};
  }
  renderCorridor({keepScroll: true});
  document.getElementById(control)?.focus();
}

function corridorJointStatus(order, year) {
  const opens = corridorJointOpening(activeCorridorScenario, order);
  return opens <= year ? tr("已投运", "Operating")
    : tr(`在建 · ${corridorYearLabel(opens)}投运`, `Building · Opens in ${corridorYearLabel(opens)}`);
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

function corridorConnectionStatus(id, report) {
  const opens = corridorConnectionOpening(activeCorridorScenario, report.cooperation.jointProjects, id);
  if (opens === null) return tr("待签约", "Awaiting agreement");
  if (opens <= report.year) return opens > corridorRun.completedYears
    ? tr("预计本年开通", "Expected to open this year") : tr("已开通", "Operating");
  return corridorRun.jointProjects.some((order) => order.id === id)
    ? tr(`在建 · ${corridorYearLabel(opens)}开通`, `Building · Opens in ${corridorYearLabel(opens)}`)
    : tr(`预计 ${corridorYearLabel(opens)}开通`, `Expected to open in ${corridorYearLabel(opens)}`);
}

function corridorConnectionNotice(report) {
  const {cooperation} = activeCorridorScenario;
  return Object.keys(cooperation?.connections ?? {}).filter((id) => cooperation.projects[id].partners.includes(corridorRun.side))
    .map((id) => `<aside class="corridor-regional-notice" data-corridor-connection="${id}">
      <div><small>${corridorConnectionStatus(id, report)}</small><strong>${localized(cooperation.projects[id].label)}</strong></div>
      <button class="secondary" type="button" data-corridor-action="open-joint" data-corridor-id="${id}">
        ${tr("查看支线", "View feeder")}</button>
    </aside>`).join("");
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
  const {limit, routes, expansion} = connection;
  const {flow} = report;
  const total = flow.limits[limit];
  return `<section class="corridor-connection-routes" data-connection-status="${id}">
    <div class="corridor-limit"><span>${tr("双向共用舱位", "Shared slots in both directions")}</span>
      <strong>${format(flow.used[limit])} / ${format(total)}</strong></div>
    <div class="inline-actions">${routes.map((route) => `<button class="secondary" type="button"
      data-corridor-action="locate-route" data-corridor-id="${route}">${localized(scenario.routes[route].label)}
      · ${corridorBatches(flow.routes[route].lots)}</button>`).join("")}</div>
    ${expansion && expansion !== offerId ? corridorConnectionExpansion(expansion, limit, report.year) : ""}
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
  const signed = corridorRun.jointProjects.find((order) => order.id === offer.id);
  const staged = Boolean(corridorRun.draft.joint);
  const finished = corridorFinished(corridorRun, scenario);
  const partner = project.partners.find((side) => side !== corridorRun.side);
  const gains = Object.entries(project.gains).map(([id, amount]) => `${localized(scenario.limits[id])} +${format(amount)}`);
  const closing = report.cooperation.beforeFunding;
  const operating = report.operations ? {...corridorRun, research: report.operations.research,
    ...(scenario.cooperation.regionalOffers ? {activePolicy: report.operations.policy} : {})} : corridorRun;
  const projection = corridorObserveDeliveries(scenario, operating, report.year, report.flow);
  const quote = !finished && !signed ? report.cooperation.quote ?? corridorJointQuote(scenario, projection, report.projects,
    closing, report.year, offer, corridorAgreementRemainder(corridorRun.reservation), report.cooperation.rival) : null;
  const isOpen = quote?.order;
  return `<h2>${tr("跨地区共建", "Joint investment")}</h2>
    <div class="comparison-selects corridor-joint-controls">
      <label>${tr("共建项目", "Joint project")}<select id="corridor-joint-project" ${staged ? "disabled" : ""}>
        ${corridorJointOptions().map(([id, entry]) => `<option value="${id}" ${offer.id === id ? "selected" : ""}>${localized(entry.label)}</option>`).join("")}</select></label>
    </div>
    <article class="corridor-joint-card">
      <div class="section-bar"><strong>${localized(project.label)}</strong><span>${corridorRegionName(partner)}</span></div>
      <p>${localized(project.detail)} ${corridorSourceLink(project.source, tr("背景", "Context"))}</p>
      ${corridorConnectionPanel(project.requires ?? offer.id, report, offer.id)}
      <p class="fine">${gains.join(" · ")}</p>
      <p class="fine">${tr(`总出资 ${budgetPoints(project.capital)}，工期 ${project.years} 年。投运后各方每年维护 ${budgetPoints(project.upkeep[corridorRun.side])}／${budgetPoints(project.upkeep[partner])}。`,
        `Total funding ${budgetPoints(project.capital)}. Construction takes ${project.years} years. Your annual upkeep is ${budgetPoints(project.upkeep[corridorRun.side])}, and the partner pays ${budgetPoints(project.upkeep[partner])} once open.`)}</p>
      ${signed ? `<p><strong>${corridorJointStatus(signed, report.year)}</strong> · ${tr("你的出资", "Your contribution")} ${budgetPoints(signed.contributions[corridorRun.side])}</p>`
        : !isOpen ? `<p class="development-notice" role="status">${finished ? tr("本局已结束。", "Campaign complete.")
          : quote?.reason === "locked" ? tr(`${corridorYearLabel(project.available)}可提案。`, `Proposals open in ${corridorYearLabel(project.available)}.`) : corridorReasonText(quote?.reason)}</p>`
        : `<div class="comparison-selects corridor-joint-controls"><label>${tr("你的出资", "Your contribution")}
            <select id="corridor-joint-share" ${staged ? "disabled" : ""}>
              ${project.shares.map((amount) => `<option value="${amount}" ${offer.contribution === amount ? "selected" : ""}>${budgetPoints(amount)}</option>`).join("")}
            </select></label></div>
          <p class="fine">${tr(`${corridorRegionName(partner)}出资 ${budgetPoints(quote.order.contributions[partner])}。预计 ${corridorYearLabel(quote.first)}投运。`,
            `${corridorRegionName(partner)} contributes ${budgetPoints(quote.order.contributions[partner])}. Expected to open in ${corridorYearLabel(quote.first)}.`)}</p>
          ${corridorJointFigures(quote.net, quote.deliveries)}
          ${quote.record ? corridorTrackRecordComparison(quote.record, quote.net[partner], quote.reason) : ""}
          ${corridorJointExternalEffects(project, quote.operating)}
          <p class="fine">${tr(`比较投运后 ${quote.last - quote.first + 1} 年。净收益已扣出资和维护。沿用已知订单、工程及航线。`,
            `Compares the first ${quote.last - quote.first + 1} operating years at known orders, projects and routes. Net return includes funding and upkeep.`)}</p>
          <p role="status" class="${quote.reason ? "development-notice" : "fine"}">${quote.reason ? corridorReasonText(quote.reason) :
            tr("对方预计同意。实际签约和出资在本年结算确认。", "The partner is expected to accept. Settlement confirms funding and acceptance.")}</p>
          <button type="button" class="${staged ? "secondary" : "primary"}" data-corridor-action="${staged ? "withdraw-co-invest" : "co-invest"}"
            ${!staged && quote.reason ? "disabled" : ""}>${staged ? tr("撤回本年提案", "Withdraw proposal") : tr("提交共建提案", "Propose joint investment")}</button>`}
    </article>
    ${corridorJointSummary(report, false)}`;
}

function corridorJointFigures(points, deliveries) {
  return `<dl class="corridor-joint-figures">
    ${Object.entries(points).map(([side, amount]) => `<div><dt>${corridorRegionName(side)}</dt><dd>${corridorSigned(amount)}</dd></div>`).join("")}
    <div><dt>${tr("成品交付变化", "Change in final deliveries")}</dt><dd>${deliveries > 0 ? "+" : ""}${corridorBatches(deliveries)}</dd></div>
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

function corridorJointSummary(report, showProposal = true) {
  const {cooperation} = report;
  const quote = showProposal ? cooperation.quote : null;
  const orders = showProposal ? cooperation.jointProjects : corridorRun.jointProjects;
  if (!orders.length && !quote) return "";
  const forecast = report.year > corridorRun.completedYears;
  return `<section class="corridor-joint-summary">
    <h3>${tr("共建进度与收益", "Joint project progress and returns")}</h3>
    ${quote ? cooperation.accepted ? `<p class="fine">${forecast ? tr("预计签约", "Expected agreement") : tr("本年已签约", "Signed this year")}
      · ${localized(activeCorridorScenario.cooperation.projects[cooperation.accepted.id].label)}</p>`
      : `<p class="fine">${corridorReasonText(quote.reason)}</p>` : ""}
    ${orders.map((order) => {
      const project = activeCorridorScenario.cooperation.projects[order.id];
      const effect = cooperation.effects.find(({id}) => id === order.id);
      return `<article class="corridor-joint-card" data-corridor-joint-stage="${order.id}">
        <div class="section-bar"><strong>${localized(project.label)}</strong><span>${effect?.opened ? tr("本年投运", "Opened this year")
          : corridorJointStatus(order, report.year)}</span></div>
        <p class="fine">${Object.entries(order.contributions).map(([side, amount]) => `${corridorRegionName(side)} ${budgetPoints(amount)}`).join(" · ")}</p>
        ${effect ? `<p class="fine">${tr("与本年没有该工程时比较，收益已扣维护。", "Compared with this year without the upgrade. Returns include upkeep.")}</p>
          ${corridorJointFigures(Object.fromEntries(project.partners.map((side) => [side, effect.operating[side]])), effect.deliveries)}
          ${corridorJointExternalEffects(project, effect.operating)}` : ""}
      </article>`;
    }).join("")}
  </section>`;
}
