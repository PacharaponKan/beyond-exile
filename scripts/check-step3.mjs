// Step 3 Automated Verification Suite — Passive Tree, Ascendancy, Weapon Set Passives,
// Calculation Result Schema v1, 4-Layer Inspector, Modifier Attribution, Stale & Offline Asset Handling.

import fs from "node:fs";
import assert from "node:assert/strict";
import { createEmptyBuild } from "../core/schema.mjs";
import { COMMAND_TYPES } from "../core/commands.mjs";
import { createBuildStore } from "../core/store.mjs";
import { createBuildRepository } from "../core/persistence.mjs";
import { buildCalculationRequest } from "../core/calc-adapter.mjs";
import { buildCalculationResultV1, PROVENANCE } from "../core/calc-result.mjs";
import { createPassiveTreeGraph } from "../src/tree-graph.mjs";
import { buildFourLayerInspector, groupModifierSources } from "../src/calc-inspector-utils.mjs";
import { createAssetRegistry } from "../src/assets/registry.mjs";
import { createAdapterChain } from "../src/assets/adapters.mjs";
import { createAssetResolver } from "../src/assets/resolver.mjs";

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    console.log(`PASS: ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
    console.error(`FAIL: ${name}\n  ${err.message}`);
  }
}

const treeData = JSON.parse(fs.readFileSync(new URL("../data/passive-tree.json", import.meta.url), "utf8"));
const assetData = JSON.parse(fs.readFileSync(new URL("../data/asset-registry.json", import.meta.url), "utf8"));
const graph = createPassiveTreeGraph(treeData);

// 1. Authoritative Passive Tree Data Integrity & Known Limitations
test("S3-01: Passive tree preserves PoB2 2e216b1 counts, 22-node drift & 23 unsupported variants", () => {
  assert.equal(graph.nodes.length, 5009);
  assert.equal(graph.edges.length, 5702);
  assert.equal(graph.counts.keystones, 38);
  assert.equal(graph.counts.notables, 1326);
  assert.equal(graph.counts.attributes, 305);
  assert.equal(graph.knownLimitations.seedDriftNodes, 22);
  assert.equal(graph.knownLimitations.unsupportedNonAttributeVariants, 23);
  assert.ok(graph.ascMedallions.has("Deadeye"));
  assert.equal(graph.getClassStartIds("Ranger")[0], 50459);
  assert.equal(graph.getAscendancyStartId("Deadeye"), 46990);
});

// 2. Shortest Valid Path BFS, Allocation & Disconnection Pruning on Deallocation
test("S3-02: Shortest valid path BFS, allocation, and disconnection pruning on deallocation", () => {
  const b = createEmptyBuild();
  b.character.className = "Ranger";
  b.character.ascendancy = "Deadeye";
  b.character.level = 82;
  const store = createBuildStore(b);

  // Path from Ranger start (50459) to Attack Speed (35660)
  const sp = graph.findShortestPath(35660, store.getState().passives.sets["1"].nodes, "Ranger", "Deadeye");
  assert.equal(sp.valid, true);
  assert.ok(sp.path.length >= 2 && sp.path[sp.path.length - 1] === 35660);

  store.dispatch({ type: COMMAND_TYPES.ALLOCATE_PASSIVE, nodeIds: sp.path, set: 1 });
  assert.equal(store.getState().passives.sets["1"].nodes.includes(35660), true);

  // Removing the first step adjacent to class start must prune the entire dangling chain!
  const firstStep = sp.path[0];
  const pruneGraph = graph.getPruneGraph("Ranger", "Deadeye");
  const prPreview = graph.previewDeallocate(firstStep, store.getState().passives.sets["1"].nodes, "Ranger", "Deadeye");
  assert.equal(prPreview.count, sp.path.length);

  store.dispatch({ type: COMMAND_TYPES.DEALLOCATE_PASSIVE, nodeId: firstStep, set: 1, prune: true }, { graph: pruneGraph });
  assert.equal(store.getState().passives.sets["1"].nodes.length, 0);
});

// 3. Weapon Set I / II Allocation Semantics
test("S3-03: Weapon Set I / II allocation isolation & Global classification", () => {
  const b = createEmptyBuild();
  b.character.className = "Ranger";
  b.character.ascendancy = "Deadeye";
  b.character.level = 82;
  const store = createBuildStore(b);

  // Allocate Evasion (13828) globally (both sets), Projectile Damage (56651) Set I only, Attribute (1140) Set II only
  store.dispatch({ type: COMMAND_TYPES.ALLOCATE_PASSIVE, nodeIds: [13828], set: 1 });
  store.dispatch({ type: COMMAND_TYPES.ALLOCATE_PASSIVE, nodeIds: [13828], set: 2 });
  store.dispatch({ type: COMMAND_TYPES.ALLOCATE_PASSIVE, nodeIds: [56651], set: 1 });
  store.dispatch({ type: COMMAND_TYPES.ALLOCATE_PASSIVE, nodeIds: [1140], set: 2 });

  const cls = graph.classifyWeaponSetNodes(store.getState());
  assert.equal(cls.global.has(13828), true);
  assert.equal(cls.set1Only.has(56651), true);
  assert.equal(cls.set2Only.has(1140), true);
  assert.equal(cls.counts.set1OnlyCount, 1);
  assert.equal(cls.counts.set2OnlyCount, 1);
  assert.equal(cls.counts.mainBudget, 81);
});

// 4. Ascendancy Allocation & Cross-Ascendancy Guard
test("S3-04: Ascendancy path allocation succeeds for Deadeye and rejects Pathfinder", () => {
  const spOk = graph.findShortestPath(30, [], "Ranger", "Deadeye"); // Gathering Winds
  assert.equal(spOk.valid, true);
  assert.equal(spOk.isAsc, true);
  assert.deepEqual(spOk.path, [3987, 30]);

  const spWrong = graph.findShortestPath(16, [], "Ranger", "Deadeye"); // Pathfinder node
  assert.equal(spWrong.valid, false);
  assert.equal(spWrong.reason, "wrong_ascendancy");
  assert.equal(spWrong.requiredAsc, "Pathfinder");
});

// 5. Attribute Choices (+5 STR/DEX/INT) & Unsupported Non-Attribute Variant Diagnostics
test("S3-05: Attribute travel choice sent to PoB2; unsupported non-attribute variant flagged in diagnostics", () => {
  const b = createEmptyBuild();
  b.character.className = "Ranger";
  b.character.ascendancy = "Deadeye";
  b.character.level = 82;
  const variantNode = graph.nodes.find(n => n.unsupportedVariant);
  assert.ok(variantNode, "Must have an unsupported variant node");

  b.passives.sets["1"].nodes = [13828, 1140, variantNode.id];
  b.passives.sets["1"].choices = { "1140": 2, [String(variantNode.id)]: 1 };

  const req = buildCalculationRequest(b, { nodeMetaById: graph.nodeMetaById });
  assert.equal(req.payload.nodeChoices["1140"], 2);
  assert.equal(req.payload.nodeChoices[String(variantNode.id)], undefined);
  assert.equal(req.diagnostics.unsupportedNodeChoices.length, 1);
  assert.equal(req.diagnostics.unsupportedNodeChoices[0].nodeId, variantNode.id);

  const summary = graph.summarizeAllocatedStats(b, 1);
  assert.equal(summary.attrTotals.dex, 5);
  assert.equal(summary.unsupportedVariants.length, 1);
});

// 6. Undo / Redo across Passive Allocations & Attribute Choice Changes
test("S3-06: Undo/Redo restores passive allocations and attribute choices cleanly", () => {
  const b = createEmptyBuild();
  b.character.className = "Ranger";
  b.character.level = 50;
  const store = createBuildStore(b);

  store.dispatch({ type: COMMAND_TYPES.ALLOCATE_PASSIVE, nodeIds: [13828, 1140], set: 1, choices: { "1140": 1 } });
  store.dispatch({ type: COMMAND_TYPES.CHANGE_NODE_CHOICE, nodeId: 1140, choice: 3, set: 1 });
  assert.equal(store.getState().passives.sets["1"].choices["1140"], 3);

  store.undo();
  assert.equal(store.getState().passives.sets["1"].choices["1140"], 1);

  store.undo();
  assert.equal(store.getState().passives.sets["1"].nodes.length, 0);

  store.redo();
  store.redo();
  assert.equal(store.getState().passives.sets["1"].nodes.length, 2);
  assert.equal(store.getState().passives.sets["1"].choices["1140"], 3);
});

// 7. Persistence & Build Switching Isolation
test("S3-07: Passive tree persists and isolates cleanly across multiple builds", () => {
  const mem = new Map();
  const storage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k)
  };
  const repo = createBuildRepository(storage);

  const b1 = createEmptyBuild({ name: "Deadeye Bow" });
  b1.character.className = "Ranger";
  b1.character.ascendancy = "Deadeye";
  b1.passives.sets["1"].nodes = [13828, 1140, 3987, 30];
  b1.passives.sets["1"].choices = { "1140": 2 };

  const b2 = createEmptyBuild({ name: "Warrior Slam" });
  b2.character.className = "Warrior";
  b2.passives.sets["1"].nodes = [];

  assert.equal(repo.save(b1).ok, true);
  assert.equal(repo.save(b2).ok, true);

  const load1 = repo.get(b1.meta.id);
  const load2 = repo.get(b2.meta.id);
  assert.deepEqual(load1.build.passives.sets["1"].nodes, [13828, 1140, 3987, 30]);
  assert.equal(load1.build.passives.sets["1"].choices["1140"], 2);
  assert.deepEqual(load2.build.passives.sets["1"].nodes, []);
});

// 8. Spatial Grid Query & Hit-Test Accuracy and Search
test("S3-08: Spatial grid hit-test finds Keystone Zealot's Oath & search ranks keystones first", () => {
  const zo = graph.byId.get(52);
  assert.equal(zo.name, "Zealot's Oath");
  const hit = graph.hitTest(zo.x + 15, zo.y - 10, 0.1);
  assert.equal(hit?.id, 52);

  const hits = graph.searchNodes("Zealot");
  assert.ok(hits.length >= 1 && hits[0].id === 52);
});

// 9. Calculation Result Schema v1 + Honest Provenance + Unknown != 0 + Partial Downgrade
test("S3-09: Calc Result v1 separates Raw Weapon DPS / Skill DPS / Avg-Mode & never replaces Unknown with 0", () => {
  const b = createEmptyBuild();
  b.character.className = "Ranger";
  b.character.ascendancy = "Deadeye";
  b.character.level = 82;
  b.equipment.slots["Weapon 1"] = { id: "w1", raw: "Rarity: Rare\nRune Barb\nDread Longsword\n", label: "Rune Barb" };

  const rawBridge = {
    engine: { name: "Path of Building 2 (WASM)" },
    part: "Base",
    level: 18,
    spell: false,
    showAverage: true,
    rawCombined: 404.85,
    total: 520.5,
    dps: 520.5,
    dot: 0,
    avg: 404.85,
    rate: 1.28,
    chance: 100,
    base: 5,
    crit: 7.5,
    multi: 200,
    weaponParts: { total: 188.4, physical: 150.2, elemental: 38.2, chaos: 0 },
    weaponMeta: { physMin: 70, physMax: 160, aps: 1.35, crit: 5.0 },
    hits: [{ kind: "Physical", low: 70, high: 160, inc: 120, more: 25, min: 190, max: 430, avg: 310, factor: 0.92 }],
    dots: [],
    enemyLevel: 82,
    enemyArmour: 1200,
    enemyResists: { Fire: 30, Cold: 30, Lightning: 30, Chaos: 0 },
    defence: {
      life: 1420,
      es: 120,
      arm: 480,
      eva: 960,
      evade: 42,
      block: 0,
      dr: 18,
      ehp: 3100,
      strength: 62,
      dex: 145,
      int: 40,
      mana: 320,
      regen: 12.5,
      spirit: 100,
      reserved: 30,
      free: 70,
      resist: [75, 75, 75, false],
      max: [2400, 5200, 5200, 5200, false]
    },
    supports: [{ name: "Rapid Attacks I", compatible: true }],
    unparsedItems: [],
    modifierSources: [
      { source: "Item:1:Rune Barb, Dread Longsword", name: "PhysicalDamage", type: "INC", value: 85, scope: "skill" },
      { source: "Tree:35660", name: "Speed", type: "INC", value: 3, scope: "player" },
      { source: "Tree:3987", name: "Speed", type: "INC", value: 4, scope: "player" },
      { source: "Config", name: "Damage", type: "MORE", value: 20, scope: "skill" },
      { source: "MysterySource", name: "Damage", type: "INC", value: 10, scope: "skill" }
    ]
  };

  const v1 = buildCalculationResultV1(rawBridge, {
    requestId: "calc-test1",
    requestKey: "k1",
    state: b,
    durationMs: 24.5
  });

  assert.equal(v1.valid, true);
  assert.equal(v1.completeness, PROVENANCE.POB2_CALCULATED);
  assert.equal(v1.offense.damagePerUse, 404.85);
  assert.equal(v1.offense.projectedDps, 520.5);
  assert.equal(v1.provenance.projectedDps, PROVENANCE.ESTIMATED);
  // Chaos resist was `false` (unknown/not reported) -> MUST be null, NEVER 0!
  assert.equal(v1.defense.resistances.Chaos, null);
  assert.equal(v1.defense.maxHitTaken.Chaos, null);

  // 4-Layer Inspector & Modifier Source Attribution
  const insp = buildFourLayerInspector(v1, "skillDps", { build: b, treeGraph: graph, isStale: true, rawBridge });
  assert.equal(insp.isStale, true);
  assert.equal(insp.layer1.provenance, PROVENANCE.POB2_CALCULATED);
  assert.ok(insp.layer2.steps.length >= 5);

  const groupKeys = insp.layer3.groups.map(g => g.key);
  assert.ok(groupKeys.includes("equipment"), "Equipment group present");
  assert.ok(groupKeys.includes("passive"), "Passive Tree group present");
  assert.ok(groupKeys.includes("ascendancy"), "Ascendancy group present for Deadeye #3987");
  assert.ok(groupKeys.includes("config"), "Config group present");
  assert.ok(groupKeys.includes("unattributed"), "Unverified source explicitly placed in unattributed");

  // Clickable nav targets verified
  const eqItem = insp.layer3.groups.find(g => g.key === "equipment").items[0];
  assert.deepEqual(eqItem.nav, { kind: "slot", slot: "Weapon 1" });
  const ascItem = insp.layer3.groups.find(g => g.key === "ascendancy").items[0];
  assert.deepEqual(ascItem.nav, { kind: "passive", nodeId: 3987 });

  // Chaos res inspector reports Unknown, NOT 0
  const chInsp = buildFourLayerInspector(v1, "chaosRes", { build: b, treeGraph: graph });
  assert.equal(chInsp.available, false);
  assert.equal(chInsp.layer1.formattedValue, "Unknown");
  assert.equal(chInsp.layer1.provenance, PROVENANCE.UNKNOWN);

  // Partial completeness when unsupported node choice exists
  const v1Partial = buildCalculationResultV1(rawBridge, {
    requestId: "calc-test2",
    state: b,
    unsupportedNodeChoices: [{ nodeId: 635, name: "Lessons in War", choice: 1 }]
  });
  assert.equal(v1Partial.completeness, PROVENANCE.PARTIAL);
});

// 10. Asset Provider Passive Node Icon Resolution + Offline Fallback
test("S3-10: Asset Provider resolves passive icon via adapter & degrades cleanly offline", () => {
  const reg = createAssetRegistry(assetData);
  const adapters = createAdapterChain();
  const resolver = createAssetResolver(reg, adapters);

  const online = resolver.resolve({ type: "passive", nodeId: 52, icon: "Art/2DArt/SkillIcons/passives/liferegentoenergyshield" });
  assert.equal(online.status, "matched");
  assert.equal(online.providerId, "poe2db-cdn");
  assert.match(online.url, /^https:\/\/cdn\.poe2db\.tw\/image\/Art\/2DArt\/SkillIcons\/passives\/liferegentoenergyshield\.webp$/);

  resolver.setOffline(true);
  const offline = resolver.resolve({ type: "passive", nodeId: 52, icon: "Art/2DArt/SkillIcons/passives/liferegentoenergyshield" });
  assert.equal(offline.status, "offline_fallback");
  assert.equal(offline.url, null);
  assert.equal(offline.providerId, "svg-fallback");
});

const failed = results.filter(r => !r.ok);
console.log(`\nStep 3 checks: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length) process.exit(1);
