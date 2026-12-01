function corridorSourceName(choice, product, input) {
  if (choice === "auto") return tr("总成本最低", "Lowest total cost");
  if (choice === "stock") return tr("往年库存", "Prior-year stock");
  if (choice === "local") {
    const recipe = activeCorridorScenario.industry.recipes[product];
    const label = (input === undefined ? recipe?.local : recipe?.inputs?.[input]?.local)?.label;
    return label ? localized(label) : tr("本地部件", "Local modules");
  }
  return corridorRegionName(activeCorridorScenario.freight[choice].owner);
}

function corridorIngredientName({product, input}) {
  return localized(activeCorridorScenario.industry.recipes[product].inputs[input].label);
}

function corridorIndustryChains(chains) {
  if (!chains?.length) return "";
  const {freight} = activeCorridorScenario;
  const rows = chains.map(({stages, lots}) => {
    const first = stages[0];
    const regions = stages.map(({product}) => corridorRegionName(freight[product].owner));
    if (first.source === "stock") regions[0] = tr(`${regions[0]}的往年库存`, `Prior-year stock in ${regions[0]}`);
    else if (first.source === "local") regions[0] = tr(`${regions[0]}本地部件`, `Local inputs in ${regions[0]}`);
    else regions.unshift(corridorRegionName(freight[first.source].owner));
    return `<li class="corridor-chain"><span>${regions.join(" → ")}</span><strong>${corridorBatches(lots)}</strong></li>`;
  }).join("");
  return `<div class="corridor-industry-chains"><strong>${tr("经过封测的交付链", "Multi-stage deliveries")}</strong><ul>${rows}</ul></div>`;
}

function corridorIndustryPlan(report) {
  const {freight} = activeCorridorScenario;
  const own = Object.entries(report.flow.manufacturing).filter(([id]) => freight[id].owner === corridorRun.side);
  if (!own.length) return "";
  const rows = own.map(([product, {preference, spend, inputs}]) => {
    const label = inputs ? localized(freight[product].label) : tr("部件采购", "Component sourcing");
    const summary = inputs ? tr("原料采购", "Material sourcing") : corridorSourceName(preference, product);
    return `<p>${label} · ${summary} · ${tr("预计", "Projected")} ${budgetPoints(spend)}</p>`;
  }).join("");
  return `<div class="corridor-sourcing-link">
    <div>${rows}</div>
    <button class="secondary" type="button" data-corridor-action="tab" data-corridor-id="network">${tr("选择来源", "Choose source")}</button>
  </div>`;
}

function corridorProductionShortageText(recipe, missing) {
  const names = missing.map(input => input === null ? tr("生产部件", "production components") : localized(recipe.inputs[input].label));
  const joined = names.join(tr("、", " / "));
  return names.length ? tr(`缺少${joined}`, `Limited by ${joined}`)
    : tr("采购与出货共用运力受限", "Inputs and exports compete for capacity");
}

function corridorProductionPressurePanel(report, forecast = false) {
  const constraints = corridorProductionConstraints.get(report.flow);
  if (!constraints) return "";
  const {industry, freight, routes} = activeCorridorScenario;
  return [...constraints].map(([product, {route, spare, missing}]) => {
    const recipe = industry.recipes[product];
    const reason = corridorProductionShortageText(recipe, missing);
    const {delivered, orders} = report.flow.shipments[product];
    const volume = tr(`${forecast ? "预计交付" : "已交付"} ${delivered}／${orders} 批`, `${delivered}/${orders} lots ${forecast ? "projected" : "delivered"}`);
    const source = forecast ? missing.find((input) => (input === null ? recipe : recipe.inputs[input]).suppliers.length) : undefined;
    return `<article class="corridor-industry-card corridor-production-pressure" data-production-pressure="${product}">
      <div class="section-bar"><strong>${localized(freight[product].label)}</strong><span>${volume}</span></div>
      <p><strong>${reason}</strong></p>
      <p class="fine">${localized(routes[route].label)} · ${tr(`补库前尚余 ${corridorBatches(spare)}出口运力`,
        `${corridorBatches(spare)} of export capacity before replenishment`)}</p>
      <div class="inline-actions"><button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${route}">
        ${tr("查看出口线", "View export route")}</button>
      ${source !== undefined ? `<button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="source"
        data-corridor-product="${product}"${source === null ? "" : ` data-corridor-input="${source}"`}>${tr("比较本年采购", "Compare sourcing")}</button>` : ""}</div>
    </article>`;
  }).join("");
}

