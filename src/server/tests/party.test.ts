// @vitest-environment node
import type { Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { goldItem } from "@/rules/loot";
import { issuePlayTicket } from "../auth/play-tickets";
import { spawnLoot } from "../loot-adapter";
import { settle, startTestServer, type TestServer } from "./test-server";

/** Party flows against the real game server with two connected clients. */
let server: TestServer;

type Anything = any;

function once<T = Anything>(socket: Socket, event: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`timed out waiting for "${event}"`)),
      timeoutMs,
    );
    socket.once(event, (arg: T) => {
      clearTimeout(timer);
      resolve(arg);
    });
  });
}

async function login(charClass = "warrior", email?: string) {
  const socket = await server.connect();
  const heroInit = once(socket, "heroInit");
  if (email) socket.emit("ticketLogin", { ticket: issuePlayTicket(email, server.world.now()) });
  else socket.emit("demoLogin", { charClass });
  await heroInit;
  return socket;
}

const ping = (socket: Socket) => settle(socket).then(() => true);

/** Two logged-in players, `a` leading a party with `b` as a member. */
/** Resolves with the next `count` payloads of `event`, in order. */
function collect<T = Anything>(socket: Socket, event: string, count: number): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const payloads: T[] = [];
    const timer = setTimeout(() => reject(new Error(`timed out waiting for "${event}"`)), 5000);
    const onEvent = (arg: T) => {
      payloads.push(arg);
      if (payloads.length < count) return;
      clearTimeout(timer);
      socket.off(event, onEvent);
      resolve(payloads);
    };
    socket.on(event, onEvent);
  });
}

async function partyOfTwo() {
  const a = await login("warrior");
  const b = await login("mage");
  /* Inviting sends the inviter two updates: they joined, then who is invited */
  const aJoined = collect(a, "partyUpdate", 2);
  const invite = once(b, "partyInvite");
  a.emit("inviteToParty", b.id);
  await aJoined;
  const { partyId } = await invite;
  const aUpdate = once(a, "partyUpdate");
  const bUpdate = once(b, "partyUpdate");
  b.emit("partyAccept", partyId);
  return { a, b, partyId, aUpdate: await aUpdate, bUpdate: await bUpdate };
}

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

