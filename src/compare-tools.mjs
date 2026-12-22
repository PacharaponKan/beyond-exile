import { displayItemText } from "./item-parser.mjs";
// Adapted from the original toolkit. Displayed values only, independent of build state.
const damageTypes = [
  ["physical", "Physical"], ["fire", "Fire"], ["cold", "Cold"],
  ["lightning", "Lightning"], ["elemental", "Other Elemental"], ["chaos", "Chaos"]
];
const elementalTypes = ["fire", "cold", "lightning", "elemental"];
const examples = [
  "Item Class: Bows\nRarity: Rare\nAshstring\nRecurve Bow\n--------\nPhysical Damage: 58-112 (augmented)\nElemental Damage: 12-24 (cold)\nCritical Hit Chance: 5.00%\nAttacks per Second: 1.30\n--------\n150% increased Physical Damage\n18% increased Attack Speed",
  "ประเภทไอเทม: ธนู\nระดับความหายาก: แรร์\nFrostward\nCultist Bow\n--------\nความเสียหายกายภาพ: 62-116 (เสริม)\nความเสียหายธาตุ: 18-38 (น้ำแข็ง), 4-20 (สายฟ้า)\nโอกาสปะทะคริติคอล: 5.40%\nจำนวนครั้งการโจมตีต่อวินาที: 1.45\n--------\nเพิ่มความเสียหาย กายภาพ 160%\nเพิ่มความเร็วในการโจมตี 12%"
];
const blankRanges = () => Object.fromEntries(damageTypes.map(([id]) => [id, []]));
const numeric = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?";
const weaponElements = new Map([
  ["fire", "fire"], ["cold", "cold"], ["lightning", "lightning"], ["chaos", "chaos"],
  ["ไฟ", "fire"], ["น้ำแข็ง", "cold"], ["สายฟ้า", "lightning"], ["เคออส", "chaos"]
]);
const weaponProperties = new Map([
  ["attacks per second", "aps"], ["critical hit chance", "crit"],
  ["จำนวนครั้งการโจมตีต่อวินาที", "aps"], ["การโจมตีต่อวินาที", "aps"],
  ["โอกาสปะทะคริติคอล", "crit"], ["โอกาสคริติคอล", "crit"],
  ...damageTypes.map(([id]) => [id + " damage", id]),
  ["ความเสียหายกายภาพ", "physical"], ["ความเสียหายธาตุ", "elemental"],
  ["ความเสียหายไฟ", "fire"], ["ความเสียหายน้ำแข็ง", "cold"],
  ["ความเสียหายสายฟ้า", "lightning"], ["ความเสียหายเคออส", "chaos"]
]);
const range = new RegExp("(" + numeric + ")\\s*(?:[-–—−]|ถึง)\\s*(" + numeric + ")(?:\\s*\\(([^()]*)\\))?", "g");
const scalar = new RegExp("^(" + numeric + ")(?=\\s|%|$)");
const readNumber = value => Number(value.replaceAll(",", ""));

