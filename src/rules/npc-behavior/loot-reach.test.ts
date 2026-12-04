import { describe, expect, it } from "vitest";
import { approachLoot } from "./loot-reach";

describe("walking to a drop", () => {
  it("is stuck only after a while of not getting closer", () => {
    let step = approachLoot(undefined, "l1", 100, 0);
    expect(step.stuck).toBe(false);
    step = approachLoot(step.approach, "l1", 60, 500);
    expect(step.approach.movedAt).toBe(500);
    expect(approachLoot(step.approach, "l1", 59, 1000).stuck).toBe(false);
    expect(approachLoot(step.approach, "l1", 59, 1700).stuck).toBe(true);
  });

  it("starts over for another drop", () => {
    const step = approachLoot(undefined, "l1", 100, 0);
    expect(approachLoot(step.approach, "l2", 100, 5000).stuck).toBe(false);
  });
});
