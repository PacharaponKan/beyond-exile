// Skills & Support Management Workspace (Step 2)
// Uses verified PoB2 Gems (`data/gems.json`), Skill Resolution Registry, real PoB2 Support Compatibility
// (`pobResult.supports[]`), Build Store v2 commands, and Asset Provider gem artwork!

import { svgIcon } from "./icons.mjs";
import { t } from "../i18n.mjs";

export function createSkillsView({
  gemsCatalog,
  assetResolver,
  tooltip,
  onOpenGemPicker,
  onSelectMainGroup,
  onUpdateGroup,
  onRemoveGroup,
  onSetPart,
  onSetWeaponSet,
  onRemoveSupport,
  onUpdateSupport,
  onInspectGem
}) {
  const root = document.createElement("div");
  root.className = "ov-stack";
  root.id = "view-skills";

  const gemByName = new Map();
  for (const g of gemsCatalog?.gems || []) {
    const key = g.name.toLowerCase();
    if (!gemByName.has(key)) gemByName.set(key, g);
  }

  function findGrantedSkills(build) {
    const out = [];
    for (const [slot, item] of Object.entries(build.equipment.slots || {})) {
      if (!item?.raw) continue;
      for (const line of item.raw.split(/\r?\n/)) {
        const m = line.match(/Grants Skill:\s*(?:Level\s+(\d+)\s+)?(.+?)(?:\s*\(|$)/i);
        if (m) out.push({ slot, itemName: item.label || slot, level: m[1] ? Number(m[1]) : 1, skillName: m[2].trim() });
      }
    }
    return out;
  }

  function update(ctx) {
    const { build, pobResult } = ctx;
    root.replaceChildren();

    // Top Workspace Toolbar
    const headPlate = document.createElement("section");
    headPlate.className = "poe-plate";
    const bar = document.createElement("div");
    bar.className = "items-toolbar";
    bar.style.marginBottom = "0";

    const ttl = document.createElement("span");
    ttl.className = "poe-plate-title";
    ttl.textContent = `${t("skillsTitle")} (${build.skills.groups.length})`;

    const right = document.createElement("div");
    right.className = "toolbar-cluster";
    const d = pobResult?.defence;
    if (d?.spirit != null) {
      const sp = document.createElement("span");
      sp.className = "status-chip";
      sp.innerHTML = `<span class="dot" style="background:var(--col-spirit)"></span><span class="num">${t("kpiSpirit")}: ${Math.round(d.free ?? d.spirit)} / ${Math.round(d.spirit)}</span>`;
      right.append(sp);
    }
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn-iron primary";
    addBtn.id = "btn-add-skill-group";
    addBtn.textContent = `+ ${t("skillsAddGroup")}`;
    addBtn.onclick = () => onOpenGemPicker({ nextMode: "active", groupId: null });
    right.append(addBtn);

    bar.append(ttl, right);
    headPlate.append(bar);
    root.append(headPlate);

    if (!build.skills.groups.length) {
      const empty = document.createElement("div");
      empty.className = "empty-hint";
      empty.textContent = t("skillsEmpty");
      root.append(empty);
    }

    // Build support compatibility map from REAL PoB2 result for the Main Group
    const compatByName = new Map();
    for (const s of pobResult?.supports || []) {
      if (s?.name) compatByName.set(s.name.toLowerCase(), s);
    }

    for (const grp of build.skills.groups) {
      const activeGem = grp.gems[0];
      if (!activeGem) continue;
      const meta = gemByName.get(activeGem.name.toLowerCase()) || {
        id: null, name: activeGem.name, kind: "active", color: "w", tags: [], parts: [], resolutionStatus: "unknown"
      };
      const isMain = build.skills.mainGroupId === grp.id;

      const card = document.createElement("section");
      card.className = `skill-group ${isMain ? "is-main" : ""} ${grp.enabled === false ? "is-disabled" : ""}`;
      card.dataset.groupId = grp.id;

      // Top row: Active Gem Socket + Identity + Level/Quality/Part/WeaponSet/Main
      const top = document.createElement("div");
      top.className = "sg-top";

      const ident = document.createElement("div");
      ident.className = "sg-identity";
      const sock = document.createElement("div");
      sock.className = "gem-socket active-lg";
      sock.dataset.color = meta.color || "w";
      if (assetResolver) {
        assetResolver.renderArtwork(sock, { type: "gem", gameId: meta.id, name: activeGem.name }, svgIcon("skills"), { alt: activeGem.name });
      } else {
        sock.innerHTML = svgIcon("skills");
      }
      sock.style.cursor = "pointer";
      sock.onpointerenter = e => tooltip.show({ kind: "gem", gem: meta, groupGem: activeGem, clientX: e.clientX, clientY: e.clientY });
      sock.onpointermove = e => tooltip.move(e.clientX, e.clientY);
      sock.onpointerleave = () => tooltip.hide();
      sock.onclick = () => onInspectGem?.({ gem: meta, groupGem: activeGem, group: grp });

      const tw = document.createElement("div");
      tw.className = "sg-title-wrap";
      const nr = document.createElement("div");
      nr.className = "sg-name-row";
      const nm = document.createElement("span");
      nm.className = "sg-name";
      nm.textContent = activeGem.name;
      nm.style.cursor = "pointer";
      nm.onpointerenter = sock.onpointerenter;
      nm.onpointermove = sock.onpointermove;
      nm.onpointerleave = sock.onpointerleave;
      nm.onclick = sock.onclick;
      nr.append(nm);

      if (meta.isTriggered) {
        const tg = document.createElement("span"); tg.className = "compat-pill warn"; tg.textContent = "TRIGGERED"; nr.append(tg);
      }
      if (meta.resolutionStatus && !["exact_match", "pob2_direct", "support"].includes(meta.resolutionStatus)) {
        const dg = document.createElement("span");
        dg.className = "compat-pill warn";
        dg.textContent = meta.resolutionStatus;
        dg.title = t("skillResolutionNote");
        nr.append(dg);
      }
      if (isMain && pobResult) {
        const dpsChip = document.createElement("span");
        dpsChip.className = "tag-badge";
        dpsChip.style.color = "var(--txt-gold-hi)";
        dpsChip.style.borderColor = "var(--edge-gold)";
        dpsChip.textContent = pobResult.showAverage
          ? `${Number(pobResult.rawCombined || 0).toFixed(1)} / use`
          : `${Number(pobResult.total || 0).toFixed(1)} DPS`;
        nr.append(dpsChip);
      }

      const tagsEl = document.createElement("div");
      tagsEl.className = "sg-tags";
      tagsEl.textContent = meta.tags?.join(", ") || meta.gemType || "";
      tw.append(nr, tagsEl);
      ident.append(sock, tw);

      // Controls cluster
      const ctrls = document.createElement("div");
      ctrls.className = "sg-controls";

      // Main Skill button
      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = `btn-iron compact ${isMain ? "primary" : ""}`;
      mainBtn.textContent = isMain ? `★ ${t("skillsMain")}` : t("skillsSetMain");
      mainBtn.onclick = () => onSelectMainGroup(grp.id);
      ctrls.append(mainBtn);

      // Stat Set / Skill Part dropdown (when verified parts exist!)
      if (meta.parts?.length > 1) {
        const partSel = document.createElement("select");
        partSel.className = "poe-select";
        partSel.style.height = "24px";
        partSel.dataset.partSelect = grp.id;
        for (const p of meta.parts) {
          const o = document.createElement("option");
          o.value = p.label;
          o.textContent = p.label;
          if ((grp.activePartName || meta.parts[0].label) === p.label) o.selected = true;
          partSel.append(o);
        }
        partSel.onchange = () => onSetPart(grp.id, partSel.value);
        ctrls.append(partSel);
      }

      // Level & Quality inputs
      const lvBox = document.createElement("label");
      lvBox.className = "num-mini";
      lvBox.textContent = "Lv";
      const lvIn = document.createElement("input");
      lvIn.type = "number"; lvIn.min = "1"; lvIn.max = "40"; lvIn.value = String(activeGem.level || 18);
      lvIn.onchange = () => {
        const nextGrp = structuredClone(grp);
        nextGrp.gems[0].level = Math.max(1, Math.min(40, Number(lvIn.value) || 1));
        onUpdateGroup(nextGrp);
      };
      lvBox.append(lvIn);

      const qBox = document.createElement("label");
      qBox.className = "num-mini";
      qBox.textContent = "Q%";
      const qIn = document.createElement("input");
      qIn.type = "number"; qIn.min = "0"; qIn.max = "23"; qIn.value = String(activeGem.quality || 0);
      qIn.onchange = () => {
        const nextGrp = structuredClone(grp);
        nextGrp.gems[0].quality = Math.max(0, Math.min(23, Number(qIn.value) || 0));
        onUpdateGroup(nextGrp);
      };
      qBox.append(qIn);

      // Weapon Set selector (`Active` / `Set I` / `Set II`)
      const wsSel = document.createElement("select");
      wsSel.className = "poe-select";
      wsSel.style.height = "24px";
      [["active", t("skillsWsActive")], ["1", `${t("wsLabel")} I`], ["2", `${t("wsLabel")} II`]].forEach(([v, l]) => {
        const o = document.createElement("option");
        o.value = v; o.textContent = l;
        if (String(grp.weaponSet ?? "active") === v) o.selected = true;
        wsSel.append(o);
      });
      wsSel.onchange = () => onSetWeaponSet(grp.id, wsSel.value === "1" ? 1 : wsSel.value === "2" ? 2 : "active");

      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "btn-iron compact danger";
      rmBtn.textContent = "×";
      rmBtn.title = t("deleteItem");
      rmBtn.onclick = () => onRemoveGroup(grp.id);

      ctrls.append(lvBox, qBox, wsSel, rmBtn);
      top.append(ident, ctrls);
      card.append(top);

      // Support Gem Socket Rail
      const rail = document.createElement("div");
      rail.className = "support-rail";

      grp.gems.slice(1).forEach((sg, idxOffset) => {
        const supIndex = idxOffset + 1;
        const smeta = gemByName.get(sg.name.toLowerCase()) || { id: null, name: sg.name, kind: "support", color: "w", tags: [] };
        const compat = isMain ? compatByName.get(sg.name.toLowerCase()) || null : null;
        const isBad = compat && compat.compatible === false;

        const chip = document.createElement("div");
        chip.className = `support-chip ${isBad ? "incompat" : ""}`;
        chip.dataset.supportName = sg.name;

        const sSock = document.createElement("div");
        sSock.className = "gem-socket support-sm";
        sSock.dataset.color = smeta.color || "w";
        if (assetResolver) {
          assetResolver.renderArtwork(sSock, { type: "gem", gameId: smeta.id, name: sg.name }, svgIcon("skills"), { alt: sg.name });
        } else {
          sSock.innerHTML = svgIcon("skills");
        }

        const nmEl = document.createElement("span");
        nmEl.className = "support-chip-name";
        nmEl.textContent = sg.name;

        const lvEl = document.createElement("span");
        lvEl.className = "support-chip-lv num";
        lvEl.textContent = `Lv${sg.level || 1}`;

        chip.append(sSock, nmEl, lvEl);

        if (compat) {
          const cp = document.createElement("span");
          cp.className = `compat-pill ${compat.compatible ? "ok" : "bad"}`;
          cp.textContent = compat.compatible ? (compat.active ? "OK" : "IDLE") : "INCOMPAT";
          chip.append(cp);
        }

        const del = document.createElement("button");
        del.type = "button";
        del.className = "support-chip-del";
        del.textContent = "×";
        del.onclick = e => { e.stopPropagation(); onRemoveSupport(grp.id, supIndex); };
        chip.append(del);

        chip.onpointerenter = e => tooltip.show({ kind: "gem", gem: smeta, groupGem: sg, compat, clientX: e.clientX, clientY: e.clientY });
        chip.onpointermove = e => tooltip.move(e.clientX, e.clientY);
        chip.onpointerleave = () => tooltip.hide();
        chip.onclick = () => onInspectGem?.({ gem: smeta, groupGem: sg, compat, group: grp, supportIndex: supIndex, onUpdateSupport });

        rail.append(chip);
      });

      const addSup = document.createElement("button");
      addSup.type = "button";
      addSup.className = "support-add-btn";
      addSup.dataset.addSupport = grp.id;
      addSup.textContent = `+ ${t("skillsAddSupport")}`;
      addSup.onclick = () => onOpenGemPicker({ nextMode: "support", groupId: grp.id });
      rail.append(addSup);

      card.append(rail);
      root.append(card);
    }

    // Granted Skills section (read honestly from equipped items!)
    const granted = findGrantedSkills(build);
    if (granted.length) {
      const gPlate = document.createElement("section");
      gPlate.className = "poe-plate";
      const gh = document.createElement("div");
      gh.className = "poe-plate-head";
      gh.innerHTML = `<span class="poe-plate-title">${t("skillsGranted")} (${granted.length})</span>`;
      gPlate.append(gh);
      for (const gs of granted) {
        const r = document.createElement("div");
        r.className = "ledger-row";
        r.style.cursor = "default";
        r.innerHTML = `<span class="ledger-k">${gs.skillName} (Lv ${gs.level})</span><span class="ledger-v">${gs.slot} · ${gs.itemName}</span>`;
        gPlate.append(r);
      }
      root.append(gPlate);
    }
  }

  return { el: root, update };
}
