// Brand-new PoE2 Item Text Parser.
// Supports both plain Ctrl+C and full advanced Ctrl+Alt+C item texts.
// Strictly honest: NEVER fabricates affix tiers, roll ranges, or elemental subtypes.

const RANGE_RE = /(\d+(?:\.\d+)?)\s*(?:\(\s*[\d.]+\s*-\s*[\d.]+\s*\))?\s*-\s*(\d+(?:\.\d+)?)\s*(?:\(\s*[\d.]+\s*-\s*[\d.]+\s*\))?/;
const MOD_HEADER_RE = /^\{\s*(Prefix|Suffix|Implicit|Corrupted|Fractured)?\s*Modifier(?:\s+"([^"]+)")?(?:\s+\(Tier:\s*(\d+)\))?(?:\s*[—-]\s*(.+?))?\s*\}$/i;
const INLINE_ROLL_RE = /([+-]?\d+(?:\.\d+)?)\((\d+(?:\.\d+)?-\d+(?:\.\d+)?)\)/g;

const CLASS_TO_SLOT_GROUP = [
  [/bow|crossbow|wand|staff|sceptre|sword|axe|mace|claw|dagger|spear|flail|quarterstaff/i, "weapon"],
  [/quiver|shield|buckler|focus/i, "offhand"],
  [/helmet/i, "helm"],
  [/body armour/i, "body"],
  [/gloves/i, "gloves"],
  [/boots/i, "boots"],
  [/amulet/i, "amulet"],
  [/ring/i, "ring"],
  [/belt/i, "belt"]
];

function detectCategory(itemClass = "", baseType = "") {
  const hay = `${itemClass} ${baseType}`;
  for (const [re, cat] of CLASS_TO_SLOT_GROUP) {
    if (re.test(hay)) return cat;
  }
  return "other";
}

export function categoryToStashTab(category) {
  if (category === "weapon" || category === "offhand") return "weapons";
  if (category === "helm" || category === "body" || category === "gloves" || category === "boots") return "armour";
  if (category === "amulet" || category === "ring" || category === "belt") return "jewelry";
  return "other";
}

export function validSlotsForCategory(category, activeSet = 1) {
  const w1 = activeSet === 2 ? "Weapon 1 Swap" : "Weapon 1";
  const w2 = activeSet === 2 ? "Weapon 2 Swap" : "Weapon 2";
  switch (category) {
    case "weapon": return [w1, w2];
    case "offhand": return [w2];
    case "helm": return ["Helmet"];
    case "body": return ["Body Armour"];
    case "gloves": return ["Gloves"];
    case "boots": return ["Boots"];
    case "amulet": return ["Amulet"];
    case "ring": return ["Ring 1", "Ring 2"];
    case "belt": return ["Belt"];
    default: return [];
  }
}

export function isItemValidForSlot(parsed, slotName) {
  if (!parsed) return false;
  if (!parsed.category || parsed.category === "other") return true;
  if (slotName === "Weapon 1" || slotName === "Weapon 1 Swap") return parsed.category === "weapon";
  if (slotName === "Weapon 2" || slotName === "Weapon 2 Swap") return parsed.category === "weapon" || parsed.category === "offhand";
  if (slotName === "Helmet") return parsed.category === "helm";
  if (slotName === "Body Armour") return parsed.category === "body";
  if (slotName === "Gloves") return parsed.category === "gloves";
  if (slotName === "Boots") return parsed.category === "boots";
  if (slotName === "Amulet") return parsed.category === "amulet";
  if (slotName === "Ring 1" || slotName === "Ring 2") return parsed.category === "ring";
  if (slotName === "Belt") return parsed.category === "belt";
  return false;
}

function parseDamagePairs(valueText) {
  const pairs = [];
  for (const part of valueText.split(",")) {
    const clean = part.trim();
    if (!clean) continue;
    const m = clean.match(RANGE_RE);
    if (!m) continue;
    const min = Number(m[1]);
    const max = Number(m[2]);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) continue;
    const tagMatch = clean.match(/\((fire|cold|lightning|chaos)\)/i);
    pairs.push({ min, max, tag: tagMatch ? tagMatch[1].toLowerCase() : null });
  }
  return pairs;
}

