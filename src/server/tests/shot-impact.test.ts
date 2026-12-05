// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "./test-server";
import { loginWatching, weakMobNear } from "./combat-fixtures";

/** Hits carried by a flying shot name it, so clients play that shot's impact. */
let server: TestServer;
const login = (charClass: string) => loginWatching(server, charClass);

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

describe("shot impacts", () => {
  it("a flying spell's hits name the shot and where it touched them", async () => {
    const { socket, world, player, events } = await login("mage");
    const { mob, place } = weakMobNear(world, player, { x: 40, y: 0 });
    mob.stats.hp = mob.stats.maxHp = 100000;
    /* Aimed straight at it: a timed spell flies along the player's last aim */
    player.state.lastAngle = 0;
    socket.emit("startCast", { abilitySlot: 1 });
    socket.emit("releaseCast", {});
    await server.until(socket, () => mob.stats.hp < 100000, { step: place, everyMs: 50 });
    const hit = events.assignDamage.flat().find((h) => h.to === mob.id);
    expect(hit.shot).toEqual({
      id: expect.any(String),
      x: expect.any(Number),
      y: expect.any(Number),
    });
    expect(Math.abs(hit.shot.x)).toBeLessThan(40);
  });

  it("a swing's hits name no shot", async () => {
    const { socket, world, player, events } = await login("warrior");
    const { mob, place } = weakMobNear(world, player, { x: 0, y: 0 });
    await server.until(socket, () => mob.state.isDead, {
      step: () => {
        place();
        socket.emit("attack", { count: 1, direction: "down", castAngle: 0 });
      },
      everyMs: 150,
    });
    const hits = events.assignDamage.flat().filter((h) => h.to === mob.id);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.shot === undefined)).toBe(true);
  });

  it("a fireball's killing hit names the shot its cast announced, so screens stop it there", async () => {
    const { socket, world, player, events } = await login("mage");
    const { mob, place } = weakMobNear(world, player, { x: 12, y: 0 });

    await server.until(socket, () => mob.state.isDead, {
      step: () => {
        place();
        player.stats.mp = player.stats.maxMp;
        socket.emit("startCast", { abilitySlot: 1 });
        socket.emit("releaseCast", {});
      },
      everyMs: 150,
    });

    const announced = new Set(events.characterCastLanded.map((cast) => cast.shotId));
    const kill = events.assignDamage.flat().find((hit) => hit.type === "death");
    expect(kill?.shot?.id).toBeDefined();
    expect(announced.has(kill?.shot?.id)).toBe(true);
  });
});
