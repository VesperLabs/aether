// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "./test-server";

/**
 * Ms of work per server tick with every NPC room watched. Off by default; run with
 * `BENCH=1 npx vitest run src/server/tests/tick-benchmark.test.ts` and compare against the
 * baseline recorded in the PR that changes NPC code. `BENCH=opt-in` gives every NPC the opt-in
 * behaviors too (loot, trade, travel, grow), for what they cost on top.
 */
let server: TestServer;

type Anything = any;

const TICKS = 600;

beforeAll(async () => {
  if (process.env.BENCH) server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

describe.skipIf(!process.env.BENCH)("tick benchmark", () => {
  it("measures tick work with every NPC room watched", async () => {
    const { world } = server;
    const npcRooms = [
      ...new Set(Object.values<Anything>(world.npcs).map((npc) => npc.room?.name)),
    ].filter(Boolean) as string[];
    /* One idle player per room, standing on that room's first NPC's spawn so the NPCs wake */
    let socket: Anything;
    for (const roomName of npcRooms) {
      const login = await server.login("warrior");
      socket = login.socket;
      const npc = Object.values<Anything>(world.npcs).find((n) => n.room?.name === roomName);
      Object.assign(login.player, { roomName, x: npc.x, y: npc.y });
      login.player.state.isDead = true;
    }

    if (process.env.BENCH === "opt-in") {
      for (const npc of Object.values<Anything>(world.npcs)) {
        const optIns = { loot: {}, trade: {}, travel: { route: "roam", stay: 0 }, grow: {} };
        npc.behaviors = { ...npc.behaviors, ...optIns };
      }
    }
    world.tickHealth.samples = [];
    const tickMs = world.tickHealth.targetTickMs;
    const works: number[] = [];
    for (let i = 0; i < TICKS; i++) {
      await server.run(socket, tickMs);
      works.push(...world.tickHealth.samples.map((s: Anything) => s.work));
      world.tickHealth.samples = [];
    }
    works.sort((a, b) => a - b);
    const mean = works.reduce((sum, w) => sum + w, 0) / works.length;
    const p95 = works[Math.floor(works.length * 0.95)];
    console.log(
      `tick benchmark (${process.env.BENCH}): ${Object.keys(world.npcs).length} npcs, ${npcRooms.length} watched rooms, ` +
        `${works.length} ticks, mean ${mean.toFixed(3)}ms, p95 ${p95.toFixed(3)}ms`,
    );
    expect(works.length).toBeGreaterThan(0);
  }, 120000);
});
