// Verified PoB2 Configuration Capability Registry (Phase 05.00)
// Every supported key is verified directly against upstream/src/Modules/ConfigOptions.lua
// at PoB2 commit 2e216b11fc941eb494bbd5ac59c4d72723766a0d.
// Zero fake toggles. Zero PoE1-assumed ranges.

export const CONFIG_CATEGORIES = Object.freeze([
  { id: "general", label: "General", th: "ทั่วไป" },
  { id: "enemy", label: "Enemy", th: "ศัตรู" },
  { id: "charges", label: "Charges", th: "ชาร์จ" },
  { id: "buffs", label: "Buffs", th: "บัฟ" },
  { id: "debuffs", label: "Debuffs", th: "ดีบัฟศัตรู" },
  { id: "combat", label: "Combat", th: "เงื่อนไขการต่อสู้" },
  { id: "diagnostics", label: "Diagnostics", th: "ตรวจสอบ" }
]);

export const CONFIG_REGISTRY = Object.freeze([
  // --- General ---
  {
    id: "resistancePenalty",
    label: "Elemental Resistance Penalty",
    category: "general",
    description: "PoE2 campaign/endgame resistance penalty.",
    type: "select",
    defaultValue: -60,
    options: [
      { value: 0, label: "Act 1 (0%)" },
      { value: -10, label: "Act 2 (-10%)" },
      { value: -20, label: "Act 3 (-20%)" },
      { value: -30, label: "Act 4 (-30%)" },
      { value: -40, label: "Act 5 (-40%)" },
      { value: -50, label: "Act 6 (-50%)" },
      { value: -60, label: "Endgame (-60%)" }
    ],
    pobKey: "resistancePenalty",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:113",
    verificationStatus: "pob2_source_verified"
  },

  // --- Enemy ---
  {
    id: "enemyIsBoss",
    label: "Enemy Type / Boss Tier",
    category: "enemy",
    description: "Selects PoB2 enemy base preset (default: Pinnacle).",
    type: "select",
    defaultValue: "Pinnacle",
    options: [
      { value: "None", label: "Standard Enemy" },
      { value: "Boss", label: "Standard Boss" },
      { value: "Pinnacle", label: "Guardian / Pinnacle Boss" },
      { value: "Uber", label: "Uber Pinnacle Boss" }
    ],
    pobKey: "enemyIsBoss",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:2044",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "enemyLevel",
    label: "Enemy Level",
    category: "enemy",
    description: "Overrides enemy level (PoB2 max 85; Pinnacle min/default 82).",
    type: "number",
    defaultValue: null,
    min: 1,
    max: 85,
    pobKey: "enemyLevel",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:2040",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "enemyFireResist",
    label: "Enemy Fire Resistance (%)",
    category: "enemy",
    description: "Overrides enemy base Fire Resistance.",
    type: "number",
    defaultValue: null,
    min: -200,
    max: 100,
    pobKey: "enemyFireResist",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:2233",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "enemyColdResist",
    label: "Enemy Cold Resistance (%)",
    category: "enemy",
    description: "Overrides enemy base Cold Resistance.",
    type: "number",
    defaultValue: null,
    min: -200,
    max: 100,
    pobKey: "enemyColdResist",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:2230",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "enemyLightningResist",
    label: "Enemy Lightning Resistance (%)",
    category: "enemy",
    description: "Overrides enemy base Lightning Resistance.",
    type: "number",
    defaultValue: null,
    min: -200,
    max: 100,
    pobKey: "enemyLightningResist",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:2227",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "enemyChaosResist",
    label: "Enemy Chaos Resistance (%)",
    category: "enemy",
    description: "Overrides enemy base Chaos Resistance.",
    type: "number",
    defaultValue: null,
    min: -200,
    max: 100,
    pobKey: "enemyChaosResist",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:2236",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "enemyArmour",
    label: "Enemy Base Armour",
    category: "enemy",
    description: "Overrides enemy base Armour.",
    type: "number",
    defaultValue: null,
    min: 0,
    max: 1000000,
    pobKey: "enemyArmour",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:2248",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "enemyEvasion",
    label: "Enemy Base Evasion",
    category: "enemy",
    description: "Overrides enemy base Evasion.",
    type: "number",
    defaultValue: null,
    min: 0,
    max: 1000000,
    pobKey: "enemyEvasion",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:2245",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "enemyPhysicalReduction",
    label: "Enemy Phys. Damage Reduction (%)",
    category: "enemy",
    description: "Overrides enemy Physical Damage Reduction.",
    type: "number",
    defaultValue: null,
    min: 0,
    max: 90,
    pobKey: "enemyPhysicalReduction",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:2224",
    verificationStatus: "pob2_source_verified"
  },

  // --- Charges ---
  {
    id: "usePowerCharges",
    label: "Use Power Charges",
    category: "charges",
    description: "Enables Power Charges in PoB2.",
    type: "boolean",
    defaultValue: false,
    pobKey: "usePowerCharges",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:822",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "overridePowerCharges",
    label: "# Power Charges (override)",
    category: "charges",
    description: "Overrides Power Charge count when Use Power Charges is enabled.",
    type: "number",
    defaultValue: null,
    min: 0,
    max: 20,
    dependsOn: "usePowerCharges",
    pobKey: "overridePowerCharges",
    status: "conditionally_supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:825",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "useFrenzyCharges",
    label: "Use Frenzy Charges",
    category: "charges",
    description: "Enables Frenzy Charges in PoB2.",
    type: "boolean",
    defaultValue: false,
    pobKey: "useFrenzyCharges",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:828",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "overrideFrenzyCharges",
    label: "# Frenzy Charges (override)",
    category: "charges",
    description: "Overrides Frenzy Charge count when Use Frenzy Charges is enabled.",
    type: "number",
    defaultValue: null,
    min: 0,
    max: 20,
    dependsOn: "useFrenzyCharges",
    pobKey: "overrideFrenzyCharges",
    status: "conditionally_supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:831",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "useEnduranceCharges",
    label: "Use Endurance Charges",
    category: "charges",
    description: "Enables Endurance Charges in PoB2.",
    type: "boolean",
    defaultValue: false,
    pobKey: "useEnduranceCharges",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:834",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "overrideEnduranceCharges",
    label: "# Endurance Charges (override)",
    category: "charges",
    description: "Overrides Endurance Charge count when Use Endurance Charges is enabled.",
    type: "number",
    defaultValue: null,
    min: 0,
    max: 20,
    dependsOn: "useEnduranceCharges",
    pobKey: "overrideEnduranceCharges",
    status: "conditionally_supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:837",
    verificationStatus: "pob2_source_verified"
  },

  // --- Buffs ---
  {
    id: "buffOnslaught",
    label: "Onslaught",
    category: "buffs",
    description: "Grants 20% increased Attack, Cast, and Movement Speed.",
    type: "boolean",
    defaultValue: false,
    pobKey: "buffOnslaught",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:938",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "buffArcaneSurge",
    label: "Arcane Surge",
    category: "buffs",
    description: "Grants 15% increased Cast Speed and 20% more Mana Regeneration rate.",
    type: "boolean",
    defaultValue: false,
    pobKey: "buffArcaneSurge",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:941",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "buffUnholyMight",
    label: "Unholy Might",
    category: "buffs",
    description: "Grants 30% of All Damage as extra Chaos Damage.",
    type: "boolean",
    defaultValue: false,
    pobKey: "buffUnholyMight",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:950",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "buffPhasing",
    label: "Phasing",
    category: "buffs",
    description: "Sets Phasing condition active.",
    type: "boolean",
    defaultValue: false,
    pobKey: "buffPhasing",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:962",
    verificationStatus: "pob2_source_verified"
  },

  // --- Debuffs / Enemy Conditions ---
  {
    id: "conditionEnemyShocked",
    label: "Enemy is Shocked",
    category: "debuffs",
    description: "Marks enemy as Shocked (uses default or overridden Shock Effect).",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyShocked",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1914",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionShockEffect",
    label: "Shock Effect (%)",
    category: "debuffs",
    description: "Overrides Shock magnitude when Enemy is Shocked is enabled.",
    type: "number",
    defaultValue: null,
    min: 0,
    max: 100,
    dependsOn: "conditionEnemyShocked",
    pobKey: "conditionShockEffect",
    status: "conditionally_supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1918",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyChilled",
    label: "Enemy is Chilled",
    category: "debuffs",
    description: "Marks enemy as Chilled.",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyChilled",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1870",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyFrozen",
    label: "Enemy is Frozen",
    category: "debuffs",
    description: "Marks enemy as Frozen.",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyFrozen",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1891",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyIgnited",
    label: "Enemy is Ignited",
    category: "debuffs",
    description: "Marks enemy as Ignited (also implies Burning).",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyIgnited",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1850",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyBleeding",
    label: "Enemy is Bleeding",
    category: "debuffs",
    description: "Marks enemy as Bleeding.",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyBleeding",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1769",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyPoisoned",
    label: "Enemy is Poisoned",
    category: "debuffs",
    description: "Marks enemy as Poisoned.",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyPoisoned",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1784",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyMaimed",
    label: "Enemy is Maimed",
    category: "debuffs",
    description: "Applies Maim (-30% Move Speed, -15% reduced Evasion).",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyMaimed",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1814",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyHindered",
    label: "Enemy is Hindered",
    category: "debuffs",
    description: "Marks enemy as Hindered.",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyHindered",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1817",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyBlinded",
    label: "Enemy is Blinded",
    category: "debuffs",
    description: "Applies Blind (-20% less Accuracy & Evasion).",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyBlinded",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1820",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyIntimidated",
    label: "Enemy is Intimidated",
    category: "debuffs",
    description: "Applies Intimidate (10% increased damage taken, 10% reduced damage dealt).",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyIntimidated",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1958",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionEnemyUnnerved",
    label: "Enemy is Unnerved",
    category: "debuffs",
    description: "Applies Unnerve (10% increased Spell Damage taken).",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionEnemyUnnerved",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1967",
    verificationStatus: "pob2_source_verified"
  },

  // --- Player Combat Conditions ---
  {
    id: "conditionFullLife",
    label: "Always on Full Life",
    category: "combat",
    description: "Sets FullLife condition active (conflicts with Low Life).",
    type: "boolean",
    defaultValue: false,
    conflictsWith: ["conditionLowLife"],
    pobKey: "conditionFullLife",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:139",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionLowLife",
    label: "Always on Low Life",
    category: "combat",
    description: "Sets LowLife condition active (conflicts with Full Life).",
    type: "boolean",
    defaultValue: false,
    conflictsWith: ["conditionFullLife"],
    pobKey: "conditionLowLife",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:142",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionHitRecently",
    label: "Hit Recently",
    category: "combat",
    description: "Sets HitRecently condition.",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionHitRecently",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1175",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionCritRecently",
    label: "Crit Recently",
    category: "combat",
    description: "Sets CritRecently (also implies SkillCritRecently).",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionCritRecently",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1190",
    verificationStatus: "pob2_source_verified"
  },
  {
    id: "conditionBeenHitRecently",
    label: "Been Hit Recently",
    category: "combat",
    description: "Sets BeenHitRecently condition.",
    type: "boolean",
    defaultValue: false,
    pobKey: "conditionBeenHitRecently",
    status: "supported",
    sourceRef: "upstream/src/Modules/ConfigOptions.lua:1349",
    verificationStatus: "pob2_source_verified"
  }
]);