function parseNumberAugmented(raw) {
  const m = raw.match(/([+-]?\d+(?:\.\d+)?)/);
  if (!m) return null;
  return { value: Number(m[1]), augmented: /\(augmented\)/i.test(raw) };
}

// PoB serializes items without clipboard separators. Only normalize the display
// representation. The worker and saved item always receive the original text.
export function displayItemText(raw) {
  if (!/^\s*Rarity:\s*(NORMAL|MAGIC|RARE|UNIQUE|RELIC)\s*$/im.test(raw) ||
      /^-{4,}\s*$/m.test(raw) || !/^Implicits:\s*\d+/im.test(raw)) return raw;
  const lines = raw.trim().split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const start = lines.findIndex(s => /^Rarity:/i.test(s));
  const count = /RARE|UNIQUE|RELIC/i.test(lines[start]) ? 2 : 1;
  const split = start + 1 + count;
  const mods = lines.findIndex(s => /^Implicits:/i.test(s));
  if (mods < split) return raw;
  const properties = lines.slice(split,mods).filter(s => /^(Armour|Evasion|Energy Shield|Runic Ward|Spirit|Quality):/i.test(s))
    .map(s => s.replace(/^Evasion:/i,"Evasion Rating:"));
  const effects = lines.slice(mods+1).map(s => s.replace(/^(?:\{[^}]*\})+/,""));
  return [...lines.slice(0,split),"--------",...properties,"--------",...effects].join("\n");
}