function itemLines(text) {
  // Trade Item Exporter omits Item Class. Some pasted Markdown also escapes separators.
  const lines = text.replaceAll("：", ":").replaceAll("\u200b", "").split(/\r\n?|\n/)
    .map(line => line.trim().replace(/\\$/, "").replace(/^\\(?=-{4,}$)/, "").trim())
    .filter(Boolean);
  return lines;
}
function parseWeapon(text) {
  if (!text.trim()) return null;
  const clean = itemLines(text);
  if (clean.filter(line => /^(?:rarity|(?:ระดับ)?ความหายาก)\s*:/i.test(line)).length > 1 ||
      clean.some(line => /^(?:Unidentified|ยังไม่(?:ได้)?ระบุ(?:ไอเทม)?)$/i.test(line))) {
    return { error: "วางไอเทมที่ระบุแล้วทีละชิ้น" };
  }
  const rarityIndex = clean.findIndex(line => /^(?:rarity|(?:ระดับ)?ความหายาก)\s*[:：]/i.test(line.trim()));
  const beforeProperties = clean.slice(rarityIndex + 1);
  const separator = beforeProperties.findIndex(line => /^-{4,}\s*$/.test(line.trim()));
  const names = rarityIndex < 0 || separator < 0 ? [] : beforeProperties.slice(0, separator).map(s => s.trim()).filter(Boolean);
  const ranges = blankRanges();
  const foundTypes = new Set();
  const rawHeaders = new Map();
  let aps = null;
  let crit = null;
  let parseError = "";
  let hasUntypedElemental = false;
  let hasTypedEleHeader = false;
  const elementalPairs = new Map();
  const scalarFull = new RegExp("^(" + numeric + ")\\s*(%)?(?:\\s*\\([^()]*\\))?\\s*$");
  for (const rawLine of clean) {
    const property = /^([^:：]+)[:：]\s*(.*)$/.exec(rawLine.trim());
    if (!property) continue;
    const label = property[1].trim().toLowerCase();
    const type = weaponProperties.get(label) || weaponProperties.get(label.replace(/\s+/g, ""));
    if (!type) continue;
    const valueText = property[2].trim().replace(/\s*\((?:augmented|เสริม)\)$/i, "");

    if (type === "aps" || type === "crit") {
      const value = scalarFull.exec(valueText);
      if (!value) {
        parseError = "อ่านค่าตัวเลขในบรรทัด “" + property[1].trim() + "” ไม่ได้";
        continue;
      }
      const parsed = readNumber(value[1]);
      if (!Number.isFinite(parsed) || (type === "aps" && (parsed <= 0 || value[2])) || (type === "crit" && (parsed < 0 || parsed > 100))) {
        parseError = type === "crit" ? "ค่า Critical Hit Chance ต้องอยู่ระหว่าง 0% ถึง 100%" : "ค่า Attacks per Second ต้องมากกว่า 0";
        continue;
      }
      if (type === "aps") {
        if (aps !== null && aps !== parsed) parseError = "พบค่า Attacks per Second ซ้ำที่ขัดแย้งกัน";
        aps = parsed;
      } else {
        if (crit !== null && crit !== parsed) parseError = "พบค่า Critical Hit Chance ซ้ำที่ขัดแย้งกัน";
        crit = parsed;
      }
      continue;
    }
    const pairs = Array.from(valueText.matchAll(range));
    if (!pairs.length && !/^0(?:\s*\([^()]*\))?\s*$/.test(valueText)) {
      parseError = "อ่านช่วงดาเมจในบรรทัด “" + property[1].trim() + "” ไม่ได้ ลองกรอกตัวเลขด้านล่าง";
      continue;
    }
    // Verify complete token coverage and reject leading signs (e.g. -10-20) or trailing unparsed segments.
    let cursor = 0;
    let badCoverage = false;
    for (const match of pairs) {
      const gap = valueText.slice(cursor, match.index);
      if (cursor === 0 ? !/^\s*$/.test(gap) : !/^\s*,\s*$/.test(gap)) {
        badCoverage = true;
        break;
      }
      cursor = match.index + match[0].length;
    }
    if (pairs.length && !/^\s*$/.test(valueText.slice(cursor))) badCoverage = true;
    if (badCoverage) {
      parseError = "พบช่วงดาเมจที่ไม่สมบูรณ์หรือไม่ถูกต้องในบรรทัด “" + property[1].trim() + "”";
      continue;
    }
    const linePairs = [];
    for (const [, minText, maxText, element] of pairs) {
      const min = readNumber(minText);
      const max = readNumber(maxText);
      if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || min > max) {
        parseError = "ช่วงดาเมจไม่ถูกต้อง ตรวจว่า Min ไม่ติดลบและไม่สูงกว่า Max";
        continue;
      }
      linePairs.push([min, max, element]);
    }
    const signature = JSON.stringify(linePairs.map(([min, max, el]) => [min, max, el?.trim().toLowerCase() || ""]));
    if (foundTypes.has(type)) {
      if (rawHeaders.get(type) !== signature) {
        parseError = "พบค่าความเสียหาย “" + property[1].trim() + "” ซ้ำที่ขัดแย้งกัน";
      }
      continue;
    }
    foundTypes.add(type);
    rawHeaders.set(type, signature);
    if (type === "fire" || type === "cold" || type === "lightning") hasTypedEleHeader = true;
    for (const [min, max, element] of linePairs) {
      if (type === "elemental") {
        const mapped = weaponElements.get(element?.trim().toLowerCase());
        const key = mapped || "elemental";
        if (!mapped) hasUntypedElemental = true;
        if (!elementalPairs.has(key)) elementalPairs.set(key, []);
        elementalPairs.get(key).push([min, max]);
      } else {
        ranges[type].push([min, max]);
      }
    }
  }
  if (hasUntypedElemental && hasTypedEleHeader) {
    parseError = "พบ Elemental Damage ที่ไม่ระบุธาตุร่วมกับบรรทัดธาตุเฉพาะ จึงยืนยันไม่ได้ว่านับซ้ำหรือไม่";
  }
  for (const [element, pairs] of elementalPairs) {
    if (element === "elemental" || !foundTypes.has(element)) ranges[element].push(...pairs);
  }
  if (parseError) return { error: parseError };
  if (!Number.isFinite(aps) || aps <= 0 || !foundTypes.size) {
    return { error: "คัดลอกไอเทมทั้งชิ้นให้มีบรรทัดความเสียหายและจำนวนครั้งการโจมตีต่อวินาที" };
  }
  return { name: names.join(" · "), aps, crit, ranges, untypedElemental: ranges.elemental.length > 0 };
}

