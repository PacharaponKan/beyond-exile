// Real Item Stat Diff helper for Shift Compare tooltips.
// Compares parsed item stats honestly — never invents missing metrics.

export function compareParsedItems(candidate, equipped) {
  const rows = [];
  const push = (label, cVal, eVal, unit = "", digits = 1) => {
    if (cVal == null && eVal == null) return;
    const c = Number(cVal ?? 0);
    const e = Number(eVal ?? 0);
    const diff = c - e;
    const pct = e > 0 ? ((c - e) / e) * 100 : null;
    rows.push({
      label,
      candidate: cVal == null ? null : c,
      equipped: eVal == null ? null : e,
      diff,
      pct,
      unit,
      digits
    });
  };

  // Weapon metrics
  if (candidate?.weaponDps || equipped?.weaponDps) {
    push("Weapon DPS", candidate?.weaponDps?.total, equipped?.weaponDps?.total, "", 1);
    push("Physical DPS", candidate?.weaponDps?.physical, equipped?.weaponDps?.physical, "", 1);
    push("Elemental DPS", candidate?.weaponDps?.elemental, equipped?.weaponDps?.elemental, "", 1);
    push("Chaos DPS", candidate?.weaponDps?.chaos, equipped?.weaponDps?.chaos, "", 1);
    push("Attacks / s", candidate?.aps, equipped?.aps, "", 2);
    push("Crit Chance", candidate?.crit, equipped?.crit, "%", 2);
  }

  // Defensive metrics
  push("Armour", candidate?.armour, equipped?.armour, "", 0);
  push("Evasion", candidate?.evasion, equipped?.evasion, "", 0);
  push("Energy Shield", candidate?.energyShield, equipped?.energyShield, "", 0);
  push("Block Chance", candidate?.block, equipped?.block, "%", 0);

  // Common key explicit stats parsed cleanly
  const extractStat = (item, re) => {
    if (!item) return null;
    let total = 0;
    let found = false;
    for (const m of [...item.runes, ...item.enchants, ...item.implicits, ...item.explicits]) {
      const hit = m.text.match(re);
      if (hit) {
        total += Number(hit[1]);
        found = true;
      }
    }
    return found ? total : null;
  };

  push("Max Life", extractStat(candidate, /([+-]?\d+)\s*(?:\([\d.-]+\))?\s*to maximum Life/i), extractStat(equipped, /([+-]?\d+)\s*(?:\([\d.-]+\))?\s*to maximum Life/i), "", 0);
  push("Max Mana", extractStat(candidate, /([+-]?\d+)\s*(?:\([\d.-]+\))?\s*to maximum Mana/i), extractStat(equipped, /([+-]?\d+)\s*(?:\([\d.-]+\))?\s*to maximum Mana/i), "", 0);
  push("Fire Res", extractStat(candidate, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*to Fire Resistance/i), extractStat(equipped, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*to Fire Resistance/i), "%", 0);
  push("Cold Res", extractStat(candidate, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*to Cold Resistance/i), extractStat(equipped, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*to Cold Resistance/i), "%", 0);
  push("Lightning Res", extractStat(candidate, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*to Lightning Resistance/i), extractStat(equipped, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*to Lightning Resistance/i), "%", 0);
  push("Chaos Res", extractStat(candidate, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*to Chaos Resistance/i), extractStat(equipped, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*to Chaos Resistance/i), "%", 0);
  push("Move Speed", extractStat(candidate, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*increased Movement Speed/i), extractStat(equipped, /([+-]?\d+)%\s*(?:\([\d.-]+\))?\s*increased Movement Speed/i), "%", 0);
  push("Spirit", extractStat(candidate, /([+-]?\d+)\s*(?:\([\d.-]+\))?\s*to Spirit/i), extractStat(equipped, /([+-]?\d+)\s*(?:\([\d.-]+\))?\s*to Spirit/i), "", 0);

  return rows;
}
