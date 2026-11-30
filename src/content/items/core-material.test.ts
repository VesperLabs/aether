import { describe, expect, it } from "vitest";
import { coreMaterial } from "./core-material";
import { gearFamilies } from "./gear-data";
import type { FamilyDefinition } from "./gear-types";
import { materialItems } from "./material";

describe("core materials", () => {
  it("gives every tier of gear made of something its grade of that material", () => {
    for (const [base, family] of Object.entries(gearFamilies as Record<string, FamilyDefinition>)) {
      family.tiers.forEach((tier, i) => {
        if (!tier || !(tier.material ?? family.material)) return;
        expect(coreMaterial({ base, tier: i + 1 }), tier.key).toBeDefined();
      });
    }
  });

  it("has one grade per kind and tier", () => {
    const grades = Object.values(materialItems.common).map((m) => `${m.material} ${m.tier}`);
    expect(new Set(grades).size).toBe(grades.length);
  });

  it("follows the family, or a tier made of something else", () => {
    expect(coreMaterial({ base: "sword", tier: 2 })).toBe("bronzeIngot");
    expect(coreMaterial({ base: "roundShield", tier: 1 })).toBe("twig");
    expect(coreMaterial({ base: "roundShield", tier: 2 })).toBe("bronzeIngot");
    expect(coreMaterial({ base: "glasses", tier: 1 })).toBeUndefined();
  });
});
