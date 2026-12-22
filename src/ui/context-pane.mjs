// Right Contextual Pane: Advanced 4-Layer Calculation Inspector | Item / Gem / Passive Inspector | History | Notes
// Strictly backed by real PoB2 calculation results (`core/calc-result.mjs` + `src/calc-inspector-utils.mjs`) —
// ZERO fabricated formula traces, ZERO fake modifier attributions!

import { parseItemText, validSlotsForCategory } from "../item-parser.mjs";
import { buildItemCardElement, buildDiffBox, buildGemTooltipCard } from "./item-tooltip.mjs";
import { buildFourLayerInspector } from "../calc-inspector-utils.mjs";
import { ATTR_CHOICE_MAP } from "../tree-graph.mjs";
import { t } from "../i18n.mjs";

function makeProvBadge(code) {
  const s = document.createElement("span");
  const c = code || "unknown";
  s.className = `prov-badge prov-${c}`;
  s.textContent = c.replace(/_/g, " ");
  return s;
}

export function createContextPane({
  onEquipFromCollection,
  onUnequipSlot,
  onEditItem,
  onDuplicateItem,
  onDeleteItem,
  onUndo,
  onRedo,
  onSaveNotes,
  onNavigateSource,
  onFocusPassive,
  onTogglePassive,
  onChangePassiveChoice
}) {
  const aside = document.createElement("aside");
  aside.className = "context-pane";
  aside.setAttribute("aria-label", "Contextual inspector");

  const tabs = document.createElement("div");
  tabs.className = "sub-tabs";
  tabs.setAttribute("role", "tablist");
  const tabDefs = [
    { id: "inspector", key: "tabInspector" },
    { id: "history",   key: "tabHistory" },
    { id: "notes",     key: "tabNotes" }
  ];
  const tabBtns = new Map();
  let activeTab = "inspector";
  let lastCtx = null;

  // Persistent open/collapse state for each of the 4 Inspector Layers (Layer 4 defaults collapsed until opened)
  const layerOpen = { 1: true, 2: true, 3: true, 4: false };

  for (const td of tabDefs) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sub-tab";
    b.setAttribute("role", "tab");
    b.onclick = () => { activeTab = td.id; if (lastCtx) update(lastCtx); };
    tabBtns.set(td.id, { btn: b, td });
    tabs.append(b);
  }

  const body = document.createElement("div");
  body.className = "context-body";
  aside.append(tabs, body);

  function makeLayerCard(num, titleText, extraBadge = null) {
    const wrap = document.createElement("div");
    wrap.className = `insp-layer ${layerOpen[num] ? "" : "is-collapsed"}`;
    wrap.dataset.inspectorLayer = String(num);
    wrap.id = `insp-layer-${num}`;

    const head = document.createElement("button");
    head.type = "button";
    head.className = "insp-layer-head";
    head.setAttribute("aria-expanded", String(layerOpen[num]));
    const left = document.createElement("span");
    left.textContent = `Layer ${num} · ${titleText}`;
    const right = document.createElement("span");
    right.style.display = "inline-flex";
    right.style.alignItems = "center";
    right.style.gap = "6px";
    if (extraBadge) right.append(extraBadge);
    const chev = document.createElement("span");
    chev.textContent = layerOpen[num] ? "▾" : "▸";
    right.append(chev);
    head.append(left, right);

    head.onclick = () => {
      layerOpen[num] = !layerOpen[num];
      wrap.classList.toggle("is-collapsed", !layerOpen[num]);
      head.setAttribute("aria-expanded", String(layerOpen[num]));
      chev.textContent = layerOpen[num] ? "▾" : "▸";
    };

    const lBody = document.createElement("div");
    lBody.className = "insp-layer-body";
    wrap.append(head, lBody);
    return { wrap, lBody };
  }

  function renderFourLayerMetric(ctx) {
    const { build, pobResult, calcV1, selection, treeGraph, isStale, engineState } = ctx;
    const model = buildFourLayerInspector(calcV1, selection.key, {
      build,
      treeGraph,
      isStale,
      engineState,
      rawBridge: pobResult
    });

    if (model.isStale) {
      const stale = document.createElement("div");
      stale.className = "calc-stale-banner";
      stale.style.marginBottom = "8px";
      stale.style.width = "100%";
      stale.textContent = "⟳ Stale result — recalculating with PoB2…";
      body.append(stale);
    }

    // --- LAYER 1: RESULT ---
    const l1 = makeLayerCard(1, t("inspLayer1"), makeProvBadge(model.layer1.provenance));
    const titleEl = document.createElement("div");
    titleEl.style.fontSize = "12px";
    titleEl.style.color = "var(--txt-body)";
    titleEl.style.fontWeight = "600";
    titleEl.textContent = model.layer1.title;

    const valEl = document.createElement("div");
    valEl.className = "insp-l1-val num";
    valEl.textContent = model.layer1.unit && model.available
      ? `${model.layer1.formattedValue} ${model.layer1.unit}`
      : String(model.layer1.formattedValue);

    const metaRow = document.createElement("div");
    metaRow.className = "insp-l1-meta";
    const provLbl = document.createElement("span");
    provLbl.style.fontSize = "10.5px";
    provLbl.style.color = "var(--txt-dim)";
    provLbl.textContent = `Completeness:`;
    metaRow.append(provLbl, makeProvBadge(model.layer1.completeness));
    if (model.layer1.provenance !== model.layer1.completeness) {
      metaRow.append(makeProvBadge(model.layer1.provenance));
    }

    const ctxGrid = document.createElement("div");
    ctxGrid.className = "insp-ctx-grid";
    const detail = model.layer1.context;
    for (const [key, value] of [["Skill",detail.skill],["Part",detail.part],["Set",detail.weaponSet],["Enemy","Lv."+(detail.enemyLevel ?? "?")]]) {
      const cell = document.createElement("div");
      const label = document.createElement("span");
      const content = document.createElement("strong");
      label.textContent = key + ": ";
      content.textContent = value;
      cell.append(label,content);
      ctxGrid.append(cell);
    }
    l1.lBody.append(titleEl, valEl, metaRow, ctxGrid);
    if (ctx.engineError) {
      const error = document.createElement("p");
      error.className = "tip-adv-note";
      error.textContent = "PoB2 · " + ctx.engineError;
      l1.lBody.append(error);
    }
    body.append(l1.wrap);

    // --- LAYER 2: BREAKDOWN ---
    const l2Count = document.createElement("span");
    l2Count.className = "num";
    l2Count.style.fontSize = "10px";
    l2Count.style.color = "var(--txt-dim)";
    l2Count.textContent = `${model.layer2.steps.length}`;
    const l2 = makeLayerCard(2, t("inspLayer2"), l2Count);

    if (!model.layer2.steps.length) {
      const na = document.createElement("div");
      na.className = "empty-hint";
      na.textContent = "Not Available from Engine — PoB2 does not expose intermediate breakdown steps for this metric.";
      l2.lBody.append(na);
    } else {
      const sec = document.createElement("div");
      sec.className = "ledger-section";
      for (const st of model.layer2.steps) {
        const r = document.createElement("div");
        r.className = "ledger-row";
        r.style.cursor = "default";
        const k = document.createElement("span");
        k.className = "ledger-k";
        k.textContent = st.label;
        const v = document.createElement("span");
        v.className = "ledger-v num";
        v.textContent = st.value;
        r.append(k, v);
        sec.append(r);
      }
      l2.lBody.append(sec);
    }
    for (const notice of model.layer2.notices || []) {
      const n = document.createElement("div");
      n.className = "tip-adv-note";
      n.textContent = notice;
      l2.lBody.append(n);
    }
    body.append(l2.wrap);

    // --- LAYER 3: MODIFIER SOURCES ---
    const l3Count = document.createElement("span");
    l3Count.className = "num";
    l3Count.style.fontSize = "10px";
    l3Count.style.color = "var(--txt-dim)";
    l3Count.textContent = `${model.layer3.totalMatched}`;
    const l3 = makeLayerCard(3, t("inspLayer3"), l3Count);

    if (!model.layer3.groups.length) {
      const note = document.createElement("div");
      note.className = "empty-hint";
      note.textContent = model.layer3.hasEngineSources
        ? t("inspNoSources")
        : "Not Available from Engine — modifier source list unavailable for this result.";
      l3.lBody.append(note);
    } else {
      for (const grp of model.layer3.groups) {
        const gDiv = document.createElement("div");
        gDiv.className = "insp-src-group";
        const gh = document.createElement("div");
        gh.className = "insp-src-ghead";
        gh.innerHTML = `<span>${grp.title}</span><span class="num">${grp.items.length}</span>`;
        gDiv.append(gh);

        for (const item of grp.items.slice(0, 20)) {
          const row = document.createElement("div");
          row.className = `insp-src-row ${item.nav ? "is-link" : ""}`;
          const left = document.createElement("span");
          left.textContent = `${item.label} · ${item.mod.name} (${item.mod.type})${item.verified ? "" : " [Unverified]"}`;
          const val = document.createElement("span");
          val.className = "num";
          val.style.color = "var(--txt-gold-hi)";
          val.style.fontWeight = "600";
          val.textContent = String(item.mod.value);
          row.append(left, val);
          if (item.nav) {
            row.title = "Jump to source";
            row.onclick = () => onNavigateSource?.(item.nav);
          }
          gDiv.append(row);
        }
        l3.lBody.append(gDiv);
      }
    }
    body.append(l3.wrap);

    // --- LAYER 4: TECHNICAL TRACE ---
    const l4 = makeLayerCard(4, t("inspLayer4"));
    const tech = model.layer4;
    const tRows = [
      ["Engine Version", tech.engineVersion],
      ["Game Data", tech.gameDataVersion],
      ["PoB2 Commit", tech.pobCommit ? String(tech.pobCommit).slice(0, 10) : "Unknown"],
      ["Request ID", tech.requestId || "—"],
      ["Compute Time", tech.durationMs != null ? `${tech.durationMs} ms` : "—"],
      ["Skill / Part", `${tech.skillId || "None"} · ${tech.skillPart || "Base"}`],
      ["Weapon Set", tech.weaponSet === 2 ? "Set II" : "Set I"],
      ["Enemy Lv / Arm", `Lv.${tech.enemyContext?.level ?? "?"} / ${tech.enemyContext?.armour ?? "?"}`],
      ["Applied Config", Object.keys(tech.appliedConfig || {}).length ? Object.entries(tech.appliedConfig).map(([k, v]) => `${k}=${v}`).join(", ") : "None"]
    ];

    const tSec = document.createElement("div");
    tSec.className = "ledger-section";
    for (const [k, v] of tRows) {
      const r = document.createElement("div");
      r.className = "ledger-row";
      r.style.cursor = "default";
      r.innerHTML = `<span class="ledger-k">${k}</span><span class="ledger-v num" style="font-size:10.5px;">${v}</span>`;
      tSec.append(r);
    }
    l4.lBody.append(tSec);

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn-iron compact";
    copyBtn.id = "insp-copy-tech";
    copyBtn.textContent = t("inspCopyTech");
    copyBtn.onclick = async () => {
      const payload = JSON.stringify({ metricId: model.metricId, layer1: model.layer1, layer4: tech }, null, 2);
      try {
        await navigator.clipboard.writeText(payload);
        copyBtn.textContent = "✓ Copied Technical JSON";
      } catch {
        copyBtn.textContent = "✓ Prepared Technical JSON";
      }
      setTimeout(() => { copyBtn.textContent = t("inspCopyTech"); }, 1600);
    };
    l4.lBody.append(copyBtn);

    if (tech.rawFields) {
      const pre = document.createElement("pre");
      pre.className = "insp-tech-pre";
      pre.textContent = JSON.stringify(tech.rawFields, null, 2);
      l4.lBody.append(pre);
    }

    for (const lim of tech.knownLimitations || []) {
      const d = document.createElement("div");
      d.className = "tip-adv-note";
      d.textContent = lim;
      l4.lBody.append(d);
    }
    body.append(l4.wrap);
  }

  function renderPassiveInspector(ctx) {
    const { build, selection, treeGraph } = ctx;
    const node = treeGraph?.byId?.get(selection.nodeId);
    if (!node) {
      const empty = document.createElement("div");
      empty.className = "empty-hint";
      empty.textContent = `Passive node #${selection.nodeId} not found in active tree dataset.`;
      body.append(empty);
      return;
    }

    const activeSet = build.passives.activeSet === 2 ? 2 : 1;
    const s1 = new Set(build.passives.sets["1"].nodes);
    const s2 = new Set(build.passives.sets["2"].nodes);
    const in1 = s1.has(node.id);
    const in2 = s2.has(node.id);
    const statusText = in1 && in2 ? "Allocated (Global)"
      : in1 ? "Allocated (Weapon Set I)"
      : in2 ? "Allocated (Weapon Set II)"
      : "Unallocated";

    const head = document.createElement("div");
    head.className = "ledger-head";
    head.textContent = `${node.name} (#${node.id})`;
    body.append(head);

    const plate = document.createElement("div");
    plate.className = "poe-plate";
    plate.style.padding = "10px";
    plate.style.display = "flex";
    plate.style.flexDirection = "column";
    plate.style.gap = "8px";

    const meta = document.createElement("div");
    meta.style.fontSize = "11.5px";
    meta.style.color = "var(--txt-gold)";
    meta.textContent = `${node.asc ? `${node.asc} · ` : ""}${node.kind.toUpperCase()} · ${statusText}`;
    plate.append(meta);

    const statsWrap = document.createElement("div");
    statsWrap.style.display = "flex";
    statsWrap.style.flexDirection = "column";
    statsWrap.style.gap = "4px";
    for (const line of node.stats || []) {
      const s = document.createElement("div");
      s.style.color = "var(--txt-magic)";
      s.style.fontSize = "12px";
      s.textContent = line;
      statsWrap.append(s);
    }
    plate.append(statsWrap);

    if (node.isAttr) {
      const curChoice = build.passives.sets[String(activeSet)].choices?.[String(node.id)] || build.passives.defaultTravelAttr || 1;
      const row = document.createElement("div");
      row.style.display = "flex";
      row.style.gap = "6px";
      for (const [choiceNum, info] of Object.entries(ATTR_CHOICE_MAP)) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn-iron compact";
        b.style.color = info.color;
        b.setAttribute("aria-pressed", String(Number(choiceNum) === Number(curChoice)));
        b.textContent = `+5 ${info.short}`;
        b.onclick = () => onChangePassiveChoice?.({ nodeId: node.id, choice: Number(choiceNum), mode: "global" });
        row.append(b);
      }
      plate.append(row);
    }

    if (node.unsupportedVariant) {
      const w = document.createElement("div");
      w.className = "insp-diag-item";
      w.textContent = "⚠ Unsupported Non-Attribute Choice Variant: PoB2 bridge currently handles Attribute Travel switches only; flagged in Diagnostics.";
      plate.append(w);
    }

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "6px";
    actions.style.flexWrap = "wrap";
    const btnCenter = document.createElement("button");
    btnCenter.type = "button";
    btnCenter.className = "btn-iron compact";
    btnCenter.textContent = t("treeCenterNode");
    btnCenter.onclick = () => onFocusPassive?.(node.id);
    actions.append(btnCenter);

    if (!treeGraph.isRootNode(node.id, build.character.className, build.character.ascendancy)) {
      const btnTog = document.createElement("button");
      btnTog.type = "button";
      btnTog.className = `btn-iron compact ${in1 || in2 ? "danger" : "primary"}`;
      btnTog.textContent = in1 || in2 ? "Refund Node" : "Allocate Path";
      btnTog.onclick = () => onTogglePassive?.(node.id);
      actions.append(btnTog);
    }
    plate.append(actions);
    body.append(plate);
  }

  function renderInspector(ctx) {
    const { build, pobResult, selection } = ctx;
    const activeSet = build.equipment.activeWeaponSet === 2 ? 2 : 1;

    if (!selection) {
      const p = document.createElement("div");
      p.className = "empty-hint";
      p.textContent = t("inspEmpty");
      body.append(p);
      return;
    }

    if (selection.kind === "passive") {
      renderPassiveInspector(ctx);
      return;
    }

    if (selection.kind === "gem" && selection.gem) {
      const card = buildGemTooltipCard(selection.gem, {
        assetResolver: ctx.assetResolver,
        groupGem: selection.groupGem,
        compat: selection.compat
      });
      card.classList.add("embedded");
      body.append(card);
      return;
    }

    if (selection.kind === "warnings") {
      const h = document.createElement("div");
      h.className = "ledger-head";
      h.textContent = t("inspUnparsedTitle");
      body.append(h);
      const list = pobResult?.unparsedItems || [];
      if (!list.length) {
        const ok = document.createElement("div");
        ok.className = "empty-hint";
        ok.textContent = t("ovNoWarnings");
        body.append(ok);
        return;
      }
      for (const u of list) {
        const card = document.createElement("div");
        card.className = "poe-plate";
        card.style.marginBottom = "8px";
        card.style.padding = "8px 10px";
        const top = document.createElement("div");
        top.style.fontWeight = "700";
        top.style.color = "var(--col-warn)";
        top.textContent = `${u.slot} — ${u.name}`;
        card.append(top);
        for (const ln of u.lines || []) {
          const r = document.createElement("div");
          r.style.fontSize = "11.5px";
          r.style.color = "var(--txt-dim)";
          r.style.marginTop = "4px";
          r.textContent = `• ${ln.line}`;
          card.append(r);
        }
        body.append(card);
      }
      return;
    }

    if (selection.kind === "metric") {
      renderFourLayerMetric(ctx);
      return;
    }

    if (selection.kind === "slot" || selection.kind === "collection") {
      const item = selection.kind === "slot"
        ? build.equipment.slots[selection.slot]
        : build.equipment.stash[selection.index];
      if (!item) {
        const empty = document.createElement("div");
        empty.className = "empty-hint";
        empty.textContent = `${selection.slot || ""} — ${t("emptySlot")}`;
        body.append(empty);
        return;
      }
      const parsed = parseItemText(item.raw);
      if (!parsed) return;

      const bar = document.createElement("div");
      bar.style.display = "flex";
      bar.style.flexWrap = "wrap";
      bar.style.gap = "5px";
      bar.style.marginBottom = "9px";

      const targets = validSlotsForCategory(parsed.category, activeSet);
      if (selection.kind === "collection") {
        for (const slotName of targets) {
          const eqBtn = document.createElement("button");
          eqBtn.type = "button";
          eqBtn.className = "btn-iron primary compact";
          eqBtn.textContent = `${t("equipTo")} ${slotName}`;
          eqBtn.onclick = () => onEquipFromCollection(selection.index, slotName);
          bar.append(eqBtn);
        }
      } else {
        const unBtn = document.createElement("button");
        unBtn.type = "button";
        unBtn.className = "btn-iron compact";
        unBtn.textContent = t("unequip");
        unBtn.onclick = () => onUnequipSlot(selection.slot);
        bar.append(unBtn);
      }

      const editBtn = document.createElement("button");
      editBtn.type = "button"; editBtn.className = "btn-iron compact"; editBtn.textContent = t("editItem");
      editBtn.onclick = () => onEditItem(selection);
      bar.append(editBtn);

      if (selection.kind === "collection") {
        const dupBtn = document.createElement("button");
        dupBtn.type = "button"; dupBtn.className = "btn-iron compact"; dupBtn.textContent = t("duplicate");
        dupBtn.onclick = () => onDuplicateItem(selection.index);
        const delBtn = document.createElement("button");
        delBtn.type = "button"; delBtn.className = "btn-iron compact danger"; delBtn.textContent = t("deleteItem");
        delBtn.onclick = () => onDeleteItem(selection.index);
        bar.append(dupBtn, delBtn);
      }
      body.append(bar);

      const unparsedHit = (pobResult?.unparsedItems || []).find(
        u => u.name && parsed.name && u.name.toLowerCase() === parsed.name.toLowerCase()
      );

      body.append(buildItemCardElement(parsed, {
        advanced: parsed.hasAdvancedMeta,
        embedded: true,
        isEquipped: selection.kind === "slot",
        charLevel: build.character.level,
        unparsedLines: unparsedHit?.lines || [],
        assetResolver: ctx.assetResolver
      }));

      if (selection.kind === "collection" && targets[0]) {
        const eqItem = build.equipment.slots[targets[0]];
        const eqParsed = eqItem ? parseItemText(eqItem.raw) : null;
        const diffEl = buildDiffBox(parsed, eqParsed, targets[0]);
        diffEl.style.maxWidth = "100%";
        diffEl.style.marginTop = "9px";
        body.append(diffEl);
      }
    }
  }

  function renderHistory(ctx) {
    const h = ctx.history;
    const bar = document.createElement("div");
    bar.style.display = "flex";
    bar.style.gap = "6px";
    bar.style.marginBottom = "10px";
    const u = document.createElement("button");
    u.type = "button"; u.className = "btn-iron"; u.textContent = `↶ ${t("histUndoCount")} (${h.undoCount})`; u.disabled = !h.undoCount;
    u.onclick = onUndo;
    const r = document.createElement("button");
    r.type = "button"; r.className = "btn-iron"; r.textContent = `↷ ${t("histRedoCount")} (${h.redoCount})`; r.disabled = !h.redoCount;
    r.onclick = onRedo;
    bar.append(u, r);
    body.append(bar);

    if (!h.undoTypes?.length && !h.redoTypes?.length) {
      const e = document.createElement("div");
      e.className = "empty-hint";
      e.textContent = t("histEmpty");
      body.append(e);
      return;
    }
    const sec = document.createElement("div");
    sec.className = "ledger-section";
    [...h.undoTypes].reverse().forEach((type, idx) => {
      const row = document.createElement("div");
      row.className = "ledger-row";
      row.style.cursor = "default";
      row.innerHTML = `<span class="ledger-k">${type}</span><span class="ledger-v num">#${h.undoTypes.length - idx}</span>`;
      sec.append(row);
    });
    body.append(sec);
  }

  function renderNotes(ctx) {
    const lbl = document.createElement("div");
    lbl.className = "ledger-head";
    lbl.textContent = t("notesLabel");
    const ta = document.createElement("textarea");
    ta.className = "poe-textarea";
    ta.style.width = "100%";
    ta.style.minHeight = "260px";
    ta.style.marginTop = "6px";
    ta.placeholder = t("notesPlaceholder");
    ta.value = ctx.build.config?.notes || "";
    let timer = null;
    ta.oninput = () => {
      clearTimeout(timer);
      timer = setTimeout(() => onSaveNotes(ta.value), 350);
    };
    body.append(lbl, ta);
  }

  function update(ctx) {
    lastCtx = ctx;
    for (const [id, { btn, td }] of tabBtns) {
      btn.textContent = t(td.key);
      btn.setAttribute("aria-selected", String(activeTab === id));
    }
    body.replaceChildren();
    if (activeTab === "inspector") renderInspector(ctx);
    else if (activeTab === "history") renderHistory(ctx);
    else renderNotes(ctx);
  }

  return {
    el: aside,
    update,
    showInspector: () => { activeTab = "inspector"; if (lastCtx) update(lastCtx); },
    setLayerOpen: (num, open) => { layerOpen[num] = Boolean(open); if (lastCtx) update(lastCtx); }
  };
}
