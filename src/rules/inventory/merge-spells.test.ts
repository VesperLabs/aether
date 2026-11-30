import { describe, expect, it } from "vitest";
import { ItemBuilder, type Dice } from "@/content";
import { mergeSpells, nextSpellTier } from "./merge-spells";
import type { InventoryItem, InventoryState } from "./types";

let next = 0;
const dice: Dice = { random: () => 0.5, newId: () => `id${next++}` };
type Built = InventoryItem & { id: string };
const build = (key: string) => ({ ...ItemBuilder.buildItem(dice, key) }) as Built;

const carrying = (...items: InventoryItem[]): InventoryState => ({
  inventory: [...items, null],
  equipment: {},
  abilities: {},
  gold: 0,
});

describe("merging spells", () => {
  it("knows each spell's next tier, and that the last has none", () => {
    expect(nextSpellTier("fireball")).toBe("fireball2");
    expect(nextSpellTier("fireball2")).toBe("fireball3");
    expect(nextSpellTier("fireball3")).toBeUndefined();
    expect(nextSpellTier("sword")).toBeUndefined();
  });

  it("turns two copies into one of the next tier", () => {
    const [a, b] = [build("fireball"), build("fireball")];
    const result = mergeSpells(carrying(a, b), [a.id, b.id], build);
    if (!result.merged) throw new Error(result.error);
    expect(result.item.key).toBe("fireball2");
    const left = result.state.inventory.filter(Boolean).map((item) => item?.key);
    expect(left).toEqual(["fireball2"]);
  });

  it("takes one from inside a bag", () => {
    const a = build("fireball");
    const b = build("fireball");
    const bag = { ...build("smallPouch"), items: [b, null] } as Built;
    const result = mergeSpells(carrying(a, bag), [a.id, b.id], build);
    if (!result.merged) throw new Error(result.error);
    const keptBag = result.state.inventory.find((item) => item?.base === "bag");
    expect(keptBag?.items?.filter(Boolean)).toEqual([]);
  });

  it("takes one from the ability bar", () => {
    const [a, b] = [build("fireball"), build("fireball")];
    const state = { ...carrying(a), abilities: { 1: b } };
    const result = mergeSpells(state, [a.id, b.id], build);
    if (!result.merged) throw new Error(result.error);
    expect(result.state.abilities[1]).toBeNull();
  });

  it("lands where it was dropped, if that slot is empty", () => {
    const [a, b] = [build("fireball"), build("fireball")];
    const state = { ...carrying(a, b), inventory: [a, b, null, null] };
    const at3 = mergeSpells(state, [a.id, b.id], build, { location: "inventory", slot: 3 });
    if (!at3.merged) throw new Error(at3.error);
    expect(at3.state.inventory[3]?.key).toBe("fireball2");
    const bag = { ...build("smallPouch"), items: [null, null] } as Built;
    const inBag = mergeSpells({ ...state, inventory: [a, b, bag] }, [a.id, b.id], build, {
      location: "bag",
      bagId: bag.id,
      slot: 1,
    });
    if (!inBag.merged) throw new Error(inBag.error);
    expect(inBag.state.inventory[2]?.items?.[1]?.key).toBe("fireball2");
  });

  it("refuses different spells, the same one twice, and the top tier", () => {
    const [fire, water] = [build("fireball"), build("waterball")];
    expect(mergeSpells(carrying(fire, water), [fire.id, water.id], build).merged).toBe(false);
    expect(mergeSpells(carrying(fire), [fire.id, fire.id], build).merged).toBe(false);
    const [top1, top2] = [build("fireball3"), build("fireball3")];
    expect(mergeSpells(carrying(top1, top2), [top1.id, top2.id], build).merged).toBe(false);
  });

  it("refuses a spell the player doesn't carry", () => {
    const a = build("fireball");
    expect(mergeSpells(carrying(a), [a.id, "nope"], build).merged).toBe(false);
  });
});
