import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const asset = name => new URL("../public/engine/" + name, import.meta.url);
const write = process.argv.includes("--build");
const files = JSON.parse(gunzipSync(readFileSync(asset("pob.bin"))));
function verify(name, expected) {
  if (write) writeFileSync(asset(name), gzipSync(JSON.stringify(expected), { level: 9 }));
  const bytes = readFileSync(asset(name));
  assert.deepEqual(JSON.parse(gunzipSync(bytes)), expected, name);
  return createHash("sha256").update(bytes).digest("hex");
}
// The headless engine opens tree.lua. The matching tree.json is export data.
for (const path of Object.keys(files)) {
  if (/^src\/TreeData\/[01]_\d+\/tree\.json$/.test(path)) delete files[path];
  // Export tools and trade-site query descriptions are outside the calculation bridge.
  if (/^src\/(Export\/|Data\/(StatDescriptions\/|QueryMods\.lua$))/.test(path)) delete files[path];
  const version = path.match(/^src\/TreeData\/(0_[1-5])\/tree\.lua$/)?.[1];
  if (version) {
    verify("tree-" + version + ".bin", { [path]: files[path] });
    delete files[path];
  }
}
const hash = verify("pob-core.bin", files);
const core = readFileSync(asset("pob-core.bin"));
for (let i = 0; i < 5; i++) {
  const part = asset("pob-core-" + i + ".bin");
  const bytes = core.subarray(Math.floor(i * core.length / 5), Math.floor((i + 1) * core.length / 5));
  if (write) writeFileSync(part, bytes);
  assert.ok(readFileSync(part).equals(bytes), "Outdated chunk " + i);
}
const worker = asset("pob-worker.js");
const source = readFileSync(worker, "utf8");
const pattern = /const bundleVersion = "([a-f0-9]+)"/;
if (write) writeFileSync(worker, source.replace(pattern, 'const bundleVersion = "' + hash + '"'));
assert.equal(readFileSync(worker, "utf8").match(pattern)?.[1], hash, "Run node scripts/check-engine-cache.mjs --build");
const html = new URL("../index.html", import.meta.url);
const marker = /const version = "([a-f0-9]{64})"/;
if (write) writeFileSync(html, readFileSync(html, "utf8").replace(marker, 'const version = "' + hash + '"'));
assert.equal(readFileSync(html, "utf8").match(marker)?.[1], hash);
console.log("PoB2 core and legacy trees match pob.bin");
