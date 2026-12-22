// Isolated Playwright profile, no changes to the user's build library.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  if (!process.env.PLANNER_URL) {
    process.env.PORT = "4987";
    await import("../server.mjs");
  }
  const browser = await chromium.launch(process.env.BROWSER_EXE ? {executablePath:process.env.BROWSER_EXE} : {channel:process.env.BROWSER_CHANNEL || "msedge"});
  try {
    const page = await browser.newPage({ viewport:{width:1510,height:1000} });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const wait = async () => {
      await page.waitForFunction(() => {
        const app = window.__wnp;
        return app && !app.getIsStale() && ["ready","error"].includes(app.getEngineState());
      }, null, {timeout:90000});
      const info = await page.evaluate(() => ({
        status:window.__wnp.getEngineState(), total:window.__wnp.getCalc()?.total,
        omitted:window.__wnp.getCalc()?.excludedItems, valid:window.__wnp.getCalcV1()?.valid,
        life:window.__wnp.getCalc()?.defence?.life,
        skill:window.__wnp.getCalcV1()?.metadata?.selectedSkill,
        text:document.querySelector("#view-overview")?.innerText.slice(0,360)
      }));
      console.log(info);
      assert.equal(info.status,"ready");
      assert.equal(info.valid,true);
      return info;
    };
    await page.goto(process.env.PLANNER_URL || "http://127.0.0.1:4987/", {waitUntil:"domcontentloaded",timeout:90000});
    const initial = await wait();
    const gear = async mode => {
      await page.evaluate(async mode => {
        const {createBuildRepository} = await import("./core/persistence.mjs");
        const storage = {
          getItem:k=>localStorage.getItem("wnp-active-v3:"+k),
          setItem:(k,v)=>localStorage.setItem("wnp-active-v3:"+k,v),
          removeItem:k=>localStorage.removeItem("wnp-active-v3:"+k)
        };
        const state=structuredClone(window.__wnp.getState()), slots=state.equipment.slots;
        for (const [slot,cls,base] of [
          ["Gloves","Gloves","Linen Wraps"],["Ring 1","Rings","Iron Ring"],
          ["Ring 2","Rings","Ruby Ring"],["Amulet","Amulets","Gold Amulet"],
          ["Weapon 2","Quivers",mode==="unknown"?"Unknown Quiver":"Broadhead Quiver"]
        ]) slots[slot]={id:"test-"+slot,label:base,raw:`Item Class: ${cls}\nRarity: Rare\nTest Item\n${base}\n--------\nItem Level: 80\n--------\n+35 to maximum Life`};
        if (mode==="bow") [slots["Weapon 1"],slots["Weapon 1 Swap"]]=[slots["Weapon 1 Swap"],slots["Weapon 1"]];
        const result=createBuildRepository(storage).save(state);
        if (!result.ok) throw Error(result.error);
      },mode);
      await page.reload({waitUntil:"domcontentloaded",timeout:90000});
      return wait();
    };
    for (const mode of ["incompatible","unknown"]) {
      const info=await gear(mode);
      assert.equal(info.total,initial.total);
      assert.ok(info.life>initial.life);
      assert.deepEqual(info.omitted,[{slot:"Weapon 2",reason:mode}]);
      assert.match(info.text,/Excluded Weapon 2/);
      assert.match(info.text,/435/);
    }
    const bow=await gear("bow");
    assert.equal(bow.total,0);
    assert.deepEqual(bow.omitted,[]);
    await page.getByRole("button",{name:/Set Main.*Lightning Arrow/i}).click();
    await page.waitForFunction(()=>window.__wnp.getCalcV1()?.metadata.selectedSkill==="Lightning Arrow");
    const arrow=await wait();
    assert.ok(arrow.total>0);
    assert.deepEqual(arrow.omitted,[]);
    assert.deepEqual(errors,[]);
    console.log("PASS full gear, unknown item, incompatible offhand, skill correction");
  } finally { await browser.close(); }
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
