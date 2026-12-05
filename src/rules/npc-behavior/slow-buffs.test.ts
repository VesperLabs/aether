import { describe, expect, it } from "vitest";
import { slowBuffToDrop, slowsWalking } from "./slow-buffs";

describe("slow buffs", () => {
  it("knows stealth slows, and brute doesn't", () => {
    expect(slowsWalking("stealth")).toBe(true);
    expect(slowsWalking("brute")).toBe(false);
    expect(slowsWalking("no-such-buff")).toBe(false);
  });

  it("drops stealth only out of a fight, while it has somewhere to be", () => {
    const buffs = [{ name: "brute" }, { name: "stealth" }];
    expect(slowBuffToDrop({ buffs, isOnTheMove: true, inFight: false })).toBe("stealth");
    expect(slowBuffToDrop({ buffs, isOnTheMove: false, inFight: false })).toBeUndefined();
    expect(slowBuffToDrop({ buffs, isOnTheMove: true, inFight: true })).toBeUndefined();
  });
});
