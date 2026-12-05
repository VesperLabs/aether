// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ItemBuilder } from "@/content";
import { equipSoon, isBusyEquipping } from "../npc-errand";
import { hushNarration, narrateErrand, settleNarration } from "../speech-bubble";
import { performNpcAction } from "../npc-intents";
import { spawnLoot } from "../loot-adapter";
import { createServerDice } from "../server-dice";
import { startTestServer, TEST_SEED, type TestServer } from "./test-server";

/** NPCs that `narrate` say what they do over their heads. */
let server: TestServer;

type Anything = any;

const dice = createServerDice(TEST_SEED + 9);

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

/** A wandering mob in the player's room, made to equip and given these behaviors. */
async function equipper(behaviors: Record<string, unknown>) {
  const { socket, world, player } = await server.login("warrior");
  /* A mob that walks about all day: not a keeper, a pet, or a critter that goes away at times */
  const candidates = Object.values<Anything>(world.npcs).filter(
    (n) =>
      n.room?.name === player.roomName &&
      !n.state.isDead &&
      !n.state.isAway &&
      !n.talks &&
      !n.state.ownerId,
  );
  const npc = candidates.find((n) => n.aggressive) ?? candidates[0];
  npc.behaviors = { fight: false, wander: false, loot: {}, equip: {}, ...behaviors };
  Object.assign(npc.stats, { dexterity: 999, strength: 999, intelligence: 999 });
  delete npc.equipment.boots;
  npc.inventory = [ItemBuilder.buildItem(dice, "rawhideBoots")];
  npc.state.bubbleMessage = null;
  return { socket, npc, world };
}

describe("narrate", () => {
  it("shows the bag for exactly as long as it takes putting gear on", async () => {
    const { socket, npc } = await equipper({ narrate: {} });
    equipSoon(npc);
    expect(npc.state.bubbleMessage).toBe("&bag");
    await server.until(socket, () => npc.equipment.boots?.key === "rawhideBoots", { maxMs: 3000 });
    /* Lingers a moment, then goes */
    await server.until(socket, () => npc.state.bubbleMessage === null, { maxMs: 1000 });
  });

  it("one errand straight into the next keeps its icon up, no flicker", async () => {
    const { npc } = await equipper({ narrate: {} });
    narrateErrand(npc, "grab");
    hushNarration(npc);
    expect(npc.state.bubbleMessage).toBe("&grab");
    narrateErrand(npc, "turnInQuest");
    npc.hushAt = undefined;
    settleNarration(npc);
    expect(npc.state.bubbleMessage).toBe("&success");
  });

  it("a fight doesn't put it off: the bag stays up and the gear goes on as it fights", async () => {
    const { npc } = await equipper({ narrate: {} });
    equipSoon(npc);
    const fighting = { lockedPlayerId: "someone" };
    expect(isBusyEquipping(npc, fighting)).toBe(false);
    expect(npc.state.bubbleMessage).toBe("&bag");
    npc.equipAt = 0;
    isBusyEquipping(npc, fighting);
    expect(npc.equipment.boots?.key).toBe("rawhideBoots");
  });

  it("one that doesn't keeps quiet", async () => {
    const { socket, npc } = await equipper({});
    equipSoon(npc);
    await server.until(socket, () => npc.equipment.boots?.key === "rawhideBoots", { maxMs: 3000 });
    expect(npc.state.bubbleMessage).toBeNull();
  });

  it("picking up gold shows no bag: there's nothing to put on", async () => {
    const { npc, world } = await equipper({ narrate: {} });
    const gold = { id: "narrate-gold", type: "gold", amount: 7 } as Anything;
    spawnLoot(world, npc.room.name, { x: npc.x, y: npc.y, item: gold });
    const loot = Object.values<Anything>(world.loots).find((l) => l.item?.id === gold.id);
    performNpcAction(npc, { type: "grab", lootId: loot.id }, undefined);
    npc.errand.doneAt = 0;
    performNpcAction(npc, { type: "grab", lootId: loot.id }, undefined);
    expect(npc.gold).toBeGreaterThan(0);
    expect(npc.equipAt).toBeUndefined();
    npc.hushAt = 0;
    settleNarration(npc);
    expect(npc.state.bubbleMessage).toBeNull();
  });
});