export function parseItemText(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const lines = displayItemText(raw).replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
  if (!lines.length) return null;

  // Split into sections separated by "--------"
  const sections = [];
  let cur = [];
  for (const line of lines) {
    if (/^-{4,}$/.test(line)) {
      if (cur.length) sections.push(cur);
      cur = [];
    } else {
      cur.push(line);
    }
  }
  if (cur.length) sections.push(cur);

  // Header parsing
  const header = sections[0] || [];
  let itemClass = "";
  let rarity = "Normal";
  const nameLines = [];
  for (const line of header) {
    const cm = line.match(/^Item Class:\s*(.+)$/i);
    if (cm) { itemClass = cm[1].trim(); continue; }
    const rm = line.match(/^Rarity:\s*(.+)$/i);
    if (rm) {
      const r = rm[1].trim().toLowerCase();
      rarity = r.includes("unique") ? "Unique" : r.includes("rare") ? "Rare" : r.includes("magic") ? "Magic" : "Normal";
      continue;
    }
    nameLines.push(line);
  }
  if (!nameLines.length) return null;
  const name = nameLines[0];
  const baseType = nameLines.length > 1 ? nameLines[1] : nameLines[0];
  const category = detectCategory(itemClass, baseType);
  const isTwoHand = /two\s*hand|bow|crossbow|staff|quarterstaff/i.test(`${itemClass} ${baseType}`);

  // Properties, requirements, metadata & modifiers
  const props = [];
  const requirements = { level: null, str: null, dex: null, int: null, raw: "" };
  let itemLevel = null;
  let quality = null;
  let sockets = "";
  let corrupted = false;
  let flavour = "";
  const damage = { phys: null, fire: null, cold: null, lightning: null, chaos: null, untypedElemental: null };
  let aps = null;
  let crit = null;
  let armour = null;
  let evasion = null;
  let energyShield = null;
  let block = null;

  const runes = [];
  const enchants = [];
  const implicits = [];
  const explicits = [];
  const prefixes = [];
  const suffixes = [];
  let hasAdvancedMeta = false;

  const parseModSection = (sec, forcedBucket = null) => {
    let activeMeta = null;
    for (const line of sec) {
      if (/^CORRUPTED$/i.test(line)) { corrupted = true; continue; }
      const hm = line.match(MOD_HEADER_RE);
      if (hm) {
        hasAdvancedMeta = true;
        const kind = (hm[1] || "").toLowerCase();
        activeMeta = {
          kind: kind === "prefix" ? "prefix" : kind === "suffix" ? "suffix" : kind === "implicit" ? "implicit" : kind || "explicit",
          name: hm[2] || "",
          tier: hm[3] ? Number(hm[3]) : null,
          tags: hm[4] ? hm[4].split(",").map(s => s.trim()).filter(Boolean) : []
        };
        continue;
      }
      const isRune = /\(rune\)$/i.test(line);
      const isEnchant = /\(enchant\)$/i.test(line);
      const cleanText = line.replace(/\s*\((rune|enchant|implicit|crafted|fractured|scourge)\)\s*$/i, "").trim();
      const hasRollRange = /\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)/.test(cleanText);
      const entry = {
        text: cleanText,
        raw: line,
        kind: isRune ? "rune" : isEnchant ? "enchant" : activeMeta?.kind || forcedBucket || "explicit",
        affixName: activeMeta?.name || null,
        tier: activeMeta?.tier ?? null,
        tags: activeMeta?.tags || [],
        hasRollRange,
        isUnparsed: false
      };
      if (isRune) runes.push(entry);
      else if (isEnchant) enchants.push(entry);
      else if (entry.kind === "implicit") implicits.push(entry);
      else if (entry.kind === "prefix") { prefixes.push(entry); explicits.push(entry); }
      else if (entry.kind === "suffix") { suffixes.push(entry); explicits.push(entry); }
      else explicits.push(entry);
    }
  };

  for (let s = 1; s < sections.length; s++) {
    const sec = sections[s];
    // Single marker section like CORRUPTED
    if (sec.length === 1 && /^CORRUPTED$/i.test(sec[0])) { corrupted = true; continue; }

    // Check if section is metadata/properties vs modifiers
    const first = sec[0];
    if (/^Requires:/i.test(first)) {
      requirements.raw = first;
      requirements.level = Number(first.match(/Level\s+(\d+)/i)?.[1]) || null;
      requirements.str = Number(first.match(/(\d+)\s*(?:\(augmented\)\s*)?Str/i)?.[1]) || null;
      requirements.dex = Number(first.match(/(\d+)\s*(?:\(augmented\)\s*)?Dex/i)?.[1]) || null;
      requirements.int = Number(first.match(/(\d+)\s*(?:\(augmented\)\s*)?Int/i)?.[1]) || null;
      continue;
    }
    if (/^Sockets:/i.test(first)) { sockets = first.replace(/^Sockets:\s*/i, "").trim(); continue; }
    if (/^Item Level:/i.test(first)) { itemLevel = Number(first.match(/(\d+)/)?.[1]) || null; continue; }

    const isPropertySection = sec.every(line =>
      /^(Quality|Physical Damage|Elemental Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Critical (?:Hit )?Chance|Attacks per Second|Weapon Range|Armour|Evasion Rating|Energy Shield|Ward|Chance to Block|Spirit|Stack Size|Uses|Charges):/i.test(line)
      || (itemClass && line === itemClass)
    );
    if (isPropertySection) {
      for (const line of sec) {
        const idx = line.indexOf(":");
        if (idx < 0) continue;
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        const num = parseNumberAugmented(v);
        props.push({ label: k, value: v, augmented: Boolean(num?.augmented) });
        if (/^Quality$/i.test(k)) quality = num?.value ?? null;
        else if (/^Physical Damage$/i.test(k)) {
          const p = parseDamagePairs(v)[0];
          if (p) damage.phys = { min: p.min, max: p.max };
        } else if (/^Elemental Damage$/i.test(k)) {
          for (const p of parseDamagePairs(v)) {
            if (p.tag && ["fire", "cold", "lightning"].includes(p.tag)) damage[p.tag] = { min: p.min, max: p.max };
            else damage.untypedElemental = { min: p.min, max: p.max };
          }
        } else if (/^Fire Damage$/i.test(k)) { const p = parseDamagePairs(v)[0]; if (p) damage.fire = { min: p.min, max: p.max }; }
        else if (/^Cold Damage$/i.test(k)) { const p = parseDamagePairs(v)[0]; if (p) damage.cold = { min: p.min, max: p.max }; }
        else if (/^Lightning Damage$/i.test(k)) { const p = parseDamagePairs(v)[0]; if (p) damage.lightning = { min: p.min, max: p.max }; }
        else if (/^Chaos Damage$/i.test(k)) { const p = parseDamagePairs(v)[0]; if (p) damage.chaos = { min: p.min, max: p.max }; }
        else if (/^Attacks per Second$/i.test(k)) aps = num?.value ?? null;
        else if (/^Critical (?:Hit )?Chance$/i.test(k)) crit = num?.value ?? null;
        else if (/^Armour$/i.test(k)) armour = num?.value ?? null;
        else if (/^Evasion Rating$/i.test(k)) evasion = num?.value ?? null;
        else if (/^Energy Shield$/i.test(k)) energyShield = num?.value ?? null;
        else if (/^Chance to Block$/i.test(k)) block = num?.value ?? null;
      }
      continue;
    }

    // Unique flavor text is usually the last plain-text section with no numbers/mod markers
    if (rarity === "Unique" && s === sections.length - 1 && !sec.some(l => MOD_HEADER_RE.test(l) || /\d/.test(l))) {
      flavour = sec.join(" ");
      continue;
    }

    parseModSection(sec);
  }

  // Weapon DPS breakdown (preserves untyped elemental cleanly!)
  let weaponDps = null;
  if (aps && aps > 0 && (damage.phys || damage.fire || damage.cold || damage.lightning || damage.chaos || damage.untypedElemental)) {
    const avg = d => (d ? (d.min + d.max) / 2 : 0);
    const physDps = avg(damage.phys) * aps;
    const fireDps = avg(damage.fire) * aps;
    const coldDps = avg(damage.cold) * aps;
    const lightDps = avg(damage.lightning) * aps;
    const untypedDps = avg(damage.untypedElemental) * aps;
    const chaosDps = avg(damage.chaos) * aps;
    const elemDps = fireDps + coldDps + lightDps + untypedDps;
    weaponDps = {
      total: physDps + elemDps + chaosDps,
      physical: physDps,
      fire: fireDps,
      cold: coldDps,
      lightning: lightDps,
      untypedElemental: untypedDps,
      hasUntypedElemental: Boolean(damage.untypedElemental),
      elemental: elemDps,
      chaos: chaosDps,
      aps,
      crit
    };
  }

  const allModText = [...runes, ...enchants, ...implicits, ...explicits].map(m => m.text).join(" ");
  const searchIndex = `${name} ${baseType} ${itemClass} ${rarity} ${allModText}`.toLowerCase();

  return {
    raw,
    name,
    baseType,
    itemClass,
    rarity,
    category,
    stashTab: categoryToStashTab(category),
    isTwoHand,
    itemLevel,
    quality,
    sockets,
    corrupted,
    flavour,
    props,
    requirements,
    damage,
    aps,
    crit,
    armour,
    evasion,
    energyShield,
    block,
    weaponDps,
    runes,
    enchants,
    implicits,
    explicits,
    prefixes,
    suffixes,
    hasAdvancedMeta,
    searchIndex
  };
}

export function splitInlineRollRanges(text) {
  const tokens = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_ROLL_RE)) {
    if (m.index > last) tokens.push({ type: "text", value: text.slice(last, m.index) });
    tokens.push({ type: "val", value: m[1] });
    tokens.push({ type: "range", value: `(${m[2]})` });
    last = m.index + m[0].length;
  }
  if (last < text.length) tokens.push({ type: "text", value: text.slice(last) });
  return tokens;
}

export function formatShortItemName(parsed) {
  if (!parsed) return "";
  return parsed.rarity === "Normal" ? parsed.name : `${parsed.name}`;
}
