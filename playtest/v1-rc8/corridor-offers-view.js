function corridorPendingInvitation(report) {
  return corridorRun.draft.joint ? null : report.cooperation?.invitation;
}

function corridorInvitationNotice(report) {
  const offer = corridorPendingInvitation(report);
  if (!offer) return "";
  const project = activeCorridorScenario.cooperation.projects[offer.id];
  return `<aside class="corridor-regional-notice corridor-invitation-notice" data-invitation-year="${report.year}">
    <div><small>${tr("共建邀约", "Joint offer")} · ${corridorYearLabel(report.year)}</small><strong>${corridorRegionName(offer.partner)} · ${localized(project.label)}</strong></div>
    <button type="button" class="secondary" data-corridor-action="cooperation-mode" data-corridor-id="offers">${tr("看出资条件", "Review offer")}</button>
  </aside>`;
}

function corridorInvitationPanel(report) {
  const {invitation: offer, quote} = report.cooperation;
  const finished = corridorFinished(corridorRun, activeCorridorScenario);
  const title = `<h2>${tr("合作邀约", "Joint investment offers")}</h2>`;
  if (finished) return title + `<p>${tr("本局合作评审已结束。", "This campaign’s reviews are complete.")}</p>`;
  if (!offer) {
    const {years} = activeCorridorScenario;
    const next = Array.from({length: years - report.year}, (_, offset) => report.year + offset + 1)
      .find((year) => corridorRegionalReviewYear(activeCorridorScenario, year));
    return title + `<p>${next ? tr(`本年没有邀约。下一次地区评审在${corridorYearLabel(next)}。`,
      `There is no offer this year. The next review is in ${corridorYearLabel(next)}.`)
      : tr("剩余年份可按各项目开放时间发起共建。", "You can propose eligible joint projects in the remaining years.")}</p>`;
  }
  const {id, first, last, partner, opening, terms, alternative, deliveries} = offer;
  const project = activeCorridorScenario.cooperation.projects[id];
  const region = corridorRegionName(partner);
  const draft = corridorRun.draft.joint;
  const ordered = [terms.find(({contribution}) => contribution === opening), ...terms.filter(({contribution}) => contribution !== opening)];
  const alternativeName = alternative && localized(activeCorridorScenario.cooperation.projects[alternative.id].label);
  return `${title}<article class="corridor-joint-card corridor-invitation" data-invitation-project="${id}">
    <div class="section-bar"><strong>${localized(project.label)}</strong><span>${region}</span></div>
    <p>${tr(`本年结算前答复。预计${corridorYearLabel(first)}投运。`, `Respond before this year settles. Expected to open in ${corridorYearLabel(first)}.`)}</p>
    ${alternative ? `<p class="corridor-invitation-rival">${tr(`${region}也可参加「${alternativeName}」，预计净赚 ${budgetPoints(alternative.net)}。`,
      `${region} can also join ${alternativeName} and expects to earn ${budgetPoints(alternative.net)}.`)}</p>` : ""}
    <p class="fine">${tr(`按投运后 ${last - first + 1} 年估算，净收益已扣出资和维护，全网交付变化 ${signedIndex(deliveries)} 批。`,
      `Over ${last - first + 1} operating years, net returns include funding and upkeep. Projected network deliveries change by ${signedIndex(deliveries)} lots.`)}</p>
    ${ordered[0]?.record ? corridorTrackRecordComparison(ordered[0].record) : ""}
    ${draft ? `<p class="fine" role="status">${draft.id === id
      ? quote?.reason ? corridorReasonText(quote.reason) : tr("出资条件已排入本年结算。", "These terms are queued for this year’s settlement.")
      : tr("本年已有另一项共建安排，可在共建项目中撤回。", "Another project is queued this year. You can withdraw it under Joint projects.")}</p>` : ""}
    <div class="corridor-invitation-terms">${ordered.map(({contribution, reason, net, record}) => {
      const initial = contribution === opening;
      const staged = draft?.id === id && draft.contribution === contribution;
      const decision = reason ? corridorReasonText(reason) : staged
        ? tr("已排入本年结算", "Queued for settlement") : tr("对方预计接受", "Partner expected to accept");
      return `<section class="corridor-term${staged ? " corridor-term-staged" : ""}" data-contribution="${contribution}">
        <strong>${initial ? tr("原条件", "Opening terms") : tr("反报价", "Counteroffer")} · ${tr(`你出资 ${budgetPoints(contribution)}`, `You fund ${budgetPoints(contribution)}`)}</strong>
        <small>${tr(`${region}出资 ${budgetPoints(project.capital - contribution)}。你／对方预计净收益 ${corridorSigned(net[corridorRun.side])}／${corridorSigned(net[partner])}。`,
          `${region} funds ${budgetPoints(project.capital - contribution)}. Projected net for you / partner ${corridorSigned(net[corridorRun.side])} / ${corridorSigned(net[partner])}.`)}</small>
        ${record ? corridorTrackRecordTerm(record, net[partner], reason) : ""}
        <small class="${reason ? "corridor-term-refusal" : staged ? "corridor-term-confirmation" : ""}">${decision}</small>
        ${staged ? `<button class="secondary" type="button" data-corridor-action="withdraw-co-invest">${tr("撤回出资安排", "Withdraw terms")}</button>`
          : `<button class="${initial ? "primary" : "secondary"}" type="button" data-corridor-action="stage-invitation"
            data-corridor-id="${id}" data-corridor-share="${contribution}" ${draft || reason ? "disabled" : ""}>${initial
              ? tr("接受原条件", "Accept opening terms") : tr("提交反报价", "Submit counteroffer")}</button>`}
      </section>`;
    }).join("")}</div>
    <div class="inline-actions">
      <button type="button" class="secondary" data-corridor-action="regional-map" data-corridor-id="${project.node}">${tr("查看工程位置", "View project on map")}</button>
    </div></article>`;
}

