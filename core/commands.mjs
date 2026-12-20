import { SLOT_NAMES, LIMITS } from "./constants.mjs";
import { cloneState, stableId } from "./schema.mjs";

const SLOT_SET = new Set(SLOT_NAMES);

export const COMMAND_TYPES = Object.freeze({
  ALLOCATE_PASSIVE: "ALLOCATE_PASSIVE",
  DEALLOCATE_PASSIVE: "DEALLOCATE_PASSIVE",
  CHANGE_NODE_CHOICE: "CHANGE_NODE_CHOICE",
  EQUIP_ITEM: "EQUIP_ITEM",
  UNEQUIP_ITEM: "UNEQUIP_ITEM",
  MOVE_ITEM: "MOVE_ITEM",
  CHANGE_SKILL: "CHANGE_SKILL",
  CHANGE_SUPPORT_GEM: "CHANGE_SUPPORT_GEM",
  CHANGE_WEAPON_SET: "CHANGE_WEAPON_SET",
  CHANGE_CHARACTER_CONFIG: "CHANGE_CHARACTER_CONFIG",
  CHANGE_COMBAT_CONFIG: "CHANGE_COMBAT_CONFIG",
  SET_NOTES: "SET_NOTES",
  REPLACE_BUILD: "REPLACE_BUILD"
});

function touch(next, now) {
  next.meta.updatedAt = now || new Date().toISOString();
  return next;
}

function activeSetKey(state, explicitSet) {
  const s = explicitSet === 1 || explicitSet === 2 ? explicitSet : state.passives.activeSet;
  return String(s === 2 ? 2 : 1);
}