describe("party", () => {
  it("inviting creates a party led by the inviter and sends the invite", async () => {
    const a = await login("warrior");
    const b = await login("mage");
    const created = collect(a, "partyUpdate", 2);
    const invite = once(b, "partyInvite");
    a.emit("inviteToParty", b.id);
    const [update, invited] = await created;
    expect(update.message).toContain("has joined the party");
    /* The inviter learns who is invited, for their pending invite button */
    expect(invited.party.invitees).toEqual([{ id: b.id, inviterId: a.id }]);
    expect(update.party.members).toEqual([expect.objectContaining({ id: a.id, isLeader: true })]);
    const received = await invite;
    expect(received.partyId).toBe(update.party.id);
    expect(received.inviter.socketId).toBe(a.id);
  });

  it("inviting an unknown player answers with an error", async () => {
    const a = await login("rogue");
    const error = once(a, "message");
    a.emit("inviteToParty", "nobody");
    expect(await error).toMatchObject({ type: "error", message: "Invalid player to invite." });
  });

  it("accepting adds the invitee and tells both members", async () => {
    const { a, b, aUpdate, bUpdate } = await partyOfTwo();
    for (const update of [aUpdate, bUpdate]) {
      expect(update.message).toContain("has joined the party");
      expect(update.party.members.map((m: Anything) => m.id)).toEqual([a.id, b.id]);
      expect(update.party.invitees).toEqual([]);
    }
  });

  it("accepting without an invite is refused", async () => {
    const a = await login("warrior");
    const b = await login("mage");
    const c = await login("cleric");
    const created = once(a, "partyUpdate");
    const invite = once(b, "partyInvite");
    a.emit("inviteToParty", b.id);
    await created;
    const { partyId } = await invite;
    const error = once(c, "message");
    c.emit("partyAccept", partyId);
    expect(await error).toMatchObject({
      type: "error",
      message: "You were not invited to this party.",
    });
  });

  it("leaving tells the leaver and hands leadership to the remaining member", async () => {
    const { a, b } = await partyOfTwo();
    const aLeft = once(a, "partyUpdate");
    const bUpdate = once(b, "partyUpdate");
    a.emit("partyLeave");
    expect(await aLeft).toEqual({ message: "You have left the party", party: null });
    const update = await bUpdate;
    expect(update.message).toContain("has left the party");
    expect(update.party.members).toEqual([expect.objectContaining({ id: b.id, isLeader: true })]);
  });

  it("disconnecting while in a party removes the member for the others", async () => {
    const { a, b } = await partyOfTwo();
    const bUpdate = once(b, "partyUpdate");
    a.disconnect();
    const update = await bUpdate;
    expect(update.message).toContain("has left the party");
    expect(update.party.members).toEqual([expect.objectContaining({ id: b.id, isLeader: true })]);
    expect(await ping(b)).toBe(true);
  });

  it("logging in again elsewhere removes the old login from its party", async () => {
    const a = await login("warrior", "kick@test.com");
    const b = await login("mage");
    const aJoined = once(a, "partyUpdate");
    const invite = once(b, "partyInvite");
    a.emit("inviteToParty", b.id);
    await aJoined;
    const { partyId } = await invite;
    const joined = once(b, "partyUpdate");
    b.emit("partyAccept", partyId);
    await joined;
    const bUpdate = once(b, "partyUpdate");
    await login("warrior", "kick@test.com");
    const update = await bUpdate;
    expect(update.message).toContain("has left the party");
    expect(update.party.members).toEqual([expect.objectContaining({ id: b.id, isLeader: true })]);
  });

  it("drops gold as a pile on a kill, and shares it when a member picks it up", async () => {
    const { a, b } = await partyOfTwo();
    const { world } = server;
    const picker = world.players[a.id!]!;
    const member = world.players[b.id!]!;
    const pickerGold = picker.gold || 0;
    const memberGold = member.gold || 0;
    spawnLoot(world, picker.roomName!, { x: picker.x, y: picker.y, item: goldItem(11) });
    /* Lying on the ground, it is nobody's yet */
    expect(member.gold || 0).toBe(memberGold);
    const loot = Object.values<Anything>(world.loots).find((l) => l.item?.amount === 11);
    const memberFound = once(b, "message");
    const memberSynced = new Promise<Anything>((resolve) => {
      const onUpdate = (update: Anything) => {
        if (update.id !== member.id) return;
        b.off("playerUpdate", onUpdate);
        resolve(update);
      };
      b.on("playerUpdate", onUpdate);
    });
    a.emit("grabLoot", { lootId: loot.id });
    expect(await memberFound).toMatchObject({ type: "reward", message: "Found 5 gold" });
    expect(await memberSynced).toMatchObject({ gold: memberGold + 5 });
    expect(picker.gold).toBe(pickerGold + 6);
    expect(member.gold).toBe(memberGold + 5);
  });

  it("sends members the party members in other rooms, once the party splits up", async () => {
    const { a, b } = await partyOfTwo();
    server.world.players[b.id as string].roomName = "some-other-room";
    const away = once<Anything[]>(a, "partyMembers");
    await server.run(a, 1100);
    expect((await away).map((m) => m.id)).toEqual([b.id]);
  });

  it("lists everyone online, so players in other rooms can be invited", async () => {
    const a = await login("warrior");
    const b = await login("mage");
    server.world.players[b.id as string].roomName = "some-other-room";
    const online = once<Anything[]>(a, "onlinePlayers");
    a.emit("listPlayers");
    expect((await online).map((p) => p.id)).toContain(b.id);
    const invite = once(b, "partyInvite");
    a.emit("inviteToParty", b.id);
    expect((await invite).inviter.id).toBe(a.id);
  });
});
