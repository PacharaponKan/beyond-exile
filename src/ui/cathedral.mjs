import {t,getLang} from "../i18n.mjs";
import {svgIcon} from "./icons.mjs";

function make(tag, cls, text="") {
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=text;
  return el;
}
export function heroContent({build,pobResult:r,assetResolver}, inspect) {
  const group=build.skills.groups.find(g=>g.id===build.skills.mainGroupId) || build.skills.groups[0];
  const name=group?.gems[0]?.name || t("navSkills");
  const title=make("h1","cat-title",name+" · "+(build.character.ascendancy||build.character.className));
  const metrics=make("div","cat-values");
  for(const [id,label,value] of [
    [r?.showAverage?"projectedDps":"combinedDps",r?.showAverage?t("projectedRate"):"DPS",r?.total],
    ["life",t("kpiLife"),r?.defence?.life],["mana",t("kpiMana"),r?.defence?.mana]
  ]) {
    const btn=make("button","cat-"+(id.endsWith("Dps")?"skillDps":id));
    btn.append(make("small","",label),make("strong","",Number.isFinite(value)?value.toLocaleString("en-US",{maximumFractionDigits:1}):"—"));
    btn.onclick=()=>inspect(id);
    metrics.append(btn);
  }
  const links=make("div","cat-links");
  for(const gem of group?.gems||[]) {
    const socket=make("span","cat-socket");
    socket.title=gem.name+" · Lv. "+gem.level;
    if(gem.enabled===false)socket.style.opacity=".4";
    assetResolver.renderArtwork(socket,{type:"gem",name:gem.name},svgIcon("skills"),{alt:gem.name});
    links.append(socket);
  }
  return [title,metrics,links];
}

export function libraryView(ctx, portraits, go) {
  const root=make("section","cat-library");
  root.append(make("h1","cat-title",t("navLibrary")));
  const status=make("div","cmp-notice");
  root.append(status);
  const saved=ctx.listBuilds().filter(b=>b.meta.id!==ctx.build.meta.id);
  for(const b of [ctx.build,...saved]) {
    const row=make("button","cat-book");
    const url=portraits.art[b.character.className];
    if(url) row.style.setProperty("--book",'url("'+url+'")');
    const main=b.skills.groups.find(g=>g.id===b.skills.mainGroupId);
    row.append(make("small","",b===ctx.build?(getLang()==="th"?"กำลังใช้งาน":"Active build"):"Lv. "+b.character.level),
      make("strong","",b.meta.name||b.character.name||"Exile"),
      make("span","",[b.character.ascendancy||b.character.className,main?.gems[0]?.name].filter(Boolean).join(" · ")));
    row.onclick=()=>{
      const error=b===ctx.build?null:ctx.activateBuild(b);
      if(error)status.textContent=error;
      else go("overview");
    };
    root.append(row);
  }
  return root;
}
