// Overview Workspace (Approved Product Architecture):
// Dense build summary with PoE2 sculpted identity header, real PoB2 diagnostics,
// compact 10-slot Paper Doll, and core stats summary — zero wasted void!

import { heroContent } from "./cathedral.mjs";
import { svgIcon } from "./icons.mjs";
import { buildPaperDollElement } from "./items-view.mjs";
import { t } from "../i18n.mjs";

function fmt(val, digits = 0, suffix = "") {
  if (val === false || val == null || !Number.isFinite(Number(val))) return "—";
  return `${Number(val).toFixed(digits)}${suffix}`;
}

export function createOverviewView({
  skillsView,
  onEditCharacter,
  onGoItems,
  onSelectSkill,
  onRecalc,
  onShowWarnings,
  onInspectMetric,
  onSelectSlot,
  onSwitchWeaponSet,
  onEquipFromCollection,
  onMoveSlotToSlot,
  onOpenPaste,
  onOpenContext,
  tooltip
}) {
  const root = document.createElement("div");
  root.className = "ov-stack";
  root.id = "view-overview";

  function update(ctx) {
    const { build, pobResult, selection, assetResolver, getDragPayload, setDragPayload } = ctx;
    const ch = build.character;
    const d = pobResult?.defence || null;
    root.replaceChildren();

    // Character Identity Header Plate
    const heroPlate = document.createElement("section");
    heroPlate.className = "poe-plate";
    const hero = document.createElement("div");
    hero.className = "ov-hero";

    const idWrap = document.createElement("div");
    idWrap.className = "ov-char-id";
    const crest = document.createElement("div");
    crest.className = "ov-crest";
    crest.innerHTML = svgIcon("brand");
    const txt = document.createElement("div");
    const nm = document.createElement("div");
    nm.className = "ov-char-name";
    nm.textContent = ch.name || "Exile";
    const sub = document.createElement("div");
    sub.className = "ov-char-sub";
    sub.textContent = `Level ${ch.level} · ${ch.className}${ch.ascendancy ? " · " + ch.ascendancy : ""} · ${t("wsLabel")} ${build.equipment.activeWeaponSet === 2 ? "II" : "I"}`;
    txt.append(nm, sub);
    idWrap.append(crest, txt);

    const actions = document.createElement("div");
    actions.className = "toolbar-cluster";
    const bChar = document.createElement("button");
    bChar.type = "button"; bChar.className = "btn-iron"; bChar.textContent = t("ovEditChar"); bChar.onclick = onEditCharacter;
    const bItems = document.createElement("button");
    bItems.type = "button"; bItems.className = "btn-iron primary"; bItems.textContent = t("ovManageItems"); bItems.onclick = onGoItems;
    const bCalc = document.createElement("button");
    bCalc.type = "button"; bCalc.className = "btn-iron"; bCalc.textContent = t("ovRecalc"); bCalc.onclick = onRecalc;
    actions.append(bChar, bItems, bCalc);
    hero.append(idWrap, ...heroContent(ctx,onInspectMetric), actions);
    heroPlate.append(hero);

    const warn = (message, label, action) => {
      const bar = document.createElement("div");
      bar.className = "ov-warn-bar";
      bar.setAttribute("role", "status");
      const text = document.createElement("span");
      text.textContent = message;
      bar.append(text);
      if (action) {
        const btn = document.createElement("button");
        btn.className = "btn-iron compact";
        btn.textContent = label;
        btn.onclick = action;
        bar.append(btn);
      }
      heroPlate.append(bar);
    };
    if (ctx.engineError) warn("PoB2 · " + ctx.engineError);
    for (const issue of pobResult?.excludedItems || []) {
      const slot = build.equipment.activeWeaponSet === 2 && issue.slot.startsWith("Weapon ") ? issue.slot + " Swap" : issue.slot;
      const reason = t(issue.reason === "incompatible" ? "gearInvalid" : "gearUnreadable");
      warn(t("gearSkipped") + " " + slot + " · " + reason, t("ovManageItems"), onGoItems);
    }
    // Real PoB2 Engine Warnings Banner (only shown when real unparsed lines exist!)
    const unparsedCount = pobResult?.unparsedItems?.reduce((acc, u) => acc + (u.lines?.length || 0), 0) || 0;
    if (unparsedCount > 0) {
      const wb = document.createElement("div");
      wb.className = "ov-warn-bar";
      wb.style.marginTop = "10px";
      const sp = document.createElement("span");
      sp.textContent = `⚠ ${t("ovWarnings")}: ${unparsedCount} ${t("tipUnparsed")}`;
      const vb = document.createElement("button");
      vb.type = "button"; vb.className = "btn-iron compact"; vb.textContent = "Inspect";
      vb.onclick = onShowWarnings;
      wb.append(sp, vb);
      heroPlate.append(wb);
    }
    root.append(heroPlate);

    // 2-Column Overview Grid: Compact Equipment Paper Doll + Core PoB2 Summary
    const grid = document.createElement("div");
    grid.className = "ov-grid-2";

    const gearPlate = document.createElement("section");
    gearPlate.className = "poe-plate";
    const gh = document.createElement("div");
    gh.className = "poe-plate-head";
    const gt = document.createElement("span");
    gt.className = "poe-plate-title";
    gt.textContent = t("ovEquipped");
    const gb = document.createElement("button");
    gb.type = "button"; gb.className = "btn-iron compact"; gb.textContent = t("ovManageItems"); gb.onclick = onGoItems;
    gh.append(gt, gb);
    gearPlate.append(gh, buildPaperDollElement({
      build, selection, tooltip, assetResolver, getDragPayload, setDragPayload,
      onSelectSlot, onSwitchWeaponSet, onEquipFromCollection, onMoveSlotToSlot, onOpenPaste, onOpenContext,
      showNames: false
    }));

    const statPlate = document.createElement("section");
    statPlate.className = "poe-plate";
    const sh = document.createElement("div");
    sh.className = "poe-plate-head";
    const st = document.createElement("span");
    st.className = "poe-plate-title";
    st.textContent = t("ovCoreStats");
    sh.append(st);
    statPlate.append(sh);

    // Sculpted 4-Plaque Vital Row inside Overview
    const kpi4 = document.createElement("div");
    kpi4.className = "kpi-plaques four";
    kpi4.style.marginBottom = "10px";
    [
      { kind: "life",   lbl: t("kpiLife"),   val: fmt(d?.life, 0),   key: "life" },
      { kind: "es",     lbl: t("kpiEs"),     val: fmt(d?.es, 0),     key: "es" },
      { kind: "mana",   lbl: t("kpiMana"),   val: fmt(d?.mana, 0),   key: "mana" },
      { kind: "spirit", lbl: t("kpiSpirit"), val: d?.spirit != null ? `${Math.round(d.free ?? d.spirit)}/${Math.round(d.spirit)}` : "—", key: "spirit" }
    ].forEach(k => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "kpi-plaque"; b.dataset.kind = k.kind;
      b.innerHTML = `${svgIcon(k.kind)}<span class="lbl">${k.lbl}</span><span class="val num">${k.val}</span>`;
      b.onclick = () => onInspectMetric(k.key);
      kpi4.append(b);
    });
    statPlate.append(kpi4);

    // Dense Engraved Ledger Rows (clickable -> Right Inspector!)
    const sec = document.createElement("div");
    sec.className = "ledger-section";
    const mainGroup = build.skills.groups.find(g => g.id === build.skills.mainGroupId) || build.skills.groups[0];
    const mainSkillName = mainGroup?.gems?.[0]?.name || null;
    if (pobResult?.total === 0 && !ctx.isStale) {
      const main = build.equipment.slots[build.equipment.activeWeaponSet === 2 ? "Weapon 1 Swap" : "Weapon 1"];
      const bow = /^Item Class:\s*Bows?\s*$/im.test(main?.raw || "");
      const conflict = bow && mainSkillName === "Charged Slash";
      const arrow = conflict && build.skills.groups.find(g => g.enabled !== false && g.gems[0]?.name === "Lightning Arrow");
      warn(t(conflict ? "slashBow" : "noSkillDamage"), arrow ? t("skillsSetMain") + " · Lightning Arrow" : null,
        arrow ? () => onSelectSkill(arrow.id) : null);
    }
    const skillMetricLabel = pobResult?.showAverage ? `${t("kpiSkillPerUse")} (${mainSkillName || "Skill"})` : `${t("kpiSkillDps")} (${mainSkillName || "Skill"})`;
    const skillMetricVal = pobResult?.showAverage ? fmt(pobResult?.rawCombined, 1) : fmt(pobResult?.total, 1);
    [
      ...(pobResult?.showAverage ? [{key:"projectedDps", k:t("projectedRate"), v:fmt(pobResult.total, 2)}] : []),
      { key: pobResult?.showAverage ? "damagePerUse" : "combinedDps", k: skillMetricLabel, v: skillMetricVal },
      { key: "weaponDps",  k: t("kpiWpnDps"),  v: fmt(pobResult?.weaponParts?.total ?? d?.weapon, 1) },
      { key: "aps",        k: t("aps"),        v: fmt(pobResult?.rate, 2) },
      { key: "critChance", k: t("critChance"), v: fmt(pobResult?.crit, 2, "%") },
      { key: "hitChance",  k: t("hitChance"),  v: fmt(pobResult?.chance, 0, "%") },
      { key: "ehp",        k: t("ehp"),        v: fmt(d?.ehp, 0) },
      { key: "armour",     k: t("armour"),     v: fmt(d?.arm, 0) },
      { key: "eva",        k: t("evasion"),    v: fmt(d?.eva, 0) },
      { key: "fireRes",    k: `${t("resFire")} / ${t("resCold")} / ${t("resLight")} / ${t("resChaos")}`, v: Array.isArray(d?.resist) ? d.resist.map(x => x === false || x == null ? "—" : `${Math.round(x)}%`).join(" / ") : "—" }
    ].forEach(r => {
      const row = document.createElement("button");
      row.type = "button"; row.className = "ledger-row";
      row.innerHTML = `<span class="ledger-k">${r.k}</span><span class="ledger-v num">${r.v}</span>`;
      row.onclick = () => onInspectMetric(r.key);
      sec.append(row);
    });
    statPlate.append(sec);

    grid.append(gearPlate, statPlate);
    root.append(grid);

    // Embed full editable Skills & Supports Workspace directly inside Overview
    if (skillsView) {
      skillsView.update(ctx);
      root.append(skillsView.el);
    }
  }

  return { el: root, update };
}