function corridorInvitationResult(report) {
  const {invitation: offer, accepted, initiative, quote} = report.cooperation;
  if (!offer || report.year > corridorRun.completedYears) return "";
  const project = localized(activeCorridorScenario.cooperation.projects[offer.id].label);
  const alternative = initiative && localized(activeCorridorScenario.cooperation.projects[initiative.order.id].label);
  const signed = accepted?.id === offer.id;
  const payments = signed && Object.entries(accepted.contributions).map(([side, amount]) => `${corridorRegionName(side)} ${budgetPoints(amount)}`).join(" · ");
  const message = signed ? tr(`已签约。实际出资 ${payments}。`, `Agreement signed. Funding paid · ${payments}.`)
    : quote?.order?.id === offer.id && quote.reason ? corridorReasonText(quote.reason)
    : tr("邀约随本年结算到期。", "The offer expired at settlement.");
  const switched = alternative && initiative.order.id === offer.alternative?.id ? tr(`对方改签「${alternative}」。`,
    `The partner signed ${alternative} instead.`) : "";
  return `<p class="corridor-explanation corridor-invitation-result" data-invitation-signed="${signed}"><strong>${project}</strong> · ${message} ${switched}</p>`;
}

function corridorJointChallengeAward(challenge) {
  const signing = corridorRun.history[challenge.year - 1];
  const order = signing?.cooperation.jointProjects.find((project) =>
    project.year === challenge.year && Object.hasOwn(project.contributions, challenge.partner));
  return {signing, order};
}

