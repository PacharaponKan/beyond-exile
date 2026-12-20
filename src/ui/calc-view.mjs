// Native PoE2 Calculation Workspace (`Calc` Tab)
// Powered strictly by `buildCalculationResultV1` (core/calc-result.mjs) — PoB2 depth, honest Provenance,
// never replaces Unknown with 0, separates Raw Weapon DPS / Effective Skill DPS / Damage per Use / Projected DPS.

import { PROVENANCE } from "../../core/calc-result.mjs";
import { t } from "../i18n.mjs";

const SUBTABS = [
  { id: "overview", key: "calcTabOverview" },
  { id: "offence", key: "calcTabOffence" },
  { id: "defence", key: "calcTabDefence" },
  { id: "resources", key: "calcTabResources" },
  { id: "diagnostics", key: "calcTabDiag" }
];

function fmtVal(v, suffix = "") {
  if (v == null || v === false || !Number.isFinite(Number(v))) return null;
  return `${Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 })}${suffix}`;
}

function provBadge(prov) {
  const s = document.createElement("span");
  const code = prov || PROVENANCE.UNKNOWN;
  s.className = `prov-badge prov-${code}`;
  s.textContent = code.replace(/_/g, " ");
  return s;
}

export function createCalcView({
  onInspectMetric,
  onSelectMainGroup,
  onRecalc,
  onGoConfig
}) {
  const root = document.createElement("section");
  root.className = "calc-workspace";
  root.setAttribute("aria-label", "Calculation Workspace");

  let activeTab = "overview";
  let lastCtx = null;

  function makeMetricRow({ label, valStr, metricKey = null, prov = null, gold = false, activeKey = null }) {
    const isUnknown = valStr == null;
    const btn = document.createElement(metricKey ? "button" : "div");
    if (metricKey) btn.type = "button";
    btn.className = `calc-metric-row ${metricKey ? "" : "is-static"} ${metricKey && activeKey === metricKey ? "is-active" : ""}`;
    if (metricKey) {
      btn.dataset.calcMetric = metricKey;
      btn.onclick = () => onInspectMetric?.(metricKey);
    }

    const k = document.createElement("span");
    k.className = "calc-metric-k";
    k.textContent = label;
    if (prov) k.append(provBadge(isUnknown && prov === PROVENANCE.POB2_CALCULATED ? PROVENANCE.UNKNOWN : prov));

    const v = document.createElement("span");
    v.className = `calc-metric-v num ${isUnknown ? "is-unknown" : gold ? "is-gold" : ""}`;
    v.textContent = isUnknown ? "Unknown" : valStr;

    btn.append(k, v);
    return btn;
  }

  function makeCard(title, badgeProv = null, fullSpan = false) {
    const card = document.createElement("div");
    card.className = `calc-card ${fullSpan ? "full-span" : ""}`;
    const head = document.createElement("div");
    head.className = "calc-card-head";
    const h = document.createElement("span");
    h.className = "calc-card-title";
    h.textContent = title;
    head.append(h);
    if (badgeProv) head.append(provBadge(badgeProv));
    const body = document.createElement("div");
    body.className = "calc-card-body";
    card.append(head, body);
    return { card, body };
  }

  function renderOverview(container, calcV1, activeKey) {
    const o = calcV1.offense;
    const d = calcV1.defense;
    const r = calcV1.resources;

    // 4-Tile KPI Strip (Raw Weapon DPS vs Effective Skill DPS vs Life/EHP vs Spirit/Mana)
    const strip = document.createElement("div");
    strip.className = "calc-kpi-strip";

    const kpis = [
      {
        key: o.showAverage ? "damagePerUse" : "combinedDps",
        lbl: o.showAverage ? "Damage / Use" : "Combined Skill DPS",
        val: o.showAverage ? fmtVal(o.damagePerUse) : fmtVal(o.combinedDps ?? o.skillDps),
        sub: o.showAverage
          ? `Projected: ${fmtVal(o.projectedDps, " DPS") ?? "Unknown"} (est.)`
          : `Hit: ${fmtVal(o.skillDps) ?? "—"} · DoT: ${fmtVal(o.dotDps) ?? "—"}`,
        prov: o.showAverage ? calcV1.provenance.damagePerUse : calcV1.provenance.combinedDps
      },
      {
        key: "weaponDps",
        lbl: "Raw Weapon DPS",
        val: fmtVal(o.weaponDps?.total),
        sub: o.weaponMeta ? `APS ${fmtVal(o.weaponMeta.aps) ?? "—"} · Local Crit ${fmtVal(o.weaponMeta.crit, "%") ?? "—"}` : "No weapon equipped",
        prov: calcV1.provenance.weaponDps
      },
      {
        key: "ehp",
        lbl: "Effective Hit Pool",
        val: fmtVal(d.totalEhp),
        sub: `Life ${fmtVal(d.life) ?? "—"} · ES ${fmtVal(d.energyShield) ?? "—"}`,
        prov: calcV1.provenance.defense
      },
      {
        key: "mana",
        lbl: "Mana & Spirit",
        val: `${fmtVal(r.mana) ?? "—"} / ${fmtVal(r.spiritUnreserved) ?? "—"}`,
        sub: `Skill Cost ${fmtVal(r.manaCost) ?? "—"} · Regen ${fmtVal(r.manaRegen, "/s") ?? "—"}`,
        prov: calcV1.provenance.resources
      }
    ];

    for (const kp of kpis) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = `calc-kpi-tile ${activeKey === kp.key ? "is-active" : ""}`;
      tile.dataset.calcMetric = kp.key;
      tile.onclick = () => onInspectMetric?.(kp.key);

      const top = document.createElement("div");
      top.className = "calc-kpi-lbl";
      const lblSpan = document.createElement("span");
      lblSpan.textContent = kp.lbl;
      top.append(lblSpan, provBadge(kp.val == null ? PROVENANCE.UNKNOWN : kp.prov));

      const val = document.createElement("div");
      val.className = "calc-kpi-val num";
      val.textContent = kp.val ?? "Unknown";

      const sub = document.createElement("div");
      sub.className = "calc-kpi-sub";
      sub.textContent = kp.sub;

      tile.append(top, val, sub);
      strip.append(tile);
    }
    container.append(strip);

    const grid = document.createElement("div");
    grid.className = "calc-grid";

    // Quick Offence Summary
    const offC = makeCard("Offence Summary", calcV1.provenance.skillDps);
    offC.body.append(
      makeMetricRow({ label: "Raw Weapon DPS (Local)", valStr: fmtVal(o.weaponDps?.total), metricKey: "weaponDps", activeKey }),
      makeMetricRow({ label: "Hit DPS", valStr: fmtVal(o.skillDps), metricKey: "skillDps", gold: true, activeKey }),
      makeMetricRow({ label: "Damage over Time (DoT)", valStr: fmtVal(o.dotDps), metricKey: "dotDps", activeKey }),
      makeMetricRow({ label: "Average Hit Damage", valStr: fmtVal(o.averageDamage), metricKey: "averageDamage", activeKey }),
      makeMetricRow({ label: calcV1.metadata.isSpell ? "Cast Rate" : "Attack Rate", valStr: fmtVal(o.attackOrCastRate, "/s"), metricKey: "aps", activeKey }),
      makeMetricRow({ label: "Effective Crit Chance / Multi", valStr: o.effectiveCritChance != null ? `${fmtVal(o.effectiveCritChance, "%")} · ${fmtVal(o.critMultiplier, "%") ?? "—"}` : null, metricKey: "crit", activeKey }),
      makeMetricRow({ label: "Hit Chance", valStr: fmtVal(o.hitChance, "%"), metricKey: "hitChance", activeKey })
    );

    // Quick Defence Summary
    const defC = makeCard("Defence Summary", calcV1.provenance.defense);
    defC.body.append(
      makeMetricRow({ label: "Maximum Life", valStr: fmtVal(d.life), metricKey: "life", activeKey }),
      makeMetricRow({ label: "Energy Shield", valStr: fmtVal(d.energyShield), metricKey: "es", activeKey }),
      makeMetricRow({ label: "Armour / Phys DR", valStr: d.armour != null ? `${fmtVal(d.armour)} (${fmtVal(d.physicalDamageReduction, "%") ?? "—"})` : null, metricKey: "armour", activeKey }),
      makeMetricRow({ label: "Evasion / Evade Chance", valStr: d.evasion != null ? `${fmtVal(d.evasion)} (${fmtVal(d.evadeChance, "%") ?? "—"})` : null, metricKey: "eva", activeKey }),
      makeMetricRow({ label: "Block Chance", valStr: fmtVal(d.blockChance, "%"), metricKey: "block", activeKey }),
      makeMetricRow({ label: "Resistances (F / C / L / Ch)", valStr: `${fmtVal(d.resistances.Fire, "%") ?? "?"} / ${fmtVal(d.resistances.Cold, "%") ?? "?"} / ${fmtVal(d.resistances.Lightning, "%") ?? "?"} / ${d.chaosInoculation ? "CI" : (fmtVal(d.resistances.Chaos, "%") ?? "?")}`, metricKey: "resistances", activeKey }),
      makeMetricRow({ label: "Effective Hit Pool", valStr: fmtVal(d.totalEhp), metricKey: "ehp", gold: true, activeKey })
    );

    grid.append(offC.card, defC.card);
    container.append(grid);
  }

  function renderOffence(container, calcV1, activeKey) {
    const o = calcV1.offense;
    const grid = document.createElement("div");
    grid.className = "calc-grid";

    // Card 1: Raw Weapon DPS (Explicitly separated from Skill DPS!)
    const wpn = makeCard("Raw Weapon DPS (Main Hand Local)", calcV1.provenance.weaponDps);
    wpn.body.append(
      makeMetricRow({ label: "Total Weapon DPS", valStr: fmtVal(o.weaponDps?.total), metricKey: "weaponDps", gold: true, activeKey }),
      makeMetricRow({ label: "Physical DPS", valStr: fmtVal(o.weaponDps?.physical), metricKey: "weaponDps", activeKey }),
      makeMetricRow({ label: "Elemental DPS", valStr: fmtVal(o.weaponDps?.elemental), metricKey: "weaponDps", activeKey }),
      makeMetricRow({ label: "Chaos DPS", valStr: fmtVal(o.weaponDps?.chaos), metricKey: "weaponDps", activeKey }),
      makeMetricRow({ label: "Local Weapon APS", valStr: fmtVal(o.weaponMeta?.aps, "/s"), metricKey: "weaponDps", activeKey }),
      makeMetricRow({ label: "Local Weapon Crit", valStr: fmtVal(o.weaponMeta?.crit, "%"), metricKey: "weaponDps", activeKey })
    );

    // Card 2: Effective Skill Output
    const sk = makeCard(`Effective Skill Output · ${calcV1.metadata.selectedSkill || "None"}`, calcV1.provenance.skillDps);
    sk.body.append(
      makeMetricRow({ label: "Hit DPS", valStr: fmtVal(o.skillDps), metricKey: "skillDps", gold: true, activeKey }),
      makeMetricRow({ label: "DoT DPS", valStr: fmtVal(o.dotDps), metricKey: "dotDps", activeKey }),
      makeMetricRow({ label: "Damage per Use (Average Mode)", valStr: fmtVal(o.damagePerUse), metricKey: "damagePerUse", prov: calcV1.provenance.damagePerUse, activeKey }),
      makeMetricRow({ label: "Nominal Projected DPS", valStr: fmtVal(o.projectedDps), metricKey: "projectedDps", prov: calcV1.provenance.projectedDps, activeKey }),
      makeMetricRow({ label: "Combined DPS (Hit + DoT)", valStr: fmtVal(o.combinedDps), metricKey: "combinedDps", prov: o.showAverage ? PROVENANCE.UNSUPPORTED : calcV1.provenance.combinedDps, activeKey }),
      makeMetricRow({ label: "Average Hit Damage", valStr: fmtVal(o.averageDamage), metricKey: "averageDamage", activeKey }),
      makeMetricRow({ label: calcV1.metadata.isSpell ? "Cast Rate" : "Attack Rate", valStr: fmtVal(o.attackOrCastRate, "/s"), metricKey: "aps", activeKey }),
      makeMetricRow({ label: "Hit Chance", valStr: fmtVal(o.hitChance, "%"), metricKey: "hitChance", activeKey }),
      makeMetricRow({ label: "Base / Effective Crit Chance", valStr: o.effectiveCritChance != null ? `${fmtVal(o.baseCritChance, "%") ?? "—"} → ${fmtVal(o.effectiveCritChance, "%")}` : null, metricKey: "crit", activeKey }),
      makeMetricRow({ label: "Crit Damage Multiplier", valStr: fmtVal(o.critMultiplier, "%"), metricKey: "crit", activeKey })
    );

    // Card 3: Damage Type Breakdown Table (Real PoB2 hits[])
    const hitsCard = makeCard("Skill Damage Type Breakdown (PoB2 Hits)", calcV1.provenance.skillDps, true);
    if (!o.hits?.length) {
      const empty = document.createElement("div");
      empty.className = "empty-hint";
      empty.textContent = "No hit damage components reported by PoB2 for this skill.";
      hitsCard.body.append(empty);
    } else {
      const tbl = document.createElement("table");
      tbl.className = "calc-table";
      tbl.innerHTML = `
        <thead>
          <tr>
            <th>Damage Type</th>
            <th class="num">Base Range</th>
            <th class="num">Increased</th>
            <th class="num">More</th>
            <th class="num">Final Hit Range</th>
            <th class="num">Average</th>
            <th class="num">Enemy Eff. Mult</th>
          </tr>
        </thead>
        <tbody></tbody>
      `;
      const tb = tbl.querySelector("tbody");
      for (const h of o.hits) {
        const tr = document.createElement("tr");
        tr.style.cursor = "pointer";
        tr.onclick = () => onInspectMetric?.("skillDps");
        tr.innerHTML = `
          <td>${h.hand ? `${h.hand} · ` : ""}${h.kind || "Unknown"}</td>
          <td class="num">${h.high > 0 ? `${fmtVal(h.low)} – ${fmtVal(h.high)}` : "—"}</td>
          <td class="num">${fmtVal(h.inc, "%") ?? "—"}</td>
          <td class="num">${fmtVal(h.more, "%") ?? "—"}</td>
          <td class="num">${h.max > 0 ? `${fmtVal(h.min)} – ${fmtVal(h.max)}` : "—"}</td>
          <td class="num">${fmtVal(h.avg) ?? "—"}</td>
          <td class="num">${h.factor != null ? `×${fmtVal(h.factor)}` : "—"}</td>
        `;
        tb.append(tr);
      }
      hitsCard.body.append(tbl);
    }

    // Card 4: Damage Conversion & Enemy Mitigation
    const conv = makeCard("Damage Conversion & Enemy Mitigation", calcV1.provenance.skillDps, true);
    if (o.conversion?.length) {
      for (const c of o.conversion) {
        conv.body.append(makeMetricRow({ label: `Conversion: ${c.from} → ${c.to}`, valStr: fmtVal(c.fraction * 100, "%") }));
      }
    } else {
      conv.body.append(makeMetricRow({ label: "Damage Conversion", valStr: "None active" }));
    }
    const ec = calcV1.metadata.enemyContext;
    conv.body.append(
      makeMetricRow({ label: "Enemy Level", valStr: fmtVal(ec?.level) }),
      makeMetricRow({ label: "Enemy Armour", valStr: fmtVal(ec?.armour) }),
      makeMetricRow({
        label: "Effective Enemy Resists (F / C / L / Ch)",
        valStr: ec?.resists
          ? `${fmtVal(ec.resists.Fire, "%") ?? "?"} / ${fmtVal(ec.resists.Cold, "%") ?? "?"} / ${fmtVal(ec.resists.Lightning, "%") ?? "?"} / ${fmtVal(ec.resists.Chaos, "%") ?? "?"}`
          : null
      })
    );

    grid.append(wpn.card, sk.card, hitsCard.card, conv.card);
    container.append(grid);
  }

  function renderDefence(container, calcV1, activeKey) {
    const d = calcV1.defense;
    const r = calcV1.resources;
    const grid = document.createElement("div");
    grid.className = "calc-grid";

    const pool = makeCard("Life, Energy Shield & Mitigation", calcV1.provenance.defense);
    pool.body.append(
      makeMetricRow({ label: "Maximum Life", valStr: fmtVal(d.life), metricKey: "life", gold: true, activeKey }),
      makeMetricRow({ label: "Increased Maximum Life (Tree)", valStr: fmtVal(d.lifeInc, "%"), metricKey: "life", activeKey }),
      makeMetricRow({ label: "Life Regeneration", valStr: fmtVal(r.lifeRegen, "/s"), metricKey: "life", activeKey }),
      makeMetricRow({ label: "Energy Shield", valStr: fmtVal(d.energyShield), metricKey: "es", activeKey }),
      makeMetricRow({ label: "Energy Shield Regen", valStr: fmtVal(r.esRegen, "/s"), metricKey: "es", activeKey }),
      makeMetricRow({ label: "Armour", valStr: fmtVal(d.armour), metricKey: "armour", activeKey }),
      makeMetricRow({ label: "Estimated Physical DR", valStr: fmtVal(d.physicalDamageReduction, "%"), metricKey: "physDr", activeKey }),
      makeMetricRow({ label: "Evasion Rating", valStr: fmtVal(d.evasion), metricKey: "eva", activeKey }),
      makeMetricRow({ label: "Evade Chance", valStr: fmtVal(d.evadeChance, "%"), metricKey: "eva", activeKey }),
      makeMetricRow({ label: "Block Chance", valStr: fmtVal(d.blockChance, "%"), metricKey: "block", activeKey }),
      makeMetricRow({ label: "Effective Hit Pool (PoB2)", valStr: fmtVal(d.totalEhp), metricKey: "ehp", gold: true, activeKey })
    );

    const resCard = makeCard("Resistances & Max Hit Taken", calcV1.provenance.defense);
    resCard.body.append(
      makeMetricRow({ label: "Fire Resistance", valStr: fmtVal(d.resistances.Fire, "%"), metricKey: "fireRes", activeKey }),
      makeMetricRow({ label: "Cold Resistance", valStr: fmtVal(d.resistances.Cold, "%"), metricKey: "coldRes", activeKey }),
      makeMetricRow({ label: "Lightning Resistance", valStr: fmtVal(d.resistances.Lightning, "%"), metricKey: "lightRes", activeKey }),
      makeMetricRow({ label: "Chaos Resistance", valStr: d.chaosInoculation ? "Immune (CI)" : fmtVal(d.resistances.Chaos, "%"), metricKey: "chaosRes", activeKey }),
      makeMetricRow({ label: "Max Physical Hit Taken", valStr: fmtVal(d.maxHitTaken.Physical), metricKey: "ehp", activeKey }),
      makeMetricRow({ label: "Max Fire Hit Taken", valStr: fmtVal(d.maxHitTaken.Fire), metricKey: "ehp", activeKey }),
      makeMetricRow({ label: "Max Cold Hit Taken", valStr: fmtVal(d.maxHitTaken.Cold), metricKey: "ehp", activeKey }),
      makeMetricRow({ label: "Max Lightning Hit Taken", valStr: fmtVal(d.maxHitTaken.Lightning), metricKey: "ehp", activeKey }),
      makeMetricRow({ label: "Max Chaos Hit Taken", valStr: d.chaosInoculation ? "Immune (CI)" : fmtVal(d.maxHitTaken.Chaos), metricKey: "ehp", activeKey }),
      makeMetricRow({ label: "Movement Speed Modifier", valStr: fmtVal(d.movementSpeedMod, "%"), metricKey: "move", activeKey }),
      makeMetricRow({ label: "Accuracy Rating", valStr: fmtVal(d.accuracy), metricKey: "hitChance", activeKey }),
      makeMetricRow({ label: "Presence Radius", valStr: fmtVal(d.presenceRadius, "m") })
    );

    grid.append(pool.card, resCard.card);
    container.append(grid);
  }

  function renderResources(container, calcV1, activeKey) {
    const r = calcV1.resources;
    const ch = calcV1.character;
    const grid = document.createElement("div");
    grid.className = "calc-grid";

    const manaCard = makeCard("Mana & Skill Costs", calcV1.provenance.resources);
    manaCard.body.append(
      makeMetricRow({ label: "Maximum Mana", valStr: fmtVal(r.mana), metricKey: "mana", gold: true, activeKey }),
      makeMetricRow({ label: "Mana Cost per Use", valStr: fmtVal(r.manaCost), metricKey: "mana", activeKey }),
      makeMetricRow({ label: "Mana Cost per Second", valStr: fmtVal(r.manaPerSecond, "/s"), metricKey: "mana", activeKey }),
      makeMetricRow({ label: "Mana Regeneration", valStr: fmtVal(r.manaRegen, "/s"), metricKey: "mana", activeKey }),
      makeMetricRow({ label: "Life Regeneration", valStr: fmtVal(r.lifeRegen, "/s"), metricKey: "life", activeKey }),
      makeMetricRow({ label: "Energy Shield Regen", valStr: fmtVal(r.esRegen, "/s"), metricKey: "es", activeKey })
    );

    const spiritCard = makeCard("Spirit & Attributes", calcV1.provenance.resources);
    spiritCard.body.append(
      makeMetricRow({ label: "Total Spirit", valStr: fmtVal(r.spirit), metricKey: "spirit", gold: true, activeKey }),
      makeMetricRow({ label: "Reserved Spirit", valStr: fmtVal(r.spiritReserved), metricKey: "spirit", activeKey }),
      makeMetricRow({ label: "Unreserved Spirit", valStr: fmtVal(r.spiritUnreserved), metricKey: "spirit", activeKey }),
      makeMetricRow({ label: "Strength", valStr: fmtVal(ch.strength), metricKey: "strength", activeKey }),
      makeMetricRow({ label: "Dexterity", valStr: fmtVal(ch.dexterity), metricKey: "dex", activeKey }),
      makeMetricRow({ label: "Intelligence", valStr: fmtVal(ch.intelligence), metricKey: "int", activeKey })
    );

    grid.append(manaCard.card, spiritCard.card);
    container.append(grid);
  }

  function renderDiagnostics(container, calcV1, treeGraph) {
    const grid = document.createElement("div");
    grid.className = "calc-grid";

    const provCard = makeCard("Engine Provenance & Completeness", calcV1.completeness);
    provCard.body.append(
      makeMetricRow({ label: "Engine", valStr: calcV1.metadata.engineVersion }),
      makeMetricRow({ label: "Game Data Version", valStr: calcV1.metadata.gameDataVersion }),
      makeMetricRow({ label: "PoB2 Source Commit", valStr: calcV1.metadata.pobCommit }),
      makeMetricRow({ label: "Request ID", valStr: calcV1.metadata.requestId || "—" }),
      makeMetricRow({ label: "Compute Duration", valStr: calcV1.metadata.durationMs != null ? `${calcV1.metadata.durationMs} ms` : null }),
      makeMetricRow({ label: "Completeness", valStr: calcV1.completeness, prov: calcV1.completeness })
    );

    const issuesCard = makeCard("Calculation Diagnostics & Warnings", calcV1.completeness);
    const diag = calcV1.diagnostics;
    let issueCount = 0;

    for (const u of diag.unparsedItems || []) {
      issueCount++;
      const d = document.createElement("div");
      d.className = "insp-diag-item";
      d.textContent = `Unparsed Item (${u.slot} — ${u.name}): ${(u.lines || []).map(x => x.line).join(" | ")}`;
      issuesCard.body.append(d);
    }
    for (const s of diag.incompatibleSupports || []) {
      issueCount++;
      const d = document.createElement("div");
      d.className = "insp-diag-item";
      d.textContent = `Incompatible Support: ${s.name}`;
      issuesCard.body.append(d);
    }
    for (const nc of diag.unsupportedNodeChoices || []) {
      issueCount++;
      const d = document.createElement("div");
      d.className = "insp-diag-item";
      d.textContent = `Unsupported Non-Attribute Passive Choice: ${nc.name || `#${nc.nodeId}`} (choice ${nc.choice})`;
      issuesCard.body.append(d);
    }
    for (const w of calcV1.metadata.configWarnings || []) {
      issueCount++;
      const d = document.createElement("div");
      d.className = "insp-diag-item";
      d.textContent = `Config Warning: ${w}`;
      issuesCard.body.append(d);
    }
    if (!issueCount) {
      const ok = document.createElement("div");
      ok.className = "empty-hint";
      ok.textContent = "No unparsed items, incompatible supports, or unsupported passive choices detected for this calculation.";
      issuesCard.body.append(ok);
    }

    const limCard = makeCard("Known Engine & Data Limitations (Honest Research Ledger)", PROVENANCE.PARTIAL, true);
    const lims = [
      `Passive Tree Seed Drift: ${treeGraph?.knownLimitations?.seedDriftNodes ?? 22} nodes differ between legacy 4,987-node seed and PoB2 2e216b1 (${treeGraph?.counts?.nodes ?? 5009} nodes). Preserved without synthetic merging.`,
      `Unsupported Non-Attribute Ascendancy/Choice Variants: ${treeGraph?.knownLimitations?.unsupportedNonAttributeVariants ?? 23} nodes flagged explicitly in the Passive Tree.`,
      "X01 (Skill Damage Scaling) — OPEN: PoB2 calculation output is tagged pob2_calculated, never auto-promoted to in_game_verified.",
      "X03 (Penetration / Exposure) — OPEN: Requires live in-game verification across all boss resistance states.",
      "X04 (Critical Strike Formula) — OPEN: In-game critical formula confirmation remains open."
    ];
    for (const line of lims) {
      const d = document.createElement("div");
      d.className = "insp-diag-item";
      d.textContent = line;
      limCard.body.append(d);
    }

    grid.append(provCard.card, issuesCard.card, limCard.card);
    container.append(grid);
  }

  function update(ctx) {
    lastCtx = ctx;
    const { build, calcV1, selection, engineState, isStale, treeGraph } = ctx;
    root.replaceChildren();

    // Top Context Bar
    const bar = document.createElement("div");
    bar.className = "calc-context-bar";
    const left = document.createElement("div");
    left.className = "calc-ctx-left";

    const skLbl = document.createElement("span");
    skLbl.className = "calc-ctx-label";
    skLbl.textContent = t("calcActiveSkill");

    const skSel = document.createElement("select");
    skSel.className = "poe-select";
    skSel.id = "calc-skill-select";
    const groups = build.skills?.groups || [];
    if (!groups.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "— No Skills —";
      skSel.append(opt);
    } else {
      for (const g of groups) {
        const opt = document.createElement("option");
        opt.value = g.id;
        opt.textContent = `${g.gems?.[0]?.name || "Skill"} (Lv.${g.gems?.[0]?.level || 1})${g.activePartName ? ` · ${g.activePartName}` : ""}`;
        if (g.id === build.skills.mainGroupId) opt.selected = true;
        skSel.append(opt);
      }
    }
    skSel.onchange = () => onSelectMainGroup?.(skSel.value || null);

    const wsTag = document.createElement("span");
    wsTag.className = "tree-counter";
    wsTag.innerHTML = `<span>${t("wsLabel")}</span><strong>${build.equipment.activeWeaponSet === 2 ? "II" : "I"}</strong>`;

    const enemyLv = calcV1?.metadata?.enemyContext?.level ?? build.config?.enemyLevel ?? build.character.level;
    const enemyTag = document.createElement("button");
    enemyTag.type = "button";
    enemyTag.className = "btn-iron compact";
    enemyTag.textContent = `Enemy Lv.${enemyLv ?? "?"}${build.config?.enemyType ? ` · ${build.config.enemyType}` : ""}`;
    enemyTag.onclick = () => onGoConfig?.();

    left.append(skLbl, skSel, wsTag, enemyTag);

    const right = document.createElement("div");
    right.className = "calc-ctx-right";
    if (isStale || engineState === "calculating") {
      const stale = document.createElement("span");
      stale.className = "calc-stale-banner";
      stale.id = "calc-stale-banner";
      stale.textContent = "⟳ Recalculating — displaying previous result (Stale)";
      right.append(stale);
    }
    if (calcV1?.valid) {
      right.append(provBadge(calcV1.completeness));
    }
    const btnRecalc = document.createElement("button");
    btnRecalc.type = "button";
    btnRecalc.className = "btn-iron compact";
    btnRecalc.textContent = t("ovRecalc");
    btnRecalc.onclick = () => onRecalc?.();
    right.append(btnRecalc);

    bar.append(left, right);
    root.append(bar);

    // 5 Category Sub-tabs
    const tabBar = document.createElement("div");
    tabBar.className = "calc-tabs";
    tabBar.setAttribute("role", "tablist");
    for (const st of SUBTABS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "calc-tab-btn";
      b.dataset.calcTab = st.id;
      b.id = `calc-tab-${st.id}`;
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(activeTab === st.id));
      b.textContent = t(st.key);
      b.onclick = () => {
        activeTab = st.id;
        if (lastCtx) update(lastCtx);
      };
      tabBar.append(b);
    }
    root.append(tabBar);

    const body = document.createElement("div");
    body.style.display = "flex";
    body.style.flexDirection = "column";
    body.style.gap = "12px";

    if (!calcV1 || !calcV1.valid) {
      const empty = document.createElement("div");
      empty.className = "empty-hint";
      empty.textContent = engineState === "loading" || engineState === "calculating"
        ? "Waiting for PoB2 WASM Engine calculation…"
        : "No valid PoB2 calculation output available yet.";
      body.append(empty);
      root.append(body);
      return;
    }

    const activeKey = selection?.kind === "metric" ? selection.key : null;
    if (activeTab === "overview") renderOverview(body, calcV1, activeKey);
    else if (activeTab === "offence") renderOffence(body, calcV1, activeKey);
    else if (activeTab === "defence") renderDefence(body, calcV1, activeKey);
    else if (activeTab === "resources") renderResources(body, calcV1, activeKey);
    else if (activeTab === "diagnostics") renderDiagnostics(body, calcV1, treeGraph);

    root.append(body);
  }

  return {
    el: root,
    update,
    setTab: tabId => { activeTab = tabId; if (lastCtx) update(lastCtx); },
    getTab: () => activeTab
  };
}
