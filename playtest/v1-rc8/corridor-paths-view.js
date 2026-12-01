const corridorFacilityCatalogs = new WeakMap();
const corridorFirstBuildForecasts = new WeakMap();
const corridorWorksiteStyles = {
  available: {color: "#9ed4c9", fill: .14},
  scheduled: {color: "#f4d991", fill: .29},
  building: {color: "#f4b779", fill: .48},
  operating: {color: "#87d3ba", fill: .34},
};

function corridorFacilityCatalog(scenario, node) {
  if (!corridorFacilityCatalogs.has(scenario)) {
    const sites = new Map();
    const add = (id, project, key, joint) => {
      if (!sites.has(project.node)) sites.set(project.node, new Map());
      const plots = sites.get(project.node);
      if (!plots.has(key)) plots.set(key, {key, index: plots.size, joint, choices: []});
      plots.get(key).choices.push(id);
    };
    for (const [id, project] of Object.entries(scenario.projects)) add(id, project, "plot/" + project.plot, false);
    for (const [id, project] of Object.entries(scenario.cooperation?.projects ?? {})) {
      if (!project.qualification) add(id, project, "joint/" + id, true);
    }
    corridorFacilityCatalogs.set(scenario, sites);
  }
  return corridorFacilityCatalogs.get(scenario).get(node);
}

function corridorFacilityWorksites(scenario, run, report, node, {fromProjection = false} = {}) {
  const plots = corridorFacilityCatalog(scenario, node);
  if (!plots) return [];
  const fromReport = fromProjection || report.year <= run.completedYears;
  const asOf = fromReport ? report.year : run.completedYears;
  const standby = fromReport ? report.projectStandby : run.draft.standby;
  const staged = new Map();
  const record = (order, joint, scheduled = false) => {
    const project = joint ? scenario.cooperation.projects[order.id] : scenario.projects[order.id];
    if (project.node !== node || project.qualification) return;
    const key = joint ? "joint/" + order.id : "plot/" + project.plot;
    const opens = joint ? corridorJointOpening(scenario, order) : corridorProjectYear(scenario, order);
    const phase = scheduled ? "scheduled" : opens <= asOf ? "operating" : "building";
    staged.set(key, {...plots.get(key), choices: [order.id], phase, opens, ...(!joint && standby === order.id ? {standby: true} : {})});
  };
  for (const order of fromReport ? report.projects : run.projects) record(order, false);
  for (const order of (fromReport ? report.cooperation?.jointProjects : run.jointProjects) ?? []) record(order, true);
  if (!fromReport) {
    if (run.draft.project) record({id: run.draft.project, year: report.year}, false, true);
    if (run.draft.joint) record({id: run.draft.joint.id, year: report.year}, true, true);
    for (const [key, plot] of plots) {
      if (plot.joint || staged.has(key)) continue;
      const choices = plot.choices.filter((id) => !corridorProjectReason(run, run.side, id, scenario));
      if (choices.length) staged.set(key, {...plot, choices, phase: "available"});
    }
  }
  return [...staged.values()].sort((a, b) => a.index - b.index);
}

function corridorWorksiteLabel(site) {
  if (site.key === "plot/development-yard" && site.phase === "available") return tr("基地开发地块", "Base development plot");
  if (site.choices.length > 1) return tr(`同一地块 · ${site.choices.length} 项方案`, `Shared plot · ${site.choices.length} plans`);
  const [id] = site.choices;
  const scenario = activeCorridorScenario;
  const project = site.joint ? scenario.cooperation.projects[id] : corridorProject(scenario, id, corridorRun);
  return localized(project.label);
}

function corridorWorksiteStatus(site) {
  if (site.standby) return corridorProjectOperationLabel(true);
  const phase = {available: ["可建设", "Available"], scheduled: site.joint ? ["拟共建", "Proposed"] : ["已安排", "Scheduled"],
    building: ["在建", "In construction"], operating: ["已投运", "Operating"]};
  return localized(phase[site.phase]);
}

function corridorProjectOperationLabel(standby) {
  return standby ? tr("本年待命", "On standby") : tr("运营中", "Operating");
}

function corridorProjectOperationBrief() {
  const order = corridorOperableExpansion(activeCorridorScenario, corridorRun);
  if (!order) return "";
  const standby = corridorRun.draft.standby === order.id;
  return `<div class="corridor-local-decision" data-project-operation-plan="${standby ? "standby" : "operate"}">
    <span><strong>${localized(corridorProject(activeCorridorScenario, order.id, corridorRun).label)}</strong><small>${corridorProjectOperationLabel(standby)}</small></span>
    <button class="secondary" type="button" id="corridor-operation-preview" data-corridor-action="open-planner"
      data-corridor-id="project-operations">${tr("比较运营", "Compare operations")}</button></div>`;
}

function corridorProjectOperationReport(report) {
  if (report.year > corridorRun.completedYears) return "";
  const {projectStandby} = report;
  const since = corridorRun.history[report.year - 2]?.projectStandby;
  const id = projectStandby ?? since;
  if (!id) return "";
  const name = localized(corridorProject(activeCorridorScenario, id, corridorRun).label);
  const text = projectStandby ? tr(`${name}在本年待命。`, `${name} was on standby this year.`)
    : tr(`${name}在本年恢复运营。`, `${name} resumed operation this year.`);
  return `<p class="corridor-explanation" data-project-operation-settled="${projectStandby ? "standby" : "resumed"}">${text}</p>`;
}

function corridorWorksiteUsage(scenario, flow, id) {
  const generator = Object.values(flow.power?.grids ?? {}).find(({generation}) => Object.hasOwn(generation, id));
  if (generator) return {used: generator.generation[id], capacity: flow.limits[id]};
  const link = Object.keys(flow.power?.links ?? {}).find(key => scenario.power.links[key].limit === id);
  if (link) return flow.power.links[link];
  return {used: flow.used[id], capacity: flow.limits[id]};
}

function corridorWorksitePower(site, project, report) {
  if (site.phase !== "operating" || !project.powerEfficiency) return "";
  const scenario = activeCorridorScenario;
  const {owner, limit} = scenario.nodes[project.node];
  const config = scenario.power?.grids[owner];
  const grid = config && config.gate === limit && report.flow.power?.grids[owner];
  if (!grid) return "";
  const {used, capacity} = corridorWorksiteUsage(scenario, report.flow, limit);
  const shortage = grid.industryDemand - grid.industry;
  const next = corridorYear(corridorRun);
  const canBuild = shortage > 0 && !site.standby && owner === corridorRun.side &&
    report.year >= corridorRun.completedYears && next <= scenario.years;
  const alternative = canBuild && Object.entries(scenario.projects).find(([id, build]) =>
    build.node === config.node && build.years === 1 && config.plants.some(({limit}) => build.limits?.[limit] > 0) &&
    !corridorProjectReason(corridorRun, owner, id, scenario))?.[0];
  const ratio = (a, b) => `${format(a)} / ${format(b)}`;
  const turn = corridorYearLabel(next);
  return `<div class="corridor-worksite-power" data-worksite-power-year="${report.year}" data-power-shortfall="${shortage}">
    <span><small title="${tr("已处理／可用运力（批）", "Lots handled / available capacity")}">${tr("港口装卸", "Handling")}</small>
      <strong data-worksite-handling>${ratio(used, capacity)}</strong></span>
    <span><small title="${tr("产业供电／需求（单位）", "Industrial supply / demand (units)")}">${shortage
      ? tr("供电受限", "Power short") : tr("产业供电", "Industry power")}</small>
      <strong data-worksite-power>${ratio(grid.industry, grid.industryDemand)}</strong></span>
    ${alternative ? `<button class="secondary" type="button" id="corridor-worksite-power-compare"
      data-corridor-action="open-planner" data-corridor-id="power" data-corridor-option="build/${escape(alternative)}"
      data-corridor-origin="worksite-power" aria-label="${tr(`比较${turn}供电`, `Compare power in ${turn}`)}">${tr("比较供电", "Power plan")}</button>` : ""}
  </div>`;
}

function corridorWorksiteEffects(site, report) {
  if (site.phase === "available") return "";
  const scenario = activeCorridorScenario;
  const [id] = site.choices;
  const project = site.joint ? scenario.cooperation.projects[id] : corridorProject(scenario, id, corridorRun);
  const limits = Object.entries((site.joint ? project.gains : project.limits) ?? {});
  const rates = Object.values(project.rates ?? {});
  const relief = Object.entries(project.relief ?? {}).map(([id, gain]) =>
    tr(`${localized(scenario.limits[id])}减容时最多恢复 ${format(gain)} 单位`,
      `Restore up to ${format(gain)} units if ${localized(scenario.limits[id])} is disrupted`));
  const timing = site.phase === "operating" ? tr(`${corridorYearLabel(site.opens)}投运`, `Opened in ${corridorYearLabel(site.opens)}`)
    : tr(`预计${corridorYearLabel(site.opens)}投运`, `Expected in ${corridorYearLabel(site.opens)}`);
  const through = Math.min(report.year, corridorRun.completedYears);
  const review = scenario.id === mainCorridorScenarioId && !site.joint && site.phase === "operating" &&
    corridorOperatingProject(scenario, corridorRun, through, site.choices[0]);
  const stocks = site.phase === "scheduled" ? Object.entries(report.flow.stock ?? {}).filter(([key, row]) =>
    row.owner === corridorRun.side && project.limits?.[scenario.warehouses[key].limit] > 0) : [];
  return `<div class="corridor-worksite-effects" data-worksite-phase="${site.phase}">
    <h3 id="corridor-worksite-heading" tabindex="-1">${corridorWorksiteLabel(site)}</h3>
    <p class="fine">${corridorWorksiteStatus(site)} · ${timing}</p>
    ${corridorWorksitePower(site, project, report)}
    ${limits.length ? `<p class="fine">${tr("设计增量 · 本回合已用／上限", "Design gain · Turn use / limit")}</p>
      ${limits.map(([id, gain]) => {
        const {used, capacity} = corridorWorksiteUsage(scenario, report.flow, id);
        return `<div class="corridor-limit" data-worksite-limit="${id}">
          <span>${localized(scenario.limits[id])} ${signedIndex(gain)}</span>
          <strong>${format(used)} / ${format(capacity)}</strong></div>`;
      }).join("")}` : ""}
    ${rates.length ? `<p class="fine">${tr("相关运费费率变化（点／批）", "Affected freight rate changes (pts / lot)")} ·
      ${rates.map(signedIndex).join(" · ")}</p>` : ""}
    ${relief.length ? `<p class="fine">${relief.join(tr("，", ", "))}</p>` : ""}
    ${stocks.map(([key]) => `<button class="secondary" type="button" data-corridor-action="open-planner" data-corridor-id="stock"
      data-corridor-warehouse="${key}">${tr("比较补库方案", "Compare replenishment")}</button>`).join("")}
    ${review ? corridorProjectPerformanceButton(review.id, through) : ""}
  </div>`;
}

function corridorProjectPerformanceButton(id, year) {
  const name = localized(corridorProject(activeCorridorScenario, id, corridorRun).label);
  return `<button type="button" class="secondary" data-corridor-action="project-impact" data-corridor-id="${id}"
    data-corridor-year="${year}" aria-label="${escape(tr(`查看${name}的累计贡献`, `Review performance of ${name}`))}">
    ${tr("投运收益", "Project performance")}</button>`;
}