function corridorJointChallengeBids(challenge, report) {
  const scenario = activeCorridorScenario;
  const offer = report.cooperation.invitation;
  if (offer?.id !== challenge.project) return `<p>${tr("本年地区评审可正常结算。", "You can settle this year’s regional review.")}</p>`;
  const {id, partner, first, last, terms, alternative} = offer;
  const {label, node, partners} = scenario.cooperation.projects[id];
  const trust = corridorTrackRecord(scenario, corridorRun.history, partners, report.year);
  const years = trust.years.map(({year}) => corridorYearLabel(year)).join(tr("、", " and "));
  const draft = corridorRun.draft.joint;
  const rival = alternative && scenario.cooperation.projects[alternative.id];
  const region = corridorRegionName(partner);
  const local = corridorRegionName(challenge.side);
  const rivalScore = alternative && alternative.net + (terms[0]?.record?.rival ?? 0);
  const bid = ({contribution, reason, net, record}) => {
    const chosen = draft?.id === id && draft.contribution === contribution;
    const score = net[partner] + (record?.own ?? 0);
    return `<tr data-contribution="${contribution}" data-selected="${chosen}"><td>
      <button class="secondary" type="button" data-corridor-action="stage-invitation" data-corridor-id="${id}"
        data-corridor-share="${contribution}" aria-pressed="${chosen}" ${draft || reason ? "disabled" : ""}
        title="${reason ? escape(corridorReasonText(reason)) : ""}">${budgetPoints(contribution)}</button></td>
      <td data-joint-score>${format(score)}</td><td>${corridorSigned(net[challenge.side])}</td></tr>`;
  };
  return `<p>${tr(`争取${region}与${local}共建。选择你的出资，再结算评审。`,
    `Choose your contribution and try to win ${region}’s backing.`)}</p>
    ${trust.points || rival ? `<p class="guide-note" data-challenge-trust="${trust.points}">
      ${trust.points ? tr(`${years}兑现的预约为本案 +${trust.points} 分。`, `Fulfilled bookings in ${years} add ${trust.points} points.`) : ""}
      ${rival ? tr(` 备选评审 ${rivalScore} 分。`, ` The alternative scores ${rivalScore}.`) : ""}</p>` : ""}
    <table id="corridor-challenge-choices" class="corridor-challenge-bids" aria-label="${tr("选择出资", "Choose your contribution")}">
      <thead><tr><th scope="col">${tr("你出资", "You fund")}</th><th scope="col">${tr("对方评审分", "Partner score")}</th>
        <th scope="col">${tr("你预计净收益", "Your projected net")}</th></tr></thead>
      <tbody>${terms.map(bid).join("")}</tbody>
    </table>
    ${draft ? `<div class="guide-actions"><button class="secondary" type="button" data-corridor-action="withdraw-co-invest">
      ${tr("撤回出资安排", "Withdraw terms")}</button></div>` : ""}
    <p class="fine">${tr(`评审比较预计净收益与履约分之和。净收益按第 ${first} 年投运后 ${last - first + 1} 年估算。搁置时对方可选择备选方案。`,
      `The review adds projected net returns to the track record. Returns cover ${last - first + 1} operating years from Year ${first}. Leave the offer open to let the partner choose its alternative.`)}</p>
    <div class="corridor-challenge-projects">
      <button class="secondary" type="button" data-corridor-action="regional-map" data-corridor-id="${node}">
        <strong>${localized(label)}</strong><small>${tr("定位本案", "Locate your project")}</small></button>
      ${rival ? `<button class="secondary" type="button" data-corridor-action="regional-map" data-corridor-id="${rival.node}">
        <strong>${localized(rival.label)}</strong><small>${tr("定位备选", "Locate alternative")}</small></button>` : ""}
    </div>`;
}

function corridorJointChallengeFlows(report, project) {
  const scenario = activeCorridorScenario;
  const {flow} = report;
  const {gains} = project;
  const before = corridorFlowRoutes(corridorRun.history[report.year - 2].flow);
  const names = corridorRoutes(scenario);
  const rows = Object.values(corridorFlowRoutes(flow))
    .filter(({id, lots, limits}) => (lots || before[id]?.lots) && limits.some((key) => Object.hasOwn(gains, key)))
    .sort((a, b) => Math.abs(b.lots - (before[b.id]?.lots ?? 0)) - Math.abs(a.lots - (before[a.id]?.lots ?? 0)) || corridorTie(a.id, b.id));
  const links = rows.slice(0, 5).map(({id, lots}) =>
    `<button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${id}"
      aria-pressed="${corridorView.selection?.id === id}"><span>${localized(names[id].label)}</span>
      <strong>${before[id]?.lots ?? 0} → ${corridorBatches(lots)}</strong></button>`).join("");
  return `<dl class="guide-metrics">${Object.entries(gains).map(([id, added]) => `<div data-challenge-limit="${id}">
    <dt>${localized(scenario.limits[id])} · +${added}</dt>
    <dd>${flow.used[id]} / ${flow.limits[id]}</dd></div>`).join("")}</dl>
    ${links ? `<h3>${tr(`第 ${report.year - 1} → ${report.year} 年实运批次`, `Lots carried, Year ${report.year - 1} → ${report.year}`)}</h3>
      <div class="corridor-challenge-routes">${links}</div>` : ""}`;
}

