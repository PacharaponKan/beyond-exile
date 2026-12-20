// Asset Provider Adapters — the ONLY place external CDN URL templates live.
// ZERO hardcoded external URLs exist in UI components!
// Supports offline mode, graceful fallback, and configurable provider swaps.

export const DEFAULT_PROVIDERS = Object.freeze([
  {
    id: "ggg-static",
    label: "Official GGG Static CDN (web.poecdn.com)",
    license: "All rights reserved © Grinding Gear Games (signed static URLs)",
    enabled: true,
    buildUrls(record) {
      if (!record?.gggPath) return [];
      return [`https://web.poecdn.com${record.gggPath}`];
    }
  },
  {
    id: "poe2db-cdn",
    label: "PoE2DB Community CDN (cdn.poe2db.tw)",
    license: "Community reference mirror — artwork © Grinding Gear Games (not redistributed in repo)",
    enabled: true,
    buildUrls(record) {
      const urls = [];
      if (record?.artPath) urls.push(`https://cdn.poe2db.tw/image/${record.artPath}.webp`);
      if (record?.fallbackArtPath) urls.push(`https://cdn.poe2db.tw/image/${record.fallbackArtPath}.webp`);
      return urls;
    }
  }
]);

export function createAdapterChain(providers = DEFAULT_PROVIDERS) {
  let offline = false;
  const list = providers.map(p => ({ ...p }));

  function setOffline(flag) {
    offline = Boolean(flag);
  }

  function isOffline() {
    return offline;
  }

  function setProviderEnabled(id, enabled) {
    const hit = list.find(p => p.id === id);
    if (hit) hit.enabled = Boolean(enabled);
  }

  function getCandidates(record) {
    if (offline || !record) return [];
    const out = [];
    for (const p of list) {
      if (!p.enabled) continue;
      for (const url of p.buildUrls(record)) {
        out.push({ providerId: p.id, license: p.license, url });
      }
    }
    return out;
  }

  function getProviderStatus() {
    return {
      offline,
      providers: list.map(p => ({ id: p.id, label: p.label, enabled: p.enabled, license: p.license }))
    };
  }

  return { setOffline, isOffline, setProviderEnabled, getCandidates, getProviderStatus };
}
