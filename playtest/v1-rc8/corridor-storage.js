const corridorSession = new Map();
const verifiedCorridorRuns = new WeakMap();
const corridorSavePairFormat = "apac-campaign-pair";
const corridorBackgroundRestoreYears = 8;
let corridorDatabase;
let lastVerifiedCorridorReplay;

const corridorSlotKey = (side, scenario = corridorScenario, branchId = null) =>
  scenario.id + "/" + side + (branchId ? "/" + branchId : "");
const corridorStore = () => corridorDatabase ??= openAtlasStore("apac-atlas-corridors", "runs", "slot");

function corridorCheckpoint(run) {
  const latest = run.history.at(-1);
  return {revision: run.revision, year: run.completedYears, cash: run.cash, reservation: run.reservation,
    delivered: latest?.flow.delivered ?? 0, ledger: latest?.ledger ?? [],
    ...(latest?.flow.stock ? {stock: Object.fromEntries(Object.entries(latest.flow.stock).map(([id, row]) => [id, row.closing]))} : {})};
}

function corridorSlotReason(side, scenario, branchId) {
  if (!Object.hasOwn(scenario.regions, side)) return "ownership";
  if (branchId !== null && (!scenario.branchSaves || !corridorValidBranchId(branchId))) return "invalid-save";
  return null;
}

function corridorSlotMatches(stored, game, side, branchId, slot) {
  return stored.slot === slot && game?.side === side && (game.branch?.id ?? null) === branchId &&
    JSON.stringify(stored.checkpoint) === JSON.stringify(corridorCheckpoint(game));
}

function rememberVerifiedCorridor(game, scenario) {
  if (game && !verifiedCorridorRuns.has(game)) {
    verifiedCorridorRuns.set(game, {scenario, log: JSON.stringify(corridorRecord(game, scenario)),
      checkpoint: JSON.stringify(corridorCheckpoint(game))});
  }
}

function corridorVerifiedSlotMatches(stored, game, scenario, slot) {
  const verified = game && verifiedCorridorRuns.get(game);
  return Boolean(stored && verified && verified.scenario === scenario && stored.slot === slot &&
    JSON.stringify(stored.log) === verified.log && JSON.stringify(stored.checkpoint) === verified.checkpoint);
}

function inspectCorridorSlot(side, branchId, slot, stored, update, scenario, expected) {
  // Reuse a verified run only while the record still matches inside this transaction.
  const sameRecord = expected?.side === side && (expected.branch?.id ?? null) === branchId &&
    corridorVerifiedSlotMatches(stored, expected, scenario, slot);
  const game = sameRecord ? expected : stored ? restoreCorridor(stored.log, scenario) : null;
  if (stored && !sameRecord && !corridorSlotMatches(stored, game, side, branchId, slot)) return {reason: "invalid-save"};
  const result = update(game);
  if (result.write) {
    if (result.game.side !== side || (result.game.branch?.id ?? null) !== branchId) return {reason: "invalid-save"};
    return {...result, record: {slot, log: corridorRecord(result.game, scenario), checkpoint: corridorCheckpoint(result.game)}};
  }
  return result;
}

async function corridorSlot(side, update, scenario, expected, branchId = expected?.branch?.id ?? null) {
  const reason = corridorSlotReason(side, scenario, branchId);
  if (reason) return {reason};
  const slot = corridorSlotKey(side, scenario, branchId);
  const db = await corridorStore();
  const inspect = (stored) => inspectCorridorSlot(side, branchId, slot, stored, update, scenario, expected);
  const result = db ? await transactAtlasRecord(db, "runs", slot, inspect) : {...inspect(corridorSession.get(slot)), durable: false};
  if (!db && result.record) corridorSession.set(slot, result.record);
  rememberVerifiedCorridor(result.game, scenario);
  return result;
}

function corridorIdentity(side, scenario = corridorScenario, seed) {
  return newCorridor(side, newDevelopmentId(), seed ?? crypto.getRandomValues(new Uint32Array(1))[0], scenario);
}

async function replayCorridorHistory(steps, current = () => true, onSettlement) {
  while (current()) {
    await new Promise(resolve => setTimeout(resolve, 0));
    if (!current()) return null;
    const step = steps.next();
    if (step.done) return step.value;
    onSettlement?.(corridorYear(step.value));
  }
  return null;
}

