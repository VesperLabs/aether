// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ItemBuilder } from "@/content";
import { equipUpgrades } from "../npc-equip";
import { drinkIfLow, senseGear, senseSnack } from "../npc-supplies";
import { createServerDice } from "../server-dice";
import { startTestServer, TEST_SEED, type TestServer } from "./test-server";

/** Adventurers' gold and bag: buying gear, eating at rest, drinking when low. */
let server: TestServer;

type Anything = any;

const dice = createServerDice(TEST_SEED + 5);

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

/** A mob in the player's room turned adventurer, with these behaviors. */
async function adventurer(behaviors: Record<string, unknown>) {
  const { world, player } = await server.login("warrior");
  const npc = Object.values<Anything>(world.npcs).find(
    (n) => n.room?.name === player.roomName && !n.state.isDead && !n.talks && !n.state.ownerId,
  );
  npc.behaviors = { fight: false, wander: false, ...behaviors };
  npc.inventory = [];
  return npc;
}

describe("adventurer supplies", () => {
  it("drinks a potion when hurt, never one its quest needs, and waits on the cooldown", async () => {
    const npc = await adventurer({ loot: {} });
    npc.inventory = [ItemBuilder.buildItem(dice, "smallHpPotion")];
    npc.inventory[0].amount = 2;
    npc.state.lastPotion = undefined;
    npc.stats.hp = 1;
    drinkIfLow(npc, ["smallHpPotion"]);
    expect(npc.stats.hp).toBe(1);
    drinkIfLow(npc, []);
    expect(npc.stats.hp).toBeGreaterThan(1);
    const after = npc.stats.hp;
    npc.stats.hp = 1;
    drinkIfLow(npc, []);
    expect(npc.stats.hp).toBe(1);
    expect(after).toBeGreaterThan(1);
  });

  it("eats only while resting, and not food it is still enjoying", async () => {
    const npc = await adventurer({ loot: {}, hunt: {} });
    npc.quests = [];
    npc.inventory = [ItemBuilder.buildItem(dice, "bearSteak")];
    expect(senseSnack(npc, false, [])).toBeUndefined();
    expect(senseSnack(npc, true, [])).toEqual({ itemId: npc.inventory[0].id });
    expect(senseSnack(npc, true, ["bearSteak"])).toBeUndefined();
  });

  it("keeps food a quest it has asks for, and eats it without the quest", async () => {
    const npc = await adventurer({ loot: {}, hunt: {} });
    const asker = Object.values<Anything>(server.world.quests).find((q) =>
      q.objectives?.some((o: Anything) => o.item === "crabClaw"),
    );
    npc.inventory = [ItemBuilder.buildItem(dice, "crabClaw")];
    npc.quests = [];
    expect(senseSnack(npc, true, [])).toEqual({ itemId: npc.inventory[0].id });
    npc.quests = [{ questId: asker.id }];
    expect(senseSnack(npc, true, [])).toBeUndefined();
    npc.quests = [{ questId: asker.id, isCompleted: true }];
    expect(senseSnack(npc, true, [])).toEqual({ itemId: npc.inventory[0].id });
  });

  it("shops for gear it would wear and can afford, keeping some gold back", async () => {
    const npc = await adventurer({ loot: {}, equip: {} });
    Object.assign(npc.stats, { dexterity: 999, strength: 999, intelligence: 999 });
    npc.equipment.armor = null;
    const keeper = Object.values<Anything>(server.world.npcs).find((n) =>
      n.services?.shop?.some((s: Anything) => s.item?.slot === "armor"),
    );
    keeper.room = npc.room;
    const slot = keeper.services.shop.findIndex((s: Anything) => s.item?.slot === "armor");
    const price = keeper.services.shop[slot].item.cost;
    npc.gold = price;
    expect(senseGear(npc)).toBeUndefined();
    npc.gold = price * 2;
    /* The best piece it'd wear on any shelf in the room: by its stats, never its price */
    const pick = senseGear(npc);
    const seller = server.world.npcs[pick!.id] as Anything;
    expect(seller.room.name).toBe(npc.room.name);
    expect(seller.services.shop[pick!.slot].item.cost).toBeLessThanOrEqual(npc.gold);
  });

  it("learns spells of its class: a new one into a free slot, a stronger one over its own", async () => {
    const npc = await adventurer({ loot: {}, equip: {} });
    npc.charClass = "mage";
    /* Fireball II asks for level 9 */
    npc.stats.level = 99;
    npc.abilities = { "1": ItemBuilder.buildItem(dice, "fireball") };
    npc.inventory = [
      ItemBuilder.buildItem(dice, "fireball2"),
      ItemBuilder.buildItem(dice, "waterball"),
    ];
    equipUpgrades(npc);
    expect(npc.abilities["1"].key).toBe("fireball2");
    expect(npc.abilities["2"].key).toBe("waterball");
    /* The weaker one it replaced waits in the bag, to be sold; it isn't learnt twice */
    expect(npc.inventory.some((i: Anything) => i?.key === "fireball")).toBe(true);
    equipUpgrades(npc);
    expect(Object.values(npc.abilities).filter(Boolean)).toHaveLength(2);
  });

  it("never learns a spell its class can't cast", async () => {
    const npc = await adventurer({ loot: {}, equip: {} });
    npc.charClass = "warrior";
    npc.abilities = {};
    npc.inventory = [ItemBuilder.buildItem(dice, "fireball")];
    equipUpgrades(npc);
    expect(npc.abilities["1"]).toBeFalsy();
  });
});
