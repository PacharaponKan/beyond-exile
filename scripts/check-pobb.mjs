import assert from "node:assert/strict";
import { pobbId } from "../src/pobb-link.mjs";
import { loadPobb } from "../core/pobb-fetch.mjs";
import { buildCalculationRequest } from "../core/calc-adapter.mjs";
import { createEmptyBuild } from "../core/schema.mjs";
for (const link of ["https://pobb.in/abc_D-1", "pobb.in/abc_D-1/raw", "https://pobb.in/abc_D-1/?share=1#gear"])
  assert.equal(pobbId(link),"abc_D-1");
for (const link of ["https://pobb.in.example.org/id","https://pobb.in/../other","https://pobb.in/a%2Fb","https://other.example/a","https://pobb.in/"])
  assert.equal(pobbId(link),null);
assert.equal((await loadPobb("x/y",assert.fail)).status,400);
assert.deepEqual(await loadPobb("ab-c",async (url,opts)=>{
  assert.equal(url,"https://pobb.in/ab-c/raw");
  assert.equal(opts.redirect,"error");
  return new Response("eN_test==\n");
}),{status:200,code:"eN_test=="});
for(const status of [404,429]) assert.equal((await loadPobb("abc",async()=>new Response("",{status}))).status,status);
assert.equal((await loadPobb("abc",async()=>new Response("<html>"))).status,502);
assert.equal((await loadPobb("abc",async()=>new Response("a".repeat(7000001)))).status,413);
const build=createEmptyBuild();
build.character.className="Ranger";
build.gameData.treeVersion="0_5";
assert.equal(buildCalculationRequest(build).payload.treeVersion,"0_5");
console.log("PoBB import checks passed");
