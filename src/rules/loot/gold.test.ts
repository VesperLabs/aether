import { describe, expect, it } from "vitest";
import { goldItem, goldToDrop, isGold, rollGoldDrop } from "./gold";

const always = () => 0;
const never = () => 0.99;

describe("rollGoldDrop", () => {
  it("drops nothing for mobs that don't drop gold", () => {
    expect(rollGoldDrop({ mobLevel: 5, dropsGold: false }, always)).toBe(0);
  });

  it("drops nothing when the chance misses", () => {
    expect(rollGoldDrop({ mobLevel: 5, dropsGold: true }, never)).toBe(0);
  });

  it("scales with mob level", () => {
    const low = rollGoldDrop({ mobLevel: 2, dropsGold: true }, always);
    const high = rollGoldDrop({ mobLevel: 30, dropsGold: true }, always);
    expect(low).toBeGreaterThanOrEqual(1);
    expect(high).toBeGreaterThan(low);
  });
});

describe("goldItem", () => {
  it("is a gold pile of the amount", () => {
    const item = goldItem(12);
    expect(item.amount).toBe(12);
    expect(isGold(item)).toBe(true);
    expect(isGold({ type: "stackable" })).toBe(false);
  });
});

describe("goldToDrop", () => {
  it("drops what was asked, at most the whole purse", () => {
    expect(goldToDrop(50, 20)).toBe(20);
    expect(goldToDrop(50, 80)).toBe(50);
    expect(goldToDrop(50, "12")).toBe(12);
  });

  it("drops nothing for nonsense or an empty purse", () => {
    expect(goldToDrop(50, 0)).toBe(0);
    expect(goldToDrop(50, -5)).toBe(0);
    expect(goldToDrop(50, "lots")).toBe(0);
    expect(goldToDrop(0, 10)).toBe(0);
  });

  it("drops whole gold only", () => {
    expect(goldToDrop(50, 2.7)).toBe(2);
  });
});