function getDps(weapon) {
  if (!weapon || weapon.error) return null;
  const stats = { aps: weapon.aps, crit: weapon.crit, total: 0, untypedElemental: Boolean(weapon.ranges?.elemental?.length) };
  for (const [id] of damageTypes) {
    stats[id] = weapon.ranges[id].reduce((sum, [min, max]) => sum + (min / 2 + max / 2) * weapon.aps, 0);
    stats.total += stats[id];
  }
  stats.ele = elementalTypes.reduce((sum, key) => sum + stats[key], 0);
  return Number.isFinite(stats.total) ? stats : null;
}
const offhandProperties = new Map([
  ["chance to block", ["Block บนไอเทม", "%"]],
  ["block chance", ["Block บนไอเทม", "%"]],
  ["armour", ["Armour บนไอเทม", ""]],
  ["evasion rating", ["Evasion บนไอเทม", ""]],
  ["evasion", ["Evasion บนไอเทม", ""]],
  ["energy shield", ["Energy Shield บนไอเทม", ""]],
  ["runic ward", ["Runic Ward บนไอเทม", ""]],
  ["ward", ["Runic Ward บนไอเทม", ""]],
  ["spirit", ["Spirit บนไอเทม", ""]]
]);
const offhandFlatTypes = ["Physical", "Fire", "Cold", "Lightning", "Chaos"];
const offhandResistances = ["Fire", "Cold", "Lightning", "Chaos"];
const offhandScalars = /^(attack speed|cast speed|skill speed|projectile speed|movement speed|damage with bow skills|spell damage|attack damage|physical damage|elemental damage(?: with attacks)?|damage|critical hit chance(?: for attacks| for spells)?|critical damage bonus(?: for attack damage| for spell damage)?|accuracy rating|minion damage|spirit|fire damage|cold damage|lightning damage|chaos damage|mana regeneration rate)$/i;
const offhandSignedNumber = new RegExp("^([+−-]?" + numeric + ")(?=%|\\s|$)");
const offhandFlatDamage = new RegExp("^adds (" + numeric + ") to (" + numeric + ") (" +
  offhandFlatTypes.join("|") + ") damage(?: to (?:bow )?attacks)?$", "i");

function cleanOffhandLine(line) {
  return line.trim()
    .replace(/\s*\((?:augmented|rune|implicit|explicit|enchanted|desecrated|fractured|crafted|corrupted|scourged)\)/gi, "")
    .replace(/(?<=\d)\([+−-]?\d[\d,.]*\s*[-–—−]\s*[+−-]?\d[\d,.]*\)/g, "")
    .replace(/\s+/g, " ").trim();
}

