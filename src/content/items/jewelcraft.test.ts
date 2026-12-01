import { describe, expect, it } from "vitest";
import { amuletFamilies } from "./amulet";
import { ITEM_CATALOG } from "./item-catalog";
import { ringFamilies } from "./ring";

const total = (key: string) =>
  Object.values(ITEM_CATALOG[key]?.stats ?? {}).reduce((sum, value) => sum + Number(value), 0);

describe("jewellery", () => {
  it("grows stronger every tier", () => {
    for (const family of [...Object.values(ringFamilies), ...Object.values(amuletFamilies)]) {
      const keys = family.tiers.flatMap((tier) => (tier ? [tier.key] : []));
      for (let i = 1; i < keys.length; i++) {
        expect(total(keys[i]!), keys[i]).toBeGreaterThan(total(keys[i - 1]!));
      }
    }
  });
});
