// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { releaseCast, startCast } from "../actions";
import { startTestServer, type TestServer } from "./test-server";

/** NPCs cast through the same actions as players: they pay, and charge, the same way. */
let server: TestServer;

type Anything = any;

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

/** A mob in the player's room holding a mage's charged fireball, its own brain switched off. */
async function casterMob() {
  const { socket, world, player } = await server.login("mage");
  const mob = Object.values<Anything>(world.npcs).find(
    (npc) =>
      npc.room?.name === player.roomName && !npc.state.isDead && !npc.talks && npc.aggressive,
  );
  mob.update = () => {};
  mob.vx = mob.vy = 0;
  mob.abilities = { 1: player.abilities[1] };
  mob.stats.critChance = 0;
  /* Nothing else in the room may kill it between casts */
  mob.stats.hp = mob.stats.maxHp = 100000;
  Object.assign(player.stats, { dodgeChance: 0, blockChance: 0, hp: 100000, maxHp: 100000 });
  const place = () => {
    player.x = mob.x + 40;
    player.y = mob.y;
  };
  place();
  return { socket, mob, player, place };
}

describe("npc casting", () => {
  it("a charged NPC spell pays its mp and hits harder with a longer hold", async () => {
    const { socket, mob, player, place } = await casterMob();
    const mpCost = mob.abilities[1].cast.mpCost;
    let dealt = 0;
    server.world.events.on("characterDamaged", ({ attackerId, victimId, amount }: Anything) => {
      if (attackerId === mob.id && victimId === player.characterId) dealt += amount;
    });
    const hitFor = async (heldMs: number) => {
      dealt = 0;
      mob.state.lastCast = {};
      mob.stats.mp = mob.stats.maxMp = 100;
      expect(startCast(mob, 1)).toBe(true);
      await server.run(socket, heldMs);
      releaseCast(mob, 0, heldMs);
      expect(mob.stats.mp).toBe(100 - mpCost);
      await server.until(socket, () => dealt > 0, { step: place, everyMs: 50 });
      return dealt;
    };
    const tap = await hitFor(0);
    const full = await hitFor(800);
    expect(full).toBeGreaterThan(tap);
  });

  it("an NPC without the mp is refused, as a player is", async () => {
    const { mob } = await casterMob();
    mob.state.lastCast = {};
    mob.stats.mp = 0;
    expect(startCast(mob, 1)).toBe(false);
    expect(mob.pendingCast).toBeUndefined();
  });
});
