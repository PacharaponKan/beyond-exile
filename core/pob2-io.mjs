import { createEmptyBuild, cloneState } from "./schema.mjs";
import { buildEngineConfig } from "./config-registry.mjs";
import { SLOT_NAMES } from "./constants.mjs";

// Phase 06.06 / 06.07 — PoB2 XML Export & Import with explicit Compatibility Report.
// Note: PoB2 base64 build-code export is NOT claimed until zlib parity is verified in upstream PoB2.

const escXml = s =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

export function exportPoB2Xml(state) {
  const report = {
    direction: "export",
    format: "PathOfBuilding2-XML",
    buildCodeExportSupported: false,
    exported: [],
    transformed: [],
    unsupported: [],
    unmapped: [],
    potentialDataLoss: []
  };

  const ch = state.character || {};
  const cls = ch.className || "";
  const asc = ch.ascendancy || "None";
  const level = ch.level || 1;
  const activeSet = state.passives.activeSet === 2 ? 2 : 1;
  const pSet = state.passives.sets[String(activeSet)] || { nodes: [], choices: {} };

  const mainGroupIdx = Math.max(
    1,
    (state.skills.groups || []).findIndex(g => g.id === state.skills.mainGroupId) + 1
  );

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<PathOfBuilding2>",
    `  <Build level="${escXml(level)}" className="${escXml(cls)}" ascendClassName="${escXml(asc)}" mainSocketGroup="${escXml(mainGroupIdx)}" targetVersion="0_1"/>`
  ];
  report.exported.push("character (class, ascendancy, level, mainSocketGroup)");

  // Tree (active passive set; note attribute choices vs unsupported non-attribute variants)
  const nodesAttr = [...pSet.nodes].join(",");
  lines.push(`  <Tree activeSpec="1">`);
  lines.push(`    <Spec treeVersion="${escXml(state.gameData?.treeVersion || "1_0")}" nodes="${escXml(nodesAttr)}">`);
  const strNodes = [];
  const dexNodes = [];
  const intNodes = [];
  for (const [nodeId, choice] of Object.entries(pSet.choices || {})) {
    if (choice === 1) strNodes.push(nodeId);
    else if (choice === 2) dexNodes.push(nodeId);
    else if (choice === 3) intNodes.push(nodeId);
    else report.unsupported.push(`passiveChoice:${nodeId}=${choice}`);
  }
  if (strNodes.length || dexNodes.length || intNodes.length) {
    lines.push("      <Overrides>");
    lines.push(`        <AttributeOverride strNodes="${escXml(strNodes.join(","))}" dexNodes="${escXml(dexNodes.join(","))}" intNodes="${escXml(intNodes.join(","))}"/>`);
    lines.push("      </Overrides>");
    report.transformed.push("attribute nodeChoices exported as <AttributeOverride> (numeric 1=STR,2=DEX,3=INT)");
  }
  lines.push("    </Spec>");
  lines.push("  </Tree>");
  report.exported.push(`passives (${pSet.nodes.length} nodes)`);
  if ((state.passives.sets[activeSet === 1 ? "2" : "1"]?.nodes || []).length > 0) {
    report.potentialDataLoss.push("Inactive passive tree set is not exported in single-Spec XML.");
  }

  // Items (Weapon Set 1 & 2 slots preserved!)
  const itemRecords = [];
  const slotMappings = [];
  let nextItemId = 1;
  for (const slot of SLOT_NAMES) {
    const entry = state.equipment.slots[slot];
    if (!entry?.raw) continue;
    const id = nextItemId++;
    itemRecords.push({ id, raw: entry.importedRaw || entry.raw });
    slotMappings.push({ slot, id });
  }
  const activeWs = state.equipment.activeWeaponSet === 2 ? 2 : 1;
  lines.push(`  <Items activeItemSet="1" useSecondWeaponSet="${activeWs === 2 ? "true" : "false"}">`);
  for (const rec of itemRecords) {
    lines.push(`    <Item id="${rec.id}">${escXml(rec.raw)}</Item>`);
  }
  lines.push(`    <ItemSet id="1" weaponSet="${activeWs}">`);
  for (const m of slotMappings) {
    lines.push(`      <Slot name="${escXml(m.slot)}" itemId="${m.id}"/>`);
  }
  lines.push("    </ItemSet>");
  lines.push("  </Items>");
  report.exported.push(`items (${itemRecords.length} equipped slots)`);
  if (state.equipment.stash?.length) {
    report.potentialDataLoss.push(`Stash (${state.equipment.stash.length} items) is not part of PoB2 ItemSet XML.`);
  }

  // Skills
  lines.push('  <Skills activeSkillSet="1">');
  lines.push('    <SkillSet id="1">');
  for (const g of state.skills.groups || []) {
    lines.push(`      <Skill enabled="${g.enabled !== false ? "true" : "false"}" mainActiveSkill="1">`);
    for (const gem of g.gems || []) {
      lines.push(
        `        <Gem nameSpec="${escXml(gem.name)}" level="${escXml(gem.level || 1)}" quality="${escXml(gem.quality || 0)}" enabled="${gem.enabled !== false ? "true" : "false"}"/>`
      );
    }
    lines.push("      </Skill>");
  }
  lines.push("    </SkillSet>");
  lines.push("  </Skills>");
  report.exported.push(`skills (${state.skills.groups?.length || 0} groups)`);

  // Config (verified PoB2 keys only!)
  const cfgReport = buildEngineConfig(state.config || {});
  lines.push('  <Config activeConfigSet="1">');
  lines.push('    <ConfigSet id="1">');
  for (const [k, v] of Object.entries(cfgReport.applied)) {
    const attrName = typeof v === "boolean" ? "boolean" : typeof v === "number" ? "number" : "string";
    lines.push(`      <Input name="${escXml(k)}" ${attrName}="${escXml(v)}"/>`);
  }
  lines.push("    </ConfigSet>");
  lines.push("  </Config>");
  if (Object.keys(cfgReport.applied).length) report.exported.push(`config (${Object.keys(cfgReport.applied).length} keys)`);
  if (cfgReport.unsupported.length) report.unsupported.push(...cfgReport.unsupported.map(k => `config:${k}`));

  // Notes
  if (state.config?.notes) {
    lines.push(`  <Notes>${escXml(state.config.notes)}</Notes>`);
    report.exported.push("notes");
  }

  lines.push("</PathOfBuilding2>");
  report.potentialDataLoss.push("Wraeclast metadata (tags, favourite, snapshots, custom build ID) is not stored in PoB2 XML.");
  return { xml: lines.join("\n"), report };
}

