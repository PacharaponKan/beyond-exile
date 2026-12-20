// Gemcutting-Inspired Gem Picker Modal (modeled on PoE2 Reference Image 3,
// adapted cleanly for Build Planning — zero useless gemcutting simulator steps!).

import { svgIcon } from "./icons.mjs";
import { t } from "../i18n.mjs";

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"];

export function createGemPicker({ gemsCatalog, assetResolver, tooltip, onPickGem }) {
  const dlg = document.getElementById("dlg-gem-picker");
  const titleEl = dlg.querySelector(".dlg-title");
  const closeBtn = dlg.querySelector(".dlg-close");
  const railEl = dlg.querySelector("#gp-rail");
  const searchIn = dlg.querySelector("#gp-search");
  const attrBtns = dlg.querySelectorAll("[data-gp-color]");
  const scrollEl = dlg.querySelector("#gp-grid-scroll");

  closeBtn.onclick = () => { tooltip.hide(); dlg.close(); };

  let mode = "active"; // "active" | "support"
  let targetGroupId = null;
  let activeCat = "all";
  let colorFilter = "all";
  let query = "";

  const allGems = gemsCatalog?.gems || [];

  function getPool() {
    return allGems.filter(g => g.kind === mode);
  }

  function renderRail() {
    railEl.replaceChildren();
    const pool = getPool();
    const counts = new Map();
    for (const g of pool) {
      const cat = g.gemType || "Other";
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    const entries = [["all", pool.length], ...[...counts.entries()].sort((a, b) => b[1] - a[1])];
    for (const [cat, cnt] of entries) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gp-cat";
      b.setAttribute("aria-pressed", String(activeCat === cat));
      b.innerHTML = `<span>${cat === "all" ? t("gpAll") : cat}</span><small>${cnt}</small>`;
      b.onclick = () => { activeCat = cat; renderRail(); renderGrid(); };
      railEl.append(b);
    }
  }

  function renderGrid() {
    scrollEl.replaceChildren();
    const q = query.trim().toLowerCase();
    let list = getPool();
    if (activeCat !== "all") list = list.filter(g => (g.gemType || "Other") === activeCat);
    if (colorFilter !== "all") list = list.filter(g => g.color === colorFilter);
    if (q) {
      list = list.filter(g =>
        g.name.toLowerCase().includes(q)
        || (g.tags || []).some(tg => tg.toLowerCase().includes(q))
        || (g.gemType || "").toLowerCase().includes(q)
      );
    }

    if (!list.length) {
      const em = document.createElement("div");
      em.className = "empty-hint";
      em.textContent = t("gpNoMatches");
      scrollEl.append(em);
      return;
    }

    // Group by Tier bands (Roman numerals like Reference Image 3!)
    const byTier = new Map();
    for (const g of list.slice(0, 180)) {
      const tierKey = g.tier > 0 ? g.tier : 99;
      if (!byTier.has(tierKey)) byTier.set(tierKey, []);
      byTier.get(tierKey).push(g);
    }
    const tiers = [...byTier.keys()].sort((a, b) => a - b);

    for (const tk of tiers) {
      const band = document.createElement("div");
      const head = document.createElement("div");
      head.className = "gp-tier-head";
      const rom = document.createElement("span");
      rom.className = "gp-tier-roman";
      rom.textContent = tk < ROMAN.length ? ROMAN[tk] : (tk === 99 ? "—" : `T${tk}`);
      const line = document.createElement("span");
      line.className = "gp-tier-line";
      head.append(rom, line);
      band.append(head);

      const grid = document.createElement("div");
      grid.className = "gp-grid";

      for (const g of byTier.get(tk)) {
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = "gp-tile";
        tile.dataset.gemName = g.name;

        const sock = document.createElement("div");
        sock.className = `gem-socket ${mode === "active" ? "active-lg" : "support-sm"}`;
        sock.dataset.color = g.color || "w";
        if (assetResolver) {
          assetResolver.renderArtwork(sock, { type: "gem", gameId: g.id, name: g.name }, svgIcon("skills"), { alt: g.name });
        } else {
          sock.innerHTML = svgIcon("skills");
        }

        const nm = document.createElement("div");
        nm.className = "gp-tile-name";
        nm.textContent = g.name;
        const sub = document.createElement("div");
        sub.className = "gp-tile-sub";
        sub.textContent = g.tags?.slice(0, 3).join(", ") || g.gemType || "";

        tile.append(sock, nm, sub);
        tile.onpointerenter = e => tooltip.show({ kind: "gem", gem: g, clientX: e.clientX, clientY: e.clientY });
        tile.onpointermove = e => tooltip.move(e.clientX, e.clientY);
        tile.onpointerleave = () => tooltip.hide();
        tile.onclick = () => {
          tooltip.hide();
          onPickGem({ mode, groupId: targetGroupId, gem: g });
          if (mode === "active") dlg.close();
        };
        grid.append(tile);
      }

      band.append(grid);
      scrollEl.append(band);
    }
  }

  searchIn.oninput = () => { query = searchIn.value; renderGrid(); };
  attrBtns.forEach(b => {
    b.onclick = () => {
      colorFilter = b.dataset.gpColor;
      attrBtns.forEach(x => x.setAttribute("aria-pressed", String(x.dataset.gpColor === colorFilter)));
      renderGrid();
    };
  });

  function open({ nextMode = "active", groupId = null } = {}) {
    mode = nextMode;
    targetGroupId = groupId;
    activeCat = "all";
    colorFilter = "all";
    query = "";
    searchIn.value = "";
    searchIn.placeholder = mode === "support" ? t("gpSearchSupport") : t("gpSearchSkill");
    titleEl.textContent = mode === "support" ? t("gpTitleSupport") : t("gpTitleSkill");
    attrBtns.forEach(x => x.setAttribute("aria-pressed", String(x.dataset.gpColor === "all")));
    renderRail();
    renderGrid();
    if (!dlg.open) dlg.showModal();
    searchIn.focus();
  }

  return { open, close: () => dlg.close() };
}
