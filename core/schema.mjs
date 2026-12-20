import {
  SCHEMA_VERSION,
  SLOT_NAMES,
  LIMITS,
  DEFAULT_PROVENANCE
} from "./constants.mjs";

const SLOT_SET = new Set(SLOT_NAMES);

export function cloneState(value) {
  if (typeof globalThis.structuredClone === "function") {
    return globalThis.structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

export function stableId(prefix = "build") {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function createEmptySlots() {
  const slots = {};
  for (const name of SLOT_NAMES) slots[name] = null;
  return slots;
}

export function createProvenance(overrides = {}) {
  return {
    ...DEFAULT_PROVENANCE,
    ...(overrides && typeof overrides === "object" ? overrides : {}),
    schemaVersion: SCHEMA_VERSION
  };
}

export function createEmptyBuild(options = {}) {
  const now = options.now || new Date().toISOString();
  const id = typeof options.id === "string" && options.id ? options.id : stableId("build");
  const build = {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      id,
      name: typeof options.name === "string" ? options.name.slice(0, LIMITS.maxNameLength) : "",
      createdAt: options.createdAt || now,
      updatedAt: now,
      source: options.source || "manual",
      sourceFingerprint: options.sourceFingerprint || null
    },
    gameData: createProvenance(options.gameData),
    character: {
      name: "",
      className: "",
      ascendancy: "",
      level: 1,
      autoLevel: false,
      extraPassivePoints: 0,
      attributes: {
        strength: null,
        dexterity: null,
        intelligence: null
      }
    },
    passives: {
      activeSet: 1,
      defaultTravelAttr: 1,
      sets: {
        "1": { nodes: [], choices: {} },
        "2": { nodes: [], choices: {} }
      }
    },
    equipment: {
      activeWeaponSet: 1,
      slots: createEmptySlots(),
      stash: [],
      extraSlots: []
    },
    skills: {
      mainGroupId: null,
      groups: []
    },
    config: {
      enemyLevel: null,
      enemyType: null,
      enemyResist: {
        fire: null,
        cold: null,
        lightning: null,
        chaos: null
      },
      enemyArmour: null,
      charges: {
        power: 0,
        frenzy: 0,
        endurance: 0
      },
      conditions: {},
      notes: ""
    },
    legacyFallback: {
      params: {},
      arrows: {},
      defense: {}
    },
    ui: {
      lastWorkspace: "overview"
    }
  };
  return options.patch ? normalizeBuild({ ...build, ...options.patch }) : build;
}

function finiteOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

function normalizeItem(entry) {
  if (!entry) return null;
  if (typeof entry === "string") {
    const raw = entry.trim();
    if (!raw) return null;
    return { id: stableId("item"), raw, importedRaw: null, label: null };
  }
  if (typeof entry === "object" && typeof entry.raw === "string" && entry.raw.trim()) {
    return {
      id: typeof entry.id === "string" && entry.id ? entry.id : stableId("item"),
      raw: entry.raw,
      importedRaw: typeof entry.importedRaw === "string" ? entry.importedRaw : null,
      label: typeof entry.label === "string" ? entry.label.slice(0, LIMITS.maxNameLength) : null
    };
  }
  return null;
}

function normalizePassiveSet(rawSet) {
  const nodes = [];
  const seen = new Set();
  for (const id of Array.isArray(rawSet?.nodes) ? rawSet.nodes : []) {
    const num = Number(id);
    if (Number.isInteger(num) && num >= 0 && !seen.has(num)) {
      seen.add(num);
      nodes.push(num);
    }
  }
  const choices = {};
  if (rawSet?.choices && typeof rawSet.choices === "object" && !Array.isArray(rawSet.choices)) {
    for (const [k, v] of Object.entries(rawSet.choices)) {
      const id = Number(k);
      const val = Number(v);
      if (Number.isInteger(id) && Number.isInteger(val) && val >= 1) {
        choices[String(id)] = val;
      }
    }
  }
  return { nodes, choices };
}

function normalizeGem(gem) {
  if (typeof gem === "string") {
    const name = gem.trim();
    if (!name) return null;
    return { name, level: 1, quality: 0, enabled: true };
  }
  if (!gem || typeof gem !== "object") return null;
  const name = typeof gem.name === "string" ? gem.name.trim() : "";
  if (!name) return null;
  return {
    name,
    level: clampInt(gem.level, 1, 40, 1),
    quality: clampInt(gem.quality, LIMITS.minQuality, LIMITS.maxQuality, 0),
    enabled: gem.enabled !== false
  };
}

function normalizeSkillGroup(group, index) {
  if (!group || typeof group !== "object") return null;
  const gems = (Array.isArray(group.gems) ? group.gems : [])
    .map(normalizeGem)
    .filter(Boolean)
    .slice(0, LIMITS.maxGemsPerGroup);
  if (!gems.length) return null;
  return {
    id: typeof group.id === "string" && group.id ? group.id : `grp-${index}`,
    enabled: group.enabled !== false,
    weaponSet: group.weaponSet === 1 || group.weaponSet === 2 ? group.weaponSet : "active",
    activePartId: typeof group.activePartId === "string" ? group.activePartId : null,
    activePartName: typeof group.activePartName === "string" ? group.activePartName : null,
    activePartIndex:
      typeof group.activePartIndex === "number" && Number.isInteger(group.activePartIndex) && group.activePartIndex >= 1
        ? group.activePartIndex
        : null,
    source: group.source === "item" || group.source === "passive" ? group.source : "gem",
    legacyId: typeof group.legacyId === "string" ? group.legacyId : null,
    gems
  };
}

export function normalizeBuild(raw) {
  const base = createEmptyBuild({
    id: raw?.meta?.id,
    name: raw?.meta?.name,
    createdAt: raw?.meta?.createdAt,
    now: raw?.meta?.updatedAt,
    source: raw?.meta?.source,
    sourceFingerprint: raw?.meta?.sourceFingerprint,
    gameData: raw?.gameData
  });
  if (!raw || typeof raw !== "object") return base;

  if (raw.character && typeof raw.character === "object") {
    const c = raw.character;
    base.character.name = typeof c.name === "string" ? c.name.slice(0, LIMITS.maxNameLength) : "";
    base.character.className = typeof c.className === "string" ? c.className.slice(0, LIMITS.maxNameLength) : "";
    base.character.ascendancy = typeof c.ascendancy === "string" ? c.ascendancy.slice(0, LIMITS.maxNameLength) : "";
    base.character.level = clampInt(c.level, LIMITS.minLevel, LIMITS.maxLevel, 1);
    base.character.autoLevel = Boolean(c.autoLevel);
    base.character.extraPassivePoints = clampInt(c.extraPassivePoints, 0, 200, 0);
    if (c.attributes && typeof c.attributes === "object") {
      base.character.attributes = {
        strength: finiteOrNull(c.attributes.strength),
        dexterity: finiteOrNull(c.attributes.dexterity),
        intelligence: finiteOrNull(c.attributes.intelligence)
      };
    }
  }

  if (raw.passives && typeof raw.passives === "object") {
    base.passives.activeSet = raw.passives.activeSet === 2 ? 2 : 1;
    base.passives.defaultTravelAttr = clampInt(raw.passives.defaultTravelAttr, 1, 3, 1);
    base.passives.sets["1"] = normalizePassiveSet(raw.passives.sets?.["1"]);
    base.passives.sets["2"] = normalizePassiveSet(raw.passives.sets?.["2"]);
  }

  if (raw.equipment && typeof raw.equipment === "object") {
    base.equipment.activeWeaponSet = raw.equipment.activeWeaponSet === 2 ? 2 : 1;
    const rawSlots = raw.equipment.slots && typeof raw.equipment.slots === "object" ? raw.equipment.slots : {};
    for (const slot of SLOT_NAMES) {
      base.equipment.slots[slot] = normalizeItem(rawSlots[slot]);
    }
    if (Array.isArray(raw.equipment.stash)) {
      base.equipment.stash = raw.equipment.stash.map(normalizeItem).filter(Boolean);
    }
    if (Array.isArray(raw.equipment.extraSlots)) {
      base.equipment.extraSlots = raw.equipment.extraSlots
        .filter(pair => Array.isArray(pair) && pair.length >= 2)
        .map(([label, text]) => [String(label), String(text)]);
    }
  }

  if (raw.skills && typeof raw.skills === "object") {
    const groups = (Array.isArray(raw.skills.groups) ? raw.skills.groups : [])
      .map((g, i) => normalizeSkillGroup(g, i))
      .filter(Boolean)
      .slice(0, LIMITS.maxSkillGroups);
    base.skills.groups = groups;
    base.skills.mainGroupId =
      typeof raw.skills.mainGroupId === "string" && groups.some(g => g.id === raw.skills.mainGroupId)
        ? raw.skills.mainGroupId
        : groups[0]?.id || null;
  }

  if (raw.config && typeof raw.config === "object") {
    const cfg = raw.config;
    base.config.enemyLevel = cfg.enemyLevel == null ? null : clampInt(cfg.enemyLevel, 1, 100, null);
    base.config.enemyType = typeof cfg.enemyType === "string" && cfg.enemyType ? cfg.enemyType : null;
    if (cfg.enemyResist && typeof cfg.enemyResist === "object") {
      for (const k of ["fire", "cold", "lightning", "chaos"]) {
        base.config.enemyResist[k] = finiteOrNull(cfg.enemyResist[k]);
      }
    }
    base.config.enemyArmour = finiteOrNull(cfg.enemyArmour);
    if (cfg.charges && typeof cfg.charges === "object") {
      for (const k of ["power", "frenzy", "endurance"]) {
        base.config.charges[k] = clampInt(cfg.charges[k], 0, 20, 0);
      }
    }
    if (cfg.conditions && typeof cfg.conditions === "object" && !Array.isArray(cfg.conditions)) {
      const next = {};
      for (const [k, v] of Object.entries(cfg.conditions)) {
        if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") next[k] = v;
      }
      base.config.conditions = next;
    }
    base.config.notes = typeof cfg.notes === "string" ? cfg.notes.slice(0, LIMITS.maxNoteLength) : "";
  }

  if (raw.legacyFallback && typeof raw.legacyFallback === "object") {
    for (const k of ["params", "arrows", "defense"]) {
      if (raw.legacyFallback[k] && typeof raw.legacyFallback[k] === "object" && !Array.isArray(raw.legacyFallback[k])) {
        base.legacyFallback[k] = cloneState(raw.legacyFallback[k]);
      }
    }
  }

  if (raw.ui && typeof raw.ui === "object" && typeof raw.ui.lastWorkspace === "string") {
    base.ui.lastWorkspace = raw.ui.lastWorkspace;
  }

  return base;
}

export function validateBuild(state, options = {}) {
  const errors = [];
  const warnings = [];

  if (!state || typeof state !== "object" || Array.isArray(state)) {
    return { valid: false, errors: ["Build state must be an object."], warnings };
  }
  if (state.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion: ${String(state.schemaVersion)} (expected ${SCHEMA_VERSION}).`);
  }
  if (!state.meta?.id || typeof state.meta.id !== "string") {
    errors.push("Missing meta.id.");
  }

  const ch = state.character;
  if (!ch || typeof ch !== "object") {
    errors.push("Missing character section.");
  } else {
    if (!Number.isInteger(ch.level) || ch.level < LIMITS.minLevel || ch.level > LIMITS.maxLevel) {
      errors.push(`character.level out of range [${LIMITS.minLevel}, ${LIMITS.maxLevel}]: ${ch.level}`);
    }
    if (options.classes && ch.className) {
      const cls = options.classes.find(c => c[0] === ch.className);
      if (!cls) {
        warnings.push(`Unknown className against current game data: ${ch.className}`);
      } else if (ch.ascendancy && !cls[1].includes(ch.ascendancy)) {
        warnings.push(`Ascendancy "${ch.ascendancy}" does not belong to class "${ch.className}".`);
      }
    }
  }

  const passives = state.passives;
  if (!passives || typeof passives !== "object") {
    errors.push("Missing passives section.");
  } else {
    if (passives.activeSet !== 1 && passives.activeSet !== 2) {
      errors.push(`Invalid passives.activeSet: ${passives.activeSet}`);
    }
    for (const setId of ["1", "2"]) {
      const set = passives.sets?.[setId];
      if (!set || !Array.isArray(set.nodes)) {
        errors.push(`Invalid passives.sets["${setId}"].`);
        continue;
      }
      const seen = new Set();
      for (const id of set.nodes) {
        if (!Number.isInteger(id) || id < 0) errors.push(`Invalid passive node ID in set ${setId}: ${id}`);
        if (seen.has(id)) warnings.push(`Duplicate passive node ID in set ${setId}: ${id}`);
        seen.add(id);
        if (options.nodes && !options.nodes.has(id)) {
          warnings.push(`Passive node ${id} in set ${setId} is missing from loaded tree data.`);
        }
      }
      if (set.choices && typeof set.choices === "object") {
        for (const [k, v] of Object.entries(set.choices)) {
          if (!/^\d+$/.test(k) || !Number.isInteger(v) || v < 1) {
            errors.push(`Invalid passive choice entry in set ${setId}: ${k}=${v}`);
          }
        }
      }
    }
  }

  const eq = state.equipment;
  if (!eq || typeof eq !== "object" || !eq.slots || typeof eq.slots !== "object") {
    errors.push("Missing equipment.slots section.");
  } else {
    if (eq.activeWeaponSet !== 1 && eq.activeWeaponSet !== 2) {
      errors.push(`Invalid equipment.activeWeaponSet: ${eq.activeWeaponSet}`);
    }
    for (const [slot, item] of Object.entries(eq.slots)) {
      if (!SLOT_SET.has(slot)) {
        errors.push(`Unknown equipment slot: ${slot}`);
        continue;
      }
      if (item === null) continue;
      if (typeof item !== "object" || typeof item.raw !== "string" || !item.raw.trim()) {
        errors.push(`Invalid item object in slot "${slot}".`);
      } else if (item.raw.length > LIMITS.maxItemTextLength) {
        errors.push(`Item in slot "${slot}" exceeds max length (${LIMITS.maxItemTextLength}).`);
      }
    }
  }

  const sk = state.skills;
  if (!sk || typeof sk !== "object" || !Array.isArray(sk.groups)) {
    errors.push("Missing skills.groups array.");
  } else {
    if (sk.groups.length > LIMITS.maxSkillGroups) {
      errors.push(`Too many skill groups: ${sk.groups.length} > ${LIMITS.maxSkillGroups}`);
    }
    const ids = new Set();
    for (const g of sk.groups) {
      if (!g?.id || ids.has(g.id)) errors.push(`Missing or duplicate skill group id: ${g?.id}`);
      ids.add(g?.id);
      if (!Array.isArray(g?.gems) || !g.gems.length) {
        errors.push(`Skill group "${g?.id}" must have at least one gem.`);
        continue;
      }
      for (const gem of g.gems) {
        if (!gem?.name || typeof gem.name !== "string") errors.push(`Invalid gem name in group "${g.id}".`);
        if (!Number.isInteger(gem?.level) || gem.level < 1 || gem.level > 40) {
          errors.push(`Invalid gem level in group "${g.id}": ${gem?.level}`);
        }
        if (!Number.isInteger(gem?.quality) || gem.quality < LIMITS.minQuality || gem.quality > LIMITS.maxQuality) {
          errors.push(`Invalid gem quality in group "${g.id}": ${gem?.quality}`);
        }
      }
    }
    if (sk.mainGroupId !== null && !ids.has(sk.mainGroupId)) {
      warnings.push(`skills.mainGroupId "${sk.mainGroupId}" does not reference an existing group.`);
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function serializeBuild(state) {
  const report = validateBuild(state);
  if (!report.valid) {
    throw new Error(`Cannot serialize invalid build: ${report.errors.join("; ")}`);
  }
  return JSON.stringify(state);
}

export function deserializeBuild(json, options = {}) {
  if (typeof json !== "string" || !json.trim()) {
    throw new Error("Build JSON must be a non-empty string.");
  }
  const parsed = JSON.parse(json);
  const report = validateBuild(parsed, options);
  if (!report.valid) {
    throw new Error(`Invalid build state: ${report.errors.join("; ")}`);
  }
  return { state: cloneState(parsed), warnings: report.warnings };
}

// Derived warnings selector — never persisted as authoritative state.
export function deriveBuildWarnings(state, context = {}) {
  const warnings = [];
  const validation = validateBuild(state, context);
  for (const message of validation.errors) {
    warnings.push({ code: "SCHEMA_ERROR", severity: "error", source: "validation", message });
  }
  for (const message of validation.warnings) {
    warnings.push({ code: "SCHEMA_WARNING", severity: "warning", source: "validation", message });
  }

  const activeSetId = String(state?.passives?.activeSet === 2 ? 2 : 1);
  const activePassives = state?.passives?.sets?.[activeSetId];
  if (activePassives && context.nodeMetaById) {
    for (const id of activePassives.nodes) {
      const choice = activePassives.choices?.[String(id)];
      if (choice == null) continue;
      const meta = context.nodeMetaById.get(id);
      if (meta && !meta.isAttributeTravel && meta.hasNumericChoices) {
        warnings.push({
          code: "UNSUPPORTED_NODE_CHOICE",
          severity: "warning",
          source: "passives",
          nodeId: id,
          message: `Non-attribute choice node "${meta.name}" (#${id}, option ${choice}) is not yet forwarded to PoB2.`
        });
      }
    }
  }

  if (state?.gameData?.treeCommit == null && state?.gameData?.treeSeedDriftNodes > 0) {
    warnings.push({
      code: "TREE_SEED_DRIFT",
      severity: "info",
      source: "provenance",
      message: `Embedded passive tree seed (${state.gameData.treeSeedNodeCount} nodes) differs from observed live TreeData (${state.gameData.treeLiveNodeCountObserved} nodes) by ${state.gameData.treeSeedDriftNodes} nodes; commit SHA is unpinned in seed.`
    });
  }

  const calc = context.calcResult;
  if (calc) {
    const supports = calc.diagnostics?.supports || calc.supports || [];
    for (const s of supports) {
      if (!s.compatible) {
        warnings.push({
          code: "INCOMPATIBLE_SUPPORT",
          severity: "warning",
          source: "skills",
          message: `Support gem "${s.name}" is incompatible with the active skill.`
        });
      }
    }
    const unparsed = calc.diagnostics?.unparsedItems || calc.unparsedItems || [];
    for (const item of unparsed) {
      for (const line of item.lines || []) {
        warnings.push({
          code: "UNPARSED_ITEM_MOD",
          severity: "warning",
          source: "equipment",
          slot: item.slot,
          message: `${item.name} (${item.slot}): unparsed line "${line.line}"`
        });
      }
    }
  }

  return warnings;
}