function corridorJointChallengeResult(challenge, report, settled, signing, order) {
  if (!order) return `<p class="guide-note">${tr("本次评审结束。可继续结算后续年份。", "This review is complete. You can settle the following years.")}</p>`;
  const scenario = activeCorridorScenario;
  const project = scenario.cooperation.projects[order.id];
  const open = corridorJointOpening(scenario, order);
  const own = order.id === challenge.project;
  const award = project.partners.map(corridorRegionName).join(tr("与", " and "));
  const title = localized(project.label);
  const payments = signing.ledger.filter(({kind, reference}) => kind === "joint-funding" && reference === order.id);
  const effect = settled && report.cooperation.effects.find(({id}) => id === order.id);
  return `<p class="guide-note" data-challenge-award="${order.id}"><strong>
    ${tr(`${award}已签约`, `${award} signed`)}</strong>
    ${settled && effect?.opened ? tr(`${title}已投运`, `${title} is open`)
      : tr(`${title} · 第 ${open} 年投运`, `${title} · opens in Year ${open}`)}
    ${own ? "" : tr(`。${corridorRegionName(challenge.side)}本次出资 0 点。`, `. ${corridorRegionName(challenge.side)} funded 0 points.`)}</p>
    <dl class="guide-metrics">${payments.map(({from, points}) => `<div data-challenge-paid="${from}">
      <dt>${corridorRegionName(from)} · ${tr("实付", "Paid")}</dt><dd>${budgetPoints(points)}</dd></div>`).join("")}</dl>
    <div class="guide-actions"><button class="secondary" type="button" data-corridor-action="regional-map"
      data-corridor-id="${project.node}">${tr("定位签约工程", "Locate signed project")}</button></div>
    ${effect ? `<h3>${tr("投运年结算", "Opening-year settlement")}</h3>
      <p data-challenge-impact="${effect.deliveries}">${tr(`工程对全网交付的当年影响 ${signedIndex(effect.deliveries)} 批。以下是投运后的用量与上限。`,
        `This project changed network delivery by ${signedIndex(effect.deliveries)} lots this year. Usage and capacity after opening are below.`)}</p>
      ${corridorJointChallengeFlows(report, project)}` : ""}`;
}

function corridorJointChallengePanel(challenge, report, settled) {
  const {signing, order} = corridorJointChallengeAward(challenge);
  const heading = signing ? settled ? tr("投运结算", "Opening-year results") : tr("签约结果", "Review result") : localized(challenge.title);
  const body = signing ? corridorJointChallengeResult(challenge, report, settled, signing, order) : corridorJointChallengeBids(challenge, report);
  return `<section class="corridor-guide corridor-challenge" aria-labelledby="corridor-challenge-heading">
    <header class="guide-welcome-title"><p>${corridorRegionName(challenge.side)} · ${corridorYearLabel(report.year)}</p>
      <h2 id="corridor-challenge-heading" tabindex="-1">${heading}</h2></header>
    ${body}${corridorChallengePlace(report)}
  </section>`;
}

function corridorJointChallengeDock(challenge, report, settled) {
  const {signing, order} = corridorJointChallengeAward(challenge);
  const amount = signing ? order?.contributions[challenge.side] ?? 0 : corridorRun.draft.joint?.contribution ?? 0;
  const step = settled ? tr("已结算投运年", "Opening year settled") : signing ? tr("跟进投运", "Follow construction") : tr("共建评审", "Joint review");
  const label = settled ? tr("继续长局", "Continue campaign") : signing
    ? tr(`结算第 ${report.year} 年`, `Settle Year ${report.year}`) : tr("结算评审", "Settle review");
  return `<div class="dock-turn"><strong>${corridorYearLabel(report.year)} · ${localized(challenge.title)}</strong><small>${step}</small></div>
    <div class="dock-metrics" style="--corridor-metrics:1"><div class="dock-stat">
      <span>${signing ? tr("你已支付", "You paid") : tr("你的出资", "Your contribution")}</span><strong>${budgetPoints(amount)}</strong></div></div>
    <button id="corridor-challenge-next" class="primary advance-button" type="button"
      data-corridor-action="${settled ? "challenge-continue" : "advance"}">${label}</button>`;
}