const gearSlots = [
  [/helmets?|หมวก/i, "หมวก"], [/body armou?rs?|เสื้อเกราะ/i, "เสื้อเกราะ"],
  [/gloves?|ถุงมือ/i, "ถุงมือ"], [/boots?|รองเท้า/i, "รองเท้า"],
  [/^rings?$|แหวน/i, "แหวน"], [/amulets?|สร้อย/i, "สร้อย"],
  [/belts?|เข็มขัด/i, "เข็มขัด"], [/quivers?|ซองธนู/i, "quiver"],
  [/โล่|บัคเลอร์|ทาร์จ/, "shield"], [/โฟกัส|คทา|คฑา|ไม้กายสิทธิ์|ไม้เท้า/, "caster"]
];
const gearThai = new Map(Object.entries({
  "เกราะ":"Armour", "ค่าเกราะ":"Armour", "การหลบหลีก":"Evasion", "อัตราการหลบหลีก":"Evasion",
  "โล่พลังงาน":"Energy Shield", "โอกาสบล็อค":"Chance to Block", "โอกาสบล็อก":"Chance to Block",
  "วอร์ดอักขระ":"Runic Ward", "สปิริต":"Spirit", "พลังชีวิตสูงสุด":"maximum Life",
  "มานาสูงสุด":"maximum Mana", "ค่าคุณสมบัติทั้งหมด":"all Attributes", "ค่าคุณสมบัติทุกชนิด":"all Attributes",
  "ความแม่นยำ":"Accuracy Rating", "ความเร็วในการเคลื่อนที่":"Movement Speed",
  "ความเร็วในการโจมตี":"Attack Speed", "ความเร็วในการร่าย":"Cast Speed",
  "ความเสียหายกายภาพ":"Physical Damage", "ความเสียหายธาตุ":"Elemental Damage", "ความเสียหายเวท":"Spell Damage", "ความเร็วโพรเจกไทล์":"Projectile Speed",
  "โอกาสปะทะคริติคอล":"Critical Hit Chance", "โบนัสความเสียหายคริติคอล":"Critical Damage Bonus",
  "ไฟ":"Fire", "น้ำแข็ง":"Cold", "สายฟ้า":"Lightning", "เคออส":"Chaos",
  "ทุกธาตุ":"all Elemental", "กายภาพ":"Physical"
}));

function gearLine(line) {
  const compact = line.replace(/\s/g, "");
  const property = /^([^:]+):(.+)$/.exec(compact);
  if (property && gearThai.has(property[1])) return gearThai.get(property[1]) + ": " + property[2];
  const resist = /^ค่าต้านทาน(สูงสุด)?(ทุกธาตุ|ไฟ|น้ำแข็ง|สายฟ้า|เคออส)(?:และ(ไฟ|น้ำแข็ง|สายฟ้า|เคออส))?([+−-]?\d+%)$/.exec(compact);
  if (resist) {
    const types = gearThai.get(resist[2]) + (resist[3] ? " and " + gearThai.get(resist[3]) : "");
    return resist[4] + " to " + (resist[1] ? "maximum " : "") + types + " Resistance";
  }
  const scalar = /^(เพิ่ม|ลด)(.+?)(\d+(?:\.\d+)?)%$/.exec(compact);
  if (scalar && gearThai.has(scalar[2])) return scalar[3] + (scalar[1] === "เพิ่ม" ? "% increased " : "% reduced ") + gearThai.get(scalar[2]);
  const bonus = /^(.+?)([+−-]\d+)$/.exec(compact);
  if (bonus && (gearThai.has(bonus[1]) || /^(Strength|Dexterity|Intelligence)$/i.test(bonus[1]))) {
    return bonus[2] + " to " + (gearThai.get(bonus[1]) || bonus[1]);
  }
  const flat = /^เสริมความเสียหาย(กายภาพ|ไฟ|น้ำแข็ง|สายฟ้า|เคออส)(\d+)ถึง(\d+)(ให้กับการโจมตี(?:ด้วยธนู)?)?$/.exec(compact);
  if (flat) return "Adds " + flat[2] + " to " + flat[3] + " " + gearThai.get(flat[1]) + " Damage" + (flat[4] ? " to Attacks" : "");
  return line;
}

