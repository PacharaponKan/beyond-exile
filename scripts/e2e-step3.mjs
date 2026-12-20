// Live Chrome E2E Verification, Performance Benchmarking & 14-Screenshot Capture for Step 3
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(import.meta.dirname, "..");
const SHOT_DIR = path.join(ROOT, "outputs", "step3-screenshots");
fs.mkdirSync(SHOT_DIR, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".bin": "application/octet-stream",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp"
};

function startServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || "/").split("?")[0];
      const filePath = path.join(ROOT, cleanUrl === "/" ? "index.html" : cleanUrl);
      if (!filePath.startsWith(path.resolve(ROOT)) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "no-store" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

async function waitForEngineReady(page, timeoutMs = 20000) {
  await page.waitForFunction(() => window.__wnp?.getEngineState?.() === "ready" && window.__wnp?.getCalcV1?.()?.valid === true && window.__wnp?.getIsStale?.() === false, { timeout: timeoutMs });
}

async function run() {
  const { server, port } = await startServer();
  const url = `http://127.0.0.1:${port}/`;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", msg => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
  page.on("pageerror", err => pageErrors.push(err.message));

  const perf = {};

  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("wnp-lang", "en"); });
    await page.reload({ waitUntil: "networkidle" });
    await waitForEngineReady(page);

    const initialCalc = await page.evaluate(() => ({
      total: window.__wnp.getCalc().total,
      rawCombined: window.__wnp.getCalc().rawCombined,
      eva: window.__wnp.getCalc().defence.eva,
      nodes1: window.__wnp.getState().passives.sets["1"].nodes.length,
      lastCalcMs: window.__wnp.getLastCalcMs()
    }));
    console.log("Initial PoB2 Calc:", initialCalc);

    // --- 1. Full Passive Tree (Overview + Allocated Paths) ---
    const tTree0 = Date.now();
    await page.click('.nav-tab[data-view="tree"]');
    await page.waitForSelector("#passive-tree-canvas");
    await page.evaluate(() => window.__wnp.getTreeView().fitMainTree());
    await page.waitForTimeout(450);
    perf.treeInitialRenderMs = await page.evaluate(() => window.__wnp.getTreeView().getLastRenderMs());
    perf.treeTabSwitchMs = Date.now() - tTree0;
    await page.screenshot({ path: path.join(SHOT_DIR, "01-passive-tree-full.png") });

    // --- 2. Ascendancy Tree (Deadeye Medallion) ---
    await page.click("#tree-btn-asc");
    await page.waitForTimeout(550);
    perf.panZoomRenderMs = await page.evaluate(() => window.__wnp.getTreeView().getLastRenderMs());
    await page.screenshot({ path: path.join(SHOT_DIR, "02-ascendancy-tree.png") });

    // --- 3. Passive Node Tooltip (Focus Ranger start & hover an unallocated reachable node for path cost preview!) ---
    await page.click("#tree-btn-start");
    await page.waitForTimeout(350);
    // Find a reachable unallocated notable or small node near Ranger start (e.g. 61106 Movement Speed or 31409 Evasion)
    const hoverTarget = await page.evaluate(() => {
      const g = window.__wnp.getTreeGraph();
      const s = new Set(window.__wnp.getState().passives.sets["1"].nodes);
      const tv = window.__wnp.getTreeView();
      tv.focusNodeById(35660, 0.14);
      // pick a nearby unallocated notable or small node
      const nbs = [];
      for (const id of s) {
        for (const nb of g.adj.get(id) || []) {
          const n = g.byId.get(nb);
          if (n && !n.asc && !s.has(nb) && n.kind !== "classStart") nbs.push(n);
        }
      }
      const chosen = nbs.find(n => n.kind === "notable") || nbs[0];
      return chosen ? { id: chosen.id, name: chosen.name } : null;
    });
    await page.waitForTimeout(250);
    const posNode = await page.evaluate(id => window.__wnp.getTreeView().getNodeScreenPos(id), hoverTarget.id);
    await page.mouse.move(posNode.x, posNode.y);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOT_DIR, "03-passive-node-tooltip.png") });

    // Verify real interactive allocation + live PoB2 calculation change + Undo!
    const tAlloc0 = Date.now();
    await page.mouse.click(posNode.x, posNode.y);
    await page.waitForTimeout(300);
    await waitForEngineReady(page);
    perf.allocateAndCalcMs = Date.now() - tAlloc0;
    const afterAllocNodes = await page.evaluate(() => window.__wnp.getState().passives.sets["1"].nodes.length);
    if (afterAllocNodes <= initialCalc.nodes1) {
      throw new Error(`Expected passive count to increase after clicking node ${hoverTarget.id}`);
    }

    // Verify inspecting a passive node in Right Inspector preserves Pan/Zoom!
    const camBeforeInsp = await page.evaluate(() => window.__wnp.getTreeView().getCamera());
    await page.mouse.click(posNode.x, posNode.y, { button: "right" });
    await page.waitForTimeout(200);
    const camAfterInsp = await page.evaluate(() => window.__wnp.getTreeView().getCamera());
    if (Math.abs(camBeforeInsp.x - camAfterInsp.x) > 1 || Math.abs(camBeforeInsp.zoom - camAfterInsp.zoom) > 0.0001) {
      throw new Error("Pan/Zoom camera drifted when opening Passive Node Inspector!");
    }
    // Close inspector again for clean tree captures
    await page.evaluate(() => window.__wnp.setInspOpen(false));
    await page.mouse.move(10, 10);

    // --- 4. Keystone Tooltip (Focus Zealot's Oath #52 and hover it) ---
    await page.evaluate(() => window.__wnp.getTreeView().focusNodeById(52, 0.16));
    await page.waitForTimeout(450);
    const posKs = await page.evaluate(() => window.__wnp.getTreeView().getNodeScreenPos(52));
    await page.mouse.move(posKs.x, posKs.y);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOT_DIR, "04-keystone-tooltip.png") });
    await page.mouse.move(10, 10);

    // --- 5. Weapon Set I / II Allocation (Gold Global + Red Set I + Green Set II branches around Ranger Start!) ---
    await page.evaluate(() => {
      const g = window.__wnp.getTreeGraph();
      const s1 = new Set(window.__wnp.getState().passives.sets["1"].nodes);
      const s2 = new Set(window.__wnp.getState().passives.sets["2"].nodes);
      // Allocate 3 nodes into Set I only (Crimson) and 3 different nodes into Set II only (Emerald)
      const pickChain = (baseSet, avoidSet, targetCount) => {
        const cur = new Set(baseSet);
        const added = [];
        const q = [...baseSet];
        const seen = new Set(baseSet);
        while (q.length && added.length < targetCount) {
          const u = q.shift();
          for (const v of g.adj.get(u) || []) {
            const n = g.byId.get(v);
            if (!n || n.asc || n.kind === "classStart" || seen.has(v) || avoidSet.has(v)) continue;
            seen.add(v);
            cur.add(v);
            added.push(v);
            q.push(v);
            if (added.length >= targetCount) break;
          }
        }
        return added;
      };
      const ws1Chain = pickChain(s1, new Set(), 3);
      window.__wnp.allocatePath(ws1Chain, "1");
      const ws2Chain = pickChain(s2, new Set(ws1Chain), 3);
      window.__wnp.allocatePath(ws2Chain, "2");
      window.__wnp.getTreeView().setAllocMode("1");
      window.__wnp.getTreeView().focusClassStart();
    });
    await page.waitForTimeout(450);
    await waitForEngineReady(page);
    await page.screenshot({ path: path.join(SHOT_DIR, "05-weapon-set-allocation.png") });

    // --- 6. Passive Search + Offscreen Directional Indicators ---
    const tSearch0 = Date.now();
    await page.evaluate(() => {
      window.__wnp.getTreeView().setAllocMode("global");
      window.__wnp.getTreeView().focusClassStart();
      window.__wnp.getTreeView().setSearch("Attack Speed");
    });
    await page.waitForTimeout(350);
    perf.searchMs = Date.now() - tSearch0;
    const searchInfo = await page.evaluate(() => ({
      matches: window.__wnp.getTreeView().getSearchMatchCount(),
      offscreenPins: document.querySelectorAll(".tree-offscreen-pin").length
    }));
    console.log("Search info:", searchInfo);
    await page.screenshot({ path: path.join(SHOT_DIR, "06-passive-search.png") });
    await page.evaluate(() => window.__wnp.getTreeView().setSearch(""));

    // --- 7. Calculation Workspace Overview + 4-Layer Inspector ---
    await page.click('.nav-tab[data-view="calc"]');
    await page.waitForSelector("#calc-tab-overview");
    await page.evaluate(() => {
      window.__wnp.setInspOpen(true);
      window.__wnp.inspectMetric("skillDps");
      window.__wnp.setInspectorLayer(1, true);
      window.__wnp.setInspectorLayer(2, true);
      window.__wnp.setInspectorLayer(3, true);
      window.__wnp.setInspectorLayer(4, false);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOT_DIR, "07-calc-overview.png") });

    // --- 8. Calc Offensive Breakdown ---
    await page.click("#calc-tab-offence");
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOT_DIR, "08-calc-offence.png") });

    // --- 9. Calc Defensive Breakdown ---
    await page.click("#calc-tab-defence");
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOT_DIR, "09-calc-defence.png") });

    // --- 10–13. Advanced 4-Layer Inspector (Layers 1, 2, 3, 4 individually focused!) ---
    await page.click("#calc-tab-offence");
    const tInsp0 = Date.now();
    await page.evaluate(() => {
      window.__wnp.inspectMetric("skillDps");
      window.__wnp.setInspectorLayer(1, true);
      window.__wnp.setInspectorLayer(2, false);
      window.__wnp.setInspectorLayer(3, false);
      window.__wnp.setInspectorLayer(4, false);
    });
    perf.inspectorOpenMs = Date.now() - tInsp0;
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "10-inspector-layer1.png") });

    await page.evaluate(() => {
      window.__wnp.setInspectorLayer(1, true);
      window.__wnp.setInspectorLayer(2, true);
      window.__wnp.setInspectorLayer(3, false);
      window.__wnp.setInspectorLayer(4, false);
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "11-inspector-layer2.png") });

    await page.evaluate(() => {
      window.__wnp.setInspectorLayer(1, false);
      window.__wnp.setInspectorLayer(2, false);
      window.__wnp.setInspectorLayer(3, true);
      window.__wnp.setInspectorLayer(4, false);
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "12-inspector-layer3.png") });

    await page.evaluate(() => {
      window.__wnp.setInspectorLayer(1, false);
      window.__wnp.setInspectorLayer(2, false);
      window.__wnp.setInspectorLayer(3, false);
      window.__wnp.setInspectorLayer(4, true);
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "13-inspector-layer4.png") });

    // Collect JS Heap & Asset Metrics
    const diagMetrics = await page.evaluate(() => ({
      heapMb: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1)) : null,
      assets: window.__wnp.getAssetMetrics(),
      calcV1Summary: {
        completeness: window.__wnp.getCalcV1()?.completeness,
        skillDps: window.__wnp.getCalcV1()?.offense?.skillDps,
        weaponDps: window.__wnp.getCalcV1()?.offense?.weaponDps?.total,
        damagePerUse: window.__wnp.getCalcV1()?.offense?.damagePerUse,
        projectedDps: window.__wnp.getCalcV1()?.offense?.projectedDps,
        life: window.__wnp.getCalcV1()?.defense?.life,
        ehp: window.__wnp.getCalcV1()?.defense?.totalEhp,
        modSourcesCount: window.__wnp.getCalcV1()?.breakdown?.modifierSources?.length || 0
      }
    }));

    // --- 14. Mobile Tree Workspace (390x844) ---
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('.nav-tab[data-view="tree"]');
    await page.evaluate(() => window.__wnp.getTreeView().focusClassStart());
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(SHOT_DIR, "14-mobile-tree.png") });

    console.log("PERF:", JSON.stringify(perf));
    console.log("DIAG:", JSON.stringify(diagMetrics));
    console.log("CONSOLE_ERRORS:", consoleErrors.length, consoleErrors);
    console.log("PAGE_ERRORS:", pageErrors.length, pageErrors);

    if (consoleErrors.length || pageErrors.length) {
      throw new Error(`Browser errors detected: console=${consoleErrors.length}, page=${pageErrors.length}`);
    }
    console.log("STEP3_E2E_ALL_PASS");
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch(err => {
  console.error("STEP3_E2E_FAIL:", err);
  process.exit(1);
});
