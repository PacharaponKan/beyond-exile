import { LEGACY_KEYS, STANDALONE_LEGACY_KEYS, LEGACY_SLOT_TO_POB, LIMITS } from "./constants.mjs";
import { createEmptyBuild, cloneState } from "./schema.mjs";

export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function buildProfileKey(className, asc = "", treeSet = 1) {
  const cls = className || "";
  const ascend = asc || "";
  return JSON.stringify(treeSet === 2 ? [cls, ascend, 2] : [cls, ascend]);
}

function safeJsonParse(raw) {
  if (typeof raw !== "string" || !raw.trim()) return { ok: false, empty: true, value: null, error: null };
  try {
    return { ok: true, empty: false, value: JSON.parse(raw), error: null };
  } catch (err) {
    return { ok: false, empty: false, value: null, error: err?.message || "Invalid JSON" };
  }
}

function pruneForFingerprint(value) {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    const cleaned = value.map(pruneForFingerprint).filter(v => v !== undefined);
    return cleaned.length ? cleaned : undefined;
  }
  if (typeof value === "object") {
    const out = {};
    for (const k of Object.keys(value).sort()) {
      const cleaned = pruneForFingerprint(value[k]);
      if (cleaned !== undefined) out[k] = cleaned;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return value;
}

export function computeLegacyFingerprint(tuple, stash = []) {
  const canonical = pruneForFingerprint({ tuple, stash }) ?? {};
  return `leg-${hashString(JSON.stringify(canonical))}`;
}

export function inspectLegacyStorage(storage) {
  const report = {};
  const allKeys = [...Object.values(LEGACY_KEYS), ...STANDALONE_LEGACY_KEYS];
  for (const key of allKeys) {
    let raw = null;
    try {
      raw = storage?.getItem(key) ?? null;
    } catch (err) {
      report[key] = { present: false, error: err?.message || "read_error" };
      continue;
    }
    if (raw === null) {
      report[key] = { present: false, length: 0 };
      continue;
    }
    const isJson = key !== LEGACY_KEYS.pob && key !== "wraeclast-language" && key !== "wraeclast-toolkit-base-level";
    if (!isJson) {
      report[key] = { present: true, length: raw.length, format: "text" };
      continue;
    }
    const parsed = safeJsonParse(raw);
    report[key] = {
      present: true,
      length: raw.length,
      format: "json",
      validJson: parsed.ok,
      error: parsed.error
    };
  }
  return report;
}

function extractChoices(rawChoices, warnings, label) {
  const out = {};
  if (!rawChoices || typeof rawChoices !== "object" || Array.isArray(rawChoices)) return out;
  for (const [k, v] of Object.entries(rawChoices)) {
    const id = Number(k);
    const val = Number(v);
    if (Number.isInteger(id) && Number.isInteger(val) && val >= 1) {
      out[String(id)] = val;
    } else {
      warnings.push(`${label}: ignored invalid node choice ${k}=${String(v)}`);
    }
  }
  return out;
}

function extractNodeIds(rawNodes, warnings, label) {
  if (!Array.isArray(rawNodes)) return [];
  const out = [];
  const seen = new Set();
  for (const rawId of rawNodes) {
    const id = Number(rawId);
    if (Number.isInteger(id) && id >= 0 && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    } else if (!seen.has(id)) {
      warnings.push(`${label}: ignored invalid passive node ID ${String(rawId)}`);
    }
  }
  return out;
}

export function migrateLegacySnapshot(tuple, options = {}) {
  const warnings = [];
  const errors = [];
  const label = options.label || "legacy-snapshot";

  if (!Array.isArray(tuple) || tuple.length !== 4) {
    return {
      ok: false,
      build: null,
      warnings,
      errors: [`${label}: expected 4-element legacy snapshot tuple [character, skills, grantedLinks, planner].`],
      sourceFingerprint: null
    };
  }

  const [rawChar, rawSkills, rawGranted, rawPlanner] = tuple;
  const charData = rawChar && typeof rawChar === "object" && !Array.isArray(rawChar) ? rawChar : null;
  const skillsData = Array.isArray(rawSkills) ? rawSkills : null;
  const grantedData = rawGranted && typeof rawGranted === "object" && !Array.isArray(rawGranted) ? rawGranted : null;
  const plannerData = rawPlanner && typeof rawPlanner === "object" && !Array.isArray(rawPlanner) ? rawPlanner : null;

  if (rawChar != null && !charData) warnings.push(`${label}: character entry had invalid shape; skipped.`);
  if (rawSkills != null && !skillsData) warnings.push(`${label}: skills entry was not an array; skipped.`);
  if (rawGranted != null && !grantedData) warnings.push(`${label}: granted links entry had invalid shape; skipped.`);
  if (rawPlanner != null && !plannerData) warnings.push(`${label}: planner entry had invalid shape; skipped.`);

  const stashList = Array.isArray(options.stash) ? options.stash : [];
  const fingerprint = computeLegacyFingerprint(tuple, stashList);

  const fields = Array.isArray(charData?.fields) ? charData.fields : [];
  const charName = typeof fields[0] === "string" ? fields[0].slice(0, LIMITS.maxNameLength) : "";
  const legacyClass = typeof fields[1] === "string" ? fields[1].trim() : "";
  const parsedLevel = Number(fields[2]);
  const level =
    Number.isFinite(parsedLevel) && parsedLevel >= LIMITS.minLevel && parsedLevel <= LIMITS.maxLevel
      ? Math.floor(parsedLevel)
      : 1;
  if (fields[2] != null && fields[2] !== "" && !Number.isFinite(parsedLevel)) {
    warnings.push(`${label}: invalid character level "${String(fields[2])}", defaulted to 1.`);
  }

  const className =
    typeof plannerData?.className === "string" && plannerData.className
      ? plannerData.className
      : legacyClass;
  const ascendancy = typeof plannerData?.asc === "string" ? plannerData.asc : "";

  const displayName =
    options.name ||
    [charName, ascendancy || className, fields[2] ? `Lv.${level}` : ""].filter(Boolean).join(" · ") ||
    "Migrated Build";

  const build = createEmptyBuild({
    id: options.id || `migrated-${fingerprint}`,
    name: displayName,
    source: options.source || "migrated-v1",
    sourceFingerprint: fingerprint,
    now: options.now,
    gameData: options.gameData
  });

  build.character.name = charName;
  build.character.className = className;
  build.character.ascendancy = ascendancy;
  build.character.level = level;
  build.character.extraPassivePoints =
    typeof plannerData?.extraPoints === "number" && Number.isFinite(plannerData.extraPoints)
      ? Math.max(0, Math.floor(plannerData.extraPoints))
      : 0;

  // Equipment mapping with original imported raw text preserved when present.
  const importGear =
    plannerData?.importGear && typeof plannerData.importGear === "object" ? plannerData.importGear : {};
  const rawItems = charData?.items && typeof charData.items === "object" ? charData.items : {};
  for (const [legacySlot, text] of Object.entries(rawItems)) {
    const pobSlot = LEGACY_SLOT_TO_POB[legacySlot] || null;
    if (!pobSlot) {
      warnings.push(`${label}: unknown legacy item slot "${legacySlot}" preserved in extraSlots.`);
      if (typeof text === "string" && text.trim()) build.equipment.extraSlots.push([legacySlot, text]);
      continue;
    }
    if (typeof text !== "string" || !text.trim()) continue;
    if (text.length > LIMITS.maxItemTextLength) {
      warnings.push(`${label}: item in "${legacySlot}" exceeded ${LIMITS.maxItemTextLength} chars; skipped.`);
      continue;
    }
    const imp = importGear[legacySlot];
    const importedRaw = imp && imp.text === text && typeof imp.raw === "string" ? imp.raw : null;
    build.equipment.slots[pobSlot] = {
      id: `item-${hashString(pobSlot + ":" + text)}`,
      raw: text,
      importedRaw,
      label: null
    };
  }

  for (const pair of Array.isArray(plannerData?.extraSlots) ? plannerData.extraSlots : []) {
    if (Array.isArray(pair) && pair.length >= 2) {
      build.equipment.extraSlots.push([String(pair[0]), String(pair[1])]);
    }
  }

  // Stash
  for (const rawItem of stashList) {
    if (typeof rawItem !== "string" || !rawItem.trim()) continue;
    if (rawItem.length > LIMITS.maxItemTextLength) {
      warnings.push(`${label}: stash item exceeded ${LIMITS.maxItemTextLength} chars; skipped.`);
      continue;
    }
    build.equipment.stash.push({
      id: `stash-${hashString(rawItem)}`,
      raw: rawItem,
      importedRaw: null,
      label: null
    });
  }

  // Passives: map active profile keys for set 1 and set 2 without dropping unknown profile data.
  const paths = plannerData?.paths && typeof plannerData.paths === "object" ? plannerData.paths : {};
  const nodeChoices =
    plannerData?.nodeChoices && typeof plannerData.nodeChoices === "object" ? plannerData.nodeChoices : {};
  const key1 = buildProfileKey(className, ascendancy, 1);
  const key2 = buildProfileKey(className, ascendancy, 2);

  build.passives.activeSet = plannerData?.treeSet === 2 ? 2 : 1;
  build.passives.defaultTravelAttr =
    plannerData?.travel === 2 || plannerData?.travel === 3 ? plannerData.travel : 1;
  build.passives.sets["1"] = {
    nodes: extractNodeIds(paths[key1], warnings, `${label}:set1`),
    choices: extractChoices(nodeChoices[key1], warnings, `${label}:set1`)
  };
  build.passives.sets["2"] = {
    nodes: extractNodeIds(paths[key2], warnings, `${label}:set2`),
    choices: extractChoices(nodeChoices[key2], warnings, `${label}:set2`)
  };

  // Preserve alternate class/ascendancy paths in legacyFallback so zero data is lost.
  const altPaths = {};
  const altChoices = {};
  for (const [k, v] of Object.entries(paths)) {
    if (k !== key1 && k !== key2) altPaths[k] = cloneState(v);
  }
  for (const [k, v] of Object.entries(nodeChoices)) {
    if (k !== key1 && k !== key2) altChoices[k] = cloneState(v);
  }
  if (Object.keys(altPaths).length) build.legacyFallback.altPaths = altPaths;
  if (Object.keys(altChoices).length) build.legacyFallback.altNodeChoices = altChoices;

  // Skills & gem metadata
  const skillLevels =
    plannerData?.skillLevels && typeof plannerData.skillLevels === "object" ? plannerData.skillLevels : {};
  const gemMeta = plannerData?.gemMeta && typeof plannerData.gemMeta === "object" ? plannerData.gemMeta : {};
  const groups = [];

  (skillsData || []).slice(0, LIMITS.maxSkillGroups).forEach((row, index) => {
    if (!Array.isArray(row) || !row.length) return;
    const names = row.filter(n => typeof n === "string" && n.trim());
    if (!names.length) return;
    const legacyId = String(index);
    const meta = gemMeta[legacyId] || gemMeta[`item:${names[0]}`] || null;
    const gems = names.slice(0, LIMITS.maxGemsPerGroup).map((name, gi) => {
      const gm = Array.isArray(meta?.gems) ? meta.gems[gi] : null;
      const lvRaw = gi === 0 ? (gm?.level ?? skillLevels[legacyId] ?? 1) : (gm?.level ?? 1);
      const qRaw = gm?.quality ?? (gi === 0 ? plannerData?.arrows?.[name]?.quality : 0) ?? 0;
      const levelVal = Number.isFinite(Number(lvRaw)) ? Math.max(1, Math.min(40, Math.floor(Number(lvRaw)))) : 1;
      const qVal = Number.isFinite(Number(qRaw))
        ? Math.max(LIMITS.minQuality, Math.min(LIMITS.maxQuality, Math.floor(Number(qRaw))))
        : 0;
      return {
        name,
        level: levelVal,
        quality: qVal,
        enabled: gm?.disabled !== true
      };
    });
    const isItem = Boolean(gemMeta[`item:${names[0]}`]);
    groups.push({
      id: `grp-${index}`,
      enabled: meta?.disabled !== true,
      weaponSet: "active",
      activePartId: null,
      activePartName: null,
      activePartIndex: null,
      source: isItem ? "item" : "gem",
      legacyId: isItem ? `item:${names[0]}` : legacyId,
      gems
    });
  });

  // Granted links that were not already represented in skillsData
  for (const [skillName, supports] of Object.entries(grantedData || {})) {
    if (!Array.isArray(supports)) continue;
    if (groups.some(g => g.gems[0]?.name === skillName)) continue;
    const legacyId = `item:${skillName}`;
    const meta = gemMeta[legacyId] || null;
    const gemNames = [skillName, ...supports.filter(s => typeof s === "string" && s.trim())].slice(0, LIMITS.maxGemsPerGroup);
    groups.push({
      id: `grp-granted-${hashString(skillName)}`,
      enabled: meta?.disabled !== true,
      weaponSet: "active",
      activePartId: null,
      activePartName: null,
      activePartIndex: null,
      source: "item",
      legacyId,
      gems: gemNames.map((name, gi) => {
        const gm = Array.isArray(meta?.gems) ? meta.gems[gi] : null;
        return {
          name,
          level: Number.isFinite(Number(gm?.level ?? skillLevels[legacyId]))
            ? Math.max(1, Math.min(40, Math.floor(Number(gi === 0 ? (gm?.level ?? skillLevels[legacyId]) : (gm?.level ?? 1)))))
            : 1,
          quality: Number.isFinite(Number(gm?.quality)) ? Math.max(0, Math.min(99, Math.floor(Number(gm.quality)))) : 0,
          enabled: gm?.disabled !== true
        };
      })
    });
  }

  build.skills.groups = groups;
  const attackId = typeof plannerData?.attackId === "string" ? plannerData.attackId : null;
  const matchedMain = attackId ? groups.find(g => g.legacyId === attackId) : null;
  build.skills.mainGroupId = matchedMain?.id || groups[0]?.id || null;

  // Notes & legacy fallback state (strictly isolated from PoB2 config!)
  build.config.notes = typeof plannerData?.note === "string" ? plannerData.note.slice(0, LIMITS.maxNoteLength) : "";
  if (plannerData?.params && typeof plannerData.params === "object" && !Array.isArray(plannerData.params)) {
    build.legacyFallback.params = cloneState(plannerData.params);
  }
  if (plannerData?.arrows && typeof plannerData.arrows === "object" && !Array.isArray(plannerData.arrows)) {
    build.legacyFallback.arrows = cloneState(plannerData.arrows);
  }
  if (plannerData?.defense && typeof plannerData.defense === "object" && !Array.isArray(plannerData.defense)) {
    build.legacyFallback.defense = cloneState(plannerData.defense);
  }
  if (typeof options.pobRaw === "string" && options.pobRaw.trim()) {
    build.legacyFallback.pobRaw = options.pobRaw;
  }

  return {
    ok: true,
    build,
    warnings,
    errors,
    sourceFingerprint: fingerprint
  };
}

// Read-only against all legacy keys — NEVER modifies or deletes legacy storage.
export function migrateLegacyStorage(storage, options = {}) {
  const existingBuilds = Array.isArray(options.existingBuilds) ? options.existingBuilds : [];
  const existingFingerprints = new Set(
    existingBuilds.map(b => b?.meta?.sourceFingerprint).filter(Boolean)
  );
  const inspected = inspectLegacyStorage(storage);
  const warnings = [];
  const errors = [];
  const migrated = [];
  let skippedDuplicates = 0;

  function readJson(key) {
    let raw = null;
    try {
      raw = storage?.getItem(key) ?? null;
    } catch (err) {
      warnings.push(`Could not read ${key}: ${err?.message || "read_error"}`);
      return null;
    }
    if (raw === null) return null;
    const res = safeJsonParse(raw);
    if (!res.ok) {
      errors.push(`Corrupted JSON in legacy key "${key}": ${res.error}`);
      return null;
    }
    return res.value;
  }

  const activeChar = readJson(LEGACY_KEYS.character);
  const activeSkills = readJson(LEGACY_KEYS.skills);
  const activeGranted = readJson(LEGACY_KEYS.grantedLinks);
  const activePlanner = readJson(LEGACY_KEYS.planner);
  const stashRaw = readJson(LEGACY_KEYS.stash);
  const stash = Array.isArray(stashRaw) ? stashRaw : [];
  if (stashRaw !== null && !Array.isArray(stashRaw)) {
    warnings.push(`Legacy key "${LEGACY_KEYS.stash}" was not an array; ignored.`);
  }
  let pobRaw = null;
  try {
    pobRaw = storage?.getItem(LEGACY_KEYS.pob) ?? null;
  } catch {}

  let activeBuildId = null;
  const hasActiveData = Boolean(activeChar || activeSkills || activeGranted || activePlanner || stash.length || pobRaw);
  if (hasActiveData) {
    const res = migrateLegacySnapshot([activeChar, activeSkills, activeGranted, activePlanner], {
      label: "active-v1",
      source: "migrated-active-v1",
      stash,
      pobRaw,
      now: options.now,
      gameData: options.gameData
    });
    warnings.push(...res.warnings);
    errors.push(...res.errors);
    if (res.ok && res.build) {
      activeBuildId = res.build.meta.id;
      if (existingFingerprints.has(res.sourceFingerprint)) {
        skippedDuplicates++;
      } else {
        existingFingerprints.add(res.sourceFingerprint);
        migrated.push(res.build);
      }
    }
  }

  const library = readJson(LEGACY_KEYS.library);
  if (library !== null && !Array.isArray(library)) {
    errors.push(`Legacy key "${LEGACY_KEYS.library}" was not an array; skipped.`);
  } else if (Array.isArray(library)) {
    library.forEach((row, index) => {
      const res = migrateLegacySnapshot(row, {
        label: `library[${index}]`,
        source: "migrated-library-v1",
        now: options.now,
        gameData: options.gameData
      });
      warnings.push(...res.warnings);
      errors.push(...res.errors);
      if (res.ok && res.build) {
        if (existingFingerprints.has(res.sourceFingerprint)) {
          skippedDuplicates++;
        } else {
          existingFingerprints.add(res.sourceFingerprint);
          migrated.push(res.build);
        }
      }
    });
  }

  return {
    timestamp: options.now || new Date().toISOString(),
    legacyModified: false,
    legacyKeysInspected: inspected,
    activeBuildId,
    migrated,
    skippedDuplicates,
    warnings,
    errors
  };
}