function offhandFamily(itemClass) {
  const slot = gearSlots.find(([pattern]) => pattern.test(itemClass));
  if (slot) return slot[1];
  if (/quivers?/i.test(itemClass)) return "quiver";
  if (/shield|buckler|targe/i.test(itemClass)) return "shield";
  if (/foci|focus|sceptre|scepter|wand|staff|staves/i.test(itemClass) && !/quartersta/i.test(itemClass)) return "caster";
  return "other";
}
function parseOffhandItem(raw, dps = getDps(parseWeapon(raw))) {
  const lines = itemLines(displayItemText(raw)).map(line => line
    .replace(/^(?:ประเภท|คลาส|ชนิด|หมวดหมู่)(?:ของ)?ไอเทม\s*:/, "Item Class:")
    .replace(/^(?:ระดับ)?ความหายาก\s*:/, "Rarity:")
    .replace(/^ยังไม่(?:ได้)?ระบุ(?:ไอเทม)?$/, "Unidentified")).filter(Boolean);
  const classes = lines.filter(line => /^Item Class\s*:/i.test(line));
  const rarity = lines.findIndex(line => /^Rarity\s*:/i.test(line));
  const separator = lines.findIndex((line, index) => index > rarity && /^-{4,}$/.test(line));
  if (classes.length > 1 || rarity < 0 || separator <= rarity + 1 || lines.filter(line => /^Rarity\s*:/i.test(line)).length !== 1) return null;

  const itemClass = classes[0]?.split(":").slice(1).join(":").trim() || (dps ? "อาวุธ" : "ไม่พบประเภทไอเทม");
  const name = lines.slice(rarity + 1, separator).join(" · ") || itemClass;
  let header = "";
  let group = 0;
  const stats = new Map();
  const mods = [];
  const details = [];
  const modRows = [];
  let socketCount = 0;
  const socketMods = [];
  let runeHeaderUsed = false;
  let currentMod;
  const add = (label, value, unit = "", detail = {}) => {
    if (!Number.isFinite(value)) return;
    currentMod?.keys.push(label);
    const previous = stats.get(label);
    stats.set(label, { value: (previous?.value || 0) + value, unit, ...detail });
  };
  const flats = new Map();
  const unidentified = lines.some(line => /^Unidentified$/i.test(line));

  for (const rawLine of lines.slice(separator + 1)) {
    currentMod = null;
    if (/^-{4,}$/.test(rawLine)) { header = ""; continue; }
    if (/^\{.*\}$/.test(rawLine)) { header = rawLine; group++; runeHeaderUsed = false; continue; }
    if (/^unidentified$/i.test(rawLine) || /^(?:note|price|buyout|หมายเหตุ|ราคา)\s*[:：]|^~(?:b\/o|price)\s/i.test(rawLine)) continue;
    const original = cleanOffhandLine(rawLine).replace(/\s*\((?:เสริม|รูน|อักขระ|โดยนัย|ม็อดติดตัว|ม็อดหลัก|แตกหัก|คราฟท์)\)/g, "").trim();
    const sockets = /^(?:sockets?|จำนวนรู|รู|รูใส่ของ)\s*:\s*(.*)$/i.exec(original);
    if (sockets) {
      const tokens = sockets[1].trim();
      socketCount = Math.min(12, /^\d+$/.test(tokens) ? Number(tokens) : (tokens.match(/\bS\b/gi) || []).length);
      continue;
    }
    if (/^(?:item level|requires|requirements|level|str|dex|int|quality|ต้องการ|คุณภาพ|เลเวลไอเทม|ไอเทมเลเวล|เลเวล)\s*:/i.test(original)) {
      details.push(original);
      continue;
    }
    if (/^(?:ต้องการ|คุณภาพ|จำนวนรู|รู|เลเวลไอเทม|ไอเทมเลเวล|ความเสียหาย.+|โอกาสปะทะคริติคอล|จำนวนครั้งการโจมตีต่อวินาที)\s*:/.test(original)) continue;
    const line = gearLine(original);
    const runeHeader = /rune modifier|ม็อดอักขระ/i.test(header);
    if (!/^(?:Bonded|สายสัมพันธ์)\s*:/i.test(original) &&
        (runeHeader ? !runeHeaderUsed : /\((?:rune|รูน|อักขระ|soul core|socketed)\)/i.test(rawLine))) {
      const runeName = /["“]([^"”]+)["”]/.exec(header)?.[1];
      socketMods.push({ name: runeName?.toLowerCase(), text: line.toLowerCase(), lines: [original] });
      runeHeaderUsed = true;
    } else if (socketMods.length && ((runeHeader && runeHeaderUsed) || /^(?:Bonded|สายสัมพันธ์)\s*:/i.test(original))) {
      socketMods.at(-1).lines.push(original);
    }
    const property = /^([^:]+):\s*(.+)$/.exec(line);
    const propertyKey = property?.[1].toLowerCase();
    const metric = offhandProperties.get(propertyKey);
    if (metric) {
      const value = offhandSignedNumber.exec(property[2]);
      if (value && !stats.has(metric[0])) add(metric[0], readNumber(value[1].replace("−", "-")), metric[1]);
      continue;
    }
    if (property && /^(?:(?:physical|fire|cold|lightning|elemental|chaos) damage|attacks per second|critical hit chance|quality|weapon range|requires|item level|sockets|rarity|item class|stack size|energy shield recharge rate)$/i.test(propertyKey)) continue;
    if (!line) continue;
    mods.push(original);
    if (!header) group++;
    currentMod = { rawLine, text: original, keys: [], group };
    modRows.push(currentMod);
    const damage = offhandFlatDamage.exec(line);
    if (damage) {
      const type = offhandFlatTypes.find(type => type.toLowerCase() === damage[3].toLowerCase());
      const [min, max] = damage.slice(1, 3).map(readNumber);
      if (Number.isFinite(min) && Number.isFinite(max) && min <= max) {
        const previous = flats.get(type) || [0, 0];
        currentMod.keys.push("Added " + type + " / hit");
        flats.set(type, [previous[0] + min, previous[1] + max]);
      }
      continue;
    }

    const onKill = /^gain (\d+) (life|mana) per enemy killed$/i.exec(line);
    if (onKill) {
      add(onKill[2].toLowerCase() === "life" ? "Life per Kill" : "Mana per Kill", Number(onKill[1]));
      continue;
    }
    const minion = /^minions deal (\d+(?:\.\d+)?)% (increased|reduced) damage$/i.exec(line);
    if (minion) {
      add("Minion Damage (ม็อด)",Number(minion[1])*(minion[2].toLowerCase()==="reduced"?-1:1),"%");
      continue;
    }
    const prefix = offhandSignedNumber.exec(line);
    if (!prefix) continue;
    const value = readNumber(prefix[1].replace("−", "-"));
    const modifier = line.slice(prefix[0].length).trim().toLowerCase();
    const resistance = /^% to (maximum )?(fire|cold|lightning|chaos|all elemental)(?: and (fire|cold|lightning|chaos))? resistances?$/.exec(modifier);
    if (resistance) {
      const types = resistance[2] === "all elemental" ? offhandResistances.slice(0, 3) :
        offhandResistances.filter(type => resistance.slice(2).includes(type.toLowerCase()));
      for (const type of types) add((resistance[1] ? "Max " : "") + type + " Resistance", value, "%");
      continue;
    }
    const increase = /^% (increased|reduced) (.+)$/.exec(modifier);
    if (increase && (offhandScalars.test(increase[2]) || /^(armour|evasion rating|energy shield)$/.test(increase[2]))) {
      add(increase[2].replace(/(^| )\w/g, letter => letter.toUpperCase()) + " (ม็อด)", increase[1] === "reduced" ? -value : value, "%");
      continue;
    }
    const bonus = /^to (maximum life|maximum mana|spirit|strength|dexterity|intelligence|all attributes|accuracy rating|level of all .+ skills|level of .+ skills)$/.exec(modifier);
    if (bonus?.[1] === "all attributes") {
      for (const attribute of ["Strength", "Dexterity", "Intelligence"]) add(attribute + " (ม็อด)", value);
    } else if (bonus) {
      add(bonus[1].replace(/(^| )\w/g, letter => letter.toUpperCase()) + " (ม็อด)", value);
    }
  }

  currentMod = null;
  for (const [type, pair] of flats) add("Added " + type + " / hit", pair[0] / 2 + pair[1] / 2, "", { range: pair });
  if (dps) {
    add("Weapon DPS ของชิ้น", dps.total);
    for (const [key, label] of [["physical", "Physical"], ["ele", "Elemental"], ["chaos", "Chaos"]]) {
      if (dps[key]) add(label + " DPS บนไอเทม", dps[key]);
    }
    add("APS บนไอเทม", dps.aps);
    if (dps.crit !== null) add("Crit บนไอเทม", dps.crit, "%");
  }
  const family = offhandFamily(classes.length ? itemClass : lines[separator - 1]);
  return {
    name, itemClass, family, stats, mods, details, modRows, socketCount, socketMods, unidentified, isWeapon: Boolean(dps),
    added: [...flats.values()].reduce((sum, [min, max]) => sum + min / 2 + max / 2, 0)
  };
}

