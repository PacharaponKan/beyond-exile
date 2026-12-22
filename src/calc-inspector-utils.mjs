// Pure 4-Layer Calculation Inspector Model & Honest Modifier Source Attribution
// Built directly on audited `core/calc-result.mjs` (`buildCalculationResultV1` + `buildInspectorModel`).
// Zero fabricated formula traces; strictly separates Equipment, Passive Tree, Ascendancy, Skill, Support, Config, Buff/Debuff, Engine Internal, and Unattributed.

import { buildInspectorModel, PROVENANCE } from "../core/calc-result.mjs";

export const SOURCE_GROUP_ORDER = Object.freeze([
  "equipment",
  "passive",
  "ascendancy",
  "skill",
  "support",
  "config",
  "buff",
  "engine",
  "unattributed"
]);

export const SOURCE_GROUP_LABELS = Object.freeze({
  equipment: "Equipment",
  passive: "Passive Tree",
  ascendancy: "Ascendancy",
  skill: "Skill",
  support: "Support Gem",
  config: "Configuration",
  buff: "Buff / Debuff",
  engine: "Engine Internal",
  unattributed: "Unattributed / Unverified"
});

// Map extended UI metric keys cleanly onto core `buildInspectorModel` + extra PoB2 metrics
const METRIC_ALIAS = Object.freeze({
  critChance: "crit",
  fireRes: "resistances",
  coldRes: "resistances",
  lightRes: "resistances",
  chaosRes: "resistances"
});

const EXTRA_METRIC_MOD_FILTER = Object.freeze({
  es: ["EnergyShield", "Int"],
  armour: ["Armour", "PhysicalDamageReduction"],
  eva: ["Evasion", "Dex"],
  block: ["BlockChance"],
  physDr: ["Armour", "PhysicalDamageReduction"],
  move: ["MovementSpeed", "Speed"],
  aps: ["Speed", "AttackSpeed", "CastSpeed"],
  hitChance: ["Accuracy", "HitChance"],
  strength: ["Str"],
  dex: ["Dex"],
  int: ["Int"],
  dotDps: ["Damage", "FireDamage", "ChaosDamage", "PhysicalDamage", "DotMultiplier"],
  averageDamage: ["Damage", "PhysicalDamage", "ElementalDamage", "FireDamage", "ColdDamage", "LightningDamage", "ChaosDamage"],
  fireRes: ["FireResist", "ElementalResist"],
  coldRes: ["ColdResist", "ElementalResist"],
  lightRes: ["LightningResist", "ElementalResist"],
  chaosRes: ["ChaosResist"]
});

export function classifyModifierSource(mod, { build = null, treeGraph = null } = {}) {
  const raw = typeof mod?.source === "string" ? mod.source.trim() : "";
  if (!raw) {
    return { group: "unattributed", label: "Unknown source", nav: null, verified: false };
  }

  // Item:1:Rune Barb, Dread Longsword
  const itemMatch = raw.match(/^Item:(\d+):(.*)$/i);
  if (itemMatch) {
    const itemName = itemMatch[2].trim();
    let matchedSlot = null;
    if (build?.equipment?.slots) {
      for (const [slotName, entry] of Object.entries(build.equipment.slots)) {
        if (!entry?.raw) continue;
        const firstLines = entry.raw.split(/\r?\n/).slice(0, 4).join(" ").toLowerCase();
        const label = (entry.label || "").toLowerCase();
        const needle = itemName.split(",")[0].trim().toLowerCase();
        if (needle && (label.includes(needle) || firstLines.includes(needle))) {
          matchedSlot = slotName;
          break;
        }
      }
    }
    return {
      group: "equipment",
      label: itemName || raw,
      nav: matchedSlot ? { kind: "slot", slot: matchedSlot } : null,
      verified: true
    };
  }

  // Tree:12345
  const treeMatch = raw.match(/^Tree:(\d+)$/i);
  if (treeMatch) {
    const nodeId = Number(treeMatch[1]);
    const node = treeGraph?.byId?.get(nodeId) || null;
    if (node?.asc) {
      return {
        group: "ascendancy",
        label: `${node.name} (${node.asc} #${nodeId})`,
        nav: { kind: "passive", nodeId },
        verified: true
      };
    }
    return {
      group: "passive",
      label: node ? `${node.name} (#${nodeId})` : `Passive Node #${nodeId}`,
      nav: node ? { kind: "passive", nodeId } : null,
      verified: Boolean(node)
    };
  }

  if (/^Skill:/i.test(raw)) {
    const skillName = raw.replace(/^Skill:/i, "").trim();
    const isSupport = /support|attunement|rapid|focus|efficiency|brutality|heft|tempo|concentrated/i.test(skillName);
    return {
      group: isSupport ? "support" : "skill",
      label: skillName || raw,
      nav: { kind: "skills", skillName },
      verified: true
    };
  }

  if (/^Config/i.test(raw)) {
    return { group: "config", label: raw, nav: { kind: "config" }, verified: true };
  }

  if (/^(Buff|Debuff|Aura|Curse|Flask|Charge)/i.test(raw)) {
    return { group: "buff", label: raw, nav: { kind: "config" }, verified: true };
  }

  if (/^(Base|Default|Tree|Class|Weapon|Player|Enemy)$/i.test(raw)) {
    return { group: "engine", label: `PoB2 ${raw}`, nav: null, verified: true };
  }

  return { group: "unattributed", label: raw, nav: null, verified: false };
}

