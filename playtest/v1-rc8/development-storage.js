const developmentActiveKey = "apac-atlas-active-development";
const legacySavePrefix = "apac-atlas-development-v1:";
const sessionRecords = new Map();
let databasePromise;

function openAtlasStore(name, storeName, keyPath) {
  return new Promise((resolve) => {
    try {
      const databaseName = typeof atlasStorageKey === "function" ? atlasStorageKey(name) : name;
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName, {keyPath});
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function developmentIdentity(regionId) {
  return newDevelopment(regionId, newDevelopmentId(), crypto.getRandomValues(new Uint32Array(1))[0]);
}

function newDevelopmentId() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function inspectSlot(regionId, raw, update) {
  let game;
  let legacy = false;
  if (raw) {
    game = restoreDevelopment(raw);
    if (!game || game.regionId !== regionId) return {reason: "invalid-save"};
  } else {
    try {
      const record = JSON.parse(readLocal(legacySavePrefix + regionId));
      game = record?.regionId === regionId ? restoreDevelopment(record) : null;
      legacy = Boolean(game);
    } catch {
      game = null;
    }
  }
  const result = update(game);
  if ((result.write || legacy) && result.game) result.record = developmentRecord(result.game);
  return result;
}

function transactAtlasRecords(db, storeName, keys, update) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    const store = transaction.objectStore(storeName);
    let result;
    const stored = new Array(keys.length);
    let remaining = keys.length;
    keys.forEach((key, index) => {
      const request = store.get(key);
      request.onsuccess = () => {
        stored[index] = request.result;
        remaining--;
        if (remaining) return;
        try {
          result = update(stored);
          const writes = result.records ?? (result.record ? [result.record] : []);
          for (const record of writes) store.put(record);
        } catch {
          transaction.abort();
        }
      };
    });
    transaction.onabort = () => reject(transaction.error || new Error("Save transaction was interrupted"));
    transaction.onerror = () => reject(transaction.error || new Error("Save transaction failed"));
    transaction.oncomplete = () => resolve({...result, durable: true});
  });
}

function transactAtlasRecord(db, storeName, key, update) {
  return transactAtlasRecords(db, storeName, [key], ([stored]) => update(stored));
}

async function developmentSlot(regionId, update) {
  const db = await (databasePromise ??= openAtlasStore("apac-strategic-atlas", "campaigns", "regionId"));
  if (db) return transactAtlasRecord(db, "campaigns", regionId, (raw) => inspectSlot(regionId, raw, update));
  const result = inspectSlot(regionId, sessionRecords.get(regionId), update);
  if (result.record) sessionRecords.set(regionId, result.record);
  return {...result, durable: false};
}

function readDevelopmentSlot(regionId, create = false) {
  return developmentSlot(regionId, (game) => {
    if (game || !create) return {game};
    return {game: developmentIdentity(regionId), write: true};
  });
}

function sameRevision(a, b) {
  if (!a || !b) return a === b;
  return a.runId === b.runId && a.revision === b.revision
    && JSON.stringify(developmentRecord(a)) === JSON.stringify(developmentRecord(b));
}

function commitDevelopment(game, command) {
  return developmentSlot(game.regionId, (latest) => {
    if (latest?.runId !== game.runId) return {game: latest, reason: "conflict"};
    if (latest.commands.some(({id}) => id === command.id)) return applyDevelopmentCommand(latest, command);
    if (!sameRevision(latest, game)) return {game: latest, reason: "conflict"};
    const result = applyDevelopmentCommand(latest, command);
    return {...result, write: Boolean(result.game)};
  });
}

function replaceDevelopment(expected, replacement) {
  return developmentSlot(replacement.regionId, (latest) => {
    if (!sameRevision(latest, expected)) return {game: latest, reason: "conflict"};
    return {game: replacement, write: true};
  });
}
