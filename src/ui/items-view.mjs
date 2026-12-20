// Items Workspace (Approved Product Architecture):
// - Equipped Gear with clean `List | Paper Doll` toggle + Weapon Set I/II tabs
// - Searchable Item Collection (ZERO 12x12 Stash Grid / ZERO 12x5 Backpack Grid!)
// - Real Drag & Drop onto Paper Doll + Click -> Right Context Inspector + Hover PoE2 Tooltip

import { parseItemText, isItemValidForSlot, validSlotsForCategory } from "../item-parser.mjs";
import { svgIcon, categoryToIcon } from "./icons.mjs";
import { t } from "../i18n.mjs";

const RARITY_RANK = { Unique: 4, Rare: 3, Magic: 2, Normal: 1 };

export function getEquippedSlotDefs(activeSet) {
  const ws = activeSet === 2 ? 2 : 1;
  return [
    { pos: "weapon1", slot: ws === 2 ? "Weapon 1 Swap" : "Weapon 1", labelKey: "slotMain", icon: "weapon" },
    { pos: "weapon2", slot: ws === 2 ? "Weapon 2 Swap" : "Weapon 2", labelKey: "slotOff", icon: "offhand" },
    { pos: "helm",    slot: "Helmet",      labelKey: "slotHelm",   icon: "helm" },
    { pos: "amulet",  slot: "Amulet",      labelKey: "slotAmulet", icon: "amulet" },
    { pos: "body",    slot: "Body Armour", labelKey: "slotBody",   icon: "body" },
    { pos: "ring1",   slot: "Ring 1",      labelKey: "slotRing1",  icon: "ring" },
    { pos: "ring2",   slot: "Ring 2",      labelKey: "slotRing2",  icon: "ring" },
    { pos: "gloves",  slot: "Gloves",      labelKey: "slotGloves", icon: "gloves" },
    { pos: "belt",    slot: "Belt",        labelKey: "slotBelt",   icon: "belt" },
    { pos: "boots",   slot: "Boots",       labelKey: "slotBoots",  icon: "boots" }
  ];
}

function summarizeKeyStat(parsed) {
  if (!parsed) return "";
  if (parsed.weaponDps) return `${parsed.weaponDps.total.toFixed(1)} DPS`;
  if (parsed.energyShield) return `${parsed.energyShield} ES`;
  if (parsed.armour) return `${parsed.armour} AR`;
  if (parsed.evasion) return `${parsed.evasion} EV`;
  const lifeMod = parsed.explicits.find(m => /to maximum Life/i.test(m.text));
  if (lifeMod) return lifeMod.text.replace(/\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)/g, "").replace(/to maximum Life/i, "Life").trim();
  const resMod = parsed.implicits[0] || parsed.explicits[0];
  if (resMod) return resMod.text.replace(/\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)/g, "").slice(0, 26);
  return parsed.itemClass || "";
}

