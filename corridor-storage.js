const corridorSession = new Map();
const verifiedCorridorRuns = new WeakMap();
let corridorDatabase;

const corridorSlotKey = (side, scenario = corridorScenario, branchId = null) =>
  scenario.id + "/" + side + (branchId ? "/" + branchId : "");
const corridorStore = () => corridorDatabase ??= openAtlasStore("apac-atlas-corridors", "runs", "slot");

function corridorCheckpoint(run) {
  const latest = run.history.at(-1);
  return {revision: run.revision, year: run.completedYears, cash: run.cash, reservation: run.reservation,
    delivered: latest?.flow.delivered ?? 0, ledger: latest?.ledger ?? [],
    ...(latest?.flow.stock ? {stock: Object.fromEntries(Object.entries(latest.flow.stock).map(([id, row]) => [id, row.closing]))} : {})};
}

function inspectCorridorSlot(side, branchId, slot, stored, update, scenario, expected) {
  // Reuse a verified run only while the record still matches inside this transaction.
  const verified = expected && verifiedCorridorRuns.get(expected);
  const sameRecord = stored && verified && verified.scenario === scenario && expected.side === side
    && (expected.branch?.id ?? null) === branchId && stored.slot === slot && JSON.stringify(stored.log) === verified.log
    && JSON.stringify(stored.checkpoint) === verified.checkpoint;
  const game = sameRecord ? expected : stored ? restoreCorridor(stored.log, scenario) : null;
  if (stored && !sameRecord && (stored.slot !== slot || !game || game.side !== side || (game.branch?.id ?? null) !== branchId ||
      JSON.stringify(stored.checkpoint) !== JSON.stringify(corridorCheckpoint(game)))) return {reason: "invalid-save"};
  const result = update(game);
  if (result.write) {
    if (result.game.side !== side || (result.game.branch?.id ?? null) !== branchId) return {reason: "invalid-save"};
    return {...result, record: {slot, log: corridorRecord(result.game, scenario), checkpoint: corridorCheckpoint(result.game)}};
  }
  return result;
}

async function corridorSlot(side, update, scenario, expected, branchId = expected?.branch?.id ?? null) {
  if (!Object.hasOwn(scenario.regions, side)) return {reason: "ownership"};
  if (branchId !== null && (!scenario.branchSaves || !corridorValidBranchId(branchId))) return {reason: "invalid-save"};
  const slot = corridorSlotKey(side, scenario, branchId);
  const db = await corridorStore();
  const inspect = (stored) => inspectCorridorSlot(side, branchId, slot, stored, update, scenario, expected);
  const result = db ? await transactAtlasRecord(db, "runs", slot, inspect) : {...inspect(corridorSession.get(slot)), durable: false};
  if (!db && result.record) corridorSession.set(slot, result.record);
  if (result.game && !verifiedCorridorRuns.has(result.game)) {
    verifiedCorridorRuns.set(result.game, {scenario, log: JSON.stringify(corridorRecord(result.game, scenario)),
      checkpoint: JSON.stringify(corridorCheckpoint(result.game))});
  }
  return result;
}

function corridorIdentity(side, scenario = corridorScenario, seed) {
  return newCorridor(side, newDevelopmentId(), seed ?? crypto.getRandomValues(new Uint32Array(1))[0], scenario);
}

function readCorridorSlot(side, create = false, scenario = corridorScenario, seed, branchId = null) {
  return corridorSlot(side, (game) => game || !create || branchId ? {game}
    : {game: corridorIdentity(side, scenario, seed), write: true}, scenario, undefined, branchId);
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
        !Number.isInteger(checkpoint?.year) || checkpoint.year < 0 || checkpoint.year > scenario.years) return [];
    const branch = log.branch === undefined ? null : corridorBranchMetadata(log.branch, scenario);
    if ((log.branch !== undefined && !branch) || slot !== corridorSlotKey(log.side, scenario, branch?.id)) return [];
    return [{side: log.side, branch, seed: log.seed, completedYears: checkpoint.year}];
  }).sort((a, b) => corridorTie(a.side, b.side) || Boolean(a.branch) - Boolean(b.branch) ||
    (b.branch?.createdAt ?? 0) - (a.branch?.createdAt ?? 0) || corridorTie(a.branch?.id ?? "", b.branch?.id ?? ""));
}

function sameCorridorRevision(a, b, scenario) {
  if (!a || !b) return a === b;
  return a.runId === b.runId && a.revision === b.revision && JSON.stringify(corridorRecord(a, scenario)) === JSON.stringify(corridorRecord(b, scenario));
}

function commitCorridor(expected, command, scenario = corridorScenario) {
  return corridorSlot(expected.side, (latest) => {
    if (latest?.runId !== expected.runId) return {reason: "conflict", game: latest};
    if (!latest.commands.some(({id}) => id === command.id) && !sameCorridorRevision(expected, latest, scenario)) {
      return {reason: "conflict", game: latest};
    }
    const result = applyCorridorCommand(latest, command, scenario);
    return {...result, game: result.game ?? latest, write: Boolean(result.game && !result.repeated)};
  }, scenario, expected);
}

function replaceCorridor(expected, replacement, scenario = corridorScenario) {
  if (expected && (expected.side !== replacement.side || expected.branch?.id !== replacement.branch?.id)) return {reason: "conflict"};
  return corridorSlot(replacement.side, (latest) => sameCorridorRevision(expected, latest, scenario)
    ? {game: replacement, write: true}
    : {reason: "conflict", game: latest}, scenario, expected, replacement.branch?.id ?? null);
}
