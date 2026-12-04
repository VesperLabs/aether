import { describe, expect, it } from "vitest";
import { goldDroppedOnDeath } from "./death";

describe("gold dropped on death", () => {
  it("is a tenth of what they carry, in whole coins", () => {
    expect(goldDroppedOnDeath(250)).toBe(25);
    expect(goldDroppedOnDeath(9)).toBe(0);
    expect(goldDroppedOnDeath(0)).toBe(0);
    expect(goldDroppedOnDeath(undefined)).toBe(0);
  });
});
