// Step 2 Comprehensive Automated Verification Suite (`D:\Poe2`)
// Covers: Asset Resolution, Missing Assets, Incorrect Mapping, Provider Failure, Offline Fallback,
// Skill/Support Commands, Weapon Set Switching, Combat Config & Diagnostics, Undo/Redo, Persistence.

import assert from "node:assert/strict";
import fs from "node:fs";
import { createEmptyBuild, stableId } from "../core/schema.mjs";
import { COMMAND_TYPES } from "../core/commands.mjs";
import { createBuildStore } from "../core/store.mjs";
import { createBuildRepository, createMemoryStorage } from "../core/persistence.mjs";
import { buildCalculationRequest } from "../core/calc-adapter.mjs";
import { buildEngineConfig, CONFIG_PROFILES } from "../core/config-registry.mjs";
import { createAssetRegistry } from "../src/assets/registry.mjs";
import { createAdapterChain } from "../src/assets/adapters.mjs";
import { createAssetResolver } from "../src/assets/resolver.mjs";

const regData = JSON.parse(fs.readFileSync(new URL("../data/asset-registry.json", import.meta.url), "utf8"));
const gemsData = JSON.parse(fs.readFileSync(new URL("../data/gems.json", import.meta.url), "utf8"));

const registry = createAssetRegistry(regData);
const adapters = createAdapterChain();
const resolver = createAssetResolver(registry, adapters);

// 1. Asset Resolution — Base Items, Uniques, Skill Gems, Support Gems, GGG Static
const swordRes = resolver.resolve({ type: "item", rarity: "Rare", name: "Rune Barb", baseType: "Dread Longsword" });
assert.equal(swordRes.status, "matched");
assert.equal(swordRes.record.id, "Metadata/Items/Weapons/TwoHandWeapons/TwoHandSwords/FourTwoHandSword15");
assert.ok(swordRes.url.includes("2HSword15.webp"));

const uniqRes = resolver.resolve({ type: "item", rarity: "Unique", name: "Death's Harp", baseType: "Dualstring Bow" });
assert.equal(uniqRes.status, "matched");
assert.equal(uniqRes.kind, "unique");
assert.ok(uniqRes.url.includes("Uniques/DeathsHarp.webp"));

const activeGemRes = resolver.resolve({ type: "gem", gameId: "Metadata/Items/Gems/SkillGemChargedSlash", name: "Charged Slash" });
assert.equal(activeGemRes.status, "matched");
assert.equal(activeGemRes.matchBy, "gameId");
assert.ok(activeGemRes.url.includes("DuelistLightningAssault.webp"));

const supGemRes = resolver.resolve({ type: "gem", name: "Rapid Attacks I" });
assert.equal(supGemRes.status, "matched");
assert.ok(supGemRes.url.includes("FasterAttack.webp"));

const gggRes = resolver.resolve({ type: "static", staticId: "GGGStatic/Currency/wisdom" });
assert.equal(gggRes.status, "matched");
assert.equal(gggRes.providerId, "ggg-static");
assert.ok(gggRes.url.startsWith("https://web.poecdn.com/gen/image/"));

// 2. Missing Assets -> clean missing status + svg-fallback
const missingRes = resolver.resolve({ type: "item", rarity: "Rare", name: "Fake", baseType: "Nonexistent Laser Sword" });
assert.equal(missingRes.status, "missing");
assert.equal(missingRes.providerId, "svg-fallback");
assert.equal(missingRes.url, null);

// 3. Incorrect Unique Mapping -> MUST NOT guess another unique; falls back cleanly to Base Type!
const badUniq = resolver.resolve({ type: "item", rarity: "Unique", name: "Fake Unmapped Unique", baseType: "Rawhide Belt" });
assert.equal(badUniq.status, "fallback_base");
assert.equal(badUniq.kind, "base");
assert.ok(badUniq.url.includes("Basetypes/Belt01.webp"));

// 4. Provider Failure -> falls through to secondary artPath or SVG fallback without loop!
const ice1 = resolver.resolve({ type: "gem", gameId: "Metadata/Items/Gems/SkillGemIceNova", name: "Ice Nova" });
assert.ok(ice1.candidates.length >= 2, "Expected primary + fallback art candidates for Ice Nova");
resolver.markUrlFailed(ice1.candidates[0].url);
const ice2 = resolver.resolve({ type: "gem", gameId: "Metadata/Items/Gems/SkillGemIceNova", name: "Ice Nova" });
assert.equal(ice2.url, ice1.candidates[1].url, "Expected secondary fallback URL after primary failed");
resolver.markUrlFailed(ice2.url);
const ice3 = resolver.resolve({ type: "gem", gameId: "Metadata/Items/Gems/SkillGemIceNova", name: "Ice Nova" });
assert.equal(ice3.url, null);
assert.equal(ice3.providerId, "svg-fallback");
resolver.clearCache();

