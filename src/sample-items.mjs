// Authentic PoE2 sample items loaded ONLY through Build Store v2 + real item-parser.
// `rune-barb.txt` is copied verbatim from engine regression fixture (real Ctrl+Alt+C export).
// Additional starter items below are minimal valid PoE2 item-text examples for interactive
// testing of Weapon Set I/II swap, 12x12 Stash highlight search, Drag & Drop, and Shift Compare.

export async function loadSampleItems(runeBarb = "") {
  if (!runeBarb) try {
    const r = await fetch("./data/samples/rune-barb.txt");
    if (r.ok) runeBarb = await r.text();
  } catch {}

  const samples = {
    equipped: {
      "Weapon 1": {
        id: "smp-rune-barb",
        label: "Rune Barb",
        raw: runeBarb || `Item Class: Two Hand Swords\nRarity: Rare\nRune Barb\nDread Longsword\n--------\nQuality: +5% (augmented)\nPhysical Damage: 93-185 (augmented)\nLightning Damage: 11-178 (lightning)\nCritical Hit Chance: 6.80% (augmented)\nAttacks per Second: 1.44 (augmented)\n--------\nRequires: Level 61, 60 Str, 42 Dex\n--------\nItem Level: 70\n--------\n14% increased Physical Damage (rune)\nAdds 1 to 10 Lightning Damage (rune)\n--------\n{ Implicit Modifier }\nIntimidate enemies in your Presence on kill\n--------\n{ Prefix Modifier "Discharging" (Tier: 3) — Damage, Elemental, Lightning, Attack }\nAdds 10(1-12) to 168(154-212) Lightning Damage\n{ Prefix Modifier "Reaver's" (Tier: 6) — Damage, Physical, Attack }\n25(25-34)% increased Physical Damage\n+52(47-72) to Accuracy Rating\n{ Prefix Modifier "Polished" (Tier: 7) — Damage, Physical, Attack }\nAdds 10(7-11) to 15(14-21) Physical Damage\n{ Suffix Modifier "of Enveloping" (Tier: 5) — Mana }\nGain 12(10-14) Mana per enemy killed\n{ Suffix Modifier "of Fame" (Tier: 3) — Attack, Speed }\n20(20-22)% increased Attack Speed\n{ Suffix Modifier "of Disaster" (Tier: 4) — Attack, Critical }\n36(27-36)% increased Critical Hit Chance`
      },
      "Weapon 1 Swap": {
        id: "smp-iron-bow",
        label: "Stormstring",
        raw: `Item Class: Bows
Rarity: Rare
Stormstring
Gemini Bow
--------
Quality: +20% (augmented)
Physical Damage: 64-138 (augmented)
Cold Damage: 18-42 (cold)
Critical Hit Chance: 5.50%
Attacks per Second: 1.56 (augmented)
--------
Requires: Level 65, 118 Dex
--------
Item Level: 74
--------
{ Implicit Modifier }
Bow Attacks fire an additional Arrow
--------
{ Prefix Modifier "Heavy" (Tier: 4) — Damage, Physical, Attack }
68(60-74)% increased Physical Damage
{ Prefix Modifier "Icy" (Tier: 5) — Damage, Elemental, Cold, Attack }
Adds 18(15-22) to 42(38-48) Cold Damage
{ Suffix Modifier "of Quickness" (Tier: 4) — Attack, Speed }
18(16-20)% increased Attack Speed`
      },
      "Helmet": {
        id: "smp-helm",
        label: "Dusk Crown",
        raw: `Item Class: Helmets
Rarity: Rare
Dusk Crown
Kamasan Tiara
--------
Energy Shield: 196 (augmented)
--------
Requires: Level 65, 92 Int
--------
Item Level: 76
--------
{ Prefix Modifier "Unfaltering" (Tier: 3) — Defences, Energy Shield }
62(56-68)% increased Energy Shield
{ Prefix Modifier "Hale" (Tier: 4) — Life }
+78(70-84) to maximum Life
{ Suffix Modifier "of the Tempest" (Tier: 3) — Elemental, Lightning, Resistance }
+34(31-35)% to Lightning Resistance
{ Suffix Modifier "of the Walrus" (Tier: 4) — Elemental, Cold, Resistance }
+27(26-30)% to Cold Resistance`
      },
      "Body Armour": {
        id: "smp-body",
        label: "Brimstone Guardian",
        raw: `Item Class: Body Armours
Rarity: Rare
Brimstone Guardian
Altar Robe
--------
Quality: +20% (augmented)
Energy Shield: 412 (augmented)
--------
Requires: Level 72, 118 Int
--------
Item Level: 81
--------
{ Prefix Modifier "Resplendent" (Tier: 2) — Defences, Energy Shield }
88(80-94)% increased Energy Shield
{ Prefix Modifier "Athlete's" (Tier: 3) — Life }
+102(95-110) to maximum Life
{ Prefix Modifier "Glorious" (Tier: 4) — Spirit }
+38(32-42) to Spirit
{ Suffix Modifier "of the Volcano" (Tier: 2) — Elemental, Fire, Resistance }
+39(36-40)% to Fire Resistance
{ Suffix Modifier "of the Storm" (Tier: 3) — Elemental, Lightning, Resistance }
+33(31-35)% to Lightning Resistance`
      },
      "Boots": {
        id: "smp-boots",
        label: "Gale Striders",
        raw: `Item Class: Boots
Rarity: Magic
Gale Striders
Embossed Boots
--------
Evasion Rating: 142
--------
Requires: Level 58, 74 Dex
--------
Item Level: 68
--------
{ Prefix Modifier "Cheetah's" (Tier: 2) — Speed }
30(25-30)% increased Movement Speed
{ Suffix Modifier "of the Penguin" (Tier: 4) — Elemental, Cold, Resistance }
+28(26-30)% to Cold Resistance`
      },
      "Belt": {
        id: "smp-belt",
        label: "Midnight Braid",
        raw: `Item Class: Belts
Rarity: Unique
Midnight Braid
Rawhide Belt
--------
Requires: Level 42
--------
Item Level: 65
--------
{ Implicit Modifier }
24% increased Flask Life Recovery rate
--------
+32(20-40) to maximum Mana
+8(5-10)% to all Elemental Resistances
50% of Damage taken Recouped as Mana
CORRUPTED`
      }
    },
    stash: [
      {
        id: "st-sword-2",
        label: "Tempest Fang",
        raw: `Item Class: Two Hand Swords
Rarity: Rare
Tempest Fang
Dread Longsword
--------
Quality: +20% (augmented)
Physical Damage: 122-236 (augmented)
Lightning Damage: 18-192 (lightning)
Critical Hit Chance: 7.40% (augmented)
Attacks per Second: 1.52 (augmented)
--------
Requires: Level 65, 60 Str, 42 Dex
--------
Item Level: 80
--------
{ Implicit Modifier }
+24% to Accuracy Rating
--------
{ Prefix Modifier "Cruel" (Tier: 2) — Damage, Physical, Attack }
96(85-104)% increased Physical Damage
{ Prefix Modifier "Electrocution" (Tier: 2) — Damage, Elemental, Lightning, Attack }
Adds 18(12-22) to 192(170-220) Lightning Damage
{ Suffix Modifier "of Celebration" (Tier: 2) — Attack, Speed }
26(23-26)% increased Attack Speed
{ Suffix Modifier "of Incision" (Tier: 3) — Attack, Critical }
42(37-46)% increased Critical Hit Chance`
      },
      {
        id: "st-gloves-1",
        label: "Ashen Grips",
        raw: `Item Class: Gloves
Rarity: Rare
Ashen Grips
Moulded Mitts
--------
Armour: 148 (augmented)
--------
Requires: Level 65, 68 Str
--------
Item Level: 75
--------
{ Prefix Modifier "Stalwart" (Tier: 4) — Life }
+72(65-79) to maximum Life
{ Prefix Modifier "Flaring" (Tier: 5) — Physical, Attack }
Adds 6 to 11 Physical Damage to Attacks
{ Suffix Modifier "of the Magma" (Tier: 3) — Elemental, Fire, Resistance }
+32(31-35)% to Fire Resistance
{ Suffix Modifier "of Skill" (Tier: 5) — Attack, Speed }
11(9-12)% increased Attack Speed`
      },
      {
        id: "st-ring-1",
        label: "Sol Band",
        raw: `Item Class: Rings
Rarity: Rare
Sol Band
Ruby Ring
--------
Requires: Level 56
--------
Item Level: 73
--------
{ Implicit Modifier }
+26% to Fire Resistance
--------
{ Prefix Modifier "Stout" (Tier: 4) — Life }
+64(60-69) to maximum Life
{ Prefix Modifier "Azure" (Tier: 5) — Mana }
+58(50-65) to maximum Mana
{ Suffix Modifier "of the Lightning" (Tier: 3) — Elemental, Lightning, Resistance }
+31(31-35)% to Lightning Resistance
{ Suffix Modifier "of the Kaleidoscope" (Tier: 4) — Elemental, Resistance }
+12(11-14)% to all Elemental Resistances`
      },
      {
        id: "st-amulet-1",
        label: "Astral Locket",
        raw: `Item Class: Amulets
Rarity: Rare
Astral Locket
Solar Amulet
--------
Requires: Level 62
--------
Item Level: 78
--------
{ Implicit Modifier }
+14 to Spirit
--------
{ Prefix Modifier "Vigorous" (Tier: 3) — Life }
+78(70-84) to maximum Life
{ Prefix Modifier "Inspiring" (Tier: 3) — Spirit }
+35(32-42) to Spirit
{ Suffix Modifier "of the Bear" (Tier: 4) — Attribute }
+22(18-24) to Strength
{ Suffix Modifier "of the Fox" (Tier: 4) — Attribute }
+21(18-24) to Dexterity`
      },
      {
        id: "st-boots-2",
        label: "Windstep Greaves",
        raw: `Item Class: Boots
Rarity: Rare
Windstep Greaves
Silk Slippers
--------
Energy Shield: 118 (augmented)
--------
Requires: Level 67, 88 Int
--------
Item Level: 79
--------
{ Prefix Modifier "Gazelle's" (Tier: 1) — Speed }
35(30-35)% increased Movement Speed
{ Prefix Modifier "Healthy" (Tier: 4) — Life }
+68(60-74) to maximum Life
{ Suffix Modifier "of the Blizzard" (Tier: 2) — Elemental, Cold, Resistance }
+38(36-40)% to Cold Resistance
{ Suffix Modifier "of the Exile" (Tier: 3) — Chaos, Resistance }
+24(21-25)% to Chaos Resistance`
      },
      {
        id: "st-shield-1",
        label: "Iron Bastion",
        raw: `Item Class: Shields
Rarity: Normal
Iron Bastion
Rampart Tower Shield
--------
Armour: 245
Chance to Block: 26%
--------
Requires: Level 52, 95 Str
--------
Item Level: 60`
      },
      {
        id: "st-ring-2",
        label: "Polcirkeln",
        raw: `Item Class: Rings
Rarity: Unique
Polcirkeln
Sapphire Ring
--------
Requires: Level 24
--------
Item Level: 70
--------
{ Implicit Modifier }
+25% to Cold Resistance
--------
24(20-30)% increased Cold Damage
+52(40-60) to maximum Mana
+14(10-15) to Strength
Enemies Chilled by your Hits can be Shattered as though Frozen`
      },
      {
        id: "st-bow-unique",
        label: "Death's Harp",
        raw: `Item Class: Bows
Rarity: Unique
Death's Harp
Dualstring Bow
--------
Quality: +20% (augmented)
Physical Damage: 23-42 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.15
--------
Requires: Level 28, 52 Dex
--------
Item Level: 68
--------
{ Implicit Modifier }
Bow Attacks fire an additional Arrow
--------
+23(20-25)% to Critical Damage Bonus
Gain 25(20-30) Life per Enemy Killed
Gain 15(12-18) Mana per Enemy Killed`
      }
    ]
  };
  return samples;
}
