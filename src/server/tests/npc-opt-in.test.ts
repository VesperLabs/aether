// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { actors, ItemBuilder } from "@/content";
import { nextDoorToward } from "@/rules/movement";
import { spawnLoot } from "../loot-adapter";
import { checkBehaviorNeeds, growFromKills } from "../npc-opt-in";
import { equipUpgrades } from "../npc-equip";
import { isAlly } from "../allegiance-adapter";
import { createServerDice } from "../server-dice";
import { once, startTestServer, TEST_SEED, type TestServer } from "./test-server";
import { optedIn as optIn } from "./opted-in";

/** NPCs that opt into looting, trading, travelling, growing and equipping, in a real world. */
let server: TestServer;

type Anything = any;

const dice = createServerDice(TEST_SEED + 4);

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

const optedIn = (behaviors: Record<string, unknown>, roomName?: string) =>
  optIn(server, behaviors, roomName);

describe("opt-in behaviors", () => {
  it("a looter walks to a drop and picks it up", async () => {
    const { socket, world, npc } = await optedIn({ loot: {} });
    const item = ItemBuilder.buildItem(dice, "linenRobe");
    spawnLoot(world, npc.room.name, { x: npc.x + 40, y: npc.y, item });
    await server.until(socket, () => npc.inventory.some((i: Anything) => i?.id === item?.id), {
      maxMs: 20000,
    });
    expect(Object.values<Anything>(world.loots).some((l) => l.item?.id === item?.id)).toBe(false);
  });

  it("a trader sells what it carries to a shopkeeper in its room", async () => {
    const keeper = Object.values<Anything>(server.world.npcs).find((n) => n.services?.shop);
    const { socket, npc } = await optedIn({ loot: {}, trade: { sellWhen: 1 } }, keeper.room.name);
    npc.inventory = [ItemBuilder.buildItem(dice, "linenRobe")];
    npc.gold = 0;
    await server.until(socket, () => npc.gold > 0, { maxMs: 30000 });
    expect(npc.inventory.filter(Boolean)).toHaveLength(0);
  });

  it("a traveller walks through a door to the next map on its route", async () => {
    const { socket, world, npc } = await optedIn({});
    const here = npc.room.name;
    const doorName = Object.keys(world.doors[here]).find((name) => {
      const dest = world.doors[here][name].destMap;
      return dest && world.rooms[dest] && nextDoorToward(world.doors, here, dest) === name;
    });
    const next = world.doors[here][doorName as string].destMap;
    /* Put it by the door so the walk is short, on the map's side of it: a door on an edge has
     * nothing past it */
    const door = world.doors[here][doorName as string];
    const inward = door.centerPos.x > npc.room.map.widthInPixels / 2 ? -30 : 30;
    Object.assign(npc, { x: door.centerPos.x + inward, y: door.centerPos.y });
    npc.behaviors = { ...npc.behaviors, travel: { route: [here, next], stay: 0 } };
    await server.until(socket, () => npc.room.name === next, { maxMs: 20000 });
    expect(npc.roomName).toBe(next);
  });

  it("a growing NPC levels from its kills, and keeps its levels when it respawns", async () => {
    const { npc, player } = await optedIn({ grow: {} });
    const level = npc.baseStats.level;
    player.stats.level = level + 5;
    for (let i = 0; i < 20; i++)
      growFromKills(npc, [{ type: "death", from: npc.id, to: player.id }]);
    const grown = npc.baseStats.level;
    expect(grown).toBeGreaterThan(level);
    npc.stats.exp = 100;
    npc.setDead();
    npc.state.deadTime = -Infinity;
    npc.tryRespawn();
    expect(npc.baseStats.level).toBe(grown);
    expect(npc.stats.exp).toBeLessThan(100);
  });

  it("a growing NPC gets a reward each level and picks one, a star over its head meanwhile", async () => {
    const { socket, npc, player } = await optedIn({ grow: {}, narrate: {} });
    player.stats.level = npc.baseStats.level + 5;
    growFromKills(npc, [{ type: "death", from: npc.id, to: player.id }]);
    expect(npc.levelRewards.length).toBeGreaterThan(0);
    await server.until(socket, () => npc.state.bubbleMessage === "&star", { maxMs: 5000 });
    await server.until(socket, () => npc.levelRewards.length === 0, { maxMs: 30000 });
  });

  it("an NPC that equips puts on stronger gear it carries, and keeps what's better on", async () => {
    const { npc } = await optedIn({ loot: {}, equip: {} });
    npc.equipment.armor = ItemBuilder.buildItem(dice, "linenRobe");
    Object.assign(npc.stats, { dexterity: 999, strength: 999, intelligence: 999 });
    npc.inventory = [ItemBuilder.buildItem(dice, "leatherCoat")];
    equipUpgrades(npc);
    expect(npc.equipment.armor.key).toBe("leatherCoat");
    expect(npc.inventory.some((i: Anything) => i?.key === "linenRobe")).toBe(true);
    /* The robe it took off is worse: it stays in the bag */
    equipUpgrades(npc);
    expect(npc.equipment.armor.key).toBe("leatherCoat");
  });

  it("an NPC that equips puts plate over a robe of the same tier and worth", async () => {
    const { npc } = await optedIn({ loot: {}, equip: {} });
    npc.equipment.armor = ItemBuilder.buildItem(dice, "linenRobe");
    Object.assign(npc.stats, { strength: 999 });
    npc.inventory = [ItemBuilder.buildItem(dice, "copperPlate")];
    equipUpgrades(npc);
    expect(npc.equipment.armor.key).toBe("copperPlate");
  });

  it("an NPC that equips sockets the cards it carries into what it holds", async () => {
    const { npc } = await optedIn({ loot: {}, equip: {} });
    npc.equipment.handRight = ItemBuilder.buildItem(dice, { key: "sword", slots: 2 });
    npc.inventory = [ItemBuilder.buildItem(dice, "hornetCard", 3)];
    equipUpgrades(npc);
    expect(npc.equipment.handRight.mods).toEqual(["sharp", "sharp"]);
    expect(npc.inventory[0]?.amount).toBe(1);
  });

  it("an NPC that equips fills every slot of a pristine weapon it's given, with a stack of cards", async () => {
    const { npc } = await optedIn({ loot: {}, equip: {} });
    npc.behaviors = { ...(actors.adventurer as Anything).behaviors, fight: false, wander: false };
    npc.charClass = "warrior";
    npc.equipment.handRight = ItemBuilder.buildItem(dice, "hatchet");
    npc.inventory = [
      ItemBuilder.buildItem(dice, { key: "hatchet", slots: 4 }),
      ItemBuilder.buildItem(dice, "hornetCard", 33),
    ];
    equipUpgrades(npc);
    expect(npc.equipment.handRight.mods).toEqual(["sharp", "sharp", "sharp", "sharp"]);
  });

  it("an NPC that equips fills a bare slot, empty hands too", async () => {
    const { npc } = await optedIn({ loot: {}, equip: {} });
    delete npc.equipment.boots;
    npc.equipment.handRight = null;
    npc.inventory = [
      ItemBuilder.buildItem(dice, "rawhideBoots"),
      ItemBuilder.buildItem(dice, "sword"),
    ];
    Object.assign(npc.stats, { dexterity: 999, strength: 999 });
    equipUpgrades(npc);
    expect(npc.equipment.boots?.key).toBe("rawhideBoots");
    expect(npc.equipment.handRight?.key).toBe("sword");
  });

  it("anyone who dies drops a tenth of their gold where they fell", async () => {
    const { world, player, npc } = await optedIn({});
    player.gold = 100;
    player.setDead();
    expect(player.gold).toBe(90);
    npc.gold = 50;
    npc.setDead();
    expect(npc.gold).toBe(45);
    const piles = Object.values<Anything>(world.loots).filter((l) => l.item?.type === "gold");
    expect(piles.map((l) => l.item.amount)).toEqual(expect.arrayContaining([10, 5]));
  });

  it("an adventurer invited to your party joins at once, and goes its way when the party ends", async () => {
    const { socket, player, world, npc } = await optedIn({
      hunt: {},
      quest: {},
      party: {},
      fight: {},
    });
    /* Set as an adventurer spawns; this one was given its behaviors after */
    npc.state.joinsParty = true;
    /* Beside the player, as anyone they invite is: one across walls it can't walk round follows no one */
    Object.assign(npc, { x: player.x, y: player.y });
    const joined = once(socket, "partyUpdate");
    socket.emit("inviteToParty", npc.id);
    await joined;
    await server.run(socket, 50);
    /* A member of the party, not anyone's companion: allied, and along with whoever invited it */
    expect(npc.partyId).toBe(player.partyId);
    expect(npc.state.ownerId).toBeFalsy();
    expect(isAlly(world, npc, player)).toBe(true);
    expect(npc.findLeader()).toBe(player);
    /* Its quests wait on keepers near its player, as its selling does (`npc-questers.test`) */
    expect(npc.behaviors.quest).toBeTruthy();
    expect(world.partyState.parties[0]?.members?.length ?? 0).toBeGreaterThan(0);
    socket.emit("partyLeave");
    await server.run(socket, 100);
    expect(npc.partyId).toBeFalsy();
    expect(npc.findLeader()).toBeFalsy();
    expect(npc.behaviors.quest).toBeTruthy();
  });

  it("refuses an NPC that trades without looting", () => {
    expect(() => checkBehaviorNeeds("pedlar", { trade: {} })).toThrow(/needs loot/);
    expect(() => checkBehaviorNeeds("pedlar", { trade: {}, loot: {} })).not.toThrow();
  });
});
