// @vitest-environment node
import type { Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyDamage } from "../character-combat";
import { threatOfHit } from "../owned-npcs";
import { once, startTestServer, type TestServer } from "./test-server";

/** Followers from `/npc spawn ... follower`, against the real game server. */
let server: TestServer;

type Anything = any;

/** Sends a cheat and waits for the server to answer it. */
function cheat(socket: Socket, command: string): Promise<Anything> {
  return new Promise((resolve) => {
    const listener = (m: Anything) => {
      if (m?.type === "chat") return;
      socket.off("message", listener);
      resolve(m);
    };
    socket.on("message", listener);
    socket.emit("message", { message: command });
  });
}

const ownedBy = (ownerId: string): Anything[] =>
  Object.values<Anything>(server.world.npcs).filter((npc) => npc.state.ownerId === ownerId);

/** Summons one follower and returns it. */
async function summon(socket: Socket, actor: string) {
  const reply = await cheat(socket, `/npc spawn ${actor} follower`);
  expect(reply.type).toBe("system");
  const follower = ownedBy(socket.id as string).find((npc) => npc.name === actor);
  expect(follower).toBeTruthy();
  return follower;
}

beforeAll(async () => {
  process.env.ENABLE_CHEATS = "true";
  server = await startTestServer();
}, 60000);

afterEach(async () => {
  /* Spawned NPCs and followers would otherwise wander into the next test. */
  for (const npc of Object.values<Anything>(server.world.npcs)) {
    if (!npc.state.isCheatSpawned && !npc.state.ownerId) continue;
    delete server.world.npcs[npc.id];
    server.world.netIds.release(npc.id);
  }
});

afterAll(() => server?.close());

