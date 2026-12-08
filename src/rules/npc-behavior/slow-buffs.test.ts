import { describe, expect, it } from "vitest";
import { slowBuffToDrop, slowsWalking } from "./slow-buffs";

describe("slow buffs", () => {
  it("knows stealth slows, and brute doesn't", () => {
    expect(slowsWalking("stealth")).toBe(true);
    expect(slowsWalking("brute")).toBe(false);
    expect(slowsWalking("no-such-buff")).toBe(false);
  });

  it("drops stealth only out of a fight, far behind a player who isn't sneaking", () => {
    const buffs = [{ name: "brute" }, { name: "stealth" }];
    expect(slowBuffToDrop({ buffs, isOnTheMove: true, inFight: false })).toBe("stealth");
    expect(slowBuffToDrop({ buffs, isOnTheMove: false, inFight: false })).toBeUndefined();
    expect(slowBuffToDrop({ buffs, isOnTheMove: true, inFight: true })).toBeUndefined();
    /* Its player sneaks too: it keeps sneaking after them */
    expect(
      slowBuffToDrop({ buffs, isOnTheMove: true, leadSneaking: true, inFight: false }),
    ).toBeUndefined();
  });
});