function corridorKyushuIndustries(report, forecast = false) {
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  const {side} = run;
  if (side !== "kyushu" || !scenario.projectRulesets?.[run.projectRules]?.["kyushu-main-yard"]) return "";
  const {flow, year, projects} = report;
  const chosen = projects.find(({id, owner}) => owner === side && scenario.regions[side].first.includes(id));
  const electronics = chosen?.id === "kyushu-main-yard";
  const steel = chosen?.id === "kyushu-backup-yard";
  const current = forecast && year === corridorYear(run) && !corridorFinished(run, scenario);
  const supply = "hedland-yawata-joint";
  const quote = {id: supply, contribution: scenario.cooperation.projects[supply].shares[0]};
  const compareOre = current && steel && !run.draft.joint && !corridorJointReason(scenario, run, year, quote);
  const wafer = "kikuyo-wafer-line";
  const compareWafer = current && electronics && corridorClosingWindow(scenario, run) &&
    !corridorProjectReason(run, side, wafer, scenario);
  const shipped = id => {
    const {delivered, orders} = flow.shipments[id];
    return `${format(delivered)} / ${format(orders)}`;
  };
  const occupied = id => `${format(flow.used[id])} / ${format(flow.limits[id])}`;
  const row = (id, label, value) => `<div class="corridor-limit" data-kyushu-metric="${id}">
    <span>${label}</span><strong>${value}</strong></div>`;
  const locate = (id, label) => `<button type="button" class="secondary" data-corridor-action="locate-node" data-corridor-id="${id}">${label}</button>`;
  const reserve = id => corridorBatches(flow.stock[id].closing);
  return `<section class="corridor-explanation" aria-labelledby="corridor-kyushu-industries" data-kyushu-industries="${year}">
    <div class="section-bar"><h3 id="corridor-kyushu-industries" tabindex="-1">${tr("九州两条产业链", "Kyushu’s two supply chains")}</h3>
      <small>${corridorYearLabel(year)} · ${forecast ? tr("预计", "Forecast") : tr("实绩", "Settled")}</small></div>
    <article class="corridor-industry-card" data-kyushu-chain="precision">
      <h4>${tr("熊本 → 博多", "Kumamoto to Hakata")}</h4>
      ${row("equipment", tr("设备交付／订单", "Equipment delivered / ordered"), shipped("kyushu"))}
      ${row("wafers", tr("晶圆到台湾", "Wafers delivered to Taiwan"), corridorBatches(flow.shipments["kyushu-taiwan-wafers"].delivered))}
      ${row("hakata-used", tr("博多共用装卸", "Shared Hakata handling"), occupied("hakata"))}
      <div class="inline-actions">${locate("kikuyo", tr("查看菊阳", "View Kikuyo"))}
        ${locate("hakata", tr("查看博多", "View Hakata"))}
        ${compareWafer ? `<button type="button" class="primary" id="corridor-kyushu-wafer-comparison"
          data-corridor-action="open-planner" data-corridor-id="closing" data-corridor-origin="kyushu-wafer"
          data-corridor-option="build/${wafer}">${tr("比较晶圆扩产", "Compare wafer expansion")}</button>` : ""}</div>
    </article>
    <article class="corridor-industry-card" data-kyushu-chain="steel">
      <h4>${tr("北九州 → 八幡", "Kitakyushu to Yawata")}</h4>
      ${row("steel", tr("钢材交付／订单", "Steel delivered / ordered"), shipped("kyushu-steel"))}
      ${row("bulk-used", tr("原料接卸与钢材装船共用", "Shared inbound and outbound handling"), occupied("kitakyushuBulk"))}
      ${row("ore-reserve", tr("铁矿期末库存", "Closing ore stock"), reserve("yawata-ore"))}
      ${row("coal-reserve", tr("冶金煤期末库存", "Closing coal stock"), reserve("yawata-coal"))}
      <div class="inline-actions">${locate("kitakyushu-dock", tr("查看码头", "View materials dock"))}
        ${locate("yawata-mill", tr("查看八幡", "View Yawata"))}
        ${compareOre ? `<button type="button" class="primary" data-corridor-action="open-joint" data-corridor-id="${supply}">
          ${tr("比较铁矿共建", "Compare ore partnership")}</button>` : ""}</div>
    </article>
    <p class="fine">${corridorSourceLink("hakataTerminal")} · ${corridorSourceLink("yawataBase")}</p>
  </section>`;
}

