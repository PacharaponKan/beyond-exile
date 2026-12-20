import { cloneState } from "./schema.mjs";
import { applyCommand, COMMAND_TYPES } from "./commands.mjs";
import { diffConfigs } from "./config-registry.mjs";

// Immutable snapshot builders — NEVER mutate authoritative build state!
export function createCandidateSnapshot(baseState, commandOrCommands) {
  const list = Array.isArray(commandOrCommands) ? commandOrCommands : [commandOrCommands];
  let next = cloneState(baseState);
  for (const cmd of list) {
    const res = applyCommand(next, cmd);
    if (!res.changed && res.error) {
      return { ok: false, snapshot: null, error: res.error };
    }
    next = res.nextState;
  }
  return { ok: true, snapshot: next, error: null };
}

export function createCandidateFromItem(baseState, slot, raw) {
  return createCandidateSnapshot(baseState, {
    type: COMMAND_TYPES.EQUIP_ITEM,
    slot,
    item: { raw, importedRaw: null }
  });
}

export function createCandidateFromConfigProfile(baseState, profilePatch) {
  return createCandidateSnapshot(baseState, {
    type: COMMAND_TYPES.CHANGE_COMBAT_CONFIG,
    patch: profilePatch
  });
}

export function createCandidateFromWeaponSet(baseState, weaponSet) {
  return createCandidateSnapshot(baseState, {
    type: COMMAND_TYPES.CHANGE_WEAPON_SET,
    weaponSet,
    syncPassiveSet: true
  });
}

export function safeDiff(baseline, candidate) {
  const a = typeof baseline === "number" && Number.isFinite(baseline) ? baseline : null;
  const b = typeof candidate === "number" && Number.isFinite(candidate) ? candidate : null;
  if (a === null || b === null) {
    return { baseline: a, candidate: b, absDiff: null, pctDiff: null, comparable: false, note: "missing_value" };
  }
  const absDiff = b - a;
  // NEVER show misleading percentage when baseline is zero!
  const pctDiff = a === 0 ? null : (absDiff / Math.abs(a)) * 100;
  return {
    baseline: a,
    candidate: b,
    absDiff,
    pctDiff,
    comparable: true,
    note: a === 0 && b !== 0 ? "baseline_zero" : null
  };
}

