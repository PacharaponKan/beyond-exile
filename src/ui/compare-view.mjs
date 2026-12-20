import { importPanel } from "./pob-import.mjs";
import { manualWeapon } from "./manual-weapon.mjs";
import { gearPreview } from "./gear-preview.mjs";
import { parseItemText } from "../item-parser.mjs";
import { svgIcon, categoryToIcon } from "./icons.mjs";
import { getLang } from "../i18n.mjs";
import { examples, offhandExamples, parseWeapon, getDps, parseOffhandItem } from "../compare-tools.mjs";

const metrics = {
  total: "Weapon DPS", physical: "Physical DPS", ele: "Elemental DPS",
  fire: "Fire", cold: "Cold", lightning: "Lightning", elemental: "Other Elemental",
  chaos: "Chaos DPS", aps: "Attacks / s", crit: "Critical Hit Chance"
};
const fmt = n => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const signed = n => (n > 0 ? "+" : "") + fmt(n);
function node(tag, text, cls = "") {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}

export function createCompareView() {
  const el = node("section", "", "compare-tools");
  const engineNote = node("div","","cmp-engine");
  function showCalculation(ctx) {
    const source = ctx.build.meta.importedCombinedDps;
    const notes = [];
    if (ctx.build.gameData.treeVersion !== ctx.treeGraph.version)
      notes.push("PoB2 " + ctx.build.gameData.treeVersion.replace("_",".") + tr(" · Tree editor uses 1.0"," · หน้าแก้ไขต้นไม้ใช้ 1.0"));
    if (source != null) notes.push(tr("Original Combined DPS ","DPS รวมที่บันทึกในต้นฉบับ ") + fmt(source));
    if (ctx.engineError) notes.push("PoB2 · " + ctx.engineError);
    else if (source != null && !ctx.isStale && ctx.engineState === "ready" && Number.isFinite(ctx.pobResult?.total))
      notes.push(tr("Planner DPS ","DPS ที่แอปคำนวณ ") + fmt(ctx.pobResult.total));
    engineNote.textContent = notes.join(" · ");
    engineNote.hidden = !notes.length;
  }
  const drafts = [["", ""], ["", ""]];
  let context, preview, notice = "";
  let mode = 0, equipment, lang, sources;
  const tr = (en, th) => lang === "th" ? th : en;

  function render() {
    preview?.cancel();
    preview = mode ? gearPreview(context,tr,node,fmt,signed,(slot,raw) => {
      const result = context.equipCandidate(slot,raw);
      if (!result.changed) return result.error || tr("Already equipped","ใส่ชิ้นนี้อยู่แล้ว");
      drafts[1] = ["",""];
      notice = tr("Equipped B","ใส่ B แล้ว") + " · " + slot + " · " + parseItemText(raw).name + " · Ctrl+Z " + tr("to undo","เพื่อย้อนกลับ");
      render();
    }) : null;
    const pair = drafts[mode];
    const bar = node("div", "", "cmp-bar");
    function button(label, action, active) {
      const b = node("button", label, "btn-iron");
      if (active !== undefined) b.setAttribute("aria-pressed", active);
      b.onclick = action;
      bar.append(b);
    }
    ["Weapon DPS", "Gear Compare"].forEach((label, i) =>
      button(label, () => { mode = i; render(); }, mode === i));
    button(tr("Swap A/B", "สลับ A/B"), () => { pair.reverse(); render(); });
    button(tr("Clear", "ล้าง"), () => { pair.fill(""); render(); });
    const sample = node("select");
    sample.add(new Option(tr("Load example", "โหลดตัวอย่าง"), ""));
    const sets = mode ? offhandExamples : { Bows: examples };
    for (const key of Object.keys(sets)) sample.add(new Option(key, key));
    sample.onchange = () => {
      if (sets[sample.value]) { drafts[mode] = [...sets[sample.value]]; render(); }
    };
    bar.append(sample);
    const inputs = node("div", "", "cmp-pair");
    const results = node("div", "", "cmp-results");
    const titles = [], icons = [], fields = [];
    for (const [i, id] of ["A", "B"].entries()) {
      const card = node("div", "", "cmp-card");
      const pick = node("select");
      pick.add(new Option(tr("Select equipped or stash item", "เลือกของที่ใส่หรือในคลัง"), ""));
      sources.forEach(([label], index) => pick.add(new Option(label, index)));
      const input = node("textarea");
      input.placeholder = tr("Paste item text here (Ctrl+V)", "วางข้อความไอเทมที่นี่ (Ctrl+V)");
      input.setAttribute("aria-label", "Item " + id);
      input.spellcheck = false;
      fields.push(input);
      input.value = pair[i];
      input.oninput = () => { pair[i] = input.value; evaluate(); };
      pick.onchange = () => {
        if (pick.value === "") return;
        input.value = sources[pick.value][1];
        input.dispatchEvent(new Event("input"));
        pick.selectedIndex = 0;
      };
      titles.push(node("strong", ""));
      const heading = node("div","","cmp-heading");
      icons.push(node("span","","cmp-art"));
      heading.append(icons[i],titles[i]);
      card.append(heading, pick, input);
      if (!mode) card.append(manualWeapon(id,input,node,tr));
      inputs.append(card);
    }
    function evaluate() {
      results.replaceChildren();
      const items = pair.map((raw, i) => {
        const parsed = parseItemText(raw
          .replace(/^(?:ประเภท|คลาส|ชนิด|หมวดหมู่)(?:ของ)?ไอเทม\s*[:：]/gm,"Item Class:")
          .replace(/^(?:ระดับ)?ความหายาก\s*[:：]/gm,"Rarity:"));
        const icon = node("span","","cmp-art");
        icons[i].replaceWith(icon);
        icons[i] = icon;
        const fallback = svgIcon(mode ? categoryToIcon(parsed?.category) : "weapon");
        if (parsed) context.assetResolver.renderArtwork(icon,{type:"item",rarity:parsed.rarity,name:parsed.name,baseType:parsed.baseType},fallback,{alt:parsed.name});
        else icon.innerHTML = fallback;
        const weapon = parseWeapon(raw);
        const dps = getDps(weapon);
        const item = mode ? parseOffhandItem(raw, dps) : weapon;
        const valid = mode ? item && !item.unidentified : dps;
        const error = mode ? tr("Paste one identified item", "วางไอเทมที่ระบุแล้วหนึ่งชิ้น")
          : tr("Check damage ranges and APS", weapon?.error || "ตรวจสอบดาเมจและ APS");
        titles[i].textContent = (i ? "B" : "A") + " · " + (valid ? item.name || "Weapon" :
          raw.trim() ? error : i ? tr("Candidate", "ชิ้นใหม่") : tr("Baseline", "ชิ้นเดิม"));
        if (!valid) return null;
        if (mode) return item;
        const stats = new Map();
        for (const [key, label] of Object.entries(metrics)) {
          if (dps[key] != null) stats.set(label, { value: dps[key], unit: key === "crit" ? "%" : "" });
        }
        return { stats };
      });
      const baseline = preview?.update(pair,items,evaluate);
      if (mode && !pair[0].trim()) {
        fields[0].placeholder = baseline?.raw || tr("Empty A uses equipped gear","เว้น A ว่างเพื่อใช้ของที่ใส่อยู่");
        if (baseline) {
          const parsed = parseItemText(baseline.raw);
          items[0] = parseOffhandItem(baseline.raw);
          titles[0].textContent = tr("A · Equipped · ","A · ที่สวมอยู่ · ") + (baseline.label || parsed?.name || "");
          if (parsed) context.assetResolver.renderArtwork(icons[0],{type:"item",rarity:parsed.rarity,name:parsed.name,baseType:parsed.baseType},svgIcon(categoryToIcon(parsed.category)),{alt:parsed.name});
        }
      }
      const [a,b] = items;
      if (!a && !b) return;
      if (mode && a && b && a.family !== b.family)
        results.append(node("p", tr("Different item families. Check slot compatibility.", "ไอเทมต่างประเภท โปรดตรวจสอบช่องสวมใส่")));
      const table = node("table");
      const head = table.createTHead().insertRow();
      for (const title of [tr("Stat", "ค่าสถานะ"), "A", "B", "B − A"]) head.append(node("th", title));
      const body = table.createTBody();
      const keys = new Set(items.flatMap(x => x ? [...x.stats.keys()] : []));
      for (const key of keys) {
        const x = a?.stats.get(key), y = b?.stats.get(key);
        const row = body.insertRow();
        row.insertCell().textContent = lang === "th" ? key : key.replace("บนไอเทม","(item)").replace("ของชิ้น","").replace("ม็อด","mod");
        for (const v of [x,y]) row.insertCell().textContent = v ? fmt(v.value) + v.unit : "—";
        const cell = row.insertCell();
        cell.textContent = "—";
        if (!a || !b || ((!x || !y) && /Crit|APS|Weapon DPS/.test(key))) continue;
        const delta = (y?.value ?? 0) - (x?.value ?? 0);
        const unit = (x || y).unit;
        cell.textContent = signed(delta) + (unit === "%" ? tr(" pp", " จุด") : unit);
        if (!unit && x?.value > 0 && delta) cell.textContent += " (" + signed(delta / x.value * 100) + "%)";
        cell.className = delta > 0 ? "gain" : delta < 0 ? "loss" : "";
      }
      if (keys.size) results.append(table);
      else results.append(node("p", tr("No comparable stats found", "ไม่พบค่าสถานะที่เปรียบเทียบได้")));
      if (mode) items.forEach((item,i) => {
        const other = [...(items[1-i]?.mods || [])];
        const mods = item?.mods.filter(m => {
          const at = other.indexOf(m);
          if (at < 0) return true;
          other.splice(at,1);
          return false;
        });
        if (mods?.length) results.append(node("pre", (i ? "B" : "A") + " · " + tr("Distinct modifiers", "ม็อดที่ต่างกัน") + "\n" + mods.join("\n")));
      });
    }
    const note = mode ? tr("Only recognized stats are summed. Missing gear bonuses count as zero.", "รวมเฉพาะค่าที่อ่านได้ โบนัสที่ไม่พบคิดเป็นศูนย์")
      : tr("Average displayed damage × APS. Excludes crit and skill effects.", "ดาเมจเฉลี่ยบนไอเทม × APS ไม่รวมคริติคอลและผลจากสกิล");
    const panel = importPanel(context,tr,node,(build,report) => {
      const error = context.activateBuild(build);
      if (error) return error;
      mode = 1;
      drafts[1] = ["",drafts[1][1]];
      notice = build.meta.name + " · " + Object.values(build.equipment.slots).filter(Boolean).length +
        tr(" equipped · "," ช่องที่สวมอยู่ · ") + build.skills.groups.length + tr(" skill groups"," กลุ่มสกิล");
      if (report?.unmapped.length) notice += " · " + tr("Unmapped: ","ยังไม่รองรับ ") + report.unmapped.join(", ");
      render();
    });
    el.replaceChildren(bar, panel, ...(notice ? [node("div",notice,"cmp-notice")] : []), engineNote, node("p", note), inputs, ...(preview ? [preview.box] : []), results);
    evaluate();
  }
  return { el, update(ctx) {
    const { build } = ctx;
    if (context?.build === build && lang === getLang()) { showCalculation(ctx); return; }
    if (context?.build !== build) notice = "";
    context = ctx;
    lang = getLang();
    showCalculation(ctx);
    equipment = build.equipment;
    sources = [
      ...Object.entries(equipment.slots).filter(([,item]) => item?.raw)
        .map(([slot,item]) => [slot + " · " + (item.label || item.id), item.raw]),
      ...equipment.stash.map(item => [tr("Stash", "คลัง") + " · " + (item.label || item.id), item.raw])
    ];
    render();
  }};
}