function corridorProjectPerformanceBrief(report) {
  if (report.year > corridorRun.completedYears) return "";
  const scenario = activeCorridorScenario;
  const projects = report.projects.filter(order => order.owner === corridorRun.side && corridorProjectYear(scenario, order) <= report.year);
  if (!projects.length) return "";
  return `<details class="corridor-details corridor-contract-panel" data-project-performance>
    <summary>${tr("本地工程成效", "Local project performance")} · ${format(projects.length)}</summary>
    ${[...projects].reverse().map(order => `<div class="corridor-limit" data-performance-project="${order.id}">
      <span><strong>${localized(corridorProject(scenario, order.id, corridorRun).label)}</strong>
        <small>${tr(`${corridorYearLabel(corridorProjectYear(scenario, order))}投运`, `Opened in ${corridorYearLabel(corridorProjectYear(scenario, order))}`)}</small></span>
      ${corridorProjectPerformanceButton(order.id, report.year)}</div>`).join("")}</details>`;
}

function corridorFacilityWorksitePanel(works, report, selected) {
  if (!works.length) return "";
  return `<section class="corridor-worksites" aria-label="${tr("工程地块示意", "Schematic project plots")}">
    <div class="section-bar"><h3>${tr("工程地块示意", "Schematic project plots")}</h3>
      ${selected ? `<button class="secondary" type="button" data-corridor-action="facility-plots-all">${tr("所有地块", "All plots")}</button>` : ""}</div>
    <div class="corridor-worksite-list">${works.map((site) => `<button type="button" class="corridor-worksite-card"
      data-corridor-action="facility-plot" data-corridor-id="${site.key}" data-worksite-status="${site.phase}"
      aria-pressed="${selected?.key === site.key}" style="--worksite-color:${corridorWorksiteStyles[site.phase].color}">
      <span>${corridorWorksiteLabel(site)}</span><strong>${corridorWorksiteStatus(site)}</strong>
    </button>`).join("")}</div>
    ${selected ? corridorWorksiteEffects(selected, report) : ""}
  </section>`;
}

function corridorPathEffects(project) {
  const labels = activeCorridorScenario.limits;
  const capacity = Object.entries(project.limits).map(([id, amount]) => `${localized(labels[id])} +${format(amount)}`);
  const protection = Object.entries(project.relief ?? {}).map(([id, amount]) =>
    tr(`${localized(labels[id])}受限时保住最多 ${format(amount)} 单位`, `Offset up to ${format(amount)} capacity lost at ${localized(labels[id])}`));
  return `<p class="corridor-path-capacity">${capacity.join(" · ")}</p>
    ${protection.length ? `<p class="corridor-path-protection">${protection.join(tr("，", ", "))}</p>` : ""}`;
}

function corridorPathStage(id, order, expansion, compact = false) {
  const scenario = activeCorridorScenario;
  const project = corridorProject(scenario, id, corridorRun);
  const year = corridorYear(corridorRun);
  const staged = corridorRun.draft.project === id;
  const finished = corridorFinished(corridorRun, scenario);
  const opening = corridorProjectYear(scenario, order ?? {id, year});
  const reason = order || staged || finished ? null : corridorProjectReason(corridorRun, corridorRun.side, id, scenario);
  const when = tr(`${corridorYearLabel(opening)}投运`, `Opens in ${corridorYearLabel(opening)}`);
  const operating = order && opening <= corridorRun.completedYears;
  const status = operating ? tr("已投运", "Operating")
    : order ? tr(`在建 · ${when}`, `In construction · ${when}`)
    : staged ? tr(`已安排 · ${when}`, `Scheduled · ${when}`)
    : finished ? tr("本局已结算", "Campaign complete")
    : reason === "locked" ? tr(`${corridorYearLabel(project.available)}可安排`, `Available in ${corridorYearLabel(project.available)}`)
    : reason ? corridorReasonText(reason) : when;
  const action = staged ? "cancel" : "order";
  const verb = staged ? tr("撤回安排", "Withdraw plan")
    : expansion ? tr("安排二期", "Schedule expansion") : tr("选择这条路线", "Choose this path");
  return `<div class="corridor-path-stage" data-path-project="${id}">
    ${compact ? "" : `<div class="section-bar"><strong>${expansion ? tr("二期", "Phase two") : tr("一期", "Phase one")} · ${localized(project.label)}</strong>
      <span>${budgetPoints(project.cost)}</span></div>`}
    ${project !== scenario.projects[id] ? `<p class="fine">${localized(project.detail)}</p>` : ""}
    ${corridorPathEffects(project)}
    <small>${tr(`工期 ${project.years} 年 · 每年维护 ${budgetPoints(project.upkeep)}`,
      `${project.years} year${project.years === 1 ? "" : "s"} to build · ${budgetPoints(project.upkeep)} yearly upkeep`)}</small>
    <div class="project-actions"><span class="project-status${operating ? " corridor-path-online" : ""}">${status}</span>
      ${order || finished ? "" : `<button class="${staged ? "secondary" : "primary"}" type="button" data-corridor-action="${action}"
        data-corridor-id="${id}" ${reason ? "disabled" : ""}>${verb}</button>`}</div>
  </div>`;
}

function corridorExpansionButton(compact = false, alternativeYear) {
  return `<button class="secondary" id="corridor-expansion-preview" type="button" data-corridor-action="open-planner"
    data-corridor-id="expansion"${alternativeYear ? ` data-corridor-option="expansion/${alternativeYear}"` : ""}>
    ${compact ? tr("比较开工时机", "Compare timing") : tr("比较二期开工", "Compare expansion timing")}</button>`;
}

function corridorExpansionTargetLabel(year) {
  return year === null ? tr("仅建设一期", "Phase one only")
    : tr(`目标 ${corridorYearLabel(year)}开工`, `Target start ${corridorYearLabel(year)}`);
}

const corridorExpansionPrefersComparison = ({phaseTwoYear}, {year, canStart, staged}) =>
  phaseTwoYear === null || phaseTwoYear > year || !canStart && !staged;

function corridorExpansionBrief({id}) {
  return `<div class="corridor-local-decision corridor-expansion-entry">
    <span><strong>${tr("二期投资", "Phase-two investment")}</strong><small>${localized(corridorProject(activeCorridorScenario, id, corridorRun).label)}</small></span>
    ${corridorExpansionButton()}</div>`;
}

function corridorOpeningPlanBrief(challenge) {
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const plan = corridorOpeningPlan(scenario, run);
  if (!plan || corridorFinished(run, scenario)) return "";
  const {phaseTwo, phaseTwoYear, expansion, research, specialization, nextStudy} = plan;
  const {strategy: {technologies}} = scenario;
  const year = corridorYear(run);
  const opening = challenge?.openingPlan;
  const expansionStaged = run.draft.project === phaseTwo;
  const expansionOrder = expansion ?? (expansionStaged ? {id: phaseTwo, year} : null);
  const work = corridorProject(scenario, phaseTwoYear === null && !expansionOrder ? plan.foundation : phaseTwo, run);
  const opportunity = corridorExpansionOpportunity(scenario, run);
  const target = corridorExpansionTargetLabel(phaseTwoYear);
  let expansionStatus = "";
  if (expansionOrder) {
    const opens = corridorYearLabel(corridorProjectYear(scenario, expansionOrder));
    expansionStatus = expansionStaged ? tr(`已安排 · ${opens}投运`, `Scheduled · Opens in ${opens}`)
      : tr(`已于${corridorYearLabel(expansionOrder.year)}开工 · ${opens}投运`,
        `Started ${corridorYearLabel(expansionOrder.year)} · Opens in ${opens}`);
  } else if (phaseTwoYear !== null && year >= phaseTwoYear) {
    const reason = corridorProjectReason(run, run.side, phaseTwo, scenario);
    expansionStatus = reason ? corridorReasonText(reason) : tr("本年可开工", "Can start this year");
  }
  const expansionAction = opportunity && opportunity.id === phaseTwo
    ? corridorExpansionPrefersComparison(plan, opportunity) ? corridorExpansionButton(true, opening?.alternativeYear)
      : `<button type="button" class="secondary" data-corridor-action="advance-expansion">${tr("查看工地", "View site")}</button>` : "";
  let studyStatus = "";
  if (specialization) {
    const name = localized(technologies[specialization.id].label);
    const ready = corridorYearLabel(corridorResearchEnd(scenario, specialization));
    studyStatus = specialization.id === research ? tr(`${ready}投用`, `Ready in ${ready}`)
      : tr(`改选 ${name} · ${ready}投用`, `Switched to ${name} · Ready in ${ready}`);
  } else if (nextStudy) {
    const name = localized(technologies[nextStudy.id].label);
    if (run.draft.technology === nextStudy.id) studyStatus = tr(`${name}已安排`, `${name} scheduled`);
    else if (year < nextStudy.year) {
      const earliest = corridorYearLabel(nextStudy.year);
      studyStatus = tr(`${name}最早 ${earliest}安排`, `${name} from ${earliest}`);
    } else {
      const reason = corridorResearchReason(scenario, run, run.side, nextStudy.id);
      studyStatus = `${name} · ${reason ? corridorReasonText(reason) : tr("本年可安排", "Available this year")}`;
    }
  }
  return `<section class="corridor-opening-plan" data-opening-plan aria-labelledby="corridor-opening-plan-heading">
    <h3 id="corridor-opening-plan-heading" tabindex="-1"${opening ? ' class="visually-hidden"' : ""}>${tr("发展计划", "Development plan")}</h3>
    <div class="corridor-local-decision" data-opening-plan-expansion="${phaseTwoYear ?? "none"}"><span>
      <strong>${localized(work.label)}</strong><small>${[target, expansionStatus].filter(Boolean).join(" · ")}</small></span>
      ${expansionAction}</div>
    ${opening ? `<p class="fine corridor-opening-plan-brief">${localized(opening.brief)}</p>` : ""}
    ${research ? `<div class="corridor-local-decision" data-opening-plan-research="${nextStudy?.id ?? research}"><span>
      <strong>${localized(technologies[research].label)}</strong><small>${studyStatus}</small></span>
      ${nextStudy && year >= nextStudy.year ? `<button type="button" class="secondary" data-corridor-action="opening-plan-research"
        data-corridor-id="${nextStudy.id}">${tr("查看研究", "View research")}</button>` : ""}</div>` : ""}
  </section>`;
}

function focusCorridorOpeningPlan() {
  if (!corridorOpeningPlan(activeCorridorScenario, corridorRun) ||
      !["plan", "report"].includes(corridorView.tab) || corridorFinished(corridorRun, activeCorridorScenario)) return;
  if (corridorView.tab !== "plan") {
    Object.assign(corridorView, {tab: "plan", year: null, layer: "flow", selection: null});
    state.open = true;
    renderCorridor();
  }
  const heading = $("#corridor-opening-plan-heading");
  focusCorridorInspectorControl(heading, heading?.closest("[data-opening-plan]"));
}

function focusCorridorOpeningPlanResearch(id) {
  const plan = corridorOpeningPlan(activeCorridorScenario, corridorRun);
  if (corridorView.tab !== "plan" || plan?.nextStudy?.id !== id ||
      corridorYear(corridorRun) < plan.nextStudy.year) return;
  Object.assign(corridorView, {tab: "strategy", year: null, selection: null});
  state.open = true;
  renderCorridor();
  focusCorridorTechnology(id);
}

