// @vitest-environment node
import type { Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { doorArrival } from "@/rules/movement";
import { moveCharacterToRoom } from "../actions";
import { huntNearest } from "../npc-hunt";
import { getSenses } from "../npc-opt-in";
import { partyLeadOf } from "../npc-party";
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
    await server.respawn(socket, first);
    expect(JSON.stringify(first.profile)).toBe(look);
  });

  it("come back by themselves after dying", async () => {
    const { socket } = await server.login();
    const adventurer = await spawn(socket, "adventurer");
    adventurer.setDead();
    await server.respawn(socket, adventurer);
  });

  it("a follower follows its owner", async () => {
    const { socket, player } = await server.login();
    expect((await cheat(socket, "/npc spawn adventurer follower")).type).toBe("system");
    const pet = Object.values<Anything>(server.world.npcs).find(
      (npc) => npc.state.ownerId === socket.id,
    );
    player.x += 200;
    await server.until(socket, () => pet.state.behavior === "follow", { maxMs: 5000 });
  });

  it("never hunts a player's companion", async () => {
    const { socket, player } = await server.login();
    expect((await cheat(socket, "/npc spawn crab follower")).type).toBe("system");
    const companion = Object.values<Anything>(server.world.npcs).find(
      (npc) => npc.state.ownerId === socket.id,
    );
    expect((await cheat(socket, "/npc spawn adventurer")).type).toBe("system");
    const hunter = Object.values<Anything>(server.world.npcs).find(
      (npc) => npc.name === "adventurer" && npc.state.isCheatSpawned && !npc.state.ownerId,
    );
    hunter.x = player.x + 40;
    hunter.y = player.y;
    companion.x = hunter.x;
    companion.y = player.y;
    huntNearest(hunter, {} as Anything, []);
    expect(hunter.threatTargetId()).not.toBe(companion.id);
    socket.disconnect();
  });
});