// Pure XML import parser (uses DOMParser in browser or injected parser in Node tests).
export function importPoB2Xml(xmlText, options = {}) {
  const report = {
    direction: "import",
    format: "PathOfBuilding2-XML",
    imported: [],
    transformed: [],
    unsupported: [],
    unmapped: [],
    potentialDataLoss: []
  };

  if (typeof xmlText !== "string" || !xmlText.trim() || xmlText.length > 5_000_000) {
    return { ok: false, build: null, error: "Invalid or oversized XML input.", report };
  }
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xmlText)) {
    return { ok: false, build: null, error: "Unsafe XML declaration rejected.", report };
  }
  const Parser = options.DOMParser || globalThis.DOMParser;
  if (!Parser) return { ok: false, build: null, error: "DOMParser unavailable in current runtime.", report };

  const doc = new Parser().parseFromString(xmlText, "application/xml");
  const root = doc.documentElement;
  if (!root || !["PathOfBuilding2", "PathOfBuilding"].includes(root.nodeName) || doc.querySelector("parsererror")) {
    return { ok: false, build: null, error: "Malformed PathOfBuilding2 XML.", report };
  }

  const attr = (el, k) => el?.getAttribute(k) || "";
  const buildEl = root.querySelector(":scope > Build");
  if (!buildEl) return { ok: false, build: null, error: "Missing <Build> element.", report };

  const build = createEmptyBuild({
    name: attr(buildEl, "name") || `${attr(buildEl, "ascendClassName") !== "None" && attr(buildEl, "ascendClassName") ? attr(buildEl, "ascendClassName") : attr(buildEl, "className")} Lv.${attr(buildEl, "level") || "1"}`,
    source: "pob2-xml-import"
  });
  build.character.className = attr(buildEl, "className");
  const combined = attr(buildEl.querySelector('PlayerStat[stat="CombinedDPS"]'),"value");
  if (combined && Number.isFinite(Number(combined)) && Number(combined) >= 0)
    build.meta.importedCombinedDps = Number(combined);
  const asc = attr(buildEl, "ascendClassName");
  build.character.ascendancy = asc === "None" ? "" : asc;
  build.character.level = Math.max(1, Math.min(100, Number(attr(buildEl, "level")) || 1));
  report.imported.push("character");

  // Tree
  const treeEl = root.querySelector("Tree");
  const specs = [...(treeEl?.querySelectorAll("Spec") || [])];
  const spec = specs[Math.max(0, (Number(attr(treeEl, "activeSpec")) || 1) - 1)] || specs[0];
  if (spec) {
    const version = attr(spec, "treeVersion").replace(".", "_");
    if (version && !/^(0_[1-5]|1_0)$/.test(version)) {
      return {ok:false, error:"Unsupported PoB2 tree version: " + version, report};
    }
    if (version) build.gameData.treeVersion = version;
    const ids = (attr(spec, "nodes").match(/\d+/g) || []).map(Number);
    build.passives.sets["1"].nodes = [...new Set(ids)];
    const ao = spec.querySelector("Overrides > AttributeOverride");
    if (ao) {
      for (const [aName, choiceNum] of [["strNodes", 1], ["dexNodes", 2], ["intNodes", 3]]) {
        for (const id of (attr(ao, aName).match(/\d+/g) || []).map(Number)) {
          build.passives.sets["1"].choices[String(id)] = choiceNum;
        }
      }
      report.transformed.push("AttributeOverride mapped to numeric choices (1=STR,2=DEX,3=INT)");
    }
    report.imported.push(`passives (${build.passives.sets["1"].nodes.length} nodes)`);
  }

  // Items
  const itemsEl = root.querySelector("Items");
  const itemById = new Map();
  for (const el of itemsEl?.querySelectorAll(":scope > Item") || []) {
    itemById.set(attr(el, "id"), el.textContent.trim());
  }
  const itemSets = [...(itemsEl?.querySelectorAll(":scope > ItemSet") || [])];
  const activeItemSetId = attr(itemsEl, "activeItemSet") || "1";
  const itemSet = itemSets.find(s => attr(s, "id") === activeItemSetId) || itemSets[0] || itemsEl;
  build.equipment.activeWeaponSet =
    (attr(itemSet, "weaponSet") || attr(itemsEl, "weaponSet") ||
      (attr(itemSet, "useSecondWeaponSet") === "true" || attr(itemsEl, "useSecondWeaponSet") === "true" ? "2" : "1")) === "2" ? 2 : 1;
  const knownSlots = new Set(SLOT_NAMES);
  const assigned = new Set();
  let itemCount = 0;
  for (const slotEl of itemSet?.querySelectorAll(":scope > Slot") || []) {
    const name = attr(slotEl, "name");
    const raw = itemById.get(attr(slotEl, "itemId"));
    if (!raw) continue;
    assigned.add(attr(slotEl,"itemId"));
    if (!knownSlots.has(name)) {
      build.equipment.extraSlots.push([name, raw]);
      report.unmapped.push(`slot:${name}`);
      continue;
    }
    build.equipment.slots[name] = { id: `pob-item-${attr(slotEl, "itemId")}`, raw, importedRaw: raw, label: null };
    itemCount++;
  }
  report.imported.push(`items (${itemCount} slots)`);

  for (const [id,raw] of itemById) {
    if (raw && !assigned.has(id)) build.equipment.stash.push({id:"pob-item-"+id,raw,importedRaw:raw,label:null});
  }

  // Skills
  const skillsEl = root.querySelector("Skills");
  const skillSets = [...(skillsEl?.querySelectorAll(":scope > SkillSet") || [])];
  const skillSet = skillSets.find(s => attr(s, "id") === (attr(skillsEl, "activeSkillSet") || "1")) || skillSets[0] || skillsEl;
  const mainIdx = Math.max(1, Number(attr(buildEl, "mainSocketGroup")) || 1) - 1;
  const groups = [];
  const activeGroups = [...(skillSet?.querySelectorAll(":scope > Skill") || [])].filter(g => attr(g,"removed") !== "true");
  for (const gEl of activeGroups) {
    const gems = [...gEl.querySelectorAll(":scope > Gem")]
      .map(gemEl => ({
        name: attr(gemEl, "nameSpec") || attr(gemEl, "skillId") || attr(gemEl,"gemId").split("/").pop(),
        level: Math.max(1, Math.min(40, Number(attr(gemEl, "level")) || 1)),
        quality: Math.max(0, Math.min(99, Number(attr(gemEl, "quality")) || 0)),
        enabled: attr(gemEl, "enabled") !== "false"
      }))
      .filter(g => g.name);
    if (!gems.length) continue;
    if (gEl === activeGroups[mainIdx]) build.skills.mainGroupId = "grp-" + groups.length;
    groups.push({
      id: `grp-${groups.length}`,
      enabled: attr(gEl, "enabled") !== "false",
      weaponSet: "active",
      activePartId: null,
      activePartName: null,
      activePartIndex: null,
      source: "gem",
      gems
    });
  }
  build.skills.groups = groups;
  build.skills.mainGroupId ||= groups[0]?.id || null;
  report.imported.push(`skills (${groups.length} groups)`);

  // Config inputs
  const config = root.querySelector("Config");
  const configs = [...(config?.querySelectorAll(":scope > ConfigSet") || [])];
  const cfgSet = configs.find(c => attr(c,"id") === attr(config,"activeConfigSet")) || configs[0] || config;
  let cfgCount = 0;
  for (const inp of cfgSet?.querySelectorAll(":scope > Input") || []) {
    const name = attr(inp, "name");
    const boolVal = inp.hasAttribute("boolean") ? attr(inp, "boolean") === "true" : undefined;
    const numVal = inp.hasAttribute("number") ? Number(attr(inp, "number")) : undefined;
    const strVal = inp.hasAttribute("string") ? attr(inp, "string") : undefined;
    const val = boolVal !== undefined ? boolVal : numVal !== undefined ? numVal : strVal;
    if (name === "enemyLevel" && Number.isFinite(val)) { build.config.enemyLevel = val; cfgCount++; }
    else if (name === "enemyIsBoss" && typeof val === "string") { build.config.enemyType = val; cfgCount++; }
    else if (name === "enemyFireResist" && Number.isFinite(val)) { build.config.enemyResist.fire = val; cfgCount++; }
    else if (name === "enemyColdResist" && Number.isFinite(val)) { build.config.enemyResist.cold = val; cfgCount++; }
    else if (name === "enemyLightningResist" && Number.isFinite(val)) { build.config.enemyResist.lightning = val; cfgCount++; }
    else if (name === "enemyChaosResist" && Number.isFinite(val)) { build.config.enemyResist.chaos = val; cfgCount++; }
    else if (name === "enemyArmour" && Number.isFinite(val)) { build.config.enemyArmour = val; cfgCount++; }
    else if (name === "overridePowerCharges" && Number.isFinite(val)) { build.config.charges.power = val; cfgCount++; }
    else if (name === "overrideFrenzyCharges" && Number.isFinite(val)) { build.config.charges.frenzy = val; cfgCount++; }
    else if (name === "overrideEnduranceCharges" && Number.isFinite(val)) { build.config.charges.endurance = val; cfgCount++; }
    else if (name && val !== undefined) {
      build.config.conditions[name] = val;
      cfgCount++;
    }
  }
  if (cfgCount) report.imported.push(`config (${cfgCount} inputs)`);

  const notesEl = root.querySelector(":scope > Notes");
  if (notesEl?.textContent) {
    build.config.notes = notesEl.textContent.trim();
    report.imported.push("notes");
  }

  if (doc.getElementsByTagName("*").length > 30000) return {ok:false,error:"Too many XML elements",report};
  // Imported strings may also reach legacy HTML-based labels.
  const unsafe = value => typeof value === "string" ? /<\/?[a-z!]/i.test(value) :
    value && typeof value === "object" && Object.entries(value).some(([key,v]) => unsafe(key) || unsafe(v));
  if (unsafe({...build,config:{...build.config,notes:""}})) return {ok:false,error:"Unexpected markup in build fields",report};
  return { ok: true, build: cloneState(build), report };
}
