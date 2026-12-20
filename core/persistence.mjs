import { SCHEMA_VERSION, STORAGE_KEYS, LEGACY_KEYS } from "./constants.mjs";
import { validateBuild, cloneState, stableId } from "./schema.mjs";

export const SNAPSHOTS_KEY = "wraeclast-snapshots-v2";
export const MAX_TOTAL_SNAPSHOTS = 15;
export const MAX_SNAPSHOTS_PER_BUILD = 5;
export const MAX_RECOVERY_SNAPSHOTS = 3;

export function createMemoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: key => {
      map.delete(key);
    },
    keys: () => [...map.keys()]
  };
}

export function createStorageAdapter(storage) {
  return {
    get(key) {
      try {
        return { ok: true, value: storage?.getItem(key) ?? null };
      } catch (err) {
        return { ok: false, value: null, error: err?.message || String(err) };
      }
    },
    set(key, value) {
      try {
        storage.setItem(key, String(value));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err?.message || String(err) };
      }
    },
    remove(key) {
      try {
        storage.removeItem(key);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err?.message || String(err) };
      }
    }
  };
}

export function duplicateBuildState(build, newName = null) {
  const now = new Date().toISOString();
  const copy = cloneState(build);
  copy.meta = {
    ...copy.meta,
    id: stableId("build"),
    name: newName || `${copy.meta.name || "Untitled"} (Copy)`,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    revision: 1,
    source: "duplicate",
    sourceFingerprint: null
  };
  return copy;
}

