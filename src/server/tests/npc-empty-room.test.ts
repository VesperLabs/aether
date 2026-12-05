// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { moveCharacterToRoom } from "../actions";
import { startTestServer, type TestServer } from "./test-server";

/** NPCs in a room nobody is in heal what they would have resting, not straight to full. */
let server: TestServer;

type Anything = any;

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

/**
 * A mob in the player's room hurt by less than one resting tick heals, and another room for the
 * player to step out to.
 */
async function hurtMob() {
  const { socket, world, player } = await server.login("warrior");
  const home = player.roomName;
  const npc = Object.values<Anything>(world.npcs).find(
    (n) => n.room?.name === home && !n.state.isDead && !n.state.isAway && !n.talks && n.aggressive,
  );
  npc.behaviors = { fight: false, wander: false };
  npc.stats.hp = npc.stats.maxHp - 1;
  const away = Object.keys(world.rooms).find(
    (name) =>
      name !== home && !Object.values<Anything>(world.players).some((p) => p.roomName === name),
  )!;
  const leaveAndReturn = async (ms: number) => {
    moveCharacterToRoom(player, away, { x: player.x, y: player.y });
    await server.run(socket, ms);
    moveCharacterToRoom(player, home, { x: player.x, y: player.y });
    await server.run(socket, 50);
  };
  return { npc, leaveAndReturn };
}

describe("an NPC in an empty room", () => {
  it("is still hurt when the player steps right back in", async () => {
    const { npc, leaveAndReturn } = await hurtMob();
    await leaveAndReturn(1000);
    expect(npc.stats.hp).toBeLessThan(npc.stats.maxHp);
  });

  it("has healed by resting when the player comes back after a resting tick", async () => {
    const { npc, leaveAndReturn } = await hurtMob();
    /* Past one 5s resting tick (`HP_REGEN_INTERVAL`) */
    await leaveAndReturn(6000);
    expect(npc.stats.hp).toBe(npc.stats.maxHp);
  });
});