function corridorDevelopmentPanel(paths, opening = false) {
  const scenario = activeCorridorScenario;
  const orders = new Map(corridorRun.projects.filter(({owner}) => owner === corridorRun.side).map((order) => [order.id, order]));
  const selected = paths.find(({projects}) => orders.has(projects[0]));
  const drafted = paths.find(({projects}) => projects.includes(corridorRun.draft.project));
  const site = localized(scenario.nodes[scenario.projects[paths[0].projects[0]].node].label);
  const clearDraft = {...corridorRun, draft: {...corridorRun.draft, project: null}};
  const comparable = !selected && paths.every(({projects}) => !corridorProjectReason(clearDraft, corridorRun.side, projects[0], scenario));
  const expansion = selected && scenario.id === mainCorridorScenarioId && corridorExpansionOpportunity(scenario, corridorRun);
  const chosenPath = selected && localized(corridorPathLabel(scenario, selected, corridorRun));
  const plan = expansion && corridorOpeningPlan(scenario, corridorRun);
  const planOffersComparison = plan && corridorExpansionPrefersComparison(plan, expansion);
  const choice = drafted && !selected ? `<p class="corridor-path-selection" role="status">${tr("本年已安排一期。结算前可撤回。", "Phase one is planned. You can withdraw before settlement.")}</p>` : "";
  return `<section class="corridor-paths" aria-labelledby="corridor-paths-heading">
    <div class="section-bar corridor-paths-header"><h3 id="corridor-paths-heading" tabindex="-1">${opening
      ? tr("首项工程", "First investment") : tr("发展路线", "Development paths")}</h3>
      ${comparable ? `<button class="${opening ? "primary" : "secondary"}" type="button" data-corridor-action="open-planner"
        data-corridor-id="paths">${opening ? tr("对比两项工程", "Compare projects") : tr("对比一期", "Compare phase one")}</button>`
        : expansion && !planOffersComparison ? corridorExpansionButton() : ""}</div>
    <p class="fine corridor-path-site">${selected ? tr(`已为${site}选择「${chosenPath}」。`, `First investment at ${site} · ${chosenPath}`)
      : tr(`${site}两案共用用地，一期结算后锁定路线。`, `One site at ${site}. Phase one commits the path at settlement.`)}</p>
    ${choice}
    ${(selected ? [selected] : paths).map((path) => {
      const {id, projects: [foundation, expansion]} = path;
      const final = corridorProject(scenario, expansion, corridorRun);
      return `<article class="corridor-path${drafted?.id === id || selected?.id === id ? " corridor-path-selected" : ""}" data-development-path="${id}">
        <div class="section-bar corridor-path-title"><h4>${localized(corridorPathLabel(scenario, path, corridorRun))}</h4>
          ${selected ? "" : `<span>${budgetPoints(scenario.projects[foundation].cost)}</span>`}</div>
        ${corridorPathStage(foundation, orders.get(foundation), false, !selected)}
        ${selected ? corridorPathStage(expansion, orders.get(expansion), true) :
          `<details class="corridor-details corridor-path-next">
            <summary>${tr(`查看二期 · ${corridorYearLabel(final.available)}起`, `Phase two · From ${corridorYearLabel(final.available)}`)}</summary>
            <p class="fine">${localized(final.detail)}</p>${corridorPathEffects(final)}
          </details>`}
      </article>`;
    }).join("")}
  </section>`;
}

function corridorHasHazardFacilityScene(node) {
  return corridorFacilityScene(node) && Boolean(corridorTerminalSites[node] || atlasWorksiteFootprints[node]);
}

function corridorHazardFacility(report) {
  const selection = corridorView.selection;
  return corridorView.tab === "capacity-impact" && corridorView.capacityReview?.kind === "hazard" &&
    selection?.hazardFacility && selection.id === report?.hazard?.node ? selection.id : null;
}

function corridorHazardFacilityStages(node, report) {
  const {rules, id} = report.hazard;
  const exposed = activeCorridorScenario.naturalHazards[rules].sites[id].loss;
  return [...new Set([...(corridorTerminalSites[node]?.stages ?? []), ...Object.keys(exposed)])];
}

function openCorridorHazardFacility(node) {
  const review = corridorView.capacityReview;
  if (review?.kind !== "hazard" || corridorViewedReport()?.hazard?.node !== node || !corridorHasHazardFacilityScene(node)) return false;
  const inspected = review.inspectionOrigin;
  if (!corridorView.selection?.hazardFacility) {
    review.facilityOrigin = {...corridorTerminalSnapshot(), scroll: $("#inspector").scrollTop};
    corridorView.selection = inspected?.selection ?? {type: "corridor-node", id: node, hazardFacility: true};
  }
  state.open = true;
  if (inspected) {
    delete review.inspectionOrigin;
    restoreCorridorTerminalSnapshot(inspected);
    $("#inspector").scrollTop = inspected.scroll;
  } else {
    renderCorridor();
    frameCorridorFacility(node, null);
  }
  requestCorridorTerminal(node);
  focusCorridorInspectorControl($("#corridor-hazard-facility-heading"));
  return true;
}

function selectCorridorHazardFacilityStage(node, stage) {
  if (corridorView.tab !== "capacity-impact") return false;
  const report = corridorViewedReport();
  if (corridorHazardFacility(report) !== node) return false;
  if (!corridorHazardFacilityStages(node, report).includes(stage)) return true;
  corridorView.selection = {...corridorView.selection, terminalStage: stage};
  renderCorridor({keepScroll: true});
  focusCorridorInspectorControl($(`[data-hazard-facility-stage="${CSS.escape(stage)}"]`));
  return true;
}

function returnCorridorHazardFacility() {
  const review = corridorView.capacityReview;
  const origin = review?.facilityOrigin;
  if (corridorView.tab !== "capacity-impact" || !origin) return;
  delete review.facilityOrigin;
  restoreCorridorTerminalSnapshot(origin);
  $("#inspector").scrollTop = origin.scroll;
  focusCorridorInspectorControl($('[data-corridor-action="hazard-site"]'));
}

function corridorImpactMap(report, impact, capacityStage) {
  const base = corridorMapState(report, {preview: true, layer: "flow", capacityStage});
  const routes = new Map(impact.routes.map(({id, before, after}) => [id, after - before]));
  const limits = new Map(impact.limits.map(({id, before, after}) => [id, after - before]));
  const pins = base.pins.map((pin) => ({...pin, planningDelta: limits.get(pin.limit) ?? 0}));
  return {...base, pins, lines: corridorMapChangeLines(base.lines, routes)};
}

function corridorOpeningImpactRoutes(scenario, report, impact) {
  if (report.year !== 1 || impact.routes.length) return impact.routes;
  const expanded = new Set(impact.limits.filter(({before, after}) => after > before).map(({id}) => id));
  const network = corridorRoutes(scenario);
  return Object.values(corridorFlowRoutes(report.flow)).filter(({id, limits}) =>
    limits.some(limit => expanded.has(limit)) && corridorRouteOpen(scenario, network[id], report.year))
    .sort((a, b) => b.lots - a.lots || corridorTie(a.id, b.id)).slice(0, 2)
    .map(({id, lots}) => ({id, before: lots, after: lots}));
}

function corridorOpeningSpareCapacity(report, impact, route) {
  const {used} = report.flow;
  const spare = ({id, before, after}) => ({id, before: before - (impact.usedBefore[id] ?? used[id]), after: after - used[id]});
  const gains = impact.limits.map(spare).filter(({before, after}) => after > before)
    .sort((a, b) => (b.after - b.before) - (a.after - a.before) || corridorTie(a.id, b.id));
  return gains.find(({id}) => route?.limits.includes(id)) ?? gains[0];
}

function corridorOpeningSpareLine(report, impact, route, settled = false) {
  const reserve = corridorOpeningSpareCapacity(report, impact, route);
  if (!reserve) return "";
  const {id, before, after} = reserve;
  return `<div class="corridor-limit corridor-opening-reserve" data-opening-reserve="${id}"
      data-spare-before="${before}" data-spare-after="${after}">
    <span>${localized(activeCorridorScenario.limits[id])}
      <small>${settled ? tr("实绩余量", "Settled spare capacity") : tr("预计余量", "Forecast spare capacity")}</small></span>
    <strong>${format(before)} → ${format(after)}</strong></div>`;
}

function toggleCorridorOpeningMap() {
  if (corridorView.tab !== "report") return;
  const report = corridorRun?.history[corridorView.year - 1];
  const impact = corridorSettledOpeningImpact(report);
  if (!impact) return;
  const showing = corridorView.layer !== "opening-impact";
  corridorView.layer = showing ? "opening-impact" : "flow";
  corridorView.selection = null;
  const routes = showing ? corridorOpeningImpactRoutes(activeCorridorScenario, report, impact) : [];
  if (routes.length) {
    selectCorridorPlace({type: "corridor-route", id: routes[0].id}, true);
  } else if (showing) {
    const opened = report.opened.find(({owner}) => owner === corridorRun.side);
    selectCorridorPlace({type: "corridor-node", id: activeCorridorScenario.projects[opened.id].node}, true);
  } else {
    renderCorridor({keepScroll: true});
    if (!showing) focusCorridorFirstReceipt(corridorFirstReceiptSite(report));
  }
  if (showing) {
    focusCorridorOpeningImpact();
    return;
  }
  const target = $("#corridor-opening-map") ?? $("#corridor-first-result-heading");
  target?.scrollIntoView({block: "nearest"});
  target?.focus({preventScroll: true});
}

function focusCorridorOpeningImpact() {
  const heading = $("#corridor-opening-impact-heading");
  if (!heading) return;
  heading.scrollIntoView({block: "start"});
  const headBottom = $("#inspector .inspector-head").getBoundingClientRect().bottom;
  const overlap = headBottom + 4 - heading.getBoundingClientRect().top;
  if (overlap > 0) $("#inspector").scrollTop -= overlap;
  heading.focus({preventScroll: true});
}

function corridorFirstBuildProject() {
  const scenario = activeCorridorScenario;
  if (scenario.id !== mainCorridorScenarioId || corridorRun.completedYears !== 0) return null;
  return corridorProject(scenario, corridorRun.draft.project ?? scenario.regions[corridorRun.side].first[0], corridorRun);
}

function corridorOpeningBuildStep(report) {
  if (!corridorRun || corridorRun.draft.project) return null;
  const project = corridorFirstBuildProject();
  if (!project || !corridorFacilityScene(project.node)) return null;
  const {tab, layer, selection} = corridorView;
  const atSite = tab === "network" && selection?.type === "corridor-node" && selection.id === project.node;
  if (layer !== "flow" || (tab !== "plan" && !atSite)) return null;
  const plot = "plot/" + project.plot;
  const stage = !atSite ? "site" : selection.plot ? "project" : "plot";
  const site = stage === "project" && selection.plot === plot && corridorFacilityWorksites(activeCorridorScenario,
    corridorRun, report ?? corridorViewedReport(), project.node).find(({key}) => key === plot);
  const choice = site?.phase === "available" && site.choices.length > 1 ? corridorWorksitePreview(site, selection.projectPreview) : null;
  return {node: project.node, plot, stage, choice};
}

function openCorridorBuildStep() {
  const step = corridorOpeningBuildStep();
  if (!step) return;
  const {node, plot, stage} = step;
  if (stage === "site") {
    focusCorridorFacility(node, true, plot);
    $("#corridor-facility-heading")?.focus({preventScroll: true});
  } else if (stage === "plot") {
    selectCorridorPlace({type: "corridor-worksite", id: plot});
  } else {
    if (!state.open) {
      state.open = true;
      renderCorridor();
    }
    const project = $(".corridor-node-projects [data-corridor-action='order']:not(:disabled)");
    project?.scrollIntoView({block: "nearest"});
    project?.focus({preventScroll: true});
  }
}