describe("adventurers in a party", () => {
  /** Logs in, spawns an adventurer and has it join the player's party. */
  async function partyWithAdventurer() {
    const login = await server.login();
    const adventurer = await spawn(login.socket, "adventurer");
    adventurer.x = login.player.x;
    adventurer.y = login.player.y;
    login.socket.emit("inviteToParty", adventurer.id);
    await server.until(login.socket, () => !!adventurer.partyId, { maxMs: 5000 });
    return { ...login, adventurer };
  }

  /** Sends `player` through the first door out of their room; returns the room it leads to. */
  function goThroughDoor(player: Anything): string {
    const door: Anything = Object.values(server.world.doors[player.roomName] ?? {})[0];
    const next = server.world.doors[door.destMap][door.destDoor];
    moveCharacterToRoom(player, door.destMap, doorArrival(player, door, next));
    return door.destMap;
  }

  it("is listed and joins from another room, then heads for its party", async () => {
    const { socket, player } = await server.login();
    const adventurer = await spawn(socket, "adventurer");
    const from = adventurer.room.name;
    goThroughDoor(player);
    const online = once(socket, "onlinePlayers");
    socket.emit("listPlayers");
    const [listed] = await online;
    expect(listed.map((c: Anything) => c.id)).toContain(adventurer.id);
    socket.emit("inviteToParty", adventurer.id);
    await server.until(socket, () => !!adventurer.partyId, { maxMs: 5000 });
    expect(adventurer.room.name).toBe(from);
    socket.disconnect();
  });

  it("let go in a room nobody is in, it is back where it spawned", async () => {
    const { socket, player, adventurer } = await partyWithAdventurer();
    const spawnRoom = adventurer.room.name;
    goThroughDoor(player);
    moveCharacterToRoom(adventurer, player.roomName, { x: player.x, y: player.y });
    goThroughDoor(player);
    const left = adventurer.room.name;
    socket.emit("partyLeave");
    await server.until(socket, () => !adventurer.partyId, { maxMs: 5000 });
    await server.run(socket, 500);
    expect(left).not.toBe(spawnRoom);
    expect(adventurer.room.name).toBe(spawnRoom);
    socket.disconnect();
  });

  it("joins from the chat's /invite, by its name", async () => {
    const { socket, player } = await server.login();
    const adventurer = await spawn(socket, "adventurer");
    adventurer.x = player.x;
    adventurer.y = player.y;
    socket.emit("message", { message: `/invite ${adventurer.profile.userName.toLowerCase()}` });
    await server.until(socket, () => adventurer.partyId === player.partyId && !!player.partyId, {
      maxMs: 5000,
    });
    socket.disconnect();
  });

  it("never appears on its party when they walk away", async () => {
    const { socket, player, adventurer } = await partyWithAdventurer();
    adventurer.x = player.x + 1000;
    await server.run(socket, 500);
    expect(Math.hypot(adventurer.x - player.x, adventurer.y - player.y)).toBeGreaterThan(480);
  });

  it("stays in a room others still watch, heading for the door its party took", async () => {
    const { socket, player, adventurer } = await partyWithAdventurer();
    const other = await server.login();
    const from = adventurer.room.name;
    const to = goThroughDoor(player);
    await server.run(socket, 500);
    expect(adventurer.room.name).toBe(from);
    expect(getSenses(adventurer)?.door).toBeTruthy();
    expect(to).not.toBe(from);
    other.socket.disconnect();
    socket.disconnect();
  });

  it("left alone in a room, walks through the door after its party", async () => {
    const { socket, player, adventurer } = await partyWithAdventurer();
    /* Away from the other tests' players, in a room only they share */
    goThroughDoor(player);
    moveCharacterToRoom(adventurer, player.roomName, { x: player.x, y: player.y });
    const from = player.roomName;
    const to = goThroughDoor(player);
    /* Never appears on them: it sets off walking, its room kept going by it */
    await server.until(socket, () => !!(adventurer.vx || adventurer.vy), { maxMs: 5000 });
    expect(adventurer.room.name).toBe(from);
    await server.until(socket, () => adventurer.room.name === to, { maxMs: 60000 });
    socket.disconnect();
  });

  it("respawns where it spawned and keeps going, not on its party", async () => {
    const { socket, player, adventurer } = await partyWithAdventurer();
    goThroughDoor(player);
    moveCharacterToRoom(adventurer, player.roomName, { x: player.x, y: player.y });
    adventurer.setDead();
    await server.respawn(socket, adventurer);
    await server.run(socket, 500);
    expect(adventurer.room.name).not.toBe(player.roomName);
    expect(adventurer.unwatchedSince).toBeUndefined();
    socket.disconnect();
  });

  it("killed in a room its party then leaves, it still respawns where it spawned", async () => {
    const { socket, player, adventurer } = await partyWithAdventurer();
    goThroughDoor(player);
    const diedIn = player.roomName;
    moveCharacterToRoom(adventurer, diedIn, { x: player.x, y: player.y });
    adventurer.setDead();
    goThroughDoor(player);
    await server.respawn(socket, adventurer);
    expect(adventurer.state.isDead).toBe(false);
    expect(adventurer.room.name).not.toBe(diedIn);
    socket.disconnect();
  });

  it("picks no fights of its own, only its party's", async () => {
    const { socket, adventurer } = await partyWithAdventurer();
    expect(adventurer.behaviors.fight.starts).toBe("whenHit");
    await server.run(socket, 3000);
    expect(adventurer.threatTargetId()).toBeFalsy();
    socket.disconnect();
  });

  it("follows its party's leader, never one who left it", async () => {
    const { socket, player, adventurer } = await partyWithAdventurer();
    const friend = await server.login();
    const invite = once(friend.socket, "partyInvite");
    socket.emit("inviteToParty", friend.player.socketId);
    const [{ partyId }] = await invite;
    friend.socket.emit("partyAccept", partyId);
    await server.until(friend.socket, () => friend.player.partyId === partyId, { maxMs: 5000 });
    expect(partyLeadOf(adventurer)).toBe(player);
    socket.emit("partyLeave");
    await server.until(socket, () => !player.partyId, { maxMs: 5000 });
    expect(adventurer.partyId).toBe(partyId);
    expect(partyLeadOf(adventurer)).toBe(friend.player);
    /* Leadership skipped the adventurer, though it joined first */
    const party = server.world.partyState.parties.find((p: Anything) => p.id === partyId);
    expect(party.members.find((m: Anything) => m.isLeader)?.id).toBe(friend.player.id);
    socket.disconnect();
    friend.socket.disconnect();
  });

  it("no party is adventurers alone: once its last player leaves, they all go", async () => {
    const { socket, player, adventurer } = await partyWithAdventurer();
    const other = await spawn(socket, "adventurer");
    other.x = player.x;
    other.y = player.y;
    socket.emit("inviteToParty", other.id);
    await server.until(socket, () => other.partyId === player.partyId, { maxMs: 5000 });
    socket.emit("partyLeave");
    await server.until(socket, () => !player.partyId, { maxMs: 5000 });
    await server.run(socket, 500);
    expect(adventurer.partyId).toBeFalsy();
    expect(other.partyId).toBeFalsy();
    expect(partyLeadOf(adventurer)).toBeUndefined();
    socket.disconnect();
  });
});
