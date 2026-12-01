const corridorLongVictories = {trade: ["贸易胜利", "Trade victory"], reserve: ["韧性胜利", "Resilience victory"],
  cooperation: ["共建胜利", "Joint investment victory"], power: ["供电韧性胜利", "Power resilience victory"],
  transit: ["港口枢纽胜利", "Port hub victory"]};

function corridorGoalGate(met, forecast = false) {
  const label = forecast ? met ? tr("预计达标", "On target") : tr("预计未达标", "Below target")
    : met ? tr("达标", "Met") : tr("未达标", "Missed");
  return `<span class="corridor-goal-gate" data-goal-gate="${met ? "met" : "missed"}">${label}</span>`;
}

function corridorAssessmentValue(id, check) {
  if (id === "power") return tr(`基本用电 ${check.essential}／${check.essentialDemand} · 产业 ${check.industry}／${corridorPowerUnits(check.target)}`,
    `Essential ${check.essential}/${check.essentialDemand} · Industry ${check.industry}/${corridorPowerUnits(check.target)}`);
  const amount = `${format(check.value)} / ${corridorBatches(check.target)}`;
  if (id === "transit" && !check.ready) return `${amount} · ${tr("枢纽未投运", "Hub still under development")}`;
  return check.formatTarget === undefined ? amount : amount + tr(` · 单类最低 ${check.formatValue}／${check.formatTarget}`,
    ` · Lowest cargo type ${check.formatValue}/${check.formatTarget}`);
}

function corridorLongGoals(outcome) {
  const {strategy, goals} = activeCorridorScenario;
  const role = strategy.roles[corridorRun.side];
  const local = role.measure === null ? tr("大士港处理量", "Tuas throughput") : tr("本地交付", "local deliveries");
  const tradeMeasure = role.tradeMeasure ? tr("本地成品与部件交付", "local deliveries of finished goods and components")
    : role.reserveMeasure ? tr("本地集装箱交付", "local container deliveries") : local;
  const reserveMeasure = role.reserveMeasure ? tr("本地两类货物交付之和", "combined local deliveries") : local;
  const years = strategy.checkYears.map(corridorCalendarYear).join(tr("、", ", "));
  const checked = activeCorridorScenario.calendarStart ? tr(`${years} 年`, years) : tr(`第 ${years} 年`, `Years ${years}`);
  const tradeTech = localized(strategy.technologies.trade.label);
  const reserveTech = localized(strategy.technologies.reserve.label);
  const victories = strategy.victories ?? corridorLongVictories;
  const ownCooperation = outcome.cooperation?.filter(({net}) => Object.hasOwn(net, corridorRun.side));
  return `<div class="corridor-long-goals">
    <div class="corridor-limit"><span><b>${localized(victories.trade)}</b><small>${tr(`完成${tradeTech}。末四年${tradeMeasure}合计达到目标。`,
      `Complete ${tradeTech}. Reach the total for ${tradeMeasure} over the final four years.`)}</small></span>
      <strong>${outcome.trade.value} / ${outcome.trade.target}</strong></div>
    <div class="corridor-limit"><span><b>${localized(victories.reserve)}</b><small>${tr(`完成${reserveTech}。${checked}的${reserveMeasure}均需达标。`,
      `Complete ${reserveTech}. Reach the minimum for ${reserveMeasure} in ${checked}.`)}</small></span>
      <strong>${outcome.reserve.value ?? "—"} / ${outcome.reserve.target}</strong></div>
    ${outcome.reserve.formatTarget !== undefined ? `<div class="corridor-limit"><span>${tr("检修年份每类货物的最低交付", "Fewest local lots of either format in the assessment years")}</span>
      <strong>${outcome.reserve.formatValue ?? "—"} / ${outcome.reserve.formatTarget}</strong></div>` : ""}
    ${ownCooperation ? `<div class="corridor-limit"><span><b>${localized(corridorLongVictories.cooperation)}</b>
      <small>${tr("至少一项共建工程累计增加成品交付，双方均收回出资和维护成本。",
        "At least one joint project adds final deliveries and recovers funding and upkeep for both regions.")}</small></span>
      <strong>${ownCooperation.filter(({recovered}) => recovered).length} / 1</strong></div>` : ""}
    ${outcome.power ? `<div class="corridor-limit"><span><b>${localized(corridorLongVictories.power)}</b>
      <small>${tr(`${checked}须满足全部基本用电并达到产业供电目标。已满足基本用电 ${outcome.power.covered}／${outcome.power.years} 年。`,
        `Meet all essential needs and the industry power target in ${checked}. Essential needs met in ${outcome.power.covered} of ${outcome.power.years} years.`)}</small></span>
      <strong>${outcome.power.value ?? "—"} / ${outcome.power.target}</strong></div>` : ""}
    <p class="fine">${tr(`各路线均要求末四年全网交付率达到 ${goals.deliveryPercent}%，且各地期末预算非负。`,
      `All paths require ${goals.deliveryPercent}% network delivery over the final four years and solvent closing balances in every region.`)}</p>
    ${ownCooperation ? corridorJointGoalTotals(ownCooperation) : ""}
  </div>`;
}

