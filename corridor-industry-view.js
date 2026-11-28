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
    if (first.source === "local") regions[0] = tr(`${regions[0]}本地部件`, `Local inputs in ${regions[0]}`);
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
