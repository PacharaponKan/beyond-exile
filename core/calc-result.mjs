import { DEFAULT_PROVENANCE } from "./constants.mjs";

export const CALC_RESULT_SCHEMA_VERSION = 1;

export const PROVENANCE = Object.freeze({
  IN_GAME_VERIFIED: "in_game_verified",
  POB2_CALCULATED: "pob2_calculated",
  ESTIMATED: "estimated",
  PARTIAL: "partial",
  UNSUPPORTED: "unsupported",
  UNKNOWN: "unknown"
});

const numOrNull = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
// dkjson encodes empty Lua tables {} as JSON arrays []; normalize explicitly at the adapter boundary.
const plainObj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

export function buildCalculationResultV1(rawBridge, context = {}) {
  const data = typeof rawBridge === "string" ? JSON.parse(rawBridge) : rawBridge;
  const valid =
    data?.defence?.max?.length === 5 &&
    data?.defence?.resist?.length === 4 &&
    [data.dps, data.dot, data.total].every(v => typeof v === "number" && Number.isFinite(v) && v >= 0) &&
    Array.isArray(data.hits) &&
    Array.isArray(data.dots);

  if (!valid) {
    return {
      schemaVersion: CALC_RESULT_SCHEMA_VERSION,
      valid: false,
      status: PROVENANCE.UNSUPPORTED,
      metadata: {
        requestId: context.requestId || null,
        requestKey: context.requestKey || null,
        buildRevision: context.buildRevision ?? null,
        engineVersion: DEFAULT_PROVENANCE.engineVersion,
        gameDataVersion: context.state?.gameData?.baseDataVersion || DEFAULT_PROVENANCE.baseDataVersion,
        activeWeaponSet: context.state?.equipment?.activeWeaponSet === 2 ? 2 : 1,
        selectedSkill: null,
        selectedSkillPart: null,
        enemyContext: null,
        status: "invalid_output",
        durationMs: numOrNull(context.durationMs),
        computedAt: new Date().toISOString()
      },
      diagnostics: {
        supports: [],
        incompatibleSupports: [],
        unparsedItems: [],
        unsupportedNodeChoices: context.unsupportedNodeChoices || [],
        missingBreakdowns: ["PoB2 engine returned an invalid or empty payload."]
      }
    };
  }

  const supports = Array.isArray(data.supports) ? data.supports : [];
  const incompatibleSupports = supports.filter(s => !s.compatible);
  const unparsedItems = Array.isArray(data.unparsedItems) ? data.unparsedItems : [];
  const unsupportedNodeChoices = Array.isArray(context.unsupportedNodeChoices) ? context.unsupportedNodeChoices : [];
  const excludedItems = Array.isArray(data.excludedItems) ? data.excludedItems : [];
  const hasCompletenessIssue = excludedItems.length > 0 ||
    incompatibleSupports.length > 0 || unparsedItems.length > 0 || unsupportedNodeChoices.length > 0;
  const baseProv = hasCompletenessIssue ? PROVENANCE.PARTIAL : PROVENANCE.POB2_CALCULATED;

  const d = data.defence;
  const mainGroup = (context.state?.skills?.groups || []).find(g => g.id === context.state?.skills?.mainGroupId) || null;
  const modifierSources = Array.isArray(data.modifierSources) ? data.modifierSources : [];
  const missingBreakdowns = [];
  if (!modifierSources.length) missingBreakdowns.push("modifier_sources_unavailable");
  if (!data.weaponMeta) missingBreakdowns.push("weapon_meta_unavailable");

  const showAverage = Boolean(data.showAverage);
  const rawCombined = numOrNull(data.rawCombined);
  const total = numOrNull(data.total);

  return {
    schemaVersion: CALC_RESULT_SCHEMA_VERSION,
    valid: true,
    // Keep top-level status compatible with Phase 02/03 consumers!
    status: PROVENANCE.POB2_CALCULATED,
    completeness: hasCompletenessIssue ? PROVENANCE.PARTIAL : PROVENANCE.POB2_CALCULATED,
    metadata: {
      requestId: context.requestId || null,
      requestKey: context.requestKey || null,
      buildRevision: context.buildRevision ?? null,
      engineVersion: data.engine?.name || DEFAULT_PROVENANCE.engineVersion,
      gameDataVersion: context.state?.gameData?.baseDataVersion || DEFAULT_PROVENANCE.baseDataVersion,
      pobCommit: context.state?.gameData?.pobCommit || DEFAULT_PROVENANCE.pobCommit,
      activeWeaponSet: context.state?.equipment?.activeWeaponSet === 2 ? 2 : 1,
      selectedSkill: mainGroup?.gems?.[0]?.name || context.skillName || null,
      selectedSkillPart: data.part || null,
      effectiveSkillLevel: numOrNull(data.level),
      isSpell: Boolean(data.spell),
      enemyContext: {
        level: numOrNull(data.enemyLevel),
        armour: numOrNull(data.enemyArmour),
        resists: data.enemyResists || {
          Fire: null,
          Cold: null,
          Lightning: null,
          Chaos: null
        }
      },
      appliedConfig: plainObj(data.appliedConfig),
      ignoredConfig: plainObj(data.ignoredConfig),
      unsupportedConfig: Array.isArray(data.unsupportedConfig) ? data.unsupportedConfig : [],
      configWarnings: Array.isArray(data.configWarnings) ? data.configWarnings : [],
      status: "ready",
      durationMs: numOrNull(context.durationMs),
      computedAt: new Date().toISOString()
    },
    provenance: {
      weaponDps: data.weaponParts ? (unparsedItems.length ? PROVENANCE.PARTIAL : PROVENANCE.POB2_CALCULATED) : PROVENANCE.UNKNOWN,
      skillDps: baseProv,
      damagePerUse: showAverage ? baseProv : PROVENANCE.UNSUPPORTED,
      projectedDps: showAverage ? PROVENANCE.ESTIMATED : PROVENANCE.UNSUPPORTED,
      combinedDps: baseProv,
      averageDamage: data.avg != null ? baseProv : PROVENANCE.UNKNOWN,
      crit: data.crit != null ? baseProv : PROVENANCE.UNKNOWN,
      hitChance: data.chance != null ? baseProv : PROVENANCE.UNKNOWN,
      defense: baseProv,
      resources: baseProv
    },
    character: {
      level: numOrNull(context.state?.character?.level),
      strength: numOrNull(d.strength),
      dexterity: numOrNull(d.dex),
      intelligence: numOrNull(d.int)
    },
    offense: {
      weaponDps: data.weaponParts || null,
      weaponMeta: data.weaponMeta || null,
      skillDps: numOrNull(data.dps),
      dotDps: numOrNull(data.dot),
      damagePerUse: showAverage ? rawCombined : null,
      projectedDps: showAverage ? total : null,
      combinedDps: showAverage ? null : total,
      rawCombined,
      total,
      totalBasis: data.totalBasis || (showAverage ? "projected_rate" : "combined_dps"),
      showAverage,
      averageDamage: numOrNull(data.avg),
      attackOrCastRate: numOrNull(data.rate),
      hitChance: numOrNull(data.chance),
      baseCritChance: numOrNull(data.base),
      effectiveCritChance: numOrNull(data.crit),
      critMultiplier: numOrNull(data.multi),
      duration: numOrNull(data.duration),
      hits: data.hits,
      dots: data.dots,
      conversion: Array.isArray(data.conversion) ? data.conversion : [],
      skillMeta: data.skillMeta || null
    },
    defense: {
      life: numOrNull(d.life),
      lifeInc: numOrNull(d.lifeInc),
      energyShield: numOrNull(d.es),
      armour: numOrNull(d.arm),
      evasion: numOrNull(d.eva),
      evadeChance: numOrNull(d.evade),
      blockChance: numOrNull(d.block),
      physicalDamageReduction: numOrNull(d.dr),
      accuracy: numOrNull(d.accuracy),
      movementSpeedMod: numOrNull(d.move),
      presenceRadius: numOrNull(d.presence),
      chaosInoculation: Boolean(d.ci),
      totalEhp: numOrNull(d.ehp),
      resistances: {
        Fire: d.resist[0] === false ? null : numOrNull(d.resist[0]),
        Cold: d.resist[1] === false ? null : numOrNull(d.resist[1]),
        Lightning: d.resist[2] === false ? null : numOrNull(d.resist[2]),
        Chaos: d.resist[3] === false ? null : numOrNull(d.resist[3])
      },
      maxHitTaken: {
        Physical: d.max[0] === false ? null : numOrNull(d.max[0]),
        Fire: d.max[1] === false ? null : numOrNull(d.max[1]),
        Cold: d.max[2] === false ? null : numOrNull(d.max[2]),
        Lightning: d.max[3] === false ? null : numOrNull(d.max[3]),
        Chaos: d.max[4] === false ? null : numOrNull(d.max[4])
      }
    },
    resources: {
      mana: numOrNull(d.mana),
      manaCost: numOrNull(data.mana),
      manaPerSecond: numOrNull(data.manaRate),
      manaRegen: numOrNull(d.regen),
      lifeRegen: numOrNull(d.lifeRegen),
      esRegen: numOrNull(d.esRegen),
      spirit: numOrNull(d.spirit),
      spiritReserved: numOrNull(d.reserved),
      spiritUnreserved: numOrNull(d.free)
    },
    breakdown: {
      modifierSources,
      enemyResists: data.enemyResists || null,
      enemyArmour: numOrNull(data.enemyArmour),
      hasModifierSources: modifierSources.length > 0
    },
    diagnostics: {
      supports,
      incompatibleSupports,
      unparsedItems, excludedItems,
      unsupportedNodeChoices,
      missingBreakdowns
    }
  };
}

