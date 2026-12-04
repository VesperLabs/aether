// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { actors4 } from "@/content/actors/actors-4";
import { startTestServer, type TestServer } from "./test-server";

/** An adventurer killed mid-fight comes back and gets on with adventuring. */
let server: TestServer;

type Anything = any;

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

describe("adventurer respawn", () => {
  it("killed mid-errand, it respawns and moves on, the keeper and talkers let go", async () => {
    const { socket, world, player } = await server.login("warrior");
    const candidates = Object.values<Anything>(world.npcs).filter(
      (n) => n.room?.name === player.roomName && !n.state.isDead && !n.talks && !n.state.ownerId,
    );
    const npc = candidates.find((n) => n.aggressive) ?? candidates[0];
    npc.behaviors = { ...actors4.adventurer.behaviors };
    player.stats.hp = player.stats.maxHp = 100000;
    await server.run(socket, 3000);
    /* Dies talking to someone, partway through an errand with a keeper */
    const keeper = Object.values<Anything>(world.npcs).find((n) => n.talks);
    npc.talkingIds.push(player.id);
    npc.errand = { key: `sell:${keeper.id}`, doneAt: Infinity, keeperId: keeper.id };
    keeper.talkingIds.push(npc.id);
    npc.stats.hp = 0;
    npc.setDead();
    expect(npc.talkingIds).toEqual([]);
    expect(keeper.talkingIds).not.toContain(npc.id);
    await server.until(socket, () => !npc.state.isDead, { maxMs: 600_000, everyMs: 1000 });
    const start = { x: npc.x, y: npc.y };
    await server.run(socket, 20_000);
    expect(Math.hypot(npc.x - start.x, npc.y - start.y)).toBeGreaterThan(50);
  }, 120000);
});
