const atlasPlaytestFormat = "apac-atlas-onboarding-v1";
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

async function createAtlasPlaytest(sample, flagKey) {
  const openedAt = Date.now() - performance.now();
  let pageDay = atlasPlaytestDay(openedAt);
  const storeName = "responses";
  const db = await openAtlasStore("apac-atlas-playtest", storeName, "key");
  const dialog = $("#development-dialog");
  const title = () => tr("试玩记录", "Playtest record");
  let session = null;

  async function update(edit = () => undefined) {
    if (!db) return false;
    try {
      const result = await transactAtlasRecord(db, storeName, atlasPlaytestReviewKey, (record) => {
        const current = record?.session ?? null;
        const next = edit(current);
        return next === undefined ? {current}
          : {current: next, record: {key: atlasPlaytestReviewKey, session: next}};
      });
      session = result.current;
      return true;
    } catch {
      return false;
    }
  }

  const readable = await update();
  const markVisible = () => { pageDay = atlasPlaytestDay(Date.now()); };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") markVisible();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) markVisible();
  });

  function invitation(newGuide) {
    if (!sample || session || !newGuide) return null;
    if (!readable) return {canJoin: false, html: `<p class="fine">${tr("本浏览器暂时无法保存试玩记录，可以直接开始游戏。",
      "This browser could not save a playtest record. You can start playing below.")}</p>`};
    return {canJoin: true, html: `<div class="guide-playtest-invitation">
      <p>${tr("经营大士港，帮柔佛出货。加入测试会在此浏览器保存用时和回答，下载和分享由你决定。",
        "Run Tuas Port and ship for Johor. If you join, timing and answers stay in this browser for you to download and share if you choose.")}</p>
      <button class="primary guide-main" type="button" data-corridor-action="guide-start" data-playtest-enroll>
        ${tr("同意并开始首次试玩", "Agree and start my first game")}</button>
    </div>`};
  }

  async function enroll(run) {
    if (!sample || !run || run.completedYears || run.commands.length) return;
    const enrolled = await update((current) => {
      if (current) return undefined;
      return {sample, runId: run.runId, attempt: newDevelopmentId(), openedAt, language,
        device: matchMedia("(pointer: coarse)").matches ? "touch" : "pointer",
        guideYear: 0, firstYearMs: null, firstDay: null, turns: [], help: null, explanation: null,
        returnVisit: null, returnPrompt: null};
    });
    if (enrolled && session) writeLocal(flagKey, "1");
  }

  async function observe(action, run, scenarioId) {
    if (!session) return;
    const when = Date.now();
    await update((current) => {
      if (!current) return undefined;
      const day = atlasPlaytestDay(when);
      const year = run.completedYears;
      if (scenarioId === guideScenarioId && run.runId === current.runId && year > current.guideYear) {
        if (action === "settlement" && year === 1 && current.firstDay === null) {
          current.firstDay = day;
          current.firstYearMs = when >= current.openedAt ? Math.round(when - current.openedAt) : null;
        }
        current.guideYear = year;
        current.turns = run.history.slice(0, 2).map(atlasPlaytestTurn);
      }
      const returnDay = current.firstDay === null ? null : day - current.firstDay + 1;
      if (action !== "resume" && !current.returnVisit && day === pageDay && returnDay >= 2 && returnDay <= 7) {
        current.returnVisit = {day: returnDay, action};
      }
      return current;
    });
  }

  function entryButton() {
    if (!session) return "";
    return `<button type="button" class="secondary" data-corridor-action="playtest-review">${title()}</button>`;
  }

  function exportRecord() {
    const {sample, attempt, device, language, firstDay, openedAt, firstYearMs, turns, help, explanation, returnVisit, returnPrompt} = session;
    const now = Date.now();
    return {
      format: atlasPlaytestFormat, sample, attempt, device, language, firstYearMs, turns, help, explanation, returnVisit, returnPrompt,
      firstWindowClosed: now - openedAt >= atlasPlaytestMinuteLimit,
      returnWindowClosed: firstDay !== null && atlasPlaytestDay(now) - firstDay >= 7,
    };
  }

  function review(status = "") {
    if (!session) return;
    const {guideYear, firstYearMs, help, explanation, returnVisit, returnPrompt} = session;
    const canExplain = guideYear === 1 || guideYear === 2;
    const options = (selected, labels) => `<option value="">${tr("请选择", "Choose an answer")}</option>
      ${labels.map(([value, label]) => `<option value="${value}" ${selected === value ? "selected" : ""}>${label}</option>`).join("")}`;
    const first = firstYearMs === null ? tr("首年用时尚未记录", "First-turn time pending")
      : tr(`首年结算用时 ${format(firstYearMs / 1000, 1)} 秒`, `First turn settled in ${format(firstYearMs / 1000, 1)} seconds`);
    const returned = returnVisit ? tr(`第 ${returnVisit.day} 天已续玩`, `Played again on day ${returnVisit.day}`)
      : tr("第 2–7 天继续结算或另开一局时会记录复访。", "A new game or settlement on a return visit on days 2–7 will be recorded.");
    corridorDialog(title(), `<p>${first} · ${returned}</p>
      <p class="fine">${tr("这份文件包含用时、前两年结果和你的回答。请勿在回答中填写姓名或联系方式。",
        "The file includes timing, the first two results and your answers. Leave names and contact details out of your answers.")}</p>
      <form id="atlas-playtest-response">
        ${guideYear > 0 ? `<label>${tr("首年结算时，有人在游戏之外告诉你怎么操作吗？",
          "Did anyone outside the game tell you what to do before your first settlement?")}
          <select name="help">${options(help, [["solo", tr("没有", "No")], ["help", tr("有", "Yes")]])}</select></label>` : ""}
        ${canExplain ? `<label>${tr("举一个例子。你在一地的选择怎样影响了另一地？",
          "Give one example of how a choice in one region affected the other.")}
          <textarea name="explanation" maxlength="280" rows="3">${escape(explanation?.text ?? "")}</textarea></label>`
          : explanation ? `<p class="fine">${escape(explanation.text)}</p>` : ""}
        ${returnVisit ? `<label>${tr("这次回来玩之前，有人提醒你吗？", "Did anyone remind you to come back?")}
          <select name="returnPrompt">${options(returnPrompt, [["unprompted", tr("没有", "No")], ["reminded", tr("有", "Yes")]])}</select></label>` : ""}
        <div class="inline-actions">
          ${guideYear || returnVisit ? `<button type="submit" class="secondary" value="save">${tr("保存回答", "Save answers")}</button>` : ""}
          <button type="submit" class="primary" value="download">${tr("下载试玩记录", "Download record")}</button>
          <button type="submit" class="text-button" value="remove">${tr("删除试玩记录", "Delete playtest record")}</button>
        </div>
        <p class="fine" role="status">${escape(status)}</p>
      </form>`);
  }

  async function open() {
    if (await update() && session) review();
  }

  dialog.addEventListener("submit", async (event) => {
    const form = event.target;
    if (form.id !== "atlas-playtest-response") return;
    event.preventDefault();
    const action = event.submitter?.value;
    if (action === "remove" && !window.confirm(tr("删除此浏览器中的试玩记录？", "Delete this browser’s playtest record?"))) return;
    const answers = new FormData(form);
    const apply = await update((current) => {
      if (!current || current.attempt !== session?.attempt) return undefined;
      if (action === "remove") return null;
      const help = answers.get("help");
      if (["solo", "help"].includes(help) && current.guideYear > 0) current.help = help;
      const reason = answers.get("explanation")?.trim().slice(0, 280);
      if (reason !== undefined && current.guideYear >= 1 && current.guideYear <= 2) {
        if (!reason) current.explanation = null;
        else if (reason !== current.explanation?.text) current.explanation = {year: current.guideYear, text: reason};
      }
      const prompted = answers.get("returnPrompt");
      if (["unprompted", "reminded"].includes(prompted) && current.returnVisit) current.returnPrompt = prompted;
      return current;
    });
    if (!apply) {
      if (dialog.open) review(tr("试玩记录暂未保存，请重试。", "The record could not be saved. Try again."));
      return;
    }
    if (!session) {
      writeLocal(flagKey, "");
      if (dialog.open) dialog.close();
      if (state.mode === "corridor") renderCorridor({keepScroll: true});
      return;
    }
    if (action === "download") downloadAtlasJson(`apac-playtest-${session.sample}.json`, exportRecord());
    if (dialog.open && dialog.querySelector("#atlas-playtest-response") === form) review(tr("已保存", "Saved"));
  });

  return {invitation, entryButton, enroll, observe, open};
}