// 5. Offline Fallback -> zero external URLs returned when offline!
resolver.setOffline(true);
const offRes = resolver.resolve({ type: "item", rarity: "Unique", name: "Death's Harp", baseType: "Dualstring Bow" });
assert.equal(offRes.status, "offline_fallback");
assert.equal(offRes.url, null);
assert.equal(offRes.providerId, "svg-fallback");
resolver.setOffline(false);

// 6. Gems Catalog Integrity (PoB2 + RePoE + Skill Resolution Registry)
assert.ok(gemsData.activeCount > 500 && gemsData.supportCount > 600);
const cs = gemsData.gems.find(g => g.name === "Charged Slash");
assert.deepEqual(cs.parts.map(p => p.label), ["Base", "Readied Spin", "Projectiles"]);

// 7. Skill Selection, Support Selection, Weapon Set Switching, Combat Config, Undo/Redo & Persistence
const b = createEmptyBuild();
b.character.name = "Step2Test";
b.character.className = "Ranger";
b.character.ascendancy = "Deadeye";
b.character.level = 82;
const store = createBuildStore(b);

const grpId = stableId("grp");
store.dispatch({
  type: COMMAND_TYPES.CHANGE_SKILL,
  op: "upsert",
  setMain: true,
  group: { id: grpId, enabled: true, weaponSet: 1, activePartId: "Base", activePartName: "Base", gems: [{ name: "Charged Slash", level: 18, quality: 0, enabled: true }] }
});
store.dispatch({ type: COMMAND_TYPES.CHANGE_SUPPORT_GEM, op: "add", groupId: grpId, gem: { name: "Rapid Attacks I", level: 18, quality: 0, enabled: true } });
store.dispatch({ type: COMMAND_TYPES.CHANGE_SKILL, op: "setPart", groupId: grpId, partId: "Readied Spin", partName: "Readied Spin" });
store.dispatch({ type: COMMAND_TYPES.CHANGE_WEAPON_SET, weaponSet: 2 });
store.dispatch({
  type: COMMAND_TYPES.CHANGE_COMBAT_CONFIG,
  patch: {
    enemyType: CONFIG_PROFILES.bossing.patch.enemyType,
    enemyLevel: 82,
    enemyResist: { fire: 50 },
    charges: { frenzy: 3 },
    conditions: { buffOnslaught: true, conditionEnemyShocked: true, conditionShockEffect: 20 }
  }
});

const req1 = buildCalculationRequest(store.getState());
assert.equal(req1.payload.skill, "Charged Slash");
assert.equal(req1.payload.part, "Readied Spin");
assert.deepEqual(req1.payload.links, ["Rapid Attacks I"]);
assert.equal(req1.payload.config.enemyIsBoss, "Boss");
assert.equal(req1.payload.config.buffOnslaught, true);
assert.equal(req1.payload.config.conditionEnemyShocked, true);
assert.equal(req1.payload.config.overrideFrenzyCharges, 3);

// Conflict detection check (Full Life + Low Life)
const conflictReport = buildEngineConfig({ conditions: { conditionFullLife: true, conditionLowLife: true } });
assert.ok(conflictReport.warnings.some(w => /Conflicting/i.test(w)));

// Undo/Redo + Persistence round-trip
store.undo(); // reverts combat config
const reqUndo = buildCalculationRequest(store.getState());
assert.equal(reqUndo.payload.config, undefined);
assert.notEqual(req1.requestKey, reqUndo.requestKey);
store.redo(); // restores combat config
const reqRedo = buildCalculationRequest(store.getState());
assert.equal(reqRedo.requestKey, req1.requestKey);

const repo = createBuildRepository(createMemoryStorage());
assert.equal(repo.save(store.getState()).ok, true);
const loaded = repo.get(b.meta.id).build;
assert.equal(loaded.skills.groups[0].activePartName, "Readied Spin");
assert.equal(loaded.config.conditions.buffOnslaught, true);

console.log("CHECK_STEP2_PASS: 7/7 test groups passed");