describe("followers", () => {
  it("/npc spawn ... follower gives you a follower, and /npc clear sends it away", async () => {
    const { socket } = await server.login();
    const follower = await summon(socket, "bear");
    expect((await cheat(socket, "/npc list")).message).toContain("Bear");

    await cheat(socket, "/npc clear");
    expect(server.world.npcs[follower.id]).toBeUndefined();
    expect(ownedBy(socket.id as string)).toHaveLength(0);
  });

  it("a swimmer that follows you walks on land", async () => {
    const { socket, player } = await server.login();
    const fish = await summon(socket, "fish");
    expect(fish.habitat).toBe("land");
    expect(fish.isOutOfBounds()).toBe(false);
    expect({ x: fish.x, y: fish.y }).toEqual({ x: player.x, y: player.y });
  });

  it("admin cheats can make anyone a follower, keepers included, who then stop talking", async () => {
    const { socket } = await server.login();
    const trista = await summon(socket, "trista");
    expect(trista.talks).toBe(false);
    expect(trista.services).toEqual({});
    await cheat(socket, "/npc clear");

    expect((await cheat(socket, "/npc spawn dog follower")).type).toBe("system");
    expect(ownedBy(socket.id as string).map((npc) => npc.name)).toEqual(["dog"]);
  });

  it("/npc spawn takes wild or follower, then the count, each in its place", async () => {
    const { socket } = await server.login();
    await cheat(socket, "/npc spawn crab follower 2");
    expect(ownedBy(socket.id as string)).toHaveLength(2);
    expect((await cheat(socket, "/npc spawn crab 2 follower")).type).toBe("error");
    expect((await cheat(socket, "/npc spawn crab wild 2")).type).toBe("system");
  });

  it("/npc spawn puts weapons in its hands, right then left", async () => {
    const { socket } = await server.login();
    expect((await cheat(socket, "/npc spawn crab follower 1 sword dagger")).type).toBe("system");
    const [crab] = ownedBy(socket.id as string);
    expect(crab.equipment.handRight?.key).toBe("sword");
    expect(crab.equipment.handLeft?.key).toBe("dagger");
    expect((await cheat(socket, "/npc spawn crab wild 1 healthPotion")).type).toBe("error");
    expect((await cheat(socket, "/npc spawn crab wild 1 none dagger")).type).toBe("system");
    await cheat(socket, "/npc clear");
  });

  it("follows its owner, even into another room", async () => {
    const { socket, player } = await server.login();
    const follower = await summon(socket, "crab");

    player.x += 200;
    const gap = () => Math.hypot(follower.x - player.x, follower.y - player.y);
    const before = gap();
    await server.run(socket, 1500);
    expect(follower.state.behavior).toBe("follow");
    expect(gap()).toBeLessThan(before - 40);

    await cheat(socket, "/warp mine");
    await server.run(socket, 100);
    expect(follower.room.name).toBe("mine");
    await cheat(socket, "/npc clear");
  });

  it("warps beside its owner once it has been wedged for a while, dissolving on screens", async () => {
    const { socket, player } = await server.login();
    const follower = await summon(socket, "crab");
    const warps: Anything[] = [];
    socket.on("warpNpc", (warp: Anything) => warps.push(warp));

    /* Barely able to move: it gets nowhere, as when wedged */
    follower.stats.walkSpeed = 0.5;
    player.x += 200;
    await server.run(socket, 3000);

    expect(Math.hypot(follower.x - player.x, follower.y - player.y)).toBeLessThan(40);
    expect(warps).toContainEqual(expect.objectContaining({ id: follower.id }));
    socket.off("warpNpc");
    await cheat(socket, "/npc clear");
  });

  it("comes through a door with its owner, in the room the owner loads", async () => {
    const { socket, player } = await server.login();
    const follower = await summon(socket, "crab");
    const doors = server.world.doors[player.room.name] as Record<string, Anything>;
    const door = Object.values(doors).find((d) => d.destMap && d.destDoor);
    player.x = door.centerPos.x;
    player.y = door.centerPos.y - player.bodyOffsetY;
    const init = once(socket, "heroInit");
    socket.emit("enterDoor", door.name);
    const [state] = (await init) as Anything[];
    expect(state.npcs.map((n: Anything) => n.id)).toContain(follower.id);
    await server.run(socket, 2000);
    expect(follower.room.name).toBe(door.destMap);
    expect(Math.hypot(follower.x - player.x, follower.y - player.y)).toBeLessThan(200);
    await cheat(socket, "/npc clear");
  });

  it("is never hurt by its owner's attacks", async () => {
    const { socket, player } = await server.login("warrior");
    const follower = await summon(socket, "bear");
    const hp = follower.stats.hp;
    for (let i = 0; i < 5; i++) {
      follower.x = player.x;
      follower.y = player.y + 10;
      socket.emit("attack", { count: 1, direction: "down", castAngle: Math.PI / 2 });
      await server.run(socket, 400);
    }
    expect(follower.stats.hp).toBe(hp);
    await cheat(socket, "/npc clear");
  });

  it("fights whatever attacks its owner, and the owner gets the kill", async () => {
    const { socket, player } = await server.login();
    player.stats.hp = player.stats.maxHp = 1_000_000;
    const follower = await summon(socket, "bear");
    await cheat(socket, "/npc spawn crab");
    const crab = Object.values<Anything>(server.world.npcs).find(
      (npc) => npc.name === "crab" && npc.state.spawnedBy === socket.id && !npc.state.ownerId,
    );
    crab.behaviors = { fight: { starts: "onSight" } };
    crab.stats.hp = crab.stats.maxHp = 5;
    const killsBefore = player.npcKills?.crab ?? 0;

    await server.until(socket, () => crab.state.isDead, {
      step: () => {
        crab.x = player.x + 20;
        crab.y = player.y;
        /* Players from earlier tests stand on this spawn too: make sure it goes for this one */
        crab.setLockedPlayerId(player.socketId);
        follower.state.isDead = false;
      },
      maxMs: 30000,
    });

    expect(player.npcKills.crab).toBe(killsBefore + 1);
  });

  it("draws more threat than its owner for the same hit, so it pulls foes off them", async () => {
    const { socket, player } = await server.login();
    const follower = await summon(socket, "crab");
    expect(threatOfHit(server.world, follower.id, 10)).toBeGreaterThan(
      threatOfHit(server.world, player.socketId, 10) * 2,
    );
  });

  it("joins in on whatever its owner goes for, even a swing that misses", async () => {
    const { socket, player } = await server.login();
    const follower = await summon(socket, "bear");
    await cheat(socket, "/npc spawn crab");
    const crab = Object.values<Anything>(server.world.npcs).find(
      (npc) => npc.name === "crab" && npc.state.spawnedBy === socket.id && !npc.state.ownerId,
    );
    Object.assign(crab.stats, { dodgeChance: 100, blockChance: 0 });
    const hp = crab.stats.hp;
    const hits = applyDamage(player, crab);
    expect(hits.every((hit) => hit.amount === 0)).toBe(true);
    expect(crab.stats.hp).toBe(hp);
    expect(follower.threat[crab.id]).toBeGreaterThan(0);
  });

  it("goes for whatever sets its sights on its owner, before it lands a blow", async () => {
    const { socket, player } = await server.login();
    player.stats.hp = player.stats.maxHp = 1_000_000;
    const follower = await summon(socket, "bear");
    /* Players from earlier tests stand on this spawn too: out of its sight, so it picks this one */
    for (const other of Object.values<Anything>(server.world.players)) {
      if (other !== player) other.x = player.x - 2000;
    }
    /* A zombie goes for players on sight of its own accord */
    await cheat(socket, "/npc spawn zombie");
    const zombie = Object.values<Anything>(server.world.npcs).find(
      (npc) => npc.name === "zombie" && npc.state.spawnedBy === socket.id && !npc.state.ownerId,
    );
    /* On the owner's far side from the follower, so the owner is the foe it sees first: one as
       close to the follower goes for it instead, and the follower kills it before it looks round */
    zombie.x = player.x + (follower.x > player.x ? -30 : 30);
    zombie.y = player.y;
    expect(follower.threat[zombie.id]).toBeFalsy();
    await server.until(socket, () => zombie.state.lockedPlayerId === player.socketId);
    expect(follower.threat[zombie.id]).toBeGreaterThan(0);
    await server.until(socket, () => follower.state.lockedPlayerId === zombie.id);
  });

  it("makes its foe resent the owner too, so the foe comes for them once it is dead", async () => {
    const { socket, player } = await server.login();
    const follower = await summon(socket, "bear");
    await cheat(socket, "/npc spawn crab");
    const crab = Object.values<Anything>(server.world.npcs).find(
      (npc) => npc.name === "crab" && npc.state.spawnedBy === socket.id && !npc.state.ownerId,
    );
    server.world.events.emit("characterDamaged", {
      victimId: crab.id,
      attackerId: follower.id,
      amount: 5,
    } as Anything);
    expect(crab.threat[player.socketId]).toBeGreaterThan(0);
    expect(crab.threat[follower.id]).toBeGreaterThan(crab.threat[player.socketId]);

    follower.state.isDead = true;
    crab.threat = Object.fromEntries(
      Object.entries<number>(crab.threat).filter(([id]) => id !== follower.id),
    );
    expect(crab.threatTargetId()).toBe(player.socketId);
  });

  it("sneaks only when its owner does, out of a fight", async () => {
    const { socket, player } = await server.login();
    const follower = await summon(socket, "whiteFang");
    expect(follower.abilities["1"]?.base).toBe("stealth");
    await server.run(socket, 5000);
    expect(follower.hasBuff("stealth")).toBe(false);
    player.addBuff({ name: "stealth", level: 1, caster: player });
    await server.until(socket, () => follower.hasBuff("stealth"), { maxMs: 10000 });
  }, 30000);

  it("mills about near its owner once they stand still a while", async () => {
    const { socket } = await server.login();
    const follower = await summon(socket, "whiteFang");
    await server.run(socket, 4000);
    const spots = new Set<string>();
    await server.until(socket, () => spots.size > 3, {
      step: () => spots.add(`${Math.round(follower.x)},${Math.round(follower.y)}`),
      maxMs: 15000,
    });
  }, 30000);
});
