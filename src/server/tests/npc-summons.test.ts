// @vitest-environment node
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_SUMMON_EVERY } from "@/content";
import { spawnNpc } from "../game-world";
import { makeOwned } from "../owned-npcs";
import { startTestServer, type TestServer } from "./test-server";

/** Bosses with a `summon` behavior call in helpers while they fight. Fights run long in game time, so they get room on slow CI. */
let server: TestServer;

type Anything = any;

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

/* Each test's sockets, bosses and summons go with it, so later tests don't tick a growing world */
const sockets: Anything[] = [];
const spawned = new Set<string>();
afterEach(() => {
  for (const socket of sockets.splice(0)) socket.disconnect();
  for (const npc of Object.values<Anything>(server.world.npcs)) {
    if (!spawned.has(npc.id) && !spawned.has(npc.state.summonedBy)) continue;
    delete server.world.npcs[npc.id];
    server.world.netIds.release(npc.id);
  }
  spawned.clear();
});

const summonsOf = (boss: Anything) =>
  Object.values<Anything>(server.world.npcs).filter((npc) => npc.state.summonedBy === boss.id);

async function bossFight() {
  const { socket, player } = await server.login("warrior");
  /* Tough enough to outlast any boss between heals */
  player.baseStats.maxHp = 1_000_000;
  player.calculateStats(true);
  const room = server.world.rooms[player.roomName];
  const boss = spawnNpc(server.world, room, { name: "hogan", x: player.x + 40, y: player.y })!;
  sockets.push(socket);
  spawned.add(boss.id);
  return { socket, player, boss };
}

/** Runs `ms` with the boss kept angry at `player`, who never falls, so the fight goes on. */
async function fight(socket: Anything, player: Anything, boss: Anything, ms: number) {
  let summonsFought = false;
  for (let t = 0; t < ms; t += 100) {
    boss.addThreat(player.socketId, 100);
    player.stats.hp = player.stats.maxHp;
    await server.run(socket, 100);
    summonsFought ||= summonsOf(boss).some((s) => s.state.lockedPlayerId === player.socketId);
  }
  return summonsFought;
}

describe("boss summons", () => {
  it("calls in helpers that follow it and go after its foe, up to its max", async () => {
    const { socket, player, boss } = await bossFight();
    const summonsFought = await fight(socket, player, boss, DEFAULT_SUMMON_EVERY * 4);
    const summons = summonsOf(boss).filter((npc) => !npc.state.isDead);
    expect(summons).toHaveLength(3);
    for (const spider of summons) {
      expect(spider.name).toBe("spider");
      expect(spider.findLeader()).toBe(boss);
      expect(spider.state.noWorldDrops).toBe(true);
    }
    expect(summonsFought).toBe(true);
  }, 20_000);

  it("are gone once their boss dies, never respawning", async () => {
    const { socket, player, boss } = await bossFight();
    await fight(socket, player, boss, DEFAULT_SUMMON_EVERY * 2);
    expect(summonsOf(boss).length).toBeGreaterThan(0);
    boss.setDead();
    /* Past the summons' corpse time, before the boss respawns */
    await server.run(socket, 5_000);
    expect(summonsOf(boss)).toHaveLength(0);
  }, 20_000);

  it("never come from a pet, and a boss once caught loses its brood", async () => {
    const { socket, player, boss } = await bossFight();
    await fight(socket, player, boss, DEFAULT_SUMMON_EVERY * 2);
    expect(summonsOf(boss).length).toBeGreaterThan(0);
    const { socket: ownerSocket, player: owner } = await server.login("warrior");
    sockets.push(ownerSocket);
    makeOwned(boss, owner);
    await server.run(socket, 200);
    expect(summonsOf(boss)).toHaveLength(0);
    boss.addThreat(player.socketId, 100);
    /* Past its next summon, had it still called them */
    await server.run(socket, DEFAULT_SUMMON_EVERY * 1.5);
    expect(summonsOf(boss)).toHaveLength(0);
  }, 20_000);

  it("gives bosses several times a plain mob's hp", () => {
    const room = Object.values(server.world.rooms)[0] as Anything;
    const boss = spawnNpc(server.world, room, { name: "earthElemental", x: 100, y: 100 })!;
    const mob = spawnNpc(server.world, room, { name: "wraith", x: 100, y: 100 })!;
    spawned.add(boss.id).add(mob.id);
    /* Both level 16 */
    expect(boss.stats.maxHp).toBeGreaterThanOrEqual(mob.stats.maxHp * 4);
  });
});
