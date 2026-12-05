import { describe, expect, it } from "vitest";
import { gearFamilies } from "./gear-data";
import type { FamilyDefinition } from "./gear-types";

/*
 * A tap hits for min damage once per attack delay; a full charge hits for max once per charge
 * time. Charging only pays if min / max < attackDelay / chargeTime. Damage grows with the tier
 * and timing doesn't, so a family that keeps this rule keeps it at every tier.
 */
describe("weapon timing", () => {
  const families = Object.entries(gearFamilies as Record<string, FamilyDefinition>).filter(
    ([, family]) => family.stats?.minDamage && family.stats.maxDamage,
  );

  it.each(families)("never lets %s out-damage a full charge by tapping", (key, family) => {
    const { minDamage = 0, maxDamage = 1, attackDelay = 0, chargeTime = 1 } = family.stats ?? {};
    const lowestDelay = Math.ceil((chargeTime * minDamage) / maxDamage);
    expect(
      attackDelay,
      `${key}: taps out-damage charges, raise attackDelay above ${lowestDelay}`,
    ).toBeGreaterThan(lowestDelay);
  });
});
