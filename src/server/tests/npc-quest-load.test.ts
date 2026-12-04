// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ItemBuilder } from "@/content";
import { acceptQuest } from "../actions";
import { senseQuest } from "../npc-quests";
import { senseSnack } from "../npc-supplies";
import { moveNpc } from "../npc-room";
import { createServerDice } from "../server-dice";
import { startTestServer, TEST_SEED, type TestServer } from "./test-server";

/** Adventurers take every quest a keeper offers, as a player does, and keep what they ask for. */
let server: TestServer;

type Anything = any;

const dice = createServerDice(TEST_SEED + 7);

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

describe("an adventurer's quests", () => {
  it("takes all a keeper offers, then keeps their items rather than eat them", async () => {
    const { world } = await server.login("warrior");
    const keeper = Object.values<Anything>(world.npcs).find((n) =>
      n.services?.quests?.some((q: Anything) => q?.id === "crab-claws"),
    );
    const npc = Object.values<Anything>(world.npcs).find(
      (n) => n !== keeper && !n.talks && !n.state.ownerId && !n.state.isDead,
    );
    npc.behaviors = { hunt: {}, quest: {}, loot: {} };
    npc.quests = [];
    if (npc.room.name !== keeper.room.name) moveNpc(npc, keeper.room, { x: keeper.x, y: keeper.y });
    Object.assign(npc, { x: keeper.x + 20, y: keeper.y });
    /* Take what it's pointed at, again and again, as it would standing at the keeper */
    const taken: string[] = [];
    for (let i = 0; i < 6; i++) {
      const giver = senseQuest(npc).giver;
      if (giver?.intent !== "accept") break;
      acceptQuest(npc, giver.questId);
      taken.push(giver.questId);
    }
    expect(taken.length).toBeGreaterThan(1);
    expect(taken).toContain("crab-claws");
    npc.inventory = [ItemBuilder.buildItem(dice, "crabClaw")];
    expect(senseSnack(npc, true, [])).toBeUndefined();
    /* Out hunting: it goes after crabs for all of them at once */
    expect(senseQuest(npc).keep).toContain("crabClaw");
  });
});
