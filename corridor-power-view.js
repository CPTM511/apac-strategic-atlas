const corridorPowerUnits = (amount) => tr(`${format(amount)} 单位`, `${format(amount)} units`);
const corridorPowerPlanLabel = (id) => localized(corridorPowerPlans[id]);
const corridorPowerLinkKey = (id) => id.startsWith("power/") ? id.slice(6) : "";

function corridorPowerLines(report) {
  const {power, nodes, openings} = activeCorridorScenario;
  const selected = corridorView.selection?.id;
  return Object.entries(power.links).map(([id, link]) => {
    const capacity = report?.flow.power.links[id].capacity ?? openings[link.from][link.limit];
    const used = report?.flow.power.links[id].used ?? 0;
    const focus = selected === "power/" + id;
    return line([nodes[power.grids[link.from].node].point, nodes[power.grids[link.to].node].point], {
      id: "power/" + id, name: localized(link.label), width: 2.5 + Math.min(used * .65, 6) + (focus ? 2.2 : 0),
      color: capacity === 0 || used === capacity ? "#ffa987" : "#f1cf79", opacity: used || focus ? .97 : .55,
    });
  });
}

function corridorPowerPlanCard(report) {
  const grid = report.flow.power?.grids[corridorRun.side];
  if (!grid) return "";
  return `<div class="corridor-sourcing-link corridor-power-card">
    <p>${tr("预计产业供电", "Projected industry power")} · ${format(grid.industry)} / ${format(grid.industryDemand)}</p>
    <button class="secondary" type="button" data-corridor-action="tab" data-corridor-id="power">${tr("安排供电", "Manage power")}</button>
  </div>`;
}

function corridorPowerLinkSummary(id, report) {
  const {capacity, used, forward, reverse} = report.flow.power.links[id];
  const {from, to, label} = activeCorridorScenario.power.links[id];
  return `<div class="corridor-limit corridor-power-focus"><span><b>${localized(label)}</b>
    <small>${corridorRegionName(from)} → ${corridorRegionName(to)} ${format(forward)} ·
      ${corridorRegionName(to)} → ${corridorRegionName(from)} ${format(reverse)}</small></span>
    <strong>${format(used)} / ${format(capacity)}</strong></div>`;
}

function corridorPowerPanel(report, forecast, interactive = false) {
  const {grids, links, transfers} = report.flow.power;
  const side = corridorRun.side;
  const grid = grids[side];
  const selected = corridorPowerLinkKey(corridorView.selection?.id ?? "");
  const ownTransfers = transfers.filter(({buyer, seller, path}) => selected ? path.includes(selected) : buyer === side || seller === side);
  const shownTransfers = !selected && !ownTransfers.length ? transfers : ownTransfers;
  const transferRows = shownTransfers.map(({seller, units, cost, path}) => {
    const regions = [seller];
    for (const id of path) {
      const {from, to} = activeCorridorScenario.power.links[id];
      regions.push(from === regions.at(-1) ? to : from);
    }
    return `<li class="corridor-chain"><span>${regions.map(corridorRegionName).join(" → ")}</span>
      <strong>${corridorPowerUnits(units)} · ${budgetPoints(units * cost)}</strong></li>`;
  }).join("");
  const statistic = (label, amount) => `<div><small>${label}</small><strong>${amount}</strong></div>`;
  const rows = Object.entries(grids).map(([id, entry]) => `<tr><th scope="row">${corridorRegionName(id)}</th>
    <td>${entry.essential} / ${entry.essentialDemand}</td><td>${entry.industry} / ${entry.industryDemand}</td>
    <td>${entry.imports} / ${entry.exports}</td></tr>`).join("");
  return `<section class="corridor-power-panel">
    <h2>${tr("区域供电", "Regional power")}</h2>
    <p class="subhead">${corridorYearLabel(report.year)} · ${forecast ? tr("预计", "Forecast") : tr("已结算", "Settled")}</p>
    ${grid ? `<div class="corridor-summary">
      ${statistic(tr("基本供电", "Essential supply"), grid.essential + " / " + grid.essentialDemand)}
      ${statistic(tr("产业供电", "Industry supply"), grid.industry + " / " + grid.industryDemand)}
      ${statistic(tr("买入／卖出", "Imported / exported"), grid.imports + " / " + grid.exports)}
      ${statistic(tr("本地用电支出", "Local power spending"), budgetPoints(grid.spend))}
    </div><p class="fine">${tr("输电与售电收入", "Sales and transit income")} ${budgetPoints(grid.revenue)} ·
      ${tr("未调度电源", "Undispatched power")} ${corridorPowerUnits(grid.spare)}</p>` : ""}
    ${grid && interactive && forecast ? `<div class="corridor-industry-card">
      <label for="corridor-power-choice">${tr("供电安排", "Power plan")}</label>
      <select id="corridor-power-choice">${Object.keys(corridorPowerPlans).map((id) =>
        `<option value="${id}" ${id === grid.preference ? "selected" : ""}>${corridorPowerPlanLabel(id)}</option>`).join("")}</select>
      <div class="inline-actions"><button type="button" class="secondary" data-corridor-action="open-planner" data-corridor-id="power">
        ${tr("对比供电方案", "Compare power plans")}</button></div>
      <p class="fine">${tr("基本用电先分配。跨区优先会先为产业购电。保留后备会减少可售余电。",
        "Essential use clears first. Regional first buys power for industry first. Keeping a reserve reduces available exports.")}</p>
      <p class="fine">${tr("供电安排会沿用至下次调整。", "Your choice stays in place until you change it.")}</p>
    </div>` : ""}
    ${selected && links[selected] ? corridorPowerLinkSummary(selected, report) : ""}
    ${transferRows ? `<details class="corridor-disclosure" open><summary>${tr("购电路径与付款", "Power paths and payments")}</summary>
      <ul class="corridor-power-transfers">${transferRows}</ul></details>` : ""}
    <details class="corridor-disclosure" open><summary>${tr("互济通道", "Exchange links")}</summary>
      ${Object.entries(links).map(([id, link]) =>
        `<button type="button" class="corridor-route-card corridor-power-link" data-corridor-action="route" data-corridor-id="power/${id}"
          aria-pressed="${selected === id}"><span>${localized(activeCorridorScenario.power.links[id].label)}</span>
          <strong>${link.used} / ${link.capacity}</strong></button>`).join("")}
    </details>
    <details class="corridor-disclosure"><summary>${tr("各地供电", "Supply by region")}</summary>
      <table class="compare-table corridor-table"><thead><tr><th>${tr("地区", "Region")}</th><th>${tr("基本", "Essential")}</th>
        <th>${tr("产业", "Industry")}</th><th>${tr("进／出", "In / out")}</th></tr></thead><tbody>${rows}</tbody></table>
    </details>
    <p class="fine">${tr("电力单位与跨区连线用于游戏结算。", "Power units and connections are modeled.")} ${corridorSourceLink(activeCorridorScenario.power.source)}</p>
  </section>`;
}
