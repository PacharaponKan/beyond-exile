// Native PoE2 Item Tooltip & Embedded Item Card Builder
// Craft details modeled on uploaded PoE2 Reference Image 2:
// - Double-line corner-finial rarity banner
// - Dotted underline on PoE2 mechanic terms (pure visual aid, zero invented math)
// - Recessed iron PREFIX/SUFFIX left gutter + T1..T10 right tier column on Alt
// - Two-part ALT | INSPECT & SHIFT | COMPARE keycap chips
// - Auto "If equipped in <slot>" compact diff box beside hovered unequipped items
// - Full dual-card side-by-side comparison when holding Shift

import { splitInlineRollRanges, validSlotsForCategory } from "../item-parser.mjs";
import { compareParsedItems } from "../item-compare.mjs";
import { svgIcon, categoryToIcon } from "./icons.mjs";
import { t } from "../i18n.mjs";

const KW_RE = /\b(Evasion Rating|Armour|Energy Shield|Stun Threshold|Fire Resistance|Cold Resistance|Lightning Resistance|Chaos Resistance|All Elemental Resistances|Maximum Life|Maximum Mana|Critical Hit Chance|Attack Speed|Movement Speed|Accuracy Rating|Spirit|Presence)\b/gi;

function el(tag, cls = "", text = "") {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

function appendKeywordText(parent, str) {
  let last = 0;
  for (const m of str.matchAll(KW_RE)) {
    if (m.index > last) parent.append(document.createTextNode(str.slice(last, m.index)));
    parent.append(el("span", "poe-kw", m[0]));
    last = m.index + m[0].length;
  }
  if (last < str.length) parent.append(document.createTextNode(str.slice(last)));
}

function renderModText(parent, text, showRanges) {
  if (!showRanges) {
    appendKeywordText(parent, text.replace(/\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)/g, ""));
    return;
  }
  for (const tok of splitInlineRollRanges(text)) {
    if (tok.type === "val") parent.append(el("span", "roll-val", tok.value));
    else if (tok.type === "range") parent.append(el("span", "roll-range", tok.value));
    else appendKeywordText(parent, tok.value);
  }
}

function appendModLines(parent, mods, { advanced, forcedGutter }) {
  for (const m of mods) {
    if (!advanced) {
      const cls = `tip-mod ${m.kind === "rune" ? "rune" : m.kind === "enchant" ? "enchant" : ""}`;
      const row = el("div", cls);
      renderModText(row, m.text, false);
      parent.append(row);
      continue;
    }
    const row = el("div", "tip-adv-row");
    const kind = forcedGutter || m.kind || "explicit";
    const gLabel = kind === "prefix" ? t("tipPrefix")
      : kind === "suffix" ? t("tipSuffix")
      : kind === "implicit" ? t("tipImplicit")
      : kind === "rune" ? t("tipRune")
      : kind === "enchant" ? t("tipEnchant")
      : "?";
    const gl = el("div", `tip-gl ${kind}`, gLabel);
    const mod = el("div", `tip-mod ${kind === "rune" ? "rune" : kind === "enchant" ? "enchant" : ""}`);
    renderModText(mod, m.text, true);
    const tierTxt = m.tier != null ? `T${m.tier}` : kind === "implicit" ? "I" : kind === "rune" ? "R" : "?";
    const gr = el("div", `tip-gr ${m.tier == null && kind !== "implicit" && kind !== "rune" ? "unknown" : ""}`, tierTxt);
    row.append(gl, mod, gr);
    parent.append(row);
  }
}