function focusCorridorFirstReceipt(site) {
  if (!site) return;
  requestCorridorTerminal(site.id);
  frameCorridorFacility(site.id, site.plot);
}

function corridorFirstBuildBrief(report) {
  const project = corridorFirstBuildProject();
  if (!project) return "";
  const scenario = activeCorridorScenario;
  const {side, draft} = corridorRun;
  const {primary} = scenario.strategy.roles[side];
  const place = localized(scenario.nodes[project.node].label);
  const stage = draft.project ? "settle" : "site";
  const title = draft.project ? tr("首项工程已安排", "First project scheduled") : tr(`在${place}开始建设`, `Build at ${place}`);
  const tip = draft.project ? tr(`${localized(project.label)} · 推进第一年，查看工程结算。`,
    `${localized(project.label)} · Settle the first year to see the results.`)
    : side === "singapore" ? tr("大士港接驳柔佛货物。首个地块可扩充码头，或补强港区供电和部件产能。",
      "Tuas handles Johor’s freight. Use your first plot to expand the terminal or support local power and component production.")
      : localized(scenario.regions[side].intro);
  return `<section class="corridor-first-build" data-first-build="${stage}" aria-labelledby="corridor-first-build-heading">
    <h2 id="corridor-first-build-heading" tabindex="-1">${title}</h2>
    <button class="${draft.project ? "secondary" : "primary"}" type="button" data-corridor-action="facility-closeup"
      data-corridor-id="${project.node}" data-corridor-plot="plot/${project.plot}">${draft.project ? tr("查看工地", "View worksite")
        : tr("在地图选地块", "Choose a plot on the map")}</button>
    <p>${tip}</p>
    ${draft.project ? "" : `<div class="corridor-first-capacity"><span>${localized(scenario.limits[primary])}</span>
      <strong>${format(report.flow.used[primary])} / ${format(report.flow.limits[primary])} ${tr("已用", "used")}</strong></div>`}
  </section>`;
}

function corridorOpeningPeerBalance(impact, side) {
  const peers = Object.entries(impact.cash).filter(([id, points]) => id !== side && points);
  return peers.find(([id]) => side === "singapore" && id === "johor")
    ?? peers.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || corridorTie(a[0], b[0]))[0];
}

function corridorOpeningPowerChoice(report) {
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  const id = corridorOpeningPowerProject(scenario, run, report);
  if (!id) return "";
  const project = corridorProject(scenario, id, corridorRun);
  const scheduled = run.draft.project === id;
  const {imports} = report.flow.power.grids[run.side];
  return `<section class="corridor-local-decision corridor-opening-power-entry" data-opening-power-project="${id}">
    <span><strong>${scheduled ? tr("备用供电已安排", "Backup power scheduled")
      : tr(`${corridorYearLabel(report.year)}供电`, `${corridorYearLabel(report.year)} power`)}</strong>
    <small>${scheduled ? localized(project.label)
      : tr(`预计购电 ${corridorPowerUnits(imports)}`, `${corridorPowerUnits(imports)} imported`)}</small></span>
    ${scheduled ? corridorFacilityScene(project.node)
      ? `<button type="button" class="secondary" data-corridor-action="facility-opened"
        data-corridor-id="${project.node}" data-corridor-plot="plot/${project.plot}">${tr("查看工地", "View site")}</button>` : ""
      : `<button type="button" class="secondary" id="corridor-power-compare" data-corridor-action="open-planner"
        data-corridor-id="power" data-corridor-option="build/${id}" data-corridor-origin="opening-power">${tr("比较供电", "Compare power")}</button>`}
  </section>`;
}

function corridorOpeningInvestmentChoice(report, projectIds) {
  const scenario = activeCorridorScenario;
  const {side, draft} = corridorRun;
  const {primary} = scenario.strategy.roles[side];
  const eligible = draft.project ? [] : projectIds.filter(id => !corridorProjectReason(corridorRun, side, id, scenario));
  const id = draft.project ?? eligible.find(id => corridorProject(scenario, id, corridorRun).limits?.[primary] > 0) ?? eligible[0];
  if (!id) return "";
  const project = corridorProject(scenario, id, corridorRun);
  const {used, limits} = report.flow;
  const use = `${format(used[primary])}/${format(limits[primary])}`;
  return `<div class="corridor-local-decision">
    <span><strong>${draft.project ? tr("本年工程已安排", "Project scheduled") : localized(scenario.limits[primary])}</strong>
    <small>${draft.project ? localized(project.label) : tr(`预计使用 ${use}`, `Forecast use ${use}`)}</small></span>
    ${draft.project ? (corridorFacilityScene(project.node)
      ? `<button type="button" class="secondary" data-corridor-action="facility-opened" data-corridor-id="${project.node}"
        data-corridor-plot="plot/${project.plot}">${tr("查看工地", "View site")}</button>` : "")
      : `<button type="button" class="secondary" id="corridor-opening-investment-compare" data-corridor-action="open-planner"
        data-corridor-option="build/${id}" data-corridor-origin="opening-investment">${tr("对比投资", "Compare builds")}</button>`}
  </div>`;
}

function corridorFirstYearHandoff(report, projectIds) {
  if (activeCorridorScenario.id !== mainCorridorScenarioId || corridorRun.completedYears !== 1 || report.year !== 2) return "";
  const decision = corridorOpeningPowerChoice(report) || corridorOpeningInvestmentChoice(report, projectIds);
  return `<section class="corridor-first-handoff" data-first-year-handoff aria-labelledby="corridor-year-two-heading">
    <div class="section-bar"><h3 id="corridor-year-two-heading" tabindex="-1">${tr("第 2 年经营", "Year 2 plan")}</h3>
      <button type="button" class="secondary" data-corridor-action="tab" data-corridor-id="report">${tr("首年结算", "Year 1 results")}</button></div>
    ${decision}
  </section>`;
}

function corridorFirstBuildOptions(site, baseline) {
  if (site?.key !== "plot/development-yard" || site.phase !== "available" || site.choices.length < 2) return null;
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  if (!corridorFirstBuildForecasts.has(run)) {
    const before = corridorLongMeasure(scenario.strategy, run.side, "trade", baseline);
    const forecasts = site.choices.map((id) => {
      const projected = corridorResolve({...run, draft: {...run.draft, project: id}}, scenario);
      const impact = corridorOpeningImpacts.get(projected);
      const path = scenario.developmentPaths[run.side].find(({projects}) => projects[0] === id);
      return [id, {label: path ? corridorPathLabel(scenario, path, run) : corridorProject(scenario, id, run).label,
        before, after: corridorLongMeasure(scenario.strategy, run.side, "trade", projected),
        cash: projected.closing[run.side], freight: corridorFreightPaid(projected, run.side),
        peer: corridorOpeningPeerBalance(impact, run.side), followup: path?.projects[1],
        report: projected, impact}];
    });
    corridorFirstBuildForecasts.set(run, Object.fromEntries(forecasts));
  }
  return corridorFirstBuildForecasts.get(run);
}

function openCorridorFirstBuildImpact() {
  const {tab, selection} = corridorView;
  const run = corridorRun;
  if (!run || tab !== "network" || selection?.type !== "corridor-node" || corridorFirstBuildProject()?.node !== selection.id) return;
  const baseline = corridorViewedReport();
  const scenario = activeCorridorScenario;
  const site = corridorFacilityWorksites(scenario, run, baseline, selection.id).find(({key}) => key === selection.plot);
  const choices = corridorFirstBuildOptions(site, baseline);
  if (!choices) return;
  const project = corridorWorksitePreview(site, selection.projectPreview);
  openCorridorEventImpact("first-build", {firstBuild: {run, baseline, choices, project}});
}

function changeCorridorFirstBuildImpact(id) {
  const review = corridorView.capacityReview;
  const preview = review?.firstBuild;
  if (corridorView.tab !== "capacity-impact" || !preview || preview.run !== corridorRun ||
      !Object.hasOwn(preview.choices, id) || preview.project === id) return;
  preview.project = id;
  review.origin.selection = {...review.origin.selection, projectPreview: id};
  const routes = corridorFirstBuildImpactRoutes(preview);
  if (routes.length) selectCorridorPlace({type: "corridor-route", id: routes[0].id}, true);
  else selectCorridorPlace({type: "corridor-node", id: activeCorridorScenario.projects[id].node}, true);
  $("#inspector").scrollTop = 0;
  $(`[data-corridor-action="first-build-choice"][data-corridor-id="${CSS.escape(id)}"]`)?.focus({preventScroll: true});
}

function corridorFirstBuildImpactRoutes(preview) {
  const {report, impact} = preview.choices[preview.project];
  if (impact.routes.length) return corridorImpactRoutesByRelevance(impact);
  return corridorOpeningImpactRoutes(activeCorridorScenario, report, impact);
}

function corridorFirstBuildImpactPanel(preview) {
  const {baseline, choices, project, run} = preview;
  const {report, impact} = choices[project];
  const scenario = activeCorridorScenario;
  const selected = corridorView.selection;
  const row = selected?.type === "corridor-route" && corridorFlowRoutes(report.flow)[selected.id];
  const network = corridorRoutes(scenario);
  const routes = corridorFirstBuildImpactRoutes(preview);
  const use = (leg, id) => `${format(leg.flow.used[id])} / ${format(leg.flow.limits[id])}`;
  const alternative = corridorProject(scenario, choices[project].followup, run);
  const paths = scenario.developmentPaths[run.side];
  const beforeFreight = corridorFreightPaid(baseline, run.side);
  const afterFreight = choices[project].freight;
  const beforeIndustryPower = baseline.flow.power?.grids[run.side]?.industry;
  const afterIndustryPower = report.flow.power?.grids[run.side]?.industry;
  return `<section class="corridor-event-impact corridor-first-build-impact" data-capacity-impact="first-build">
    <h2 id="corridor-capacity-impact-heading" tabindex="-1">${tr("首年货运预览", "First-year freight preview")}</h2>
    <div class="corridor-first-build-choices" role="group" aria-label="${tr("首建方案", "First investments")}">
      ${paths.map(({id, projects: [foundation]}) => `<button type="button" class="secondary" data-corridor-action="first-build-choice"
        data-corridor-id="${foundation}" aria-pressed="${foundation === project}">
        ${corridorProject(scenario, foundation, run) !== scenario.projects[foundation] ? localized(choices[foundation].label)
          : id === "throughput" ? tr("主通道", "Main corridor") : tr("备用能力", "Reserve capacity")}</button>`).join("")}</div>
    ${impact.routes.length ? "" : corridorOpeningSpareLine(report, impact, row)}
    <table class="corridor-first-capacity-table" aria-label="${tr("当前订单和运营安排下的首年用量、上限和资金",
      "Year 1 capacity use and funds under current orders and operations")}"><thead><tr>
      <th scope="col">${tr("已用 / 上限", "Used / capacity")}</th>
      <th scope="col">${tr("未建设", "No build")}</th><th scope="col">${tr("投运后", "Built")}</th></tr></thead><tbody>
      ${Object.keys(corridorProject(scenario, project, run).limits).map((id) => `<tr data-first-capacity="${id}">
        <th scope="row">${localized(scenario.limits[id])}</th><td>${use(baseline, id)}</td><td>${use(report, id)}</td></tr>`).join("")}
      ${beforeIndustryPower !== undefined && beforeIndustryPower !== afterIndustryPower ? `<tr data-first-capacity="industry-power">
        <th scope="row">${tr("产业供电（单位）", "Power for industry (units)")}</th>
        <td>${format(beforeIndustryPower)}</td><td>${format(afterIndustryPower)}</td></tr>` : ""}
      ${beforeFreight !== afterFreight ? `<tr data-first-capacity="freight"><th scope="row">${tr("外付运费", "Freight paid")}</th>
        <td>${budgetPoints(beforeFreight)}</td><td>${budgetPoints(afterFreight)}</td></tr>` : ""}
      <tr data-first-capacity="budget"><th scope="row">${tr("本地期末资金", "Local closing funds")}</th>
        <td>${budgetPoints(baseline.closing[run.side])}</td><td>${budgetPoints(report.closing[run.side])}</td></tr>
    </tbody></table>
    ${impact.routes.length ? `<h3>${tr("货量变化的线路", "Routes with volume changes")}</h3>`
      : `<p class="fine" data-first-build-steady>${tr("这项工程会增加容量，首年各线路货量相同。", "The project adds capacity. Route volumes stay the same in Year 1.")}</p>`}
    ${routes.length ? `<div class="corridor-route-list">${corridorImpactRouteCards(routes.slice(0, 3))}</div>` : ""}
    ${routes.length > 3 ? `<details class="corridor-details"><summary>${tr("其他货量变化", "Other volume changes")}</summary>
      <div class="corridor-route-list">${corridorImpactRouteCards(routes.slice(3))}</div></details>` : ""}
    ${row ? `<section aria-label="${localized(network[row.id].label)}"><h3>${localized(network[row.id].label)}</h3>
      ${corridorRouteCapacityPanel(network[row.id], row, report)}</section>` : ""}
    ${alternative ? `<p class="fine">${tr(`后续可建设${localized(alternative.label)}。`,
      `The project unlocks ${localized(alternative.label)}.`)}</p>` : ""}
  </section>`;
}

