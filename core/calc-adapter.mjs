import { WEAPON_SET_SLOTS } from "./constants.mjs";
import { hashString } from "./migration.mjs";
import { buildEngineConfig } from "./config-registry.mjs";

const BRIDGE_SLOT_ORDER = Object.freeze([
  "Weapon 1",
  "Weapon 1 Swap",
  "Weapon 2",
  "Weapon 2 Swap",
  "Helmet",
  "Body Armour",
  "Gloves",
  "Boots",
  "Amulet",
  "Ring 1",
  "Ring 2",
  "Belt"
]);

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const out = {};
    for (const k of Object.keys(value).sort()) {
      if (value[k] !== undefined) out[k] = canonicalize(value[k]);
    }
    return out;
  }
  return value;
}

export function computeRequestIdentity(payload) {
  if (!payload) return { requestKey: "", requestId: "" };
  const requestKey = JSON.stringify(canonicalize(payload));
  return { requestKey, requestId: `calc-${hashString(requestKey)}` };
}

function itemTextForBridge(entry) {
  if (!entry) return null;
  return typeof entry.importedRaw === "string" && entry.importedRaw.trim() ? entry.importedRaw : entry.raw;
}

// Build a deterministic PoB2 bridge.lua request from BuildState v2.
// Preserves: explicit slot names (Weapon 1 before Weapon 2), skill part resolution,
// attribute nodeChoices, gem quality, and metric semantics.
export function buildCalculationRequest(state, options = {}) {
  const diagnostics = {
    unsupportedNodeChoices: [],
    unsupportedConfigFields: [],
    missingClass: false
  };

  if (!state?.character?.className) {
    diagnostics.missingClass = true;
    return { payload: null, requestKey: "", requestId: "", diagnostics, isSupportedForEngine: false };
  }

  const activeSetId = String(state.passives.activeSet === 2 ? 2 : 1);
  const passiveSet = state.passives.sets[activeSetId] || { nodes: [], choices: {} };
  const nodes = [...passiveSet.nodes].sort((a, b) => a - b);

  // Separate attribute travel node choices (supported by bridge.lua SwitchAttributeNode)
  // from non-attribute choice nodes (currently unsupported in bridge.lua).
  const nodeChoices = {};
  const nodeSet = new Set(nodes);
  for (const [k, v] of Object.entries(passiveSet.choices || {})) {
    const id = Number(k);
    if (!nodeSet.has(id)) continue;
    const meta = state.gameData?.treeVersion && state.gameData.treeVersion !== "1_0"
      ? null : options.nodeMetaById?.get(id);
    if (meta && !meta.isAttributeTravel && meta.hasNumericChoices) {
      diagnostics.unsupportedNodeChoices.push({ nodeId: id, name: meta.name, choice: v });
      continue;
    }
    nodeChoices[String(id)] = v;
  }

  // Explicit slot bindings for active weapon set (Weapon 1 before Weapon 2, order-independent).
  const ws = state.equipment.activeWeaponSet === 2 ? 2 : 1;
  const wsSlots = WEAPON_SET_SLOTS[ws];
  const items = [];
  const slotPairs = [];

  const mainItem = state.equipment.slots[wsSlots.main] || null;
  const offItem = state.equipment.slots[wsSlots.off] || null;
  if (mainItem) slotPairs.push(["Weapon 1", itemTextForBridge(mainItem)]);
  if (offItem) slotPairs.push(["Weapon 2", itemTextForBridge(offItem)]);

  for (const slotName of BRIDGE_SLOT_ORDER) {
    if (slotName.startsWith("Weapon ")) continue;
    const entry = state.equipment.slots[slotName];
    if (entry) slotPairs.push([slotName, itemTextForBridge(entry)]);
  }
  for (const [slotName, text] of slotPairs) {
    if (text) items.push([slotName, text]);
  }

  // Main skill & reserving buff groups
  const enabledGroups = (state.skills.groups || []).filter(g => g.enabled !== false && g.gems?.length);
  const mainGroup =
    enabledGroups.find(g => g.id === state.skills.mainGroupId) || enabledGroups[0] || null;

  const payload = {
    ...(/^0_[1-5]$/.test(state.gameData?.treeVersion) ? {treeVersion:state.gameData.treeVersion} : {}),
    character: state.character.level || 1,
    base: state.character.className,
    asc: state.character.ascendancy || "",
    nodes,
    nodeChoices,
    items,
    links: [],
    buffs: []
  };

  if (mainGroup) {
    const activeGem = mainGroup.gems[0];
    const supports = mainGroup.gems.slice(1).filter(g => g.enabled !== false);
    const canQuality = options.canQuality || (() => true);
    payload.skill = activeGem.name;
    payload.level = activeGem.level || 1;
    payload.quality = canQuality(activeGem.name) ? activeGem.quality || 0 : 0;
    if (mainGroup.activePartName) payload.part = mainGroup.activePartName;
    else if (mainGroup.activePartId) payload.part = mainGroup.activePartId;
    if (mainGroup.activePartIndex != null) payload.partIndex = mainGroup.activePartIndex;
    payload.links = supports.map(g => g.name);
    payload.linkMeta = supports.map(g =>
      canQuality(g.name) ? { level: g.level || 1, quality: g.quality || 0 } : { level: g.level || 1 }
    );
  }

  // Reserving secondary skills (when reservation lookup provided)
  if (typeof options.isReservingGroup === "function") {
    for (const grp of enabledGroups) {
      if (mainGroup && grp.id === mainGroup.id) continue;
      if (!options.isReservingGroup(grp)) continue;
      const g0 = grp.gems[0];
      const supports = grp.gems.slice(1).filter(g => g.enabled !== false);
      const canQuality = options.canQuality || (() => true);
      payload.buffs.push({
        skill: g0.name,
        level: g0.level || 1,
        quality: canQuality(g0.name) ? g0.quality || 0 : 0,
        links: supports.map(g => g.name),
        linkMeta: supports.map(g =>
          canQuality(g.name) ? { level: g.level || 1, quality: g.quality || 0 } : { level: g.level || 1 }
        )
      });
    }
  }

  // Verified PoB2 combat configuration (Phase 05.04) — never send unsupported keys as applied!
  const cfgReport = buildEngineConfig(state.config || {});
  if (Object.keys(cfgReport.applied).length) {
    payload.config = cfgReport.applied;
  }
  diagnostics.unsupportedConfigFields = cfgReport.unsupported;
  diagnostics.ignoredConfigFields = cfgReport.ignored;
  diagnostics.configWarnings = cfgReport.warnings;

  const { requestKey, requestId } = computeRequestIdentity(payload);
  return { payload, requestKey, requestId, diagnostics, isSupportedForEngine: true };
}

