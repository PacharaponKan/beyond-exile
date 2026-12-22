// Wraeclast Native Planner — Step 3 Entry Point (Locked Product Architecture)
// Function like Solved Exile · Calculate like PoB2 · Look and feel like Path of Exile 2
// Uses untouched headless core (`./core/`), PoB2 WASM (`./public/engine/`), verified Asset Provider (`./src/assets/`),
// Authoritative Passive Tree (`./data/passive-tree.json`), Calculation Workspace, and Advanced 4-Layer Inspector.

import starter from "./starter-result.json" with {type:"json"};
import { libraryView } from "./ui/cathedral.mjs";
import { createEmptyBuild, stableId } from "../core/schema.mjs";
import { COMMAND_TYPES } from "../core/commands.mjs";
import { createBuildStore } from "../core/store.mjs";
import { createBuildRepository } from "../core/persistence.mjs";
import { buildCalculationResultV1 } from "../core/calc-result.mjs";
import { createAssetRegistry } from "./assets/registry.mjs";
import { createAdapterChain } from "./assets/adapters.mjs";
import { createAssetResolver } from "./assets/resolver.mjs";
import { takeEngineWorker } from "./engine-start.mjs";
import { createPoB2EngineClient, buildWorkerPayloadFromBuild } from "./engine-client.mjs";
import { createPassiveTreeGraph } from "./tree-graph.mjs";
import { parseItemText, validSlotsForCategory } from "./item-parser.mjs";
import { loadSampleItems } from "./sample-items.mjs";
import { createTooltipController } from "./ui/item-tooltip.mjs";
import { createGlobalHeader } from "./ui/header.mjs";
import { createStatsRail } from "./ui/stats-rail.mjs";
import { createContextPane } from "./ui/context-pane.mjs";
import { createOverviewView } from "./ui/overview-view.mjs";
import { createItemsView } from "./ui/items-view.mjs";
import { createSkillsView } from "./ui/skills-view.mjs";
import { createGemPicker } from "./ui/gem-picker.mjs";
import { createConfigView } from "./ui/config-view.mjs";
import { createTreeView } from "./ui/tree-view.mjs";
import { createCompareView } from './ui/compare-view.mjs';
import { createCalcView } from "./ui/calc-view.mjs";
import { createModals } from "./ui/modals.mjs";
import { t, getLang, setLang } from "./i18n.mjs";

// GitHub Pages serves LF, while Windows checkouts may use CRLF in the item fixture.
const starterKey = payload => JSON.stringify(payload, (_, value) =>
  typeof value === "string" ? value.replaceAll("\r\n", "\n") : value);
const starterPayload = starterKey(starter.payload);
const BUILD_KEY_PREFIX = "wnp-active-v3";
const NAV_ORDER = ["overview", "items", "tree", "calc", "config", "compare", "library"];
const PLANNED_LABELS = {
  library: "Step 4 — Build Library & Native/PoB2 XML I/O"
};

async function fetchJsonSafe(url, fallback) {
  try {
    const r = await fetch(url);
    if (r.ok) return await r.json();
  } catch {}
  return fallback;
}