const offhandExamples = {
  Sceptres: [
    "Item Class: Sceptres\nRarity: Rare\nDawn Call\nRattling Sceptre\n--------\nSpirit: 100\n--------\n20% increased Spell Damage\n+22 to maximum Mana",
    "Item Class: Sceptres\nRarity: Rare\nStorm Call\nRattling Sceptre\n--------\nSpirit: 100\n--------\n45% increased Spell Damage\n12% increased Cast Speed"
  ],
  gloves: [
    "Item Class: Gloves\nRarity: Rare\nHate Mitts\nFirm Bracers\n--------\nEvasion Rating: 40\nItem Level: 15\nRequires: Level 11, 16 Dex\n--------\n28% increased Evasion Rating\nAdds 1 to 3 Physical Damage to Attacks\n+9 to maximum Life\n7% increased Attack Speed",
    "Item Class: Gloves\nRarity: Rare\nDusk Grasp\nFirm Bracers\n--------\nEvasion Rating: 46\nItem Level: 18\nRequires: Level 11, 16 Dex\n--------\n46% increased Evasion Rating\nAdds 1 to 3 Physical Damage to Attacks\n+24 to maximum Life\n5% increased Attack Speed"
  ],
  boots: [
    "ประเภทไอเทม: รองเท้า\nระดับความหายาก: แรร์\nรองเท้าคู่เดิม\nIron Greaves\n--------\nเกราะ: 150\nSockets: S\n--------\nพลังชีวิตสูงสุด +80\nค่าต้านทาน ไฟ +35%\nเพิ่มความเร็วในการเคลื่อนที่ 20%",
    "Item Class: Boots\nRarity: Rare\nBronze Greaves\n--------\nArmour: 220\nSockets: S\n--------\n+14% to Fire Resistance (rune)\n--------\n+55 to maximum Life\n+6% to Fire Resistance\n30% increased Movement Speed"
  ],
  ring: [
    "Item Class: Rings\nRarity: Rare\nRuby Ring\n--------\n+24% to Fire Resistance (implicit)\n+15 to Strength",
    "ประเภทไอเทม: แหวน\nความหายาก: แรร์\nแหวนวงใหม่\nSapphire Ring\n--------\nค่าต้านทาน ทุกธาตุ +12%\nพลังชีวิตสูงสุด +65"
  ],
  shield: [
    "Item Class: Tower Shields\nRarity: Rare\nTraining A\nPainted Tower Shield\n--------\nChance to Block: 32%\nArmour: 141 (augmented)\n--------\n+22% to Cold Resistance\n+38 to maximum Life\nGrants Skill: Raise Shield",
    "Item Class: Crest Shields\nRarity: Rare\nTraining B\nSigil Crest Shield\n--------\nChance to Block: 27%\nArmour: 102\nEnergy Shield: 49\n--------\n+18% to all Elemental Resistances\n+51 to maximum Life\nGrants Skill: Raise Shield"
  ],
  quiver: [
    "Item Class: Quivers\nRarity: Rare\nTraining A\nBroadhead Quiver\n--------\nAdds 1 to 3 Physical Damage to Attacks (implicit)\n8% increased Attack Speed",
    "Item Class: Quivers\nRarity: Rare\nTraining B\nFire Quiver\n--------\nAdds 3 to 5 Fire Damage to Attacks (implicit)\nAdds 4(3-5) to 12(10-14) Cold Damage to Attacks\n+1 to Level of all Projectile Skills"
  ],
  focus: [
    "Item Class: Foci\nRarity: Rare\nTraining A\nAntler Focus\n--------\nEnergy Shield: 43\n--------\n29% increased Spell Damage\n+1 to Level of all Spell Skills",
    "Item Class: Foci\nRarity: Rare\nTraining B\nCrystal Focus\n--------\nEnergy Shield: 69\n--------\n14% increased Cast Speed\n+27% to Lightning Resistance"
  ]
};
export { parseWeapon, getDps, parseOffhandItem, examples, offhandExamples };