function corridorPilbaraPorts(report, forecast = false) {
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  if (run.side !== "pilbara" || !scenario.projectRulesets?.[run.projectRules]?.["pilbara-main-yard"]) return "";
  const {flow, year, projects} = report;
  const foundation = projects.find(({id, owner}) => owner === run.side && scenario.regions.pilbara.first.includes(id));
  const current = forecast && year === corridorYear(run) && !corridorFinished(run, scenario);
  const mine = "pilbara-consolidation";
  const challenge = corridorChallengeForRun(run);
  const compareMine = current && foundation?.id === "pilbara-main-yard" && corridorClosingWindow(scenario, run) &&
    !(challenge?.tradePreparation && year === challenge.year) && !corridorProjectReason(run, run.side, mine, scenario);
  const occupied = id => `${format(flow.used[id])} / ${format(flow.limits[id])}`;
  const row = (label, value) => `<div class="corridor-limit"><span>${label}</span><strong>${value}</strong></div>`;
  const ports = [["port-hedland", "hedland"], ["dampier", "dampier"]].map(([node, outlet]) => {
    const exportRoute = `pilbara-${outlet}-direct`;
    const supplyRoute = `${outlet}-ore-yawata`;
    const direct = flow.routes[exportRoute].lots;
    const supply = flow.routes[supplyRoute].lots;
    return `<article class="corridor-industry-card" data-pilbara-port="${node}"
      data-pilbara-export="${direct}" data-pilbara-yawata="${supply}">
      <h4>${localized(scenario.nodes[node].label)}</h4>
      ${row(tr("直出铁矿", "Direct exports"), corridorBatches(direct))}
      ${row(tr("到八幡的铁矿", "Ore to Yawata"), corridorBatches(supply))}
      ${row(tr("进港铁路占用", "Rail use / capacity"), occupied(`${outlet}Rail`))}
      ${row(tr("装船占用", "Loading use / capacity"), occupied(`${outlet}Bulk`))}
      <div class="inline-actions">
        <button type="button" class="secondary" data-corridor-action="locate-node" data-corridor-id="${node}">${tr("查看港区", "View port")}</button>
        <button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${supplyRoute}">${tr("追踪八幡航线", "Trace the Yawata route")}</button>
      </div>
    </article>`;
  }).join("");
  return `<section class="corridor-explanation" aria-labelledby="corridor-pilbara-ports" data-pilbara-ports="${year}">
    <div class="section-bar"><h3 id="corridor-pilbara-ports" tabindex="-1">${tr("皮尔巴拉两港发运", "Pilbara ore shipments")}</h3>
      <small>${corridorYearLabel(year)} · ${forecast ? tr("预计", "Forecast") : tr("实绩", "Settled")}</small></div>
    ${row(tr("两港共用的矿区出货", "Mine output shared by both ports"), occupied("oreProduction"))}
    ${compareMine ? `<button type="button" class="primary" data-corridor-action="open-planner" data-corridor-id="closing"
      data-corridor-origin="pilbara-ore" data-corridor-option="build/${mine}">${tr("比较矿区扩产", "Compare ore expansion")}</button>` : ""}
    ${ports}
    <p class="fine">${corridorSourceLink("pilbaraPorts")} · ${corridorSourceLink("pilbaraDampier")}</p>
  </section>`;
}