async function restoreStoredCorridor(record, scenario, {background, includeSettledStates, signal, current, onSettlement}) {
  if (background && location.protocol !== "file:" && typeof Worker === "function") {
    try {
      await loadCorridorAsset("corridor-forecast.js");
      if (!current()) return null;
      const replayProgress = Boolean(onSettlement);
      return await forecastCorridorInWorker({scenario, replayRecord: record, includeSettledStates, replayProgress},
        signal, year => { if (current()) onSettlement?.(year); });
    } catch {
      // Restricted browsers can reconstruct the same record one year at a time.
    }
  }
  const game = await replayCorridorHistory(restoreCorridorSteps(record, scenario), current, onSettlement);
  return {game};
}

async function readCorridorSlot(side, create = false, scenario = corridorScenario, seed, branchId = null,
  {current = () => true, onSettlement, signal, purpose} = {}) {
  const reason = corridorSlotReason(side, scenario, branchId);
  if (reason) return {reason};
  const slot = corridorSlotKey(side, scenario, branchId);
  const db = await corridorStore();
  const durable = Boolean(db);
  const stored = db ? await new Promise((resolve, reject) => {
    const request = db.transaction("runs", "readonly").objectStore("runs").get(slot);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }) : corridorSession.get(slot);
  const active = () => current() && !signal?.aborted;
  if (!active()) return {game: null, durable};
  if (!stored && create && !branchId) {
    // The write transaction checks again in case another tab created this save.
    return corridorSlot(side, game => game ? {game} : {game: corridorIdentity(side, scenario, seed), write: true}, scenario);
  }
  if (!stored) return {game: null, durable};
  const comparison = purpose === "comparison";
  const background = comparison || purpose === "resume" && stored.checkpoint?.year >= corridorBackgroundRestoreYears;
  // A comparison can reuse one read-only copy after checking the actual stored record.
  const restored = comparison && corridorVerifiedSlotMatches(stored, lastVerifiedCorridorReplay, scenario, slot)
    ? {game: lastVerifiedCorridorReplay}
    : await restoreStoredCorridor(stored.log, scenario, {background, includeSettledStates: !comparison,
      current: active, signal, onSettlement});
  if (!active()) return {game: null, durable};
  const game = restored?.game ?? null;
  if (!corridorSlotMatches(stored, game, side, branchId, slot)) return {reason: "invalid-save"};
  for (const snapshot of restored?.reportSnapshots ?? []) restoreCorridorReportSnapshot(scenario, snapshot);
  for (const settled of restored?.settledStates ?? []) rememberCorridorSettlement(settled, scenario);
  rememberVerifiedCorridor(game, scenario);
  if (comparison) lastVerifiedCorridorReplay = game;
  return {game, durable};
}

async function listCorridorSaves(scenario, side) {
  const root = `${scenario.id}/${side ?? ""}`;
  const db = await corridorStore();
  const records = db ? await new Promise((resolve, reject) => {
    const store = db.transaction("runs", "readonly").objectStore("runs");
    const request = store.getAll(IDBKeyRange.bound(root, root + "\uffff"));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }) : [...corridorSession.values()];
  return records.flatMap(({slot, log, checkpoint}) => {
    if (!corridorRecordMatches(log, scenario) || (side && log.side !== side) || !Object.hasOwn(scenario.regions, log.side) ||
        !corridorValidRunId(log.runId) || !Number.isInteger(log.seed) || log.seed < 0 || log.seed > 0xffffffff ||
        checkpoint?.revision !== log.commands.length || !Number.isFinite(checkpoint?.cash?.[log.side]) ||
        checkpoint.year !== log.commands.filter(command => command?.type === "advance").length ||
        checkpoint.year > scenario.years) return [];
    const branch = log.branch === undefined ? null : corridorBranchMetadata(log.branch, scenario);
    if ((log.branch !== undefined && (!branch || branch.sourceRunId === log.runId || checkpoint.year < branch.year - 1)) ||
        slot !== corridorSlotKey(log.side, scenario, branch?.id)) return [];
    const {hazardRules, contractResponseRules, stockRules, projectRules, marketRules} = corridorSavedRevision(log, scenario) ?? {};
    return [{side: log.side, branch, seed: log.seed, completedYears: checkpoint.year, runId: log.runId,
      revision: checkpoint.revision, cash: checkpoint.cash, hazardRules, contractResponseRules, stockRules, projectRules, marketRules}];
  }).sort((a, b) => corridorTie(a.side, b.side) || Boolean(a.branch) - Boolean(b.branch) ||
    (b.branch?.createdAt ?? 0) - (a.branch?.createdAt ?? 0) || corridorTie(a.branch?.id ?? "", b.branch?.id ?? ""));
}

