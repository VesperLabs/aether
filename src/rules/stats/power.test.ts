import { describe, expect, it } from "vitest";
import { ITEM_CATALOG, ItemBuilder, PREVIEW_DICE, tierLevel, type Item } from "@/content";
import { rollAttack } from "@/rules/combat";
import { calculateStats, getBaseStats, type StatBag } from "./rules";
import { npcStats } from "./npc";
import { defenseReduction, DEFENSE_PER_POWER } from "./power";

/*
 * The balance table: a player against a same-level mob, naked and in the best common gear they
 * could wear. Run it to see the numbers while tuning (`BALANCE=1 npx vitest run src/rules/stats/power --silent=false`).
 */

/** The highest weapon tier made so far: past its levels, nobody has gear to keep up. */
const TOP_TIER = Math.max(
  ...Object.values(ITEM_CATALOG)
    .filter((item) => item.type === "weapon")
    .map((item) => Number(item.tier ?? 1)),
);
/** The first and last level of every tier there's gear for: fresh gear, and gear about to be outgrown. */
const LEVELS = Array.from({ length: TOP_TIER }, (_, i) => [
  tierLevel(i + 1),
  tierLevel(i + 2) - 1,
]).flat();
const SAMPLES = 4000;

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Average damage per swing, misses and blocks counted as 0. With `charge` the hit is charged that
 * far (a player's); without, rolled between min and max (a mob's).
 */
function averageHit(attacker: StatBag, victim: StatBag, charge?: number): number {
  const rng = seeded(7);
  let total = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const roll = rollAttack(attacker, victim, undefined, rng, charge);
    if (roll.outcome === "hit") total += roll.totalDamage;
  }
  return total / SAMPLES;
}

function requiredLevel(item: { requirements?: Record<string, unknown> }): number {
  return Number(item.requirements?.level ?? 1);
}

/** The common item of `type` with the highest `score` a level `level` player may wear. */
function bestCommon(type: string, level: number, score: (stats: StatBag) => number) {
  const candidates = Object.values(ITEM_CATALOG).filter(
    (item) => item.type === type && item.rarity === "common" && requiredLevel(item) <= level,
  );
  candidates.sort((a, b) => score(rolledMax(b)) - score(rolledMax(a)));
  const key = candidates[0]?.key;
  return key ? (ItemBuilder.buildItem(PREVIEW_DICE, key) as Item) : null;
}

function rolledMax(def: StatBag): StatBag {
  const out: StatBag = {};
  for (const [key, value] of Object.entries(def.stats ?? {})) {
    out[key] = Array.isArray(value) ? value[1] : value;
  }
  return out;
}

const ARMOR_SLOTS = ["helmet", "armor", "gloves", "boots", "pants"] as const;

function warrior(level: number, geared: boolean): StatBag {
  const equipment: Record<string, Item | null> = {};
  if (geared) {
    equipment.handRight = bestCommon(
      "weapon",
      level,
      (s) => (s.maxDamage ?? 0) * 1000 - (s.attackDelay ?? 0),
    );
    for (const slot of ARMOR_SLOTS)
      equipment[slot] = bestCommon(slot, level, (s) => s.defense ?? 0);
  }
  return calculateStats(
    {
      baseStats: getBaseStats({ level, charClass: "warrior" }),
      stats: {},
      equipment,
      activeItemSlots: Object.keys(equipment),
    },
    true,
  ).stats;
}

function tableRow(level: number) {
  const mob = npcStats({ baseStats: { level }, charClass: "warrior" });
  const naked = warrior(level, false);
  const geared = warrior(level, true);
  /* A player's real hits are charged: a full charge, as a fight against one mob mostly is */
  const nakedHit = averageHit(naked, mob, 1);
  const gearedHit = averageHit(geared, mob, 1);
  return {
    level,
    mobHp: mob.maxHp,
    nakedHit: +nakedHit.toFixed(1),
    gearedHit: +gearedHit.toFixed(1),
    gearGain: +(gearedHit / nakedHit).toFixed(2),
    hitsToKill: +(mob.maxHp / gearedHit).toFixed(1),
    playerHp: geared.maxHp,
    mobHit: +averageHit(mob, geared).toFixed(1),
    hitsToDie: +(geared.maxHp / averageHit(mob, geared)).toFixed(1),
  };
}

describe("balance table", () => {
  const rows = LEVELS.map(tableRow);

  it("prints", () => {
    if (process.env.BALANCE) console.table(rows);
    expect(rows.length).toBe(LEVELS.length);
  });

  /* Full charges: each hit is as big as it gets, so a fight takes fewer of them than taps would */
  it("takes a real fight (3 to 12 fully charged geared hits) to kill a same-level mob", () => {
    for (const row of rows) {
      expect(row.hitsToKill, `level ${row.level}`).toBeGreaterThanOrEqual(3);
      expect(row.hitsToKill, `level ${row.level}`).toBeLessThanOrEqual(12);
    }
  });

  it("makes gear worth at least 50% more damage at every level", () => {
    for (const row of rows) expect(row.gearGain, `level ${row.level}`).toBeGreaterThanOrEqual(1.5);
  });

  it("lets a geared player survive several hits from a same-level mob", () => {
    for (const row of rows) expect(row.hitsToDie, `level ${row.level}`).toBeGreaterThanOrEqual(5);
  });
});

describe("defense", () => {
  it("never stops all damage", () => {
    expect(defenseReduction(10_000, 1)).toBeLessThan(1);
  });

  it("stops half the damage when it matches the attacker's power", () => {
    expect(defenseReduction(DEFENSE_PER_POWER, 1)).toBe(0.5);
    expect(defenseReduction(DEFENSE_PER_POWER * 2, 9)).toBe(0.5);
  });
});

describe("level gap", () => {
  /** Hits a geared player needs to kill a mob `gap` levels up, and hits it needs to kill them. */
  const fight = (level: number, gap: number) => {
    const player = warrior(level, true);
    const mob = npcStats({ baseStats: { level: level + gap }, charClass: "warrior" });
    return {
      toKill: mob.maxHp / averageHit(player, mob),
      toDie: player.maxHp / averageHit(mob, player),
    };
  };

  it("makes a mob 4 levels up win the fight against common gear, so zones can't be skipped", () => {
    for (const level of LEVELS) {
      const { toKill, toDie } = fight(level, 4);
      expect(toKill, `level ${level}`).toBeGreaterThan(toDie);
    }
  });

  it("kills a level 1 in a handful of hits from a level 9", () => {
    expect(fight(1, 8).toDie).toBeLessThan(6);
  });
});
