// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ItemBuilder } from "@/content";
import { hasAttackableWeapons } from "@/rules/combat";
import { equipUpgrades, hasGearToChange } from "../npc-equip";
import { createServerDice } from "../server-dice";
import { startTestServer, TEST_SEED, type TestServer } from "./test-server";

/** An NPC that equips fills its hands as a player would: the strongest loadout, both hands if it can. */
let server: TestServer;

type Anything = any;

const dice = createServerDice(TEST_SEED + 12);

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

/** A human-bodied NPC that equips, able to use anything, with `kit` in its bag and nothing held. */
async function equipper(style: string, kit: string[]) {
  const { world } = await server.login("warrior");
  const npc = Object.values<Anything>(world.npcs).find(
    (n) => !n.talks && !n.state.ownerId && !n.state.isDead,
  );
  npc.profile = { ...npc.profile, race: "human" };
  npc.behaviors = { loot: {}, equip: {} };
  npc.handStyle = style;
  Object.assign(npc.stats, { dexterity: 999, strength: 999, intelligence: 999, level: 99 });
  npc.equipment.handRight = null;
  npc.equipment.handLeft = null;
  npc.inventory = kit.map((key) => ItemBuilder.buildItem(dice, key));
  return npc;
}

const held = (npc: Anything) => [npc.equipment.handRight?.key, npc.equipment.handLeft?.key];

describe("an NPC's hands", () => {
  it("never puts a weapon down unless something stronger takes its place", async () => {
    const npc = await equipper("dual", []);
    npc.equipment.handRight = ItemBuilder.buildItem(dice, "katar");
    npc.equipment.handLeft = ItemBuilder.buildItem(dice, "katar");
    /* A bow it would rather fight with, but no stronger than either katar's hand */
    npc.inventory = [ItemBuilder.buildItem(dice, "shortBow"), null];
    for (const hand of ["handRight", "handLeft"]) {
      const katar = npc.equipment[hand];
      katar.stats = { ...katar.stats, maxDamage: 99 };
    }
    equipUpgrades(npc);
    expect(held(npc)).toEqual(["katar", "katar"]);
  });

  it("keeps what it holds when a debuff dips its stats below their requirements", async () => {
    const npc = await equipper("dual", ["sword", "sword"]);
    equipUpgrades(npc);
    expect(held(npc)).toEqual(["sword", "sword"]);
    Object.assign(npc.stats, { dexterity: 0, strength: 0, intelligence: 0, level: 1 });
    expect(hasGearToChange(npc)).toBe(false);
    equipUpgrades(npc);
    expect(held(npc)).toEqual(["sword", "sword"]);
  });

  it("takes up a bow over a lone blade: the bow fills both hands", async () => {
    const npc = await equipper("dual", ["sword", "shortBow"]);
    equipUpgrades(npc);
    expect(held(npc)).toEqual(["shortBow", undefined]);
  });

  it("fills both hands from its bag, in its favourite style", async () => {
    const npc = await equipper("dual", ["sword", "sword", "shortBow"]);
    equipUpgrades(npc);
    expect(held(npc)).toEqual(["sword", "sword"]);
  });

  it("changes loadout when it finds a stronger piece, and only then puts the old one in its bag", async () => {
    const npc = await equipper("dual", ["sword"]);
    equipUpgrades(npc);
    expect(held(npc)).toEqual(["sword", undefined]);
    const bow = ItemBuilder.buildItem(dice, "longBow") as Anything;
    bow.stats = { ...bow.stats, maxDamage: 99 };
    npc.inventory.push(bow);
    equipUpgrades(npc);
    expect(held(npc)[0]).toBe("longBow");
    expect(npc.inventory.some((i: Anything) => i?.key === "sword")).toBe(true);
  });
  it.each([
    ["a bow and a katar", "ranged", "shortBow", "katar"],
    ["a crossbow and a katar", "ranged", "crossbow", "katar"],
    ["two shields", "shield", "woodenBuckler", "woodenBuckler"],
  ])("never stays punching with %s in its hands", async (_, style, right, left) => {
    const npc = await equipper(style, []);
    npc.equipment.handRight = ItemBuilder.buildItem(dice, right);
    npc.equipment.handLeft = ItemBuilder.buildItem(dice, left);
    expect(hasGearToChange(npc)).toBe(true);
    equipUpgrades(npc);
    expect(hasAttackableWeapons(npc, "equipment")).toBe(true);
    /* What it put down went in its bag, to sell */
    expect(npc.inventory.filter(Boolean)).toHaveLength(1);
  });
});
