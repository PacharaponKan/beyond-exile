import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const asset = name => readFileSync(new URL("../public/engine/" + name, import.meta.url));
const hash = createHash("sha256").update(asset("pob.bin")).digest("hex");
const version = asset("pob-worker.js").toString().match(/const bundleVersion = "([a-f0-9]+)"/)?.[1];
assert.equal(version, hash, "Update bundleVersion in pob-worker.js when replacing pob.bin");
console.log("PoB2 cache version matches bundle");