function corridorTaiwanChipChain(report, forecast = false) {
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  if (!scenario.projectRulesets?.[run.projectRules]?.["taiwan-main-yard"]) return "";
  const {flow, year, projects} = report;
  const {lots, outputs, preference} = flow.manufacturing.taiwan;
  const foundation = projects.find(({id, owner}) => owner === run.side && scenario.regions.taiwan.first.includes(id));
  const challenge = corridorChallengeForRun(run);
  const exportYard = "kaohsiung-yard";
  const closing = forecast && year === corridorYear(run) && corridorClosingWindow(scenario, run);
  const exportUpgrade = closing && foundation?.id === "taiwan-main-yard" &&
    !(challenge?.tradePreparation && year === challenge.year) && !corridorProjectReason(run, run.side, exportYard, scenario);
  const sourceChange = closing && foundation?.id === "taiwan-backup-yard" && preference !== "local";
  const inputs = [["kyushu-taiwan-wafers", ["九州", "Kyushu"]], ["local", ["本地", "Local"]], ["stock", ["库存", "Stock"]]];
  const destinations = [["taiwan", ["其他出口", "Other exports"]],
    ["taiwan-vietnam-chips", ["海防", "Hai Phong"]], ["taiwan-johor-chips", ["柔佛", "Johor"]]];
  const figures = (items, counts, label, stage) => `<dl class="corridor-factory-inputs" aria-label="${localized(label)}">
    ${items.map(([id, name]) => `<div data-taiwan-${stage}="${id}"><dt>${localized(name)}</dt><dd>${corridorBatches(counts[id] ?? 0)}</dd></div>`).join("")}
    </dl>`;
  return `<section class="corridor-explanation" aria-labelledby="corridor-taiwan-chips" data-taiwan-chips="${year}">
    <div class="section-bar"><h3 id="corridor-taiwan-chips" tabindex="-1">${tr("楠梓晶圆与芯片", "Nanzih wafers and chips")}</h3>
      <small>${corridorYearLabel(year)} · ${forecast ? tr("预计", "Forecast") : tr("实绩", "Settled")}</small></div>
    <h4>${tr("投产晶圆", "Wafer inputs")}</h4>
    ${figures(inputs, lots, ["投产晶圆来源", "Wafer sources used"], "input")}
    <h4>${tr("封测交付", "Packaged chip deliveries")}</h4>
    ${figures(destinations, outputs, ["芯片交付目的地", "Chip destinations"], "output")}
    <div class="corridor-limit"><span>${tr("高雄共用装卸", "Shared Kaohsiung handling")}</span>
      <strong>${format(flow.used.kaohsiung)} / ${format(flow.limits.kaohsiung)}</strong></div>
    ${exportUpgrade || sourceChange ? `<button type="button" class="primary" data-corridor-action="open-planner"
      data-corridor-id="closing" data-corridor-origin="taiwan-capacity"
      data-corridor-option="${exportUpgrade ? "build/" + exportYard : "source/taiwan/local"}">
      ${exportUpgrade ? tr("比较直航扩容", "Compare direct sailings") : tr("比较本地供料", "Compare local wafers")}</button>` : ""}
    <div class="inline-actions">
      <button class="secondary" type="button" data-corridor-action="locate-node" data-corridor-id="nanzih">${tr("查看楠梓", "View Nanzih")}</button>
      <button class="secondary" type="button" data-corridor-action="locate-node" data-corridor-id="kaohsiung">${tr("查看高雄", "View Kaohsiung")}</button>
      <button class="secondary" type="button" data-corridor-action="locate-route" data-corridor-id="kyushu-taiwan-input">${tr("追踪九州来料", "Trace Kyushu wafers")}</button>
    </div>
    <p class="fine">${corridorSourceLink("nanzih")} · ${corridorSourceLink("kaohsiungWaferFabs")}</p>
  </section>`;
}