export function buildItemCardElement(parsed, {
  advanced = false,
  comparing = false,
  embedded = false,
  contextLabel = null,
  isEquipped = false,
  charLevel = null,
  unparsedLines = [],
  assetResolver = null
} = {}) {
  const card = el("div", `poe-tip ${embedded ? "embedded" : ""}`);
  card.dataset.rarity = parsed.rarity || "Normal";

  if (contextLabel) {
    card.append(el("div", `tip-ctx-bar ${isEquipped ? "equipped" : ""}`, contextLabel));
  }

  // Double-line Corner-Finial Rarity Header
  const head = el("div", "tip-head");
  head.append(el("div", "tip-name", parsed.name));
  if (parsed.baseType && parsed.baseType !== parsed.name) {
    head.append(el("div", "tip-base", parsed.baseType));
  }
  card.append(head);

  const body = el("div", "tip-body");

  // Show authentic Item Artwork inside Embedded Inspector & Comparison Cards!
  if (embedded && assetResolver) {
    const art = el("div", "tip-art-preview");
    assetResolver.renderArtwork(
      art,
      { type: "item", rarity: parsed.rarity, name: parsed.name, baseType: parsed.baseType },
      svgIcon(categoryToIcon(parsed.category)),
      { alt: parsed.name }
    );
    body.append(art);
  }

  // Item Class & Item Level line (compact like Reference Image 2)
  const clsLine = [parsed.itemClass, (advanced || embedded) && parsed.itemLevel != null ? `${t("ilvl")} ${parsed.itemLevel}` : null]
    .filter(Boolean).join(" · ");
  if (clsLine) body.append(el("div", "tip-prop", clsLine));

  for (const p of parsed.props) {
    const row = el("div", "tip-prop");
    appendKeywordText(row, `${p.label}: `);
    let cls = "val";
    if (/Fire Damage/i.test(p.label)) cls += " fire";
    else if (/Cold Damage/i.test(p.label)) cls += " cold";
    else if (/Lightning Damage/i.test(p.label)) cls += " light";
    else if (/Chaos Damage/i.test(p.label)) cls += " chaos";
    else if (p.augmented) cls += " aug";
    row.append(el("span", cls, p.value));
    body.append(row);
  }

  if (parsed.weaponDps) {
    const dps = el("div", "tip-dps-strip");
    dps.append(el("span", "", `DPS ${parsed.weaponDps.total.toFixed(1)}`));
    if (parsed.weaponDps.physical > 0) dps.append(el("span", "", `P ${parsed.weaponDps.physical.toFixed(0)}`));
    if (parsed.weaponDps.elemental > 0) dps.append(el("span", "", `E ${parsed.weaponDps.elemental.toFixed(0)}`));
    body.append(dps);
    if (parsed.weaponDps.hasUntypedElemental) body.append(el("div", "tip-warn", t("tipUntypedElem")));
  }

  if (parsed.requirements?.raw) {
    body.append(el("div", "tip-divider"));
    const req = el("div", "tip-req");
    req.append(document.createTextNode(`${t("requires")}: `));
    const lvBad = charLevel != null && parsed.requirements.level != null && charLevel < parsed.requirements.level;
    const parts = [];
    if (parsed.requirements.level != null) parts.push({ txt: `Lv ${parsed.requirements.level}`, bad: lvBad });
    if (parsed.requirements.str != null) parts.push({ txt: `${parsed.requirements.str} Str`, bad: false });
    if (parsed.requirements.dex != null) parts.push({ txt: `${parsed.requirements.dex} Dex`, bad: false });
    if (parsed.requirements.int != null) parts.push({ txt: `${parsed.requirements.int} Int`, bad: false });
    parts.forEach((p, idx) => {
      if (idx > 0) req.append(document.createTextNode(", "));
      req.append(el("span", `val ${p.bad ? "bad" : ""}`, p.txt));
    });
    body.append(req);
  }

  if (parsed.enchants.length || parsed.runes.length) {
    body.append(el("div", "tip-divider"));
    appendModLines(body, parsed.enchants, { advanced, forcedGutter: "enchant" });
    appendModLines(body, parsed.runes, { advanced, forcedGutter: "rune" });
  }
  if (parsed.implicits.length) {
    body.append(el("div", "tip-divider"));
    appendModLines(body, parsed.implicits, { advanced, forcedGutter: "implicit" });
  }
  if (parsed.explicits.length) {
    body.append(el("div", "tip-divider"));
    appendModLines(body, parsed.explicits, { advanced, forcedGutter: null });
    if (advanced && !parsed.hasAdvancedMeta) {
      body.append(el("div", "tip-adv-note", t("tipTierUnknown")));
    }
  }
  if (parsed.corrupted) body.append(el("div", "tip-divider"), el("div", "tip-corrupted", t("corrupted")));
  if (parsed.flavour) body.append(el("div", "tip-divider"), el("div", "tip-flavour", parsed.flavour));
  if (unparsedLines?.length) body.append(el("div", "tip-warn", `${t("tipUnparsed")}: ${unparsedLines.length}`));

  card.append(body);

  if (!embedded && !isEquipped) {
    const ft = el("div", "tip-footer");
    const c1 = el("div", `key-chip ${advanced ? "active" : ""}`);
    c1.append(el("span", "k", "ALT"), el("span", "l", t("altInspect")));
    const c2 = el("div", `key-chip ${comparing ? "active" : ""}`);
    c2.append(el("span", "k", "SHIFT"), el("span", "l", t("shiftCompare")));
    ft.append(c1, c2);
    card.append(ft);
  }
  return card;
}