async function bootstrap() {
  document.documentElement.lang = getLang();

  // Load verified PoE2 data catalogs in parallel (classes, gems, asset registry, authoritative passive tree)
  const [classesData, gemsCatalog, assetRegData, portraits, treeData] = await Promise.all([
    fetchJsonSafe("./data/classes.json", { classes: [] }),
    fetchJsonSafe("./data/gems.json", { gems: [] }),
    fetchJsonSafe("./data/asset-registry.json", {}),
    fetchJsonSafe("./data/class-portraits.json", {art:{},portraits:{}}),
    fetchJsonSafe("./data/passive-tree.json", { nodes: [], edges: [], classStarts: {}, ascendancies: {} })
  ]);

  const treeGraph = createPassiveTreeGraph(treeData);

  // Isolated Asset Provider Layer (zero external URLs scattered in UI!)
  const assetRegistry = createAssetRegistry(assetRegData);
  const assetAdapters = createAdapterChain();
  const assetResolver = createAssetResolver(assetRegistry, assetAdapters);

  const rawStorage = {
    getItem: k => window.localStorage.getItem(`${BUILD_KEY_PREFIX}:${k}`),
    setItem: (k, v) => window.localStorage.setItem(`${BUILD_KEY_PREFIX}:${k}`, v),
    removeItem: k => window.localStorage.removeItem(`${BUILD_KEY_PREFIX}:${k}`)
  };
  const repo = createBuildRepository(rawStorage);

  let initialBuild = null;
  const activeId = repo.getActiveId();
  if (activeId) {
    const loaded = repo.get(activeId);
    if (loaded?.ok && loaded.build) initialBuild = loaded.build;
  }
  if (!initialBuild) {
    initialBuild = createEmptyBuild();
    initialBuild.meta.name = "Exile Starter";
    initialBuild.character.name = "BladeExile";
    initialBuild.character.className = "Ranger";
    initialBuild.character.ascendancy = "Deadeye";
    initialBuild.character.level = 82;
    const samples = await loadSampleItems();
    for (const [slot, item] of Object.entries(samples.equipped)) initialBuild.equipment.slots[slot] = item;
    initialBuild.equipment.stash = samples.stash;

    // Starter connected Ranger + Deadeye passives verified via treeGraph shortest-path BFS
    const starterSet = new Set();
    const seedTargets = [13828, 1140, 56651, 35234, 35660, 3987, 30];
    for (const tid of seedTargets) {
      const sp = treeGraph.findShortestPath(tid, starterSet, "Ranger", "Deadeye");
      if (sp.valid) for (const id of sp.path) starterSet.add(id);
    }
    const starterNodes = [...starterSet];
    const starterChoices = starterSet.has(1140) ? { "1140": 2 } : {};
    initialBuild.passives.sets["1"] = { nodes: [...starterNodes], choices: { ...starterChoices } };
    initialBuild.passives.sets["2"] = { nodes: [...starterNodes], choices: { ...starterChoices } };

    // Starter verified PoB2 Skill Groups (Charged Slash + supports on Set I; Lightning Arrow on Set II)
    const g1Id = stableId("grp");
    const g2Id = stableId("grp");
    initialBuild.skills.mainGroupId = g1Id;
    initialBuild.skills.groups = [
      {
        id: g1Id,
        enabled: true,
        weaponSet: 1,
        activePartId: "Base",
        activePartName: "Base",
        activePartIndex: 1,
        source: "gem",
        legacyId: null,
        gems: [
          { name: "Charged Slash", level: 18, quality: 0, enabled: true },
          { name: "Lightning Attunement", level: 18, quality: 0, enabled: true },
          { name: "Rapid Attacks I", level: 18, quality: 0, enabled: true }
        ]
      },
      {
        id: g2Id,
        enabled: true,
        weaponSet: 2,
        activePartId: "Projectile",
        activePartName: "Projectile",
        activePartIndex: 1,
        source: "gem",
        legacyId: null,
        gems: [
          { name: "Lightning Arrow", level: 18, quality: 0, enabled: true },
          { name: "Lightning Attunement", level: 18, quality: 0, enabled: true }
        ]
      }
    ];
    repo.save(initialBuild);
    repo.setActiveId(initialBuild.meta.id);
  }

  const store = createBuildStore(initialBuild);

  // Runtime UI state (strictly separated from authoritative Build State v2)
  let view = "overview";
  let railOpen = true;
  let inspOpen = false;
  let selection = { kind: "metric", key: "skillDps" };
  let saveState = "saved";
  let saveTimer = null;
  let engineState = "idle";
  let engineError = "";
  let isStale = false;
  let starterState = null;
  let pobResult = null;
  let prevPobResult = null;
  let calcV1 = null;
  let lastRequestId = null;
  let lastRequestKey = null;
  let dragPayload = null;
  let calcTimer = null;

  const isNarrow = () => window.innerWidth <= 1220;
  const isMobile = () => window.innerWidth <= 860;

  // PoB2 WASM Engine Client
  const engine = createPoB2EngineClient({
    workerFactory: () => takeEngineWorker() ?? new Worker("./public/engine/pob-worker.js"),
    onStatus: state => { engineState = state; renderAll(); }
  });

  async function runCalculation() {
    clearTimeout(calcTimer);
    const curState = store.getState();
    const req = buildWorkerPayloadFromBuild(curState, { nodeMetaById: treeGraph.nodeMetaById });
    lastRequestId = req.requestId;
    lastRequestKey = req.requestKey;
    if (!req.payload) return;
    starterState = !pobResult && starterKey(req.payload) === starterPayload ? curState : null;
    engineError = "";
    isStale = true;
    renderAll();
    try {
      const { parsed, stale, calcMs } = await engine.calculate(req.payload, req.requestId);
      if (stale || !parsed || store.getState() !== curState) return;
      if (pobResult) prevPobResult = pobResult;
      pobResult = parsed;
      calcV1 = buildCalculationResultV1(parsed, {
        requestId: req.requestId,
        requestKey: req.requestKey,
        state: curState,
        durationMs: calcMs,
        unsupportedNodeChoices: req.diagnostics?.unsupportedNodeChoices || []
      });
      isStale = false;
      engineState = "ready";
      renderAll();
    } catch (err) {
      if (store.getState() !== curState) return;
      engineError = String(err.message).split("\n")[0].slice(0,180);
      console.error("[PoB2 Worker]", err);
      isStale = false;
      engineState = "error";
      renderAll();
    }
  }
  const scheduleCalc = (ms = 200) => {
    isStale = true;
    clearTimeout(calcTimer);
    calcTimer = setTimeout(runCalculation, ms);
  };

  function flushSave() {
    clearTimeout(saveTimer);
    saveState = "saving";
    renderAll();
    const res = repo.save(store.getState());
    if (res?.ok) { repo.setActiveId(store.getState().meta.id); saveState = "saved"; }
    else saveState = "error";
    renderAll();
  }
  const scheduleSave = () => { saveState = "unsaved"; clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 450); };

  // Tooltip Controller (with AssetResolver & non-overlapping Inspector placement)
  const tooltip = createTooltipController({
    getEquippedForSlot: sName => {
      const item = store.getState().equipment.slots[sName];
      return item ? parseItemText(item.raw) : null;
    },
    getCharLevel: () => store.getState().character.level || 1,
    getUnparsedForItem: raw => {
      if (!pobResult?.unparsedItems?.length) return [];
      const p = parseItemText(raw);
      if (!p) return [];
      return pobResult.unparsedItems.find(u => u.name && u.name.toLowerCase() === p.name.toLowerCase())?.lines || [];
    },
    assetResolver
  });

  function mutateCollection(fn) {
    const next = structuredClone(store.getState());
    fn(next.equipment.stash);
    store.dispatch({ type: COMMAND_TYPES.REPLACE_BUILD, build: next });
  }

  // Passive Tree Mutations (Global atomic undo or single-set native commands with disconnection pruning)
  function allocatePassivePath({ path, mode }) {
    if (!Array.isArray(path) || !path.length) return;
    const st = store.getState();
    const defaultAttr = st.passives?.defaultTravelAttr || 1;
    const choices = {};
    for (const id of path) {
      if (treeGraph.byId.get(id)?.isAttr) choices[String(id)] = defaultAttr;
    }

    if (mode === "1" || mode === "2") {
      store.dispatch({
        type: COMMAND_TYPES.ALLOCATE_PASSIVE,
        nodeIds: path,
        set: Number(mode),
        choices
      });
      return;
    }
    // Global allocation: atomically allocate into BOTH Weapon Set I and II (single Undo step!)
    const next = structuredClone(st);
    for (const setKey of ["1", "2"]) {
      const s = new Set(next.passives.sets[setKey].nodes);
      for (const id of path) s.add(id);
      next.passives.sets[setKey].nodes = [...s];
      for (const [k, v] of Object.entries(choices)) {
        if (!next.passives.sets[setKey].choices[k]) next.passives.sets[setKey].choices[k] = v;
      }
    }
    store.dispatch({ type: COMMAND_TYPES.REPLACE_BUILD, build: next });
  }

  function deallocatePassiveNode({ nodeId, mode }) {
    const st = store.getState();
    const pruneGraph = treeGraph.getPruneGraph(st.character.className, st.character.ascendancy);
    if (mode === "1" || mode === "2") {
      store.dispatch(
        { type: COMMAND_TYPES.DEALLOCATE_PASSIVE, nodeId, set: Number(mode), prune: true },
        { graph: pruneGraph }
      );
      return;
    }
    // Global refund: prune cleanly from both sets in one atomic Undo step
    const next = structuredClone(st);
    let changed = false;
    for (const setKey of ["1", "2"]) {
      const curSet = new Set(next.passives.sets[setKey].nodes);
      if (!curSet.has(nodeId)) continue;
      const pr = treeGraph.previewDeallocate(nodeId, curSet, st.character.className, st.character.ascendancy);
      const rem = new Set(pr.removed);
      next.passives.sets[setKey].nodes = next.passives.sets[setKey].nodes.filter(id => !rem.has(id));
      for (const id of rem) delete next.passives.sets[setKey].choices[String(id)];
      changed = true;
    }
    if (changed) store.dispatch({ type: COMMAND_TYPES.REPLACE_BUILD, build: next });
  }

  function changePassiveNodeChoice({ nodeId, choice, mode }) {
    if (mode === "1" || mode === "2") {
      store.dispatch({ type: COMMAND_TYPES.CHANGE_NODE_CHOICE, nodeId, choice, set: Number(mode) });
      return;
    }
    const next = structuredClone(store.getState());
    for (const setKey of ["1", "2"]) {
      if (next.passives.sets[setKey].nodes.includes(nodeId)) {
        next.passives.sets[setKey].choices[String(nodeId)] = choice;
      }
    }
    store.dispatch({ type: COMMAND_TYPES.REPLACE_BUILD, build: next });
  }

  function resetPassiveTree(mode) {
    const next = structuredClone(store.getState());
    if (mode === "1" || mode === "2") {
      next.passives.sets[mode] = { nodes: [], choices: {} };
    } else {
      next.passives.sets["1"] = { nodes: [], choices: {} };
      next.passives.sets["2"] = { nodes: [], choices: {} };
    }
    store.dispatch({ type: COMMAND_TYPES.REPLACE_BUILD, build: next });
  }

  // Right-click Context Menu
  const ctxMenu = document.getElementById("poe-ctx-menu");
  const closeCtx = () => ctxMenu.classList.add("is-hidden");
  document.addEventListener("click", closeCtx);
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeCtx(); });

  function openContext(x, y, info) {
    ctxMenu.replaceChildren();
    const add = (label, fn, danger = false) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = `ctx-item ${danger ? "danger" : ""}`; b.textContent = label;
      b.onclick = () => { closeCtx(); fn(); };
      ctxMenu.append(b);
    };
    const sep = () => { const d = document.createElement("div"); d.className = "ctx-sep"; ctxMenu.append(d); };

    if (info.kind === "collection" && info.parsed) {
      const targets = validSlotsForCategory(info.parsed.category, info.activeSet);
      for (const sName of targets) {
        add(`${t("equipTo")} ${sName}`, () => store.dispatch({ type: COMMAND_TYPES.MOVE_ITEM, stashIndex: info.stashIndex, toSlot: sName }));
      }
      if (targets.length) sep();
      add(t("compare"), () => tooltip.pinCompare({ parsed: info.parsed, sourceSlot: targets[0] || null, isEquippedItem: false, activeSet: info.activeSet, clientX: x, clientY: y }));
      add(t("editItem"), () => modals.openItem({ mode: "edit-collection", index: info.stashIndex, raw: info.item.raw }));
      add(t("duplicate"), () => mutateCollection(arr => { const orig = arr[info.stashIndex]; if (orig) arr.splice(info.stashIndex + 1, 0, { ...orig, id: stableId("item") }); }));
      sep();
      add(t("deleteItem"), () => mutateCollection(arr => { arr.splice(info.stashIndex, 1); }), true);
    } else if (info.kind === "slot") {
      if (info.item) {
        add(t("editItem"), () => modals.openItem({ mode: "edit-slot", targetSlot: info.slot, raw: info.item.raw }));
        add(t("unequip"), () => store.dispatch({ type: COMMAND_TYPES.UNEQUIP_ITEM, slot: info.slot, moveToStash: true }));
      } else {
        add(t("pasteItem"), () => modals.openItem({ targetSlot: info.slot }));
      }
    }
    ctxMenu.classList.remove("is-hidden");
    const r = ctxMenu.getBoundingClientRect();
    ctxMenu.style.left = `${Math.min(x, window.innerWidth - r.width - 8)}px`;
    ctxMenu.style.top = `${Math.min(y, window.innerHeight - r.height - 8)}px`;
  }

  const modals = createModals({
    assetResolver,
    onChangeCharacter: patch => store.dispatch({ type: COMMAND_TYPES.CHANGE_CHARACTER_CONFIG, patch }),
    onApplyItemText: ({ mode, index, targetSlot, raw, parsed }) => {
      if (mode === "edit-collection" && index != null) {
        mutateCollection(arr => { if (arr[index]) arr[index] = { ...arr[index], raw, label: parsed.name }; });
      } else if (targetSlot === "__stash__") {
        mutateCollection(arr => { arr.unshift({ id: stableId("item"), raw, importedRaw: raw, label: parsed.name }); });
        selection = { kind: "collection", index: 0 };
        openInspectorFocus();
      } else {
        store.dispatch({ type: COMMAND_TYPES.EQUIP_ITEM, slot: targetSlot, item: { id: stableId("item"), raw, importedRaw: raw, label: parsed.name } });
        selection = { kind: "slot", slot: targetSlot };
        openInspectorFocus();
      }
    }
  });

  const gemPicker = createGemPicker({
    gemsCatalog,
    assetResolver,
    tooltip,
    onPickGem: ({ mode, groupId, gem }) => {
      if (mode === "active") {
        const firstPart = gem.parts?.[0]?.label || null;
        store.dispatch({
          type: COMMAND_TYPES.CHANGE_SKILL,
          op: "upsert",
          setMain: true,
          group: {
            id: stableId("grp"),
            enabled: true,
            weaponSet: "active",
            activePartId: firstPart,
            activePartName: firstPart,
            activePartIndex: firstPart ? 1 : null,
            gems: [{ name: gem.name, level: Math.min(20, Math.max(1, store.getState().character.level ? 18 : 1)), quality: 0, enabled: true }]
          }
        });
      } else if (groupId) {
        store.dispatch({
          type: COMMAND_TYPES.CHANGE_SUPPORT_GEM,
          op: "add",
          groupId,
          gem: { name: gem.name, level: 18, quality: 0, enabled: true }
        });
      }
    }
  });

  const openInspectorFocus = () => {
    if (view === "tree") return;
    inspOpen = true;
    contextPane.showInspector();
    if (isNarrow()) workbench.classList.add("show-mobile-insp");
    renderAll();
  };

  const isSameSelection = (a, b) => {
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.kind === "slot") return a.slot === b.slot;
    if (a.kind === "collection") return a.index === b.index;
    if (a.kind === "metric") return a.key === b.key;
    if (a.kind === "gem") {
      return a.group?.id === b.group?.id &&
        (a.supportIndex ?? 0) === (b.supportIndex ?? 0) &&
        a.gem?.name === b.gem?.name;
    }
    if (a.kind === "warnings") return true;
    return false;
  };

  const toggleSelection = nextSel => {
    const isCurrentlyOpen = isNarrow()
      ? workbench.classList.contains("show-mobile-insp")
      : inspOpen;
    if (isCurrentlyOpen && isSameSelection(selection, nextSel)) {
      selection = null;
      inspOpen = false;
      workbench.classList.remove("show-mobile-insp");
      renderAll();
      return;
    }
    selection = nextSel;
    openInspectorFocus();
  };

  function switchView(nextView) {
    if (view === "tree" && nextView !== "tree") treeView.hideOverlays();
    view = nextView;
    workbench.classList.remove("show-mobile-insp","show-mobile-rail");
    if (view === "tree") {
      inspOpen = false;
      workbench.classList.remove("show-mobile-insp");
    } else if (view === "calc") {
      inspOpen = true;
    }
    renderAll();
    centerStage.scrollTop = 0;
  }

  // Shell & Views
  const header = createGlobalHeader({
    onSelectView: switchView,
    onImport: () => {
      switchView("compare");
      const panel = compareView.el.querySelector(".cmp-import");
      panel.open = true;
      panel.querySelector("textarea").focus();
    },
    onEditCharacter: () => modals.openCharacter(store.getState(), classesData),
    onSwitchWeaponSet: ws => store.dispatch({ type: COMMAND_TYPES.CHANGE_WEAPON_SET, weaponSet: ws }),
    onUndo: () => store.undo(),
    onRedo: () => store.redo(),
    onSave: flushSave,
    onShowWarnings: () => toggleSelection({ kind: "warnings" }),
    onToggleRail: () => {
      if (isMobile()) workbench.classList.toggle("show-mobile-rail");
      else { railOpen = !railOpen; renderAll(); }
    },
    onToggleInspector: () => {
      if (view === "tree") return;
      if (isNarrow()) workbench.classList.toggle("show-mobile-insp");
      else { inspOpen = !inspOpen; renderAll(); }
    }
  });

  const statsRail = createStatsRail({
    onInspectMetric: key => toggleSelection({ kind: "metric", key })
  });

  const treeView = createTreeView({
    graph: treeGraph,
    assetResolver,
    onAllocatePath: allocatePassivePath,
    onDeallocateNode: deallocatePassiveNode,
    onChangeNodeChoice: changePassiveNodeChoice,
    onResetTree: resetPassiveTree,
    onInspectNode: node => {
      selection = { kind: "passive", nodeId: node.id };
      openInspectorFocus();
    }
  });

  const compareView = createCompareView();
  const calcView = createCalcView({
    onInspectMetric: key => toggleSelection({ kind: "metric", key }),
    onSelectMainGroup: groupId => store.dispatch({ type: COMMAND_TYPES.CHANGE_SKILL, op: "selectMain", groupId }),
    onRecalc: runCalculation,
    onGoConfig: () => switchView("config")
  });

  const contextPane = createContextPane({
    onEquipFromCollection: (index, toSlot) => {
      store.dispatch({ type: COMMAND_TYPES.MOVE_ITEM, stashIndex: index, toSlot });
      selection = { kind: "slot", slot: toSlot };
      renderAll();
    },
    onUnequipSlot: slot => {
      store.dispatch({ type: COMMAND_TYPES.UNEQUIP_ITEM, slot, moveToStash: true });
      selection = { kind: "slot", slot };
      renderAll();
    },
    onEditItem: sel => {
      if (sel.kind === "slot") {
        const it = store.getState().equipment.slots[sel.slot];
        if (it) modals.openItem({ mode: "edit-slot", targetSlot: sel.slot, raw: it.raw });
      } else {
        const it = store.getState().equipment.stash[sel.index];
        if (it) modals.openItem({ mode: "edit-collection", index: sel.index, raw: it.raw });
      }
    },
    onDuplicateItem: idx => mutateCollection(arr => { const orig = arr[idx]; if (orig) arr.splice(idx + 1, 0, { ...orig, id: stableId("item") }); }),
    onDeleteItem: idx => { mutateCollection(arr => { arr.splice(idx, 1); }); selection = null; renderAll(); },
    onUndo: () => store.undo(),
    onRedo: () => store.redo(),
    onSaveNotes: notes => store.dispatch({ type: COMMAND_TYPES.SET_NOTES, notes }),
    onNavigateSource: nav => {
      if (!nav) return;
      if (nav.kind === "slot") {
        view = "items";
        selection = { kind: "slot", slot: nav.slot };
        openInspectorFocus();
      } else if (nav.kind === "passive") {
        view = "tree";
        selection = { kind: "passive", nodeId: nav.nodeId };
        renderAll();
        treeView.focusNodeById(nav.nodeId, 0.16);
      } else if (nav.kind === "skills") {
        switchView("skills");
      } else if (nav.kind === "config") {
        switchView("config");
      }
    },
    onFocusPassive: nodeId => {
      if (view !== "tree") { view = "tree"; renderAll(); }
      treeView.focusNodeById(nodeId, 0.16);
    },
    onTogglePassive: nodeId => {
      const st = store.getState();
      const activeSet = st.passives.activeSet === 2 ? 2 : 1;
      const s = new Set(st.passives.sets[String(activeSet)].nodes);
      if (s.has(nodeId)) {
        deallocatePassiveNode({ nodeId, mode: "global" });
      } else {
        const sp = treeGraph.findShortestPath(nodeId, s, st.character.className, st.character.ascendancy);
        if (sp.valid && sp.path.length) allocatePassivePath({ path: sp.path, mode: "global" });
      }
    },
    onChangePassiveChoice: changePassiveNodeChoice
  });

  const skillsView = createSkillsView({
    gemsCatalog,
    assetResolver,
    tooltip,
    onOpenGemPicker: opts => gemPicker.open(opts),
    onSelectMainGroup: groupId => store.dispatch({ type: COMMAND_TYPES.CHANGE_SKILL, op: "selectMain", groupId }),
    onUpdateGroup: group => store.dispatch({ type: COMMAND_TYPES.CHANGE_SKILL, op: "upsert", group }),
    onRemoveGroup: groupId => store.dispatch({ type: COMMAND_TYPES.CHANGE_SKILL, op: "remove", groupId }),
    onSetPart: (groupId, partName) => store.dispatch({ type: COMMAND_TYPES.CHANGE_SKILL, op: "setPart", groupId, partId: partName, partName }),
    onSetWeaponSet: (groupId, weaponSet) => store.dispatch({ type: COMMAND_TYPES.CHANGE_SKILL, op: "setWeaponSet", groupId, weaponSet }),
    onRemoveSupport: (groupId, index) => store.dispatch({ type: COMMAND_TYPES.CHANGE_SUPPORT_GEM, op: "remove", groupId, index }),
    onUpdateSupport: (groupId, index, gem) => store.dispatch({ type: COMMAND_TYPES.CHANGE_SUPPORT_GEM, op: "update", groupId, index, gem }),
    onInspectGem: info => toggleSelection({ kind: "gem", ...info })
  });

  const overviewView = createOverviewView({
    skillsView,
    onEditCharacter: () => modals.openCharacter(store.getState(), classesData),
    onGoItems: () => switchView("items"),
    onRecalc: runCalculation,
    onShowWarnings: () => toggleSelection({ kind: "warnings" }),
    onInspectMetric: key => toggleSelection({ kind: "metric", key }),
    onSelectSlot: slot => toggleSelection({ kind: "slot", slot }),
    onSwitchWeaponSet: ws => store.dispatch({ type: COMMAND_TYPES.CHANGE_WEAPON_SET, weaponSet: ws }),
    onEquipFromCollection: (idx, toSlot) => store.dispatch({ type: COMMAND_TYPES.MOVE_ITEM, stashIndex: idx, toSlot }),
    onMoveSlotToSlot: (from, to) => store.dispatch({ type: COMMAND_TYPES.MOVE_ITEM, fromSlot: from, toSlot: to }),
    onOpenPaste: opts => modals.openItem(opts),
    onOpenContext: openContext,
    tooltip
  });

  const itemsView = createItemsView({
    onSwitchWeaponSet: ws => store.dispatch({ type: COMMAND_TYPES.CHANGE_WEAPON_SET, weaponSet: ws }),
    onSelectSlot: slot => toggleSelection({ kind: "slot", slot }),
    onSelectCollectionItem: index => toggleSelection({ kind: "collection", index }),
    onEquipFromCollection: (idx, toSlot) => {
      store.dispatch({ type: COMMAND_TYPES.MOVE_ITEM, stashIndex: idx, toSlot });
      selection = { kind: "slot", slot: toSlot };
      openInspectorFocus();
    },
    onUnequipToCollection: slot => {
      store.dispatch({ type: COMMAND_TYPES.UNEQUIP_ITEM, slot, moveToStash: true });
    },
    onMoveSlotToSlot: (from, to) => store.dispatch({ type: COMMAND_TYPES.MOVE_ITEM, fromSlot: from, toSlot: to }),
    onOpenPaste: opts => modals.openItem(opts),
    onOpenContext: openContext,
    tooltip
  });

  const configView = createConfigView({
    onPatchConfig: patch => store.dispatch({ type: COMMAND_TYPES.CHANGE_COMBAT_CONFIG, patch }),
    onResetConfig: () => {
      const next = structuredClone(store.getState());
      next.config = {
        enemyLevel: null,
        enemyType: null,
        enemyResist: { fire: null, cold: null, lightning: null, chaos: null },
        enemyArmour: null,
        charges: { power: 0, frenzy: 0, endurance: 0 },
        conditions: {},
        notes: next.config?.notes || ""
      };
      store.dispatch({ type: COMMAND_TYPES.REPLACE_BUILD, build: next });
    },
    onApplyProfile: prof => {
      store.dispatch({
        type: COMMAND_TYPES.CHANGE_COMBAT_CONFIG,
        patch: { enemyType: prof.patch.enemyType ?? null }
      });
    }
  });

  const appShell = document.getElementById("app-shell");
  const workbench = document.createElement("div");
  workbench.className = "workbench";
  const centerStage = document.createElement("main");
  centerStage.className = "center-stage";
  workbench.append(statsRail.el, centerStage, contextPane.el);
  appShell.append(header.el, workbench);

  function renderPlanned(id) {
    const p = document.createElement("div");
    p.className = "planned-panel";
    const h = document.createElement("h2");
    h.textContent = PLANNED_LABELS[id] || id;
    const d1 = document.createElement("p");
    d1.textContent = t("plannedDesc");
    const badge = document.createElement("span");
    badge.className = "planned-badge";
    badge.textContent = t("plannedStep");
    p.append(h, d1, badge);
    centerStage.replaceChildren(p);
  }

  let mountedViewEl = null;
  function mountCenter(el) {
    if (mountedViewEl !== el) {
      centerStage.replaceChildren(el);
      mountedViewEl = el;
    }
    centerStage.style.overflow = el === treeView.el ? "hidden" : "";
  }

  function renderAll() {
    const build = store.getState();
    const history = store.getHistory();
    const warningCount = (pobResult?.unparsedItems?.reduce((acc, u) => acc + (u.lines?.length || 0), 0) || 0)
      + (pobResult?.supports?.filter(s => s.compatible === false).length || 0)
      + (pobResult?.configWarnings?.length || 0)
      + (calcV1?.diagnostics?.unsupportedNodeChoices?.length || 0);

    const ch = build.character;
    const portrait = portraits.portraits[(ch.ascendancy || ch.className).toLowerCase().replaceAll(" ","-")] || portraits.portraits[ch.className.toLowerCase()];
    const artwork = portraits.art[ch.className];
    appShell.style.setProperty("--class-art", artwork ? 'url("'+artwork+'")' : "none");
    appShell.style.setProperty("--portrait", portrait ? 'url("'+portrait+'")' : "none");
    workbench.classList.toggle("hide-rail", !railOpen);
    workbench.classList.toggle("hide-insp", view === "tree" || !inspOpen);
    workbench.classList.toggle("is-tree-view", view === "tree");
    if (view === "tree") workbench.classList.remove("show-mobile-insp");

    // Only render the exact starter response. Never expose it as a live engine result.
    const preview = starterState === build && !pobResult && engineState === "loading";
    const visibleResult = preview ? starter.result : pobResult;
    header.update({ build, view, undoCount: history.undoCount, redoCount: history.redoCount, saveState, engineState: preview ? "preview" : engineState, warningCount, railOpen, inspOpen });
    statsRail.update({ build, classesData, pobResult: visibleResult, prevPobResult, activeMetricKey: selection?.kind === "metric" ? selection.key : null });
    contextPane.update({ build, pobResult, calcV1, selection, history, assetResolver, treeGraph, isStale, engineState });

    const shared = {
      build,
      pobResult,
      calcV1,
      selection,
      assetResolver,
      treeGraph,
      classesData,
      listBuilds: () => repo.list().builds,
      activateBuild: next => {
        flushSave();
        if (saveState === "error") return "Could not save current build";
        if (!repo.save(next).ok) return "Could not save new build";
        selection = {kind:"metric",key:"skillDps"};
        const result = store.dispatch({type:COMMAND_TYPES.REPLACE_BUILD,build:next});
        if (result.changed) flushSave();
        return result.error;
      },
      equipCandidate: (slot,raw) => {
        const stashIndex = build.equipment.stash.findIndex(x => x.raw === raw && (!x.importedRaw || x.importedRaw === raw));
        const cmd = stashIndex >= 0
          ? {type:COMMAND_TYPES.MOVE_ITEM,stashIndex,toSlot:slot}
          : {type:COMMAND_TYPES.EQUIP_ITEM,slot,keepPrevious:true,item:{raw,importedRaw:raw,label:parseItemText(raw)?.name}};
        selection = {kind:"slot",slot};
        return store.dispatch(cmd);
      },
      engineState, engineError,
      isStale,
      getDragPayload: () => dragPayload,
      setDragPayload: p => { dragPayload = p; }
    };
    if (view === "overview") { overviewView.update(preview ? { ...shared, pobResult: visibleResult } : shared); mountCenter(overviewView.el); }
    else if (view === "skills") { skillsView.update(shared); mountCenter(skillsView.el); }
    else if (view === "library") { mountCenter(libraryView(shared, portraits, switchView)); }
    else if (view === "items") { itemsView.update(shared); mountCenter(itemsView.el); }
    else if (view === "tree") { mountCenter(treeView.el); treeView.update(shared); }
    else if (view === "calc") { calcView.update(shared); mountCenter(calcView.el); }
    else if (view === "config") { configView.update(shared); mountCenter(configView.el); }
    else if (view === 'compare') { compareView.update(shared); mountCenter(compareView.el); }
    else { mountedViewEl = null; centerStage.style.overflow = ""; renderPlanned(view); }
  }

  let activeBuildId = initialBuild.meta.id;
  store.subscribe(() => {
    engineError = "";
    if (activeBuildId !== store.getState().meta.id) {
      activeBuildId = store.getState().meta.id;
      pobResult = prevPobResult = calcV1 = null;
      selection = {kind:"metric",key:"skillDps"};
    }
    renderAll();
    scheduleSave();
    scheduleCalc();
  });

  // Keyboard shortcuts: Ctrl+S, Ctrl+Z, Ctrl+Shift+Z, Alt+1..8 workspace jumps
  document.addEventListener("keydown", e => {
    const mod = e.ctrlKey || e.metaKey;
    const tag = (document.activeElement?.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select";
    if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); flushSave(); }
    else if (mod && !typing && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); store.undo(); }
    else if (mod && !typing && ((e.key.toLowerCase() === "z" && e.shiftKey) || e.key.toLowerCase() === "y")) { e.preventDefault(); store.redo(); }
    else if (e.altKey && !mod && !typing && e.key >= "1" && e.key <= String(NAV_ORDER.length)) {
      const target = NAV_ORDER[Number(e.key) - 1];
      if (target) { e.preventDefault(); switchView(target); }
    }
  });
  document.addEventListener("wnp-lang", () => { renderAll(); tooltip.refresh(); });

  window.__wnp = {
    getState: () => store.getState(),
    getCalc: () => pobResult,
    getCalcV1: () => calcV1,
    getEngineState: () => engineState,
    getIsStale: () => isStale,
    getLastCalcMs: () => engine.getLastCalcMs(),
    getLastRequestId: () => lastRequestId,
    getLastRequestKey: () => lastRequestKey,
    getAssetMetrics: () => assetResolver.getMetrics(),
    getProviderStatus: () => assetResolver.getProviderStatus(),
    setAssetsOffline: flag => { assetResolver.setOffline(flag); renderAll(); },
    setView: v => switchView(v),
    setRailOpen: flag => { railOpen = Boolean(flag); renderAll(); },
    setInspOpen: flag => { inspOpen = Boolean(flag); renderAll(); },
    setItemsMode: m => { view = "items"; itemsView.setMode(m); renderAll(); },
    openGemPicker: opts => gemPicker.open(opts),
    inspectItem: idx => { selection = { kind: "collection", index: idx }; openInspectorFocus(); },
    inspectMetric: key => { selection = { kind: "metric", key }; openInspectorFocus(); },
    setInspectorLayer: (num, open) => contextPane.setLayerOpen(num, open),
    setCalcTab: tab => { view = "calc"; calcView.setTab(tab); renderAll(); },
    getTreeGraph: () => treeGraph,
    getTreeView: () => treeView,
    allocatePath: (path, mode = "global") => allocatePassivePath({ path, mode }),
    deallocateNode: (nodeId, mode = "global") => deallocatePassiveNode({ nodeId, mode }),
    changeNodeChoice: (nodeId, choice, mode = "global") => changePassiveNodeChoice({ nodeId, choice, mode }),
    undo: () => store.undo(),
    redo: () => store.redo(),
    setLang
  };

  renderAll();
  runCalculation();
}

bootstrap();