function corridorOdishaSteelChain(report, forecast = false) {
  const scenario = activeCorridorScenario;
  const run = corridorRun;
  if (!scenario.projectRulesets?.[run.projectRules]?.["odisha-main-hub"]) return "";
  const {flow, year, projects} = report;
  const {ore, coal} = flow.manufacturing["odisha-steel"].inputs;
  const inputs = [["昆士兰来煤", "Queensland coal", coal.lots["queensland-odisha-coal"]],
    ["现货煤", "Spot coal", coal.lots.local], ["库存煤", "Coal from stock", coal.lots.stock]];
  const stock = flow.stock["odisha-coal"];
  const {delivered, orders} = flow.shipments["odisha-steel"];
  const inbound = ["hay-coal-paradip", "abbot-coal-paradip"];
  const outbound = ["odisha-direct", "odisha-tuas"];
  const volume = routes => corridorTotal(routes, id => flow.routes[id].lots);
  const incomingCoal = volume(inbound);
  const shippedSteel = volume(outbound);
  const railLimit = flow.limits.paradipRail;
  const railShare = count => railLimit ? count / railLimit * 100 : 0;
  const foundation = projects.find(({id, owner}) => owner === run.side && scenario.regions.odisha.first.includes(id))?.id;
  const port = foundation === "odisha-main-yard";
  const reserve = foundation === "odisha-backup-yard";
  const current = forecast && year === corridorYear(run) && !corridorFinished(run, scenario);
  const closing = current && corridorClosingWindow(scenario, run);
  const project = reserve ? "odisha-rail-relief" : "odisha-ore-yard";
  const challenge = corridorChallengeForRun(run);
  const compareBuild = closing && (port || reserve) && !(challenge?.tradePreparation && year === challenge.year) &&
    !corridorProjectReason(run, run.side, project, scenario);
  const draw = current && reserve && scenario.strategy.checkYears.includes(year)
    ? corridorStockDrawOption(run, "odisha-coal", stock.opening - stock.lost) : null;
  const joint = "hay-paradip-joint";
  const offer = {id: joint, contribution: scenario.cooperation.projects[joint].shares[0]};
  const canOffer = current && port && year < 9 && !run.draft.joint && !corridorJointReason(scenario, run, year, offer);
  const routeButton = id => `<button type="button" class="corridor-limit" data-corridor-action="locate-route" data-corridor-id="${id}">
    <span>${localized(scenario.routes[id].label)}</span><strong>${corridorBatches(flow.routes[id].lots)}</strong></button>`;
  return `<section class="corridor-explanation" aria-labelledby="corridor-odisha-steel" data-odisha-steel="${year}">
    <div class="section-bar"><h3 id="corridor-odisha-steel" tabindex="-1">${tr("卡林加纳加尔钢铁链", "Kalinganagar steel chain")}</h3>
      <small>${corridorYearLabel(year)} · ${forecast ? tr("预计", "Forecast") : tr("实绩", "Settled")}</small></div>
    <div class="corridor-limit"><span>${tr("钢材交付／订单", "Steel delivered / ordered")}</span><strong>${format(delivered)} / ${format(orders)}</strong></div>
    <div class="corridor-limit"><span>${tr("国内铁矿使用／上限", "Domestic ore used / capacity")}</span>
      <strong>${format(ore.lots.local)} / ${format(flow.limits.odishaOre)}</strong></div>
    <dl class="corridor-factory-inputs" aria-label="${tr("投产煤炭来源", "Coal sources used")}">
      ${inputs.map(([zh, en, count]) => `<div><dt>${tr(zh, en)}</dt><dd>${corridorBatches(count)}</dd></div>`).join("")}</dl>
    <div class="section-bar"><strong>${tr("双向港铁周转", "Shared two-way rail")}</strong>
      <span data-odisha-rail-use="${flow.used.paradipRail}">${format(flow.used.paradipRail)} / ${format(railLimit)}</span></div>
    <div class="corridor-rail-load" aria-hidden="true">
      <span style="width:${railShare(incomingCoal)}%"></span><span style="width:${railShare(shippedSteel)}%"></span></div>
    <dl class="corridor-factory-inputs" aria-label="${tr("铁路运量分配", "Rail allocation")}">
      <div><dt>${tr("煤炭进厂", "Coal inbound")}</dt><dd data-odisha-coal-rail="${incomingCoal}">${corridorBatches(incomingCoal)}</dd></div>
      <div><dt>${tr("钢材出港", "Steel outbound")}</dt><dd data-odisha-steel-rail="${shippedSteel}">${corridorBatches(shippedSteel)}</dd></div>
    </dl>
    ${canOffer ? `<button class="primary" type="button" data-corridor-action="open-joint" data-corridor-id="${joint}">
      ${tr("比较昆士兰供煤共建", "Compare the Queensland partnership")}</button>`
      : draw?.stock.choice === "draw-this-year" ? `<button class="primary" type="button" data-corridor-action="open-planner" data-corridor-id="stock"
        data-corridor-option="${draw.key}" data-corridor-warehouse="odisha-coal">${tr("试算本年领用", "Compare drawing stock this year")}</button>`
        : compareBuild ? `<button class="primary" type="button" data-corridor-action="open-planner" data-corridor-id="closing"
          data-corridor-origin="odisha-capacity" data-corridor-option="build/${project}">
          ${reserve ? tr("比较备用铁路", "Compare relief rail") : tr("比较焦达铁矿集货", "Compare Joda ore consolidation")}</button>` : ""}
    <div class="inline-actions">
      <button class="secondary" type="button" data-corridor-action="locate-node" data-corridor-id="kalinganagar">${tr("查看钢厂", "View steelworks")}</button>
      <button class="secondary" type="button" data-corridor-action="locate-node" data-corridor-id="paradip">${tr("查看港口", "View port")}</button>
      <button class="secondary" type="button" data-corridor-action="locate-node" data-corridor-id="odisha-ore">${tr("查看焦达", "View Joda")}</button>
    </div>
    <details class="corridor-details"><summary>${tr("追踪来煤与出货", "Trace incoming coal and steel shipments")}</summary>
      ${[...inbound, ...outbound].map(routeButton).join("")}</details>
    <p class="fine">${corridorSourceLink("odishaRailLogistics")} · ${corridorSourceLink("paradipTraffic")}</p>
  </section>`;
}

function corridorRegionalIndustryPanel(report, forecast = false) {
  switch (corridorRun.side) {
    case "kyushu": return corridorKyushuIndustries(report, forecast);
    case "pilbara": return corridorPilbaraPorts(report, forecast);
    case "taiwan": return corridorTaiwanChipChain(report, forecast);
    case "odisha": return corridorOdishaSteelChain(report, forecast);
    default: return "";
  }
}

function corridorSupplyRoute(product, report) {
  const scenario = activeCorridorScenario;
  return Object.values(report.flow.routes).filter(({cargo, id}) => cargo === product && corridorRouteOpen(scenario, scenario.routes[id], report.year))
    .sort((a, b) => Number(b.capacity > 0) - Number(a.capacity > 0) || a.unitCost - b.unitCost || corridorTie(a.id, b.id))[0];
}

