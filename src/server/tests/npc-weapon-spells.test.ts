// @vitest-environment node
import type { Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ItemBuilder } from "@/content";
import { createServerDice } from "../server-dice";
import { once, startTestServer, TEST_SEED, type TestServer } from "./test-server";

/** Hunters strike with their weapon spells (flame slash) mid-melee, as a warrior player does. */
let server: TestServer;

type Anything = any;

const dice = createServerDice(TEST_SEED + 6);

beforeAll(async () => {
  process.env.ENABLE_CHEATS = "true";
  server = await startTestServer();
}, 60000);

afterEach(() => {
  for (const npc of Object.values<Anything>(server.world.npcs)) {
    if (!npc.state.isCheatSpawned) continue;
    delete server.world.npcs[npc.id];
    server.world.netIds.release(npc.id);
  }
});

/** Spawns an adventurer next to the player. */
async function spawnAdventurer(socket: Socket): Promise<Anything> {
  const reply = once(socket, "message");
  socket.emit("message", { message: "/npc spawn adventurer" });
  expect((await reply)[0].type).toBe("system");
  return Object.values<Anything>(server.world.npcs).find(
    (npc) => npc.name === "adventurer" && npc.state.isCheatSpawned,
  );
}

afterAll(() => server?.close());

/** An adventurer of `charClass` with this weapon and these abilities, its prey (a mob) beside it. */
async function hunterBesidePrey(charClass: string, weapon: string, ...spells: string[]) {
  const { socket, world, player } = await server.login("warrior");
  const prey = Object.values<Anything>(world.npcs).find(
    (n) =>
      n.room?.name === player.roomName &&
      !n.state.isDead &&
      !n.talks &&
      !n.playerLike &&
      n.behaviors?.fight !== false,
  );
  const npc = await spawnAdventurer(socket);
  /* Only the fight: it doesn't wander off to loot, sell or travel mid-test */
  npc.behaviors = { hunt: {}, fight: {} };
  npc.charClass = charClass;
  npc.equipment.handRight = ItemBuilder.buildItem(dice, weapon);
  npc.equipment.handLeft = null;
  npc.abilities = Object.fromEntries(
    spells.map((key, i) => [String(i + 1), ItemBuilder.buildItem(dice, key)]),
  );
  npc.calculateStats();
  Object.assign(npc.stats, { mp: 1000, maxMp: 1000, hp: 100000, maxHp: 100000 });
  Object.assign(prey.stats, { hp: 100000, maxHp: 100000 });
  Object.assign(npc, { x: prey.x + 20, y: prey.y });
  player.stats.hp = player.stats.maxHp = 100000;
  return { socket, world, npc, prey };
}

describe("weapon spells", () => {
  it("a warrior hunter charges flame slash into its swings, with a windup, never a cast", async () => {
    const { socket, world, npc } = await hunterBesidePrey("warrior", "hatchet", "flameSlash");
    const windups: Anything[] = [];
    const slashes: Anything[] = [];
    world.events.on("characterCastStarted", (e: Anything) => {
      if (e.characterId === npc.id && e.abilitySlot === "1") windups.push(e);
    });
    world.events.on("characterAttacked", (e: Anything) => {
      if (e.characterId === npc.id && e.abilitySlot === "1") slashes.push(e);
    });
    await server.until(socket, () => !!npc.state.lastCast?.["flame-slash"], { maxMs: 30000 });
    await server.run(socket, 1000);
    expect(windups.length).toBeGreaterThan(0);
    expect(windups.every((w) => w.kind === "attack")).toBe(true);
    expect(npc.pendingCast).toBeUndefined();
    /* Each flame slash it winds up lands as one: none refused at the release, to charge again */
    expect(slashes.length).toBe(windups.length);
  }, 60000);

  it("its foe dying mid-charge calls the charged cast off, never leaving it rooted", async () => {
    const { socket, npc, prey } = await hunterBesidePrey("mage", "wand", "fireball", "quake");
    Object.assign(npc, { x: prey.x + 90, y: prey.y });
    await server.until(socket, () => !!npc.pendingCast, { maxMs: 30000, everyMs: 10 });
    prey.stats.hp = 0;
    prey.setDead();
    await server.run(socket, 3000);
    expect(npc.pendingCast).toBeUndefined();
  }, 60000);

  it("a mage hunter with fireball and quake casts both, stepping in for quake", async () => {
    const { socket, npc, prey } = await hunterBesidePrey("mage", "wand", "fireball", "quake");
    Object.assign(npc, { x: prey.x + 90, y: prey.y });
    await server.until(
      socket,
      () => {
        Object.assign(prey.stats, { hp: 100000 });
        return !!npc.state.lastCast?.fireball && !!npc.state.lastCast?.quake;
      },
      { maxMs: 30000 },
    );
    expect(npc.state.lastCast.quake).toBeGreaterThan(0);
  }, 60000);
});
