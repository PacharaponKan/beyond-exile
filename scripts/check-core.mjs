// Headless smoke & contract check for D:\Poe2 Slice 1 core + item parser + compare math.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createEmptyBuild } from "../core/schema.mjs";
import { COMMAND_TYPES } from "../core/commands.mjs";
import { createBuildStore } from "../core/store.mjs";
import { createBuildRepository, createMemoryStorage } from "../core/persistence.mjs";
import { parseItemText, isItemValidForSlot } from "../src/item-parser.mjs";
import { compareParsedItems } from "../src/item-compare.mjs";

// 1. Real PoE2 Ctrl+Alt+C Rune Barb fixture
const runeBarbRaw = fs.readFileSync(new URL("../data/samples/rune-barb.txt", import.meta.url), "utf8");
const rb = parseItemText(runeBarbRaw);
assert.equal(rb.rarity, "Rare");
assert.equal(rb.name, "Rune Barb");
assert.equal(rb.baseType, "Dread Longsword");
assert.equal(rb.hasAdvancedMeta, true);
assert.equal(rb.prefixes.length, 4); // 3 prefix affixes; Reaver's is a 2-line hybrid mod!
assert.equal(rb.suffixes.length, 3);
assert.equal(rb.prefixes[0].tier, 3);
assert.equal(rb.runes.length, 2);
assert.equal(rb.implicits.length, 1);
assert.ok(Math.abs(rb.weaponDps.total - 336.24) < 0.1, `Expected ~336.24 DPS, got ${rb.weaponDps.total}`);
assert.equal(isItemValidForSlot(rb, "Weapon 1"), true);
assert.equal(isItemValidForSlot(rb, "Helmet"), false);

// 2. Plain paste without Ctrl+Alt+C must NOT fabricate affix tiers!
const plain = parseItemText("Item Class: Rings\nRarity: Magic\nSapphire Ring\n--------\n+24% to Cold Resistance");
assert.equal(plain.hasAdvancedMeta, false);
assert.equal(plain.explicits[0].tier, null);

// 3. Untyped Elemental Damage preserved without inventing subtypes
const untyped = parseItemText("Item Class: Bows\nRarity: Normal\nCrude Bow\n--------\nElemental Damage: 10-20\nAttacks per Second: 1.50");
assert.equal(untyped.weaponDps.hasUntypedElemental, true);
assert.equal(untyped.weaponDps.untypedElemental, 22.5);
assert.equal(untyped.weaponDps.fire, 0);

// 4. Item comparison delta
const cand = parseItemText("Item Class: Two Hand Swords\nRarity: Rare\nTest Blade\nDread Longsword\n--------\nPhysical Damage: 100-200\nAttacks per Second: 1.50");
const diffs = compareParsedItems(cand, rb);
assert.ok(diffs.some(r => r.label === "Weapon DPS" && r.diff < 0));

// 5. Build Store v2 + Undo/Redo + Persistence round-trip
const mem = createMemoryStorage();
const repo = createBuildRepository(mem);
const b = createEmptyBuild();
b.character.name = "Tester";
b.character.className = "Ranger";
b.character.level = 82;
const store = createBuildStore(b);
store.dispatch({ type: COMMAND_TYPES.EQUIP_ITEM, slot: "Weapon 1", item: { id: "w1", raw: runeBarbRaw, importedRaw: runeBarbRaw, label: "Rune Barb" } });
assert.equal(store.getState().equipment.slots["Weapon 1"].label, "Rune Barb");
store.dispatch({ type: COMMAND_TYPES.CHANGE_WEAPON_SET, weaponSet: 2 });
assert.equal(store.getState().equipment.activeWeaponSet, 2);
store.undo();
assert.equal(store.getState().equipment.activeWeaponSet, 1);
assert.equal(repo.save(store.getState()).ok, true);
assert.equal(repo.get(b.meta.id).build.equipment.slots["Weapon 1"].label, "Rune Barb");

console.log("CHECK_CORE_PASS: 5/5 checks passed");