export function buildPaperDollElement({
  build,
  selection,
  tooltip,
  assetResolver,
  getDragPayload,
  setDragPayload,
  onSelectSlot,
  onSwitchWeaponSet,
  onEquipFromCollection,
  onMoveSlotToSlot,
  onOpenPaste,
  onOpenContext,
  showNames = true
}) {
  const activeSet = build.equipment.activeWeaponSet === 2 ? 2 : 1;
  const wrap = document.createElement("div");
  wrap.className = showNames ? "doll-wrap" : "doll-wrap no-names";

  const makeWsPair = side => {
    const pair = document.createElement("div");
    pair.className = `doll-ws-pair ${side}`;
    for (const s of [1, 2]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "doll-ws-tab";
      b.dataset.set = String(s);
      b.textContent = s === 1 ? "I" : "II";
      b.setAttribute("aria-pressed", String(activeSet === s));
      b.onclick = () => onSwitchWeaponSet(s);
      pair.append(b);
    }
    return pair;
  };
  wrap.append(makeWsPair("left"), makeWsPair("right"));

  for (const def of getEquippedSlotDefs(activeSet)) {
    const item = build.equipment.slots[def.slot] || null;
    const parsed = item ? parseItemText(item.raw) : null;
    const isSel = selection?.kind === "slot" && selection.slot === def.slot;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `doll-slot ${isSel ? "is-selected" : ""}`;
    btn.dataset.pos = def.pos;
    btn.dataset.slotName = def.slot;
    if (parsed) btn.dataset.rarity = parsed.rarity;

    const artBox = document.createElement("div");
    artBox.className = "doll-art-box";
    const fallbackSvg = svgIcon(parsed ? categoryToIcon(parsed.category) : def.icon);
    if (parsed && assetResolver) {
      assetResolver.renderArtwork(artBox, {
        type: "item",
        rarity: parsed.rarity,
        name: parsed.name,
        baseType: parsed.baseType
      }, fallbackSvg, { alt: parsed.name });
    } else {
      artBox.innerHTML = fallbackSvg;
    }
    btn.append(artBox);

    if (parsed) {
      btn.setAttribute("aria-label", parsed.name);
      if (showNames) {
        const nm = document.createElement("div");
        nm.className = "doll-slot-name";
        nm.textContent = parsed.name;
        btn.append(nm);
        if (parsed.weaponDps) {
          const tag = document.createElement("span");
          tag.className = "doll-slot-tag";
          tag.textContent = `${parsed.weaponDps.total.toFixed(0)} DPS`;
          btn.append(tag);
        }
      }
      btn.draggable = true;
      btn.ondragstart = e => {
        tooltip.hide();
        setDragPayload({ source: "slot", slot: def.slot, parsed });
        e.dataTransfer.setData("text/plain", item.id);
      };
      btn.ondragend = () => setDragPayload(null);
      btn.onpointerenter = e => tooltip.show({ parsed, sourceSlot: def.slot, isEquippedItem: true, activeSet, clientX: e.clientX, clientY: e.clientY });
      btn.onpointermove = e => tooltip.move(e.clientX, e.clientY);
      btn.onpointerleave = () => tooltip.hide();
    } else {
      const lbl = document.createElement("span");
      lbl.className = "doll-slot-lbl";
      lbl.textContent = t(def.labelKey);
      btn.append(lbl);
    }

    btn.ondragover = e => {
      const d = getDragPayload();
      if (!d) return;
      e.preventDefault();
      const ok = isItemValidForSlot(d.parsed, def.slot);
      btn.classList.toggle("is-drag-over", ok);
      btn.classList.toggle("is-drag-invalid", !ok);
    };
    btn.ondragleave = () => btn.classList.remove("is-drag-over", "is-drag-invalid");
    btn.ondrop = e => {
      e.preventDefault();
      btn.classList.remove("is-drag-over", "is-drag-invalid");
      const d = getDragPayload();
      setDragPayload(null);
      if (!d || !isItemValidForSlot(d.parsed, def.slot)) return;
      if (d.source === "collection") onEquipFromCollection(d.index, def.slot);
      else if (d.source === "slot" && d.slot !== def.slot) onMoveSlotToSlot(d.slot, def.slot);
    };

    btn.onclick = () => onSelectSlot(def.slot);
    btn.ondblclick = () => { if (!item) onOpenPaste({ targetSlot: def.slot }); };
    btn.oncontextmenu = e => {
      e.preventDefault();
      tooltip.hide();
      onOpenContext(e.clientX, e.clientY, { kind: "slot", slot: def.slot, item, parsed, activeSet });
    };
    wrap.append(btn);
  }
  return wrap;
}

