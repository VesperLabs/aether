import { describe, expect, it } from "vitest";
import { ITEM_CATALOG, type Dice } from "@/content";
import { claimLevelReward, GOLD_REWARD_KEY, rollLevelReward, type RewardInput } from "./rules";

/** The catalog item a choice offers; gold pays into the purse and has none. */
const itemOf = (key: string) => (key === GOLD_REWARD_KEY ? undefined : ITEM_CATALOG[key]);

/** Seeded dice, so each roll is the same every run. Warmed up: a small seed's first rolls are near 0. */
const seeded = (seed: number): Dice => {
  let s = seed;
  for (let i = 0; i < 5; i++) s = (s * 16807) % 2147483647;
  return {
    random: () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    },
    newId: () => "id",
  };
};

const input = (over: Partial<RewardInput> = {}): RewardInput => ({
  level: 10,
  charClass: "mage",
  owned: [],
  equipped: [],
  ...over,
});

describe("rollLevelReward", () => {
  it("always offers three choices that exist", () => {
    for (let level = 2; level <= 40; level++) {
      for (const charClass of ["mage", "warrior", "rogue", "cleric"]) {
        const reward = rollLevelReward(seeded(level), input({ level, charClass }));
        expect(reward.level).toBe(level);
        expect(reward.choices).toHaveLength(3);
        for (const { key, amount } of reward.choices) {
          if (key === GOLD_REWARD_KEY) expect(amount).toBeGreaterThan(0);
          else expect(ITEM_CATALOG[key]).toBeDefined();
        }
      }
    }
  });

  it("offers a skill of the player's class first, never one they hold", () => {
    const reward = rollLevelReward(seeded(3), input({ owned: [{ key: "fireball" }] }));
    const skill = ITEM_CATALOG[reward.choices[0]!.key]!;
    if (skill.type === "spell") {
      expect(skill.requirements.charClass).toBe("mage");
      expect(skill.key).not.toBe("fireball");
      expect(skill.level).toBeLessThanOrEqual(10);
    }
  });

  it("offers a card from a mob below the player's level, never a boss's", () => {
    for (let seed = 1; seed < 30; seed++) {
      const card =
        ITEM_CATALOG[rollLevelReward(seeded(seed), input({ level: 20 })).choices[1]!.key]!;
      expect(card.base).toBe("card");
      expect(card.rarity).toBe("magic");
      expect((card as { mobLevel?: number }).mobLevel).toBeLessThan(20);
    }
  });

  it("offers no skill between ranks once the player holds them all", () => {
    const owned = ["fireball", "quake", "waterball", "genius"].map((key) => ({ key }));
    for (let seed = 1; seed < 30; seed++) {
      const reward = rollLevelReward(seeded(seed), input({ level: 6, owned }));
      for (const { key } of reward.choices) expect(itemOf(key)?.type).not.toBe("spell");
    }
  });

  it("offers a skill rank the player just reached, when it offers a skill", () => {
    const owned = ["fireball", "quake", "waterball", "genius"].map((key) => ({ key }));
    for (let seed = 1; seed < 30; seed++) {
      const first = itemOf(
        rollLevelReward(seeded(seed), input({ level: 9, owned })).choices[0]!.key,
      );
      if (first?.type === "spell") expect(first.level).toBe(9);
    }
  });

  it("offers a skill only now and then, else another card, gear or gold", () => {
    const firsts = Array.from(
      { length: 200 },
      (_, seed) => rollLevelReward(seeded(seed + 1), input()).choices[0]!,
    );
    const skills = firsts.filter((c) => itemOf(c.key)?.type === "spell").length;
    expect(skills).toBeGreaterThan(20);
    expect(skills).toBeLessThan(120);
    expect(firsts.some((c) => c.key === GOLD_REWARD_KEY)).toBe(true);
    expect(firsts.some((c) => itemOf(c.key)?.base === "card")).toBe(true);
  });

  it("offers more gold the higher the level", () => {
    const goldAt = (level: number) =>
      Array.from({ length: 50 }, (_, seed) => rollLevelReward(seeded(seed + 1), input({ level })))
        .flatMap((r) => r.choices)
        .find((c) => c.key === GOLD_REWARD_KEY)?.amount ?? 0;
    expect(goldAt(30)).toBeGreaterThan(goldAt(5));
  });

  it("now and then offers a little stack of crafting materials at the player's tier", () => {
    const mats = Array.from(
      { length: 300 },
      (_, seed) => rollLevelReward(seeded(seed + 1), input({ level: 20 })).choices[0]!,
    ).filter((c) => itemOf(c.key)?.line);
    expect(mats.length).toBeGreaterThan(0);
    for (const { key, amount } of mats) {
      expect(itemOf(key)!.level).toBeLessThanOrEqual(20);
      expect(amount).toBeGreaterThan(0);
    }
  });

  it("gives materials raw, as mobs drop them: never an ingot or a bar", () => {
    for (let seed = 1; seed < 300; seed++) {
      for (const { key } of rollLevelReward(seeded(seed), input({ level: 30 })).choices) {
        expect(["ingot", "bar"]).not.toContain(itemOf(key)?.line);
      }
    }
  });

  it("leans materials toward what the class makes its gear of", () => {
    const linesFor = (charClass: string) =>
      Array.from(
        { length: 400 },
        (_, seed) => rollLevelReward(seeded(seed + 1), input({ level: 20, charClass })).choices[0]!,
      )
        .map((c) => itemOf(c.key)?.line)
        .filter((line) => line && ["ore", "wood", "cloth", "hide"].includes(line));
    const share = (lines: (string | undefined)[], of: string[]) =>
      lines.filter((l) => of.includes(l!)).length / Math.max(1, lines.length);
    expect(share(linesFor("mage"), ["wood", "cloth"])).toBeGreaterThan(0.5);
    expect(share(linesFor("warrior"), ["ore"])).toBeGreaterThan(0.4);
  });

  it("now and then offers catching balls: the best reached, 3 of the low tiers, 2 of the high", () => {
    const ballsAt = (level: number) =>
      Array.from(
        { length: 300 },
        (_, seed) => rollLevelReward(seeded(seed + 1), input({ level })).choices,
      )
        .flat()
        .filter((c) => itemOf(c.key)?.buffs?.capturing);
    expect(ballsAt(5).length).toBeGreaterThan(0);
    expect(new Set(ballsAt(5).map((c) => `${c.key}x${c.amount}`))).toEqual(new Set(["pokeballx3"]));
    expect(new Set(ballsAt(12).map((c) => `${c.key}x${c.amount}`))).toEqual(
      new Set(["greatBallx3"]),
    );
    expect(new Set(ballsAt(20).map((c) => `${c.key}x${c.amount}`))).toEqual(
      new Set(["ultraBallx2"]),
    );
  });

  it("never offers the same card twice in one reward", () => {
    for (let seed = 1; seed < 100; seed++) {
      const cards = rollLevelReward(seeded(seed), input())
        .choices.map((c) => c.key)
        .filter((key) => itemOf(key)?.base === "card");
      expect(new Set(cards).size).toBe(cards.length);
    }
  });

  it("offers the newest cards more than old ones", () => {
    const levels = Array.from({ length: 200 }, (_, seed) => {
      const card = ITEM_CATALOG[rollLevelReward(seeded(seed + 1), input()).choices[1]!.key];
      return (card as { mobLevel?: number }).mobLevel ?? 1;
    });
    const fresh = levels.filter((level) => level >= 7).length;
    expect(fresh).toBeGreaterThan(levels.length / 2);
  });

  it("now and then offers a unique, a set piece or a pristine, all usable", () => {
    const rarities = new Map<string, number>();
    let pristines = 0;
    for (let seed = 1; seed < 4000; seed++) {
      const level = 10 + (seed % 30);
      for (const { key, slots } of rollLevelReward(seeded(seed), input({ level })).choices) {
        const item = itemOf(key);
        if (!item || item.slot === "stackable" || item.type === "spell") continue;
        rarities.set(item.rarity, (rarities.get(item.rarity) ?? 0) + 1);
        if (item.rarity === "unique" || item.rarity === "set") {
          expect(item.level).toBeLessThanOrEqual(level);
          expect([undefined, "mage"]).toContain(item.requirements?.charClass);
        } else if (slots === 4) pristines++;
      }
    }
    const gear = [...rarities.values()].reduce((sum, n) => sum + n, 0);
    const jackpots = (rarities.get("unique") ?? 0) + (rarities.get("set") ?? 0);
    expect(jackpots).toBeGreaterThan(0);
    expect(jackpots / gear).toBeLessThan(0.03);
    expect(pristines / gear).toBeGreaterThan(0.01);
    expect(pristines / gear).toBeLessThan(0.07);
  });

  it("gives gear the player can wear, and potions in stacks", () => {
    for (let seed = 1; seed < 50; seed++) {
      const choice = rollLevelReward(seeded(seed), input({ level: 12 })).choices[2]!;
      const item = ITEM_CATALOG[choice.key]!;
      if (item.slot === "stackable") expect(choice.amount).toBeGreaterThan(1);
      else expect(item.level).toBeLessThanOrEqual(12);
    }
  });
});

describe("claimLevelReward", () => {
  const rewards = [
    { level: 4, choices: [{ key: "a" }, { key: "b" }] },
    { level: 5, choices: [{ key: "c" }] },
  ];

  it("takes the choice and drops only that level's reward", () => {
    const claimed = claimLevelReward(rewards, 4, 1);
    expect(claimed?.choice.key).toBe("b");
    expect(claimed?.rest.map((r) => r.level)).toEqual([5]);
  });

  it("refuses a level or choice that isn't there", () => {
    expect(claimLevelReward(rewards, 6, 0)).toBeUndefined();
    expect(claimLevelReward(rewards, 5, 2)).toBeUndefined();
  });
});