function corridorSupplyBrief(report) {
  const {freight} = activeCorridorScenario;
  return Object.entries(freight).filter(([, item]) => item.owner === corridorRun.side && item.buyer).map(([id, item]) => {
    const route = corridorSupplyRoute(id, report);
    if (!route) return "";
    const lots = corridorBatches(report.flow.shipments[id].delivered);
    const price = budgetPoints(item.sale + route.unitCost);
    const terms = route.capacity > 0 ? tr(`预计交付 ${lots} · 到厂价 ${price}／批`, `Projected ${lots} · landed price ${price}/lot`)
      : tr("本年通道运力为零", "Zero route capacity this year");
    return `<div class="corridor-local-decision" data-supply-product="${id}">
      <span><strong>${localized(item.label)}</strong>
        <small>${terms}</small></span>
      <button type="button" class="secondary" data-corridor-action="locate-route" data-corridor-id="${route.id}">
        ${tr("查看买方采购", "Inspect buyer sourcing")}</button></div>`;
  }).join("");
}

function corridorSupplierMarket(product, report) {
  const {freight, industry} = activeCorridorScenario;
  const item = freight[product];
  if (item?.owner !== corridorRun.side || !item.buyer) return "";
  return Object.entries(industry.recipes).filter(([output]) => freight[output].owner === item.buyer)
    .flatMap(([output, recipe]) => corridorRecipeInputs(recipe).filter(([, ingredient]) => ingredient.suppliers.includes(product))
      .map(([input, ingredient]) => {
        const manufacturing = report.flow.manufacturing[output];
        const {lots} = manufacturing.inputs?.[input] ?? manufacturing;
        const title = input === undefined ? localized(freight[output].label) : localized(ingredient.label);
        const prices = [["local", ingredient.local.price], ...ingredient.suppliers.map((id) => {
          const route = corridorSupplyRoute(id, report);
          return [id, route?.capacity > 0 ? freight[id].sale + route.unitCost : null];
        })];
        return `<section class="corridor-industry-card corridor-supplier-market">
          <h3>${tr("买方采购", "Buyer sourcing")} · ${title}</h3>
          <table class="compare-table corridor-table"><thead><tr><th scope="col">${tr("来源", "Source")}</th>
            <th scope="col">${tr("最低到厂价（点／批）", "Lowest landed price (pts/lot)")}</th>
            <th scope="col">${tr("用于生产（批）", "Used in production (lots)")}</th></tr></thead><tbody>
            ${prices.map(([id, price]) => `<tr data-supply-source="${id}"${id === product ? ' class="corridor-supply-own"' : ""}>
              <th scope="row">${corridorSourceName(id, output, input)}</th><td>${price === null ? "—" : format(price)}</td>
              <td>${format(lots[id])}</td></tr>`).join("")}</tbody></table>
          <p class="fine">${tr("生产用量随买方选定的采购优先级及各段剩余运力变化。",
            "Usage depends on the buyer’s sourcing preference and remaining capacity along each route.")}</p></section>`;
      })).join("");
}