export function buildDiffBox(candidateParsed, equippedParsed, targetSlot) {
  const box = el("div", "tip-diff-box");
  const title = equippedParsed
    ? `${t("inspIfEquipped")} ${targetSlot} (${t("inspReplacing")} ${equippedParsed.name})`
    : `${t("inspIfEquipped")} ${targetSlot} (${t("inspEmptyTarget")})`;
  box.append(el("div", "tip-diff-head", title));
  const rows = compareParsedItems(candidateParsed, equippedParsed);
  if (!rows.length) {
    box.append(el("div", "tip-adv-note", "—"));
    return box;
  }
  for (const r of rows) {
    const row = el("div", "tip-diff-row");
    const sign = r.diff > 0.005 ? "+" : "";
    const cls = r.diff > 0.005 ? "pos" : r.diff < -0.005 ? "neg" : "zero";
    row.append(el("span", "k", r.label), el("span", `d ${cls}`, `${sign}${r.diff.toFixed(r.digits)}${r.unit}`));
    box.append(row);
  }
  return box;
}

export function buildGemTooltipCard(gem, { assetResolver = null, groupGem = null, compat = null } = {}) {
  const card = el("div", "poe-tip");
  card.dataset.rarity = gem.kind === "support" ? "Magic" : "Rare";
  card.append(el("div", "tip-ctx-bar", gem.kind === "support" ? "SUPPORT GEM" : "SKILL GEM"));
  const head = el("div", "tip-head");
  head.append(el("div", "tip-name", gem.name));
  if (gem.gemType) head.append(el("div", "tip-base", `${gem.gemType}${gem.tier ? ` · Tier ${gem.tier}` : ""}`));
  card.append(head);

  const body = el("div", "tip-body");
  if (assetResolver) {
    const art = el("div", "tip-art-preview");
    art.style.width = "48px";
    art.style.height = "48px";
    assetResolver.renderArtwork(art, { type: "gem", gameId: gem.id, name: gem.name }, svgIcon("skills"), { alt: gem.name });
    body.append(art);
  }
  if (gem.tags?.length) {
    body.append(el("div", "tip-prop", gem.tags.join(", ")));
  }
  if (groupGem) {
    body.append(el("div", "tip-prop", `Level: ${groupGem.level} · Quality: +${groupGem.quality || 0}%`));
  }
  const reqs = [];
  if (gem.reqStr) reqs.push(`${gem.reqStr} Str`);
  if (gem.reqDex) reqs.push(`${gem.reqDex} Dex`);
  if (gem.reqInt) reqs.push(`${gem.reqInt} Int`);
  if (reqs.length) {
    body.append(el("div", "tip-divider"), el("div", "tip-req", `${t("requires")}: ${reqs.join(", ")}`));
  }
  if (gem.parts?.length) {
    body.append(el("div", "tip-divider"), el("div", "tip-mod", `Parts: ${gem.parts.map(p => p.label).join(" / ")}`));
  }
  if (compat && compat.compatible === false) {
    body.append(el("div", "tip-warn", t("skillCompatWarn")));
  }
  if (gem.resolutionStatus && gem.resolutionStatus !== "exact_match" && gem.resolutionStatus !== "support" && gem.resolutionStatus !== "pob2_direct") {
    body.append(el("div", "tip-warn", `${t("skillResolutionNote")}: ${gem.resolutionStatus}`));
  }
  card.append(body);
  return card;
}

