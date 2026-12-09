import { describe, expect, it } from "vitest";
import { getShieldBlockHeal } from "./shield-block";

describe("getShieldBlockHeal", () => {
  it("heals the whole hit plus the bonus percent of it on top", () => {
    expect(getShieldBlockHeal(20, 100)).toBe(40);
    expect(getShieldBlockHeal(20, 125)).toBe(45);
  });

  it("heals just the hit without a bonus, and nothing for no damage", () => {
    expect(getShieldBlockHeal(20)).toBe(20);
    expect(getShieldBlockHeal(-5, 100)).toBe(0);
  });
});