function corridorModuleSupplyPanel(report) {
  const scenario = activeCorridorScenario;
  const id = "jiangsu-johor-qualification";
  const project = scenario.cooperation?.projects[id];
  if (!project) return "";
  const {supplier, product} = project.qualification;
  const {flow, ledger, year} = report;
  const buyer = scenario.freight[product].owner;
  const seller = scenario.freight[supplier].owner;
  const shipped = flow.shipments[supplier].delivered;
  const used = flow.manufacturing[product].lots[supplier] ?? 0;
  const signed = report.cooperation.jointProjects.filter(order => order.id === id);
  const active = signed.findLast(order => corridorJointOperating(scenario, order, year));
  const latest = signed.at(-1);
  const terms = flow.qualifiedOrders?.[product];
  const qualified = terms?.project === id ? terms : null;
  const purchases = corridorTotal(ledger, row => row.kind === "components" && row.reference === supplier &&
    row.from === buyer && row.to === seller ? row.points : 0);
  const premium = qualified ? corridorTotal(ledger, row => row.kind === "qualified-sales" &&
    row.reference === product && row.to === buyer ? row.points : 0) : 0;
  const forecast = year > corridorRun.completedYears;
  const offer = forecast && !corridorRun.draft.joint && project.partners.includes(corridorRun.side) &&
    corridorEditableJointOffer(id, project);
  const canOffer = offer && !corridorJointReason(scenario, corridorRun, year, offer);
  const canSource = forecast && corridorRun.side === buyer && scenario.industry.compareSourcing;
  let status = tr("协议未生效", "Agreement inactive");
  if (qualified && active) {
    const end = corridorYearLabel(corridorQualificationEnd(scenario, active));
    status = tr(`协议有效至${end}`, `Agreement active through ${end}`);
  } else if (latest) {
    const opening = corridorJointOpening(scenario, latest);
    const date = corridorYearLabel(opening);
    status = opening > year ? tr(`${date}启用`, `Starts in ${date}`)
      : tr("供货期已结束", "Supply term ended");
  } else if (year < project.available) {
    const date = corridorYearLabel(project.available);
    status = tr(`${date}可谈供货协议`, `Terms available from ${date}`);
  }
  return `<section id="corridor-module-supply" class="corridor-industry-card corridor-module-supply"
      data-supply-year="${year}" data-supply-period="${forecast ? "forecast" : "settled"}"
      data-module-shipped="${shipped}" data-module-used="${used}" data-module-paid="${purchases}"
      data-module-qualified="${qualified?.lots ?? 0}" data-module-premium="${premium}">
    <div class="section-bar"><h3 id="corridor-module-supply-heading" tabindex="-1">${tr("江苏部件供货", "Jiangsu module supply")}</h3>
      <small>${status}</small></div>
    <div class="corridor-limit"><span>${tr("连云港发运", "Shipped from Lianyungang")}</span><strong>${corridorBatches(shipped)}</strong></div>
    <div class="corridor-limit"><span>${tr("士乃工厂投产", "Used in Senai production")}</span><strong>${corridorBatches(used)}</strong></div>
    <div class="corridor-limit"><span>${tr("柔佛投产部件付给江苏", "Johor pays Jiangsu for inputs used")}</span><strong>${budgetPoints(purchases)}</strong></div>
    <div class="corridor-limit"><span>${tr("柔佛达标成品／额度", "Johor qualified exports / allowance")}</span>
      <strong>${format(qualified?.lots ?? 0)} / ${format(qualified?.limit ?? 0)}</strong></div>
    <div class="corridor-limit"><span>${tr("柔佛取得的成品溢价", "Export premium earned by Johor")}</span><strong>${budgetPoints(premium)}</strong></div>
    ${canOffer || canSource ? `<div class="inline-actions">
      ${canOffer ? `<button type="button" class="secondary" data-corridor-action="open-joint" data-corridor-id="${id}">
        ${offer.renewal ? tr("比较续签条件", "Review renewal terms") : tr("比较供货条件", "Review supply terms")}</button>` : ""}
      ${canSource ? `<button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="source"
        data-corridor-product="${product}">${tr("比较本年采购", "Compare sourcing")}</button>` : ""}
    </div>` : ""}
  </section>`;
}

function corridorIngredientPanel(product, input, ingredient, totals, manage) {
  const name = localized(ingredient.label);
  const control = `corridor-source-${product}-${input}`;
  const {lots, preference, spend} = totals;
  const label = (choice) => corridorSourceName(choice, product, input);
  return `<div class="corridor-material" data-corridor-material="${input}">
    <div class="corridor-limit"><span>${name} · ${tr("采购量", "Bought")}</span>
      <strong>${corridorBatches(corridorTotal(Object.values(lots), (amount) => amount))} · ${budgetPoints(spend)}</strong></div>
    ${manage ? `<label for="${control}">${tr(`${name}优先来源`, `Preferred source for ${name.toLowerCase()}`)}</label>
      <select id="${control}" data-corridor-product="${product}" data-corridor-input="${input}">
        ${corridorSourcingChoices(ingredient).map((choice) => `<option value="${choice}" ${choice === preference ? "selected" : ""}>${label(choice)}</option>`).join("")}
      </select>
      <button class="secondary corridor-compare-source" type="button" data-corridor-action="open-planner" data-corridor-id="source"
        data-corridor-product="${product}" data-corridor-input="${input}">${tr(`对比${name}采购`, `Compare ${name.toLowerCase()} sources`)}</button>` : ""}
    <dl class="corridor-industry-lots">${Object.entries(lots).map(([choice, amount]) =>
      `<div><dt>${label(choice)}</dt><dd>${format(amount)}</dd></div>`).join("")}</dl>
  </div>`;
}

