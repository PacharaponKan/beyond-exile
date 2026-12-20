// Authoritative Passive Skill Tree Graph, Shortest-Path BFS, Spatial Grid Index & Weapon Set Semantics
// Pure ESM module (zero DOM dependencies — directly testable in Node and Browser).
// Preserves exact PoB2 2e216b1 coordinates, connectivity, 22-node legacy drift metadata, and 23 unsupported variants.

export const ASCENDANCY_POINT_LIMIT = 8;
export const WEAPON_SET_POINT_LIMIT = 24;
export const ATTR_CHOICE_MAP = Object.freeze({
  1: { key: "str", short: "STR", label: "+5 to Strength", color: "#d65a48" },
  2: { key: "dex", short: "DEX", label: "+5 to Dexterity", color: "#58b668" },
  3: { key: "int", short: "INT", label: "+5 to Intelligence", color: "#5998e0" }
});

export const NODE_WORLD_RADIUS = Object.freeze({
  small: 42,
  attribute: 44,
  notable: 66,
  keystone: 92,
  jewel: 60,
  classStart: 130,
  ascStart: 78
});

const CELL_SIZE = 600;

export function createPassiveTreeGraph(treeData) {
  const nodes = Array.isArray(treeData?.nodes) ? treeData.nodes : [];
  const edges = Array.isArray(treeData?.edges) ? treeData.edges : [];
  const classStarts = treeData?.classStarts || {};
  const ascendancies = treeData?.ascendancies || {};
  const bounds = treeData?.bounds || { minX: -16500, maxX: 17000, minY: -17000, maxY: 17000 };

  const byId = new Map();
  const nodeMetaById = new Map();
  const adj = new Map();
  const drawEdges = []; // non-cross-ascendancy edges rendered on canvas
  const spatialGrid = new Map(); // "cx,cy" -> node[]

  for (const n of nodes) {
    byId.set(n.id, n);
    adj.set(n.id, new Set());
    nodeMetaById.set(n.id, {
      id: n.id,
      name: n.name || "",
      stats: Array.isArray(n.stats) ? n.stats.join("\n") : "",
      kind: n.kind,
      sub: n.asc || "",
      isAttributeTravel: Boolean(n.isAttr),
      hasNumericChoices: Boolean(n.unsupportedVariant),
      unsupportedVariant: Boolean(n.unsupportedVariant)
    });

    const cx = Math.floor(n.x / CELL_SIZE);
    const cy = Math.floor(n.y / CELL_SIZE);
    const cellKey = `${cx},${cy}`;
    let bucket = spatialGrid.get(cellKey);
    if (!bucket) {
      bucket = [];
      spatialGrid.set(cellKey, bucket);
    }
    bucket.push(n);
  }

  for (const e of edges) {
    const [a, b, orbit, isCrossAsc] = e;
    const na = byId.get(a);
    const nb = byId.get(b);
    if (!na || !nb) continue;
    adj.get(a).add(b);
    adj.get(b).add(a);
    if (!isCrossAsc) {
      drawEdges.push({
        a,
        b,
        na,
        nb,
        orbit: orbit || 0,
        asc: na.asc || nb.asc || null,
        minX: Math.min(na.x, nb.x),
        maxX: Math.max(na.x, nb.x),
        minY: Math.min(na.y, nb.y),
        maxY: Math.max(na.y, nb.y)
      });
    }
  }

  // Compute accurate Ascendancy Medallion frames from actual node coordinates (no clipping)
  const ascGroups = new Map();
  for (const n of nodes) {
    if (!n.asc) continue;
    let g = ascGroups.get(n.asc);
    if (!g) {
      g = [];
      ascGroups.set(n.asc, g);
    }
    g.push(n);
  }
  const ascMedallions = new Map();
  for (const [ascName, list] of ascGroups.entries()) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of list) {
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    let maxDist = 0;
    for (const n of list) {
      const d = Math.hypot(n.x - cx, n.y - cy);
      if (d > maxDist) maxDist = d;
    }
    const meta = ascendancies[ascName] || {};
    ascMedallions.set(ascName, {
      name: ascName,
      className: meta.className || "",
      cx,
      cy,
      radius: Math.max(680, maxDist + 240),
      startNodeId: meta.startNodeId ?? list.find(x => x.isAscStart)?.id ?? null,
      nodeIds: list.map(x => x.id)
    });
  }

  function getClassStartIds(className) {
    const entry = classStarts[className];
    return Array.isArray(entry?.startNodes) ? entry.startNodes : [];
  }

  function getAscendancyStartId(ascendancy) {
    if (!ascendancy) return null;
    return ascMedallions.get(ascendancy)?.startNodeId ?? ascendancies[ascendancy]?.startNodeId ?? null;
  }

  function isRootNode(nodeId, className, ascendancy) {
    const n = byId.get(nodeId);
    if (!n) return false;
    if (n.kind === "classStart" || n.kind === "ascStart" || n.isAscStart) return true;
    if (getClassStartIds(className).includes(nodeId)) return true;
    if (ascendancy && getAscendancyStartId(ascendancy) === nodeId) return true;
    return false;
  }

  // Domain-filtered adjacency graph for valid connectivity & disconnection pruning
  function getPruneGraph(className, ascendancy) {
    const classRoots = getClassStartIds(className);
    const ascRoot = getAscendancyStartId(ascendancy);
    const roots = [...classRoots];
    if (ascRoot != null) roots.push(ascRoot);

    const filteredAdj = new Map();
    for (const n of nodes) {
      if (n.asc && n.asc !== ascendancy) continue;
      const raw = adj.get(n.id);
      const keep = new Set();
      for (const nbId of raw) {
        const nb = byId.get(nbId);
        if (!nb) continue;
        if (nb.asc && nb.asc !== ascendancy) continue;
        // Keep main tree and active ascendancy graphs separate during pruning
        if (Boolean(n.asc) !== Boolean(nb.asc)) continue;
        keep.add(nbId);
      }
      filteredAdj.set(n.id, keep);
    }
    return { roots, adj: filteredAdj };
  }

  // Shortest Valid Path BFS from currently allocated nodes + domain root to targetId
  function findShortestPath(targetId, allocatedIterable, className, ascendancy) {
    const target = byId.get(targetId);
    if (!target) return { valid: false, reason: "unknown_node", path: [], cost: 0 };
    if (isRootNode(targetId, className, ascendancy)) {
      return { valid: false, reason: "root_node", path: [], cost: 0 };
    }
    if (target.asc && target.asc !== ascendancy) {
      return { valid: false, reason: "wrong_ascendancy", requiredAsc: target.asc, path: [], cost: 0 };
    }

    const allocated = allocatedIterable instanceof Set ? allocatedIterable : new Set(allocatedIterable || []);
    if (allocated.has(targetId)) {
      return { valid: true, alreadyAllocated: true, path: [], cost: 0, isAsc: Boolean(target.asc) };
    }

    const targetIsAsc = Boolean(target.asc);
    const roots = targetIsAsc
      ? (getAscendancyStartId(ascendancy) != null ? [getAscendancyStartId(ascendancy)] : [])
      : getClassStartIds(className);

    if (!roots.length) {
      return { valid: false, reason: targetIsAsc ? "no_ascendancy_root" : "no_class_root", path: [], cost: 0 };
    }

    // Seed BFS with domain roots + all currently allocated nodes in the same domain
    const visited = new Set();
    const parent = new Map();
    const queue = [];

    for (const r of roots) {
      if (!visited.has(r)) {
        visited.add(r);
        queue.push(r);
      }
    }
    for (const id of allocated) {
      const n = byId.get(id);
      if (!n) continue;
      if (Boolean(n.asc) !== targetIsAsc) continue;
      if (targetIsAsc && n.asc !== ascendancy) continue;
      if (!visited.has(id)) {
        visited.add(id);
        queue.push(id);
      }
    }

    let head = 0;
    let found = false;
    while (head < queue.length) {
      const cur = queue[head++];
      if (cur === targetId) {
        found = true;
        break;
      }
      const neighbors = adj.get(cur);
      if (!neighbors) continue;
      for (const nbId of neighbors) {
        if (visited.has(nbId)) continue;
        const nb = byId.get(nbId);
        if (!nb) continue;
        // Stay strictly within the same domain (main tree OR active ascendancy)
        if (Boolean(nb.asc) !== targetIsAsc) continue;
        if (targetIsAsc && nb.asc !== ascendancy) continue;
        // Never traverse through another class's start node
        if (!targetIsAsc && nb.kind === "classStart" && !roots.includes(nbId)) continue;
        visited.add(nbId);
        parent.set(nbId, cur);
        queue.push(nbId);
      }
    }

    if (!found) {
      return { valid: false, reason: "unreachable", path: [], cost: 0, isAsc: targetIsAsc };
    }

    // Reconstruct path excluding already-allocated/root seed nodes
    const path = [];
    let cur = targetId;
    while (cur != null && parent.has(cur)) {
      if (!allocated.has(cur) && !roots.includes(cur)) {
        path.push(cur);
      }
      cur = parent.get(cur);
    }
    path.reverse();
    return { valid: true, path, cost: path.length, isAsc: targetIsAsc };
  }

  // Preview which nodes would be pruned if targetId is deallocated
  function previewDeallocate(targetId, allocatedIterable, className, ascendancy) {
    const allocated = allocatedIterable instanceof Set ? allocatedIterable : new Set(allocatedIterable || []);
    if (!allocated.has(targetId)) return { removed: [], count: 0 };
    const { roots, adj: fAdj } = getPruneGraph(className, ascendancy);
    const remaining = new Set(allocated);
    remaining.delete(targetId);

    const queue = roots.filter(r => r != null);
    const visited = new Set(queue);
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const nbs = fAdj.get(cur);
      if (!nbs) continue;
      for (const nb of nbs) {
        if (remaining.has(nb) && !visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
    const removed = [];
    for (const id of allocated) {
      if (!visited.has(id)) removed.push(id);
    }
    return { removed, count: removed.length };
  }

  // Classify Global (shared in both sets), Weapon Set I only, Weapon Set II only & calculate budgets
  function classifyWeaponSetNodes(state) {
    const s1Arr = state?.passives?.sets?.["1"]?.nodes || [];
    const s2Arr = state?.passives?.sets?.["2"]?.nodes || [];
    const set1 = new Set(s1Arr);
    const set2 = new Set(s2Arr);
    const global = new Set();
    const set1Only = new Set();
    const set2Only = new Set();

    let main1 = 0, asc1 = 0, main2 = 0, asc2 = 0;
    for (const id of set1) {
      const n = byId.get(id);
      if (n?.asc) asc1++; else main1++;
      if (set2.has(id)) global.add(id);
      else set1Only.add(id);
    }
    for (const id of set2) {
      const n = byId.get(id);
      if (n?.asc) asc2++; else main2++;
      if (!set1.has(id)) set2Only.add(id);
    }

    const level = Number(state?.character?.level) || 1;
    const extra = Number(state?.character?.extraPassivePoints) || 0;
    const mainBudget = Math.max(0, level - 1) + Math.max(0, extra);
    const activeSet = state?.passives?.activeSet === 2 ? 2 : 1;
    const spentMain = activeSet === 2 ? main2 : main1;
    const spentAsc = activeSet === 2 ? asc2 : asc1;

    return {
      activeSet,
      set1,
      set2,
      global,
      set1Only,
      set2Only,
      counts: {
        main1,
        main2,
        spentMain,
        mainBudget,
        asc1,
        asc2,
        spentAsc,
        ascBudget: ASCENDANCY_POINT_LIMIT,
        set1OnlyCount: set1Only.size,
        set2OnlyCount: set2Only.size,
        weaponSetBudget: WEAPON_SET_POINT_LIMIT,
        overBudget: spentMain > mainBudget,
        overAscBudget: spentAsc > ASCENDANCY_POINT_LIMIT,
        overWeaponSet: set1Only.size > WEAPON_SET_POINT_LIMIT || set2Only.size > WEAPON_SET_POINT_LIMIT
      }
    };
  }

  // O(1) spatial grid viewport query
  function queryViewport(minX, minY, maxX, maxY) {
    const cx0 = Math.floor(minX / CELL_SIZE);
    const cx1 = Math.floor(maxX / CELL_SIZE);
    const cy0 = Math.floor(minY / CELL_SIZE);
    const cy1 = Math.floor(maxY / CELL_SIZE);
    const out = [];
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const bucket = spatialGrid.get(`${cx},${cy}`);
        if (!bucket) continue;
        for (const n of bucket) {
          if (n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY) {
            out.push(n);
          }
        }
      }
    }
    return out;
  }

  // O(1) hit-test around world coordinate
  function hitTest(worldX, worldY, zoom = 0.08) {
    const pad = Math.max(110, 18 / Math.max(zoom, 0.01));
    const candidates = queryViewport(worldX - pad, worldY - pad, worldX + pad, worldY + pad);
    let best = null;
    let bestDist = Infinity;
    for (const n of candidates) {
      const r = (NODE_WORLD_RADIUS[n.kind] || 42) + Math.min(30, 8 / Math.max(zoom, 0.02));
      const d = Math.hypot(n.x - worldX, n.y - worldY);
      if (d <= r && d < bestDist) {
        best = n;
        bestDist = d;
      }
    }
    return best;
  }

  function searchNodes(query, { activeAscendancy = null } = {}) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return [];
    const terms = q.split(/\s+/).filter(Boolean);
    const matches = [];
    for (const n of nodes) {
      if (n.kind === "classStart") continue;
      const hay = `${n.name || ""} ${(n.stats || []).join(" ")} ${n.kind || ""} ${n.asc || ""}`.toLowerCase();
      if (terms.every(t => hay.includes(t))) {
        matches.push(n);
      }
    }
    const kindWeight = { keystone: 0, notable: 1, jewel: 2, ascStart: 3, small: 4, attribute: 5 };
    matches.sort((a, b) => {
      const aAsc = a.asc && a.asc === activeAscendancy ? 0 : a.asc ? 2 : 1;
      const bAsc = b.asc && b.asc === activeAscendancy ? 0 : b.asc ? 2 : 1;
      if (aAsc !== bAsc) return aAsc - bAsc;
      const kw = (kindWeight[a.kind] ?? 9) - (kindWeight[b.kind] ?? 9);
      if (kw !== 0) return kw;
      return (a.name || "").localeCompare(b.name || "");
    });
    return matches;
  }

  function summarizeAllocatedStats(state, setOverride = null) {
    const setId = String(setOverride === 2 ? 2 : setOverride === 1 ? 1 : (state?.passives?.activeSet === 2 ? 2 : 1));
    const pSet = state?.passives?.sets?.[setId] || { nodes: [], choices: {} };
    const statCounts = new Map();
    const keystones = [];
    const notables = [];
    const unsupportedVariants = [];
    let attrTotals = { str: 0, dex: 0, int: 0 };

    for (const id of pSet.nodes) {
      const n = byId.get(id);
      if (!n) continue;
      if (n.kind === "keystone") keystones.push(n);
      else if (n.kind === "notable") notables.push(n);
      if (n.unsupportedVariant) unsupportedVariants.push(n);

      if (n.isAttr) {
        const ch = pSet.choices?.[String(id)] || state?.passives?.defaultTravelAttr || 1;
        const info = ATTR_CHOICE_MAP[ch] || ATTR_CHOICE_MAP[1];
        attrTotals[info.key] += 5;
        statCounts.set(info.label, (statCounts.get(info.label) || 0) + 1);
      } else {
        for (const s of n.stats || []) {
          const line = String(s).trim();
          if (!line) continue;
          statCounts.set(line, (statCounts.get(line) || 0) + 1);
        }
      }
    }

    const lines = [...statCounts.entries()]
      .map(([text, count]) => ({ text, count }))
      .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));

    return {
      setId: Number(setId),
      nodeCount: pSet.nodes.length,
      keystones,
      notables,
      attrTotals,
      unsupportedVariants,
      lines
    };
  }

  return {
    version: treeData?.version || "unknown",
    pobCommit: treeData?.pobCommit || "unknown",
    knownLimitations: treeData?.knownLimitations || {},
    counts: treeData?.counts || { nodes: nodes.length, edges: edges.length },
    bounds,
    nodes,
    edges,
    drawEdges,
    byId,
    nodeMetaById,
    adj,
    classStarts,
    ascendancies,
    ascMedallions,
    getClassStartIds,
    getAscendancyStartId,
    isRootNode,
    getPruneGraph,
    findShortestPath,
    previewDeallocate,
    classifyWeaponSetNodes,
    queryViewport,
    hitTest,
    searchNodes,
    summarizeAllocatedStats
  };
}
