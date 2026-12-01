let corridorRematch;

function corridorRematchForecast(scenario, source, seed) {
  const opening = newCorridor(source.side, "rematch-preview", seed, scenario, source);
  return Object.fromEntries(scenario.developmentPaths[source.side].map(({projects: [project]}) => {
    const command = corridorCommand(opening, "preview-" + project, "order", project);
    const {game} = applyCorridorCommand(opening, command, scenario);
    return [project, game ? corridorResolve(game, scenario) : null];
  }));
}

function beginCorridorRematch(run, scenario) {
  const calendar = corridorMarketSchedule(scenario, run.seed);
  const originalMarket = calendar[0].condition.id;
  const markets = new Map([["same", {seed: run.seed, calendar}]]);
  for (const [id, choice] of corridorOpeningCalendars(scenario)) {
    if (id !== originalMarket) markets.set(id, choice);
  }
  corridorRematch = {run, tab: "report", year: 1, markets, choice: "same", project: null, forecasts: new Map()};
  showCorridorRematch();
  $("#corridor-rematch-market")?.focus();
}

function corridorRematchPreview() {
  const {run, markets, choice, project, forecasts} = corridorRematch;
  const scenario = activeCorridorScenario;
  const {side} = run;
  const compared = choice !== "same";
  const getReports = (id) => {
    const {seed} = markets.get(id);
    if (!forecasts.has(seed)) forecasts.set(seed, corridorRematchForecast(scenario, run, seed));
    return forecasts.get(seed);
  };
  const original = getReports("same");
  const selected = compared ? getReports(choice) : original;
  const figures = (market, report) => `<td data-rematch-market="${market}">${report
    ? `<strong data-rematch-delivery>${corridorBatches(corridorLongMeasure(scenario.strategy, side, "trade", report))}</strong>
      <small data-rematch-funds>${budgetPoints(report.closing[side])}</small>`
    : tr("不可安排", "Unavailable")}</td>`;
  const paths = scenario.developmentPaths[side];
  const previous = run.history[0]?.ordered.find(({owner, id}) => owner === side && scenario.regions[side].first.includes(id))?.id;
  const pathLabel = (id, label) => {
    const name = `${localized(label)}${previous === id ? `<small>${tr("原局首建", "Previous build")}</small>` : ""}`;
    if (!selected[id] || !corridorFacilityScene(scenario.projects[id].node)) return name;
    return `<button type="button" class="secondary corridor-first-project-choice" data-corridor-action="rematch-project"
      data-corridor-id="${id}" aria-pressed="${id === project}">${name}</button>`;
  };
  const changes = compared ? paths.flatMap((path) => {
    const [id] = path.projects;
    if (!original[id] || !selected[id]) return [];
    const route = corridorOpeningRoutes(scenario, side, original[id], selected[id]).find(({a, b}) => a !== b);
    return route ? [`<div class="corridor-limit" data-rematch-route="${route.id}"><span>${localized(corridorPathLabel(scenario, path, run))}
      <small>${localized(scenario.routes[route.id].label)}</small></span>
      <strong>${format(route.a)} → ${corridorBatches(route.b)}</strong></div>`] : [];
  }) : [];
  const table = `<table class="compare-table corridor-rematch-table">
    <caption><strong>${tr("首年试算", "Year 1 forecast")}</strong>
      <small>${corridorLocalActivityLabel(scenario, side)} · ${tr("期末预算", "Closing funds")}</small></caption>
    <thead><tr><th scope="col">${tr("首建路线", "First build")}</th>
      <th scope="col">${compared ? tr("原市场", "Original") : tr("本市场", "This market")}</th>
      ${compared ? `<th scope="col">${tr("所选市场", "Selected")}</th>` : ""}</tr></thead>
    <tbody>${paths.map((path) => {
      const [id] = path.projects;
      return `<tr data-rematch-project="${id}"><th scope="row">${pathLabel(id, corridorPathLabel(scenario, path, run))}</th>
      ${figures("same", original[id])}${compared ? figures(choice, selected[id]) : ""}</tr>`;
    }).join("")}</tbody>
  </table>`;
  const freight = changes.length ? `<details class="corridor-details"><summary>${tr("变化最大的货运线路", "Largest freight changes")}</summary>
    ${changes.join("")}</details>` : "";
  return {table, freight};
}

function corridorRematchCalendar() {
  const {calendar} = corridorRematch.markets.get(corridorRematch.choice);
  return calendar.map(({first, last, condition}) => `<li><small>${tr(`第 ${first}–${last} 年`, `Years ${first}–${last}`)}</small>
    <strong>${localized(condition.label)}</strong></li>`).join("");
}

function corridorRematchStartLabel() {
  return corridorRematch.project ? tr("去工地开局", "Start at worksite") : tr("创建新局", "Start new campaign");
}