export function filterAndSortBuilds(builds, { query = "", favouritesOnly = false, tag = "", sort = "updated" } = {}) {
  const q = query.trim().toLowerCase();
  const filtered = (builds || []).filter(b => {
    if (!b?.meta) return false;
    if (favouritesOnly && !b.meta.favourite) return false;
    if (tag && !(b.meta.tags || []).includes(tag)) return false;
    if (q) {
      const hay = [b.meta.name, b.character?.name, b.character?.className, b.character?.ascendancy, ...(b.meta.tags || []), b.config?.notes]
        .filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  return [...filtered].sort((a, b) => {
    if (sort === "name") return String(a.meta.name || "").localeCompare(String(b.meta.name || ""));
    if (sort === "level") return (b.character?.level || 0) - (a.character?.level || 0);
    if (sort === "opened") return String(b.meta.lastOpenedAt || b.meta.updatedAt || "").localeCompare(String(a.meta.lastOpenedAt || a.meta.updatedAt || ""));
    return String(b.meta.updatedAt || "").localeCompare(String(a.meta.updatedAt || ""));
  });
}

export function createBuildRepository(rawStorage) {
  const storage = createStorageAdapter(rawStorage);

  function readEnvelope() {
    const res = storage.get(STORAGE_KEYS.builds);
    if (!res.ok) return { ok: false, builds: [], error: res.error };
    if (res.value === null) return { ok: true, builds: [] };
    try {
      const parsed = JSON.parse(res.value);
      if (parsed?.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.builds)) {
        return { ok: false, builds: [], error: "Unsupported builds repository format." };
      }
      return { ok: true, builds: parsed.builds };
    } catch (err) {
      return { ok: false, builds: [], error: err?.message || "Corrupted builds JSON." };
    }
  }

  function writeEnvelope(builds) {
    const envelope = {
      schemaVersion: SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      builds
    };
    return storage.set(STORAGE_KEYS.builds, JSON.stringify(envelope));
  }

  // Rolling bounded recovery retention (max 3 entries; keeps legacy latest snapshot compatible).
  function writeRecoverySnapshot(build, reason = "auto") {
    if (!build) return { ok: false, error: "No build provided." };
    const report = validateBuild(build);
    if (!report.valid) return { ok: false, error: report.errors.join("; ") };

    let history = [];
    const existing = storage.get(STORAGE_KEYS.recovery);
    if (existing.ok && existing.value) {
      try {
        const parsed = JSON.parse(existing.value);
        if (Array.isArray(parsed?.history)) history = parsed.history;
        else if (parsed?.build) history = [{ reason: parsed.reason, savedAt: parsed.savedAt, build: parsed.build }];
      } catch {
        // Do NOT overwrite an unreadable recovery entry silently if write fails; continue safely
      }
    }
    const entry = {
      schemaVersion: SCHEMA_VERSION,
      reason,
      savedAt: new Date().toISOString(),
      build: cloneState(build)
    };
    const nextHistory = [entry, ...history].slice(0, MAX_RECOVERY_SNAPSHOTS);
    return storage.set(
      STORAGE_KEYS.recovery,
      JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        reason,
        savedAt: entry.savedAt,
        build: entry.build,
        history: nextHistory
      })
    );
  }

  function readRecoverySnapshot() {
    const res = storage.get(STORAGE_KEYS.recovery);
    if (!res.ok || res.value === null) return { ok: res.ok, snapshot: null, error: res.error || null };
    try {
      const parsed = JSON.parse(res.value);
      if (parsed?.schemaVersion !== SCHEMA_VERSION || !parsed?.build) {
        return { ok: false, snapshot: null, error: "Invalid recovery snapshot format." };
      }
      const check = validateBuild(parsed.build);
      if (!check.valid) return { ok: false, snapshot: null, error: check.errors.join("; ") };
      return { ok: true, snapshot: parsed };
    } catch (err) {
      return { ok: false, snapshot: null, error: err?.message || "Corrupted recovery snapshot." };
    }
  }

  function clearRecoverySnapshot() {
    return storage.remove(STORAGE_KEYS.recovery);
  }

  function list() {
    return readEnvelope();
  }

  function get(id) {
    const env = readEnvelope();
    if (!env.ok) return { ok: false, build: null, error: env.error };
    const found = env.builds.find(b => b?.meta?.id === id) || null;
    return { ok: true, build: found ? cloneState(found) : null };
  }

  function save(build, opts = {}) {
    const check = validateBuild(build);
    if (!check.valid) return { ok: false, error: check.errors.join("; ") };
    const env = readEnvelope();
    if (!env.ok) return { ok: false, error: env.error };
    const nextBuilds = [...env.builds];
    const idx = nextBuilds.findIndex(b => b?.meta?.id === build.meta.id);
    const current = idx >= 0 ? nextBuilds[idx] : null;
    const currentRev = Number.isInteger(current?.meta?.revision) ? current.meta.revision : 0;

    // Multi-tab / concurrent revision conflict check (Phase 06.10).
    if (opts.expectedRevision != null && current && currentRev !== opts.expectedRevision) {
      return {
        ok: false,
        conflict: true,
        reason: "revision_mismatch",
        expectedRevision: opts.expectedRevision,
        actualRevision: currentRev,
        latestBuild: cloneState(current)
      };
    }

    const savedBuild = cloneState(build);
    savedBuild.meta.revision = currentRev + 1;
    savedBuild.meta.updatedAt = savedBuild.meta.updatedAt || new Date().toISOString();
    if (!Array.isArray(savedBuild.meta.tags)) savedBuild.meta.tags = [];
    savedBuild.meta.favourite = Boolean(savedBuild.meta.favourite);

    if (idx >= 0) nextBuilds[idx] = savedBuild;
    else nextBuilds.unshift(savedBuild);

    const write = writeEnvelope(nextBuilds);
    if (!write.ok) return write;
    return { ok: true, build: savedBuild };
  }

  function remove(id) {
    const env = readEnvelope();
    if (!env.ok) return { ok: false, error: env.error };
    const target = env.builds.find(b => b?.meta?.id === id) || null;
    if (!target) return { ok: true, removed: false };
    // Preserve deleted build inside rolling recovery snapshot for safe undo/recovery!
    writeRecoverySnapshot(target, "before-delete");
    const nextBuilds = env.builds.filter(b => b?.meta?.id !== id);
    const write = writeEnvelope(nextBuilds);
    if (!write.ok) return write;
    return { ok: true, removed: true, deletedBuild: cloneState(target) };
  }

  function getActiveId() {
    const res = storage.get(STORAGE_KEYS.activeBuildId);
    return res.ok ? res.value : null;
  }

  function setActiveId(id) {
    if (id === null || id === undefined) return storage.remove(STORAGE_KEYS.activeBuildId);
    return storage.set(STORAGE_KEYS.activeBuildId, String(id));
  }

  // Named manual checkpoints (Phase 06.09) — strictly separate from Undo/Redo & capped.
  function readSnapshots() {
    const res = storage.get(SNAPSHOTS_KEY);
    if (!res.ok) return { ok: false, snapshots: [], error: res.error };
    if (res.value === null) return { ok: true, snapshots: [] };
    try {
      const parsed = JSON.parse(res.value);
      return Array.isArray(parsed?.snapshots)
        ? { ok: true, snapshots: parsed.snapshots }
        : { ok: false, snapshots: [], error: "Invalid snapshots format." };
    } catch (err) {
      return { ok: false, snapshots: [], error: err?.message || "Corrupted snapshots JSON." };
    }
  }

  function createSnapshot(build, name = "Checkpoint") {
    const check = validateBuild(build);
    if (!check.valid) return { ok: false, error: check.errors.join("; ") };
    const cur = readSnapshots();
    if (!cur.ok) return { ok: false, error: cur.error };
    const snap = {
      id: stableId("snap"),
      buildId: build.meta.id,
      name: String(name || "Checkpoint").slice(0, 80),
      createdAt: new Date().toISOString(),
      revision: build.meta.revision || 1,
      build: cloneState(build)
    };
    const sameBuild = cur.snapshots.filter(s => s.buildId === build.meta.id).slice(0, MAX_SNAPSHOTS_PER_BUILD - 1);
    const otherBuilds = cur.snapshots.filter(s => s.buildId !== build.meta.id);
    const next = [snap, ...sameBuild, ...otherBuilds].slice(0, MAX_TOTAL_SNAPSHOTS);
    const write = storage.set(SNAPSHOTS_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, snapshots: next }));
    if (!write.ok) return write;
    return { ok: true, snapshot: snap };
  }

  function listSnapshots(buildId = null) {
    const cur = readSnapshots();
    if (!cur.ok) return cur;
    return {
      ok: true,
      snapshots: buildId ? cur.snapshots.filter(s => s.buildId === buildId) : cur.snapshots
    };
  }

  function deleteSnapshot(snapshotId) {
    const cur = readSnapshots();
    if (!cur.ok) return cur;
    const next = cur.snapshots.filter(s => s.id !== snapshotId);
    const write = storage.set(SNAPSHOTS_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, snapshots: next }));
    if (!write.ok) return write;
    return { ok: true, removed: next.length !== cur.snapshots.length };
  }

  function writeMigrationLog(report) {
    return storage.set(STORAGE_KEYS.migrationLog, JSON.stringify(report));
  }

  function readMigrationLog() {
    const res = storage.get(STORAGE_KEYS.migrationLog);
    if (!res.ok || res.value === null) return null;
    try {
      return JSON.parse(res.value);
    } catch {
      return null;
    }
  }

  function rollbackV2Only() {
    for (const key of Object.values(STORAGE_KEYS)) storage.remove(key);
    storage.remove(SNAPSHOTS_KEY);
    return {
      ok: true,
      legacyIntact: Object.values(LEGACY_KEYS).some(k => rawStorage.getItem(k) !== null)
    };
  }

  return {
    list,
    get,
    save,
    remove,
    getActiveId,
    setActiveId,
    writeRecoverySnapshot,
    readRecoverySnapshot,
    clearRecoverySnapshot,
    createSnapshot,
    listSnapshots,
    deleteSnapshot,
    writeMigrationLog,
    readMigrationLog,
    rollbackV2Only
  };
}
