// Asset Registry — strictly separated from Presentation and Headless Core.
// Resolves items, uniques, gems, currency, passive nodes & classes by STABLE Game Identifiers
// (never naive fuzzy/substring display-name matching).

export function createAssetRegistry(data = {}) {
  const basesById = data.basesById || {};
  const baseNameToId = data.baseNameToId || {};
  const uniquesById = data.uniquesById || {};
  const uniqueNameToId = data.uniqueNameToId || {};
  const gemsById = data.gemsById || {};
  const gemNameToId = data.gemNameToId || {};
  const gggStaticById = data.gggStaticById || {};

  const norm = s => (typeof s === "string" ? s.trim().toLowerCase() : "");

  // Resolve Base Item by explicit stable Metadata/Items/... ID first, else exact canonical baseType -> ID
  function resolveBaseItem({ gameId, baseType } = {}) {
    if (gameId && basesById[gameId]) {
      return { status: "matched", matchBy: "gameId", record: basesById[gameId] };
    }
    const id = baseNameToId[norm(baseType)];
    if (id && basesById[id]) {
      return { status: "matched", matchBy: "canonicalBaseType", record: basesById[id] };
    }
    return { status: "missing", matchBy: null, record: null };
  }

  // Resolve Unique Item strictly by verified Unique ID or exact Unique name -> stable ID.
  // Never guesses across mismatched uniques; if unique isn't mapped, falls back cleanly to Base Type.
  function resolveItem({ gameId, rarity, name, baseType } = {}) {
    if (rarity === "Unique") {
      if (gameId && uniquesById[gameId]) {
        return { status: "matched", kind: "unique", matchBy: "gameId", record: uniquesById[gameId] };
      }
      const uid = uniqueNameToId[norm(name)];
      if (uid && uniquesById[uid]) {
        return { status: "matched", kind: "unique", matchBy: "exactUniqueId", record: uniquesById[uid] };
      }
      // Unverified unique name -> fall back cleanly to verified Base Type artwork (marked explicitly!)
      const base = resolveBaseItem({ gameId, baseType });
      if (base.status === "matched") {
        return { status: "fallback_base", kind: "base", matchBy: base.matchBy, record: base.record };
      }
      return { status: "missing", kind: "unique", matchBy: null, record: null };
    }
    const base = resolveBaseItem({ gameId, baseType: baseType || name });
    if (base.status === "matched") {
      return { status: "matched", kind: "base", matchBy: base.matchBy, record: base.record };
    }
    return { status: "missing", kind: "base", matchBy: null, record: null };
  }

  // Resolve Skill or Support Gem strictly by stable Metadata/Items/Gems/... ID first, else exact gem name -> ID
  function resolveGem({ gameId, name } = {}) {
    if (gameId && gemsById[gameId]) {
      return { status: "matched", kind: gemsById[gameId].kind || "gem", matchBy: "gameId", record: gemsById[gameId] };
    }
    const gid = gemNameToId[norm(name)];
    if (gid && gemsById[gid]) {
      return { status: "matched", kind: gemsById[gid].kind || "gem", matchBy: "exactGemId", record: gemsById[gid] };
    }
    return { status: "missing", kind: "gem", matchBy: null, record: null };
  }

  // Resolve official GGG static currency / rune / uncut gem by stable GGGStatic/<cat>/<id>
  function resolveStatic({ staticId } = {}) {
    if (staticId && gggStaticById[staticId]) {
      return { status: "matched", kind: "static", matchBy: "staticId", record: gggStaticById[staticId] };
    }
    return { status: "missing", kind: "static", matchBy: null, record: null };
  }

  // Resolve Passive Tree node icon by authoritative PoB2 tree icon path (dev-only external mirror, never bundled)
  function resolvePassive({ nodeId, icon } = {}) {
    if (typeof icon === "string" && icon.startsWith("Art/2DArt/")) {
      return {
        status: "matched",
        kind: "passive",
        matchBy: "pob2TreeIcon",
        record: { nodeId: nodeId ?? null, artPath: icon.replace(/\/4k\//i, "/") }
      };
    }
    return { status: "missing", kind: "passive", matchBy: null, record: null };
  }

  return {
    version: data.version || "0.0.0",
    generatedAt: data.generatedAt || null,
    provenance: data.provenance || {},
    counts: data.counts || {},
    resolveItem,
    resolveBaseItem,
    resolveGem,
    resolveStatic,
    resolvePassive
  };
}
