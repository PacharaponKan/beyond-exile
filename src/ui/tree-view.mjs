// Native Path of Exile 2 Passive Skill Tree & Ascendancy Workspace
// Canvas-accelerated, viewport-culled, spatial-grid hit-tested, preserves Pan/Zoom across inspections.
// Supports Global / Weapon Set I / Weapon Set II allocation, Attribute Travel Choices, Search + Offscreen Arrows,
// Shortest Valid Path Preview, Keystone/Notable/Small/Ascendancy Native Frames, and Asset Provider artwork.

import {
  ATTR_CHOICE_MAP,
  NODE_WORLD_RADIUS,
  ASCENDANCY_POINT_LIMIT,
  WEAPON_SET_POINT_LIMIT
} from "../tree-graph.mjs";
import { t } from "../i18n.mjs";

export function createTreeView({
  graph,
  assetResolver,
  onAllocatePath,
  onDeallocateNode,
  onChangeNodeChoice,
  onResetTree,
  onInspectNode
}) {
  const root = document.createElement("section");
  root.className = "tree-workspace";
  root.setAttribute("aria-label", "Passive Skill Tree");

  // --- Toolbar ---
  const toolbar = document.createElement("div");
  toolbar.className = "tree-toolbar";

  const gLeft = document.createElement("div");
  gLeft.className = "tree-tb-group";

  const mainCounter = document.createElement("div");
  mainCounter.className = "tree-counter";
  mainCounter.id = "tree-main-counter";

  const ascCounter = document.createElement("div");
  ascCounter.className = "tree-counter";
  ascCounter.id = "tree-asc-counter";

  const modeSeg = document.createElement("div");
  modeSeg.className = "tree-mode-seg";
  modeSeg.setAttribute("role", "group");
  modeSeg.setAttribute("aria-label", "Passive Allocation Mode");

  let allocMode = "global"; // "global" | "1" | "2"
  const modeBtns = new Map();
  for (const m of [
    { id: "global", dot: "gold", label: () => t("treeModeGlobal") },
    { id: "1", dot: "ws1", label: () => t("treeModeSet1") },
    { id: "2", dot: "ws2", label: () => t("treeModeSet2") }
  ]) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tree-mode-btn";
    b.dataset.mode = m.id;
    b.id = `tree-mode-${m.id}`;
    b.innerHTML = `<span class="tree-mode-dot ${m.dot}"></span><span class="lbl"></span>`;
    b.onclick = () => {
      allocMode = m.id;
      updateToolbar();
      scheduleDraw();
    };
    modeBtns.set(m.id, { btn: b, def: m });
    modeSeg.append(b);
  }

  const btnStart = document.createElement("button");
  btnStart.type = "button";
  btnStart.className = "btn-iron compact";
  btnStart.id = "tree-btn-start";
  btnStart.onclick = () => focusClassStart();

  const btnAsc = document.createElement("button");
  btnAsc.type = "button";
  btnAsc.className = "btn-iron compact";
  btnAsc.id = "tree-btn-asc";
  btnAsc.onclick = () => focusAscendancy();

  const btnFit = document.createElement("button");
  btnFit.type = "button";
  btnFit.className = "btn-iron compact";
  btnFit.id = "tree-btn-fit";
  btnFit.onclick = () => fitMainTree();

  gLeft.append(mainCounter, ascCounter, modeSeg, btnStart, btnAsc, btnFit);

  const gRight = document.createElement("div");
  gRight.className = "tree-tb-group";

  const searchWrap = document.createElement("div");
  searchWrap.className = "tree-search-wrap";
  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.id = "tree-search-input";
  searchInput.className = "poe-input tree-search-input";
  const matchBadge = document.createElement("span");
  matchBadge.className = "tree-match-badge num";
  matchBadge.id = "tree-match-badge";
  const btnPrevMatch = document.createElement("button");
  btnPrevMatch.type = "button";
  btnPrevMatch.className = "btn-iron compact";
  btnPrevMatch.id = "tree-match-prev";
  btnPrevMatch.textContent = "◀";
  const btnNextMatch = document.createElement("button");
  btnNextMatch.type = "button";
  btnNextMatch.className = "btn-iron compact";
  btnNextMatch.id = "tree-match-next";
  btnNextMatch.textContent = "▶";
  searchWrap.append(searchInput, matchBadge, btnPrevMatch, btnNextMatch);

  const btnSummary = document.createElement("button");
  btnSummary.type = "button";
  btnSummary.className = "btn-iron compact";
  btnSummary.id = "tree-btn-summary";
  btnSummary.textContent = "Σ";

  const btnReset = document.createElement("button");
  btnReset.type = "button";
  btnReset.className = "btn-iron compact";
  btnReset.id = "tree-btn-reset";

  gRight.append(searchWrap, btnSummary, btnReset);
  toolbar.append(gLeft, gRight);

  // --- Stage & Canvas ---
  const stage = document.createElement("div");
  stage.className = "tree-stage";
  const canvas = document.createElement("canvas");
  canvas.className = "tree-canvas";
  canvas.id = "passive-tree-canvas";

  const offscreenLayer = document.createElement("div");
  offscreenLayer.className = "tree-offscreen-layer";

  const zoomHud = document.createElement("div");
  zoomHud.className = "tree-zoom-hud";
  const btnZoomOut = document.createElement("button");
  btnZoomOut.type = "button";
  btnZoomOut.className = "btn-iron compact";
  btnZoomOut.textContent = "−";
  const zoomPct = document.createElement("span");
  zoomPct.className = "zoom-pct";
  const btnZoomIn = document.createElement("button");
  btnZoomIn.type = "button";
  btnZoomIn.className = "btn-iron compact";
  btnZoomIn.textContent = "+";
  zoomHud.append(btnZoomOut, zoomPct, btnZoomIn);

  const driftPill = document.createElement("div");
  driftPill.className = "tree-drift-pill";
  driftPill.id = "tree-drift-pill";

  // Summary Drawer (Σ)
  const summaryDrawer = document.createElement("div");
  summaryDrawer.className = "tree-summary-drawer is-hidden";
  summaryDrawer.id = "tree-summary-drawer";
  const sumHead = document.createElement("div");
  sumHead.className = "tree-sum-head";
  const sumTitle = document.createElement("span");
  const sumClose = document.createElement("button");
  sumClose.type = "button";
  sumClose.className = "dlg-close";
  sumClose.textContent = "×";
  sumClose.onclick = () => {
    summaryOpen = false;
    summaryDrawer.classList.add("is-hidden");
    btnSummary.setAttribute("aria-pressed", "false");
  };
  sumHead.append(sumTitle, sumClose);
  const sumBody = document.createElement("div");
  sumBody.className = "tree-sum-body";
  summaryDrawer.append(sumHead, sumBody);

  // Attribute Choice Popover
  const attrPopover = document.createElement("div");
  attrPopover.className = "tree-attr-popover is-hidden";
  attrPopover.id = "tree-attr-popover";

  // Floating Native PoE2 Passive Tooltip (appended to document.body once)
  let nodeTooltip = document.getElementById("poe-tree-tooltip");
  if (!nodeTooltip) {
    nodeTooltip = document.createElement("div");
    nodeTooltip.id = "poe-tree-tooltip";
    nodeTooltip.className = "tree-node-tooltip is-hidden";
    nodeTooltip.setAttribute("role", "tooltip");
    document.body.append(nodeTooltip);
  }

  stage.append(canvas, offscreenLayer, zoomHud, driftPill, summaryDrawer, attrPopover);
  root.append(toolbar, stage);

  // --- Camera & Interaction State (NEVER reset by state updates or Inspector toggles) ---
  const camera = { x: 1274, y: 735, zoom: 0.085, initialized: false };
  const MIN_ZOOM = 0.022;
  const MAX_ZOOM = 0.45;
  let lastBuild = null;
  let lastClassification = null;
  let hoveredNode = null;
  let hoverPreview = null; // { mode: 'add'|'remove'|'invalid', path?: [], removed?: [], reason?: string }
  let selectedNodeId = null;
  let attrPopoverNodeId = null;
  let summaryOpen = false;
  let searchQuery = "";
  let searchMatches = [];
  let searchMatchSet = new Set();
  let searchIdx = -1;

  let dragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let camStartX = 0;
  let camStartY = 0;
  let lastPointerClient = { x: 0, y: 0 };

  let rafId = null;
  let lastRenderMs = 0;
  let viewWidth = 800;
  let viewHeight = 600;
  const ctx2d = canvas.getContext("2d");

  function worldToScreen(wx, wy) {
    return {
      x: (wx - camera.x) * camera.zoom + viewWidth / 2,
      y: (wy - camera.y) * camera.zoom + viewHeight / 2
    };
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - viewWidth / 2) / camera.zoom + camera.x,
      y: (sy - viewHeight / 2) / camera.zoom + camera.y
    };
  }

  function targetSetForMode() {
    if (allocMode === "1") return 1;
    if (allocMode === "2") return 2;
    return lastBuild?.passives?.activeSet === 2 ? 2 : 1;
  }

  function allocatedSetForMode() {
    if (!lastClassification) return new Set();
    if (allocMode === "1") return lastClassification.set1;
    if (allocMode === "2") return lastClassification.set2;
    // In Global mode, show active set for connectivity; clicking allocates to BOTH sets
    return lastClassification.activeSet === 2 ? lastClassification.set2 : lastClassification.set1;
  }

  function resizeCanvas() {
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    viewWidth = rect.width;
    viewHeight = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(viewWidth * dpr);
    const ph = Math.round(viewHeight * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    scheduleDraw();
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(stage);

  function scheduleDraw() {
    if (rafId != null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      draw();
    });
  }

  function focusWorld(wx, wy, zoom = null) {
    camera.x = wx;
    camera.y = wy;
    if (zoom != null) camera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
    camera.initialized = true;
    hideAttrPopover();
    scheduleDraw();
  }

  function focusClassStart() {
    const className = lastBuild?.character?.className || "Ranger";
    const startIds = graph.getClassStartIds(className);
    const startNode = startIds.length ? graph.byId.get(startIds[0]) : null;
    if (startNode) focusWorld(startNode.x, startNode.y, 0.11);
    else focusWorld(0, 0, 0.06);
  }

  function focusAscendancy() {
    const asc = lastBuild?.character?.ascendancy;
    const med = asc ? graph.ascMedallions.get(asc) : null;
    if (med) {
      const z = Math.min(0.24, Math.min(viewWidth, viewHeight) / (med.radius * 2.5));
      focusWorld(med.cx, med.cy, Math.max(0.08, z));
    } else {
      focusClassStart();
    }
  }

  function fitMainTree() {
    const z = Math.min(viewWidth / 24500, viewHeight / 23500);
    focusWorld(0, 0, Math.max(MIN_ZOOM, Math.min(0.08, z)));
  }

  function focusNodeById(nodeId, zoom = 0.16) {
    const n = graph.byId.get(nodeId);
    if (!n) return false;
    selectedNodeId = n.id;
    focusWorld(n.x, n.y, zoom);
    return true;
  }

  function zoomBy(factor, anchorX = viewWidth / 2, anchorY = viewHeight / 2) {
    const before = screenToWorld(anchorX, anchorY);
    camera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.zoom * factor));
    const after = screenToWorld(anchorX, anchorY);
    camera.x += before.x - after.x;
    camera.y += before.y - after.y;
    hideAttrPopover();
    scheduleDraw();
  }

  btnZoomIn.onclick = () => zoomBy(1.25);
  btnZoomOut.onclick = () => zoomBy(0.8);

  btnSummary.onclick = () => {
    summaryOpen = !summaryOpen;
    summaryDrawer.classList.toggle("is-hidden", !summaryOpen);
    btnSummary.setAttribute("aria-pressed", String(summaryOpen));
    if (summaryOpen) renderSummaryDrawer();
  };

  btnReset.onclick = () => {
    hideAttrPopover();
    onResetTree?.(allocMode);
  };

  // --- Search ---
  function runSearch(q) {
    searchQuery = q;
    searchMatches = graph.searchNodes(q, { activeAscendancy: lastBuild?.character?.ascendancy || null });
    searchMatchSet = new Set(searchMatches.map(n => n.id));
    searchIdx = searchMatches.length ? 0 : -1;
    updateSearchUi();
    scheduleDraw();
  }

  function jumpToSearchMatch(idx) {
    if (!searchMatches.length) return;
    searchIdx = ((idx % searchMatches.length) + searchMatches.length) % searchMatches.length;
    const target = searchMatches[searchIdx];
    selectedNodeId = target.id;
    focusWorld(target.x, target.y, Math.max(camera.zoom, 0.12));
    updateSearchUi();
  }

  function updateSearchUi() {
    if (!searchQuery.trim()) {
      matchBadge.textContent = "";
      btnPrevMatch.disabled = true;
      btnNextMatch.disabled = true;
      return;
    }
    matchBadge.textContent = searchMatches.length ? `${searchIdx + 1}/${searchMatches.length}` : "0";
    btnPrevMatch.disabled = !searchMatches.length;
    btnNextMatch.disabled = !searchMatches.length;
  }

  searchInput.addEventListener("input", () => runSearch(searchInput.value));
  searchInput.addEventListener("keydown", e => {
    if (e.key === "Enter" && searchMatches.length) {
      e.preventDefault();
      jumpToSearchMatch(e.shiftKey ? searchIdx - 1 : searchIdx + 1);
    }
  });
  btnPrevMatch.onclick = () => jumpToSearchMatch(searchIdx - 1);
  btnNextMatch.onclick = () => jumpToSearchMatch(searchIdx + 1);

  // --- Hover & Tooltip ---
  function computeHoverPreview(node) {
    if (!node || !lastBuild) return null;
    const ch = lastBuild.character;
    const allocSet = allocatedSetForMode();
    if (graph.isRootNode(node.id, ch.className, ch.ascendancy)) {
      return { mode: "root" };
    }
    if (allocSet.has(node.id)) {
      const pr = graph.previewDeallocate(node.id, allocSet, ch.className, ch.ascendancy);
      return { mode: "remove", removed: pr.removed, count: pr.count };
    }
    const sp = graph.findShortestPath(node.id, allocSet, ch.className, ch.ascendancy);
    if (!sp.valid) {
      return { mode: "invalid", reason: sp.reason, requiredAsc: sp.requiredAsc };
    }
    return { mode: "add", path: sp.path, cost: sp.cost, isAsc: sp.isAsc };
  }

  function showNodeTooltip(node, clientX, clientY) {
    if (!node) {
      nodeTooltip.classList.add("is-hidden");
      return;
    }
    const kindCls = node.asc
      ? "kind-asc"
      : node.kind === "keystone"
        ? "kind-keystone"
        : node.kind === "notable"
          ? "kind-notable"
          : "kind-small";
    nodeTooltip.className = `tree-node-tooltip ${kindCls}`;
    nodeTooltip.replaceChildren();

    const head = document.createElement("div");
    head.className = "tnt-head";
    const nm = document.createElement("div");
    nm.className = "tnt-name";
    nm.textContent = node.name || `Node ${node.id}`;
    const sub = document.createElement("div");
    sub.className = "tnt-sub";
    const kindLabel = node.kind === "keystone" ? "Keystone Passive"
      : node.kind === "notable" ? "Notable Passive"
      : node.kind === "jewel" ? "Jewel Socket"
      : node.kind === "attribute" ? "Attribute Travel Node"
      : node.kind === "classStart" ? "Class Starting Location"
      : node.kind === "ascStart" ? "Ascendancy Origin"
      : "Passive Skill";
    sub.textContent = node.asc ? `${node.asc} · ${kindLabel}` : kindLabel;
    head.append(nm, sub);

    const body = document.createElement("div");
    body.className = "tnt-body";

    // Resolve Attribute Choice display if allocated
    const setKey = String(targetSetForMode());
    const chosenAttr = lastBuild?.passives?.sets?.[setKey]?.choices?.[String(node.id)];
    if (node.isAttr) {
      const info = ATTR_CHOICE_MAP[chosenAttr || lastBuild?.passives?.defaultTravelAttr || 1];
      const st = document.createElement("div");
      st.className = "tnt-stat";
      st.textContent = chosenAttr ? `${info.label} (Selected)` : "+5 to any Attribute (STR / DEX / INT)";
      body.append(st);
    } else if (node.stats?.length) {
      for (const line of node.stats) {
        const st = document.createElement("div");
        st.className = "tnt-stat";
        st.textContent = line;
        body.append(st);
      }
    } else {
      const st = document.createElement("div");
      st.className = "tnt-stat";
      st.style.color = "var(--txt-dim)";
      st.textContent = node.kind === "classStart" ? "Starting root for this character class." : "Origin node.";
      body.append(st);
    }

    if (node.unsupportedVariant) {
      const w = document.createElement("div");
      w.className = "tnt-warn";
      w.textContent = "⚠ Unsupported Non-Attribute Variant: PoB2 bridge currently tracks attribute travel switches only; this choice node is surfaced in Diagnostics.";
      body.append(w);
    }

    const meta = document.createElement("div");
    meta.className = "tnt-meta";
    const idSpan = document.createElement("span");
    idSpan.textContent = `#${node.id}`;
    const costSpan = document.createElement("span");
    if (hoverPreview?.mode === "add") {
      costSpan.className = "cost-add";
      const modeLbl = allocMode === "global" ? "Global" : `Set ${allocMode}`;
      costSpan.textContent = `+${hoverPreview.cost} pt${hoverPreview.cost > 1 ? "s" : ""} (${modeLbl})`;
    } else if (hoverPreview?.mode === "remove") {
      costSpan.className = "cost-rem";
      costSpan.textContent = `−${hoverPreview.count} pt${hoverPreview.count > 1 ? "s" : ""} refund`;
    } else if (hoverPreview?.mode === "invalid") {
      costSpan.className = "cost-err";
      costSpan.textContent = hoverPreview.reason === "wrong_ascendancy"
        ? `Requires ${hoverPreview.requiredAsc}`
        : "Unreachable";
    } else {
      costSpan.textContent = "Root";
    }
    meta.append(idSpan, costSpan);
    body.append(meta);

    const hint = document.createElement("div");
    hint.className = "tnt-hint";
    hint.textContent = node.isAttr
      ? "Click: Allocate/Refund · Click Allocated: Pick STR/DEX/INT · Right-Click: Inspect"
      : "Click: Allocate / Refund · Shift+Click or Right-Click: Inspect";
    body.append(hint);

    nodeTooltip.append(head, body);

    // Clamp position so tooltip never clips off viewport or covers right inspector unnecessarily
    const tw = 310;
    const th = nodeTooltip.offsetHeight || 160;
    let left = clientX + 18;
    let top = clientY - 12;
    if (left + tw > window.innerWidth - 14) left = Math.max(12, clientX - tw - 18);
    if (top + th > window.innerHeight - 14) top = Math.max(12, window.innerHeight - th - 14);
    if (top < 12) top = 12;
    nodeTooltip.style.left = `${left}px`;
    nodeTooltip.style.top = `${top}px`;
  }

  function hideNodeTooltip() {
    nodeTooltip.classList.add("is-hidden");
  }

  function showAttrPopover(node) {
    attrPopoverNodeId = node.id;
    const setKey = String(targetSetForMode());
    const current = lastBuild?.passives?.sets?.[setKey]?.choices?.[String(node.id)] || lastBuild?.passives?.defaultTravelAttr || 1;
    attrPopover.replaceChildren();
    for (const [choiceNum, info] of Object.entries(ATTR_CHOICE_MAP)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `tree-attr-opt ${info.key}`;
      b.textContent = `+5 ${info.short}`;
      b.setAttribute("aria-pressed", String(Number(choiceNum) === Number(current)));
      b.onclick = e => {
        e.stopPropagation();
        onChangeNodeChoice?.({ nodeId: node.id, choice: Number(choiceNum), mode: allocMode });
        hideAttrPopover();
      };
      attrPopover.append(b);
    }
    const pos = worldToScreen(node.x, node.y);
    attrPopover.classList.remove("is-hidden");
    const pw = attrPopover.offsetWidth || 180;
    attrPopover.style.left = `${Math.max(8, Math.min(viewWidth - pw - 8, pos.x - pw / 2))}px`;
    attrPopover.style.top = `${Math.max(8, pos.y - 54)}px`;
  }

  function hideAttrPopover() {
    attrPopoverNodeId = null;
    attrPopover.classList.add("is-hidden");
  }

  // --- Pointer Events ---
  canvas.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    dragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    camStartX = camera.x;
    camStartY = camera.y;
    stage.classList.add("is-dragging");
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", e => {
    lastPointerClient = { x: e.clientX, y: e.clientY };
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (dragging) {
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 4) {
        dragMoved = true;
        hideNodeTooltip();
        hideAttrPopover();
      }
      camera.x = camStartX - dx / camera.zoom;
      camera.y = camStartY - dy / camera.zoom;
      scheduleDraw();
      return;
    }

    const w = screenToWorld(sx, sy);
    const hit = graph.hitTest(w.x, w.y, camera.zoom);
    if (hit !== hoveredNode) {
      hoveredNode = hit;
      hoverPreview = computeHoverPreview(hit);
      stage.classList.toggle("is-hover-node", Boolean(hit));
      scheduleDraw();
    }
    if (hit) showNodeTooltip(hit, e.clientX, e.clientY);
    else hideNodeTooltip();
  });

  canvas.addEventListener("pointerup", e => {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("is-dragging");
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (dragMoved) return;

    const rect = canvas.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const hit = graph.hitTest(w.x, w.y, camera.zoom);
    if (!hit) {
      hideAttrPopover();
      return;
    }

    selectedNodeId = hit.id;
    if (e.shiftKey) {
      onInspectNode?.(hit);
      scheduleDraw();
      return;
    }

    const allocSet = allocatedSetForMode();
    if (allocSet.has(hit.id)) {
      if (hit.isAttr && !e.altKey) {
        // Clicking an allocated attribute node opens inline STR/DEX/INT picker; Alt+Click refunds
        if (attrPopoverNodeId === hit.id) {
          hideAttrPopover();
          onDeallocateNode?.({ nodeId: hit.id, mode: allocMode });
        } else {
          showAttrPopover(hit);
        }
        scheduleDraw();
        return;
      }
      hideAttrPopover();
      onDeallocateNode?.({ nodeId: hit.id, mode: allocMode });
    } else {
      hideAttrPopover();
      const preview = computeHoverPreview(hit);
      if (preview?.mode === "add" && preview.path?.length) {
        onAllocatePath?.({ path: preview.path, mode: allocMode });
      } else {
        onInspectNode?.(hit);
      }
    }
    scheduleDraw();
  });

  canvas.addEventListener("pointerleave", () => {
    if (!dragging) {
      hoveredNode = null;
      hoverPreview = null;
      stage.classList.remove("is-hover-node");
      hideNodeTooltip();
      scheduleDraw();
    }
  });

  canvas.addEventListener("contextmenu", e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const hit = graph.hitTest(w.x, w.y, camera.zoom);
    if (hit) {
      selectedNodeId = hit.id;
      onInspectNode?.(hit);
      scheduleDraw();
    }
  });

  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.16 : 0.86;
    zoomBy(factor, e.clientX - rect.left, e.clientY - rect.top);
  }, { passive: false });

  // --- Canvas Drawing (Viewport-culled & Native PoE2 Frames) ---
  function draw() {
    const t0 = performance.now();
    const w = viewWidth;
    const h = viewHeight;
    const zoom = camera.zoom;
    zoomPct.textContent = `${Math.round(zoom * 1000)}%`;

    // 1. Deep Obsidian-Cosmic Backdrop
    const bgGrad = ctx2d.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, Math.max(w, h) * 0.78);
    bgGrad.addColorStop(0, "#121318");
    bgGrad.addColorStop(0.55, "#0b0b0e");
    bgGrad.addColorStop(1, "#060608");
    ctx2d.fillStyle = bgGrad;
    ctx2d.fillRect(0, 0, w, h);

    ctx2d.save();
    ctx2d.translate(w / 2, h / 2);
    ctx2d.scale(zoom, zoom);
    ctx2d.translate(-camera.x, -camera.y);

    const pad = 260 / Math.max(zoom, 0.02);
    const vMinX = camera.x - (w / 2) / zoom - pad;
    const vMaxX = camera.x + (w / 2) / zoom + pad;
    const vMinY = camera.y - (h / 2) / zoom - pad;
    const vMaxY = camera.y + (h / 2) / zoom + pad;

    // 2. Subtle Ancient Compass Rings around Tree Origin
    ctx2d.save();
    ctx2d.strokeStyle = "rgba(154, 126, 78, 0.08)";
    ctx2d.lineWidth = Math.max(12, 1.2 / zoom);
    for (const r of [1400, 4200, 7400, 10800]) {
      ctx2d.beginPath();
      ctx2d.arc(0, 0, r, 0, Math.PI * 2);
      ctx2d.stroke();
    }
    ctx2d.restore();

    const activeAsc = lastBuild?.character?.ascendancy || "";
    const activeClass = lastBuild?.character?.className || "Ranger";
    const classStartSet = new Set(graph.getClassStartIds(activeClass));
    const ascStartId = graph.getAscendancyStartId(activeAsc);

    // 3. Engraved Ascendancy Medallions
    for (const med of graph.ascMedallions.values()) {
      if (med.cx + med.radius < vMinX || med.cx - med.radius > vMaxX || med.cy + med.radius < vMinY || med.cy - med.radius > vMaxY) {
        continue;
      }
      const isActive = med.name === activeAsc;
      ctx2d.save();
      const mGrad = ctx2d.createRadialGradient(med.cx, med.cy, med.radius * 0.1, med.cx, med.cy, med.radius);
      if (isActive) {
        mGrad.addColorStop(0, "rgba(42, 34, 24, 0.85)");
        mGrad.addColorStop(0.7, "rgba(22, 19, 15, 0.78)");
        mGrad.addColorStop(1, "rgba(10, 9, 8, 0.45)");
      } else {
        mGrad.addColorStop(0, "rgba(22, 21, 20, 0.55)");
        mGrad.addColorStop(1, "rgba(10, 10, 11, 0.25)");
      }
      ctx2d.fillStyle = mGrad;
      ctx2d.beginPath();
      ctx2d.arc(med.cx, med.cy, med.radius, 0, Math.PI * 2);
      ctx2d.fill();

      // Double engraved bronze/gold rim
      ctx2d.strokeStyle = isActive ? "#cfa04d" : "rgba(128, 106, 74, 0.32)";
      ctx2d.lineWidth = Math.max(18, (isActive ? 2.5 : 1.2) / zoom);
      ctx2d.beginPath();
      ctx2d.arc(med.cx, med.cy, med.radius, 0, Math.PI * 2);
      ctx2d.stroke();

      ctx2d.strokeStyle = isActive ? "rgba(232, 194, 118, 0.45)" : "rgba(128, 106, 74, 0.16)";
      ctx2d.lineWidth = Math.max(8, 1 / zoom);
      ctx2d.beginPath();
      ctx2d.arc(med.cx, med.cy, med.radius - 46, 0, Math.PI * 2);
      ctx2d.stroke();

      // Ascendancy Crest Title
      if (zoom >= 0.03) {
        ctx2d.font = `700 ${Math.round(Math.max(110, 14 / zoom))}px Cinzel, Georgia, serif`;
        ctx2d.textAlign = "center";
        ctx2d.fillStyle = isActive ? "#ebd093" : "rgba(176, 158, 130, 0.45)";
        ctx2d.fillText(med.name.toUpperCase(), med.cx, med.cy - med.radius - 60);
      }
      ctx2d.restore();
    }

    const cls = lastClassification || {
      global: new Set(),
      set1Only: new Set(),
      set2Only: new Set(),
      set1: new Set(),
      set2: new Set()
    };

    const isAllocInGlobal = id => cls.global.has(id) || classStartSet.has(id) || id === ascStartId;
    const isAllocInS1 = id => cls.set1.has(id) || classStartSet.has(id) || id === ascStartId;
    const isAllocInS2 = id => cls.set2.has(id) || classStartSet.has(id) || id === ascStartId;

    const previewAddSet = new Set(hoverPreview?.mode === "add" ? hoverPreview.path : []);
    const previewRemSet = new Set(hoverPreview?.mode === "remove" ? hoverPreview.removed : []);

    // 4. Viewport-culled Edges (batched by color state for crisp 60fps performance)
    const baseLineW = Math.max(12, 1.4 / zoom);
    const allocLineW = Math.max(22, 2.8 / zoom);

    // 4a. Unallocated edges
    ctx2d.lineCap = "round";
    ctx2d.beginPath();
    for (const e of graph.drawEdges) {
      if (e.maxX < vMinX || e.minX > vMaxX || e.maxY < vMinY || e.minY > vMaxY) continue;
      if (e.asc && e.asc !== activeAsc) continue;
      if ((isAllocInS1(e.a) && isAllocInS1(e.b)) || (isAllocInS2(e.a) && isAllocInS2(e.b))) continue;
      ctx2d.moveTo(e.na.x, e.na.y);
      ctx2d.lineTo(e.nb.x, e.nb.y);
    }
    ctx2d.strokeStyle = "rgba(128, 111, 86, 0.42)";
    ctx2d.lineWidth = baseLineW;
    ctx2d.stroke();

    // Dim inactive ascendancy edges
    ctx2d.beginPath();
    for (const e of graph.drawEdges) {
      if (!e.asc || e.asc === activeAsc) continue;
      if (e.maxX < vMinX || e.minX > vMaxX || e.maxY < vMinY || e.minY > vMaxY) continue;
      ctx2d.moveTo(e.na.x, e.na.y);
      ctx2d.lineTo(e.nb.x, e.nb.y);
    }
    ctx2d.strokeStyle = "rgba(96, 86, 72, 0.2)";
    ctx2d.lineWidth = baseLineW * 0.85;
    ctx2d.stroke();

    // 4b. Allocated edges (Global = Gold, Set I only = Crimson, Set II only = Emerald)
    const drawEdgeBatch = (edgesList, color, width, glowColor = null) => {
      if (!edgesList.length) return;
      if (glowColor) {
        ctx2d.beginPath();
        for (const e of edgesList) { ctx2d.moveTo(e.na.x, e.na.y); ctx2d.lineTo(e.nb.x, e.nb.y); }
        ctx2d.strokeStyle = glowColor;
        ctx2d.lineWidth = width * 2.1;
        ctx2d.stroke();
      }
      ctx2d.beginPath();
      for (const e of edgesList) { ctx2d.moveTo(e.na.x, e.na.y); ctx2d.lineTo(e.nb.x, e.nb.y); }
      ctx2d.strokeStyle = color;
      ctx2d.lineWidth = width;
      ctx2d.stroke();
    };

    const goldEdges = [], ws1Edges = [], ws2Edges = [], previewEdges = [], pruneEdges = [];
    const curAlloc = allocatedSetForMode();
    for (const e of graph.drawEdges) {
      if (e.maxX < vMinX || e.minX > vMaxX || e.maxY < vMinY || e.minY > vMaxY) continue;
      const gBoth = isAllocInGlobal(e.a) && isAllocInGlobal(e.b);
      const s1Both = isAllocInS1(e.a) && isAllocInS1(e.b);
      const s2Both = isAllocInS2(e.a) && isAllocInS2(e.b);
      if (gBoth) goldEdges.push(e);
      else if (s1Both && !s2Both) ws1Edges.push(e);
      else if (s2Both && !s1Both) ws2Edges.push(e);

      if (previewAddSet.size) {
        const aIn = previewAddSet.has(e.a) || curAlloc.has(e.a) || classStartSet.has(e.a) || e.a === ascStartId;
        const bIn = previewAddSet.has(e.b) || curAlloc.has(e.b) || classStartSet.has(e.b) || e.b === ascStartId;
        if (aIn && bIn && (previewAddSet.has(e.a) || previewAddSet.has(e.b))) {
          previewEdges.push(e);
        }
      }
      if (previewRemSet.size && (previewRemSet.has(e.a) || previewRemSet.has(e.b)) && (curAlloc.has(e.a) || classStartSet.has(e.a) || e.a === ascStartId) && (curAlloc.has(e.b) || classStartSet.has(e.b) || e.b === ascStartId)) {
        pruneEdges.push(e);
      }
    }

    drawEdgeBatch(goldEdges, "#e2b65d", allocLineW, "rgba(226, 182, 93, 0.28)");
    drawEdgeBatch(ws1Edges, "#dc4f47", allocLineW, "rgba(220, 79, 71, 0.28)");
    drawEdgeBatch(ws2Edges, "#42bf80", allocLineW, "rgba(66, 191, 128, 0.28)");

    if (previewEdges.length) {
      ctx2d.save();
      ctx2d.setLineDash([Math.max(32, 6 / zoom), Math.max(22, 4 / zoom)]);
      drawEdgeBatch(previewEdges, "#fae29f", allocLineW * 1.15);
      ctx2d.restore();
    }
    if (pruneEdges.length) {
      ctx2d.save();
      ctx2d.setLineDash([Math.max(28, 5 / zoom), Math.max(20, 4 / zoom)]);
      drawEdgeBatch(pruneEdges, "#f06960", allocLineW * 1.15);
      ctx2d.restore();
    }

    // 5. Viewport-culled Nodes via O(1) Spatial Grid
    const visibleNodes = graph.queryViewport(vMinX, vMinY, vMaxX, vMaxY);
    const activeSetKey = String(targetSetForMode());
    const choicesMap = lastBuild?.passives?.sets?.[activeSetKey]?.choices || {};
    const defaultAttr = lastBuild?.passives?.defaultTravelAttr || 1;
    const drawArt = zoom >= 0.045;

    for (const n of visibleNodes) {
      const inactiveAsc = Boolean(n.asc && n.asc !== activeAsc);
      const r = NODE_WORLD_RADIUS[n.kind] || 42;
      const isGlobal = cls.global.has(n.id);
      const isWs1 = cls.set1Only.has(n.id);
      const isWs2 = cls.set2Only.has(n.id);
      const isRoot = classStartSet.has(n.id) || n.id === ascStartId;
      const isAlloc = isGlobal || isWs1 || isWs2 || isRoot;
      const isSearchHit = searchMatchSet.has(n.id);
      const isPreviewAdd = previewAddSet.has(n.id);
      const isPreviewRem = previewRemSet.has(n.id);
      const isHover = hoveredNode?.id === n.id;
      const isSel = selectedNodeId === n.id;

      ctx2d.save();
      if (inactiveAsc && !isSearchHit) ctx2d.globalAlpha = 0.34;

      // Search Match Beacon Halo (visible even at extreme zoom-out!)
      if (isSearchHit) {
        const sr = Math.max(r * 1.65, 16 / zoom);
        ctx2d.beginPath();
        ctx2d.arc(n.x, n.y, sr, 0, Math.PI * 2);
        ctx2d.fillStyle = "rgba(242, 198, 92, 0.24)";
        ctx2d.fill();
        ctx2d.strokeStyle = "#f5d06e";
        ctx2d.lineWidth = Math.max(14, 2.2 / zoom);
        ctx2d.stroke();
      }

      // Allocated warm aura
      if (isAlloc && (n.kind === "keystone" || n.kind === "notable" || isRoot)) {
        ctx2d.beginPath();
        ctx2d.arc(n.x, n.y, r * 1.35, 0, Math.PI * 2);
        ctx2d.fillStyle = isWs1 ? "rgba(220, 79, 71, 0.22)" : isWs2 ? "rgba(66, 191, 128, 0.22)" : "rgba(226, 182, 93, 0.22)";
        ctx2d.fill();
      }

      // Inner Socket Fill
      let fill = "#151311";
      if (n.isAttr) {
        const ch = choicesMap[String(n.id)] || (isAlloc ? defaultAttr : null);
        fill = ch === 1 ? "#361816" : ch === 2 ? "#152d1c" : ch === 3 ? "#15253a" : "#1c1916";
      } else if (isRoot) {
        fill = "#2d2315";
      } else if (n.kind === "keystone") {
        fill = isAlloc ? "#352613" : "#191512";
      } else if (n.kind === "notable") {
        fill = isAlloc ? "#2d2214" : "#171412";
      }

      ctx2d.beginPath();
      if (n.kind === "jewel") {
        ctx2d.moveTo(n.x, n.y - r);
        ctx2d.lineTo(n.x + r, n.y);
        ctx2d.lineTo(n.x, n.y + r);
        ctx2d.lineTo(n.x - r, n.y);
        ctx2d.closePath();
      } else {
        ctx2d.arc(n.x, n.y, r, 0, Math.PI * 2);
      }
      ctx2d.fillStyle = fill;
      ctx2d.fill();

      // Optional Passive Node Artwork (via Asset Provider — zero hardcoded URLs, full Canvas fallback!)
      let drewImg = false;
      if (drawArt && n.icon && n.kind !== "attribute" && n.kind !== "jewel" && assetResolver) {
        const img = assetResolver.getCanvasImage({ type: "passive", nodeId: n.id, icon: n.icon }, scheduleDraw);
        if (img) {
          ctx2d.save();
          ctx2d.beginPath();
          ctx2d.arc(n.x, n.y, r * 0.84, 0, Math.PI * 2);
          ctx2d.clip();
          if (!isAlloc) ctx2d.globalAlpha *= 0.62;
          ctx2d.drawImage(img, n.x - r * 0.86, n.y - r * 0.86, r * 1.72, r * 1.72);
          ctx2d.restore();
          drewImg = true;
        }
      }

      // Native Original Canvas Emblem when offline or zoomed out or attribute/jewel
      if (!drewImg) {
        if (n.isAttr && zoom >= 0.05) {
          const ch = choicesMap[String(n.id)] || (isAlloc ? defaultAttr : null);
          const info = ch ? ATTR_CHOICE_MAP[ch] : null;
          ctx2d.font = `700 ${Math.round(r * 0.92)}px Cinzel, serif`;
          ctx2d.textAlign = "center";
          ctx2d.textBaseline = "middle";
          ctx2d.fillStyle = info ? info.color : "#b5a07a";
          ctx2d.fillText(info ? info.short[0] : "+", n.x, n.y + 2);
        } else if (n.kind === "keystone") {
          // Diamond relic crest
          const dr = r * 0.48;
          ctx2d.beginPath();
          ctx2d.moveTo(n.x, n.y - dr);
          ctx2d.lineTo(n.x + dr, n.y);
          ctx2d.lineTo(n.x, n.y + dr);
          ctx2d.lineTo(n.x - dr, n.y);
          ctx2d.closePath();
          ctx2d.strokeStyle = isAlloc ? "#f3d48a" : "#8b724b";
          ctx2d.lineWidth = Math.max(8, 1.4 / zoom);
          ctx2d.stroke();
        } else if (n.kind === "notable") {
          ctx2d.beginPath();
          ctx2d.arc(n.x, n.y, r * 0.36, 0, Math.PI * 2);
          ctx2d.fillStyle = isAlloc ? "#e0b45c" : "#6e5c42";
          ctx2d.fill();
        }
      }

      // Frame Stroke Color (Global Gold / Set I Red / Set II Green / Preview / Unallocated Bronze)
      let frameColor = n.kind === "keystone" ? "#a68248" : n.kind === "notable" ? "#8c6f42" : "#5e503c";
      if (isGlobal || isRoot) frameColor = "#ecc064";
      else if (isWs1) frameColor = "#e0524a";
      else if (isWs2) frameColor = "#47c786";
      else if (isPreviewAdd) frameColor = "#fae29f";
      if (isPreviewRem) frameColor = "#f06960";
      if (isHover || isSel) frameColor = "#fff1c9";

      const fw = n.kind === "keystone" ? Math.max(14, 2.8 / zoom)
        : n.kind === "notable" ? Math.max(10, 2.1 / zoom)
        : Math.max(7, 1.5 / zoom);

      ctx2d.beginPath();
      if (n.kind === "jewel") {
        ctx2d.moveTo(n.x, n.y - r);
        ctx2d.lineTo(n.x + r, n.y);
        ctx2d.lineTo(n.x, n.y + r);
        ctx2d.lineTo(n.x - r, n.y);
        ctx2d.closePath();
      } else {
        ctx2d.arc(n.x, n.y, r, 0, Math.PI * 2);
      }
      ctx2d.strokeStyle = frameColor;
      ctx2d.lineWidth = fw;
      ctx2d.stroke();

      // Secondary Ornate Ring for Keystones & Notables
      if (n.kind === "keystone") {
        ctx2d.beginPath();
        ctx2d.arc(n.x, n.y, r + 22, 0, Math.PI * 2);
        ctx2d.strokeStyle = isAlloc ? "rgba(236, 192, 100, 0.78)" : "rgba(154, 122, 72, 0.45)";
        ctx2d.lineWidth = Math.max(6, 1.1 / zoom);
        ctx2d.stroke();
      } else if (n.kind === "notable" && isAlloc) {
        ctx2d.beginPath();
        ctx2d.arc(n.x, n.y, r + 14, 0, Math.PI * 2);
        ctx2d.strokeStyle = isWs1 ? "rgba(224,82,74,0.6)" : isWs2 ? "rgba(71,199,134,0.6)" : "rgba(236,192,100,0.6)";
        ctx2d.lineWidth = Math.max(5, 1 / zoom);
        ctx2d.stroke();
      }

      // Unsupported Non-Attribute Variant Warning Ring
      if (n.unsupportedVariant) {
        ctx2d.save();
        ctx2d.setLineDash([24, 16]);
        ctx2d.beginPath();
        ctx2d.arc(n.x, n.y, r + 28, 0, Math.PI * 2);
        ctx2d.strokeStyle = "#f0aa42";
        ctx2d.lineWidth = Math.max(8, 1.5 / zoom);
        ctx2d.stroke();
        ctx2d.restore();
      }

      // Labels for Keystones, Class Starts, active Ascendancy Notables, and zoomed-in main Notables
      const showLabel =
        (n.kind === "classStart" && zoom >= 0.03) ||
        (n.kind === "keystone" && zoom >= 0.055) ||
        (n.kind === "notable" && n.asc && n.asc === activeAsc && zoom >= 0.1) ||
        (n.kind === "notable" && !n.asc && zoom >= 0.19);
      if (showLabel) {
        const fs = Math.round(Math.max(76, 11 / zoom));
        ctx2d.font = `600 ${fs}px Cinzel, Georgia, serif`;
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "top";
        ctx2d.fillStyle = "rgba(8, 8, 10, 0.85)";
        ctx2d.fillText(n.name, n.x + 8, n.y + r + 30);
        ctx2d.fillStyle = isAlloc || n.kind === "keystone" ? "#f0d494" : "#c4b69e";
        ctx2d.fillText(n.name, n.x, n.y + r + 24);
      }

      ctx2d.restore();
    }

    ctx2d.restore();

    // 6. Offscreen Search Indicators
    renderOffscreenIndicators();

    lastRenderMs = Number((performance.now() - t0).toFixed(2));
  }

  function renderOffscreenIndicators() {
    offscreenLayer.replaceChildren();
    if (!searchMatches.length) return;

    const margin = 36;
    const offscreen = [];
    for (let i = 0; i < searchMatches.length; i++) {
      const n = searchMatches[i];
      const p = worldToScreen(n.x, n.y);
      if (p.x < 12 || p.x > viewWidth - 12 || p.y < 12 || p.y > viewHeight - 12) {
        offscreen.push({ node: n, index: i, sx: p.x, sy: p.y });
      }
    }
    // Cap visible pins to 6 well-separated pins strictly clamped inside safe margins (never clip or overlap HUD!)
    const placed = [];
    for (const item of offscreen) {
      if (placed.length >= 6) break;
      const cx = viewWidth / 2;
      const cy = viewHeight / 2;
      const dx = item.sx - cx;
      const dy = item.sy - cy;
      const angle = Math.atan2(dy, dx);
      const maxDx = Math.max(40, viewWidth / 2 - 90);
      const maxDy = Math.max(40, viewHeight / 2 - 58);
      const scale = Math.min(
        Math.abs(maxDx / (dx || 0.001)),
        Math.abs(maxDy / (dy || 0.001))
      );
      const px = Math.max(88, Math.min(viewWidth - 88, cx + dx * scale));
      const py = Math.max(22, Math.min(viewHeight - 54, cy + dy * scale));
      if (placed.some(p => Math.abs(p.px - px) < 135 && Math.abs(p.py - py) < 28)) continue;
      placed.push({ px, py });

      const arrow = angle > -Math.PI / 4 && angle <= Math.PI / 4 ? "→"
        : angle > Math.PI / 4 && angle <= 3 * Math.PI / 4 ? "↓"
        : angle <= -Math.PI / 4 && angle > -3 * Math.PI / 4 ? "↑"
        : "←";

      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "tree-offscreen-pin";
      pin.style.left = `${px}px`;
      pin.style.top = `${py}px`;
      pin.textContent = `${arrow} ${item.node.name}`;
      pin.onclick = () => jumpToSearchMatch(item.index);
      offscreenLayer.append(pin);
    }
  }

  function renderSummaryDrawer() {
    if (!lastBuild) return;
    const setId = targetSetForMode();
    const sum = graph.summarizeAllocatedStats(lastBuild, setId);
    sumTitle.textContent = `${t("treeSummaryTitle")} (Set ${sum.setId === 2 ? "II" : "I"} · ${sum.nodeCount})`;
    sumBody.replaceChildren();

    const attrs = document.createElement("div");
    attrs.className = "tree-sum-attrs";
    attrs.innerHTML = `
      <div class="tree-sum-attr-box" style="color:var(--col-str)">STR<strong>+${sum.attrTotals.str}</strong></div>
      <div class="tree-sum-attr-box" style="color:var(--col-dex)">DEX<strong>+${sum.attrTotals.dex}</strong></div>
      <div class="tree-sum-attr-box" style="color:var(--col-int)">INT<strong>+${sum.attrTotals.int}</strong></div>
    `;
    sumBody.append(attrs);

    if (sum.keystones.length) {
      const h = document.createElement("div");
      h.className = "ledger-head";
      h.textContent = `Keystones (${sum.keystones.length})`;
      sumBody.append(h);
      for (const k of sum.keystones) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-iron compact";
        btn.style.textAlign = "left";
        btn.style.color = "var(--txt-gold-hi)";
        btn.textContent = `◆ ${k.name}`;
        btn.onclick = () => focusNodeById(k.id, 0.16);
        sumBody.append(btn);
      }
    }

    if (sum.unsupportedVariants.length) {
      const w = document.createElement("div");
      w.className = "tnt-warn";
      w.textContent = `⚠ ${sum.unsupportedVariants.length} unsupported non-attribute variant node(s) allocated: ${sum.unsupportedVariants.map(x => x.name).join(", ")}.`;
      sumBody.append(w);
    }

    const lh = document.createElement("div");
    lh.className = "ledger-head";
    lh.textContent = `${t("treeAllocatedMods")} (${sum.lines.length})`;
    sumBody.append(lh);

    if (!sum.lines.length) {
      const empty = document.createElement("div");
      empty.className = "empty-hint";
      empty.textContent = t("treeNoAllocated");
      sumBody.append(empty);
    } else {
      const list = document.createElement("div");
      list.className = "tree-sum-list";
      for (const ln of sum.lines) {
        const row = document.createElement("div");
        row.className = "tree-sum-line";
        row.innerHTML = `<span>${ln.text}</span><span class="cnt">${ln.count > 1 ? `×${ln.count}` : ""}</span>`;
        list.append(row);
      }
      sumBody.append(list);
    }

    const lim = graph.knownLimitations || {};
    const diagNote = document.createElement("div");
    diagNote.className = "tip-adv-note";
    diagNote.textContent = `Tree ${graph.version} (${graph.counts.nodes} nodes, PoB2 ${graph.pobCommit}) · Legacy seed drift: ${lim.seedDriftNodes ?? 22} nodes · Unsupported variants: ${lim.unsupportedNonAttributeVariants ?? 23}.`;
    sumBody.append(diagNote);
  }

  function updateToolbar() {
    if (!lastClassification) return;
    const c = lastClassification.counts;

    mainCounter.classList.toggle("is-over", c.overBudget);
    mainCounter.innerHTML = `<span>${t("treePassives")}</span><strong class="num">${c.spentMain} / ${c.mainBudget}</strong>`;

    ascCounter.classList.toggle("is-over", c.overAscBudget);
    ascCounter.innerHTML = `<span>${t("treeAsc")}</span><strong class="num">${c.spentAsc} / ${ASCENDANCY_POINT_LIMIT}</strong>`;

    for (const [id, { btn, def }] of modeBtns) {
      btn.setAttribute("aria-pressed", String(allocMode === id));
      const extra = id === "1" ? ` (${c.set1OnlyCount}/${WEAPON_SET_POINT_LIMIT})`
        : id === "2" ? ` (${c.set2OnlyCount}/${WEAPON_SET_POINT_LIMIT})`
        : "";
      btn.querySelector(".lbl").textContent = `${def.label()}${extra}`;
    }

    btnStart.textContent = t("treeJumpStart");
    btnAsc.textContent = lastBuild?.character?.ascendancy || t("treeJumpAsc");
    btnAsc.disabled = !lastBuild?.character?.ascendancy;
    btnFit.textContent = t("treeFit");
    searchInput.placeholder = t("treeSearch");
    btnReset.textContent = t("treeReset");
    btnSummary.title = t("treeSummaryTitle");
    driftPill.textContent = `PoB2 ${graph.pobCommit} · ${graph.counts.nodes} nodes · Drift: ${graph.knownLimitations?.seedDriftNodes ?? 22} · Unsup. Variants: ${graph.knownLimitations?.unsupportedNonAttributeVariants ?? 23}`;
  }

  function update({ build }) {
    lastBuild = build;
    lastClassification = graph.classifyWeaponSetNodes(build);
    updateToolbar();
    if (!camera.initialized) {
      focusClassStart();
    } else {
      scheduleDraw();
    }
    if (summaryOpen) renderSummaryDrawer();
    if (hoveredNode) hoverPreview = computeHoverPreview(hoveredNode);
  }

  function hideOverlays() {
    hideNodeTooltip();
    hideAttrPopover();
  }

  return {
    el: root,
    update,
    hideOverlays,
    focusClassStart,
    focusAscendancy,
    fitMainTree,
    focusNodeById,
    setAllocMode: m => { allocMode = m; updateToolbar(); scheduleDraw(); },
    setSearch: q => { searchInput.value = q; runSearch(q); },
    getCamera: () => ({ ...camera }),
    getLastRenderMs: () => lastRenderMs,
    getSearchMatchCount: () => searchMatches.length,
    getNodeScreenPos: id => {
      const n = graph.byId.get(id);
      if (!n) return null;
      const p = worldToScreen(n.x, n.y);
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + p.x, y: rect.top + p.y, localX: p.x, localY: p.y };
    }
  };
}
