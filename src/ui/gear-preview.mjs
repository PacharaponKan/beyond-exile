import { buildWorkerPayloadFromBuild, createPoB2EngineClient } from "../engine-client.mjs";
import { buildCalculationResultV1 } from "../../core/calc-result.mjs";
import { parseItemText, validSlotsForCategory } from "../item-parser.mjs";

export function comparisonRequest(build, slot, raw, nodeMetaById) {
  const equipment = build.equipment;
  const slots = { ...equipment.slots };
  if (raw.trim()) slots[slot] = { raw, importedRaw: raw };
  return buildWorkerPayloadFromBuild({ ...build, equipment: { ...equipment, slots } }, { nodeMetaById });
}

export function gearPreview({ build, treeGraph, assetResolver }, tr, node, fmt, signed, equip) {
  const box = node("section", "", "cmp-preview");
  const bar = node("div", "", "cmp-bar");
  const slot = node("select");
  slot.setAttribute("aria-label", tr("Target slot", "ช่องสวมใส่"));
  const run = node("button", tr("Calculate build DPS", "คำนวณ DPS บิลด์"), "btn-iron primary");
  const output = node("div", "", "cmp-output");
  output.setAttribute("role","status");
  const apply = node("button",tr("Equip B","ใส่ B แทนของเดิม"),"btn-iron");
  const target = node("div","","cmp-target");
  bar.append(node("strong","PoB2"), slot, run, apply);
  box.append(bar, target, output);
  let revision = 0, worker, timer;
  function cancel() {
    revision++;
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
  }
  function update(pair, items, refresh) {
    cancel();
    const available = pair.map(raw => {
      const p = parseItemText(raw);
      if (!p) return [];
      const cls = p.itemClass || assetResolver.resolve({type:"item",baseType:p.baseType}).record?.itemClass;
      const category = cls ? parseItemText("Item Class: " + cls + "\nRarity: Normal\n" + p.baseType)?.category : p.category;
      return validSlotsForCategory(/^Foci$/i.test(cls) ? "offhand" : category, build.equipment.activeWeaponSet);
    });
    const current = !pair[0].trim();
    const targets = available[1].filter(s => current || available[0].includes(s));
    const previous = slot.value;
    slot.replaceChildren(...targets.map(s => new Option(s,s)));
    if (targets.includes(previous)) slot.value = previous;
    slot.hidden = !targets.length;
    run.disabled = !items[1] || (!current && !items[0]) || !targets.length;
    function reset() {
      cancel();
      const old = build.equipment.slots[slot.value];
      const same = old?.raw === pair[1];
      apply.disabled = run.disabled || same || /<\/?[a-z!]/i.test(pair[1]);
      target.textContent = run.disabled ? "" : slot.value + " · " + (old?.label || parseItemText(old?.raw)?.name || tr("Empty","ช่องว่าง")) +
        (same ? tr(" · Already equipped"," · สวมอยู่แล้ว") : " → " + items[1].name + (old ? tr(" · Old item goes to stash"," · ของเดิมจะเข้าคลัง") : ""));
      apply.onclick = () => {
        const error = equip(slot.value,pair[1]);
        if (error) output.textContent = error;
      };
      output.textContent = run.disabled
        ? tr("Choose B and leave A empty for equipped gear, or use two compatible items. Use English item text for PoB2.",
             "เลือก B และเว้น A เพื่อเทียบกับของที่ใส่ หรือเลือกสองชิ้นที่ลงช่องเดียวกันได้ ใช้ข้อความอังกฤษสำหรับ PoB2")
        : current ? tr("A · Equipped", "A · ที่สวมอยู่") + " — " + (build.equipment.slots[slot.value]?.label || (build.equipment.slots[slot.value] ? slot.value : tr("Empty","ช่องว่าง")))
        : tr("Preview only · A and B replace the same slot", "จำลอง A และ B ในช่องเดียวกันโดยไม่แก้บิลด์");
    }
    slot.onchange = refresh;
    reset();
    const baseline = current ? build.equipment.slots[slot.value] : null;
    run.onclick = async () => {
      cancel();
      const token = revision;
      const requests = pair.map(raw => comparisonRequest(build, slot.value, raw, treeGraph.nodeMetaById));
      const skill = requests[0].payload?.skill;
      if (!skill) {
        output.textContent = tr("Select a main skill first.", "เลือกสกิลหลักก่อนคำนวณ");
        return;
      }
      const engine = worker = createPoB2EngineClient();
      output.textContent = tr("Calculating…", "กำลังคำนวณ…");
      timer = setTimeout(() => {
        cancel();
        output.textContent = tr("PoB2 timed out. Retry.", "PoB2 ใช้เวลานานเกินไป ลองใหม่อีกครั้ง");
      }, 45000);
      let side = "A";
      try {
        const results = [];
        for (const req of requests) {
          const { parsed } = await engine.calculate(req.payload, req.requestId);
          if (token !== revision) return;
          const result = buildCalculationResultV1(parsed, { state: build, ...req.diagnostics });
          if (parsed.excludedItems?.length) throw Error(tr("Excluded equipment", "ไม่นับอุปกรณ์") + " · " + parsed.excludedItems.map(e=>e.slot).join(", "));
          if (!result.valid) throw Error("Invalid PoB2 result");
          results.push(result);
          side = "B";
        }
        const [a,b] = results.map(r => r.offense);
        if (a.totalBasis !== b.totalBasis || results[0].metadata.selectedSkillPart !== results[1].metadata.selectedSkillPart)
          throw Error("Different skill parts or DPS basis");
        const delta = b.total - a.total;
        const heading = skill + " · " + (a.showAverage ? tr("Projected DPS","DPS ประมาณการ") : tr("Combined DPS","DPS รวม")) + (current ? tr(" · A equipped"," · A ที่สวมอยู่") : "");
        const line = node("div", "", "cmp-numbers");
        line.append(node("span","A   " + fmt(a.total)), node("span","B   " + fmt(b.total)),
          node("strong",signed(delta) + " DPS" + (a.total ? " (" + signed(delta/a.total*100) + "%)" : ""), delta > 0 ? "gain" : delta < 0 ? "loss" : ""));
        output.replaceChildren(node("div",heading),line);
        results.forEach(({diagnostics:d},i) => {
          const n = d.unparsedItems.reduce((sum,item) => sum + item.lines.length,0);
          if (n || d.incompatibleSupports.length || d.unsupportedNodeChoices.length)
            output.append(node("small", (i ? "B" : "A") + tr(" · Partial · Unparsed mods / incompatible supports / unsupported nodes: ", " · ผลบางส่วน · ม็อดที่อ่านไม่ได้ / ซัพพอร์ตไม่เข้ากัน / โนดที่ไม่รองรับ: ") + [n,d.incompatibleSupports.length,d.unsupportedNodeChoices.length].join(" / ")));
        });
      } catch (err) {
        if (token === revision) output.textContent = "PoB2 · " + side + " · " + tr("Check item, slot and skill. ", "ตรวจไอเทม ช่อง และสกิล ") + err.message.split("\n")[0].slice(0,180);
      } finally {
        if (token === revision) cancel();
      }
    };
    return baseline;
  }
  return {box,update,cancel};
}