function corridorIndustryPanel(report, forecast, interactive = false) {
  const {freight, industry} = activeCorridorScenario;
  const recipes = Object.entries(industry.recipes);
  recipes.sort(([id], [other]) => Number(freight[other].owner === corridorRun.side) - Number(freight[id].owner === corridorRun.side));
  const card = ([id, recipe]) => {
    const {lots, preference, spend, chains, outputs, inputs} = report.flow.manufacturing[id];
    const shipment = report.flow.shipments[id];
    const manage = interactive && forecast && freight[id].owner === corridorRun.side;
    const supplies = outputs ? Object.entries(outputs).filter(([product]) => freight[product].buyer).map(([product, quantity]) =>
      `<div><dt>${tr("供货", "To")} ${corridorRegionName(freight[product].buyer)}</dt><dd>${format(quantity)}</dd></div>`).join("") : "";
    if (inputs) return `<article class="corridor-industry-card" data-corridor-production="${id}">
      <div class="section-bar"><strong>${localized(freight[id].label)}</strong><span>${format(shipment.delivered)} / ${format(shipment.orders)} ${tr("批成品", "finished lots")}</span></div>
      <p class="fine">${localized(recipe.label)} · ${tr("每批成品各用一批原料。", "Each finished lot uses one lot of every input.")}</p>
      ${recipe.sharedHandling ? `<div class="corridor-limit"><span>${localized(activeCorridorScenario.limits[recipe.sharedHandling])}</span>
        <strong>${format(report.flow.used[recipe.sharedHandling])} / ${format(report.flow.limits[recipe.sharedHandling])}</strong></div>` : ""}
      ${Object.entries(recipe.inputs).map(([input, ingredient]) => corridorIngredientPanel(id, input, ingredient, inputs[input], manage)).join("")}</article>`;
    return `<article class="corridor-industry-card" data-corridor-production="${id}">
      <div class="section-bar"><strong>${localized(freight[id].label)}</strong><span>${format(shipment.delivered)} / ${format(shipment.orders)} ${tr("批成品", "finished lots")}</span></div>
      ${supplies ? `<dl class="corridor-industry-lots">${supplies}</dl>` : ""}
      <p class="fine">${localized(recipe.label)} · ${tr("优先", "Priority")} ${corridorSourceName(preference, id)} · ${tr("部件成本", "Parts cost")} ${budgetPoints(spend)}</p>
      ${manage ? `<label for="corridor-source-${id}">${tr("优先部件来源", "Preferred component source")}</label>
        <select id="corridor-source-${id}" data-corridor-product="${id}">
          ${corridorSourcingChoices(recipe).map((choice) => `<option value="${choice}" ${choice === preference ? "selected" : ""}>${corridorSourceName(choice, id)}</option>`).join("")}
        </select>
        ${industry.compareSourcing ? `<div class="inline-actions"><button class="secondary" type="button" data-corridor-action="open-planner"
          data-corridor-id="source" data-corridor-product="${id}">${tr("对比采购方案", "Compare sources")}</button></div>` : ""}
        <p class="fine">${activeCorridorScenario.dispatch ? tr("先检查优先发运路线，再在可用的组合里优先使用你指定的来源。",
          "Within your preferred dispatch routes, the game uses your preferred source when the required stages have capacity.")
          : tr("优先来源的运力不足时，自动改用其他来源与出货组合中成本最低的一项。",
            "When the preferred source runs short, the game uses the lowest-cost available source and export route.")}</p>` : ""}
      <dl class="corridor-industry-lots">${Object.entries(lots).map(([choice, amount]) =>
        `<div><dt>${corridorSourceName(choice, id)}</dt><dd>${format(amount)}</dd></div>`).join("")}</dl>
      ${corridorIndustryChains(chains)}
    </article>`;
  };
  const own = recipes.filter(([id]) => freight[id].owner === corridorRun.side).sort(([, a], [, b]) => Boolean(b.inputs) - Boolean(a.inputs));
  const partners = recipes.filter(([id]) => freight[id].owner !== corridorRun.side);
  const cards = industry.compareSourcing ? own.map(card).join("") +
    `<details class="corridor-disclosure"><summary>${tr("各地的采购与生产", "Production across regions")}</summary>${partners.map(card).join("")}</details>`
    : recipes.map(card).join("");
  return `<section class="corridor-industry-panel">
    <h3>${recipes.some(([, recipe]) => recipe.inputs) ? (forecast ? tr("原料与部件采购预览", "Projected material and component sourcing")
      : tr("原料与部件采购实绩", "Material and component sourcing results"))
      : forecast ? tr("部件采购预览", "Projected component sourcing") : tr("部件采购实绩", "Component sourcing results")}</h3>
    ${cards}</section>`;
}

async function changeCorridorSource(control) {
  if (!activeCorridorScenario?.industry || !corridorRun || corridorBusy || openingCorridor || state.mode !== "corridor") return;
  const {corridorProduct: product, corridorInput: input} = control.dataset;
  await submitCorridorAction("source", {product, input, choice: control.value});
  document.getElementById(control.id)?.focus();
}