function corridorOpeningPeerRow(peer, impact) {
  if (peer && impact) return corridorOpeningAccount(impact, peer[0], true);
  return peer ? `<div class="corridor-limit" data-first-build-peer="${peer[0]}"><span>${tr(`${corridorRegionName(peer[0])}经营收支`,
    `${corridorRegionName(peer[0])} operating balance`)}</span><strong>${corridorSigned(peer[1])}</strong></div>`
    : `<div class="corridor-limit"><span>${tr("其他地区经营收支变化", "Operating balance changes elsewhere")}</span>
      <strong>${budgetPoints(0)}</strong></div>`;
}

function corridorOpeningAccount(impact, side, first = false, labels = {}) {
  const region = corridorRegionName(side);
  const rows = impact.transactions.filter(({from, to}) => from === side || to === side).map((entry) => {
    const received = entry.to === side;
    return {...entry, received, balance: (entry.after - entry.before) * (received ? 1 : -1)};
  }).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  const largest = first && rows[0];
  const party = largest && (largest.received ? largest.from : largest.to);
  const counterpart = largest && (party ? corridorRegionName(party) : tr("区外账户", "Outside account"));
  const kind = largest && localized(corridorLedgerLabels[largest.kind] ?? ["经营收付", "Operating transaction"]);
  const brief = largest ? `<small data-first-opening-transaction="${largest.kind}">${kind} · ${largest.received
    ? tr(`收自${counterpart}`, `from ${counterpart}`) : tr(`付给${counterpart}`, `to ${counterpart}`)}
    · ${format(largest.before)} → ${budgetPoints(largest.after)}</small>` : "";
  return `<details class="corridor-opening-account" ${first ? "data-first-build-peer" : "data-opening-region"}="${side}">
    <summary class="corridor-limit">
      <span>${labels.title ?? (first ? tr(`${region}经营收支`, `${region} operating balance`) : region)}</span>
      <strong>${corridorSigned(impact.cash[side])}</strong>${brief}
    </summary>
    <p class="fine">${labels.period ?? tr("未投运 → 实际", "Without opening → settled")}</p>
    <ul>${rows.map(({kind, reference, from, to, before, after, received, balance}) => {
      const subject = corridorLedgerSubject(activeCorridorScenario, kind, reference);
      const counterpart = received ? from : to;
      const party = counterpart ? corridorRegionName(counterpart) : tr("区外账户", "Outside account");
      return `<li class="corridor-budget-entry" data-opening-entry="${kind}" data-opening-reference="${reference ?? ""}">
        <div><strong>${localized(corridorLedgerLabels[kind] ?? ["经营收付", "Operating transaction"])}</strong>
          <small>${received ? tr("收自", "From") : tr("付给", "To")} ${party}${subject ? ` · ${localized(subject)}` : ""}</small></div>
        <div><strong>${corridorSigned(balance)}</strong><small>${format(before)} → ${budgetPoints(after)}</small></div>
      </li>`;
    }).join("")}</ul>
  </details>`;
}

function corridorFirstBuildBoard(choices, selected) {
  const scenario = activeCorridorScenario;
  const entries = Object.entries(choices);
  const letter = index => String.fromCharCode(65 + index);
  const cargoes = scenario.strategy?.roles[corridorRun.side]?.tradeMeasure ?? [];
  const multipleCargoes = cargoes.length > 1;
  const activity = multipleCargoes ? tr("合计交付", "Total deliveries") : corridorLocalActivityLabel(scenario, corridorRun.side);
  const row = (id, label, values) => `<tr data-opening-metric="${id}"><th scope="row">${label}</th>
    ${values.map(value => `<td>${value}</td>`).join("")}</tr>`;
  const freight = entries.map(([, choice]) => choice.freight);
  const receipts = entries.map(([, {report}]) => corridorTransitReceipts(report, corridorRun.side));
  const industryPower = entries.map(([, {report}]) => report.flow.power?.grids[corridorRun.side]?.industry);
  const metrics = [row("delivery", activity,
    entries.map(([, {before, after}]) => `${format(before)} → ${format(after)}`)),
  ...(multipleCargoes ? cargoes.map((id) => row("goods/" + id, localized(scenario.freight[id].label),
    entries.map(([, {report}]) => format(report.flow.shipments[id].delivered)))) : []),
  industryPower[0] !== undefined && industryPower.some(units => units !== industryPower[0])
    ? row("industry-power", tr("产业供电（单位）", "Power for industry (units)"), industryPower.map(units => format(units))) : "",
  freight.some(amount => amount !== freight[0]) ? row("freight", tr("外付运费", "Freight paid"), freight.map(budgetPoints)) : "",
  receipts.some(amount => amount !== receipts[0])
    ? row("freight-income", tr("运费收入", "Freight receipts"), receipts.map(budgetPoints)) : "",
  row("cash", tr("首年期末资金", "Year 1 closing funds"), entries.map(([, {cash}]) => budgetPoints(cash))),
  row("partner", tr("交易伙伴收支变化", "Partner cash change"), entries.map(([, {peer}]) =>
    peer ? `${corridorSigned(peer[1])}<small>${corridorRegionName(peer[0])}</small>` : budgetPoints(0)))];
  const name = localized(corridorProject(scenario, selected, corridorRun).label);
  const selectedLabel = letter(entries.findIndex(([id]) => id === selected));
  return `<section class="corridor-node-projects corridor-first-projects" aria-labelledby="corridor-worksite-heading">
    <div class="section-bar corridor-first-project-header"><h3 id="corridor-worksite-heading" tabindex="-1">${tr("选择首项工程", "Choose your first build")}</h3>
      <button class="secondary" type="button" data-corridor-action="first-build-map"
        aria-label="${tr("地图对比货运", "Compare freight on map")}">${tr("对比货流", "Compare routes")}</button></div>
    <div class="corridor-first-build-choices" role="group" aria-label="${tr("预览工程方案", "Preview first build options")}">
      ${entries.map(([id, {label, after}], index) => {
        const heading = `${letter(index)} · ${localized(label)}`;
        const cost = budgetPoints(scenario.projects[id].cost);
        const lots = corridorBatches(after);
        const summary = tr(`${heading} · 造价 ${cost} · 首年${activity} ${lots}`, `${heading} · Cost ${cost} · ${activity} in Year 1 ${lots}`);
        return `<button class="secondary corridor-first-project-choice" type="button" data-corridor-action="worksite-preview"
          data-corridor-id="${id}" aria-pressed="${id === selected}" aria-label="${escape(summary)}">
          <strong>${heading}</strong><small>${tr(`${cost} · 首年 ${lots}`, `${cost} · Year 1 ${lots}`)}</small></button>`;
      }).join("")}
    </div>
    <table class="corridor-first-capacity-table" aria-label="${tr("首年工程结果对比", "Year 1 build comparison")}"><thead><tr>
      <th scope="col">${tr("首年试算", "Year 1 forecast")}</th>
      ${entries.map(([, {label}], index) => `<th scope="col" aria-label="${escape(localized(label))}">${letter(index)}</th>`).join("")}
    </tr></thead><tbody>${metrics.join("")}</tbody></table>
    <div class="inline-actions corridor-first-project-actions">
      <button class="secondary" type="button" data-corridor-action="order" data-corridor-id="${selected}"
        aria-label="${escape(tr(`安排${name}`, `Schedule ${name}`))}">${tr(`安排方案 ${selectedLabel}`, `Schedule plan ${selectedLabel}`)}</button>
    </div>
    ${corridorFirstBuildDetails(selected, choices[selected])}
  </section>`;
}

function corridorFirstBuildDetails(project, preview) {
  const scenario = activeCorridorScenario;
  const plan = corridorProject(scenario, project, corridorRun);
  const next = corridorProject(scenario, preview.followup, corridorRun);
  const opened = corridorProjectYear(scenario, {id: project, year: corridorYear(corridorRun)});
  const supplying = Object.entries(scenario.cooperation?.projects ?? {}).find(([id, entry]) =>
    entry.qualification?.supplierExpansion?.projects.includes(project) && corridorJointOfferSupported(scenario, corridorRun, id))?.[1];
  return `<details class="corridor-details" data-first-choice="${project}"><summary>${tr("所选工程与后续扩建", "Selected project and follow-up")}</summary>
    <p class="fine">${localized(plan.detail)}</p>${corridorPathEffects(plan)}
    <p class="fine">${tr(`${corridorYearLabel(opened)}投运 · 维护 ${budgetPoints(plan.upkeep)}／年`,
      `Opens in ${corridorYearLabel(opened)} · Upkeep ${budgetPoints(plan.upkeep)} per year`)}</p>
    ${supplying ? `<p class="fine" data-first-supply-project>${tr(`${localized(supplying.label)}每年认证上限 +${corridorBatches(supplying.qualification.supplierExpansion.extraLots)}。`,
      `${localized(supplying.label)} · +${corridorBatches(supplying.qualification.supplierExpansion.extraLots)} to the annual qualification cap.`)}</p>` : ""}
    ${next ? `<h4>${localized(next.label)} · ${tr(`${corridorYearLabel(next.available)}起`, `From ${corridorYearLabel(next.available)}`)}</h4>
      <p class="fine">${localized(next.detail)}</p>${corridorPathEffects(next)}` : ""}</details>`;
}

function corridorImpactRouteCards(changes, selectedDetails = "") {
  const change = (before, after) => `${format(before)} → ${format(after)}`;
  const routes = corridorRoutes(activeCorridorScenario);
  return changes.map(({id, before, after}) =>
    `<button type="button" class="corridor-route-card" data-corridor-action="locate-route" data-corridor-id="${id}"
      aria-pressed="${corridorView.selection?.id === id}" style="--route-color:${after > before ? corridorMapChangeColors.up
        : after < before ? corridorMapChangeColors.down : corridorMapChangeColors.same}">
      <span><strong>${localized(routes[id].label)}</strong><small>${tr("在地图定位", "Locate on map")}</small></span>
      <span><strong>${before === after ? corridorBatches(after) : change(before, after)}</strong>
        ${before === after ? "" : `<small>${signedIndex(after - before)} ${tr("批", "lots")}</small>`}</span>
    </button>${corridorView.selection?.id === id ? selectedDetails : ""}`).join("");
}