function corridorLongCard(kind, id, entry) {
  const technology = kind === "technology";
  const year = corridorYear(corridorRun);
  const staged = corridorRun.draft[kind] === id;
  const order = technology && corridorRun.research.find((choice) => choice.owner === corridorRun.side && choice.id === id);
  const end = order ? corridorResearchEnd(activeCorridorScenario, order) : year + (entry.years ?? 1) - 1;
  const reason = technology ? corridorResearchReason(activeCorridorScenario, corridorRun, corridorRun.side, id) : corridorPolicyReason(activeCorridorScenario, corridorRun, id);
  const completion = tr(`${corridorYearLabel(end)}投用`, `Ready in ${corridorYearLabel(end)}`);
  const status = order ? end <= corridorRun.completedYears ? tr("已投用", "Operational") : tr("研究中", "Researching") + " · " + completion
    : entry.opens > year ? tr(`${corridorYearLabel(entry.opens)}开放`, `Opens in ${corridorYearLabel(entry.opens)}`)
    : staged ? technology ? tr("已安排", "Planned") + " · " + completion : tr("已安排 · 仅本年", "Planned · this year")
    : reason ? corridorReasonText(reason) : technology ? completion : tr("仅本年生效", "This year only");
  const action = technology ? staged ? "cancel-research" : "research" : staged ? "clear-policy" : "policy";
  const verb = staged ? tr("撤回", "Withdraw") : technology ? tr("安排研究", "Plan research") : tr("采用政策", "Adopt policy");
  return `<article id="corridor-${kind}-${id}" tabindex="-1" class="project-card corridor-project ${staged ? "corridor-staged" : ""}">
    <header><strong>${localized(entry.label)}</strong><span>${budgetPoints(entry.cost)}</span></header>
    <p>${localized(entry.detail)}</p><small>${status}</small>
    ${order ? "" : `<div class="project-actions"><button class="${staged ? "secondary" : "primary"}" type="button"
      data-corridor-action="${action}" data-corridor-id="${id}" ${reason && !staged ? "disabled" : ""}>${verb}</button></div>`}
  </article>`;
}

function focusCorridorTechnology(id) {
  const card = document.getElementById("corridor-technology-" + id);
  const options = card?.closest("details");
  if (options) options.open = true;
  focusCorridorInspectorControl(card?.querySelector("button:not(:disabled)") ?? card, card);
}

function corridorLongPanel(report) {
  const scenario = activeCorridorScenario;
  const year = Math.min(scenario.years, corridorYear(corridorRun));
  const phase = corridorPhase(scenario, year);
  const role = scenario.strategy.roles[corridorRun.side];
  const tech = Object.entries(scenario.strategy.technologies).map(([id, entry]) => corridorLongCard("technology", id, entry)).join("");
  const policies = Object.entries(scenario.strategy.policies).map(([id, entry]) => corridorLongCard("policy", id, entry)).join("");
  if (corridorView.goal) {
    const canCompare = corridorStrategyOptions(scenario, corridorRun).length > 0;
    return `${corridorGoalPanel(report, phase, canCompare)}
      <details class="corridor-details corridor-goal-unlocks" ${corridorRun.draft.technology ? "open" : ""}>
        <summary>${tr("科技研究", "Technology")}</summary><div class="project-list corridor-projects">${tech}</div></details>
      <details class="corridor-details corridor-goal-unlocks" ${corridorRun.draft.policy ? "open" : ""}>
        <summary>${tr("年度政策", "Annual policy")}</summary><div class="project-list corridor-projects">${policies}</div></details>`;
  }
  return `<h2>${localized(phase.label)}</h2><p class="subhead">${localized(phase.summary)}</p>
    <p class="fine">${tr("主要通道", "Primary corridor")} · ${localized(scenario.limits[role.primary])}
      ${role.backup !== role.primary ? ` · ${tr("备用能力", "Reserve capacity")} · ${localized(scenario.limits[role.backup])}` : ""}</p>
    <details class="corridor-details" ${year < 9 ? "open" : ""}><summary>${scenario.power?.grids[corridorRun.side] ? tr("四种胜利方向", "Four victory paths")
      : scenario.cooperation ? tr("三种胜利方向", "Three victory paths")
      : tr("两种胜利方向", "Two victory paths")}</summary>
      ${corridorLongGoals(corridorOutcome(corridorRun, scenario))}</details>
    <h3>${tr("科技研究", "Technology")}</h3><div class="project-list corridor-projects">${tech}</div>
    <h3>${tr("年度政策", "Annual policy")}</h3><div class="project-list corridor-projects">${policies}</div>`;
}

function corridorLongReport(report) {
  const {policy, ordered, finished} = report.operations;
  if (!policy && !ordered.length && !finished.length) return "";
  const {technologies, policies} = activeCorridorScenario.strategy;
  const technologyRow = ({id, owner}, status) => `<li>${corridorRegionName(owner)} · ${localized(technologies[id].label)} · ${status}</li>`;
  return `<details class="corridor-details"><summary>${tr("科技和政策执行", "Research and policy applied")}</summary><ul>
    ${ordered.map((row) => technologyRow(row, tr("开始研究", "Started"))).join("")}
    ${finished.map((row) => technologyRow(row, tr("本年投用", "Ready this year"))).join("")}
    ${policy ? `<li>${corridorRegionName(policy.owner)} · ${localized(policies[policy.id].label)} · ${budgetPoints(policies[policy.id].cost)}</li>` : ""}
    </ul></details>`;
}
