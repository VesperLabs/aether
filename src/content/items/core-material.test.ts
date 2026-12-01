import { describe, expect, it } from "vitest";
import { coreMaterial, salvageMaterial } from "./core-material";
import { gearFamilies } from "./gear-data";
import type { FamilyDefinition } from "./gear-types";
import { RESOURCES } from "./resource-lines";

describe("core materials", () => {
  it("gives every tier of gear made of something its grade of that material", () => {
    for (const [base, family] of Object.entries(gearFamilies as Record<string, FamilyDefinition>)) {
      family.tiers.forEach((tier, i) => {
        if (!tier || !(tier.material ?? family.material)) return;
        expect(coreMaterial({ base, tier: i + 1 }), tier.key).toBeDefined();
      });
    }
  });

  it("has one item per line, rarity and tier, gems aside", () => {
    const grades = RESOURCES.filter((r) => r.line !== "gem").map(
      (r) => `${r.line} ${r.rarity} ${r.tier}`,
    );
    expect(new Set(grades).size).toBe(grades.length);
  });

  it("smelts every ore into an ingot or bar, and salvages jewellery back to its ore", () => {
    for (const ore of RESOURCES.filter((r) => r.line === "ore")) {
      const into = RESOURCES.find((r) => r.key === ore.smeltsInto);
      expect(into?.line, ore.key).toMatch(/^(ingot|bar)$/);
      expect(into?.tier, ore.key).toBe(ore.tier);
    }
    expect(salvageMaterial({ base: "sword", tier: 1 })).toBe("copperOre");
    expect(salvageMaterial({ base: "ring", tier: 2 })).toBe("goldOre");
  });

  it("follows the family, or a tier made of something else", () => {
    expect(coreMaterial({ base: "sword", tier: 2 })).toBe("bronzeIngot");
    expect(coreMaterial({ base: "roundShield", tier: 1 })).toBe("twig");
    expect(coreMaterial({ base: "roundShield", tier: 2 })).toBe("bronzeIngot");
    expect(coreMaterial({ base: "glasses", tier: 1 })).toBeUndefined();
  });
});
