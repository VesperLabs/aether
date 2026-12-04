// @vitest-environment node
import type { Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "./test-server";

/** Cheat chat commands against the real game server, with ENABLE_CHEATS on. */
let server: TestServer;

type Anything = any;

/** Resolves with the first `event` whose payload matches. */
function waitFor<T = Anything>(
  socket: Socket,
  event: string,
  matches: (arg: T) => boolean = () => true,
  timeoutMs = 5000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const listener = (arg: T) => {
      if (!matches(arg)) return;
      clearTimeout(timer);
      socket.off(event, listener);
      resolve(arg);
    };
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error(`timed out waiting for "${event}"`));
    }, timeoutMs);
    socket.on(event, listener);
  });
}

async function login(charClass = "warrior") {
  const socket = await server.connect();
  const heroInit = waitFor(socket, "heroInit");
  socket.emit("demoLogin", { charClass });
  await heroInit;
  return socket;
}

/** Sends a cheat and resolves with its status line. */
function cheat(socket: Socket, command: string) {
  const reply = waitFor(socket, "message", (m: Anything) => m?.type !== "chat");
  socket.emit("message", { message: command });
  return reply;
}

const serverPlayer = (socket: Socket): Anything => server.world.players[socket.id as string];

beforeAll(async () => {
  process.env.ENABLE_CHEATS = "true";
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

describe("cheats", () => {
  it("/hp sets hp and /heal fills it", async () => {
    const socket = await login();
    await cheat(socket, "/hp 1");
    expect(serverPlayer(socket).stats.hp).toBe(1);
    await cheat(socket, "/heal");
    expect(serverPlayer(socket).stats.hp).toBe(serverPlayer(socket).stats.maxHp);
  });

  it("/give puts an item in the inventory", async () => {
    const socket = await login();
    const reply = await cheat(socket, "/give smallHpPotion 5");
    expect(reply.type).toBe("system");
    expect(serverPlayer(socket).inventory.some((i: Anything) => i?.key === "smallHpPotion")).toBe(
      true,
    );
  });

  it("/name renames the character", async () => {
    const socket = await login();
    await cheat(socket, "/name BotOne");
    expect(serverPlayer(socket).profile.userName).toBe("BotOne");
  });

  it("/tp moves within the room and /warp changes room", async () => {
    const socket = await login();
    await cheat(socket, "/tp 100 120");
    expect(serverPlayer(socket)).toMatchObject({ x: 100, y: 120 });

    const rooms = Object.keys(server.world.rooms);
    const other = rooms.find((r) => r !== serverPlayer(socket).roomName) as string;
    const arrived = waitFor(socket, "heroInit");
    await cheat(socket, `/warp ${other}`);
    await arrived;
    expect(serverPlayer(socket).roomName).toBe(other);
  });

  it("/goto joins another player", async () => {
    const leader = await login();
    await cheat(leader, "/name Leader");
    await cheat(leader, "/tp 200 200");
    const follower = await login();
    await cheat(follower, "/goto leader");
    expect(serverPlayer(follower)).toMatchObject({
      roomName: serverPlayer(leader).roomName,
      x: 200,
      y: 200,
    });
  });

  it("/npc spawn adds NPCs the room sees, /npc list shows them, and /npc clear removes them", async () => {
    const socket = await login();
    const watcher = await login();
    const joined = waitFor(watcher, "npcJoin");
    const reply = await cheat(socket, "/npc spawn crab wild 3");
    expect(reply.type).toBe("system");
    expect((await joined).state.isCheatSpawned).toBe(true);

    const removed = waitFor(watcher, "npcRemove");
    expect((await cheat(socket, "/npc list")).message).toMatch(/Crab \(wild/);
    await cheat(socket, "/npc clear");
    await removed;
    const left = Object.values(server.world.npcs).filter((n: Anything) => n.state?.isCheatSpawned);
    expect(left).toHaveLength(0);
  });

  it("/npc spawn's + flags add behaviors over the actor's, anywhere after it", async () => {
    const socket = await login();
    const reply = await cheat(socket, "/npc spawn crab +trade wild 2 +grow +travel");
    expect(reply.message).toMatch(/with \+trade \+grow \+travel/);
    const crabs = Object.values<Anything>(server.world.npcs).filter(
      (n) => n.state?.spawnedBy === socket.id,
    );
    expect(crabs).toHaveLength(2);
    expect(crabs[0].behaviors).toMatchObject({ loot: {}, trade: {}, grow: {}, travel: {} });
    expect((await cheat(socket, "/npc list")).message).toMatch(/\[grow loot trade travel\]/);
    expect((await cheat(socket, "/npc spawn crab +flying")).type).toBe("error");
    await cheat(socket, "/npc clear");
  });

  it("/season starts a season and tells every client", async () => {
    const socket = await login();
    const changed = waitFor(socket, "seasonChanged", (season) => season === "winter");
    expect((await cheat(socket, "/season w")).message).toBe("It is now winter.");
    await server.run(socket, 100);
    expect(await changed).toBe("winter");
    expect((await cheat(socket, "/season")).message).toBe("It is winter (pinned).");
    /* The test server's clock starts on January 1st */
    expect((await cheat(socket, "/season real")).message).toBe("It is now winter, as on Earth.");
  });

  it("/time sets the hour for every client", async () => {
    const socket = await login();
    const set = waitFor(socket, "hourSet");
    expect((await cheat(socket, "/time 21.5")).message).toBe("It is now 21:30.");
    expect(await set).toBeCloseTo(21.5);
    expect((await cheat(socket, "/time")).message).toBe("It is 21:30.");
  });

  it("rejects bad arguments with an error", async () => {
    const socket = await login();
    expect((await cheat(socket, "/npc spawn nothing")).type).toBe("error");
    expect((await cheat(socket, "/tp x")).type).toBe("error");
    expect((await cheat(socket, "/warp nowhere")).type).toBe("error");
    expect((await cheat(socket, "/season monsoon")).type).toBe("error");
    expect((await cheat(socket, "/time 25")).type).toBe("error");
  });

  it("/npc spawn's NPCs leave with whoever spawned them, even mid-conversation", async () => {
    const socket = await login();
    const watcher = await login();
    await cheat(socket, "/npc spawn cat wild");
    const spawnerId = socket.id;
    const [cat] = Object.values<Anything>(server.world.npcs).filter(
      (n) => n.state?.spawnedBy === spawnerId,
    );
    const talker = serverPlayer(watcher);
    talker.x = cat.x;
    talker.y = cat.y;
    watcher.emit("chatNpc", { npcId: cat.id });
    await server.until(watcher, () => cat.talkingIds.length > 0);

    const removed = waitFor(watcher, "npcRemove");
    socket.disconnect();
    await server.until(watcher, () => !server.world.npcs[cat.id]);
    expect(await removed).toBe(cat.id);
    expect(server.world.npcs[cat.id]).toBeUndefined();
  });
});
