import { SCHEMA_VERSION } from "./constants.mjs";
import { cloneState, normalizeBuild, validateBuild, stableId } from "./schema.mjs";

// Native Wraeclast Build Format (.wtbuild.json) — Phase 06.05
export const NATIVE_FORMAT_ID = "wraeclast-toolkit-build";
export const NATIVE_FORMAT_VERSION = 1;
export const NATIVE_FILE_EXTENSION = ".wtbuild.json";
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_IMPORT_DEPTH = 24;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function checkDepthAndSafety(value, depth = 0) {
  if (depth > MAX_IMPORT_DEPTH) {
    throw new Error(`Import exceeds maximum nesting depth (${MAX_IMPORT_DEPTH}).`);
  }
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) checkDepthAndSafety(item, depth + 1);
    return;
  }
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new Error(`Unsafe key "${key}" rejected in imported data.`);
    }
    checkDepthAndSafety(value[key], depth + 1);
  }
}

export function exportNativeBuilds(builds, options = {}) {
  const list = (Array.isArray(builds) ? builds : [builds]).filter(Boolean);
  for (const b of list) {
    const check = validateBuild(b);
    if (!check.valid) throw new Error(`Cannot export invalid build "${b?.meta?.id}": ${check.errors.join("; ")}`);
  }
  const envelope = {
    format: NATIVE_FORMAT_ID,
    formatVersion: NATIVE_FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appVersion: options.appVersion || "phase-06",
    exportedAt: options.now || new Date().toISOString(),
    buildCount: list.length,
    builds: list.map(b => cloneState(b))
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseNativeImport(jsonText, existingBuilds = [], options = {}) {
  const errors = [];
  const warnings = [];

  if (typeof jsonText !== "string" || !jsonText.trim()) {
    return { ok: false, builds: [], duplicates: [], errors: ["Import text is empty."], warnings };
  }
  if (jsonText.length > MAX_IMPORT_BYTES) {
    return { ok: false, builds: [], duplicates: [], errors: [`Import exceeds max size (${MAX_IMPORT_BYTES} bytes).`], warnings };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
    checkDepthAndSafety(parsed);
  } catch (err) {
    return { ok: false, builds: [], duplicates: [], errors: [`Invalid JSON import: ${err?.message || String(err)}`], warnings };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, builds: [], duplicates: [], errors: ["Import root must be a JSON object."], warnings };
  }

  // Reject future incompatible format/schema cleanly.
  if (parsed.format && parsed.format !== NATIVE_FORMAT_ID) {
    return { ok: false, builds: [], duplicates: [], errors: [`Unsupported format identifier: "${parsed.format}".`], warnings };
  }
  if (parsed.formatVersion != null && parsed.formatVersion > NATIVE_FORMAT_VERSION) {
    return { ok: false, builds: [], duplicates: [], errors: [`Unsupported future formatVersion: ${parsed.formatVersion}.`], warnings };
  }
  if (parsed.schemaVersion != null && parsed.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, builds: [], duplicates: [], errors: [`Unsupported future schemaVersion: ${parsed.schemaVersion}.`], warnings };
  }

  const rawBuilds = Array.isArray(parsed.builds)
    ? parsed.builds
    : (parsed.character && parsed.equipment ? [parsed] : null);

  if (!rawBuilds || !rawBuilds.length) {
    return { ok: false, builds: [], duplicates: [], errors: ["No builds found in import file."], warnings };
  }

  const existingIds = new Set((existingBuilds || []).map(b => b?.meta?.id).filter(Boolean));
  const seenIds = new Set();
  const builds = [];
  const duplicates = [];

  for (let i = 0; i < rawBuilds.length; i++) {
    const raw = rawBuilds[i];
    if (raw?.schemaVersion != null && raw.schemaVersion > SCHEMA_VERSION) {
      errors.push(`Build[${i}]: unsupported future schemaVersion ${raw.schemaVersion}.`);
      continue;
    }
    const normalized = normalizeBuild(raw);
    // Preserve safe unknown metadata keys if present for forward compatibility.
    if (raw?.meta && typeof raw.meta === "object") {
      if (Array.isArray(raw.meta.tags)) normalized.meta.tags = raw.meta.tags.map(String).slice(0, 20);
      if (typeof raw.meta.favourite === "boolean") normalized.meta.favourite = raw.meta.favourite;
      if (typeof raw.meta.lastOpenedAt === "string") normalized.meta.lastOpenedAt = raw.meta.lastOpenedAt;
      if (Number.isInteger(raw.meta.revision) && raw.meta.revision >= 1) normalized.meta.revision = raw.meta.revision;
    }
    if (seenIds.has(normalized.meta.id)) {
      warnings.push(`Build[${i}]: duplicate ID "${normalized.meta.id}" inside import; assigned new ID.`);
      normalized.meta.id = stableId("build");
    }
    seenIds.add(normalized.meta.id);

    const check = validateBuild(normalized, options);
    if (!check.valid) {
      errors.push(`Build[${i}]: ${check.errors.join("; ")}`);
      continue;
    }
    warnings.push(...check.warnings.map(w => `Build[${i}]: ${w}`));
    if (existingIds.has(normalized.meta.id)) {
      duplicates.push({ id: normalized.meta.id, name: normalized.meta.name });
    }
    builds.push(normalized);
  }

  if (!builds.length) {
    return { ok: false, builds: [], duplicates, errors: errors.length ? errors : ["No valid builds imported."], warnings };
  }

  return {
    ok: true,
    format: parsed.format || NATIVE_FORMAT_ID,
    formatVersion: parsed.formatVersion || NATIVE_FORMAT_VERSION,
    builds,
    duplicates,
    errors,
    warnings,
    preview: builds.map(b => ({
      id: b.meta.id,
      name: b.meta.name || "Untitled",
      className: b.character.className || "",
      ascendancy: b.character.ascendancy || "",
      level: b.character.level,
      passiveCount: b.passives.sets[String(b.passives.activeSet)]?.nodes?.length || 0,
      itemCount: Object.values(b.equipment.slots).filter(Boolean).length,
      skillCount: b.skills.groups.length
    }))
  };
}
