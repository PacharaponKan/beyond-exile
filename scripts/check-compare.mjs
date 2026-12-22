import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseWeapon, getDps, parseOffhandItem, offhandExamples, examples } from "../src/compare-tools.mjs";

const dps = raw => getDps(parseWeapon(raw));
const rune = dps(readFileSync(new URL("../data/samples/rune-barb.txt", import.meta.url), "utf8"));
assert.equal(rune.total, 336.24);
assert.equal(rune.physical, 200.16);
assert.equal(rune.ele.toFixed(2), "136.08");
assert.equal(dps(examples[0]).total, 133.9);
assert.equal(dps("Physical Damage: 20-10\nAttacks per Second: 1"), null);
assert.equal(dps("Physical Damage: 10-20\nAttacks per Second: 0"), null);
assert.equal(dps("Physical Damage: 10-20\nChaos Damage: 2-4\nAttacks per Second: 2").total, 36);
for (const pair of Object.values(offhandExamples)) {
  for (const raw of pair) assert.ok(parseOffhandItem(raw).stats.size);
}
const [a,b] = offhandExamples.boots.map(raw => parseOffhandItem(raw).stats);
assert.equal(b.get("Fire Resistance").value - a.get("Fire Resistance").value, -15);
console.log("Compare checks passed");

import { createEmptyBuild } from "../core/schema.mjs";
import { comparisonRequest } from "../src/ui/gear-preview.mjs";
const build = createEmptyBuild();
build.character.className = "Ranger";
build.equipment.activeWeaponSet = 2;
build.equipment.slots["Weapon 1 Swap"] = {raw: examples[1]};
build.equipment.slots["Ring 1"] = {raw:"existing",importedRaw:"original"};
const snapshot = structuredClone(build);
const simulate = raw => Object.fromEntries(comparisonRequest(build,"Ring 1",raw).payload.items);
assert.equal(simulate("")["Ring 1"],"original");
assert.equal(simulate("new")["Ring 1"],"new");
assert.equal(simulate("new")["Weapon 1"],examples[1]);
assert.deepEqual(build,snapshot);
console.log("PoB2 preview isolation and weapon set checks passed");

import { compareSlots } from "../src/ui/gear-preview.mjs";
const gear=(type,base)=>`Item Class: ${type}\nRarity: Rare\nSample\n${base}\n--------\n30% increased Spell Damage\n+60 to maximum Mana`;
for (const [type,base] of [["Sceptres","Rattling Sceptre"],["Scepters","Rattling Scepter"],["Wands","Withered Wand"],["Staves","Ashen Staff"]]) {
  const raw=gear(type,base);
  assert.equal(dps(raw),null);
  assert.equal(compareSlots(raw,1)[0],"Weapon 1");
  assert.equal(compareSlots(raw,2)[0],"Weapon 1 Swap");
  assert.equal(parseOffhandItem(raw).stats.get("Spell Damage (ม็อด)").value,30);
}
assert.deepEqual(compareSlots(gear("Foci","Crystal Focus"),1),["Weapon 2"]);
assert.deepEqual(compareSlots(gear("Bows","Gemini Bow"),2),["Weapon 1 Swap"]);
assert.deepEqual(compareSlots(gear("Staves","Ashen Staff"),1),["Weapon 1"]);
assert.deepEqual(compareSlots(gear("Rings","Ruby Ring"),1),["Ring 1","Ring 2"]);
assert.equal(compareSlots("ประเภทไอเทม: คฑา\nระดับความหายาก: แรร์\nคทา\n--------\nสปิริต: 100",1)[0],"Weapon 1");
assert.equal(dps(examples.join("\n")),null);
assert.equal(dps(examples[0]+"\nUnidentified"),null);
assert.equal(dps("Physical Damage: 1-2\nAttacks per Second: 30%"),null);
assert.equal(dps("Elemental Damage: 1-3 (fire), 5-9 (cold) (augmented)\nAttacks per Second: 2").total,18);
const sceptre=gear("Sceptres","Rattling Sceptre")+"\nMinions deal 45% increased Damage\n15% increased Spirit";
assert.equal(parseOffhandItem(sceptre).stats.get("Minion Damage (ม็อด)").value,45);
assert.equal(parseOffhandItem(sceptre).stats.get("Spirit (ม็อด)").value,15);
console.log("Caster stats, slot targeting and invalid paste checks passed");
