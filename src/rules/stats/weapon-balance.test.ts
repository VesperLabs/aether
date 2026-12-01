import { describe, expect, it } from "vitest";
import { ITEM_CATALOG, ItemBuilder, PREVIEW_DICE, type Item } from "@/content";
import { getChargeTime, rollAttack } from "@/rules/combat";
import { calculateStats, getBaseStats, npcStats, type StatBag } from "./index";

/*
 * Every melee weapon family against the others: damage per second charging every hit fully, at
 * each tier, worn at its tier's level against a same-level mob, fists and strength included. They
 * differ in how they tap (min damage, swing speed) and in reach, not in their charged damage.
 * Spell weapons (wand, staff) trade damage for spell power and are left out, and reach weapons
 * (spear) pay for it in damage, as bows do.
 */

const SAMPLES = 4000;
const SPELL_FAMILIES = ["wand", "staff"];
const REACH_FAMILIES = ["spear"];
/**
 * No family may stray further than this from the tier's median damage per second. Families are
 * tuned to about the same; what's left is whole-number rounding of small tier 1 damage.
 */
const MAX_SPREAD = 0.12;
/** Who would wield it: dexterity weapons go to a rogue, the rest to a warrior. */
const WIELDER: Record<string, string> = {
  dagger: "rogue",
  fist: "rogue",
  scimitar: "rogue",
  scythe: "rogue",
};

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Damage per second fully charging every hit (`charge` 1), or tapping as fast as it swings (0). */
function damagePerSecond(def: StatBag, charge = 1): number {
  const level = Number(def.requirements?.level ?? 1);
  const charClass = WIELDER[def.base] ?? "warrior";
  const weapon = ItemBuilder.buildItem(PREVIEW_DICE, def.key) as Item;
  const player = calculateStats(
    {
      baseStats: getBaseStats({ level, charClass }),
      stats: {},
      equipment: { handRight: weapon },
      activeItemSlots: ["handRight"],
    },
    true,
  ).stats;
  const mob = npcStats({ baseStats: { level }, charClass: "warrior" });
  const rng = seeded(7);
  let total = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const roll = rollAttack(player, mob, undefined, rng, charge);
    if (roll.outcome === "hit") total += roll.totalDamage;
  }
  /* Held that much of the charge, released, then the next: the charge, or the swing if longer */
  const cycle = Math.max(getChargeTime(player) * charge, player.attackDelay);
  return (total / SAMPLES / cycle) * 1000;
}

const weapons = (Object.values(ITEM_CATALOG) as StatBag[]).filter(
  (def) =>
    def.type === "weapon" &&
    def.rarity === "common" &&
    ![...SPELL_FAMILIES, ...REACH_FAMILIES].includes(def.base),
);

describe("weapon balance", () => {
  for (const tier of [1, 2, 3]) {
    it(`keeps every melee family near the median at tier ${tier}`, () => {
      const rows = weapons
        .filter((def) => def.tier === tier)
        .map((def) => ({ key: def.key, dps: damagePerSecond(def) }));
      const sorted = rows.map((r) => r.dps).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      if (process.env.BALANCE) console.table(rows);
      for (const { key, dps } of rows) {
        expect(
          Math.abs(dps / median - 1),
          `${key}: ${dps.toFixed(1)} vs ${median.toFixed(1)}`,
        ).toBeLessThanOrEqual(MAX_SPREAD);
      }
    });
  }

  /*
   * Every weapon, ranged too, but spell weapons: the charge is the point, so spamming taps must
   * never pay better. A wand has no damage of its own, so its hits are all the 1 every hit does.
   */
  const allWeapons = (Object.values(ITEM_CATALOG) as StatBag[]).filter(
    (def) =>
      ["weapon", "bow", "crossbow"].includes(def.type) &&
      def.rarity === "common" &&
      !SPELL_FAMILIES.includes(def.base),
  );
  for (const tier of [1, 2, 3, 4, 5, 6]) {
    it(`never lets tapping out-damage charging at tier ${tier}`, () => {
      for (const def of allWeapons.filter((d) => d.tier === tier)) {
        const tap = damagePerSecond(def, 0);
        const full = damagePerSecond(def, 1);
        expect(tap, `${def.key}: tap ${tap.toFixed(1)} vs full ${full.toFixed(1)}`).toBeLessThan(
          full,
        );
      }
    });
  }
});