function corridorOpeningImpactPanel(report, impact) {
  const scenario = activeCorridorScenario;
  const change = (before, after) => `${format(before)} → ${format(after)}`;
  const {selection} = corridorView;
  const route = corridorFirstYearReport(report) && selection?.type === "corridor-route" && corridorCurrentRoute(selection.id);
  const routes = corridorOpeningImpactRoutes(scenario, report, impact);
  const steady = report.year === 1 && !impact.routes.length;
  const actual = steady && selection?.type === "corridor-route" && corridorFlowRoutes(report.flow)[selection.id];
  const next = corridorYearLabel(corridorYear(corridorRun));
  const currentRoute = route ? `<button class="secondary" type="button" id="corridor-opening-route-now"
      aria-label="${escape(tr(`查看${next}的${localized(route.label)}`, `View ${localized(route.label)} in ${next}`))}"
      data-corridor-action="route-current" data-corridor-id="${selection.id}">${tr(`查看${next}线路`, `View ${next} route`)}</button>` : "";
  const bottleneck = actual && corridorRouteCapacityStages(report.flow, actual).find(({capacity, spare}) => capacity > 0 && spare === 0);
  const stages = actual ? `<details class="corridor-details corridor-opening-stages"${selection.routeCapacity ? " open" : ""}>
    <summary>${bottleneck ? tr(`满载 · ${localized(scenario.limits[bottleneck.id])}`,
      `Full · ${localized(scenario.limits[bottleneck.id])}`) : tr("查看本年各环节运力", "Inspect this year’s capacity")}</summary>
    ${corridorRouteCapacityPanel(corridorRoutes(scenario)[actual.id], actual, report)}</details>` : "";
  const routeList = corridorImpactRouteCards(routes, currentRoute + stages);
  const limits = impact.limits.map(({id, before, after}) =>
    `<div class="corridor-limit" data-opening-limit="${id}"><span>${localized(scenario.limits[id])}</span>
      <strong>${change(before, after)}</strong></div>`).join("");
  const regional = Object.entries(impact.cash).filter(([id, amount]) => id !== corridorRun.side && amount)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || corridorTie(a[0], b[0]));
  return `<section class="corridor-explanation corridor-opening-impact" aria-labelledby="corridor-opening-impact-heading">
    <h3 id="corridor-opening-impact-heading" tabindex="-1">${tr("工程投运影响", "Opening impact")}</h3>
    ${steady ? corridorOpeningSpareLine(report, impact, actual, true) : ""}
    ${!impact.routes.length ? `<p class="fine">${tr("投运前后的线路货量一致。", "Route volumes were unchanged this year.")}</p>` : ""}
    ${routeList ? `${steady ? "" : `<p class="fine">${tr("本年货量 · 未投运 → 实际（批）", "This year’s freight · without build → settled (lots)")}</p>`}
      <div class="corridor-route-list corridor-opening-routes">${routeList}</div>` : ""}
    ${currentRoute && !routes.some(({id}) => id === selection.id) ? currentRoute : ""}
    ${limits ? `<h4>${tr("运力 · 未投运 → 实际", "Capacity · without opening → settled")}</h4>${limits}` : ""}
    ${regional.length ? `<h4>${tr("其他地区经营收支变化", "Operating balance changes in other regions")}</h4>
      ${regional.map(([id]) => corridorOpeningAccount(impact, id)).join("")}` : ""}
    <p class="fine">${tr("对照使用同年的订单及已生效预约。", "Both cases use the same orders and active bookings.")}</p>
  </section>`;
}

function corridorOpeningImpactDock(report, impact) {
  const {selection} = corridorView;
  const route = corridorOpeningImpactRoutes(activeCorridorScenario, report, impact).find(({id}) => id === selection?.id);
  const current = selection?.type === "corridor-route" && corridorCurrentRoute(selection.id);
  const firstReceipt = corridorFirstYearReport(report);
  const next = corridorYearLabel(corridorYear(corridorRun));
  const back = firstReceipt || current ? tr("战报", "Report") : tr("返回战报", "Back to report");
  const regions = Object.entries(impact.cash).filter(([id, amount]) => id !== corridorRun.side && amount).length;
  const year = corridorYearLabel(report.year);
  const label = tr("工程影响", "Opening impact");
  return `${corridorDockOverview(year, label, {review: "opening-impact"})}
    <div class="dock-turn" id="corridor-turn-description"><strong>${year} · ${label}</strong>
    <small>${tr("未投运 → 实际", "Without opening → settled")}</small></div>
    <div class="dock-metrics corridor-planning-metrics" id="corridor-turn-metrics" style="--corridor-metrics:2">
      <div class="dock-stat"><span>${route ? tr("选中线路货量（批）", "Selected route volume (lots)") : tr("货量变化线路", "Routes with volume changes")}</span>
        <strong>${route ? `${format(route.before)} → ${format(route.after)}` : format(impact.routes.length)}</strong></div>
      <div class="dock-stat"><span>${tr("其他地区收支变化", "Other regions with balance changes")}</span>
        <strong>${format(regions)} ${tr("地", regions === 1 ? "region" : "regions")}</strong></div>
    </div>
    <div class="corridor-opening-actions">
      <button type="button" class="${firstReceipt || current ? "secondary" : "primary"}" aria-label="${tr("返回结算", "Back to results")}"
        data-corridor-action="opening-map">${back}</button>
      ${firstReceipt ? `<button type="button" class="primary" data-corridor-action="tab" data-corridor-id="plan">
        ${tr(`安排${next}`, `Plan ${next}`)}</button>` : current
        ? `<button type="button" class="primary" data-corridor-action="route-current" data-corridor-id="${selection.id}">
        ${tr("本年线路", "Current route")}</button>` : ""}
    </div>`;
}

function corridorSettledTurnDock(report, pending = false) {
  const {side} = corridorRun;
  const {strategy} = activeCorridorScenario;
  const year = corridorYearLabel(report.year);
  const settled = pending ? tr(`${year}已结算`, `${year} settled`) : tr("首年已结算", "Year 1 settled");
  const impact = !pending && corridorSettledOpeningImpact(report);
  const next = corridorYearLabel(corridorYear(corridorRun));
  const preparing = tr(`正在准备${next}`, `Preparing ${next}`);
  return `${corridorDockOverview(year, tr("已结算", "Settled"), {review: pending ? `settled-${report.year}` : "first-receipt"})}
    <div class="dock-turn" id="corridor-turn-description"><strong>${settled}</strong>
      ${pending ? `<small role="status">${preparing}</small>` : `<small>${localized(report.event.label)}</small>`}</div>
    <div class="dock-metrics" id="corridor-turn-metrics" style="--corridor-metrics:2">
      <div class="dock-stat"><span>${corridorLocalActivityLabel(activeCorridorScenario, side)}</span>
        <strong>${corridorBatches(corridorLongMeasure(strategy, side, "trade", report))}</strong></div>
      <div class="dock-stat"><span>${tr("本地期末预算", "Local closing budget")}</span><strong>${budgetPoints(report.closing[side])}</strong></div>
    </div>
    <div class="corridor-opening-actions">
      ${impact ? `<button type="button" class="secondary" data-corridor-action="opening-map">${tr("跨区影响", "Impact map")}</button>` : ""}
      <button type="button" class="primary" data-corridor-action="tab" data-corridor-id="plan"
        ${pending ? "data-corridor-forecast-plan" : ""}>${tr(`安排${next}`, `Plan ${next}`)}</button>
    </div>`;
}

function corridorEventImpactAvailable(report) {
  return activeCorridorScenario.id === mainCorridorScenarioId && corridorEventMeasures.has(report) &&
    (corridorLocalCapacityLoss(report) > 0 || Object.values(report.event.limits).some((delta) => delta < 0));
}

function corridorCapacityImpactBasis(report, kind, firstBuild = corridorView.capacityReview?.firstBuild) {
  if (kind === "first-build") {
    if (!firstBuild || firstBuild.run !== corridorRun) return null;
    const {impact, before, after} = firstBuild.choices[firstBuild.project];
    return {impact, firstBuild, local: [before, after], network: [firstBuild.baseline.flow.delivered, report.flow.delivered]};
  }
  const orderReview = impact => corridorView.capacityReview?.landfall ? []
    : corridorCapacityOrderReview(activeCorridorScenario, corridorRun, report, impact);
  if (kind === "hazard") {
    const hazard = report.hazard;
    const impact = hazard?.impact;
    return impact ? {impact, hazard, local: impact.localTrade, network: impact.networkTrade, orders: orderReview(impact)} : null;
  }
  return corridorEventImpactAvailable(report) ? {impact: report.eventImpact, ...corridorEventMeasures.get(report),
    orders: orderReview(report.eventImpact)} : null;
}

function corridorImpactRoutesByRelevance(impact, {localOnly = false} = {}) {
  const {freight, nodes, edges} = activeCorridorScenario;
  const routes = corridorRoutes(activeCorridorScenario);
  const relevant = (id) => {
    const route = routes[id];
    const cargo = freight[route.cargo];
    return cargo?.owner === corridorRun.side || cargo?.buyer === corridorRun.side || route.path.some((key) =>
      [edges[key].from, edges[key].to].some((node) => nodes[node].owner === corridorRun.side));
  };
  return impact.routes.filter(({id}) => !localOnly || relevant(id)).sort((a, b) => Number(relevant(b.id)) - Number(relevant(a.id)) ||
    Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || b.before - a.before || corridorTie(a.id, b.id));
}

function corridorEventImpactNotice(report) {
  if (!corridorEventImpactAvailable(report)) return "";
  const {local} = corridorEventMeasures.get(report);
  const change = local[1] - local[0];
  return `<div class="corridor-local-decision corridor-event-notice">
    <span><strong>${tr("本年运力变动", "Capacity changes")}</strong><small>${corridorLocalActivityLabel(activeCorridorScenario, corridorRun.side)} ·
      ${signedIndex(change)} ${tr("批", "lots")}</small></span>
    <button type="button" class="secondary" data-corridor-action="capacity-map">${tr("在地图查看", "View on map")}</button></div>`;
}

async function openCorridorLandfallImpact({handoff = null} = {}) {
  const trigger = handoff ?? '[data-corridor-action="hazard-landfall-map"]';
  const button = $(trigger);
  const {tab} = corridorView;
  if (!button || button.disabled || !corridorRun || (!["plan", "network"].includes(tab) && !(handoff && tab === "report"))) return;
  const run = corridorRun;
  const scenario = activeCorridorScenario;
  const active = () => state.mode === "corridor" && corridorView.tab === tab && run === corridorRun && button.isConnected;
  const label = button.textContent;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = tr("正在预估…", "Calculating forecast…");
  try {
    await Promise.all(["corridor-planning.js", "corridor-forecast.js"].map(loadCorridorAsset));
    if (!active()) return;
    const {signal} = new AbortController();
    const report = await runCorridorForecast({scenario, run, landfall: true}, signal, () => corridorLandfallForecast(scenario, run));
    if (!active()) return;
    if (!report?.hazard?.impact) throw new Error("No landfall impact");
    openCorridorEventImpact("hazard", {landfall: report, handoff});
  } catch {
    if (!active()) return;
    corridorView.notice = "landfall-forecast-unavailable";
    renderCorridor({keepScroll: true});
    $(trigger)?.focus({preventScroll: true});
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.textContent = label;
    }
  }
}

