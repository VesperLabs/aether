import { describe, expect, it } from "vitest";
import { sameRequirementInputs, shouldReRenderSlot } from "./slot-state";

const hero = (stats: Record<string, number>, rest: Record<string, unknown> = {}) => ({
  charClass: "warrior",
  activeItemSlots: ["handRight"],
  stats: { level: 4, strength: 10, hp: 50, mp: 20, maxHp: 80, ...stats },
  ...rest,
});

describe("sameRequirementInputs", () => {
  it("ignores the hp and mp each tick moves", () => {
    expect(sameRequirementInputs(hero({}), hero({ hp: 12, mp: 3 }))).toBe(true);
  });

  it("sees a level up or a stat change", () => {
    expect(sameRequirementInputs(hero({}), hero({ level: 5 }))).toBe(false);
    expect(sameRequirementInputs(hero({}), hero({ strength: 11 }))).toBe(false);
    expect(sameRequirementInputs(hero({}), hero({ maxHp: 90 }))).toBe(false);
  });

  it("sees a class or gear change", () => {
    expect(sameRequirementInputs(hero({}), hero({}, { charClass: "mage" }))).toBe(false);
    expect(sameRequirementInputs(hero({}), hero({}, { activeItemSlots: [] }))).toBe(false);
  });
});

describe("shouldReRenderSlot", () => {
  it("re-renders when a card is socketed: same item, new mods", () => {
    const slot = (mods: (string | null)[]) =>
      ({ location: "inventory", item: { id: "sword1", mods } }) as never;
    expect(shouldReRenderSlot(slot([null]), slot([null]))).toBe(true);
    expect(shouldReRenderSlot(slot([null]), slot(["sharp"]))).toBe(false);
  });

  it("re-renders when a shelf sells one: same item, fewer left", () => {
    const shelf = (stock: number) =>
      ({ location: "shop", item: { id: "carrot1" }, stock }) as never;
    expect(shouldReRenderSlot(shelf(3), shelf(3))).toBe(true);
    expect(shouldReRenderSlot(shelf(3), shelf(2))).toBe(false);
  });
});
