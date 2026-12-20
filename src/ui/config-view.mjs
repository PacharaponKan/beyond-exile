// Combat Configuration Workspace (Step 2)
// Uses verified `CONFIG_REGISTRY`, `CONFIG_CATEGORIES`, `CONFIG_PROFILES`, and `buildEngineConfig`
// directly from `core/config-registry.mjs` — ZERO fake toggles!

import {
  CONFIG_CATEGORIES,
  CONFIG_REGISTRY,
  CONFIG_PROFILES,
  buildEngineConfig
} from "../../core/config-registry.mjs";
import { t, getLang } from "../i18n.mjs";

function readConfigValue(config, def) {
  const c = config || {};
  switch (def.id) {
    case "enemyLevel": return c.enemyLevel ?? null;
    case "enemyIsBoss": return c.enemyType ?? def.defaultValue;
    case "enemyFireResist": return c.enemyResist?.fire ?? null;
    case "enemyColdResist": return c.enemyResist?.cold ?? null;
    case "enemyLightningResist": return c.enemyResist?.lightning ?? null;
    case "enemyChaosResist": return c.enemyResist?.chaos ?? null;
    case "enemyArmour": return c.enemyArmour ?? null;
    case "usePowerCharges": return (c.charges?.power || 0) > 0 || Boolean(c.conditions?.usePowerCharges);
    case "overridePowerCharges": return c.charges?.power || 0;
    case "useFrenzyCharges": return (c.charges?.frenzy || 0) > 0 || Boolean(c.conditions?.useFrenzyCharges);
    case "overrideFrenzyCharges": return c.charges?.frenzy || 0;
    case "useEnduranceCharges": return (c.charges?.endurance || 0) > 0 || Boolean(c.conditions?.useEnduranceCharges);
    case "overrideEnduranceCharges": return c.charges?.endurance || 0;
    default: return c.conditions?.[def.id] ?? def.defaultValue;
  }
}

function makePatchForOption(def, val) {
  switch (def.id) {
    case "enemyLevel": return { enemyLevel: val === "" || val == null ? null : Number(val) };
    case "enemyIsBoss": return { enemyType: val || null };
    case "enemyFireResist": return { enemyResist: { fire: val === "" || val == null ? null : Number(val) } };
    case "enemyColdResist": return { enemyResist: { cold: val === "" || val == null ? null : Number(val) } };
    case "enemyLightningResist": return { enemyResist: { lightning: val === "" || val == null ? null : Number(val) } };
    case "enemyChaosResist": return { enemyResist: { chaos: val === "" || val == null ? null : Number(val) } };
    case "enemyArmour": return { enemyArmour: val === "" || val == null ? null : Number(val) };
    case "usePowerCharges": return val ? { charges: { power: 3 }, conditions: { usePowerCharges: true } } : { charges: { power: 0 }, conditions: { usePowerCharges: null } };
    case "overridePowerCharges": return { charges: { power: Math.max(0, Number(val) || 0) } };
    case "useFrenzyCharges": return val ? { charges: { frenzy: 3 }, conditions: { useFrenzyCharges: true } } : { charges: { frenzy: 0 }, conditions: { useFrenzyCharges: null } };
    case "overrideFrenzyCharges": return { charges: { frenzy: Math.max(0, Number(val) || 0) } };
    case "useEnduranceCharges": return val ? { charges: { endurance: 3 }, conditions: { useEnduranceCharges: true } } : { charges: { endurance: 0 }, conditions: { useEnduranceCharges: null } };
    case "overrideEnduranceCharges": return { charges: { endurance: Math.max(0, Number(val) || 0) } };
    default:
      if (def.type === "boolean") return { conditions: { [def.id]: val ? true : null } };
      return { conditions: { [def.id]: val === "" || val == null ? null : (def.type === "number" ? Number(val) : val) } };
  }
}

