import { createRequire } from "node:module";
import { writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const { chromium } = createRequire(import.meta.url)("playwright");
process.env.PORT = "4978";
await import("../server.mjs");
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || "msedge"});
try {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(data, ...args) {
      if (data?.character) window.firstRequest ??= data;
      return post.call(this, data, ...args);
    };
  });
  await page.goto("http://127.0.0.1:4978/");
  await page.waitForFunction(() => window.__wnp?.getEngineState() === "ready" && window.__wnp.getCalcV1()?.valid);
  const snapshot = await page.evaluate(() => ({payload:window.firstRequest, result:window.__wnp.getCalc()}));
  if (!snapshot.payload || !snapshot.result) throw Error("Missing starter calculation");
  const hash = createHash("sha256");
  for (const file of ["pob-worker.js","glue.wasm","pob-core.bin"]) {
    const raw = readFileSync("public/engine/"+file);
    hash.update(file.endsWith(".js") ? raw.toString().replaceAll("\r\n","\n") : raw);
  }
  snapshot.engine = hash.digest("hex");
  writeFileSync("src/starter-result.json", JSON.stringify(snapshot)+"\n");
} finally {
  await browser.close();
}
process.exit(0);
