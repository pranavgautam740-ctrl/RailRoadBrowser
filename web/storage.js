import { validate, migrate } from "./validate.js";

const limit = 8 * 1024 * 1024;
const format = "ironvale/1";

// Detect accidental corruption. This is not authentication. Validate every save,
// even if its checksum matches and it came from this browser.
function checksum(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  }
  return hash >>> 0;
}

function checkShape(value, depth = 0) {
  if (depth > 24) throw Error("Save is nested too deeply.");
  if (value !== null && typeof value === "object") {
    for (const key in value) {
      if (key === "__proto__" || key === "prototype" || key === "constructor")
        throw Error("Unsupported property in save.");
      checkShape(value[key], depth + 1);
    }
  } else if (typeof value === "number" && !Number.isFinite(value)) {
    throw Error("Invalid number in save.");
  }
}

function encode(state) {
  checkShape(state);
  validate(state);
  const time = Date.now();
  const hash = checksum(JSON.stringify([time, state]));
  const text = JSON.stringify({ format, time, hash, state });
  if (new Blob([text]).size > limit) throw Error("Save exceeds 8 MiB.");
  return text;
}

function decode(text) {
  if (typeof text !== "string" || text.length > limit)
    throw Error("Invalid save.");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("Unreadable file. Choose an Ironvale JSON backup.");
  }
  if (data?.format !== format)
    throw Error("Unsupported save format or version.");
  checkShape(data);
  const { time, hash, state } = data;
  if (
    !Number.isSafeInteger(time) ||
    time < 0 ||
    time > 8640000000000000 ||
    hash !== checksum(JSON.stringify([time, state]))
  ) {
    throw Error("Damaged backup. Try another copy.");
  }
  return { time, state: migrate(state) };
}

// Each slot holds two independent snapshots. Keep the latest readable one
// during overwrite, including when a previous write was damaged.
function latest(record) {
  for (const key of ["current", "backup"]) {
    const text = record?.[key];
    if (text) {
      try {
        return { text, ...decode(text), recovered: key === "backup" };
      } catch {
        // Try the older snapshot before reporting failure for this slot.
      }
    }
  }
}

function transact(slot, mode, action) {
  return new Promise((resolve, reject) => {
    // This branch leaves the original release's slots and autosave untouched.
    const open = indexedDB.open("ironvale-redesign", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore("slots", { keyPath: "slot" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("slots", mode);
        const store = tx.objectStore("slots");
        const read = slot === null ? store.getAll() : store.get(slot);
        let result;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () =>
          reject(tx.error ?? Error("Save transaction interrupted."));
        read.onsuccess = () => {
          try {
            result = action(store, read.result);
          } catch (error) {
            reject(error);
            tx.abort();
          }
        };
      } catch (error) {
        reject(error);
      } finally {
        // close() allows existing transactions to complete.
        db.close();
      }
    };
  });
}

export async function save(slot, state) {
  const current = encode(state); // Capture before gameplay can advance.
  await transact(slot, "readwrite", (store, old) => {
    store.put({ slot, current, backup: latest(old)?.text });
  });
}

export function load(slot) {
  return transact(slot, "readonly", (_, record) => {
    if (!record) throw Error("Empty save slot.");
    const snapshot = latest(record);
    if (!snapshot) throw Error("Unreadable save. Try a downloaded backup.");
    return snapshot.state;
  });
}

export function list() {
  return transact(null, "readonly", (_, records) =>
    records.map((record) => {
      const { slot } = record;
      const snapshot = latest(record);
      if (!snapshot) return { slot, corrupt: true };
      const { time, state, recovered } = snapshot;
      const { day, year, region, companies } = state;
      return {
        slot,
        time,
        day,
        year,
        region,
        cash: companies[0].cash,
        recovered,
        corrupt: false,
      };
    }),
  );
}

export async function remove(slot) {
  await transact(slot, "readwrite", (store) => store.delete(slot));
}

export function download(state) {
  const file = new Blob([encode(state)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "ironvale-" + Date.now() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export async function readFile(file) {
  if (!file || file.size > limit)
    throw Error("Choose an Ironvale backup up to 8 MiB.");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(
    await file.arrayBuffer(),
  );
  return decode(text).state;
}
