import { buildWorkerPayloadFromBuild, createPoB2EngineClient } from "../engine-client.mjs";
import { buildCalculationResultV1 } from "../../core/calc-result.mjs";
import { parseItemText, validSlotsForCategory } from "../item-parser.mjs";

export function comparisonRequest(build, slot, raw, nodeMetaById) {
  const equipment = build.equipment;
  const slots = { ...equipment.slots };
  if (raw.trim()) slots[slot] = { raw, importedRaw: raw };
  return buildWorkerPayloadFromBuild({ ...build, equipment: { ...equipment, slots } }, { nodeMetaById });
}
const canonical = raw => (raw || "").trim().replace(/\r\n?/g,"\n");
const isThai = raw => /^(?:(?:ประเภท|คลาส|ชนิด|หมวดหมู่)(?:ของ)?ไอเทม|(?:ระดับ)?ความหายาก)\s*[:：]/m.test(raw);
const caster = /sceptre|scepter|wand|(?:^|\s)(?:staff|staves)\b|คทา|คฑา|ไม้เท้า|ไม้กายสิทธิ์/i;

export function compareSlots(raw, activeSet, resolver) {
  const thai=raw.match(/^(?:ประเภท|คลาส|ชนิด|หมวดหมู่)(?:ของ)?ไอเทม\s*[:：]\s*([^\r\n]+)/m)?.[1] || "";
  const translated=[["คทา","Sceptres"],["คฑา","Sceptres"],["ไม้กายสิทธิ์","Wands"],["ไม้เท้า","Staves"],["ซองธนู","Quivers"],["ธนู","Bows"],["แหวน","Rings"],["สร้อย","Amulets"],["เข็มขัด","Belts"],["หมวก","Helmets"],["เสื้อเกราะ","Body Armours"],["ถุงมือ","Gloves"],["รองเท้า","Boots"],["โล่","Shields"],["โฟกัส","Foci"]].find(([word])=>thai.includes(word))?.[1];
  const p=parseItemText(raw);
  if (!p || /^Manual [AB]$/.test(p.name)) return [];
  const cls=translated || p.itemClass || resolver?.resolve({type:"item",baseType:p.baseType})?.record?.itemClass || "";
  const hint=cls || p.baseType;
  if (/quiver|shield|buckler|focus|foci/i.test(hint)) return validSlotsForCategory("offhand",activeSet);
  if (/bows?|two[ -]?hand|staff|staves/i.test(hint)) return validSlotsForCategory("weapon",activeSet).slice(0,1);
  if (caster.test(hint)) return validSlotsForCategory("weapon",activeSet);
  const category=cls ? parseItemText("Item Class: "+cls+"\nRarity: Normal\nItem")?.category : p.category;
  return validSlotsForCategory(category==="other"?p.category:category,activeSet);
}

