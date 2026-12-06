import { describe, expect, it } from "vitest";
import { ITEM_CATALOG, type Dice } from "@/content";
import { claimLevelReward, rollLevelReward, type RewardInput } from "./rules";

/** Seeded dice, so each roll is the same every run. */
const seeded = (seed: number): Dice => {
  let s = seed;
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
        for (const { key } of reward.choices) expect(ITEM_CATALOG[key]).toBeDefined();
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
      for (const { key } of reward.choices) expect(ITEM_CATALOG[key]!.type).not.toBe("spell");
    }
  });

  it("offers a skill rank the player just reached", () => {
    const owned = ["fireball", "quake", "waterball", "genius"].map((key) => ({ key }));
    const reward = rollLevelReward(seeded(1), input({ level: 9, owned }));
    const skill = ITEM_CATALOG[reward.choices[0]!.key]!;
    expect(skill.type).toBe("spell");
    expect(skill.level).toBe(9);
  });

  it("offers the newest cards more than old ones", () => {
    const levels = Array.from({ length: 200 }, (_, seed) => {
      const card = ITEM_CATALOG[rollLevelReward(seeded(seed + 1), input()).choices[1]!.key];
      return (card as { mobLevel?: number }).mobLevel ?? 1;
    });
    const fresh = levels.filter((level) => level >= 7).length;
    expect(fresh).toBeGreaterThan(levels.length / 2);
  });

  it("never offers a unique or set piece", () => {
    for (let seed = 1; seed < 100; seed++) {
      for (const { key } of rollLevelReward(seeded(seed), input({ level: 30 })).choices) {
        expect(["unique", "set"]).not.toContain(ITEM_CATALOG[key]!.rarity);
      }
    }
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