function openCorridorEventImpact(kind = "event", {landfall = null, handoff = null, firstBuild = null, terminalLimit = null} = {}) {
  const {tab, selection} = corridorView;
  const fromTerminal = terminalLimit && tab === "network" && selection?.type === "corridor-node";
  const fromFacility = (kind === "hazard" || firstBuild || fromTerminal) && tab === "network" && selection?.type === "corridor-node";
  const fromRoute = kind === "hazard" && tab === "network" && selection?.type === "corridor-route";
  if (!["plan", "report"].includes(tab) && !fromFacility && !fromRoute && !(kind === "hazard" && tab === "replay")) return;
  const report = firstBuild?.choices[firstBuild.project].report ?? landfall ??
    (handoff || tab === "plan" ? corridorResolve(corridorRun, activeCorridorScenario) : corridorViewedReport());
  if (kind === "hazard" && fromFacility && !fromTerminal && report.hazard?.node !== selection.id) return;
  const basis = corridorCapacityImpactBasis(report, kind, firstBuild);
  if (!basis || fromRoute && !basis.impact.routes.some(({id}) => id === selection.id)) return;
  const camera = (kind === "hazard" || handoff || fromFacility) && ready && {center: engine.map.getCenter().toArray(),
    zoom: engine.map.getZoom(), bearing: engine.map.getBearing(), pitch: engine.map.getPitch(), mode: engine.mode,
    padding: engine.map.getPadding(), width: $("#map").clientWidth, height: $("#map").clientHeight};
  const origin = {tab, year: corridorView.year, layer: corridorView.layer, selection,
    area: corridorView.area, open: state.open, scroll: $("#inspector").scrollTop, camera,
    handoff: handoff ?? (fromTerminal ? "#corridor-terminal-capacity" : null)};
  const year = report.year <= corridorRun.completedYears ? report.year : null;
  const routes = firstBuild ? corridorFirstBuildImpactRoutes(firstBuild) : corridorImpactRoutesByRelevance(basis.impact);
  const traffic = fromTerminal ? corridorFlowRoutes(report.flow) : null;
  const route = fromRoute ? selection.id : fromTerminal
    ? routes.find(({id}) => traffic[id]?.limits.includes(terminalLimit))?.id : routes[0]?.id;
  Object.assign(corridorView, {tab: "capacity-impact", layer: "capacity-impact", year, selection: null,
    capacityReview: {origin, year, kind, landfall, firstBuild, terminalLimit}});
  state.open = true;
  if (route) {
    selectCorridorPlace({type: "corridor-route", id: route}, !fromTerminal);
    if (fromTerminal) focusCorridorRouteCapacity(terminalLimit);
  } else if (fromTerminal) selectCorridorPlace({type: "corridor-node", id: selection.id}, true);
  else if (basis.hazard) selectCorridorPlace({type: "corridor-node", id: basis.hazard.node}, true);
  else if (firstBuild) selectCorridorPlace({type: "corridor-node", id: selection.id}, true);
  else renderCorridor();
  $("#inspector").scrollTop = 0;
  $("#corridor-capacity-impact-heading")?.focus({preventScroll: true});
}

function returnCorridorEventImpact() {
  const review = corridorView.capacityReview;
  if (!review) return;
  if (corridorView.tab === "capacity-impact") {
    Object.assign(corridorView, {tab: review.origin.tab, year: review.origin.year, layer: review.origin.layer,
      selection: review.origin.selection, area: review.origin.area, capacityReview: null});
    state.open = review.origin.open;
    renderCorridor();
    $("#inspector").scrollTop = review.origin.scroll;
    const trigger = review.firstBuild ? "first-build-map" : review.landfall ? "hazard-landfall-map"
      : review.kind === "hazard" ? "hazard-map" : "capacity-map";
    focusCorridorReviewTrigger($(review.origin.handoff ?? `[data-corridor-action="${trigger}"]`));
    const {camera} = review.origin;
    if (ready && camera) {
      const viewport = $("#map");
      const sameSize = viewport.clientWidth === camera.width && viewport.clientHeight === camera.height;
      engine.map.easeTo({center: camera.center, zoom: camera.zoom,
        ...(camera.mode === engine.mode ? {bearing: camera.bearing, pitch: camera.pitch} : {}),
        padding: sameSize ? camera.padding : padding(), duration: duration(600)});
    }
  } else if (["network", "booking"].includes(corridorView.tab) && review.route) {
    corridorView.tab = "capacity-impact";
    restoreCorridorTerminalSnapshot(review.responseOrigin);
    focusCorridorInspectorControl($("#corridor-response-capacity") ?? $("#corridor-capacity-impact-heading"));
  }
}

function corridorCapacityOrderPanel(report, orders, hazard) {
  const scenario = activeCorridorScenario;
  const forecast = report.year === corridorYear(corridorRun) && report.year > corridorRun.completedYears;
  const comparison = hazard ? tr("无灾害减容", "Without disaster losses") : tr("无运力调整", "Without capacity changes");
  const period = forecast ? tr("本年预计", "Current forecast") : tr("实际结算", "Actual result");
  return orders.map(({id, year, rows}) => `
    <section class="corridor-order-targets corridor-capacity-orders" data-capacity-order-review="${id}">
      <h3>${tr(`第 ${year} 年订单影响`, `Year ${year} order impact`)}</h3>
      <p class="fine">${comparison} → ${period} · ${localized(scenario.contractMarkets.groups[id].label)}</p>
      ${rows.map(({owner, deliveries, orders}) => `<div class="corridor-limit" data-capacity-order-region="${owner}">
        <span>${corridorRegionName(owner)}<small>${tr("本年交付", "Deliveries this year")} ${format(deliveries[0])} → ${corridorBatches(deliveries[1])}</small></span>
        <strong>${format(orders[0])} → ${corridorBatches(orders[1])}</strong></div>`).join("")}
    </section>`).join("");
}

function corridorCapacityOrderAlert(report, orders) {
  if (report.year <= corridorRun.completedYears) return null;
  return orders?.find(({rows}) => rows.some(({orders}) => orders[0] !== orders[1]));
}

function corridorCapacityRouteResponse(id, label, style) {
  return `<button type="button" class="${style}" data-corridor-action="capacity-response" data-corridor-id="${id}">
    ${label}</button>`;
}

function corridorHazardFacilityPanel(node, report, impact) {
  const scenario = activeCorridorScenario;
  const limits = corridorHazardFacilityStages(node, report);
  const flows = corridorCapacityImpactFlows(report.flow, impact);
  const stage = corridorView.selection.terminalStage ?? scenario.nodes[node].limit;
  const active = corridorCapacityUseComparison(flows, stage);
  const title = localized(corridorTerminalSites[node]?.label ?? scenario.nodes[node].label);
  const name = id => localized(corridorTerminalSites[node]?.stageLabels?.[id] ??
    corridorTerminalSites[node]?.berthLabels?.[id] ?? scenario.limits[id]);
  const projected = corridorView.capacityReview?.landfall ? tr("登陆预估", "Landfall forecast")
    : report.year <= corridorRun.completedYears ? tr("实际结算", "Settled result") : tr("本年预估", "Year forecast");
  const cards = limits.map(id => {
    const {before, after} = flows;
    const pair = flow => format(flow.used[id]) + "/" + format(flow.limits[id]);
    return `<button type="button" class="secondary" data-corridor-action="hazard-facility-stage" data-corridor-id="${id}"
      data-hazard-facility-stage="${id}" data-capacity-cut="${after.limits[id] < before.limits[id]}" aria-pressed="${stage === id}">
      <span>${name(id)}</span><strong>${pair(before)} → ${pair(after)}</strong></button>`;
  }).join("");
  const routes = active?.routes.slice().sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) ||
    b.after - a.after || corridorTie(a.id, b.id));
  return `<section class="corridor-event-impact corridor-hazard-facility" data-capacity-impact="hazard" data-hazard-facility="${node}"
    ${corridorView.capacityReview?.landfall ? `data-landfall-forecast="${report.year}"` : ""}>
    <div class="section-bar"><h2 id="corridor-hazard-facility-heading" tabindex="-1">${title}</h2>
      <button type="button" class="secondary" data-corridor-action="hazard-facility-back">${tr("返回改道图", "Back to rerouting")}</button></div>
    <p class="subhead">${corridorYearLabel(report.year)} · ${projected}</p>
    <p class="fine">${tr("已用／上限 · 无灾害减容 → ", "Used / limit · Without disaster losses → ")}${projected}</p>
    <div class="corridor-terminal-stages">${cards}</div>
    ${routes?.length ? `<h3>${name(stage)} · ${tr("占用线路", "Routes using this stage")}</h3>
      <div class="corridor-route-list">${corridorImpactRouteCards(routes)}</div>` : ""}
  </section>`;
}