export function adaptCalculationResult(rawResult, identity = {}) {
  const data = typeof rawResult === "string" ? JSON.parse(rawResult) : rawResult;
  const valid =
    data?.defence?.max?.length === 5 &&
    data?.defence?.resist?.length === 4 &&
    [data.dps, data.dot, data.total].every(v => Number.isFinite(v) && v >= 0) &&
    Array.isArray(data.hits) &&
    Array.isArray(data.dots);
  if (!valid) {
    return { valid: false, status: "unsupported", requestId: identity.requestId || null, requestKey: identity.requestKey || null };
  }
  return {
    ...data,
    valid: true,
    status: "pob2_calculated",
    requestId: identity.requestId || null,
    requestKey: identity.requestKey || null
  };
}

// Debounced latest-request-wins coordinator with stale-result protection.
export function createDebouncedCalcCoordinator({ store, execute, delayMs = 300, getOptions = () => ({}) }) {
  let timer = null;
  let disposed = false;

  function cancelPending() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  async function runNow(state = store.getState()) {
    cancelPending();
    if (disposed) return { skipped: true, reason: "disposed" };
    const req = buildCalculationRequest(state, getOptions());
    if (!req.payload) return { skipped: true, reason: "missing_class", diagnostics: req.diagnostics };

    const token = store.beginCalculation(req.requestKey, req.requestId);
    try {
      const raw = await execute(req.payload, token);
      if (disposed) return { committed: false, reason: "disposed" };
      const adapted = adaptCalculationResult(raw, { requestId: req.requestId, requestKey: req.requestKey });
      if (!adapted.valid) {
        return store.commitCalculation({ ...token, error: "Invalid calculation output from PoB2 engine." });
      }
      return store.commitCalculation({ ...token, result: adapted });
    } catch (err) {
      if (disposed) return { committed: false, reason: "disposed" };
      return store.commitCalculation({ ...token, error: err?.message || String(err) });
    }
  }

  function schedule(state = store.getState()) {
    cancelPending();
    if (disposed) return;
    timer = setTimeout(() => {
      timer = null;
      runNow(state);
    }, delayMs);
  }

  function dispose() {
    disposed = true;
    cancelPending();
  }

  return { schedule, runNow, cancelPending, dispose };
}