export function groupModifierSources(sources, ctx = {}) {
  const buckets = new Map();
  for (const g of SOURCE_GROUP_ORDER) buckets.set(g, []);
  for (const m of sources || []) {
    const info = classifyModifierSource(m, ctx);
    buckets.get(info.group).push({
      mod: m,
      label: info.label,
      nav: info.nav,
      verified: info.verified
    });
  }
  return SOURCE_GROUP_ORDER
    .map(key => ({ key, title: SOURCE_GROUP_LABELS[key], items: buckets.get(key) }))
    .filter(g => g.items.length > 0);
}

const fmt = v => (v == null || !Number.isFinite(Number(v)) ? null : Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 }));

export function buildFourLayerInspector(calcV1, metricId = "skillDps", { build = null, treeGraph = null, isStale = false, engineState = "ready", rawBridge = null } = {}) {
  const selected = build?.skills?.groups?.find(g => g.id === build.skills.mainGroupId);
  const coreKey = METRIC_ALIAS[metricId] || metricId;
  const baseModel = buildInspectorModel(calcV1, coreKey);

  // Enhance metrics not individually broken out in core buildInspectorModel (strictly using real calcV1 fields!)
  let title = baseModel.title;
  let value = baseModel.value;
  let unit = baseModel.unit;
  let provenance = baseModel.provenance;
  let steps = [...(baseModel.steps || [])];
  let notices = [...(baseModel.notices || [])];
  let sources = [...(baseModel.sources || [])];

  if (calcV1?.valid) {
    const o = calcV1.offense;
    const d = calcV1.defense;
    const r = calcV1.resources;
    const ch = calcV1.character;

    if (metricId === "es") {
      title = "Energy Shield";
      value = d.energyShield;
      unit = "";
      steps = [
        { label: "Maximum Energy Shield", value: fmt(d.energyShield) ?? "Unknown" },
        { label: "Energy Shield Regen", value: r.esRegen != null ? `${fmt(r.esRegen)}/s` : "Not Available from Engine" },
        { label: "Intelligence", value: fmt(ch.intelligence) ?? "Unknown" }
      ];
    } else if (metricId === "armour") {
      title = "Armour";
      value = d.armour;
      unit = "";
      steps = [
        { label: "Total Armour", value: fmt(d.armour) ?? "Unknown" },
        { label: "Est. Physical Damage Reduction", value: d.physicalDamageReduction != null ? `${fmt(d.physicalDamageReduction)}%` : "Unknown" },
        { label: "Max Physical Hit Taken", value: fmt(d.maxHitTaken?.Physical) ?? "Unknown" }
      ];
    } else if (metricId === "eva") {
      title = "Evasion Rating";
      value = d.evasion;
      unit = "";
      steps = [
        { label: "Total Evasion", value: fmt(d.evasion) ?? "Unknown" },
        { label: "Evade Chance", value: d.evadeChance != null ? `${fmt(d.evadeChance)}%` : "Unknown" },
        { label: "Dexterity", value: fmt(ch.dexterity) ?? "Unknown" }
      ];
    } else if (metricId === "block") {
      title = "Block Chance";
      value = d.blockChance;
      unit = "%";
      steps = [{ label: "Effective Block Chance", value: d.blockChance != null ? `${fmt(d.blockChance)}%` : "Unknown" }];
    } else if (metricId === "physDr") {
      title = "Physical Damage Reduction";
      value = d.physicalDamageReduction;
      unit = "%";
      steps = [
        { label: "Armour", value: fmt(d.armour) ?? "Unknown" },
        { label: "Estimated Phys DR", value: d.physicalDamageReduction != null ? `${fmt(d.physicalDamageReduction)}%` : "Unknown" }
      ];
    } else if (metricId === "move") {
      title = "Movement Speed Modifier";
      value = d.movementSpeedMod;
      unit = "%";
      steps = [{ label: "Movement Speed", value: d.movementSpeedMod != null ? `${fmt(d.movementSpeedMod)}%` : "Unknown" }];
    } else if (metricId === "aps") {
      title = calcV1.metadata?.isSpell ? "Cast Rate" : "Attack Rate";
      value = o.attackOrCastRate;
      unit = "/s";
      steps = [
        { label: title, value: o.attackOrCastRate != null ? `${fmt(o.attackOrCastRate)}/s` : "Unknown" },
        { label: "Weapon Local APS", value: o.weaponMeta?.aps != null ? `${fmt(o.weaponMeta.aps)}/s` : "Not Applicable / Unknown" }
      ];
    } else if (metricId === "hitChance") {
      title = "Hit Chance & Accuracy";
      value = o.hitChance;
      unit = "%";
      steps = [
        { label: "Hit Chance", value: o.hitChance != null ? `${fmt(o.hitChance)}%` : "Unknown" },
        { label: "Accuracy Rating", value: fmt(d.accuracy) ?? "Unknown" }
      ];
    } else if (metricId === "strength" || metricId === "dex" || metricId === "int") {
      const map = {
        strength: ["Strength", ch.strength],
        dex: ["Dexterity", ch.dexterity],
        int: ["Intelligence", ch.intelligence]
      };
      title = map[metricId][0];
      value = map[metricId][1];
      unit = "";
      steps = [{ label: `Effective ${title} (PoB2)`, value: fmt(value) ?? "Unknown" }];
    } else if (metricId === "dotDps") {
      title = "Damage over Time (DoT DPS)";
      value = o.dotDps;
      unit = "DPS";
      steps = (o.dots || []).length
        ? o.dots.map(dt => ({ label: dt.kind || "DoT", value: fmt(dt.dps ?? dt.avg) ?? "Unknown" }))
        : [{ label: "Active DoT Components", value: "None reported by PoB2" }];
    } else if (metricId === "averageDamage") {
      title = "Average Hit Damage";
      value = o.averageDamage;
      unit = "dmg";
      steps = [
        { label: "Average Hit", value: fmt(o.averageDamage) ?? "Unknown" },
        ...(o.hits || []).map(h => ({ label: `${h.kind} Hit Range`, value: `${fmt(h.min) ?? "—"} – ${fmt(h.max) ?? "—"}` }))
      ];
    } else if (metricId === "fireRes" || metricId === "coldRes" || metricId === "lightRes" || metricId === "chaosRes") {
      const keyMap = { fireRes: "Fire", coldRes: "Cold", lightRes: "Lightning", chaosRes: "Chaos" };
      const k = keyMap[metricId];
      title = `${k} Resistance`;
      value = d.resistances?.[k] ?? null;
      unit = "%";
      if (k === "Chaos" && d.chaosInoculation) {
        steps = [{ label: "Chaos Inoculation", value: "Immune (100%)" }];
      } else {
        steps = [
          { label: `${k} Resistance`, value: value != null ? `${fmt(value)}%` : "Unknown" },
          { label: `Max ${k} Hit Taken`, value: fmt(d.maxHitTaken?.[k]) ?? "Unknown" }
        ];
      }
    }

    if (EXTRA_METRIC_MOD_FILTER[metricId]) {
      const wanted = EXTRA_METRIC_MOD_FILTER[metricId];
      sources = (calcV1.breakdown?.modifierSources || []).filter(m => wanted.includes(m.name)).slice(0, 60);
    }
  }

  const groupedSources = groupModifierSources(sources, { build, treeGraph });
  const rawFields = rawBridge
    ? {
        engine: rawBridge.engine || null,
        skill: calcV1?.metadata?.selectedSkill || null,
        part: rawBridge.part || null,
        level: rawBridge.level ?? null,
        dps: rawBridge.dps ?? null,
        dot: rawBridge.dot ?? null,
        total: rawBridge.total ?? null,
        rawCombined: rawBridge.rawCombined ?? null,
        showAverage: Boolean(rawBridge.showAverage),
        totalBasis: rawBridge.totalBasis || null,
        avg: rawBridge.avg ?? null,
        rate: rawBridge.rate ?? null,
        chance: rawBridge.chance ?? null,
        crit: rawBridge.crit ?? null,
        multi: rawBridge.multi ?? null,
        weaponParts: rawBridge.weaponParts || null,
        enemyLevel: rawBridge.enemyLevel ?? null,
        enemyArmour: rawBridge.enemyArmour ?? null,
        enemyResists: rawBridge.enemyResists || null
      }
    : null;

  return {
    metricId,
    available: value !== null && value !== undefined,
    isStale: Boolean(isStale || engineState === "calculating"),
    engineState,
    layer1: {
      title,
      value,
      formattedValue: typeof value === "number" ? fmt(value) : (value ?? "Unknown"),
      unit,
      provenance: value == null && provenance === PROVENANCE.POB2_CALCULATED ? PROVENANCE.UNKNOWN : provenance,
      completeness: calcV1?.completeness || PROVENANCE.UNKNOWN,
      context: {
        skill: calcV1?.metadata?.selectedSkill || selected?.gems?.[0]?.name || "None",
        part: calcV1?.metadata?.selectedSkillPart || selected?.activePartName || "Base",
        weaponSet: (calcV1?.metadata?.activeWeaponSet ?? build?.equipment?.activeWeaponSet) === 2 ? "Weapon Set II" : "Weapon Set I",
        enemyLevel: calcV1?.metadata?.enemyContext?.level ?? null
      }
    },
    layer2: {
      steps,
      available: steps.length > 0,
      notices
    },
    layer3: {
      totalMatched: sources.length,
      groups: groupedSources,
      hasEngineSources: Boolean(calcV1?.breakdown?.hasModifierSources)
    },
    layer4: {
      engineVersion: calcV1?.metadata?.engineVersion || "Unknown",
      gameDataVersion: calcV1?.metadata?.gameDataVersion || "Unknown",
      pobCommit: calcV1?.metadata?.pobCommit || "Unknown",
      requestId: calcV1?.metadata?.requestId || null,
      requestKey: calcV1?.metadata?.requestKey || null,
      durationMs: calcV1?.metadata?.durationMs ?? null,
      computedAt: calcV1?.metadata?.computedAt || null,
      skillId: calcV1?.metadata?.selectedSkill || null,
      skillPart: calcV1?.metadata?.selectedSkillPart || null,
      weaponSet: calcV1?.metadata?.activeWeaponSet ?? 1,
      enemyContext: calcV1?.metadata?.enemyContext || null,
      appliedConfig: calcV1?.metadata?.appliedConfig || {},
      ignoredConfig: calcV1?.metadata?.ignoredConfig || {},
      unsupportedConfig: calcV1?.metadata?.unsupportedConfig || [],
      configWarnings: calcV1?.metadata?.configWarnings || [],
      diagnostics: calcV1?.diagnostics || {},
      knownLimitations: [
        "X01 (Skill Damage Scaling): OPEN — PoB2 formula unverified against live client across all parts.",
        "X03 (Penetration / Exposure): OPEN — Enemy resistance mechanics require further live validation.",
        "X04 (Critical Strike Formula): OPEN — In-game critical confirmation remains open.",
        "Passive Tree Seed Drift: 22 nodes vs legacy 4,987-node seed; 23 non-attribute choice variants surfaced honestly."
      ],
      rawFields
    }
  };
}
