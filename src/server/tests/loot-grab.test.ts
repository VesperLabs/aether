// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ItemBuilder } from "@/content";
import { MAX_INVENTORY_ITEMS } from "@/rules/inventory";
import { goldItem, LOOT_OWNER_TIME } from "@/rules/loot";
import { spawnLoot } from "../loot-adapter";
import { createServerDice } from "../server-dice";
import { once, replies, startTestServer, TEST_SEED, type TestServer } from "./test-server";

/** What grabbing loot does to a player today: the baseline the shared loot action must keep. */
let server: TestServer;

type Anything = any;

const dice = createServerDice(TEST_SEED + 2);
const build = (key: string, amount?: number) => ItemBuilder.buildItem(dice, key, amount)!;

/** Logs in and spawns `item` at the player's feet. */
async function lootAtFeet(item: Anything) {
  const { socket, player, world } = await server.login("warrior");
  spawnLoot(world, player.roomName, { x: player.x, y: player.y, item });
  const loot = Object.values<Anything>(world.loots).find(
    (l) => l.item === item || l.item?.id === item.id,
  );
  return { socket, player, world, loot };
}

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

describe("grabbing loot", () => {
  it("joins a stack the player already has instead of taking a slot", async () => {
    const { socket, player, loot } = await lootAtFeet(build("smallHpPotion", 2));
    player.inventory = [build("smallHpPotion", 3)];
    const grabbed = once(socket, "lootGrabbed");
    socket.emit("grabLoot", { lootId: loot.id });
    await grabbed;
    const potions = player.inventory.filter((i: Anything) => i?.key === "smallHpPotion");
    expect(potions).toHaveLength(1);
    expect(potions[0].amount).toBe(5);
  });

  it("adds gold to the purse, not the inventory", async () => {
    const { socket, player, loot } = await lootAtFeet(goldItem(40));
    const goldBefore = player.gold || 0;
    const slotsBefore = player.inventory.filter(Boolean).length;
    const grabbed = once(socket, "lootGrabbed");
    socket.emit("grabLoot", { lootId: loot.id });
    await grabbed;
    expect(player.gold).toBe(goldBefore + 40);
    expect(player.inventory.filter(Boolean)).toHaveLength(slotsBefore);
  });

  it("refuses with an error when the inventory and every bag are full, leaving the loot", async () => {
    const { socket, player, world, loot } = await lootAtFeet(build("linenRobe"));
    player.inventory = Array.from({ length: MAX_INVENTORY_ITEMS }, () => build("linenRobe"));
    const error = once(socket, "message");
    expect(
      await replies(socket, "lootGrabbed", () => socket.emit("grabLoot", { lootId: loot.id })),
    ).toBe(false);
    expect((await error)[0]).toMatchObject({ type: "error", message: "Inventory is full." });
    expect(world.loots[loot.id]).toBeTruthy();
  });

  it("keeps someone else's drop theirs for a few seconds, then lets anyone take it", async () => {
    const item = build("linenRobe");
    const { socket, player, world } = await server.login("warrior");
    spawnLoot(world, player.roomName, {
      x: player.x,
      y: player.y,
      item,
      ownerIds: ["someoneElse"],
    });
    const loot = Object.values<Anything>(world.loots).find((l) => l.item === item);
    const error = once(socket, "message");
    expect(
      await replies(socket, "lootGrabbed", () => socket.emit("grabLoot", { lootId: loot.id })),
    ).toBe(false);
    expect((await error)[0]).toMatchObject({ message: "That isn't yours yet." });
    await server.run(socket, LOOT_OWNER_TIME);
    const grabbed = once(socket, "lootGrabbed");
    socket.emit("grabLoot", { lootId: loot.id });
    await grabbed;
    expect(world.loots[loot.id]).toBeUndefined();
  });
});
