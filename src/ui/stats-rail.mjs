// Collapsible Left Stats Rail — modeled directly on Uploaded PoE2 Reference Image 1:
// 1. 4 Sculpted Vital Plaques (LIFE, ES, MANA, SPIRIT) with engraved color emblems
// 2. 3 Circular Attribute Medallions (STR, DEX, INT)
// 3. 4 Elemental/Chaos Resistance Glyph Badges
// 4. Clean clickable Offence / Defence / Resources ledger with real PoB2 +delta badges!

import { svgIcon } from "./icons.mjs";
import { t } from "../i18n.mjs";

function fmt(val, digits = 0, suffix = "") {
  if (val === false || val == null || !Number.isFinite(Number(val))) return "—";
  return `${Number(val).toFixed(digits)}${suffix}`;
}

export function createStatsRail({ onInspectMetric }) {
  const aside = document.createElement("aside");
  aside.className = "stats-rail";
  aside.setAttribute("aria-label", "Build statistics");
  const scroll = document.createElement("div");
  scroll.className = "stats-rail-scroll";
  aside.append(scroll);

  function makeDeltaEl(cur, prev, digits = 0, suffix = "") {
    if (cur == null || prev == null || !Number.isFinite(Number(cur)) || !Number.isFinite(Number(prev))) return null;
    const d = Number(cur) - Number(prev);
    if (Math.abs(d) < 0.05) return null;
    const s = document.createElement("span");
    s.className = `delta ${d > 0 ? "pos" : "neg"}`;
    s.textContent = `${d > 0 ? "+" : ""}${d.toFixed(digits)}${suffix}`;
    return s;
  }

  function update({ build, classesData, pobResult, prevPobResult, activeMetricKey }) {
    scroll.replaceChildren();
    const identity = document.createElement("div");
    identity.className = "cat-identity";
    identity.textContent = "Lv. " + build.character.level + "  " + (build.character.ascendancy || build.character.className);
    scroll.append(identity);
    const d = pobResult?.defence || null;
    const pd = prevPobResult?.defence || null;
    const cls = (classesData?.classes || []).find(c => c.name === build.character.className);

    // Clear separation of Effective Skill DPS (or Per-Use in avg mode) vs Raw Weapon DPS!
    const mainGroup = build.skills.groups.find(g => g.id === build.skills.mainGroupId) || build.skills.groups[0];
    const mainSkillName = mainGroup?.gems?.[0]?.name || null;
    const skCur = pobResult?.showAverage ? pobResult?.rawCombined : pobResult?.total;
    const skPrev = prevPobResult?.showAverage ? prevPobResult?.rawCombined : prevPobResult?.total;
    const wCur = pobResult?.weaponParts?.total ?? d?.weapon ?? null;
    const wPrev = prevPobResult?.weaponParts?.total ?? pd?.weapon ?? null;

    const offensePair = document.createElement("div");
    offensePair.className = "kpi-plaques";

    const skPlaque = document.createElement("button");
    skPlaque.type = "button";
    skPlaque.className = "kpi-plaque";
    skPlaque.dataset.kind = "dps";
    const skLbl = pobResult?.showAverage ? t("kpiSkillPerUse") : t("kpiSkillDps");
    skPlaque.innerHTML = `${svgIcon("skills")}<span class="lbl">${skLbl}</span><span class="val num">${fmt(skCur, 1)}</span>`;
    if (mainSkillName) {
      const sub = document.createElement("span");
      sub.style.fontSize = "9.5px";
      sub.style.color = "var(--txt-muted)";
      sub.textContent = `${mainSkillName}${pobResult?.part ? ` · ${pobResult.part}` : ""}`;
      skPlaque.append(sub);
    }
    const skd = makeDeltaEl(skCur, skPrev, 1);
    if (skd) skPlaque.append(skd);
    skPlaque.onclick = () => onInspectMetric("skillDps");

    const wPlaque = document.createElement("button");
    wPlaque.type = "button";
    wPlaque.className = "kpi-plaque";
    wPlaque.dataset.kind = "dps";
    wPlaque.innerHTML = `${svgIcon("weapon")}<span class="lbl">${t("kpiWpnDps")}</span><span class="val num">${fmt(wCur, 1)}</span>`;
    const wd = makeDeltaEl(wCur, wPrev, 1);
    if (wd) wPlaque.append(wd);
    wPlaque.onclick = () => onInspectMetric("weaponDps");

    offensePair.append(skPlaque, wPlaque);
    scroll.append(offensePair);

    // 4 Sculpted PoE2 Vital Plaques (LIFE / ES / MANA / SPIRIT)
    const kpis = document.createElement("div");
    kpis.className = "kpi-plaques";
    const defs = [
      { kind: "life",   lbl: t("kpiLife"),   val: d?.life,   pval: pd?.life,   key: "life" },
      { kind: "es",     lbl: t("kpiEs"),     val: d?.es,     pval: pd?.es,     key: "es" },
      { kind: "mana",   lbl: t("kpiMana"),   val: d?.mana,   pval: pd?.mana,   key: "mana" },
      { kind: "spirit", lbl: t("kpiSpirit"), val: d?.spirit, pval: pd?.spirit, key: "spirit", fmtOverride: d?.spirit != null ? `${Math.round(d.free ?? d.spirit)}/${Math.round(d.spirit)}` : "—" }
    ];
    for (const k of defs) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "kpi-plaque";
      b.dataset.kind = k.kind;
      b.innerHTML = `${svgIcon(k.kind)}<span class="lbl">${k.lbl}</span><span class="val num">${k.fmtOverride || fmt(k.val, 0)}</span>`;
      const dl = makeDeltaEl(k.val, k.pval, 0);
      if (dl) b.append(dl);
      b.onclick = () => onInspectMetric(k.key);
      kpis.append(b);
    }
    scroll.append(kpis);

    // 3 Circular Attribute Medallions (Reference Image 1!)
    const attrs = document.createElement("div");
    attrs.className = "attr-medallions";
    const aDefs = [
      { id: "str", lbl: "STR", val: d?.strength ?? cls?.baseStr ?? null, key: "strength" },
      { id: "dex", lbl: "DEX", val: d?.dex ?? cls?.baseDex ?? null, key: "dex" },
      { id: "int", lbl: "INT", val: d?.int ?? cls?.baseInt ?? null, key: "int" }
    ];
    for (const a of aDefs) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "attr-med";
      b.dataset.attr = a.id;
      b.innerHTML = `<span class="attr-ring num">${fmt(a.val, 0)}</span><span class="attr-lbl">${a.lbl}</span>`;
      b.onclick = () => onInspectMetric(a.key);
      attrs.append(b);
    }
    scroll.append(attrs);

    // 4 Elemental/Chaos Resistance Glyph Badges
    const resArr = Array.isArray(d?.resist) ? d.resist : [];
    const resRow = document.createElement("div");
    resRow.className = "res-glyph-row";
    [
      { id: "fire",  lbl: t("resFire"),  val: resArr[0], key: "fireRes" },
      { id: "cold",  lbl: t("resCold"),  val: resArr[1], key: "coldRes" },
      { id: "light", lbl: t("resLight"), val: resArr[2], key: "lightRes" },
      { id: "chaos", lbl: t("resChaos"), val: resArr[3], key: "chaosRes" }
    ].forEach(r => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "res-glyph";
      b.dataset.res = r.id;
      b.title = r.lbl;
      const numVal = r.val === false || r.val == null ? null : Number(r.val);
      b.innerHTML = `${svgIcon(r.id)}<span class="val num ${numVal != null && numVal < 75 ? "uncap" : ""}">${fmt(numVal, 0, "%")}</span>`;
      b.onclick = () => onInspectMetric(r.key);
      resRow.append(b);
    });
    scroll.append(resRow);

    // Clickable Engraved Stat Ledger Sections
    const addSection = (title, rows) => {
      const sec = document.createElement("div");
      sec.className = "ledger-section";
      const h = document.createElement("div");
      h.className = "ledger-head";
      h.textContent = title;
      sec.append(h);
      for (const r of rows) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `ledger-row ${activeMetricKey === r.key ? "active" : ""}`;
        const k = document.createElement("span");
        k.className = "ledger-k";
        k.textContent = r.lbl;
        const v = document.createElement("span");
        v.className = "ledger-v num";
        v.textContent = r.val;
        b.append(k, v);
        b.onclick = () => onInspectMetric(r.key);
        sec.append(b);
      }
      scroll.append(sec);
    };

    addSection(t("secOffence"), [
      { key: "skillDps",   lbl: pobResult?.showAverage ? t("kpiSkillPerUse") : t("kpiSkillDps"), val: fmt(skCur, 1) },
      { key: "weaponDps",  lbl: t("kpiWpnDps"),   val: fmt(wCur, 1) },
      { key: "aps",        lbl: t("aps"),         val: fmt(pobResult?.rate, 2) },
      { key: "hitChance",  lbl: t("hitChance"),   val: fmt(pobResult?.chance, 0, "%") },
      { key: "critChance", lbl: t("critChance"),  val: fmt(pobResult?.crit, 2, "%") }
    ]);

    addSection(t("secDefence"), [
      { key: "ehp",    lbl: t("ehp"),       val: fmt(d?.ehp, 0) },
      { key: "armour", lbl: t("armour"),    val: fmt(d?.arm, 0) },
      { key: "eva",    lbl: t("evasion"),   val: fmt(d?.eva, 0) },
      { key: "block",  lbl: t("block"),     val: fmt(d?.block, 0, "%") },
      { key: "physDr", lbl: t("physDr"),    val: fmt(d?.dr, 0, "%") },
      { key: "move",   lbl: t("moveSpeed"), val: fmt(d?.move, 0, "%") }
    ]);
  }

  return { el: aside, update };
}
