// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { once, replies, startTestServer, type TestServer } from "./test-server";

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});
afterAll(() => server.close());

describe("resyncing a room", () => {
  it("sends the hero's room whole again, but not twice in a row", async () => {
    const { socket, player } = await server.login();
    const resynced = once(socket, "heroInit");
    socket.emit("resyncRoom");
    const [room] = (await resynced) as [{ socketId: string; players: { socketId: string }[] }];

    expect(room.socketId).toBe(socket.id);
    expect(room.players.some((p) => p.socketId === player.socketId)).toBe(true);
    const again = await replies(socket, "heroInit", () => socket.emit("resyncRoom"));
    expect(again).toBe(false);
    socket.disconnect();
  });

  it("sends nothing to a connection with no character", async () => {
    const socket = await server.connect();
    const answered = await replies(socket, "heroInit", () => socket.emit("resyncRoom"));
    expect(answered).toBe(false);
    socket.disconnect();
  });
});