export function createItemsView({
  onSwitchWeaponSet,
  onSelectSlot,
  onSelectCollectionItem,
  onEquipFromCollection,
  onUnequipToCollection,
  onMoveSlotToSlot,
  onOpenPaste,
  onOpenContext,
  tooltip
}) {
  const root = document.createElement("div");
  root.className = "ov-stack";
  root.id = "view-items";

  let equipMode = "doll"; // "list" | "doll"
  let search = "";
  let slotFilter = "all";
  let rarityFilter = "all";
  let sortMode = "dps";
  let lastCtx = null;

  function renderEquipped(ctx, parent) {
    const { build, pobResult, selection, assetResolver, getDragPayload, setDragPayload } = ctx;
    const activeSet = build.equipment.activeWeaponSet === 2 ? 2 : 1;

    const plate = document.createElement("section");
    plate.className = "poe-plate";

    const bar = document.createElement("div");
    bar.className = "items-toolbar";
    const title = document.createElement("span");
    title.className = "poe-plate-title";
    title.textContent = `${t("itemsTitle")} · ${t("wsLabel")} ${activeSet === 1 ? "I" : "II"}`;

    const right = document.createElement("div");
    right.className = "toolbar-cluster";

    const btnPaste = document.createElement("button");
    btnPaste.type = "button"; btnPaste.className = "btn-iron primary compact"; btnPaste.textContent = `+ ${t("pasteItem")}`;
    btnPaste.onclick = () => onOpenPaste({ targetSlot: "__stash__" });

    const btnList = document.createElement("button");
    btnList.type = "button"; btnList.className = "btn-iron compact"; btnList.id = "items-mode-list"; btnList.textContent = t("viewList");
    btnList.setAttribute("aria-pressed", String(equipMode === "list"));
    btnList.onclick = () => { equipMode = "list"; update(lastCtx); };

    const btnDoll = document.createElement("button");
    btnDoll.type = "button"; btnDoll.className = "btn-iron compact"; btnDoll.id = "items-mode-doll"; btnDoll.textContent = t("viewDoll");
    btnDoll.setAttribute("aria-pressed", String(equipMode === "doll"));
    btnDoll.onclick = () => { equipMode = "doll"; update(lastCtx); };

    right.append(btnPaste, btnList, btnDoll);
    bar.append(title, right);
    plate.append(bar);

    if (equipMode === "doll") {
      plate.append(buildPaperDollElement({
        build, selection, tooltip, assetResolver, getDragPayload, setDragPayload,
        onSelectSlot, onSwitchWeaponSet, onEquipFromCollection, onMoveSlotToSlot, onOpenPaste, onOpenContext
      }));
    } else {
      const list = document.createElement("div");
      list.className = "equip-list";
      const unparsedNames = new Set((pobResult?.unparsedItems || []).map(u => (u.name || "").toLowerCase()));

      for (const def of getEquippedSlotDefs(activeSet)) {
        const item = build.equipment.slots[def.slot] || null;
        const parsed = item ? parseItemText(item.raw) : null;
        const isSel = selection?.kind === "slot" && selection.slot === def.slot;

        const row = document.createElement("div");
        row.className = `equip-row ${isSel ? "is-selected" : ""}`;
        row.dataset.slotName = def.slot;
        if (parsed) row.dataset.rarity = parsed.rarity;

        const sLbl = document.createElement("span");
        sLbl.className = "equip-row-slot";
        sLbl.textContent = t(def.labelKey);

        const ico = document.createElement("span");
        ico.className = "equip-row-icon";
        const fallbackSvg = svgIcon(parsed ? categoryToIcon(parsed.category) : def.icon);
        if (parsed && assetResolver) {
          assetResolver.renderArtwork(ico, { type: "item", rarity: parsed.rarity, name: parsed.name, baseType: parsed.baseType }, fallbackSvg, { alt: parsed.name });
        } else {
          ico.innerHTML = fallbackSvg;
        }

        const info = document.createElement("div");
        info.className = "equip-row-info";
        const nm = document.createElement("div");
        nm.className = "equip-row-name";
        nm.textContent = parsed ? parsed.name : t("emptySlot");
        info.append(nm);
        if (parsed && parsed.baseType && parsed.baseType !== parsed.name) {
          const bs = document.createElement("div");
          bs.className = "equip-row-base";
          bs.textContent = parsed.baseType;
          info.append(bs);
        }

        const stat = document.createElement("span");
        stat.className = "equip-row-stat num";
        stat.textContent = parsed ? summarizeKeyStat(parsed) : "—";

        const tags = document.createElement("div");
        tags.className = "equip-row-tags";
        if (parsed?.corrupted) {
          const b = document.createElement("span"); b.className = "tag-badge corrupt"; b.textContent = "COR"; tags.append(b);
        }
        if (parsed && unparsedNames.has(parsed.name.toLowerCase())) {
          const b = document.createElement("span"); b.className = "tag-badge unparsed"; b.textContent = "UNP"; tags.append(b);
        }

        row.append(sLbl, ico, info, stat, tags);
        row.onclick = () => onSelectSlot(def.slot);
        row.ondragover = e => {
          const d = getDragPayload();
          if (!d || d.source !== "collection") return;
          e.preventDefault();
          const ok = isItemValidForSlot(d.parsed, def.slot);
          row.classList.toggle("is-drag-over", ok);
          row.classList.toggle("is-drag-invalid", !ok);
        };
        row.ondragleave = e => {
          if (!row.contains(e.relatedTarget)) row.classList.remove("is-drag-over", "is-drag-invalid");
        };
        row.ondrop = e => {
          e.preventDefault();
          row.classList.remove("is-drag-over", "is-drag-invalid");
          const d = getDragPayload();
          setDragPayload(null);
          if (!d || d.source !== "collection" || !isItemValidForSlot(d.parsed, def.slot)) return;
          onEquipFromCollection(d.index, def.slot);
        };
        row.oncontextmenu = e => {
          e.preventDefault();
          tooltip.hide();
          onOpenContext(e.clientX, e.clientY, { kind: "slot", slot: def.slot, item, parsed, activeSet });
        };
        if (parsed) {
          row.draggable = true;
          row.ondragstart = e => {
            tooltip.hide();
            setDragPayload({ source: "slot", slot: def.slot, parsed });
            e.dataTransfer.setData("text/plain", item.id);
          };
          row.ondragend = () => setDragPayload(null);
          row.onpointerenter = e => tooltip.show({ parsed, sourceSlot: def.slot, isEquippedItem: true, activeSet, clientX: e.clientX, clientY: e.clientY });
          row.onpointermove = e => tooltip.move(e.clientX, e.clientY);
          row.onpointerleave = () => tooltip.hide();
        }
        list.append(row);
      }
      plate.append(list);
    }

    parent.append(plate);
  }

  function renderCollection(ctx, parent) {
    const { build, selection, assetResolver, getDragPayload, setDragPayload } = ctx;
    const activeSet = build.equipment.activeWeaponSet === 2 ? 2 : 1;

    const plate = document.createElement("section");
    plate.className = "poe-plate coll-drop-zone";
    plate.id = "item-collection-plate";
    plate.ondragover = e => {
      const d = getDragPayload();
      if (!d || d.source !== "slot") return;
      e.preventDefault();
      plate.classList.add("is-drop-ready");
    };
    plate.ondragleave = e => {
      if (!plate.contains(e.relatedTarget)) plate.classList.remove("is-drop-ready");
    };
    plate.ondrop = e => {
      plate.classList.remove("is-drop-ready");
      const d = getDragPayload();
      if (!d || d.source !== "slot") return;
      e.preventDefault();
      setDragPayload(null);
      onUnequipToCollection?.(d.slot);
    };
    const head = document.createElement("div");
    head.className = "poe-plate-head";
    const ttl = document.createElement("span");
    ttl.className = "poe-plate-title";
    ttl.textContent = `${t("itemsCollection")} (${build.equipment.stash.length})`;
    head.append(ttl);
    plate.append(head);

    // Search + Slot + Rarity + Sort filters
    const filters = document.createElement("div");
    filters.className = "coll-filters";
    const qIn = document.createElement("input");
    qIn.type = "search"; qIn.className = "poe-input"; qIn.id = "coll-search"; qIn.placeholder = t("searchItems"); qIn.value = search;
    qIn.oninput = () => { search = qIn.value; renderListOnly(); };

    const sSel = document.createElement("select");
    sSel.className = "poe-select";
    [["all", t("filterAllSlots")], ["weapon", "Weapon"], ["offhand", "Offhand"], ["helm", "Helmet"], ["body", "Body"], ["gloves", "Gloves"], ["boots", "Boots"], ["amulet", "Amulet"], ["ring", "Ring"], ["belt", "Belt"]].forEach(([v, l]) => {
      const o = document.createElement("option"); o.value = v; o.textContent = l; if (v === slotFilter) o.selected = true; sSel.append(o);
    });
    sSel.onchange = () => { slotFilter = sSel.value; renderListOnly(); };

    const rSel = document.createElement("select");
    rSel.className = "poe-select";
    [["all", t("filterAllRarity")], ["Unique", "Unique"], ["Rare", "Rare"], ["Magic", "Magic"], ["Normal", "Normal"]].forEach(([v, l]) => {
      const o = document.createElement("option"); o.value = v; o.textContent = l; if (v === rarityFilter) o.selected = true; rSel.append(o);
    });
    rSel.onchange = () => { rarityFilter = rSel.value; renderListOnly(); };

    const sortSel = document.createElement("select");
    sortSel.className = "poe-select";
    [["dps", t("sortDps")], ["rarity", t("sortRarity")], ["name", t("sortName")]].forEach(([v, l]) => {
      const o = document.createElement("option"); o.value = v; o.textContent = l; if (v === sortMode) o.selected = true; sortSel.append(o);
    });
    sortSel.onchange = () => { sortMode = sortSel.value; renderListOnly(); };

    filters.append(qIn, sSel, rSel, sortSel);
    plate.append(filters);

    const listHost = document.createElement("div");
    listHost.className = "coll-list";
    plate.append(listHost);

    function renderListOnly() {
      listHost.replaceChildren();
      const q = search.trim().toLowerCase();
      let rows = build.equipment.stash.map((item, index) => ({ item, index, parsed: parseItemText(item.raw) })).filter(x => x.parsed);
      if (q) rows = rows.filter(x => x.parsed.searchIndex.includes(q));
      if (slotFilter !== "all") rows = rows.filter(x => x.parsed.category === slotFilter);
      if (rarityFilter !== "all") rows = rows.filter(x => x.parsed.rarity === rarityFilter);

      rows.sort((a, b) => {
        if (sortMode === "dps") return (b.parsed.weaponDps?.total || 0) - (a.parsed.weaponDps?.total || 0);
        if (sortMode === "rarity") return (RARITY_RANK[b.parsed.rarity] || 0) - (RARITY_RANK[a.parsed.rarity] || 0);
        return a.parsed.name.localeCompare(b.parsed.name);
      });

      if (!rows.length) {
        const em = document.createElement("div");
        em.className = "empty-hint";
        em.textContent = t("emptyCollection");
        listHost.append(em);
        return;
      }

      for (const { item, index, parsed } of rows) {
        const isSel = selection?.kind === "collection" && selection.index === index;
        const row = document.createElement("div");
        row.className = `coll-row ${isSel ? "is-selected" : ""}`;
        row.dataset.rarity = parsed.rarity;

        const ico = document.createElement("span");
        ico.className = "coll-icon";
        const fallbackSvg = svgIcon(categoryToIcon(parsed.category));
        if (assetResolver) {
          assetResolver.renderArtwork(ico, { type: "item", rarity: parsed.rarity, name: parsed.name, baseType: parsed.baseType }, fallbackSvg, { alt: parsed.name });
        } else {
          ico.innerHTML = fallbackSvg;
        }

        const info = document.createElement("div");
        info.style.minWidth = "0";
        const nm = document.createElement("div");
        nm.className = "coll-name";
        nm.textContent = parsed.name;
        const meta = document.createElement("div");
        meta.className = "coll-meta";
        meta.textContent = [parsed.baseType !== parsed.name ? parsed.baseType : null, parsed.itemClass].filter(Boolean).join(" · ");
        info.append(nm, meta);

        const stat = document.createElement("span");
        stat.className = "coll-stat num";
        stat.textContent = summarizeKeyStat(parsed);

        const acts = document.createElement("div");
        acts.className = "coll-actions";
        const targets = validSlotsForCategory(parsed.category, activeSet);
        if (targets[0]) {
          const eqBtn = document.createElement("button");
          eqBtn.type = "button";
          eqBtn.className = "btn-iron compact";
          eqBtn.textContent = t("equipTo");
          eqBtn.onclick = e => { e.stopPropagation(); onEquipFromCollection(index, targets[0]); };
          acts.append(eqBtn);
        }

        row.append(ico, info, stat, acts);
        row.draggable = true;
        row.ondragstart = e => {
          tooltip.hide();
          setDragPayload({ source: "collection", index, parsed });
          e.dataTransfer.setData("text/plain", item.id);
        };
        row.ondragend = () => setDragPayload(null);

        row.onpointerenter = e => tooltip.show({ parsed, sourceSlot: null, isEquippedItem: false, activeSet, clientX: e.clientX, clientY: e.clientY });
        row.onpointermove = e => tooltip.move(e.clientX, e.clientY);
        row.onpointerleave = () => tooltip.hide();
        row.onclick = () => onSelectCollectionItem(index);
        row.oncontextmenu = e => {
          e.preventDefault();
          tooltip.hide();
          onOpenContext(e.clientX, e.clientY, { kind: "collection", stashIndex: index, item, parsed, activeSet });
        };
        listHost.append(row);
      }
    }

    renderListOnly();
    parent.append(plate);
  }

  function update(ctx) {
    lastCtx = ctx;
    root.replaceChildren();
    renderEquipped(ctx, root);
    renderCollection(ctx, root);
  }

  return {
    el: root,
    update,
    setMode: mode => { equipMode = mode === "doll" ? "doll" : "list"; if (lastCtx) update(lastCtx); }
  };
}