export function createTooltipController({ getEquippedForSlot, getCharLevel, getUnparsedForItem, assetResolver = null }) {
  const layer = document.getElementById("poe-tooltip-layer");
  let active = null;
  let altHeld = false;
  let shiftHeld = false;

  // Smart positioning: avoids covering the Right Contextual Inspector whenever room exists!
  function place(x, y) {
    if (!layer || layer.classList.contains("is-hidden")) return;
    const rect = layer.getBoundingClientRect();
    const pad = 12;
    const inspEl = document.querySelector(".context-pane");
    const inspRect = inspEl && inspEl.offsetWidth > 40 ? inspEl.getBoundingClientRect() : null;
    const rightBound = inspRect && x < inspRect.left ? inspRect.left - pad : window.innerWidth - pad;

    let left = x + 16;
    if (left + rect.width > rightBound) {
      left = x - rect.width - 16;
    }
    if (left < pad) left = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, x + 16));
    let top = y + 14;
    if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - rect.height - pad);
    layer.style.left = `${left}px`;
    layer.style.top = `${top}px`;
  }

  function render() {
    if (!layer || !active) {
      layer?.classList.add("is-hidden");
      return;
    }
    if (active.kind === "gem") {
      layer.replaceChildren(buildGemTooltipCard(active.gem, { assetResolver, groupGem: active.groupGem, compat: active.compat }));
      layer.classList.remove("is-hidden");
      place(active.clientX, active.clientY);
      return;
    }
    const { parsed, sourceSlot, isEquippedItem, activeSet, forcedCompare, forcedAlt } = active;
    const advanced = altHeld || Boolean(forcedAlt);
    const shiftDual = (shiftHeld || Boolean(forcedCompare)) && !isEquippedItem;

    layer.replaceChildren();
    const candidates = validSlotsForCategory(parsed.category, activeSet);
    const targetSlot = sourceSlot || candidates[0] || null;
    const eqParsed = !isEquippedItem && targetSlot ? getEquippedForSlot(targetSlot) : null;

    const mainCard = buildItemCardElement(parsed, {
      advanced,
      comparing: shiftDual,
      contextLabel: shiftDual ? t("tipSelected") : isEquippedItem ? t("tipEquipped") : null,
      isEquipped: isEquippedItem,
      charLevel: getCharLevel(),
      unparsedLines: getUnparsedForItem?.(parsed.raw) || []
    });

    // Auto "If equipped" compact diff on unequipped hover; Shift stacks diff neatly inside candidate column so 1366px never crowds!
    if (!isEquippedItem && targetSlot) {
      if (shiftDual) {
        const col = el("div", "");
        col.style.display = "flex";
        col.style.flexDirection = "column";
        col.style.gap = "6px";
        const diffEl = buildDiffBox(parsed, eqParsed, targetSlot);
        diffEl.style.maxWidth = "392px";
        col.append(mainCard, diffEl);
        layer.append(col);
        if (eqParsed) {
          layer.append(buildItemCardElement(eqParsed, {
            advanced,
            contextLabel: t("tipEquipped"),
            isEquipped: true,
            charLevel: getCharLevel(),
            unparsedLines: getUnparsedForItem?.(eqParsed.raw) || []
          }));
        } else {
          const empty = el("div", "poe-tip");
          empty.dataset.rarity = "Normal";
          empty.append(el("div", "tip-ctx-bar equipped", t("tipEquipped")), el("div", "tip-body", t("tipNoEquipped")));
          layer.append(empty);
        }
      } else {
        layer.append(mainCard, buildDiffBox(parsed, eqParsed, targetSlot));
      }
    } else {
      layer.append(mainCard);
    }

    layer.classList.remove("is-hidden");
    place(active.clientX, active.clientY);
  }

  document.addEventListener("keydown", e => {
    if (e.key === "Alt" && !altHeld) { altHeld = true; if (active) { e.preventDefault(); render(); } }
    if (e.key === "Shift" && !shiftHeld) { shiftHeld = true; if (active) render(); }
    if (e.key === "Escape") { active = null; layer?.classList.add("is-hidden"); }
  });
  document.addEventListener("keyup", e => {
    if (e.key === "Alt") { altHeld = false; if (active) render(); }
    if (e.key === "Shift") { shiftHeld = false; if (active) render(); }
  });
  window.addEventListener("blur", () => { altHeld = false; shiftHeld = false; });

  return {
    show: opts => { active = opts; render(); },
    move: (x, y) => { if (!active) return; active.clientX = x; active.clientY = y; place(x, y); },
    hide: () => { active = null; layer?.classList.add("is-hidden"); },
    pinCompare: opts => { active = { ...opts, forcedCompare: true }; render(); },
    refresh: render
  };
}