function corridorEventImpactPanel(report, {impact, hazard, orders = []}) {
  const inspection = corridorHazardFacility(report);
  if (inspection) return corridorHazardFacilityPanel(inspection, report, impact);
  const {event} = report;
  const landfall = Boolean(corridorView.capacityReview?.landfall);
  const scenario = activeCorridorScenario;
  const routes = corridorImpactRoutesByRelevance(impact);
  const selected = corridorView.selection?.type === "corridor-route" && routes.some(({id}) => id === corridorView.selection.id);
  const orderAlert = corridorCapacityOrderAlert(report, orders);
  const response = orderAlert && selected && corridorCurrentRoute(corridorView.selection.id);
  const routeDetails = selected ? corridorComparedRouteCapacity(corridorCapacityImpactFlows(report.flow, impact), hazard ? "hazard" : "event") : "";
  const limits = [...impact.limits].sort((a, b) => (a.after - a.before) - (b.after - b.before));
  const review = corridorView.capacityReview;
  const primaryLimit = review?.terminalLimit ?? (review?.origin.handoff ? scenario.strategy.roles[corridorRun.side].primary : null);
  const primary = limits.find(({id, before, after}) => id === primaryLimit && after < before);
  const otherLimits = limits.filter((limit) => limit !== primary);
  const limitRow = ({id, before, after}) => `<div class="corridor-limit" data-capacity-limit="${id}">
    <span>${localized(scenario.limits[id])}</span><strong>${format(before)} → ${format(after)}</strong></div>`;
  const cash = Object.entries(impact.cash).filter(([, delta]) => delta).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const season = !hazard && event.market && scenario.marketCycles.conditions.find(({id}) => id === event.market.id);
  const facility = hazard && localized(scenario.nodes[hazard.node].label);
  return `<section class="corridor-event-impact" data-capacity-impact="${hazard ? "hazard" : "event"}"
    ${landfall ? `data-landfall-forecast="${report.year}"` : ""}>
    <h2 id="corridor-capacity-impact-heading" tabindex="-1">${landfall ? tr("台风登陆货运预估", "Typhoon landfall forecast")
      : hazard ? tr("灾害冲击与货运改道", "Disaster impact and rerouting")
      : tr("运力变动与分流", "Capacity changes and rerouting")}</h2>
    ${corridorCapacityOrderPanel(report, orders, hazard)}
    ${primary ? limitRow(primary) : ""}
    ${hazard ? `<div class="corridor-impact-site"><span>${landfall ? corridorYearLabel(report.year) : corridorHazardTitle(hazard)}</span>
      <button type="button" class="secondary" data-corridor-action="hazard-site">
        ${corridorHasHazardFacilityScene(hazard.node) ? tr(`查看${facility}近景`, `Inspect ${facility}`)
          : tr(`定位${facility}`, `Locate ${facility}`)}</button>
      ${review?.origin.handoff && review.year === null ? `<button type="button" class="secondary" data-corridor-action="hazard-response">
        ${tr("本年应对", "This year's response")}</button>` : ""}</div>` :
      `<p class="subhead">${localized(event.label)}${season ? ` · ${localized(season.label)}` : ""}</p>`}
    ${hazard ? corridorHazardLocalImpact(hazard, {onMap: true}) : ""}
    ${routes.length ? `<div class="corridor-route-list">${corridorImpactRouteCards(routes, routeDetails)}</div>` :
      `<p class="fine">${tr("两种运力下，各线路货量相同。", "Both capacity cases carry the same volume on each route.")}</p>`}
    ${response ? corridorCapacityRouteResponse(corridorView.selection.id, tr("线路方案", "Route plans"), "secondary") : ""}
    ${hazard ? corridorHazardSupplyResponse(report, !landfall && report.year > corridorRun.completedYears, {onMap: true, landfall}) : ""}
    ${otherLimits.length ? `<details class="corridor-details"${routes.length ? "" : " open"}><summary>${primary
      ? tr("其他环节的运力上限", "Capacity at other stages") : tr("各环节的运力上限", "Capacity by stage")}</summary>
      ${otherLimits.map(limitRow).join("")}</details>` : ""}
    ${cash.length ? `<details class="corridor-details"><summary>${tr("各地经营收支变化", "Changes in regional operating cash")}</summary>
      ${cash.map(([id, delta]) => `<div class="corridor-limit" data-capacity-cash="${id}"><span>${corridorRegionName(id)}</span>
        <strong>${corridorSigned(delta)}</strong></div>`).join("")}</details>` : ""}
    <p class="fine">${landfall ? tr("根据本年已安排的工程、发运和预约，推演登陆年的货量及分流。后续选择会改变预计结果。",
      "Projects, dispatch and bookings already planned inform this landfall forecast. Later decisions can change the result.")
      : hazard ? tr("对照使用相同的订单、工程、采购、发运与生效预约，比较灾害减容的影响。",
      "Both cases keep orders, projects, sourcing, dispatch and active bookings fixed to show the effect of capacity losses.")
      : tr("对照只取消本年运力调整，保留同样的订单、工程和生效预约。图中的运力变化含年度事件和市场周期。",
      "The comparison removes this year’s capacity adjustments and keeps orders, projects and active bookings fixed. Capacity adjustments include annual events and market conditions.")}</p>
  </section>`;
}

function corridorEventImpactDock(report, {local, network, hazard, firstBuild, orders}) {
  const id = corridorView.selection?.type === "corridor-route" ? corridorView.selection.id : null;
  const capacityReview = corridorView.capacityReview;
  const landfall = Boolean(capacityReview?.landfall);
  const fromReport = hazard && capacityReview?.origin.tab === "report" && capacityReview.year === null;
  const response = !firstBuild && !landfall && id && corridorCurrentRoute(id);
  const review = corridorCapacityOrderAlert(report, orders);
  const localOrders = review?.rows.find(({owner}) => owner === corridorRun.side)?.orders;
  const preparation = landfall && corridorHazardWarningPlans(activeCorridorScenario, corridorRun, hazard).length;
  const forecast = report.year > corridorRun.completedYears;
  const year = corridorYearLabel(report.year);
  const title = forecast ? tr("预计影响", "Projected impact") : tr("结算影响", "Settled impact");
  const localLabel = hazard ? corridorRegionName(hazard.owner) + " · " + tr("经营货量", "Freight activity")
    : corridorLocalActivityLabel(activeCorridorScenario, corridorRun.side);
  const pair = ([before, after]) => `${format(before)} → ${format(after)}`;
  const overview = corridorDockOverview(year, `${pair(local)} ${tr("批", "lots")}`, {
    review: firstBuild ? "first-build-impact" : hazard ? "hazard-impact" : "capacity-impact",
    accessibleTitle: `${year} · ${title} · ${localLabel}`,
  });
  const metric = (label, values, kind) => `<div class="dock-stat" data-capacity-${kind}><span>${label}</span>
    <strong>${pair(values)}</strong></div>`;
  return `${overview}<div class="dock-turn" id="corridor-turn-description"><strong>${year} · ${title}</strong>
    <small>${firstBuild ? tr("未建设 → 投运后", "No build → with project")
      : landfall ? tr("无台风减容 → 登陆预估", "Without typhoon losses → landfall forecast")
      : hazard ? tr("无灾害减容 → 本年", "Without disaster losses → this year")
      : tr("无运力调整 → 本年", "Without capacity changes → this year")}</small></div>
    <div class="dock-metrics corridor-planning-metrics" id="corridor-turn-metrics" style="--corridor-metrics:${localOrders ? 3 : 2}">
      ${metric(localLabel, local, "local")}
      ${localOrders ? metric(tr(`第 ${review.year} 年订单（批）`, `Year ${review.year} orders (lots)`), localOrders, "orders") : ""}
      ${metric(tr("全网交付（批）", "Network deliveries (lots)"), network, "network")}</div>
    <div class="corridor-opening-actions">
      <button type="button" class="${response || preparation || review ? "secondary" : "primary"}" data-corridor-action="capacity-back">${firstBuild
        ? tr("返回地块", "Back to plot") : fromReport
        ? tr("返回战报", "Back to report") : landfall
        ? tr("返回预警", "Back to watch") : corridorView.capacityReview?.terminalLimit
        ? tr("返回泊位", "Back to berth") : tr("返回", "Back")}</button>
      ${review ? `<button type="button" class="primary" id="corridor-capacity-order-compare" data-corridor-action="open-planner"
        data-corridor-id="orders" data-corridor-origin="capacity-orders">${tr("比较订单方案", "Order plans")}</button>`
        : response ? corridorCapacityRouteResponse(id, forecast ? tr("应对方案", "Compare responses")
          : tr("本年可选方案", "Current options"), "primary") : ""}
      ${preparation ? `<button type="button" class="primary" data-corridor-action="hazard-prepare">
        ${tr("比较登陆前安排", "Compare preparations")}</button>` : ""}
    </div>`;
}

function corridorOpeningMapButton(showing, compact = false) {
  return `<button type="button" class="secondary" id="corridor-opening-map" aria-pressed="${showing}"
    data-corridor-action="opening-map">${compact ? tr("影响地图", "Impact map") : tr("在地图看工程影响", "Map opening impact")}</button>`;
}

function corridorLocalResults(report, openingImpact) {
  const scenario = activeCorridorScenario;
  const side = corridorRun.side;
  const opened = report.opened.filter(({owner}) => owner === side);
  const names = opened.map(({id}) => localized(corridorProject(scenario, id, corridorRun).label)).join(tr("、", ", "));
  const order = report.ordered.find(({id, owner}) => owner === side && !opened.some((project) => project.id === id));
  const label = order && localized(corridorProject(scenario, order.id, corridorRun).label);
  const due = order && corridorYearLabel(corridorProjectYear(scenario, order));
  const activity = order ? [...opened, order] : opened;
  const showing = corridorView.layer === "opening-impact";
  const next = corridorYearLabel(corridorYear(corridorRun));
  const firstReceipt = corridorFirstYearReport(report);
  const plan = !firstReceipt && report.year === corridorRun.completedYears && !corridorFinished(corridorRun, scenario);
  const first = report.year === 1 && openingImpact;
  const receiptComparison = first && corridorReceiptComparison(report);
  const primary = first && (first.limits.find(({id}) => id === scenario.strategy.roles[side].primary) ?? first.limits[0]);
  const peer = first && corridorOpeningPeerBalance(first, side);
  const record = report.year === 1 ? atlasPlaytest?.entryButton() ?? "" : "";
  const localLots = corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report));
  const summary = `<div class="corridor-summary">
    <div><small>${corridorLocalActivityLabel(scenario, side)}</small>
      <strong>${first && first.localBefore !== undefined ? `${format(first.localBefore)} → ${localLots}` : localLots}</strong></div>
    <div><small>${first ? tr("期末预算", "Closing budget") : tr("本地期末预算", "Local closing budget")}</small>
      <strong>${budgetPoints(report.closing[side])}</strong></div>
  </div>`;
  return `<section class="corridor-early-result" data-opening-result-year="${report.year}">
    ${first || firstReceipt ? `<div class="corridor-first-build-result" data-first-build="result">
      <div class="section-bar"><h3 id="corridor-first-result-heading" tabindex="-1">${first
        ? tr("首项工程效果", "Project impact") : tr("首年结算", "Year 1 results")}</h3>
        ${receiptComparison ? `<div class="corridor-receipt-phases" role="group" aria-label="${tr("工地投运前后", "Worksite before and after opening")}">
          <button type="button" class="secondary" data-corridor-action="receipt-phase" data-corridor-id="before"
            aria-pressed="${receiptComparison.before}">${tr("未投运", "Before")}</button>
          <button type="button" class="secondary" data-corridor-action="receipt-phase" data-corridor-id="operating"
            aria-pressed="${!receiptComparison.before}">${tr("已投运", "Opened")}</button>
        </div>` : first ? `<small>${tr("未投运 → 实际", "No opening → actual")}</small>` : ""}</div>
      ${summary}
      ${first ? corridorOpeningPeerRow(peer, first) : ""}
      ${primary ? `<div class="corridor-limit"><span>${localized(scenario.limits[primary.id])}</span>
        <strong>${format(primary.before)} → ${format(primary.after)}</strong></div>` : ""}
      ${first && !firstReceipt ? `<div class="inline-actions corridor-early-actions">${corridorOpeningMapButton(showing, true)}</div>` : ""}
    </div>` : summary}
    ${openingImpact && !first || plan || record ? `<div class="inline-actions corridor-early-actions">
      ${openingImpact && !first ? corridorOpeningMapButton(showing) : ""}
      ${plan ? `<button class="primary" type="button" data-corridor-action="tab" data-corridor-id="plan">${tr(`安排${next}`, `Plan ${next}`)}</button>` : ""}
      ${record}
    </div>` : ""}
    ${names ? `<p class="fine">${tr(`${names}已投运。`, `${names} opened.`)}</p>` : ""}
    ${order ? `<p class="fine">${tr(`${label}已开工，预计${due}投运。`, `${label} began construction and is due in ${due}.`)}</p>` : ""}
    ${activity.length ? `<div class="inline-actions corridor-opened-facilities">${activity.map(({id}) => {
        const project = corridorProject(scenario, id, corridorRun);
        return `<button type="button" class="secondary" data-corridor-action="facility-opened" data-corridor-id="${project.node}"
          data-corridor-plot="plot/${project.plot}">${tr(`查看${localized(scenario.nodes[project.node].label)}`, `View ${localized(scenario.nodes[project.node].label)}`)}</button>`;
      }).join("")}</div>` : ""}
    ${showing && openingImpact ? corridorOpeningImpactPanel(report, openingImpact) : ""}
  </section>`;
}

function corridorDevelopmentReport(report) {
  const retained = report.developmentRelief.map(({id, amount}) => `${localized(activeCorridorScenario.limits[id])} +${format(amount)}`);
  return `<p class="corridor-explanation corridor-path-disruption">${tr(`应急枢纽本年抵消的减容 · ${retained.join(" · ")}`,
    `Continuity hub capacity preserved this year · ${retained.join(" · ")}`)}</p>`;
}
