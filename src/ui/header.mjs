// Locked Two-Row Forged Iron Global Header
// Row 1: Brand · Character Pill · Weapon Set I/II · Undo/Redo · Save · Warnings · Engine Status · TH/EN · Rail/Inspector toggles
// Row 2: PoE2 Icon-Above-Label Primary Workspace Navigation (Overview | Items | Skills | Tree | Calc | Config | Compare | Library)

import { svgIcon } from "./icons.mjs";
import { t, getLang, setLang } from "../i18n.mjs";

const NAV_ITEMS = [
  { id: "overview", key: "navOverview", icon: "overview", live: true },
  { id: "items",    key: "navItems",    icon: "items",    live: true },
  { id: "skills", key: "navSkills", icon: "skills", live: true },
  { id: "tree",     key: "navTree",     icon: "tree",     live: true },
  { id: "calc",     key: "navCalc",     icon: "calc",     live: true },
  { id: "config",   key: "navConfig",   icon: "config",   live: true },
  { id: "compare",  key: "navCompare",  icon: 'compare',  live: true },
  { id: "library",  key: "navLibrary",  icon: "library",  live: true }
];

export function createGlobalHeader({
  onSelectView, onImport,
  onEditCharacter,
  onSwitchWeaponSet,
  onUndo,
  onRedo,
  onSave,
  onShowWarnings,
  onToggleRail,
  onToggleInspector
}) {
  const header = document.createElement("header");
  header.className = "g-header";

  // Row 1: Utility Rail
  const row1 = document.createElement("div");
  row1.className = "g-header-row1";

  const gLeft = document.createElement("div");
  gLeft.className = "hdr-group";
  const btnRail = document.createElement("button");
  btnRail.type = "button";
  btnRail.className = "btn-iron icon-only";
  btnRail.id = "btn-toggle-rail";
  btnRail.innerHTML = svgIcon("panelL");
  btnRail.onclick = onToggleRail;

  const brand = document.createElement("div");
  brand.className = "hdr-brand";
  brand.innerHTML = `${svgIcon("brand")}<span class="hdr-brand-text">${t("brand")}</span>`;

  const charPill = document.createElement("button");
  charPill.type = "button";
  charPill.className = "char-pill";
  charPill.id = "btn-char-pill";
  charPill.onclick = onEditCharacter;

  gLeft.append(btnRail, brand, charPill);

  const gMid = document.createElement("div");
  gMid.className = "hdr-group";
  const ws1 = document.createElement("button");
  ws1.type = "button"; ws1.className = "btn-iron ws1"; ws1.id = "hdr-ws1";
  ws1.onclick = () => onSwitchWeaponSet(1);
  const ws2 = document.createElement("button");
  ws2.type = "button"; ws2.className = "btn-iron ws2"; ws2.id = "hdr-ws2";
  ws2.onclick = () => onSwitchWeaponSet(2);
  const undoBtn = document.createElement("button");
  undoBtn.type = "button"; undoBtn.className = "btn-iron hide-sm"; undoBtn.id = "btn-undo";
  undoBtn.onclick = onUndo;
  const redoBtn = document.createElement("button");
  redoBtn.type = "button"; redoBtn.className = "btn-iron hide-sm"; redoBtn.id = "btn-redo";
  redoBtn.onclick = onRedo;
  const saveBtn = document.createElement("button");
  saveBtn.type = "button"; saveBtn.className = "btn-iron hide-sm"; saveBtn.id = "btn-save";
  saveBtn.onclick = onSave;
  gMid.append(ws1, ws2, undoBtn, redoBtn, saveBtn);

  const gRight = document.createElement("div");
  gRight.className = "hdr-group";
  const warnBtn = document.createElement("button");
  warnBtn.type = "button"; warnBtn.className = "warn-chip"; warnBtn.id = "btn-warnings";
  warnBtn.onclick = onShowWarnings;

  const saveChip = document.createElement("span");
  saveChip.className = "status-chip hide-sm"; saveChip.id = "save-chip";
  saveChip.innerHTML = `<span class="dot"></span><span class="txt"></span>`;
  const engChip = document.createElement("span");
  engChip.className = "status-chip"; engChip.id = "eng-chip";
  engChip.innerHTML = `<span class="dot"></span><span class="txt"></span>`;

  const langBtn = document.createElement("button");
  langBtn.type = "button"; langBtn.className = "btn-iron"; langBtn.id = "btn-lang";
  langBtn.onclick = () => setLang(getLang() === "th" ? "en" : "th");

  const btnInsp = document.createElement("button");
  btnInsp.type = "button"; btnInsp.className = "btn-iron icon-only"; btnInsp.id = "btn-toggle-insp";
  btnInsp.innerHTML = svgIcon("panelR");
  btnInsp.onclick = onToggleInspector;

  const imp = document.createElement("button");
  imp.className = "btn-iron cat-import";
  imp.onclick = onImport;
  gRight.append(imp,warnBtn, saveChip, engChip, langBtn, btnInsp);
  row1.append(gLeft, gMid, gRight);

  // Row 2: PoE2 Icon-Above-Label Primary Navigation
  const row2 = document.createElement("nav");
  row2.className = "g-header-row2";
  row2.setAttribute("aria-label", "Primary navigation");

  const navBtns = new Map();
  for (const item of NAV_ITEMS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `nav-tab ${item.live ? "" : "is-planned"}`;
    b.dataset.view = item.id;
    b.innerHTML = `${svgIcon(item.icon)}<span></span>`;
    b.onclick = () => onSelectView(item.id);
    navBtns.set(item.id, { btn: b, item });
    row2.append(b);
  }

  header.append(row1, row2);

  function update({ build, view, undoCount, redoCount, saveState, engineState, warningCount, railOpen, inspOpen }) {
    imp.textContent = getLang()==="th" ? "นำเข้า PoB" : "Import PoB";
    const ch = build.character;
    charPill.replaceChildren();
    const nm = document.createElement("strong");
    nm.textContent = ch.name || "Exile";
    const meta = document.createElement("small");
    meta.textContent = `Lv.${ch.level} ${ch.ascendancy || ch.className}`;
    charPill.append(nm, meta);
    charPill.title = t("ovEditChar");

    const ws = build.equipment.activeWeaponSet === 2 ? 2 : 1;
    ws1.textContent = `${t("wsLabel")} I`;
    ws2.textContent = `${t("wsLabel")} II`;
    ws1.setAttribute("aria-pressed", String(ws === 1));
    ws2.setAttribute("aria-pressed", String(ws === 2));

    undoBtn.textContent = `↶ ${t("undo")}${undoCount ? ` (${undoCount})` : ""}`;
    undoBtn.disabled = !undoCount;
    redoBtn.textContent = `↷ ${t("redo")}${redoCount ? ` (${redoCount})` : ""}`;
    redoBtn.disabled = !redoCount;
    saveBtn.textContent = t("save");

    warnBtn.style.display = warningCount > 0 ? "inline-flex" : "none";
    warnBtn.innerHTML = `${svgIcon("warn")}<span>${warningCount}</span>`;

    saveChip.dataset.state = saveState;
    saveChip.querySelector(".txt").textContent = saveState === "saving" ? t("saving") : saveState === "unsaved" ? t("unsaved") : t("saved");
    engChip.dataset.state = engineState;
    engChip.querySelector(".txt").textContent =
      engineState === "preview" ? t("engPreview")
        : engineState === "loading" ? t("engLoading")
        : engineState === "calculating" ? t("engCalc")
        : engineState === "error" ? t("engError")
        : t("engReady");

    langBtn.textContent = getLang() === "th" ? "EN" : "ไทย";
    btnRail.title = t("toggleRail");
    btnRail.setAttribute("aria-pressed", String(railOpen));
    btnInsp.title = t("toggleInsp");
    btnInsp.setAttribute("aria-pressed", String(inspOpen));
    btnInsp.style.display = view === "tree" ? "none" : "";

    for (const [id, { btn, item }] of navBtns) {
      btn.querySelector("span").textContent = t(item.key);
      if (id === view) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    }
  }

  return { el: header, update };
}