function getEffectiveHint(def, pobResult) {
  if (!pobResult) return null;
  if (def.id === "enemyLevel" && pobResult.enemyLevel != null) return `Eff: Lv ${pobResult.enemyLevel}`;
  if (def.id === "enemyArmour" && pobResult.enemyArmour != null) return `Eff: ${Math.round(pobResult.enemyArmour)}`;
  if (def.id === "enemyFireResist" && pobResult.enemyResists?.Fire != null) return `Eff: ${pobResult.enemyResists.Fire}%`;
  if (def.id === "enemyColdResist" && pobResult.enemyResists?.Cold != null) return `Eff: ${pobResult.enemyResists.Cold}%`;
  if (def.id === "enemyLightningResist" && pobResult.enemyResists?.Lightning != null) return `Eff: ${pobResult.enemyResists.Lightning}%`;
  if (def.id === "enemyChaosResist" && pobResult.enemyResists?.Chaos != null) return `Eff: ${pobResult.enemyResists.Chaos}%`;
  if (pobResult.appliedConfig && def.pobKey in pobResult.appliedConfig) return `Applied: ${String(pobResult.appliedConfig[def.pobKey])}`;
  return null;
}

export function createConfigView({ onPatchConfig, onResetConfig, onApplyProfile }) {
  const root = document.createElement("div");
  root.className = "ov-stack";
  root.id = "view-config";

  let activeCat = "all";
  let search = "";
  let changedOnly = false;
  let lastCtx = null;

  function update(ctx) {
    lastCtx = ctx;
    const { build, pobResult } = ctx;
    const cfg = build.config || {};
    const report = buildEngineConfig(cfg);
    const modifiedCount = Object.keys(report.requested).length;
    const lang = getLang();

    root.replaceChildren();

    // Top Control Plate: Profiles + Search + Changed Only + Reset
    const topPlate = document.createElement("section");
    topPlate.className = "poe-plate cfg-top";

    const head = document.createElement("div");
    head.className = "items-toolbar";
    head.style.marginBottom = "0";
    const ttl = document.createElement("span");
    ttl.className = "poe-plate-title";
    ttl.textContent = `${t("cfgTitle")} (${modifiedCount} ${t("cfgModified")})`;

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "btn-iron compact danger";
    resetBtn.id = "cfg-reset-all";
    resetBtn.textContent = t("cfgReset");
    resetBtn.disabled = modifiedCount === 0;
    resetBtn.onclick = onResetConfig;
    head.append(ttl, resetBtn);
    topPlate.append(head);

    // Configuration Profiles (Verified PoB2 presets only!)
    const profRow = document.createElement("div");
    profRow.className = "cfg-profiles";
    const pLbl = document.createElement("span");
    pLbl.style.fontSize = "11px";
    pLbl.style.color = "var(--txt-dim)";
    pLbl.textContent = `${t("cfgProfiles")}:`;
    profRow.append(pLbl);
    for (const prof of Object.values(CONFIG_PROFILES)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-iron compact";
      b.dataset.profileId = prof.id;
      const isActive = (prof.id === "default" && !cfg.enemyType) || (prof.patch.enemyType && cfg.enemyType === prof.patch.enemyType);
      b.setAttribute("aria-pressed", String(Boolean(isActive)));
      b.textContent = prof.name;
      b.onclick = () => onApplyProfile(prof);
      profRow.append(b);
    }
    topPlate.append(profRow);

    // Search + Changed Only
    const filterBar = document.createElement("div");
    filterBar.className = "cfg-filter-bar";
    const sIn = document.createElement("input");
    sIn.type = "search"; sIn.className = "poe-input"; sIn.id = "cfg-search";
    sIn.placeholder = t("cfgSearch"); sIn.value = search;
    sIn.oninput = () => { search = sIn.value; renderBodyOnly(); };

    const chBtn = document.createElement("button");
    chBtn.type = "button"; chBtn.className = "btn-iron compact"; chBtn.id = "cfg-changed-only";
    chBtn.setAttribute("aria-pressed", String(changedOnly));
    chBtn.textContent = `${t("cfgChangedOnly")} (${modifiedCount})`;
    chBtn.onclick = () => { changedOnly = !changedOnly; update(lastCtx); };

    filterBar.append(sIn, chBtn);
    topPlate.append(filterBar);

    // Category Tabs
    const cats = document.createElement("div");
    cats.className = "cfg-cats";
    const allBtn = document.createElement("button");
    allBtn.type = "button"; allBtn.className = "btn-iron compact";
    allBtn.setAttribute("aria-pressed", String(activeCat === "all"));
    allBtn.textContent = `${t("gpAll")} (${CONFIG_REGISTRY.length})`;
    allBtn.onclick = () => { activeCat = "all"; update(lastCtx); };
    cats.append(allBtn);

    for (const cat of CONFIG_CATEGORIES) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn-iron compact";
      b.dataset.cfgCat = cat.id;
      b.setAttribute("aria-pressed", String(activeCat === cat.id));
      b.textContent = lang === "th" ? cat.th : cat.label;
      b.onclick = () => { activeCat = cat.id; update(lastCtx); };
      cats.append(b);
    }
    topPlate.append(cats);

    // Warnings / Conflicts strip (from buildEngineConfig & bridge.lua)
    const allWarns = [...(report.warnings || []), ...(pobResult?.configWarnings || [])];
    if (allWarns.length) {
      const wb = document.createElement("div");
      wb.className = "ov-warn-bar";
      wb.textContent = `⚠ ${allWarns.join(" · ")}`;
      topPlate.append(wb);
    }

    root.append(topPlate);

    const bodyPlate = document.createElement("section");
    bodyPlate.className = "poe-plate";
    const listHost = document.createElement("div");
    listHost.className = "cfg-list";
    bodyPlate.append(listHost);
    root.append(bodyPlate);

    function renderBodyOnly() {
      listHost.replaceChildren();
      if (activeCat === "diagnostics") {
        renderDiagnostics(listHost, report, pobResult);
        return;
      }

      const q = search.trim().toLowerCase();
      let items = CONFIG_REGISTRY.filter(def => activeCat === "all" || def.category === activeCat);
      if (changedOnly) items = items.filter(def => def.id in report.requested);
      if (q) {
        items = items.filter(def =>
          def.label.toLowerCase().includes(q)
          || (def.description || "").toLowerCase().includes(q)
          || def.id.toLowerCase().includes(q)
        );
      }

      if (!items.length) {
        const em = document.createElement("div");
        em.className = "empty-hint";
        em.textContent = t("cfgNoMatches");
        listHost.append(em);
        return;
      }

      for (const def of items) {
        const curVal = readConfigValue(cfg, def);
        const isMod = def.id in report.requested;
        const depMissing = Boolean(def.dependsOn && !report.requested[def.dependsOn]);
        const hasConflict = Boolean(isMod && (def.conflictsWith || []).some(ck => ck in report.requested));
        const effHint = getEffectiveHint(def, pobResult);

        const row = document.createElement("div");
        row.className = `cfg-row ${isMod ? "is-modified" : ""} ${hasConflict ? "is-conflict" : ""} ${depMissing ? "is-dep-off" : ""}`;
        row.dataset.cfgId = def.id;

        const info = document.createElement("div");
        const lbl = document.createElement("div");
        lbl.className = "cfg-label";
        lbl.textContent = def.label;
        if (def.dependsOn) {
          const dep = document.createElement("span");
          dep.className = "tag-badge";
          dep.textContent = `Req: ${def.dependsOn}`;
          lbl.append(dep);
        }
        if (hasConflict) {
          const cf = document.createElement("span");
          cf.className = "compat-pill bad";
          cf.textContent = "CONFLICT";
          lbl.append(cf);
        }

        const desc = document.createElement("div");
        desc.className = "cfg-desc";
        desc.textContent = def.description || "";

        const meta = document.createElement("div");
        meta.className = "cfg-meta";
        const src = document.createElement("span");
        src.textContent = `PoB2 key: ${def.pobKey}`;
        meta.append(src);
        if (effHint) {
          const ef = document.createElement("span");
          ef.className = "cfg-eff";
          ef.textContent = effHint;
          meta.append(ef);
        }
        if (depMissing && isMod) {
          const wn = document.createElement("span");
          wn.className = "cfg-warn-txt";
          wn.textContent = `Ignored (enable ${def.dependsOn})`;
          meta.append(wn);
        }
        info.append(lbl, desc, meta);

        const ctrl = document.createElement("div");
        ctrl.className = "cfg-ctrl";

        if (def.type === "boolean") {
          const sw = document.createElement("button");
          sw.type = "button";
          sw.role = "switch";
          sw.className = "poe-switch";
          sw.dataset.cfgToggle = def.id;
          sw.setAttribute("aria-checked", String(Boolean(curVal)));
          sw.setAttribute("aria-label", def.label);
          sw.onclick = () => onPatchConfig(makePatchForOption(def, !curVal));
          ctrl.append(sw);
        } else if (def.type === "select") {
          const sel = document.createElement("select");
          sel.className = "poe-select";
          sel.dataset.cfgSelect = def.id;
          for (const opt of def.options || []) {
            const o = document.createElement("option");
            o.value = String(opt.value);
            o.textContent = opt.label;
            if (String(curVal ?? def.defaultValue) === String(opt.value)) o.selected = true;
            sel.append(o);
          }
          sel.onchange = () => {
            const rawOpt = def.options.find(o => String(o.value) === sel.value);
            onPatchConfig(makePatchForOption(def, rawOpt ? rawOpt.value : sel.value));
          };
          ctrl.append(sel);
        } else if (def.type === "number") {
          const inp = document.createElement("input");
          inp.type = "number";
          inp.className = "poe-input num";
          inp.style.width = "82px";
          inp.dataset.cfgNum = def.id;
          if (def.min != null) inp.min = String(def.min);
          if (def.max != null) inp.max = String(def.max);
          inp.placeholder = def.defaultValue != null ? String(def.defaultValue) : "Auto";
          inp.value = curVal != null && curVal !== "" ? String(curVal) : "";
          inp.onchange = () => onPatchConfig(makePatchForOption(def, inp.value === "" ? null : Number(inp.value)));
          ctrl.append(inp);
        }

        row.append(info, ctrl);
        listHost.append(row);
      }

      // Always append compact Requested / Applied / Effective summary at bottom
      renderDiagnostics(listHost, report, pobResult);
    }

    renderBodyOnly();
  }

  function renderDiagnostics(host, report, pobResult) {
    const grid = document.createElement("div");
    grid.className = "cfg-diag-grid";

    const makeBox = (title, entries) => {
      const b = document.createElement("div");
      b.className = "cfg-diag-box";
      b.innerHTML = `<h4>${title}</h4>`;
      if (!entries.length) {
        const n = document.createElement("div");
        n.style.color = "var(--txt-muted)";
        n.textContent = "—";
        b.append(n);
      } else {
        for (const [k, v] of entries) {
          const r = document.createElement("div");
          r.className = "cfg-kv";
          r.innerHTML = `<span>${k}</span><span>${String(v)}</span>`;
          b.append(r);
        }
      }
      return b;
    };

    const reqEntries = Object.entries(report.requested || {});
    const appEntries = Object.entries(pobResult?.appliedConfig || report.applied || {});
    const effEntries = [];
    if (pobResult?.enemyLevel != null) effEntries.push(["Enemy Level", pobResult.enemyLevel]);
    if (pobResult?.enemyArmour != null) effEntries.push(["Enemy Armour", Math.round(pobResult.enemyArmour)]);
    if (pobResult?.enemyResists) {
      effEntries.push(["Enemy Res F/C/L/Ch", `${pobResult.enemyResists.Fire}/${pobResult.enemyResists.Cold}/${pobResult.enemyResists.Lightning}/${pobResult.enemyResists.Chaos}%`]);
    }
    for (const k of [...(report.unsupported || []), ...(pobResult?.unsupportedConfig || [])]) {
      effEntries.push(["Unsupported", k]);
    }

    grid.append(
      makeBox(t("cfgDiagRequested"), reqEntries),
      makeBox(t("cfgDiagApplied"), appEntries),
      makeBox(t("cfgDiagEffective"), effEntries)
    );
    host.append(grid);
  }

  return { el: root, update };
}
