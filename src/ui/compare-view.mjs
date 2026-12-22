import { importPanel } from "./pob-import.mjs";
import { manualWeapon } from "./manual-weapon.mjs";
import { gearPreview } from "./gear-preview.mjs";
import { parseItemText } from "../item-parser.mjs";
import { svgIcon, categoryToIcon } from "./icons.mjs";
import { getLang } from "../i18n.mjs";
import { examples, offhandExamples, parseWeapon, getDps, parseOffhandItem } from "../compare-tools.mjs";

const fmt = n => n.toLocaleString("en-US",{maximumFractionDigits:2});
const signed = n => (n > 0 ? "+" : "") + fmt(n);
function node(tag,text="",cls="") {
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=text;
  return el;
}

function readItem(raw) {
  if (!raw.trim()) return null;
  const weapon=parseWeapon(raw);
  const dps=getDps(weapon);
  const gear=parseOffhandItem(raw,dps);
  if (gear?.unidentified || (!gear && !dps)) return null;
  const item=gear || {name:weapon.name || "Weapon",stats:new Map(),mods:[],family:"weapon"};
  if (dps && !gear) {
    item.stats.set("Weapon DPS ของชิ้น",{value:dps.total,unit:""});
    item.stats.set("APS บนไอเทม",{value:dps.aps,unit:""});
  }
  if (dps) for (const type of ["fire","cold","lightning","elemental"]) {
    if (dps[type]) item.stats.set(type==="elemental"?"Other Elemental DPS":type[0].toUpperCase()+type.slice(1)+" DPS",{value:dps[type],unit:""});
  }
  return {...item,dps,parsed:parseItemText(raw)};
}

function showStats(results,items,tr) {
  const [a,b]=items;
  results.replaceChildren();
  if (!a && !b) return;
  const table=node("table");
  const head=table.createTHead().insertRow();
  for (const title of [tr("Item stats","ค่าสถานะไอเทม"),"A","B",tr("Change if using B","เปลี่ยนไปใช้ B")]) head.append(node("th",title));
  const keys=new Set(items.flatMap(x=>x?[...x.stats.keys()]:[]));
  const body=table.createTBody();
  for (const key of keys) {
    const x=a?.stats.get(key), y=b?.stats.get(key);
    const row=body.insertRow();
    row.insertCell().textContent=tr(key.replace("บนไอเทม","(item)").replace("ของชิ้น","").replace("ม็อด","mod"),key);
    for (const v of [x,y]) row.insertCell().textContent=v?fmt(v.value)+v.unit:"—";
    const cell=row.insertCell();
    cell.textContent="—";
    if (!a || !b || ((!x || !y) && /Crit บน|APS|DPS/.test(key) && !(a.dps && b.dps && /DPS/.test(key)))) continue;
    const delta=Number(((y?.value??0)-(x?.value??0)).toFixed(6));
    const unit=(x||y).unit;
    cell.textContent=signed(delta)+(unit==="%"?tr(" pp"," จุด"):unit);
    if (!unit && x?.value>0 && delta) cell.textContent+=" ("+signed(delta/x.value*100)+"%)";
    cell.className=delta>0?"gain":delta<0?"loss":"";
  }
  if (keys.size) results.append(table);
  items.forEach((item,i)=>{
    const other=[...(items[1-i]?.mods || [])];
    const mods=item?.mods.filter(m=>{
      const at=other.indexOf(m);
      if (at<0) return true;
      other.splice(at,1);
      return false;
    });
    if (mods?.length) results.append(node("pre",(i?"B":"A")+" · "+tr("Distinct modifiers","ม็อดที่ต่างกัน")+"\n"+mods.join("\n")));
  });
}