export function gearPreview({build,treeGraph,assetResolver,gemsCatalog},tr,node,fmt,signed,equip,prefs={}) {
  const box=node("section","","cmp-preview");
  const bar=node("div","","cmp-bar");
  const slot=node("select");
  slot.setAttribute("aria-label",tr("Target slot","ช่องสวมใส่"));
  const skill=node("select");
  skill.setAttribute("aria-label",tr("Preview skill","สกิลที่ใช้เทียบ"));
  const run=node("button",tr("Compare now","เทียบเลย"),"btn-iron");
  const apply=node("button",tr("Equip B","ใส่ B แทนของเดิม"),"btn-iron primary");
  const output=node("div","","cmp-output");
  output.setAttribute("role","status");
  const target=node("div","","cmp-target");
  bar.append(node("strong","PoB2"),slot,skill,run,apply);
  box.append(bar,target,output);
  const groups=build.skills.groups.filter(g=>g.enabled!==false && g.gems[0]?.name && g.gems[0].enabled!==false);
  const main=groups.find(g=>g.id===build.skills.mainGroupId) || groups[0];
  const benchmark={id:"@spark",enabled:true,gems:[{name:"Spark",level:18,quality:0,enabled:true}]};
  const isSpell=g=>gemsCatalog?.gems?.find(gem=>gem.name===g?.gems[0]?.name)?.tags?.includes("Spell");
  for (const g of groups) {
    const gem=g.gems[0];
    skill.add(new Option((g===main?"★ ":"")+gem.name+" Lv."+gem.level,g.id));
  }
  skill.add(new Option(tr("Test spell · Spark Lv.18","ทดสอบเวท · Spark Lv.18"),benchmark.id));
  let revision=0,worker,timer,delay;
  function cancel() {
    revision++;
    clearTimeout(timer);
    clearTimeout(delay);
    worker?.terminate();
    worker=null;
  }
  function update(pair,items,refresh) {
    cancel();
    const current=!pair[0].trim();
    const available=pair.map(raw=>compareSlots(raw,build.equipment.activeWeaponSet,assetResolver));
    const targets=available[1].filter(s=>current || available[0].includes(s));
    const label=s=>s.startsWith("Weapon 1")?tr("Main hand","มือหลัก"):s.startsWith("Weapon 2")?tr("Off hand","มือรอง"):s;
    slot.replaceChildren(...targets.map(s=>new Option(label(s),s)));
    if (targets.includes(prefs.slot)) slot.value=prefs.slot;
    slot.hidden=!targets.length;
    slot.onchange=()=>{prefs.slot=slot.value;refresh();};
    const selected=slot.value;
    if (selected && targets.length>1) prefs.slot=selected;
    const old=build.equipment.slots[selected];
    const oldRaw=old?.importedRaw || old?.raw || "";
    const actual=[current?oldRaw:pair[0],pair[1]];
    const casting=actual.some(raw=>{
      const p=parseItemText(raw);
      return p && caster.test(p.itemClass || p.baseType);
    });
    const bow=actual.every(raw=>/^Item Class:\s*Bows?\s*$/im.test(raw));
    const bowGroup=bow && main?.gems[0].name==="Charged Slash" && groups.find(g=>g.gems[0].name==="Lightning Arrow");
    const fallback=casting && !isSpell(main) ? groups.find(isSpell) || benchmark : bowGroup || main || benchmark;
    const group=[...groups,benchmark].find(g=>g.id===prefs.skill) || fallback;
    skill.value=group.id;
    skill.onchange=()=>{prefs.skill=skill.value;refresh();};
    const same=canonical(oldRaw)===canonical(pair[1]);
    const manual=pair.some(raw=>/^Manual [AB]$/m.test(raw));
    const blocked=manual || actual.some(isThai) || !targets.length || !items[1] || (!current && !items[0]);
    run.disabled=blocked;
    apply.disabled=blocked || same || /<\/?[a-z!]/i.test(pair[1]);
    skill.hidden=blocked;
    target.textContent="";
    if (blocked) {
      output.textContent=manual ? tr("Manual numbers compare weapon DPS only.","ตัวเลขที่กรอกเองใช้เทียบ DPS อาวุธเท่านั้น")
        : actual.some(isThai) ? tr("Item stats below. PoB2 requires English item text.","เทียบค่าสถานะด้านล่างได้ หากต้องการคำนวณ PoB2 ให้ใช้ข้อความไอเทมภาษาอังกฤษ")
        : items[1] && items[0] && !targets.length ? tr("Choose two items for the same slot or use equipped A.","เลือกของที่ใส่ช่องเดียวกัน หรือกดใช้ของที่สวมเป็น A")
        : items[1] && !targets.length ? tr("Cannot find the slot. Include Item Class and base name.","ไม่พบช่องใส่ กรุณาวางบรรทัด Item Class และชื่อฐานไอเทมด้วย")
        : tr("Paste one identified item into B.","วางไอเทมที่ระบุแล้วหนึ่งชิ้นใน B");
      return current ? old : null;
    }
    const candidate=pair[1];
    const canEquip=!apply.disabled;
    const oldName=old?.label || parseItemText(oldRaw)?.name || tr("Empty","ช่องว่าง");
    target.textContent=label(selected)+" · "+oldName+(same?tr(" · Already equipped"," · สวมอยู่แล้ว"):" → "+items[1].name+
      (old?tr(" · Old item goes to stash"," · ของเดิมจะเข้าคลัง"):""));
    if (!current) target.textContent+=tr(" · A is a preview, not the item being replaced."," · A เป็นตัวเทียบ การใส่ B จะแทนของที่สวมจริง");
    const state={...build,skills:{...build.skills,groups:group===benchmark?[benchmark]:groups,mainGroupId:group.id}};
    const requests=pair.map(raw=>comparisonRequest(state,selected,raw,treeGraph.nodeMetaById));
    const engineSlot=selected.replace(/ Swap$/,"");
    let validated=false, rejectedB=false;
    function commit() {
      const error=equip(selected,candidate);
      if (error) output.textContent=error;
    }
    async function calculate(equipOnly=false) {
      cancel();
      const token=revision;
      const engine=worker=createPoB2EngineClient({workerUrl:"./public/engine/boot.js"});
      run.disabled=apply.disabled=true;
      output.textContent=tr("Calculating…","กำลังคำนวณ…");
      timer=setTimeout(()=>{
        cancel();
        run.disabled=false;
        apply.disabled=!canEquip;
        output.textContent=tr("PoB2 timed out. Retry.","PoB2 ใช้เวลานานเกินไป ลองใหม่อีกครั้ง");
      },45000);
      let side=0;
      try {
        const results=[];
        for (side of (equipOnly?[1]:[0,1])) {
          const req=requests[side];
          if (!req.payload) throw Error(tr("Select a character class.","เลือกคลาสตัวละครก่อน"));
          const {parsed}=await engine.calculate(req.payload,req.requestId);
          if (revision!==token) return;
          const result=buildCalculationResultV1(parsed,{state,...req.diagnostics});
          if (!result.valid) throw Error(tr("Invalid PoB2 result","ผลลัพธ์ PoB2 ไม่สมบูรณ์"));
          const rejected=result.diagnostics.excludedItems?.find(x=>x.slot===engineSlot);
          if (rejected && (side===1 || !current)) {
            rejectedB=side===1;
            throw Error(selected+" · "+(rejected.reason==="incompatible"
              ? tr("Cannot equip with the current weapon.","ใช้กับอาวุธปัจจุบันไม่ได้")
              : tr("Unknown item. Check the base name.","อ่านไอเทมไม่ได้ ตรวจชื่อฐานไอเทม")));
          }
          if (side===1) validated=true;
          results.push(result);
        }
        if (equipOnly) {commit();return;}
        const [a,b]=results.map(r=>r.offense);
        if (a.totalBasis!==b.totalBasis || results[0].metadata.selectedSkillPart!==results[1].metadata.selectedSkillPart)
          throw Error(tr("Different skill parts or DPS basis","ส่วนของสกิลหรือวิธีคำนวณ DPS ต่างกัน"));
        const delta=Number((b.total-a.total).toFixed(6));
        const heading=group===benchmark?tr("Test only · Spark Lv.18 without supports · Your main skill stays unchanged","ทดสอบด้วย Spark เลเวล 18 ไม่มีซัพพอร์ต · ไม่เปลี่ยนสกิลหลัก"):
          (group!==main?tr("Preview only · ","จำลองเท่านั้น · "):"")+group.gems[0].name+" · "+(a.showAverage?tr("Projected DPS","DPS ประมาณการ"):tr("Combined DPS","DPS รวม"));
        const zero=a.total===0 || b.total===0;
        const winner=delta>0?"B":"A";
        const verdict=zero?tr("Check skill compatibility before choosing","ตรวจว่าสกิลใช้กับอาวุธได้ก่อนเลือก")
          : Math.abs(delta)<0.005?tr("Same DPS","DPS เท่ากัน")
          : winner+tr(" deals more DPS"," ให้ DPS สูงกว่า")+" · "+fmt(Math.abs(delta))+" DPS";
        const line=node("div","","cmp-numbers");
        line.append(node("span","A  "+fmt(a.total)),node("span","B  "+fmt(b.total)));
        if (!zero) line.append(node("strong",signed(delta)+" DPS ("+signed(delta/a.total*100)+"%)",delta>0?"gain":delta<0?"loss":""));
        const title=node("strong",verdict,"cmp-verdict");
        output.replaceChildren(node("div",heading),title,line);
        if (zero) output.append(node("small",tr("Choose a compatible skill above. Zero DPS can mean this skill cannot use that weapon.","เลือกสกิลที่ใช้กับอาวุธได้จากด้านบน ค่า 0 อาจเกิดจากสกิลไม่รองรับอาวุธนี้")));
        const changes=[];
        for (const [section,key,label] of [["resources","spirit",tr("Spirit","สปิริต")],["resources","mana",tr("Mana","มานา")],["defense","life",tr("Life","ชีวิต")],["defense","energyShield","ES"],["defense","totalEhp","EHP"]]) {
          const [x,y]=results.map(r=>r[section][key]);
          if (Number.isFinite(x) && Number.isFinite(y) && Math.abs(x-y)>=0.005) changes.push(label+" "+signed(y-x));
        }
        for (const type of ["Fire","Cold","Lightning","Chaos"]) {
          const [x,y]=results.map(r=>r.defense.resistances[type]);
          if (Number.isFinite(x) && Number.isFinite(y) && x!==y) changes.push(type+tr(" res "," ต้านทาน ")+signed(y-x)+tr(" pp"," จุด"));
        }
        const ehp=results.map(r=>r.defense.totalEhp);
        if (ehp.every(Number.isFinite) && Math.abs(ehp[1]-ehp[0])>=0.005) {
          const tougher=ehp[1]>ehp[0]?"B":"A";
          title.textContent+=" · "+tougher+tr(" has more EHP"," ทนกว่า (EHP)");
        }
        if (changes.length) output.append(node("div",tr("With B · ","เมื่อใช้ B · ")+changes.join("  ·  "),"cmp-impact"));
        results.forEach(({diagnostics:d},i)=>{
          const missing=d.excludedItems || [];
          const n=d.unparsedItems.reduce((sum,item)=>sum+item.lines.length,0);
          const alerts=[];
          if (missing.length) alerts.push(tr("Excluded ","ไม่นับ ")+missing.map(x=>x.slot).join(", "));
          if (n) alerts.push(n+tr(" unread modifiers"," ม็อดที่อ่านไม่ได้"));
          if (d.incompatibleSupports.length) alerts.push(d.incompatibleSupports.length+tr(" incompatible supports"," ซัพพอร์ตที่ใช้ไม่ได้"));
          if (d.unsupportedNodeChoices.length) alerts.push(d.unsupportedNodeChoices.length+tr(" unsupported nodes"," โนดที่ไม่รองรับ"));
          if (alerts.length) output.append(node("small",(i?"B":"A")+tr(" · Partial · "," · ผลบางส่วน · ")+alerts.join(" · ")));
        });
      } catch (err) {
        if (token===revision) output.textContent="PoB2 · "+(side?"B":"A")+" · "+err.message.split("\n")[0].slice(0,180);
      } finally {
        if (token===revision) {
          cancel();
          run.disabled=false;
          apply.disabled=!canEquip || rejectedB;
        }
      }
    }
    run.onclick=()=>calculate();
    apply.onclick=()=>validated?commit():calculate(true);
    output.textContent=tr("Preparing comparison…","กำลังเตรียมเปรียบเทียบ…");
    delay=setTimeout(()=>calculate(),450);
    return current?old:null;
  }
  return {box,update,cancel};
}
