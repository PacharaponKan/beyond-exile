export const SCHEMA_VERSION = 2;

export const STORAGE_KEYS = Object.freeze({
  builds: "wraeclast-builds-v2",
  activeBuildId: "wraeclast-active-build-v2",
  recovery: "wraeclast-recovery-v2",
  migrationLog: "wraeclast-migration-log-v2"
});

export const LEGACY_KEYS = Object.freeze({
  character: "wraeclast-character-v1",
  skills: "wraeclast-skills-v1",
  grantedLinks: "wraeclast-granted-links",
  planner: "wraeclast-planner-v1",
  stash: "wraeclast-equipment-stash-v1",
  library: "wraeclast-library-v1",
  pob: "wraeclast-pob-v1"
});

// Standalone tools/preferences NOT owned by Build State v2.
export const STANDALONE_LEGACY_KEYS = Object.freeze([
  "wraeclast-language",
  "wraeclast-toolkit-v1",
  "wraeclast-toolkit-base-level",
  "wraeclast-toolkit-offhand"
]);

export const SLOT_NAMES = Object.freeze([
  "Weapon 1",
  "Weapon 2",
  "Weapon 1 Swap",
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

export const LEGACY_SLOT_TO_POB = Object.freeze({
  main: "Weapon 1",
  off: "Weapon 2",
  helm: "Helmet",
  body: "Body Armour",
  gloves: "Gloves",
  boots: "Boots",
  neck: "Amulet",
  left: "Ring 1",
  right: "Ring 2",
  belt: "Belt"
});

export const POB_SLOT_TO_LEGACY = Object.freeze(
  Object.fromEntries(Object.entries(LEGACY_SLOT_TO_POB).map(([k, v]) => [v, k]))
);

export const WEAPON_SET_SLOTS = Object.freeze({
  1: Object.freeze({ main: "Weapon 1", off: "Weapon 2" }),
  2: Object.freeze({ main: "Weapon 1 Swap", off: "Weapon 2 Swap" })
});

export const LIMITS = Object.freeze({
  maxItemTextLength: 24000,
  maxSkillGroups: 250,
  maxGemsPerGroup: 12,
  maxNameLength: 120,
  maxNoteLength: 50000,
  maxHistory: 100,
  minLevel: 1,
  maxLevel: 100,
  minQuality: 0,
  maxQuality: 99
});

// Known baseline provenance captured during Phase 00/01 audit (2026-12-19).
// Do NOT guess missing commit SHAs or resolve seed vs live tree drift by assumption.
export const DEFAULT_PROVENANCE = Object.freeze({
  gameVersion: "1.0.0c Hotfix 5",
  hotfixEquivalence: "UNVERIFIED",
  baseDataVersion: "1.0.0.4.3",
  baseDataSource: "RePoE (embedded seed in index.html)",
  baseDataCommit: null,
  treeVersion: "1_0",
  treeDataSource: "PathOfBuildingCommunity/PathOfBuilding-PoE2 TreeData (embedded seed)",
  treeCommit: null,
  treeSeedNodeCount: 4987,
  treeLiveNodeCountObserved: 5009,
  treeSeedDriftNodes: 22,
  pobCommit: "2e216b11fc941eb494bbd5ac59c4d72723766a0d",
  engineVersion: "PoB2-Wasmoon-Lua5.4",
  dataGeneratedAt: "2026-12-19T10:33:35.107Z",
  schemaVersion: SCHEMA_VERSION
});