export function createCompareView() {
  const el=node("section","","compare-tools");
  const pair=["",""];
  const prefs={slot:"",skill:""};
  const engineNote=node("div","","cmp-engine");
  let context,lang,preview,notice="",baseline,dirty=true;
  const tr=(en,th)=>lang==="th"?th:en;
  function showCalculation(ctx) {
    const source=ctx.build.meta.importedCombinedDps;
    const notes=[];
    if (ctx.build.gameData?.treeVersion && ctx.build.gameData.treeVersion!==ctx.treeGraph.version)
      notes.push("PoB2 "+ctx.build.gameData.treeVersion.replace("_",".")+tr(" · Tree editor uses 1.0"," · หน้าแก้ไขต้นไม้ใช้ 1.0"));
    if (source!=null) notes.push(tr("Original Combined DPS ","DPS เดิม ")+fmt(source));
    if (ctx.engineError) notes.push("PoB2 · "+ctx.engineError);
    else if (source!=null && !ctx.isStale && Number.isFinite(ctx.pobResult?.total))
      notes.push(tr("Planner DPS ","DPS ในแอป ")+fmt(ctx.pobResult.total));
    engineNote.textContent=notes.join(" · ");
    engineNote.hidden=!notes.length;
  }
  function render() {
    preview?.cancel();
    const {build,assetResolver}=context;
    const oldPanel=el.querySelector(".cmp-import");
    const sources=[
      ...Object.entries(build.equipment.slots).filter(([,item])=>item?.raw),
      ...build.equipment.stash.map(item=>[tr("Stash","คลัง"),item])
    ];
    const bar=node("div","","cmp-bar");
    const swap=node("button",tr("Swap A/B","สลับ A/B"),"btn-iron");
    const clear=node("button",tr("Clear","ล้าง"),"btn-iron");
    const useCurrent=node("button",tr("Use equipped A","ใช้ของที่สวมเป็น A"),"btn-iron");
    const sample=node("select");
    sample.setAttribute("aria-label",tr("Load example","โหลดตัวอย่าง"));
    sample.add(new Option(tr("Load example","โหลดตัวอย่าง"),""));
    const sets={...offhandExamples,Bows:examples};
    for (const key of Object.keys(sets)) sample.add(new Option(key,key));
    const note=node("div",notice,"cmp-notice");
    note.hidden=!notice;
    function clearNotice() { notice=""; note.hidden=true; note.textContent=""; }
    function change(left,right) {
      pair[0]=left;pair[1]=right;
      clearNotice();
      render();
    }
    swap.onclick=()=>change(pair[1],pair[0].trim()?pair[0]:baseline?.importedRaw || baseline?.raw || "");
    clear.onclick=()=>{ prefs.slot=prefs.skill=""; change("",""); };
    useCurrent.onclick=()=>change("",pair[1]);
    sample.onchange=()=>{ if (sets[sample.value]) {prefs.slot=prefs.skill="";change(...sets[sample.value]);} };
    bar.append(useCurrent,swap,clear,sample);
    const inputs=node("div","","cmp-pair");
    const results=node("div","","cmp-results");
    const quick=node("div","","cmp-quick");
    const fields=[],titles=[],icons=[];
    for (const [i,id] of ["A","B"].entries()) {
      const card=node("div","","cmp-card");
      const pick=node("select");
      pick.setAttribute("aria-label",tr("Choose item ","เลือกไอเทม ")+id);
      pick.add(new Option(tr("Select equipped or stash item","เลือกของที่ใส่หรือในคลัง"),""));
      sources.forEach(([label,item],index)=>pick.add(new Option(label+" · "+(item.label || parseItemText(item.raw)?.name || item.id),index)));
      const input=node("textarea");
      input.setAttribute("aria-label","Item "+id);
      input.spellcheck=false;
      input.value=pair[i];
      input.placeholder=i?tr("Paste the new item here","วางไอเทมใหม่ที่นี่"):tr("Leave empty to use equipped gear","เว้นว่างเพื่อใช้ของที่สวมอยู่");
      input.oninput=()=>{pair[i]=input.value;clearNotice();evaluate();};
      pick.onchange=()=>{
        if (pick.value==="") return;
        const [source,item]=sources[pick.value];
        if (!i && build.equipment.slots[source]) prefs.slot=source;
        pair[i]=item.importedRaw || item.raw;
        input.value=pair[i];
        pick.selectedIndex=0;
        clearNotice();evaluate();
      };
      const heading=node("div","","cmp-heading");
      icons.push(node("span","","cmp-art"));
      titles.push(node("strong"));
      heading.append(icons[i],titles[i]);
      card.append(heading,pick,input,manualWeapon(id,input,node,tr));
      fields.push(input);
      inputs.append(card);
    }
    preview=gearPreview(context,tr,node,fmt,signed,(slot,raw)=>{
      const result=context.equipCandidate(slot,raw);
      if (!result.changed) return result.error || tr("Already equipped","ใส่ชิ้นนี้อยู่แล้ว");
      pair.fill("");
      notice=tr("Equipped B","ใส่ B แล้ว")+" · "+slot+" · "+(parseItemText(raw)?.name || "")+" · Ctrl+Z "+tr("to undo","เพื่อย้อนกลับ");
      render();
    },prefs);
    function evaluate() {
      const items=pair.map(readItem);
      baseline=preview.update(pair,items,evaluate);
      const implicit=!pair[0].trim();
      if (implicit && baseline) items[0]=readItem(baseline.importedRaw || baseline.raw);
      useCurrent.disabled=implicit;
      swap.disabled=implicit && (!baseline || !pair[1].trim());
      fields[0].placeholder=implicit && baseline ? baseline.raw : tr("Leave empty to use equipped gear","เว้นว่างเพื่อใช้ของที่สวมอยู่");
      items.forEach((item,i)=>{
        const icon=node("span","","cmp-art");
        icons[i].replaceWith(icon);icons[i]=icon;
        const p=item?.parsed;
        const fb=svgIcon(categoryToIcon(p?.category || "other"));
        if (p) assetResolver.renderArtwork(icon,{type:"item",rarity:p.rarity,name:p.name,baseType:p.baseType},fb,{alt:p.name});
        else icon.innerHTML=fb;
        const prefix=i?"B · ":"A · "+(implicit && baseline ? tr("Equipped · ","ที่สวมอยู่ · "):"");
        titles[i].textContent=prefix+(item?.name || (pair[i].trim()?tr("Check item text or damage range","ตรวจข้อความหรือช่วงดาเมจ"):i?tr("New item","ชิ้นใหม่"):tr("Equipped or paste A","ของที่สวมหรือวาง A")));
      });
      quick.replaceChildren();
      const [a,b]=items;
      if (a?.dps && b?.dps) {
        const diff=b.dps.total-a.dps.total;
        const title=Math.abs(diff)<0.005?tr("Equal weapon DPS","DPS อาวุธเท่ากัน"):(diff>0?"B":"A")+tr(" has higher weapon DPS by "," มี DPS อาวุธสูงกว่า ")+fmt(Math.abs(diff));
        quick.append(node("strong",title),node("span","A "+fmt(a.dps.total)+"  ·  B "+fmt(b.dps.total)+"  ·  "+tr("Before skill effects","ก่อนคิดผลสกิล")));
      }
      if (a && b && (!a.dps || !b.dps)) {
        const gains=[];
        for (const key of new Set([...a.stats.keys(),...b.stats.keys()])) {
          if (!/Spirit|Spell Damage|Cast Speed|Minion Damage|Level Of|สปิริต/i.test(key)) continue;
          const x=a.stats.get(key),y=b.stats.get(key);
          const delta=(y?.value??0)-(x?.value??0);
          if (!delta) continue;
          const label=key.replace(/ (?:\(ม็อด\)|บนไอเทม)$/,"");
          gains.push((delta>0?"B":"A")+" · "+label+" +"+fmt(Math.abs(delta))+((x||y).unit==="%"?tr(" pp"," จุด"):""));
        }
        if (gains.length) quick.append(node("strong",tr("Higher item stats","ชิ้นที่ให้ค่าสูงกว่า")),node("span",gains.join("   /   ")));
      }
      showStats(results,items,tr);
    }
    const panel=importPanel(context,tr,node,(next,report)=>{
      const error=context.activateBuild(next);
      if (error) return error;
      pair[0]=""; prefs.slot=prefs.skill="";
      notice=next.meta.name+" · "+Object.values(next.equipment.slots).filter(Boolean).length+tr(" equipped · "," ช่องที่สวมอยู่ · ")+next.skills.groups.length+tr(" skill groups"," กลุ่มสกิล");
      if (report?.unmapped.length) notice+=" · "+tr("Unmapped: ","ยังไม่รองรับ ")+report.unmapped.join(", ");
      render();
    });
    if (oldPanel?.open && !notice) {
      panel.open=true;
      const field=panel.querySelector("textarea");
      field.value=oldPanel.querySelector("textarea").value;
      field.dispatchEvent(new Event("input"));
    }
    const help=node("p",tr("Paste B to compare automatically with your equipped item, or paste both A and B.","วางชิ้นใหม่ที่ B เพื่อเทียบกับของที่สวมอยู่ หรือวางทั้ง A และ B เพื่อเทียบสองชิ้น"));
    el.replaceChildren(bar,panel,note,engineNote,help,inputs,preview.box,quick,results);
    evaluate();
  }
  return {el,leave(){preview?.cancel();dirty=true;},update(ctx){
    const changed=context?.build!==ctx.build;
    if (changed) notice="";
    if (context?.build.meta.id!==ctx.build.meta.id) prefs.slot=prefs.skill="";
    context=ctx;
    const rerender=dirty || changed || lang!==getLang();
    lang=getLang();
    showCalculation(ctx);
    if (rerender) {dirty=false;render();}
  }};
}
