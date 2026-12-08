import { describe, expect, it } from "vitest";
import { NPC_SHOT_MARGIN } from "./constants";
import { getShouldAttackRange } from "./range";

describe("getShouldAttackRange", () => {
  it("swings from inside its reach past its feet, whatever the body's size", () => {
    expect(getShouldAttackRange({ meleeReach: 16 }, 8)).toBeCloseTo(8 * NPC_SHOT_MARGIN);
    /* Big Momma: three times an orchid, her feet three times as wide */
    expect(getShouldAttackRange({ meleeReach: 32 }, 24)).toBeCloseTo(8 * NPC_SHOT_MARGIN);
  });
});
