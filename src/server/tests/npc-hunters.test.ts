// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vitest";
import { startTestServer, type TestServer } from "./test-server";
import { optedIn as optIn } from "./opted-in";

/** NPCs that opt into hunting: what they go after, and how they rest, in a real world. */
let server: TestServer;

type Anything = any;

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

const optedIn = (behaviors: Record<string, unknown>, roomName?: string) =>
  optIn(server, behaviors, roomName);

describe("hunters", () => {
  it("a hunter goes after a mob on sight, and the mob fights back", async () => {
    const { socket, world, npc } = await optedIn({ hunt: {}, fight: {} });
    const prey = Object.values<Anything>(world.npcs).find(
      (n) =>
        n !== npc &&
        n.room?.name === npc.room.name &&
        !n.state.isDead &&
        !n.talks &&
        n.behaviors?.fight !== false,
    );
    Object.assign(prey, { x: npc.x + 40, y: npc.y });
    /* Every other mob keeps out of it: ones that attack on sight would join in */
    const others = Object.values<Anything>(world.npcs).filter(
      (other) => other !== npc && other !== prey && !other.talks,
    );
    const kept = others.map((other) => other.behaviors);
    for (const other of others) other.behaviors = { fight: false };
    onTestFinished(() => others.forEach((other, i) => (other.behaviors = kept[i])));
    prey.stats.hp = prey.stats.maxHp = 100000;
    npc.stats.hp = npc.stats.maxHp = 100000;
    await server.until(socket, () => prey.stats.hp < 100000, { maxMs: 20000 });
    expect(npc.threatTargetId()).toBe(prey.id);
    await server.until(socket, () => prey.threatTargetId() === npc.id, { maxMs: 5000 });
  });

  it("a hunter's kill drops loot like a player's, and it doesn't walk home after", async () => {
    const { socket, world, npc } = await optedIn({ hunt: {}, fight: {} });
    const prey = Object.values<Anything>(world.npcs).find(
      (n) =>
        n !== npc &&
        n.room?.name === npc.room.name &&
        !n.state.isDead &&
        !n.talks &&
        n.behaviors?.fight !== false,
    );
    Object.assign(prey, { x: npc.x + 30, y: npc.y });
    Object.assign(prey.stats, { hp: 1, dodgeChance: 0, blockChance: 0 });
    npc.stats.hp = npc.stats.maxHp = 100000;
    const kills: Anything[] = [];
    world.events.on("mobKilled", (kill: Anything) => kill.mobId === prey.id && kills.push(kill));
    await server.until(socket, () => prey.state.isDead, { maxMs: 20000 });
    expect(kills).toEqual([expect.objectContaining({ killerId: npc.id })]);
    await server.run(socket, 500);
    expect(npc.state.isResetting).toBeFalsy();
  });

  it("a hurt hunter rests until it has healed before it hunts again", async () => {
    const { socket, world, npc } = await optedIn({ hunt: { restBelow: 0.5, restUntil: 0.9 } });
    const prey = Object.values<Anything>(world.npcs).find(
      (n) =>
        n !== npc &&
        n.room?.name === npc.room.name &&
        !n.state.isDead &&
        !n.talks &&
        n.behaviors?.fight !== false,
    );
    Object.assign(prey, { x: npc.x + 40, y: npc.y });
    npc.stats.hp = Math.floor(npc.stats.maxHp * 0.3);
    await server.run(socket, 1000);
    expect(npc.state.behavior).toBe("recover");
    expect(npc.threatTargetId()).toBeFalsy();
    /* Healed past `restUntil`: back to the hunt, after whichever mob is nearest */
    npc.stats.hp = npc.stats.maxHp;
    Object.assign(prey, { x: npc.x + 40, y: npc.y });
    await server.until(socket, () => !!npc.threatTargetId(), { maxMs: 5000 });
  });

  it("a hunter leaves a mob in a pack alone and goes after a lonely one", async () => {
    const { socket, world, npc } = await optedIn({ hunt: { maxCrowd: 1 }, fight: {} });
    const mobs = Object.values<Anything>(world.npcs).filter(
      (n) =>
        n !== npc &&
        n.room?.name === npc.room.name &&
        !n.state.isDead &&
        !n.talks &&
        n.behaviors?.fight !== false &&
        !n.behaviors?.hunt,
    );
    const [packed, friend1, friend2, lonely] = mobs;
    for (const mob of [packed, friend1, friend2]) mob.behaviors = { fight: { starts: "onSight" } };
    /* A pack of three close by, a lone one further off */
    Object.assign(packed, { x: npc.x + 60, y: npc.y });
    Object.assign(friend1, { x: npc.x + 70, y: npc.y + 20 });
    Object.assign(friend2, { x: npc.x + 70, y: npc.y - 20 });
    Object.assign(lonely, { x: npc.x - 120, y: npc.y });
    /* Every other mob in the room keeps out of it */
    for (const mob of mobs.slice(4)) mob.behaviors = { fight: false };
    npc.threat = {};
    /* Whole, so it isn't resting from an earlier fight */
    npc.stats.hp = npc.stats.maxHp;
    await server.until(socket, () => !!npc.threatTargetId(), { maxMs: 3000 });
    expect(npc.threatTargetId()).toBe(lonely.id);
  });
});