export function compareCalculationResults(baselineV1, candidateV1, baselineState = null, candidateState = null) {
  const contextMismatches = [];
  if (!baselineV1?.valid || !candidateV1?.valid) {
    return {
      valid: false,
      contextMismatches: ["One or both calculation results are unavailable or invalid."],
      rows: [],
      modifierDiffs: [],
      configDiffs: baselineState && candidateState ? diffConfigs(baselineState.config, candidateState.config) : []
    };
  }

  const aO = baselineV1.offense;
  const bO = candidateV1.offense;
  if (aO.showAverage !== bO.showAverage) {
    contextMismatches.push("Different PoB2 metric mode (showAverage differs between Baseline and Candidate). Primary DPS metrics are not directly comparable.");
  }
  if (baselineV1.metadata.enemyContext?.level !== candidateV1.metadata.enemyContext?.level) {
    contextMismatches.push(`Different Enemy Level (A: ${baselineV1.metadata.enemyContext?.level ?? "?"} vs B: ${candidateV1.metadata.enemyContext?.level ?? "?"}).`);
  }

  const rows = [];
  const push = (group, id, label, aVal, bVal, unit = "", provA = null, provB = null, forceNote = null) => {
    const d = safeDiff(aVal, bVal);
    rows.push({
      group,
      id,
      label,
      unit,
      ...d,
      provenanceA: provA,
      provenanceB: provB,
      note: forceNote || d.note
    });
  };

  // Offensive
  push("offensive", "weaponDps", "Weapon DPS (Main)", aO.weaponDps?.total ?? null, bO.weaponDps?.total ?? null, "DPS", baselineV1.provenance.weaponDps, candidateV1.provenance.weaponDps);
  push("offensive", "skillDps", "Hit DPS", aO.skillDps, bO.skillDps, "DPS", baselineV1.provenance.skillDps, candidateV1.provenance.skillDps);
  if (aO.showAverage && bO.showAverage) {
    push("offensive", "damagePerUse", "Damage per Use (Avg Mode)", aO.damagePerUse, bO.damagePerUse, "dmg/use", baselineV1.provenance.damagePerUse, candidateV1.provenance.damagePerUse);
    push("offensive", "projectedDps", "Nominal Projected DPS", aO.projectedDps, bO.projectedDps, "DPS", baselineV1.provenance.projectedDps, candidateV1.provenance.projectedDps);
  } else if (!aO.showAverage && !bO.showAverage) {
    push("offensive", "combinedDps", "Combined DPS", aO.combinedDps, bO.combinedDps, "DPS", baselineV1.provenance.combinedDps, candidateV1.provenance.combinedDps);
  }
  push("offensive", "dotDps", "DoT DPS", aO.dotDps, bO.dotDps, "DPS", baselineV1.provenance.skillDps, candidateV1.provenance.skillDps);
  push("offensive", "rate", "Attack / Cast Rate", aO.attackOrCastRate, bO.attackOrCastRate, "/s", baselineV1.provenance.skillDps, candidateV1.provenance.skillDps);
  push("offensive", "hitChance", "Hit Chance", aO.hitChance, bO.hitChance, "%", baselineV1.provenance.hitChance, candidateV1.provenance.hitChance);
  push("offensive", "critChance", "Effective Crit Chance", aO.effectiveCritChance, bO.effectiveCritChance, "%", baselineV1.provenance.crit, candidateV1.provenance.crit);
  push("offensive", "critMulti", "Crit Multiplier", aO.critMultiplier, bO.critMultiplier, "%", baselineV1.provenance.crit, candidateV1.provenance.crit);

  // Defensive
  const aD = baselineV1.defense;
  const bD = candidateV1.defense;
  push("defensive", "life", "Life", aD.life, bD.life, "", baselineV1.provenance.defense, candidateV1.provenance.defense);
  push("defensive", "es", "Energy Shield", aD.energyShield, bD.energyShield, "", baselineV1.provenance.defense, candidateV1.provenance.defense);
  push("defensive", "armour", "Armour", aD.armour, bD.armour, "", baselineV1.provenance.defense, candidateV1.provenance.defense);
  push("defensive", "evasion", "Evasion", aD.evasion, bD.evasion, "", baselineV1.provenance.defense, candidateV1.provenance.defense);
  push("defensive", "ehp", "Effective Hit Pool", aD.totalEhp, bD.totalEhp, "", baselineV1.provenance.defense, candidateV1.provenance.defense);
  for (const r of ["Fire", "Cold", "Lightning", "Chaos"]) {
    push("defensive", `res_${r}`, `${r} Resistance`, aD.resistances[r], bD.resistances[r], "%", baselineV1.provenance.defense, candidateV1.provenance.defense);
  }

  // Resources
  const aR = baselineV1.resources;
  const bR = candidateV1.resources;
  push("resources", "mana", "Mana", aR.mana, bR.mana, "", baselineV1.provenance.resources, candidateV1.provenance.resources);
  push("resources", "manaCost", "Mana Cost / Use", aR.manaCost, bR.manaCost, "", baselineV1.provenance.resources, candidateV1.provenance.resources);
  push("resources", "spiritFree", "Spirit Unreserved", aR.spiritUnreserved, bR.spiritUnreserved, "", baselineV1.provenance.resources, candidateV1.provenance.resources);

  // Real PoB2 modifier source diffs (correlation/presence diff only — no fake causal claim!)
  const keyMod = m => `${m.scope}|${m.name}|${m.type}|${m.source}`;
  const modA = new Map();
  const modB = new Map();
  for (const m of baselineV1.breakdown.modifierSources || []) {
    const k = keyMod(m);
    modA.set(k, (modA.get(k) || 0) + (typeof m.value === "number" ? m.value : 1));
  }
  for (const m of candidateV1.breakdown.modifierSources || []) {
    const k = keyMod(m);
    modB.set(k, (modB.get(k) || 0) + (typeof m.value === "number" ? m.value : 1));
  }
  const modifierDiffs = [];
  for (const k of new Set([...modA.keys(), ...modB.keys()])) {
    const va = modA.get(k) ?? 0;
    const vb = modB.get(k) ?? 0;
    if (va !== vb) {
      const [scope, name, type, source] = k.split("|");
      modifierDiffs.push({ scope, name, type, source, baseline: va, candidate: vb, delta: vb - va });
    }
  }

  const configDiffs = baselineState && candidateState ? diffConfigs(baselineState.config, candidateState.config) : [];

  return {
    valid: true,
    baselineRequestId: baselineV1.metadata.requestId,
    candidateRequestId: candidateV1.metadata.requestId,
    partial: baselineV1.completeness === "partial" || candidateV1.completeness === "partial",
    contextMismatches,
    rows,
    modifierDiffs,
    configDiffs
  };
}

// Context-aware comparison cache — NEVER returns results across different requestKeys!
export function createComparisonCache(maxEntries = 32) {
  const map = new Map();
  return {
    get(requestKey) {
      return requestKey && map.has(requestKey) ? map.get(requestKey) : null;
    },
    set(requestKey, value) {
      if (!requestKey) return;
      if (map.size >= maxEntries) {
        const oldest = map.keys().next().value;
        map.delete(oldest);
      }
      map.set(requestKey, value);
    },
    invalidate() {
      map.clear();
    },
    size: () => map.size
  };
}