function showCorridorRematch(notice) {
  const {run, markets, choice} = corridorRematch;
  const {table, freight} = corridorRematchPreview();
  corridorDialog(tr("再玩一局", "Play again"), `<section class="corridor-rematch">
    <p><strong>${corridorRegionName(run.side)}</strong> · ${tr("第 1 年 · 独立存档", "Year 1 · Separate save")}</p>
    <label for="corridor-rematch-market">${tr("开局市场", "Opening market")}</label>
    <select id="corridor-rematch-market">${[...markets].map(([id, {calendar}]) => {
      const name = localized(calendar[0].condition.label);
      const label = id === "same" ? tr(`沿用原市场 · ${name}`, `Same market · ${name}`) : name;
      return `<option value="${id}" ${choice === id ? "selected" : ""}>${label}</option>`;
    }).join("")}</select>
    <div id="corridor-rematch-forecast" aria-live="polite">${table}</div>
    ${notice ? `<p class="development-notice" role="status">${escape(corridorReasonText(notice))}</p>` : ""}
    <div class="inline-actions">
      <button type="button" class="primary" data-corridor-action="rematch-start">${corridorRematchStartLabel()}</button>
      <button type="button" class="secondary" data-corridor-action="rematch-regions">${tr("对比地区", "Compare regions")}</button>
    </div>
    <div id="corridor-rematch-routes">${freight}</div>
    <details class="corridor-details"><summary>${tr("市场日历", "Market calendar")}</summary>
      <ul class="corridor-rematch-calendar" id="corridor-rematch-calendar">${corridorRematchCalendar()}</ul></details>
  </section>`);
}

function selectCorridorRematchMarket(id) {
  if (!corridorRematch || corridorRematch.run !== corridorRun || !corridorRematch.markets.has(id)) return;
  corridorRematch.choice = id;
  const {table, freight} = corridorRematchPreview();
  $("#corridor-rematch-calendar").innerHTML = corridorRematchCalendar();
  $("#corridor-rematch-forecast").innerHTML = table;
  $("#corridor-rematch-routes").innerHTML = freight;
  if (!$("#corridor-rematch-forecast [aria-pressed='true']")) corridorRematch.project = null;
  $("[data-corridor-action='rematch-start']").textContent = corridorRematchStartLabel();
}

function selectCorridorRematchProject(id) {
  const dialog = $("#development-dialog");
  const start = dialog.querySelector("[data-corridor-action='rematch-start']");
  const choices = [...dialog.querySelectorAll("[data-corridor-action='rematch-project']")];
  if (!dialog.open || !start || start.disabled || corridorRematch?.run !== corridorRun ||
      !choices.some(button => button.dataset.corridorId === id)) return;
  corridorRematch.project = id;
  for (const button of choices) button.setAttribute("aria-pressed", String(button.dataset.corridorId === id));
  start.textContent = corridorRematchStartLabel();
}

async function startCorridorRematch() {
  if (!corridorRematch || corridorRematch.run !== corridorRun || corridorBusy) return;
  const {run, year, tab, markets, choice, project} = corridorRematch;
  const market = $("#corridor-rematch-market");
  const region = $('[data-corridor-action="rematch-regions"]');
  if (!market || !region) return;
  market.disabled = region.disabled = true;
  try {
    await createCorridorFork({run, year, tab, seed: markets.get(choice).seed, project},
      $('[data-corridor-action="rematch-start"]'), showCorridorRematch);
  } finally {
    market.disabled = region.disabled = false;
  }
}

async function compareCorridorRematchRegions() {
  if (!corridorRematch || corridorRematch.run !== corridorRun || corridorBusy) return;
  const {run, markets, choice} = corridorRematch;
  const dialog = $("#development-dialog");
  const trigger = $('[data-corridor-action="rematch-regions"]');
  const start = $('[data-corridor-action="rematch-start"]');
  const market = $("#corridor-rematch-market");
  if (!trigger || trigger.disabled || !start || !market || !dialog.open) return;
  const current = () => dialog.open && trigger.isConnected && run === corridorRun && state.mode === "corridor";
  trigger.disabled = start.disabled = market.disabled = true;
  trigger.setAttribute("aria-busy", "true");
  try {
    await loadCorridorOpeningAssets();
  } catch {
    if (current()) {
      showCorridorRematch("opening-load");
      $('[data-corridor-action="rematch-regions"]')?.focus({preventScroll: true});
    }
    return;
  } finally {
    trigger.disabled = start.disabled = market.disabled = false;
    trigger.removeAttribute("aria-busy");
  }
  if (!current()) return;
  dialog.close();
  if (await openCorridor(false, mainCorridorScenarioId) && corridorPickerActive()) {
    startCorridorOpening({side: run.side, preset: markets.get(choice)});
  }
}