const METRIC_MOD_FILTER = Object.freeze({
  weaponDps: ["PhysicalDamage", "FireDamage", "ColdDamage", "LightningDamage", "ChaosDamage", "ElementalDamage", "Damage", "Speed"],
  skillDps: ["Damage", "PhysicalDamage", "ElementalDamage", "FireDamage", "ColdDamage", "LightningDamage", "ChaosDamage", "Speed"],
  damagePerUse: ["Damage", "PhysicalDamage", "ElementalDamage", "FireDamage", "ColdDamage", "LightningDamage", "ChaosDamage"],
  projectedDps: ["Damage", "Speed", "CritChance", "CritMultiplier"],
  combinedDps: ["Damage", "Speed", "CritChance", "CritMultiplier"],
  crit: ["CritChance", "CritMultiplier"],
  life: ["Life", "Str"],
  ehp: ["Life", "EnergyShield", "Armour", "Evasion", "FireResist", "ColdResist", "LightningResist", "ChaosResist"],
  resistances: ["FireResist", "ColdResist", "LightningResist", "ChaosResist"],
  spirit: ["Spirit"],
  mana: ["Mana"]
});

export function buildInspectorModel(calcV1, metricId = "skillDps") {
  if (!calcV1 || !calcV1.valid) {
    return {
      metricId,
      available: false,
      provenance: PROVENANCE.UNSUPPORTED,
      title: metricId,
      value: null,
      unit: "",
      steps: [],
      sources: [],
      notices: ["No valid PoB2 calculation result is currently available."]
    };
  }

  const o = calcV1.offense;
  const def = calcV1.defense;
  const res = calcV1.resources;
  const steps = [];
  const notices = [];
  let title = metricId;
  let value = null;
  let unit = "";
  let provenance = calcV1.provenance[metricId] || calcV1.completeness || PROVENANCE.POB2_CALCULATED;

  const fmt = v => (v == null ? "—" : Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 }));

  if (metricId === "weaponDps") {
    title = "Weapon DPS (Main Hand)";
    const hasWeapon = Boolean(o.weaponMeta) || (o.weaponDps?.total || 0) > 0;
    value = hasWeapon ? (o.weaponDps?.total ?? null) : null;
    unit = "DPS";
    if (!hasWeapon) {
      notices.push("No weapon data reported by PoB2 for Main Hand.");
      provenance = PROVENANCE.UNKNOWN;
    } else {
      if (o.weaponMeta) {
        if (o.weaponMeta.physMax > 0) steps.push({ label: "Physical Damage Range", value: `${fmt(o.weaponMeta.physMin)} – ${fmt(o.weaponMeta.physMax)}` });
        if (o.weaponMeta.fireMax > 0) steps.push({ label: "Fire Damage Range", value: `${fmt(o.weaponMeta.fireMin)} – ${fmt(o.weaponMeta.fireMax)}` });
        if (o.weaponMeta.coldMax > 0) steps.push({ label: "Cold Damage Range", value: `${fmt(o.weaponMeta.coldMin)} – ${fmt(o.weaponMeta.coldMax)}` });
        if (o.weaponMeta.lightningMax > 0) steps.push({ label: "Lightning Damage Range", value: `${fmt(o.weaponMeta.lightningMin)} – ${fmt(o.weaponMeta.lightningMax)}` });
        if (o.weaponMeta.chaosMax > 0) steps.push({ label: "Chaos Damage Range", value: `${fmt(o.weaponMeta.chaosMin)} – ${fmt(o.weaponMeta.chaosMax)}` });
        if (o.weaponMeta.aps != null) steps.push({ label: "Attack Rate (APS)", value: `${fmt(o.weaponMeta.aps)}/s` });
        if (o.weaponMeta.crit != null) steps.push({ label: "Local Crit Chance", value: `${fmt(o.weaponMeta.crit)}%` });
      }
      if (o.weaponDps) {
        if (o.weaponDps.physical > 0) steps.push({ label: "Physical DPS", value: fmt(o.weaponDps.physical) });
        if (o.weaponDps.elemental > 0) steps.push({ label: "Elemental DPS", value: fmt(o.weaponDps.elemental) });
        if (o.weaponDps.chaos > 0) steps.push({ label: "Chaos DPS", value: fmt(o.weaponDps.chaos) });
      }
      notices.push("Weapon DPS reflects local weapon stats only (does not include skill effectiveness or enemy mitigation).");
    }
  } else if (metricId === "skillDps" || metricId === "damagePerUse" || metricId === "projectedDps" || metricId === "combinedDps") {
    if (metricId === "damagePerUse") {
      title = "Damage per Use (PoB2 Average Mode)";
      value = o.damagePerUse;
      unit = "dmg/use";
      if (!o.showAverage) notices.push("Active skill is not in PoB2 showAverage mode.");
    } else if (metricId === "projectedDps") {
      title = "Nominal Projected DPS (No Downtime)";
      value = o.projectedDps;
      unit = "DPS";
      if (!o.showAverage) notices.push("Only applicable when PoB2 reports showAverage mode.");
      else notices.push("Derived from PoB2 Hit/DoT/Impale × Cull × Reservation multipliers assuming zero downtime/release delay (ESTIMATED).");
    } else if (metricId === "combinedDps") {
      title = "Combined DPS (Hit + DoT)";
      value = o.showAverage ? o.projectedDps : o.combinedDps;
      unit = "DPS";
    } else {
      title = "Hit DPS";
      value = o.skillDps;
      unit = "DPS";
    }

    if (o.skillMeta?.baseMultiplier != null) steps.push({ label: "Skill Base Multiplier", value: `${fmt(o.skillMeta.baseMultiplier * 100)}%` });
    if (o.skillMeta?.damageEffectiveness != null) steps.push({ label: "Damage Effectiveness", value: `${fmt(o.skillMeta.damageEffectiveness * 100)}%` });
    for (const c of o.conversion || []) {
      steps.push({ label: `Conversion ${c.from} → ${c.to}`, value: `${fmt(c.fraction * 100)}%` });
    }
    for (const h of o.hits || []) {
      const labelPrefix = (h.hand ? `${h.hand} · ` : "") + h.kind;
      if (h.high > 0) steps.push({ label: `${labelPrefix} Base`, value: `${fmt(h.low)} – ${fmt(h.high)}` });
      if (h.inc != null) steps.push({ label: `${labelPrefix} Increased`, value: `${fmt(h.inc)}%` });
      if (h.more != null) steps.push({ label: `${labelPrefix} More`, value: `${fmt(h.more)}%` });
      if (h.max > 0) steps.push({ label: `${labelPrefix} Hit Range`, value: `${fmt(h.min)} – ${fmt(h.max)}` });
      if (h.avg != null) steps.push({ label: `${labelPrefix} Average Hit`, value: fmt(h.avg) });
      if (h.factor != null) steps.push({ label: `${labelPrefix} Enemy Eff. Mult`, value: `×${fmt(h.factor)}` });
    }
    if (o.attackOrCastRate != null) steps.push({ label: calcV1.metadata.isSpell ? "Cast Rate" : "Attack Rate", value: `${fmt(o.attackOrCastRate)}/s` });
    if (o.hitChance != null) steps.push({ label: "Hit Chance", value: `${fmt(o.hitChance)}%` });
    if (o.effectiveCritChance != null) steps.push({ label: "Effective Crit Chance", value: `${fmt(o.effectiveCritChance)}%` });
    if (o.critMultiplier != null) steps.push({ label: "Crit Multiplier", value: `${fmt(o.critMultiplier)}%` });
    const er = calcV1.metadata.enemyContext?.resists;
    if (er) steps.push({ label: `Enemy Base Resists (Lv.${calcV1.metadata.enemyContext.level ?? "?"})`, value: `F ${fmt(er.Fire)}% · C ${fmt(er.Cold)}% · L ${fmt(er.Lightning)}% · Ch ${fmt(er.Chaos)}%` });
  } else if (metricId === "crit") {
    title = "Critical Strike";
    value = o.effectiveCritChance;
    unit = "%";
    steps.push({ label: "Pre-Effective Crit Chance", value: `${fmt(o.baseCritChance)}%` });
    steps.push({ label: "Effective Crit Chance", value: `${fmt(o.effectiveCritChance)}%` });
    steps.push({ label: "Hit Chance", value: `${fmt(o.hitChance)}%` });
    steps.push({ label: "Crit Damage Multiplier", value: `${fmt(o.critMultiplier)}%` });
    notices.push("In-game critical confirmation (X04) remains OPEN and unverified.");
  } else if (metricId === "life") {
    title = "Maximum Life";
    value = def.life;
    unit = "";
    steps.push({ label: "Strength", value: fmt(calcV1.character.strength) });
    if (def.lifeInc != null) steps.push({ label: "Increased Life (Tree)", value: `${fmt(def.lifeInc)}%` });
    if (res.lifeRegen != null) steps.push({ label: "Life Regen", value: `${fmt(res.lifeRegen)}/s` });
  } else if (metricId === "ehp") {
    title = "Effective Hit Pool (PoB2)";
    value = def.totalEhp;
    unit = "";
    steps.push({ label: "Life / Energy Shield", value: `${fmt(def.life)} / ${fmt(def.energyShield)}` });
    steps.push({ label: "Armour / Evasion", value: `${fmt(def.armour)} / ${fmt(def.evasion)}` });
    steps.push({ label: "Block / Phys DR / Evade", value: `${fmt(def.blockChance)}% / ${fmt(def.physicalDamageReduction)}% / ${fmt(def.evadeChance)}%` });
    steps.push({ label: "Max Hit Taken (P/F/C/L/Ch)", value: `${fmt(def.maxHitTaken.Physical)} / ${fmt(def.maxHitTaken.Fire)} / ${fmt(def.maxHitTaken.Cold)} / ${fmt(def.maxHitTaken.Lightning)} / ${fmt(def.maxHitTaken.Chaos)}` });
  } else if (metricId === "resistances") {
    title = "Resistances";
    value = `F ${fmt(def.resistances.Fire)}% / C ${fmt(def.resistances.Cold)}% / L ${fmt(def.resistances.Lightning)}% / Ch ${fmt(def.resistances.Chaos)}%`;
    unit = "";
    steps.push({ label: "Fire / Cold / Lightning / Chaos", value });
  } else if (metricId === "spirit") {
    title = "Spirit";
    value = res.spiritUnreserved;
    unit = "free";
    steps.push({ label: "Total Spirit", value: fmt(res.spirit) });
    steps.push({ label: "Reserved Spirit", value: fmt(res.spiritReserved) });
    steps.push({ label: "Unreserved Spirit", value: fmt(res.spiritUnreserved) });
  } else if (metricId === "mana") {
    title = "Mana & Recovery";
    value = res.mana;
    unit = "";
    steps.push({ label: "Maximum Mana", value: fmt(res.mana) });
    steps.push({ label: "Mana Cost per Use", value: fmt(res.manaCost) });
    steps.push({ label: "Mana Cost per Second", value: fmt(res.manaPerSecond) });
    steps.push({ label: "Mana Regen", value: `${fmt(res.manaRegen)}/s` });
  }

  const wantedNames = METRIC_MOD_FILTER[metricId] || null;
  const allSources = calcV1.breakdown.modifierSources || [];
  const sources = wantedNames
    ? allSources.filter(m => wantedNames.includes(m.name)).slice(0, 60)
    : allSources.slice(0, 60);

  if (!calcV1.breakdown.hasModifierSources) {
    notices.push("Detailed PoB2 modifier source list is unavailable for this result.");
  }
  for (const item of calcV1.diagnostics.excludedItems || []) {
    notices.push("PoB2 excluded " + item.slot + " (" + item.reason + ").");
  }
  if (calcV1.diagnostics.unparsedItems.length) {
    notices.push(`Partial completeness: ${calcV1.diagnostics.unparsedItems.length} item(s) contain lines PoB2 did not parse.`);
  }
  if (calcV1.diagnostics.incompatibleSupports.length) {
    notices.push(`Incompatible support(s) linked: ${calcV1.diagnostics.incompatibleSupports.map(s => s.name).join(", ")}.`);
  }

  return {
    metricId,
    available: value !== null,
    provenance,
    title,
    value,
    unit,
    context: calcV1.metadata,
    steps,
    sources,
    notices
  };
}
