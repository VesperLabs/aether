// @vitest-environment node
import type { Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { once, startTestServer, type TestServer } from "./test-server";

/** Adventurers: ordinary actors whose `behaviors` make them act their own way, on the same brain as mobs. */
let server: TestServer;

type Anything = any;

async function cheat(socket: Socket, command: string): Promise<Anything> {
  const reply = once(socket, "message");
  socket.emit("message", { message: command });
  return (await reply)[0];
}

/** Spawns one of `actor` next to the player and returns it. */
async function spawn(socket: Socket, actor: string): Promise<Anything> {
  expect((await cheat(socket, `/npc spawn ${actor}`)).type).toBe("system");
  return Object.values<Anything>(server.world.npcs).find(
    (npc) => npc.name === actor && npc.state.isCheatSpawned,
  );
}

beforeAll(async () => {
  process.env.ENABLE_CHEATS = "true";
  server = await startTestServer();
}, 60000);

afterEach(() => {
  for (const npc of Object.values<Anything>(server.world.npcs)) {
    if (!npc.state.isCheatSpawned && !npc.state.ownerId) continue;
    delete server.world.npcs[npc.id];
    server.world.netIds.release(npc.id);
  }
});

afterAll(() => server?.close());

describe("adventurers", () => {
  it("spawn with the body and gear their actor gives them", async () => {
    const { socket } = await server.login();
    const joined = once(socket, "npcJoin");
    const adventurer = await spawn(socket, "adventurer");
    expect((await joined)[0].profile.race).toBe("human");
    /* A class of its own, with that class's starting weapon and spell */
    const kit: Record<string, string> = {
      warrior: "hatchet",
      mage: "wand",
      rogue: "katar",
      cleric: "staff",
    };
    expect(adventurer.equipment.handRight?.key).toBe(kit[adventurer.charClass]);
    expect(adventurer.abilities[1]).toBeTruthy();
    /* Listed in the party screen, to invite */
    expect((await joined)[0].state.joinsParty).toBe(true);
  });

  it("one that guards stays where it spawned", async () => {
    const { socket } = await server.login();
    /* A keeper: she guards her stall */
    const ale = await spawn(socket, "ale");
    let moving = false;
    for (let ms = 0; ms < 3000; ms += 100) {
      await server.run(socket, 100);
      moving ||= ale.vx !== 0 || ale.vy !== 0;
    }
    expect(ale.state.behavior).toBe("guard");
    expect(moving).toBe(false);
  });

  it("an adventurer goes about on its own", async () => {
    const { socket } = await server.login();
    const adventurer = await spawn(socket, "adventurer");
    const start = { x: adventurer.x, y: adventurer.y };
    await server.until(
      socket,
      () => Math.hypot(adventurer.x - start.x, adventurer.y - start.y) > 4,
      {
        maxMs: 30000,
      },
    );
  });

  it("each adventurer rolls its own look, and keeps it through a respawn", async () => {
    const { socket } = await server.login();
    expect((await cheat(socket, "/npc spawn adventurer wild 6")).type).toBe("system");
    const crowd = Object.values<Anything>(server.world.npcs).filter(
      (npc) => npc.name === "adventurer" && npc.state.isCheatSpawned,
    );
    const looks = new Set(crowd.map((npc) => JSON.stringify(npc.profile)));
    expect(looks.size).toBeGreaterThan(1);
    const [first] = crowd;
    const look = JSON.stringify(first.profile);
    first.setDead();
    await server.until(socket, () => !first.state.isDead, { maxMs: 20000 });
    expect(JSON.stringify(first.profile)).toBe(look);
  });

  it("come back by themselves after dying", async () => {
    const { socket } = await server.login();
    const adventurer = await spawn(socket, "adventurer");
    adventurer.setDead();
    await server.until(socket, () => !adventurer.state.isDead, { maxMs: 20000 });
  });

  it("a follower follows its owner", async () => {
    const { socket, player } = await server.login();
    const adventurer = await spawn(socket, "adventurer");
    adventurer.x = player.x;
    adventurer.y = player.y;
    expect((await cheat(socket, "/npc follow adventurer")).type).toBe("system");
    const pet = Object.values<Anything>(server.world.npcs).find(
      (npc) => npc.state.ownerId === socket.id,
    );
    player.x += 200;
    await server.until(socket, () => pet.state.behavior === "follow", { maxMs: 5000 });
  });
});
