// PoE2-styled Character Setup & Paste/Edit Item Modals (reuses real Store v2 + item-parser).

import { parseItemText } from "../item-parser.mjs";
import { svgIcon, categoryToIcon } from "./icons.mjs";
import { t } from "../i18n.mjs";

const SLOT_LIST = [
  "Weapon 1", "Weapon 2", "Weapon 1 Swap", "Weapon 2 Swap",
  "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt"
];

export function createModals({ onChangeCharacter, onApplyItemText, assetResolver = null }) {
  // Character Setup Dialog
  const charDlg = document.getElementById("dlg-character");
  const cTitle = charDlg.querySelector(".dlg-title");
  const cClose = charDlg.querySelector(".dlg-close");
  const cBody = charDlg.querySelector(".dlg-body");
  cClose.onclick = () => charDlg.close();

  function openCharacter(build, classesData) {
    cTitle.textContent = t("dlgCharTitle");
    cBody.replaceChildren();
    const ch = build.character;
    const classes = classesData?.classes || [];

    const grid = document.createElement("div");
    grid.style.display = "grid";
    grid.style.gridTemplateColumns = "1fr 1fr";
    grid.style.gap = "10px";

    const field = (label, ctrl) => {
      const w = document.createElement("div");
      w.style.display = "flex"; w.style.flexDirection = "column"; w.style.gap = "4px";
      const l = document.createElement("label");
      l.style.fontSize = "11px"; l.style.color = "var(--txt-dim)"; l.style.textTransform = "uppercase";
      l.textContent = label;
      w.append(l, ctrl);
      return w;
    };

    const nameIn = document.createElement("input");
    nameIn.className = "poe-input"; nameIn.value = ch.name || "";
    const lvIn = document.createElement("input");
    lvIn.type = "number"; lvIn.min = "1"; lvIn.max = "100"; lvIn.className = "poe-input"; lvIn.value = String(ch.level || 1);
    const clsSel = document.createElement("select");
    clsSel.className = "poe-select";
    for (const c of classes) {
      const o = document.createElement("option"); o.value = c.name; o.textContent = c.name; if (c.name === ch.className) o.selected = true; clsSel.append(o);
    }
    const ascSel = document.createElement("select");
    ascSel.className = "poe-select";
    const fillAsc = className => {
      ascSel.replaceChildren();
      const none = document.createElement("option"); none.value = ""; none.textContent = t("charNone"); ascSel.append(none);
      const found = classes.find(c => c.name === className);
      for (const a of found?.ascendancies || []) {
        const o = document.createElement("option"); o.value = a.id; o.textContent = a.name; if (a.id === ch.ascendancy) o.selected = true; ascSel.append(o);
      }
    };
    fillAsc(ch.className);
    clsSel.onchange = () => fillAsc(clsSel.value);

    grid.append(field(t("charName"), nameIn), field(t("charLevel"), lvIn), field(t("charClass"), clsSel), field(t("charAsc"), ascSel));

    const acts = document.createElement("div");
    acts.className = "dlg-actions";
    const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "btn-iron"; cancel.textContent = t("dlgCancel"); cancel.onclick = () => charDlg.close();
    const ok = document.createElement("button"); ok.type = "button"; ok.className = "btn-iron primary"; ok.textContent = t("dlgApply");
    ok.onclick = () => {
      onChangeCharacter({
        name: nameIn.value.trim() || "Exile",
        level: Math.max(1, Math.min(100, Number(lvIn.value) || 1)),
        className: clsSel.value,
        ascendancy: ascSel.value
      });
      charDlg.close();
    };
    acts.append(cancel, ok);
    cBody.append(grid, acts);
    if (!charDlg.open) charDlg.showModal();
  }

  // Paste / Edit Item Dialog
  const itemDlg = document.getElementById("dlg-item");
  const iTitle = itemDlg.querySelector(".dlg-title");
  const iClose = itemDlg.querySelector(".dlg-close");
  const iTargetLbl = itemDlg.querySelector("#dlg-item-target-lbl");
  const iTarget = itemDlg.querySelector("#dlg-item-target");
  const iText = itemDlg.querySelector("#dlg-item-text");
  const iPreview = itemDlg.querySelector("#dlg-item-art-preview");
  const iErr = itemDlg.querySelector("#dlg-item-err");
  const iCancel = itemDlg.querySelector("#dlg-item-cancel");
  const iApply = itemDlg.querySelector("#dlg-item-apply");
  iClose.onclick = () => itemDlg.close();
  iCancel.onclick = () => itemDlg.close();

  const updateArtPreview = () => {
    if (!iPreview) return;
    const p = parseItemText(iText.value);
    if (!p) { iPreview.style.display = "none"; iPreview.replaceChildren(); return; }
    iPreview.style.display = "flex";
    iPreview.replaceChildren();
    const box = document.createElement("div");
    box.style.width = "40px"; box.style.height = "40px"; box.style.flex = "0 0 40px";
    const fb = svgIcon(categoryToIcon(p.category));
    if (assetResolver) assetResolver.renderArtwork(box, { type: "item", rarity: p.rarity, name: p.name, baseType: p.baseType }, fb, { alt: p.name });
    else box.innerHTML = fb;
    const txt = document.createElement("div");
    txt.innerHTML = `<div style="font-weight:700;color:var(--txt-gold-hi)">${p.name}</div><div style="font-size:11px;color:var(--txt-muted)">${p.baseType} · ${p.rarity}${p.weaponDps ? ` · ${p.weaponDps.total.toFixed(1)} DPS` : ""}</div>`;
    iPreview.append(box, txt);
  };
  iText.oninput = updateArtPreview;

  let itemMode = { mode: "add", index: null };
  function openItem({ mode = "add", targetSlot = "__stash__", index = null, raw = "" } = {}) {
    itemMode = { mode, index };
    iTitle.textContent = mode.startsWith("edit") ? t("dlgEditTitle") : t("dlgPasteTitle");
    iTargetLbl.textContent = t("dlgTarget");
    iApply.textContent = t("dlgApply");
    iCancel.textContent = t("dlgCancel");
    iErr.textContent = "";
    iText.value = raw;
    updateArtPreview();

    iTarget.replaceChildren();
    const st = document.createElement("option"); st.value = "__stash__"; st.textContent = t("dlgToCollection"); iTarget.append(st);
    for (const s of SLOT_LIST) {
      const o = document.createElement("option"); o.value = s; o.textContent = s; iTarget.append(o);
    }
    iTarget.value = targetSlot || "__stash__";
    iTarget.disabled = mode === "edit-collection";
    if (!itemDlg.open) itemDlg.showModal();
    iText.focus();
  }

  iApply.onclick = () => {
    const raw = iText.value.trim();
    const parsed = parseItemText(raw);
    if (!parsed) { iErr.textContent = t("dlgParseErr"); return; }
    onApplyItemText({ mode: itemMode.mode, index: itemMode.index, targetSlot: iTarget.value, raw, parsed });
    itemDlg.close();
  };

  return { openCharacter, openItem };
}
