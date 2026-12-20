// Asset Resolver — caches resolved & failed URLs cleanly, preserves aspect ratio & transparency,
// falls back seamlessly to local original SVG when offline, blocked, or missing.

export function createAssetResolver(registry, adapterChain) {
  const resolvedCache = new Map(); // cacheKey -> { status, kind, record, candidates, resolvedUrl }
  const failedUrls = new Set();
  const canvasImgCache = new Map(); // url -> { state: 'loading'|'loaded'|'failed', img: HTMLImageElement|null }
  const metrics = {
    requests: 0,
    cacheHits: 0,
    imagesLoaded: 0,
    imagesFailed: 0,
    fallbacksUsed: 0,
    totalLoadMs: 0
  };

  function resolve(req) {
    metrics.requests++;
    const key = JSON.stringify([req.type, req.gameId || "", req.rarity || "", req.name || "", req.baseType || "", req.staticId || "", req.icon || "", adapterChain.isOffline()]);
    if (resolvedCache.has(key)) {
      metrics.cacheHits++;
      return resolvedCache.get(key);
    }

    let lookup;
    if (req.type === "item") lookup = registry.resolveItem(req);
    else if (req.type === "gem") lookup = registry.resolveGem(req);
    else if (req.type === "static") lookup = registry.resolveStatic(req);
    else if (req.type === "passive") lookup = registry.resolvePassive(req);
    else lookup = { status: "missing", kind: req.type, matchBy: null, record: null };

    const candidates = lookup.record
      ? adapterChain.getCandidates(lookup.record).filter(c => !failedUrls.has(c.url))
      : [];

    const result = {
      status: candidates.length ? lookup.status : (lookup.record && adapterChain.isOffline() ? "offline_fallback" : "missing"),
      kind: lookup.kind,
      matchBy: lookup.matchBy,
      record: lookup.record,
      candidates,
      url: candidates[0]?.url || null,
      providerId: candidates[0]?.providerId || "svg-fallback"
    };
    resolvedCache.set(key, result);
    return result;
  }

  function markUrlFailed(url) {
    if (!url) return;
    failedUrls.add(url);
    resolvedCache.clear();
  }

  function clearCache() {
    resolvedCache.clear();
    failedUrls.clear();
    canvasImgCache.clear();
  }

  // Lazy Canvas Image loader via Asset Provider (used by Passive Tree canvas renderer).
  // Returns HTMLImageElement when ready, else null (caller draws native Canvas emblem fallback).
  function getCanvasImage(req, onReady) {
    const res = resolve(req);
    const url = res.url;
    if (!url || typeof Image === "undefined") {
      return null;
    }
    const cached = canvasImgCache.get(url);
    if (cached) {
      if (cached.state === "loaded") return cached.img;
      return null;
    }
    const entry = { state: "loading", img: null };
    canvasImgCache.set(url, entry);
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";
    const startMs = typeof performance !== "undefined" ? performance.now() : 0;
    img.onload = () => {
      entry.state = "loaded";
      entry.img = img;
      metrics.imagesLoaded++;
      if (startMs) metrics.totalLoadMs += (performance.now() - startMs);
      onReady?.();
    };
    img.onerror = () => {
      entry.state = "failed";
      entry.img = null;
      metrics.imagesFailed++;
      markUrlFailed(url);
    };
    img.src = url;
    return null;
  }

  // Mount real <img> with transparent aspect-ratio preservation (`object-fit: contain`) + automatic SVG fallback.
  function renderArtwork(container, req, fallbackSvgHtml, { alt = "", className = "art-img" } = {}) {
    const res = resolve(req);
    container.replaceChildren();
    if (!res.candidates.length) {
      metrics.fallbacksUsed++;
      container.innerHTML = fallbackSvgHtml;
      container.dataset.assetState = res.status;
      return res;
    }

    let idx = 0;
    const img = document.createElement("img");
    img.className = className;
    img.alt = alt;
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.draggable = false;

    const startMs = typeof performance !== "undefined" ? performance.now() : 0;
    const tryNext = () => {
      if (idx >= res.candidates.length) {
        metrics.imagesFailed++;
        metrics.fallbacksUsed++;
        container.replaceChildren();
        container.innerHTML = fallbackSvgHtml;
        container.dataset.assetState = "fallback_svg";
        return;
      }
      const cand = res.candidates[idx++];
      img.dataset.provider = cand.providerId;
      img.src = cand.url;
    };

    img.onload = () => {
      metrics.imagesLoaded++;
      if (startMs) metrics.totalLoadMs += (performance.now() - startMs);
      container.dataset.assetState = "loaded";
    };
    img.onerror = () => {
      markUrlFailed(img.src);
      tryNext();
    };

    container.append(img);
    tryNext();
    return res;
  }

  function getMetrics() {
    return {
      ...metrics,
      avgLoadMs: metrics.imagesLoaded ? Number((metrics.totalLoadMs / metrics.imagesLoaded).toFixed(1)) : 0,
      failedUrlCount: failedUrls.size
    };
  }

  return {
    resolve,
    renderArtwork,
    getCanvasImage,
    markUrlFailed,
    clearCache,
    getMetrics,
    getProviderStatus: () => adapterChain.getProviderStatus(),
    setOffline: flag => { adapterChain.setOffline(flag); resolvedCache.clear(); }
  };
}
