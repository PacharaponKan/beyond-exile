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