function sameCorridorRevision(a, b, scenario) {
  if (!a || !b) return a === b;
  return a.runId === b.runId && a.revision === b.revision && JSON.stringify(corridorRecord(a, scenario)) === JSON.stringify(corridorRecord(b, scenario));
}

async function readCorridorBranchSource(run, scenario, options = {}) {
  const current = options.current ?? (() => true);
  const saves = await listCorridorSaves(scenario, run.side);
  if (!current()) return {};
  const source = saves.find(saved => corridorBranchSourceMatches(run, saved));
  if (!source) return {reason: "replay-source-missing"};
  const result = await readCorridorSlot(run.side, false, scenario, undefined, source.branch?.id, options);
  if (!current()) return {};
  if (result.reason) return result;
  if (!result.game || !corridorBranchSourceValid(run, result.game, scenario)) return {reason: "replay-source-missing"};
  return result;
}

function commitCorridor(expected, command, scenario = corridorScenario, operation) {
  return corridorSlot(expected.side, (latest) => {
    if (latest?.runId !== expected.runId) return {reason: "conflict", game: latest};
    if (!latest.commands.some(({id}) => id === command.id) && !sameCorridorRevision(expected, latest, scenario)) {
      return {reason: "conflict", game: latest};
    }
    let result = applyCorridorCommand(latest, command, scenario);
    if (operation && result.game && !result.repeated) {
      const next = corridorCommand(result.game, operation.id, operation.type, operation.value, operation.offer);
      result = applyCorridorCommand(result.game, next, scenario);
      if (result.repeated) return {game: latest, reason: "invalid-command"};
    }
    return {...result, game: result.game ?? latest, write: Boolean(result.game && !result.repeated)};
  }, scenario, expected).then(result => {
    if (result.write && command.type === "advance") rememberCorridorSettlement(result.game, scenario);
    return result;
  });
}

function replaceCorridor(expected, replacement, scenario = corridorScenario) {
  if (expected && (expected.side !== replacement.side || expected.branch?.id !== replacement.branch?.id)) return {reason: "conflict"};
  return corridorSlot(replacement.side, (latest) => sameCorridorRevision(expected, latest, scenario)
    ? {game: replacement, write: true}
    : {reason: "conflict", game: latest}, scenario, expected, replacement.branch?.id ?? null);
}

async function replaceCorridorWithSource({game, expected, source}, scenario) {
  if (!corridorBranchSourceValid(game, source.game, scenario)) return {reason: "invalid-save"};
  const entries = [source, {game, expected}];
  const slots = entries.map(({game: run}) => corridorSlotKey(run.side, scenario, run.branch?.id));
  if (slots[0] === slots[1]) return {reason: "invalid-save"};
  const updates = entries.flatMap(({game: run, expected}, index) => sameCorridorRevision(run, expected, scenario) ? []
    : [{slot: slots[index], log: corridorRecord(run, scenario), checkpoint: corridorCheckpoint(run)}]);
  const update = (stored) => {
    const unchanged = entries.every(({expected}, index) => expected
      ? corridorVerifiedSlotMatches(stored[index], expected, scenario, slots[index]) : !stored[index]);
    return unchanged ? {game, records: updates, write: Boolean(updates.length)} : {reason: "conflict"};
  };
  const db = await corridorStore();
  const result = db ? await transactAtlasRecords(db, "runs", slots, update)
    : {...update(slots.map(slot => corridorSession.get(slot))), durable: false};
  if (!db) for (const record of result.records ?? []) corridorSession.set(record.slot, record);
  if (result.game) entries.forEach(({game}) => rememberVerifiedCorridor(game, scenario));
  return result;
}
