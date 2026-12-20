import { WEAPON_SET_SLOTS } from "./constants.mjs";
import { deriveBuildWarnings } from "./schema.mjs";

export const ASCENDANCY_POINT_LIMIT = 8;

export function parseItemRequirements(rawText) {
  const req = { level: 0, str: 0, dex: 0, int: 0 };
  if (typeof rawText !== "string" || !rawText) return req;
  const lv = rawText.match(/^Level:\s*(\d+)/im);
  const str = rawText.match(/^Str(?:ength)?:\s*(\d+)/im);
  const dex = rawText.match(/^Dex(?:terity)?:\s*(\d+)/im);
  const intl = rawText.match(/^Int(?:elligence)?:\s*(\d+)/im);
  if (lv) req.level = Number(lv[1]) || 0;
  if (str) req.str = Number(str[1]) || 0;
  if (dex) req.dex = Number(dex[1]) || 0;
  if (intl) req.int = Number(intl[1]) || 0;
  return req;
}

export function classifyItemModifiers(rawText) {
  const sections = {
    implicit: [],
    rune: [],
    explicit: [],
    unclassified: []
  };
  if (typeof rawText !== "string" || !rawText.trim()) return sections;
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith("--------")) start = i + 1;
    // Track explicit sections after requirements/properties
  }
  // Better: walk blocks separated by -------- and inspect tags
  const blocks = rawText.split(/^\s*-{3,}\s*$/m).map(b => b.split(/\r?\n/).map(l => l.trim()).filter(Boolean)).filter(b => b.length);
  for (let bi = 1; bi < blocks.length; bi++) {
    const block = blocks[bi];
    const joined = block.join(" ");
    if (/^(?:Requirements|Item Level|Sockets|Quality|Physical Damage|Elemental Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Critical Hit Chance|Attacks per Second|Armour|Evasion Rating|Energy Shield|Block Chance):/im.test(joined) && !block.some(l => /\((?:implicit|rune|enchant)\)/i.test(l))) {
      continue;
    }
    if (block.length === 1 && /^(?:Corrupted|Unidentified|Mirrored|Sanctified|Note:)/i.test(block[0])) continue;
    for (const line of block) {
      if (/^Note:/i.test(line)) continue;
      if (/\(rune\)/i.test(line)) sections.rune.push(line);
      else if (/\((?:implicit|enchant)\)/i.test(line)) sections.implicit.push(line);
      else if (/^(?:Item Level|Sockets|Quality|Level|Str|Dex|Int|Physical Damage|Elemental Damage|Attacks per Second|Critical Hit Chance|Armour|Evasion|Energy Shield|Block Chance):/i.test(line)) continue;
      else if (/\d|%|\+|gain|deal|trigger|grants skill|enemies/i.test(line)) sections.explicit.push(line);
      else sections.unclassified.push(line);
    }
  }
  return sections;
}

export function buildNodeMetaMap(treeData) {
  const map = new Map();
  if (!Array.isArray(treeData?.nodes)) return map;
  for (const n of treeData.nodes) {
    const [id, , , name, stats, , kind, sub, , options] = n;
    const isAttributeTravel = stats === "+5 to any Attribute";
    const hasNumericChoices = Boolean(options && Object.keys(options).some(k => /^\d+$/.test(k)));
    map.set(id, {
      id,
      name: name || "",
      stats: stats || "",
      kind,
      sub: sub || "",
      options: options || null,
      isAttributeTravel,
      hasNumericChoices
    });
  }
  return map;
}

export function selectCharacterSummary(state, treeData, calcResult) {
  const ch = state?.character || {};
  const clsRow = Array.isArray(treeData?.classes)
    ? treeData.classes.find(c => c[0] === ch.className)
    : null;

  const baseAttr = clsRow
    ? { strength: clsRow[2], dexterity: clsRow[3], intelligence: clsRow[4], source: "game_data" }
    : { strength: null, dexterity: null, intelligence: null, source: "unknown" };

  const def = calcResult?.valid ? (calcResult.defense || calcResult.defence) : null;
  const charCalc = calcResult?.valid ? calcResult.character : null;
  const effectiveAttr = def
    ? {
        strength: charCalc?.strength ?? def.strength,
        dexterity: charCalc?.dexterity ?? def.dex,
        intelligence: charCalc?.intelligence ?? def.int,
        source: "pob2_calculated"
      }
    : { ...baseAttr };

  const nodeMeta = buildNodeMetaMap(treeData);
  const countSet = setId => {
    const nodes = state?.passives?.sets?.[String(setId)]?.nodes || [];
    let main = 0;
    let asc = 0;
    for (const id of nodes) {
      if (nodeMeta.get(id)?.sub) asc++;
      else main++;
    }
    return { main, asc, total: nodes.length };
  };

  const set1 = countSet(1);
  const set2 = countSet(2);
  const activeSet = state?.passives?.activeSet === 2 ? 2 : 1;
  const activeCounts = activeSet === 2 ? set2 : set1;
  const maxMain = Math.max(0, (Number(ch.level) || 1) - 1) + Math.max(0, Number(ch.extraPassivePoints) || 0);

  const s1Set = new Set(state?.passives?.sets?.["1"]?.nodes || []);
  const s2Set = new Set(state?.passives?.sets?.["2"]?.nodes || []);
  let shared = 0;
  let set1Only = 0;
  let set2Only = 0;
  for (const id of s1Set) {
    if (s2Set.has(id)) shared++;
    else set1Only++;
  }
  for (const id of s2Set) {
    if (!s1Set.has(id)) set2Only++;
  }

  return {
    name: ch.name || "",
    className: ch.className || "",
    ascendancy: ch.ascendancy || "",
    level: Number(ch.level) || 1,
    extraPassivePoints: Number(ch.extraPassivePoints) || 0,
    baseAttributes: baseAttr,
    effectiveAttributes: effectiveAttr,
    passivePoints: {
      activeSet,
      spentMain: activeCounts.main,
      maxMain,
      overBudget: activeCounts.main > maxMain,
      spentAsc: activeCounts.asc,
      maxAsc: ASCENDANCY_POINT_LIMIT,
      overAscBudget: activeCounts.asc > ASCENDANCY_POINT_LIMIT
    },
    weaponSetPassives: { set1, set2, shared, set1Only, set2Only }
  };
}