export const CONFIG_BY_ID = new Map(CONFIG_REGISTRY.map(entry => [entry.id, entry]));

// Preset profiles use ONLY verified PoB2 enemyIsBoss enums (zero invented resist/armour guesses!).
export const CONFIG_PROFILES = Object.freeze({
  default: { id: "default", name: "Default (PoB2)", patch: {} },
  mapping: { id: "mapping", name: "Mapping (Standard Enemy)", patch: { enemyType: "None" } },
  bossing: { id: "bossing", name: "Bossing (Standard Boss)", patch: { enemyType: "Boss" } },
  pinnacle: { id: "pinnacle", name: "Pinnacle Boss", patch: { enemyType: "Pinnacle" } },
  uber: { id: "uber", name: "Uber Pinnacle", patch: { enemyType: "Uber" } }
});

// Translate BuildState v2 config section -> explicit PoB2 config table + validation warnings.
export function buildEngineConfig(config = {}) {
  const requested = {};
  const warnings = [];
  const unsupported = [];

  if (config.enemyLevel != null) requested.enemyLevel = config.enemyLevel;
  if (config.enemyType != null) requested.enemyIsBoss = config.enemyType;
  if (config.enemyResist?.fire != null) requested.enemyFireResist = config.enemyResist.fire;
  if (config.enemyResist?.cold != null) requested.enemyColdResist = config.enemyResist.cold;
  if (config.enemyResist?.lightning != null) requested.enemyLightningResist = config.enemyResist.lightning;
  if (config.enemyResist?.chaos != null) requested.enemyChaosResist = config.enemyResist.chaos;
  if (config.enemyArmour != null) requested.enemyArmour = config.enemyArmour;

  if (config.charges?.power > 0) {
    requested.usePowerCharges = true;
    requested.overridePowerCharges = config.charges.power;
  }
  if (config.charges?.frenzy > 0) {
    requested.useFrenzyCharges = true;
    requested.overrideFrenzyCharges = config.charges.frenzy;
  }
  if (config.charges?.endurance > 0) {
    requested.useEnduranceCharges = true;
    requested.overrideEnduranceCharges = config.charges.endurance;
  }

  for (const [k, v] of Object.entries(config.conditions || {})) {
    if (v === null || v === undefined || v === false) continue;
    requested[k] = v;
  }

  const applied = {};
  const ignored = {};

  for (const [k, v] of Object.entries(requested)) {
    const def = CONFIG_BY_ID.get(k);
    if (!def || def.status === "unsupported") {
      unsupported.push(k);
      warnings.push(`Unsupported PoB2 config key: ${k}`);
      continue;
    }
    if (def.dependsOn && !requested[def.dependsOn]) {
      ignored[k] = v;
      warnings.push(`Config "${k}" ignored because dependency "${def.dependsOn}" is disabled.`);
      continue;
    }
    if (def.type === "number") {
      const n = Number(v);
      if (!Number.isFinite(n) || (def.min != null && n < def.min) || (def.max != null && n > def.max)) {
        ignored[k] = v;
        warnings.push(`Config "${k}" value ${String(v)} out of range [${def.min}, ${def.max}].`);
        continue;
      }
      applied[def.pobKey] = n;
    } else if (def.type === "select") {
      if (!def.options.some(o => o.value === v)) {
        ignored[k] = v;
        warnings.push(`Config "${k}" invalid option: ${String(v)}.`);
        continue;
      }
      applied[def.pobKey] = v;
    } else if (def.type === "boolean") {
      if (v) applied[def.pobKey] = true;
    }
  }

  // Conflict checks
  for (const def of CONFIG_REGISTRY) {
    if (!applied[def.pobKey] || !def.conflictsWith) continue;
    for (const conflictKey of def.conflictsWith) {
      if (applied[conflictKey]) {
        warnings.push(`Conflicting conditions enabled: "${def.id}" and "${conflictKey}".`);
      }
    }
  }

  return { requested, applied, ignored, unsupported, warnings };
}

export function diffConfigs(cfgA = {}, cfgB = {}) {
  const a = buildEngineConfig(cfgA).applied;
  const b = buildEngineConfig(cfgB).applied;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const diffs = [];
  for (const k of [...keys].sort()) {
    if (a[k] !== b[k]) diffs.push({ key: k, baseline: a[k] ?? null, candidate: b[k] ?? null });
  }
  return diffs;
}
