const atlasPlaytestFormat = "apac-atlas-onboarding-v1";
const atlasCampaignPlaytestFormat = "apac-atlas-campaign-playtest-v1";
const atlasPlaytestMinuteLimit = 180000;
const atlasPlaytestReviewKey = "onboarding";

function atlasPlaytestDay(time) {
  const date = new Date(time);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

function atlasPlaytestTurn(report) {
  return {
    year: report.year,
    investments: report.ordered.map(({id, owner}) => ({id, owner})),
    opened: report.opened.map(({id}) => id),
    viaTuas: report.flow.routes["via-tuas"].lots,
    viaPtp: report.flow.routes["via-ptp"].lots,
    tuasCapacity: report.flow.limits.tuas,
    johorFreightCostChange: report.impact.freightCost,
    singaporeFreightRevenueChange: report.impact.transferred,
    bookedForNextYear: report.nextReservation?.held ?? 0,
  };
}

function atlasCampaignPlaytestTurn(report, run, scenario, worksite) {
  const investments = report.ordered.filter(({owner}) => owner === run.side).map(({id}) => id);
  const openings = report.opened.filter(({owner}) => owner === run.side).map(({id}) => id);
  const impact = corridorOpeningImpacts.get(report);
  const decisionImpact = report.year === 2 ? atlasCampaignYearTwoImpact(report, run, scenario) : null;
  return {
    year: report.year,
    investments,
    opened: openings,
    worksite: report.year === 1 && worksite && investments.includes(worksite.project) ? worksite : null,
    deliveries: corridorLongMeasure(scenario.strategy, run.side, "trade", report),
    ...(impact ? {impact: {limits: impact.limits, routes: impact.routes,
      regionalBalances: Object.fromEntries(Object.entries(impact.cash).filter(([side, change]) => side !== run.side && change))}} : {}),
    ...(decisionImpact ? {decisionImpact} : {}),
  };
}

function atlasSettledPlaytestDecision(command, report, previous, scenario, side) {
  const {type, choice, project, offer} = command;
  const includes = (orders, id) => orders?.some(entry => entry.id === id && entry.owner === side);
  switch (type) {
    case "order": return includes(report.ordered, project);
    case "research": return includes(report.operations?.ordered, choice);
    case "policy": return report.operations?.policy?.id === choice;
    case "dispatch": return report.dispatch?.id === choice;
    case "power-plan": {
      const prior = previous?.flow.power?.grids[side]?.preference ?? scenario.power.grids[side].plan;
      return choice !== prior && report.flow.power?.grids[side]?.preference === choice;
    }
    case "source": {
      const preference = turn => {
        const product = turn?.flow.manufacturing?.[command.product];
        return (command.input === undefined ? product : product?.inputs?.[command.input])?.preference ?? "auto";
      };
      return preference(previous) !== choice && preference(report) === choice;
    }
    case "stock": return choice !== (previous?.flow.stock?.[command.warehouse]?.mode ?? "standby") &&
      report.flow.stock?.[command.warehouse]?.mode === choice;
    case "request": return report.request?.accepted && report.nextReservation?.id === offer.id &&
      report.nextReservation.fee === offer.fee && (offer.lots === undefined || report.nextReservation.lots === offer.lots);
    case "co-invest": case "renew-supply": return report.cooperation?.accepted?.id === offer.id &&
      report.cooperation.accepted.contributions[side] === offer.contribution;
    case "project-operation": return choice === "standby" && report.projectStandby === project;
    case "adjust-booking": return report.bookingAdjustment?.id === offer.id &&
      report.bookingAdjustment.released === offer.lots && report.bookingAdjustment.paid === offer.contribution;
    case "hazard-aid": return report.hazard?.aid?.id === offer.id && report.hazard.aid.reason === null &&
      report.hazard.aid.shares[side] === offer.contribution;
    default: return false;
  }
}

function atlasCampaignYearTwoImpact(report, run, scenario) {
  const previous = run.history[0];
  const choices = new Map();
  for (const command of run.commands) {
    if (command.year !== 2 || !atlasSettledPlaytestDecision(command, report, previous, scenario, run.side)) continue;
    const action = command.type;
    const choice = command.project ?? command.choice ?? command.offer?.id;
    choices.set(JSON.stringify([action, choice]), {action, choice});
  }
  if (!choices.size) return null;

  const settled = corridorSettledStates.get(previous);
  const opening = settled?.scenario === scenario && settled.game.runId === run.runId ? settled.game
    : restoreCorridor(corridorRecord({...run, commands: run.commands.filter(({year}) => year === 1)}, scenario), scenario);
  if (opening?.completedYears !== 1) return null;

  // Keep the first year's lasting arrangements, with no new Year 2 decisions.
  const before = corridorResolve(opening, scenario);
  const impact = corridorCapacityImpact(scenario, {flow: before.flow, entries: before.ledger},
    {flow: report.flow, entries: report.ledger});
  const electricity = new Map();
  for (const [period, turn] of [["before", before], ["after", report]]) {
    for (const {seller, buyer, units, cost} of turn.flow.power?.transfers ?? []) {
      const key = JSON.stringify([seller, buyer]);
      if (!electricity.has(key)) electricity.set(key, {seller, buyer, before: {units: 0, paid: 0}, after: {units: 0, paid: 0}});
      const total = electricity.get(key)[period];
      total.units += units;
      total.paid += units * cost;
    }
  }
  return {
    basis: "prior-arrangements",
    choices: [...choices.values()],
    limits: impact.limits,
    routes: impact.routes,
    regionalBalances: Object.fromEntries(Object.entries(impact.cash).filter(([, change]) => change)),
    transactions: corridorOpeningTransactions(before.ledger, report.ledger).filter(({from, to}) => from && to),
    electricity: [...electricity.values()].filter(({before, after}) => before.units !== after.units || before.paid !== after.paid),
  };
}

function atlasCampaignPlaytestDecisions(run, scenario) {
  const phases = scenario.strategy.phases;
  return phases.slice(1).flatMap(({from}, index) => {
    const until = phases[index + 2]?.from ?? scenario.years + 1;
    const choice = run.commands.find(command => {
      const {year} = command;
      return year >= from && year < until && year <= run.completedYears &&
        atlasSettledPlaytestDecision(command, run.history[year - 1], run.history[year - 2], scenario, run.side);
    });
    if (!choice) return [];
    const report = run.history[choice.year - 1];
    return [{phase: from, year: choice.year, action: choice.type, choice: choice.project ?? choice.choice ?? choice.offer?.id,
      deliveries: corridorLongMeasure(scenario.strategy, run.side, "trade", report), budget: report.closing[run.side]}];
  });
}

async function createAtlasPlaytest(sample, flagKey) {
  const targetScenario = sample?.startsWith("campaign-") ? mainCorridorScenarioId : guideScenarioId;
  const release = document.querySelector('meta[name="atlas-release"]')?.content || null;
  const releaseRecord = release && targetScenario === mainCorridorScenarioId ||
    !sample?.startsWith("onboarding-") && readLocal(atlasReleasePlaytestFlag);
  // Released campaigns use a separate record so earlier builds cannot update it.
  const recordKey = releaseRecord ? "campaign-release" : atlasPlaytestReviewKey;
  const activeFlag = releaseRecord ? atlasReleasePlaytestFlag : flagKey;
  const openedAt = Date.now() - performance.now();
  let pageDay = atlasPlaytestDay(openedAt);
  const storeName = "responses";
  const db = await openAtlasStore("apac-atlas-playtest", storeName, "key");
  const dialog = $("#development-dialog");
  const title = () => tr("试玩记录", "Playtest record");
  let session = null;
  const watchedYear = (current) => current.recordedYear ?? current.guideYear;
  const tracks = (current, run, scenario) => current && !current.releaseInterrupted && run && current.runId === run.runId &&
    scenario.id === (current.campaign ? mainCorridorScenarioId : guideScenarioId);

  async function update(edit = () => undefined) {
    if (!db) return false;
    try {
      const result = await transactAtlasRecord(db, storeName, recordKey, (record) => {
        const current = record?.session ?? null;
        const next = edit(current);
        return next === undefined ? {current}
          : {current: next, record: {key: recordKey, session: next}};
      });
      session = result.current;
      return true;
    } catch {
      return false;
    }
  }

  const readable = await update((current) => {
    if (current?.campaign && !current.releaseInterrupted && (current.campaign.release ?? null) !== release) {
      return {...current, releaseInterrupted: true};
    }
  });
  const markVisible = () => { pageDay = atlasPlaytestDay(Date.now()); };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") markVisible();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) markVisible();
  });

  function invitation(scenarioId, eligible) {
    if (!sample || session || !eligible || scenarioId !== targetScenario) return null;
    if (!readable) return {canJoin: false, html: `<p class="fine">${tr("本浏览器暂时无法保存试玩记录，可以直接开始游戏。",
      "This browser could not save a playtest record. You can start playing below.")}</p>`};
    const campaign = scenarioId === mainCorridorScenarioId;
    const start = campaign ? `data-open-corridor data-corridor-scenario="${scenarioId}" data-corridor-side="${corridorGuideSide}"`
      : 'data-corridor-action="guide-start"';
    const consent = campaign
      ? tr("从大士港开局。用时、决策、回合结果和回答保存在本机，你可以自行分享、下载或删除。",
        "Play a turn at Tuas. Timing, choices, results and answers stay in this browser for you to share, download or delete.")
      : tr("经营大士港，帮柔佛出货。加入测试会在此浏览器保存用时和回答，下载和分享由你决定。",
        "Run Tuas Port and ship for Johor. If you join, timing and answers stay in this browser for you to download and share if you choose.");
    const agree = `<button class="primary${campaign ? "" : " guide-main"}" type="button" ${start} data-playtest-enroll>${campaign
      ? tr("同意并开局", "Agree and play") : tr("同意并开始首次试玩", "Agree and start my first game")}</button>`;
    return {canJoin: true, html: `<div class="guide-playtest-invitation">
      <p>${consent}</p>
      ${campaign ? `<div class="guide-playtest-buttons">${agree}<button class="secondary" type="button" ${start}>
        ${tr("直接试玩", "Just play")}</button></div>` : agree}
    </div>`};
  }

  async function enroll(run, scenario) {
    if (!sample || !run || scenario.id !== targetScenario || run.side !== corridorGuideSide ||
        run.branch || run.completedYears || run.commands.length) return;
    const campaign = scenario.id === mainCorridorScenarioId ? {
      side: run.side, seed: run.seed, scenarioVersion: scenario.version,
      rulesetVersion: corridorRulesVersion(scenario), bundle: mainCorridorBundle,
      ...(release ? {release} : {}),
    } : null;
    const enrolled = await update((current) => {
      if (current) return undefined;
      return {sample, runId: run.runId, attempt: newDevelopmentId(), openedAt, language,
        device: matchMedia("(pointer: coarse)").matches ? "touch" : "pointer",
        recordedYear: 0, firstYearMs: null, firstDay: null, turns: [], help: null, explanation: null,
        returnVisit: null, returnPrompt: null,
        ...(campaign ? {campaign, worksite: null, rulesOpened: false, geography: null, decisions: [], decisionNotes: []} : {})};
    });
    if (enrolled && session) writeLocal(activeFlag, "1");
  }

  async function noteRules(run, scenario) {
    if (!session?.campaign || !tracks(session, run, scenario) || run.completedYears) return;
    await update(current => tracks(current, run, scenario) && !watchedYear(current) ? {...current, rulesOpened: true} : undefined);
  }

  async function noteWorksite(run, scenario, facility) {
    if (!session?.campaign || !tracks(session, run, scenario) || run.completedYears) return;
    const project = run.draft.project;
    const planned = scenario.projects[project];
    const worksite = planned && facility?.id === planned.node && facility.plot === "plot/" + planned.plot
      ? {project, node: facility.id, plot: facility.plot} : null;
    await update(current => tracks(current, run, scenario) && !watchedYear(current) ? {...current, worksite} : undefined);
  }

  async function observe(action, run, scenario, {previousYear = run.completedYears - 1} = {}) {
    if (!session) return;
    const when = Date.now();
    await update((current) => {
      if (!current || current.releaseInterrupted) return undefined;
      const day = atlasPlaytestDay(when);
      const year = run.completedYears;
      if (tracks(current, run, scenario) && year > watchedYear(current)) {
        if (current.campaign?.release && (action !== "settlement" || previousYear !== watchedYear(current))) {
          return {...current, releaseInterrupted: true};
        }
        if (action === "settlement" && year === 1 && current.firstDay === null) {
          current.firstDay = day;
          current.firstYearMs = when >= current.openedAt ? Math.round(when - current.openedAt) : null;
        }
        const turns = run.history.slice(0, 2);
        current.recordedYear = year;
        current.turns = current.campaign
          ? turns.map((report, index) => current.turns[index] ?? atlasCampaignPlaytestTurn(report, run, scenario, current.worksite))
          : turns.map(atlasPlaytestTurn);
        if (current.campaign) {
          current.decisions = atlasCampaignPlaytestDecisions(run, scenario);
          current.decisionNotes = current.decisionNotes.filter(note =>
            current.decisions.some(({phase, year}) => note.phase === phase && note.year === year));
        }
      }
      const returnDay = current.firstDay === null ? null : day - current.firstDay + 1;
      if (action !== "resume" && !current.returnVisit && day === pageDay && returnDay >= 2 && returnDay <= 7) {
        current.returnVisit = {day: returnDay, action,
          ...(current.campaign ? {scenario: scenario.id, side: run.side, year,
            seed: run.seed, sameRun: tracks(current, run, scenario), branch: Boolean(run.branch)} : {})};
      }
      return current;
    });
  }

  function entryButton() {
    if (!session) return "";
    return `<button type="button" class="secondary" data-corridor-action="playtest-review">${title()}</button>`;
  }

  function exportRecord(record) {
    const {sample, attempt, device, language, firstDay, openedAt, firstYearMs, turns, help, explanation, returnVisit, returnPrompt} = record;
    const now = Date.now();
    const interrupted = Boolean(record.releaseInterrupted);
    return {
      format: record.campaign ? atlasCampaignPlaytestFormat : atlasPlaytestFormat,
      sample, attempt, device, language, firstYearMs, turns, help, explanation, returnVisit, returnPrompt,
      ...(record.campaign ? {campaign: record.campaign, rulesOpened: record.rulesOpened, geography: record.geography,
        decisions: record.decisions, decisionNotes: record.decisionNotes} : {}),
      ...(interrupted ? {releaseInterrupted: true} : {}),
      firstWindowClosed: !interrupted && now - openedAt >= atlasPlaytestMinuteLimit,
      returnWindowClosed: !interrupted && firstDay !== null && atlasPlaytestDay(now) - firstDay >= 7,
    };
  }

  const recordName = (record) => `apac-playtest-${record.sample}`;

  function shareFile(record) {
    if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return null;
    try {
      const file = new File([JSON.stringify(exportRecord(record), null, 2)], `${recordName(record)}.txt`, {type: "text/plain"});
      return navigator.canShare({files: [file]}) ? file : null;
    } catch {
      return null;
    }
  }

  async function shareRecord(record) {
    try {
      const file = shareFile(record);
      if (!file) return "unavailable";
      await navigator.share({title: title(), files: [file]});
      return "shared";
    } catch (error) {
      return error?.name === "AbortError" ? "dismissed" : "unavailable";
    }
  }

  function withAnswers(current, answers) {
    const next = {...current};
    const year = watchedYear(current);
    const help = answers.get("help");
    if (["solo", "help"].includes(help) && year > 0) next.help = help;
    if (year === 1 || year === 2) {
      for (const field of current.campaign ? ["explanation", "geography"] : ["explanation"]) {
        const text = answers.get(field)?.trim().slice(0, 280);
        if (text !== undefined && text !== current[field]?.text) next[field] = text ? {year, text} : null;
      }
    }
    if (current.campaign) next.decisionNotes = current.decisions.flatMap(({phase, year}) => {
      const text = answers.get("decision-" + phase)?.trim().slice(0, 280);
      if (text === undefined) return current.decisionNotes.filter(note => note.phase === phase);
      return text ? [{phase, year, text}] : [];
    });
    const prompted = answers.get("returnPrompt");
    if (["unprompted", "reminded"].includes(prompted) && current.returnVisit) next.returnPrompt = prompted;
    return next;
  }

  function review() {
    if (!session) return;
    const {firstYearMs, help, explanation, returnVisit, returnPrompt, campaign, geography, decisions, decisionNotes} = session;
    const year = watchedYear(session);
    const canExplain = year === 1 || year === 2;
    const canShare = Boolean(shareFile(session));
    const options = (selected, labels) => `<option value="">${tr("请选择", "Choose an answer")}</option>
      ${labels.map(([value, label]) => `<option value="${value}" ${selected === value ? "selected" : ""}>${label}</option>`).join("")}`;
    const first = firstYearMs === null ? tr("首年用时尚未记录", "First-turn time pending")
      : tr(`首年结算用时 ${format(firstYearMs / 1000, 1)} 秒`, `First turn settled in ${format(firstYearMs / 1000, 1)} seconds`);
    const returned = returnVisit ? tr(`第 ${returnVisit.day} 天已续玩`, `Played again on day ${returnVisit.day}`)
      : session.releaseInterrupted ? "" : tr("第 2–7 天继续结算或另开一局时会记录复访。",
        "A new game or settlement on a return visit on days 2–7 will be recorded.");
    const interruption = session.releaseInterrupted
      ? `<p class="fine">${tr("试玩记录已中断。此前记录的结果仍可下载。", "Playtest recording was interrupted. You can download the results already recorded.")}</p>` : "";
    corridorDialog(title(), `<p>${first}${returned ? " · " + returned : ""}</p>${interruption}
      <p class="fine">${campaign
        ? tr("文件包含开局用时、回合结果、记录的决策和你提交的回答。请勿填写姓名或联系方式。",
          "The file includes opening time, results, recorded decisions and your answers. Leave names and contact details out of your answers.")
        : tr("这份文件包含用时、前两年结果和你的回答。请勿在回答中填写姓名或联系方式。",
          "The file includes timing, the first two results and your answers. Leave names and contact details out of your answers.")}</p>
      <form id="atlas-playtest-response" data-attempt="${escape(session.attempt)}" data-year="${year}">
        ${year > 0 ? `<label>${campaign ? tr("首年结算前，你是否看过独立的规则页，或有人告诉你怎么操作？",
          "Before you settled Year 1, did you open the Game Rules page or get help from someone?")
          : tr("首年结算时，有人在游戏之外告诉你怎么操作吗？",
            "Did anyone outside the game tell you what to do before your first settlement?")}
          <select name="help">${options(help, [["solo", tr("没有", "No")], ["help", tr("有", "Yes")]])}</select></label>` : ""}
        ${campaign && canExplain ? `<label>${tr("地图上的哪一处地理条件影响了你的选址或建设？",
          "Which feature on the map influenced where or what you built?")}
          <textarea name="geography" maxlength="280" rows="2">${escape(geography?.text ?? "")}</textarea></label>` : ""}
        ${canExplain ? `<label>${tr("举一个例子。你在一地的选择怎样影响了另一地？",
          "Give one example of how a choice in one region affected the other.")}
          <textarea name="explanation" maxlength="280" rows="3">${escape(explanation?.text ?? "")}</textarea></label>`
          : explanation ? `<p class="fine">${escape(explanation.text)}</p>` : ""}
        ${(decisions ?? []).map(({phase, year}) => `<label>${tr(`第 ${year} 年前后，什么情况让你调整了经营安排？`,
          `Around Year ${year}, what made you change your plans?`)}
          <textarea name="decision-${phase}" maxlength="280" rows="2">${escape(decisionNotes.find(note => note.phase === phase)?.text ?? "")}</textarea></label>`).join("")}
        ${returnVisit ? `<label>${tr("这次回来玩之前，有人提醒你吗？", "Did anyone remind you to come back?")}
          <select name="returnPrompt">${options(returnPrompt, [["unprompted", tr("没有", "No")], ["reminded", tr("有", "Yes")]])}</select></label>` : ""}
        <div class="inline-actions">
          ${year || returnVisit ? `<button type="submit" class="secondary" value="save">${tr("保存回答", "Save answers")}</button>` : ""}
          ${canShare ? `<button type="submit" class="primary" value="share">${tr("分享试玩记录", "Share record")}</button>` : ""}
          <button type="submit" class="${canShare ? "secondary" : "primary"}" value="download">${tr("下载试玩记录", "Download record")}</button>
          <button type="submit" class="text-button" value="remove">${tr("删除试玩记录", "Delete playtest record")}</button>
        </div>
        <p class="fine" role="status"></p>
      </form>`);
  }

  async function open() {
    if (await update() && session) review();
  }

  dialog.addEventListener("submit", async (event) => {
    const form = event.target;
    if (form.id !== "atlas-playtest-response") return;
    event.preventDefault();
    if (form.getAttribute("aria-busy") === "true") return;
    const action = event.submitter?.value;
    const notice = form.querySelector('[role="status"]');
    const showStatus = (message) => {
      notice.textContent = message;
      if (dialog.open && dialog.contains(form)) notice.scrollIntoView({block: "nearest"});
    };
    const attempt = form.dataset.attempt;
    const year = Number(form.dataset.year);
    const shown = session;
    const sameFormRecord = (record) => record && record.attempt === attempt && watchedYear(record) === year &&
      Boolean(record.releaseInterrupted) === Boolean(shown?.releaseInterrupted);
    const retry = tr("试玩记录暂未保存，请重试。", "The record could not be saved. Try again.");
    const changed = tr("试玩记录已变化，请重新打开。", "The playtest record changed. Open it again.");
    if (!sameFormRecord(shown)) {
      showStatus(changed);
      return;
    }
    if (action === "remove" && !window.confirm(tr("删除此浏览器中的试玩记录？", "Delete this browser’s playtest record?"))) return;
    const answers = new FormData(form);
    const buttons = form.querySelectorAll('button[type="submit"]');
    form.setAttribute("aria-busy", "true");
    for (const button of buttons) button.disabled = true;
    try {
      // The system share chooser needs the current tap. Save the same answers in parallel.
      const sharing = action === "share" ? shareRecord(withAnswers(shown, answers)) : null;
      let matched = false;
      const saved = await update((current) => {
        if (!sameFormRecord(current)) return undefined;
        matched = true;
        return action === "remove" ? null : withAnswers(current, answers);
      });
      const shared = await sharing;
      if (!saved || !matched) {
        showStatus(saved ? changed : retry);
        return;
      }
      if (action === "remove") {
        writeLocal(activeFlag, "");
        if (dialog.open && dialog.contains(form)) dialog.close();
        if (state.mode === "corridor") renderCorridor({keepScroll: true});
        return;
      }
      if (action === "download") downloadAtlasJson(`${recordName(session)}.json`, exportRecord(session));
      showStatus(shared === "shared" ? tr("回答已保存在本机，记录已交给系统分享。",
        "Saved on this device. The record was handed off to system sharing.")
        : shared === "unavailable" ? tr("回答已保存在本机。可下载记录继续分享。", "Saved on this device. You can download the record to share it.")
        : shared === "dismissed" ? tr("回答已保存在本机。", "Saved on this device.")
        : tr("已保存", "Saved"));
    } finally {
      form.removeAttribute("aria-busy");
      for (const button of buttons) button.disabled = false;
    }
  });

  return {invitation, entryButton, enroll, observe, noteRules, noteWorksite, open};
}