export function selectAllocatedPassiveSummary(state, treeData) {
  const nodeMeta = buildNodeMetaMap(treeData);
  const activeSetId = String(state?.passives?.activeSet === 2 ? 2 : 1);
  const passiveSet = state?.passives?.sets?.[activeSetId] || { nodes: [], choices: {} };
  const stats = new Map();
  const unsupportedChoices = [];

  for (const id of passiveSet.nodes) {
    const meta = nodeMeta.get(id);
    if (!meta) continue;
    const choice = passiveSet.choices?.[String(id)];
    let statText = meta.stats;
    if (choice != null && meta.options?.[choice]) {
      statText = meta.options[choice][1] || meta.stats;
      if (!meta.isAttributeTravel && meta.hasNumericChoices) {
        unsupportedChoices.push({ id, name: meta.name, choice, optionLabel: meta.options[choice][0] });
      }
    }
    for (const rawLine of String(statText || "").split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      stats.set(line, (stats.get(line) || 0) + 1);
    }
  }

  const lines = [...stats.entries()]
    .map(([text, count]) => ({ text, count }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));

  return {
    activeSet: Number(activeSetId),
    nodeCount: passiveSet.nodes.length,
    lines,
    unsupportedChoices
  };
}

export function selectRequirementWarnings(state, treeData, calcResult) {
  const warnings = [];
  const summary = selectCharacterSummary(state, treeData, calcResult);
  const attr = summary.effectiveAttributes;
  const lv = summary.level;

  const ws = state?.equipment?.activeWeaponSet === 2 ? 2 : 1;
  const activeSlots = [
    WEAPON_SET_SLOTS[ws].main,
    WEAPON_SET_SLOTS[ws].off,
    "Helmet",
    "Body Armour",
    "Gloves",
    "Boots",
    "Amulet",
    "Ring 1",
    "Ring 2",
    "Belt"
  ];

  for (const slot of activeSlots) {
    const entry = state?.equipment?.slots?.[slot];
    if (!entry?.raw) continue;
    const req = parseItemRequirements(entry.raw);
    if (req.level > lv) {
      warnings.push({
        code: "UNMET_REQUIREMENT",
        severity: "warning",
        source: "equipment",
        slot,
        message: `${slot}: requires Lv.${req.level} (current Lv.${lv})`
      });
    }
    for (const [k, label] of [["str", "strength"], ["dex", "dexterity"], ["int", "intelligence"]]) {
      if (req[k] > 0 && attr[label] != null && req[k] > attr[label]) {
        warnings.push({
          code: "UNMET_REQUIREMENT",
          severity: "warning",
          source: "equipment",
          slot,
          message: `${slot}: requires ${req[k]} ${k.toUpperCase()} (current ${Math.floor(attr[label])}, ${attr.source})`
        });
      }
    }
  }
  return warnings;
}

export function selectUnifiedWarnings(state, treeData, calcResult) {
  const nodeMetaById = buildNodeMetaMap(treeData);
  const baseWarnings = deriveBuildWarnings(state, {
    nodeMetaById,
    classes: treeData?.classes,
    calcResult: calcResult?.valid ? calcResult : null
  });
  const reqWarnings = selectRequirementWarnings(state, treeData, calcResult);
  const summary = selectCharacterSummary(state, treeData, calcResult);
  const budgetWarnings = [];
  if (summary.passivePoints.overBudget) {
    budgetWarnings.push({
      code: "OVER_BUDGET_PASSIVES",
      severity: "warning",
      source: "passives",
      message: `Passive points spent (${summary.passivePoints.spentMain}) exceed available (${summary.passivePoints.maxMain}).`
    });
  }
  if (summary.passivePoints.overAscBudget) {
    budgetWarnings.push({
      code: "OVER_BUDGET_ASCENDANCY",
      severity: "warning",
      source: "passives",
      message: `Ascendancy points spent (${summary.passivePoints.spentAsc}) exceed limit (${summary.passivePoints.maxAsc}).`
    });
  }
  return [...baseWarnings, ...reqWarnings, ...budgetWarnings];
}

export function selectWeaponSetSummary(state) {
  const ws = state?.equipment?.activeWeaponSet === 2 ? 2 : 1;
  const pick = setNum => {
    const s = WEAPON_SET_SLOTS[setNum];
    const main = state?.equipment?.slots?.[s.main] || null;
    const off = state?.equipment?.slots?.[s.off] || null;
    const passives = state?.passives?.sets?.[String(setNum)]?.nodes?.length || 0;
    const skills = (state?.skills?.groups || []).filter(g => g.weaponSet === setNum).length;
    return { set: setNum, main: Boolean(main), off: Boolean(off), passives, boundSkills: skills };
  };
  return { active: ws, set1: pick(1), set2: pick(2) };
}
