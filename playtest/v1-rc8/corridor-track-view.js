function corridorTrackRecordComparison(record, net, reason) {
  const alternative = record.outsideReturn !== null;
  const sentence = alternative
    ? tr(`近期履约为本案 +${format(record.own)} 分，备选项目 +${format(record.rival)} 分。对方将履约分加到预计净收益后比较。`,
      `Recent performance adds +${format(record.own)} to this offer and +${format(record.rival)} to the alternative. The partner compares projected net returns plus these points.`)
    : tr(`近期履约为本案 +${format(record.own)} 分。`, `Recent performance adds +${format(record.own)} to this offer.`);
  return `<p class="fine corridor-track-comparison" data-own-record="${record.own}" data-rival-record="${record.rival}">
    ${sentence}
    ${net === undefined ? "" : corridorTrackRecordTerm(record, net, reason)}
  </p>`;
}

function corridorTrackRecordTerm(record, net, reason) {
  if (record.outsideReturn === null || !(record.own || record.rival)) return "";
  const own = net + record.own;
  const rival = record.outsideReturn + record.rival;
  const changed = !reason && net < record.outsideReturn && own >= rival;
  const displaced = reason === "joint-partner-alternative" && net >= record.outsideReturn;
  return `<small class="corridor-track-term" data-review-value="${own}" data-other-review-value="${rival}">
    ${tr(`对方评审值 ${format(own)}／备选 ${format(rival)}`, `Partner score ${format(own)} / alternative ${format(rival)}`)}
    ${changed ? tr(" · 履约记录使本案达到门槛", " · Track record meets the threshold")
      : displaced ? tr(" · 备选因履约记录得分更高", " · The alternative scores higher with its track record") : ""}
  </small>`;
}

function corridorTrackRecordLabel(entry) {
  const scenario = activeCorridorScenario;
  if (entry.kind === "booking") {
    return localized(scenario.routes[scenario.agreements[entry.id].route].label);
  }
  return localized(scenario.cooperation.projects[entry.id].label);
}

function corridorTrackRecordEvent(entry) {
  if (entry.kind === "booking") {
    const route = activeCorridorScenario.agreements[entry.id].route;
    return `<button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${route}">
      ${corridorTrackRecordLabel(entry)}</button>`;
  }
  const {node} = activeCorridorScenario.cooperation.projects[entry.id];
  return `<button type="button" class="secondary" data-corridor-action="regional-map" data-corridor-id="${node}">
    ${corridorTrackRecordLabel(entry)}</button>`;
}

function corridorTrackRecordPanel(report) {
  const scenario = activeCorridorScenario;
  const {trackRecord: track, projects} = scenario.cooperation;
  const side = corridorRun.side;
  const year = corridorFinished(corridorRun, scenario) ? report.year + 1 : report.year;
  const neighbors = new Set();
  for (const {buyer, seller} of Object.values(scenario.agreements)) {
    if (buyer === side) neighbors.add(seller);
    if (seller === side) neighbors.add(buyer);
  }
  for (const {partners} of Object.values(projects)) {
    if (partners.includes(side)) neighbors.add(partners.find((partner) => partner !== side));
  }
  const records = [...neighbors].map((partner) => ({
    partner, ...corridorTrackRecord(scenario, corridorRun.history, [side, partner], year),
  })).sort((a, b) => b.points - a.points || corridorTie(a.partner, b.partner));
  return `<section class="corridor-track-panel"><h2>${tr("履约记录", "Cooperation track record")}</h2>
    <p>${tr(`近 ${track.window} 年每个履约年为共建评审加 ${track.perYear} 分，最多 ${track.cap} 分。与同一地区累积 ${track.termYears} 个履约年后，可提交两年运力报价。`,
      `Each qualifying year in the last ${track.window} adds ${track.perYear} to joint reviews, up to ${track.cap}. Earn ${track.termYears} years with the same region to offer two-year bookings.`)}</p>
    <details class="corridor-details"><summary>${tr("怎样获得履约年", "How to earn a qualifying year")}</summary>
      <p>${tr("一份预约全部兑现，或一项共建实际增加交付且双方当年净收益都未下降，即为两地记一个履约年。同一对地区每年最多记一次。评审加分只用于对方比较方案，账目仍按协议结算。",
        "A fully used booking earns a year. A joint project also qualifies if it adds deliveries and preserves both regions’ annual net income. Each pair earns at most one year per turn. Review scores guide partner choices. Budgets follow the signed terms.")}</p>
    </details>
    ${records.map(({partner, years, points}) => `<article class="corridor-joint-card" data-track-partner="${partner}" data-track-points="${points}">
      <div class="section-bar"><strong>${corridorRegionName(partner)}</strong>
        <span>${tr(`+${format(points)} 评审分`, `+${format(points)} review score`)}</span></div>
      <p class="fine">${tr(`${years.length} 个履约年`, `${years.length} qualifying ${years.length === 1 ? "year" : "years"}`)}${years.length >= track.termYears
        ? tr(" · 已达到两年报价的履约要求", " · Meets the record requirement for two-year terms") : ""}</p>
      ${years.length ? `<details class="corridor-details"><summary>${tr("查看履约年份和线路", "See qualifying years and routes")}</summary>
        ${years.slice().reverse().map(({year: done, evidence}) => `<div class="corridor-track-year">
          <strong>${corridorYearLabel(done)}</strong>
          ${evidence.map(corridorTrackRecordEvent).join("")}</div>`).join("")}
      </details>` : ""}</article>`).join("")}
  </section>`;
}

function corridorTrackRecordSummary(report, forecast) {
  const evidence = corridorTrackRecordEvidence(activeCorridorScenario, report).filter((entry) => entry.partners.includes(corridorRun.side));
  if (!evidence.length) return "";
  const partners = [...new Set(evidence.map(({partners}) => corridorRegionName(partners.find((side) => side !== corridorRun.side))))];
  const names = partners.join(tr("、", ", "));
  return `<aside class="corridor-regional-notice corridor-track-summary">
    <div><strong>${forecast ? tr("预计形成履约记录", "Track record forecast") : tr("已记入履约", "Track record earned")}</strong>
      <small>${tr(`合作方 ${names}`, `Partners · ${names}`)}</small></div>
    <button type="button" class="secondary" data-corridor-action="cooperation-mode" data-corridor-id="record">
      ${tr("履约记录", "Track record")}</button></aside>`;
}
