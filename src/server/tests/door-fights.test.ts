// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enterDoor, moveCharacterToRoom } from "../actions/rooms";
import { spawnNpc } from "../game-world";
import { makeOwned } from "../owned-npcs";
import { startTestServer, type TestServer } from "./test-server";

/** Going through a door leaves fights behind, even a door to another spot in the same map. */
let server: TestServer;

type Anything = any;

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

describe("fights through doors", () => {
  it("a same-map door drops the mobs' hold on you and your follower's on them", async () => {
    const { player } = await server.login("warrior");
    const door = server.world.doors.mine["door-1"];
    moveCharacterToRoom(player, "mine", { x: door.x + 8, y: door.y + 8 });
    const room = server.world.rooms.mine;
    const spider: Anything = spawnNpc(server.world, room, {
      name: "spider",
      x: player.x + 40,
      y: player.y,
    })!;
    const pet: Anything = spawnNpc(server.world, room, { name: "crab", x: player.x, y: player.y })!;
    makeOwned(pet, player);
    spider.addThreat(player.socketId, 100);
    spider.addThreat(pet.id, 100);
    spider.setLockedPlayerId(player.socketId);
    pet.addThreat(spider.id, 100);
    pet.setLockedPlayerId(spider.id);

    expect(enterDoor(player, "door-1")).toBe(true);

    expect(player.roomName).toBe("mine");
    expect(pet.roomName).toBe("mine");
    expect(spider.threat).toEqual({});
    expect(spider.state.lockedPlayerId).toBeFalsy();
    expect(pet.threat).toEqual({});
    expect(pet.state.lockedPlayerId).toBeFalsy();
  });
});