function pruneDisconnected(nodesSet, graph) {
  if (!graph || !Array.isArray(graph.roots) || !(graph.adj instanceof Map)) {
    return nodesSet;
  }
  const queue = graph.roots.filter(id => id != null);
  const visited = new Set(queue);
  for (const id of queue) {
    const neighbors = graph.adj.get(id);
    if (!neighbors) continue;
    for (const nextId of neighbors) {
      if (nodesSet.has(nextId) && !visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }
  const kept = new Set();
  for (const id of nodesSet) {
    if (visited.has(id)) kept.add(id);
  }
  return kept;
}

export function applyCommand(state, command, context = {}) {
  if (!command || typeof command.type !== "string") {
    return { nextState: state, changed: false, error: "Invalid command object." };
  }
  const now = context.now || new Date().toISOString();
  const type = command.type;

  switch (type) {
    case COMMAND_TYPES.ALLOCATE_PASSIVE: {
      const rawIds = Array.isArray(command.nodeIds)
        ? command.nodeIds
        : command.nodeId != null
          ? [command.nodeId]
          : [];
      const ids = rawIds.filter(id => Number.isInteger(id) && id >= 0);
      if (!ids.length) return { nextState: state, changed: false, error: "No valid passive node IDs." };
      const setKey = activeSetKey(state, command.set);
      const current = new Set(state.passives.sets[setKey].nodes);
      const added = [];
      for (const id of ids) {
        if (!current.has(id)) {
          current.add(id);
          added.push(id);
        }
      }
      if (!added.length) return { nextState: state, changed: false, meta: { added: [] } };
      const next = cloneState(state);
      next.passives.sets[setKey].nodes = [...current];
      if (command.choices && typeof command.choices === "object") {
        for (const [k, v] of Object.entries(command.choices)) {
          if (/^\d+$/.test(k) && Number.isInteger(v) && v >= 1) {
            next.passives.sets[setKey].choices[k] = v;
          }
        }
      }
      return { nextState: touch(next, now), changed: true, meta: { set: Number(setKey), added } };
    }

    case COMMAND_TYPES.DEALLOCATE_PASSIVE: {
      const rawIds = Array.isArray(command.nodeIds)
        ? command.nodeIds
        : command.nodeId != null
          ? [command.nodeId]
          : [];
      const toRemove = new Set(rawIds.filter(id => Number.isInteger(id) && id >= 0));
      if (!toRemove.size) return { nextState: state, changed: false, error: "No valid passive node IDs." };
      const setKey = activeSetKey(state, command.set);
      const before = new Set(state.passives.sets[setKey].nodes);
      let after = new Set([...before].filter(id => !toRemove.has(id)));
      if (after.size === before.size) return { nextState: state, changed: false, meta: { removed: [] } };
      if (command.prune !== false && context.graph) {
        after = pruneDisconnected(after, context.graph);
      }
      const removed = [...before].filter(id => !after.has(id));
      const next = cloneState(state);
      next.passives.sets[setKey].nodes = [...after];
      for (const id of removed) delete next.passives.sets[setKey].choices[String(id)];
      return { nextState: touch(next, now), changed: true, meta: { set: Number(setKey), removed } };
    }

    case COMMAND_TYPES.CHANGE_NODE_CHOICE: {
      const nodeId = Number(command.nodeId);
      const choice = Number(command.choice);
      if (!Number.isInteger(nodeId) || nodeId < 0 || !Number.isInteger(choice) || choice < 1) {
        return { nextState: state, changed: false, error: "Invalid nodeId or choice value." };
      }
      const setKey = activeSetKey(state, command.set);
      const prev = state.passives.sets[setKey].choices[String(nodeId)];
      if (prev === choice) return { nextState: state, changed: false };
      const next = cloneState(state);
      next.passives.sets[setKey].choices[String(nodeId)] = choice;
      return { nextState: touch(next, now), changed: true, meta: { set: Number(setKey), nodeId, choice, prev } };
    }

    case COMMAND_TYPES.EQUIP_ITEM: {
      const { slot, item } = command;
      if (!SLOT_SET.has(slot)) return { nextState: state, changed: false, error: `Unknown slot: ${slot}` };
      if (!item || typeof item.raw !== "string" || !item.raw.trim()) {
        return { nextState: state, changed: false, error: "Item raw text is required." };
      }
      if (item.raw.length > LIMITS.maxItemTextLength) {
        return { nextState: state, changed: false, error: "Item text exceeds max length." };
      }
      const prev = state.equipment.slots[slot];
      const nextItem = {
        id: typeof item.id === "string" && item.id ? item.id : stableId("item"),
        raw: item.raw,
        importedRaw: typeof item.importedRaw === "string" ? item.importedRaw : null,
        label: typeof item.label === "string" ? item.label.slice(0, LIMITS.maxNameLength) : null
      };
      if (prev && prev.raw === nextItem.raw && prev.importedRaw === nextItem.importedRaw && prev.label === nextItem.label) {
        return { nextState: state, changed: false };
      }
      const next = cloneState(state);
      if (command.keepPrevious && prev) next.equipment.stash.unshift(prev);
      next.equipment.slots[slot] = nextItem;
      return { nextState: touch(next, now), changed: true, meta: { slot, replacedItemId: prev?.id || null } };
    }

    case COMMAND_TYPES.UNEQUIP_ITEM: {
      const { slot, moveToStash = false } = command;
      if (!SLOT_SET.has(slot)) return { nextState: state, changed: false, error: `Unknown slot: ${slot}` };
      const prev = state.equipment.slots[slot];
      if (!prev) return { nextState: state, changed: false };
      const next = cloneState(state);
      next.equipment.slots[slot] = null;
      if (moveToStash && !next.equipment.stash.some(x => x.raw === prev.raw)) {
        next.equipment.stash.unshift(prev);
      }
      return { nextState: touch(next, now), changed: true, meta: { slot, removedItemId: prev.id } };
    }

    case COMMAND_TYPES.MOVE_ITEM: {
      const { fromSlot, toSlot, stashIndex } = command;
      // Case 1: slot -> slot (move or swap)
      if (fromSlot && toSlot) {
        if (!SLOT_SET.has(fromSlot) || !SLOT_SET.has(toSlot)) {
          return { nextState: state, changed: false, error: "Unknown source or destination slot." };
        }
        if (fromSlot === toSlot) return { nextState: state, changed: false };
        const a = state.equipment.slots[fromSlot];
        const b = state.equipment.slots[toSlot];
        if (!a && !b) return { nextState: state, changed: false };
        const next = cloneState(state);
        next.equipment.slots[toSlot] = a;
        next.equipment.slots[fromSlot] = b;
        return { nextState: touch(next, now), changed: true, meta: { fromSlot, toSlot, swapped: Boolean(a && b) } };
      }
      // Case 2: stash -> slot
      if (Number.isInteger(stashIndex) && toSlot) {
        if (!SLOT_SET.has(toSlot)) return { nextState: state, changed: false, error: `Unknown slot: ${toSlot}` };
        const stashItem = state.equipment.stash[stashIndex];
        if (!stashItem) return { nextState: state, changed: false, error: "Stash item not found." };
        const next = cloneState(state);
        const equipped = next.equipment.slots[toSlot];
        next.equipment.slots[toSlot] = stashItem;
        if (equipped) next.equipment.stash.splice(stashIndex, 1, equipped);
        else next.equipment.stash.splice(stashIndex, 1);
        return { nextState: touch(next, now), changed: true, meta: { stashIndex, toSlot, swapped: Boolean(equipped) } };
      }
      return { nextState: state, changed: false, error: "MOVE_ITEM requires fromSlot+toSlot or stashIndex+toSlot." };
    }

    case COMMAND_TYPES.CHANGE_SKILL: {
      const op = command.op || "upsert";
      const next = cloneState(state);
      if (op === "selectMain") {
        if (command.groupId !== null && !next.skills.groups.some(g => g.id === command.groupId)) {
          return { nextState: state, changed: false, error: `Unknown skill group: ${command.groupId}` };
        }
        if (next.skills.mainGroupId === command.groupId) return { nextState: state, changed: false };
        next.skills.mainGroupId = command.groupId;
        return { nextState: touch(next, now), changed: true };
      }
      if (op === "remove") {
        const before = next.skills.groups.length;
        next.skills.groups = next.skills.groups.filter(g => g.id !== command.groupId);
        if (next.skills.groups.length === before) return { nextState: state, changed: false };
        if (next.skills.mainGroupId === command.groupId) {
          next.skills.mainGroupId = next.skills.groups[0]?.id || null;
        }
        return { nextState: touch(next, now), changed: true };
      }
      if (op === "setPart") {
        const grp = next.skills.groups.find(g => g.id === command.groupId);
        if (!grp) return { nextState: state, changed: false, error: `Unknown skill group: ${command.groupId}` };
        grp.activePartId = command.partId ?? null;
        grp.activePartName = command.partName ?? null;
        grp.activePartIndex = Number.isInteger(command.partIndex) ? command.partIndex : null;
        return { nextState: touch(next, now), changed: true };
      }
      if (op === "setWeaponSet") {
        const grp = next.skills.groups.find(g => g.id === command.groupId);
        if (!grp) return { nextState: state, changed: false, error: `Unknown skill group: ${command.groupId}` };
        const ws = command.weaponSet === 1 || command.weaponSet === 2 ? command.weaponSet : "active";
        if (grp.weaponSet === ws) return { nextState: state, changed: false };
        grp.weaponSet = ws;
        return { nextState: touch(next, now), changed: true };
      }
      if (op === "upsert" && command.group) {
        const g = command.group;
        const gems = (Array.isArray(g.gems) ? g.gems : []).filter(x => x?.name?.trim()).slice(0, LIMITS.maxGemsPerGroup);
        if (!gems.length) return { nextState: state, changed: false, error: "Skill group requires at least one gem." };
        const id = g.id || stableId("grp");
        const normalized = {
          id,
          enabled: g.enabled !== false,
          weaponSet: g.weaponSet === 1 || g.weaponSet === 2 ? g.weaponSet : "active",
          activePartId: g.activePartId ?? null,
          activePartName: g.activePartName ?? null,
          activePartIndex: Number.isInteger(g.activePartIndex) ? g.activePartIndex : null,
          source: g.source === "item" || g.source === "passive" ? g.source : "gem",
          legacyId: g.legacyId ?? null,
          gems: gems.map(x => ({
            name: x.name.trim(),
            level: Math.max(1, Math.min(40, Math.floor(Number(x.level) || 1))),
            quality: Math.max(LIMITS.minQuality, Math.min(LIMITS.maxQuality, Math.floor(Number(x.quality) || 0))),
            enabled: x.enabled !== false
          }))
        };
        const idx = next.skills.groups.findIndex(x => x.id === id);
        if (idx >= 0) next.skills.groups[idx] = normalized;
        else next.skills.groups.push(normalized);
        if (command.setMain || !next.skills.mainGroupId) next.skills.mainGroupId = id;
        return { nextState: touch(next, now), changed: true, meta: { groupId: id } };
      }
      return { nextState: state, changed: false, error: `Unsupported CHANGE_SKILL op: ${op}` };
    }

    case COMMAND_TYPES.CHANGE_SUPPORT_GEM: {
      const next = cloneState(state);
      const grp = next.skills.groups.find(g => g.id === command.groupId);
      if (!grp) return { nextState: state, changed: false, error: `Unknown skill group: ${command.groupId}` };
      const op = command.op || "add";
      if (op === "add") {
        const name = typeof command.gem?.name === "string" ? command.gem.name.trim() : "";
        if (!name) return { nextState: state, changed: false, error: "Support gem name is required." };
        if (grp.gems.length >= LIMITS.maxGemsPerGroup) {
          return { nextState: state, changed: false, error: "Skill group reached max gems." };
        }
        grp.gems.push({
          name,
          level: Math.max(1, Math.min(40, Math.floor(Number(command.gem.level) || 1))),
          quality: Math.max(LIMITS.minQuality, Math.min(LIMITS.maxQuality, Math.floor(Number(command.gem.quality) || 0))),
          enabled: command.gem.enabled !== false
        });
        return { nextState: touch(next, now), changed: true };
      }
      if (op === "update") {
        const idx = Number(command.index);
        if (!Number.isInteger(idx) || idx < 1 || idx >= grp.gems.length) {
          return { nextState: state, changed: false, error: "Invalid support gem index." };
        }
        const cur = grp.gems[idx];
        const patch = command.gem || {};
        grp.gems[idx] = {
          name: typeof patch.name === "string" && patch.name.trim() ? patch.name.trim() : cur.name,
          level: patch.level != null ? Math.max(1, Math.min(40, Math.floor(Number(patch.level) || 1))) : cur.level,
          quality:
            patch.quality != null
              ? Math.max(LIMITS.minQuality, Math.min(LIMITS.maxQuality, Math.floor(Number(patch.quality) || 0)))
              : cur.quality,
          enabled: patch.enabled != null ? Boolean(patch.enabled) : cur.enabled
        };
        return { nextState: touch(next, now), changed: true };
      }
      if (op === "remove") {
        const idx = Number(command.index);
        if (!Number.isInteger(idx) || idx < 1 || idx >= grp.gems.length) {
          return { nextState: state, changed: false, error: "Invalid support gem index." };
        }
        grp.gems.splice(idx, 1);
        return { nextState: touch(next, now), changed: true };
      }
      return { nextState: state, changed: false, error: `Unsupported CHANGE_SUPPORT_GEM op: ${op}` };
    }

    case COMMAND_TYPES.CHANGE_WEAPON_SET: {
      const ws = command.weaponSet === 2 ? 2 : command.weaponSet === 1 ? 1 : null;
      if (!ws) return { nextState: state, changed: false, error: "weaponSet must be 1 or 2." };
      const syncPassiveSet = command.syncPassiveSet !== false;
      const sameWeapon = state.equipment.activeWeaponSet === ws;
      const samePassive = !syncPassiveSet || state.passives.activeSet === ws;
      if (sameWeapon && samePassive) return { nextState: state, changed: false };
      const next = cloneState(state);
      next.equipment.activeWeaponSet = ws;
      if (syncPassiveSet) next.passives.activeSet = ws;
      return { nextState: touch(next, now), changed: true, meta: { weaponSet: ws, syncPassiveSet } };
    }

    case COMMAND_TYPES.CHANGE_CHARACTER_CONFIG: {
      const patch = command.patch || {};
      const next = cloneState(state);
      let changed = false;
      if (typeof patch.name === "string" && patch.name !== next.character.name) {
        next.character.name = patch.name.slice(0, LIMITS.maxNameLength);
        changed = true;
      }
      if (typeof patch.className === "string" && patch.className !== next.character.className) {
        next.character.className = patch.className.slice(0, LIMITS.maxNameLength);
        if (patch.ascendancy === undefined) next.character.ascendancy = "";
        changed = true;
      }
      if (typeof patch.ascendancy === "string" && patch.ascendancy !== next.character.ascendancy) {
        next.character.ascendancy = patch.ascendancy.slice(0, LIMITS.maxNameLength);
        changed = true;
      }
      if (patch.level != null) {
        const lv = Math.max(LIMITS.minLevel, Math.min(LIMITS.maxLevel, Math.floor(Number(patch.level) || 1)));
        if (lv !== next.character.level) {
          next.character.level = lv;
          changed = true;
        }
      }
      if (typeof patch.autoLevel === "boolean" && patch.autoLevel !== next.character.autoLevel) {
        next.character.autoLevel = patch.autoLevel;
        changed = true;
      }
      if (patch.extraPassivePoints != null) {
        const ep = Math.max(0, Math.min(200, Math.floor(Number(patch.extraPassivePoints) || 0)));
        if (ep !== next.character.extraPassivePoints) {
          next.character.extraPassivePoints = ep;
          changed = true;
        }
      }
      if (typeof patch.buildName === "string" && patch.buildName !== next.meta.name) {
        next.meta.name = patch.buildName.slice(0, LIMITS.maxNameLength);
        changed = true;
      }
      return changed ? { nextState: touch(next, now), changed: true } : { nextState: state, changed: false };
    }

    case COMMAND_TYPES.CHANGE_COMBAT_CONFIG: {
      const patch = command.patch || {};
      const next = cloneState(state);
      let changed = false;
      if ("enemyLevel" in patch) {
        const el =
          patch.enemyLevel === null ? null : Math.max(1, Math.min(100, Math.floor(Number(patch.enemyLevel) || 1)));
        if (el !== next.config.enemyLevel) {
          next.config.enemyLevel = el;
          changed = true;
        }
      }
      if ("enemyType" in patch && (patch.enemyType === null || typeof patch.enemyType === "string")) {
        if (patch.enemyType !== next.config.enemyType) {
          next.config.enemyType = patch.enemyType;
          changed = true;
        }
      }
      if (patch.enemyResist && typeof patch.enemyResist === "object") {
        for (const k of ["fire", "cold", "lightning", "chaos"]) {
          if (!(k in patch.enemyResist)) continue;
          const v = patch.enemyResist[k];
          const norm = v === null ? null : Number.isFinite(Number(v)) ? Number(v) : null;
          if (norm !== next.config.enemyResist[k]) {
            next.config.enemyResist[k] = norm;
            changed = true;
          }
        }
      }
      if ("enemyArmour" in patch) {
        const ea = patch.enemyArmour === null ? null : Number.isFinite(Number(patch.enemyArmour)) ? Number(patch.enemyArmour) : null;
        if (ea !== next.config.enemyArmour) {
          next.config.enemyArmour = ea;
          changed = true;
        }
      }
      if (patch.charges && typeof patch.charges === "object") {
        for (const k of ["power", "frenzy", "endurance"]) {
          if (!(k in patch.charges)) continue;
          const v = Math.max(0, Math.min(20, Math.floor(Number(patch.charges[k]) || 0)));
          if (v !== next.config.charges[k]) {
            next.config.charges[k] = v;
            changed = true;
          }
        }
      }
      if (patch.conditions && typeof patch.conditions === "object") {
        for (const [k, v] of Object.entries(patch.conditions)) {
          if (v === undefined || v === null) {
            if (k in next.config.conditions) {
              delete next.config.conditions[k];
              changed = true;
            }
          } else if (next.config.conditions[k] !== v) {
            next.config.conditions[k] = v;
            changed = true;
          }
        }
      }
      return changed ? { nextState: touch(next, now), changed: true } : { nextState: state, changed: false };
    }

    case COMMAND_TYPES.SET_NOTES: {
      const notes = typeof command.notes === "string" ? command.notes.slice(0, LIMITS.maxNoteLength) : "";
      if (notes === state.config.notes) return { nextState: state, changed: false };
      const next = cloneState(state);
      next.config.notes = notes;
      return { nextState: touch(next, now), changed: true };
    }

    case COMMAND_TYPES.REPLACE_BUILD: {
      if (!command.build || typeof command.build !== "object") {
        return { nextState: state, changed: false, error: "build object required." };
      }
      return { nextState: cloneState(command.build), changed: true };
    }

    default:
      return { nextState: state, changed: false, error: `Unknown command type: ${type}` };
  }
}
