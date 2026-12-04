// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ItemBuilder } from "@/content";
import { getChargeTime, SWING_MS } from "@/rules/combat";
import { createServerDice } from "../server-dice";
import { startTestServer, TEST_SEED, type TestServer } from "./test-server";

/** A dual-wielder's charged release swings the other hand too: the baseline for a shared action. */
let server: TestServer;

type Anything = any;

const dice = createServerDice(TEST_SEED + 3);

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

async function dualWielder() {
  const { socket, player } = await server.login("warrior");
  player.equipment.handRight = ItemBuilder.buildItem(dice, "dagger");
  player.equipment.handLeft = ItemBuilder.buildItem(dice, "dagger");
  player.calculateStats();
  const swings: Anything[] = [];
  const swing = player.doAttack.bind(player);
  player.doAttack = (request: Anything) => {
    const swung = swing(request);
    if (swung) swings.push({ count: request.count, charge: player.state.swingCharge });
    return swung;
  };
  return { socket, player, swings };
}

const release = (socket: Anything) => {
  socket.emit("attack", { count: 1, direction: "down", castAngle: 0 });
  socket.emit("updateState", { isHoldingAttack: false });
};

describe("double strike", () => {
  it("a charged release swings the other hand at the same charge, one swing later", async () => {
    const { socket, player, swings } = await dualWielder();
    socket.emit("updateState", { isHoldingAttack: true });
    await server.run(socket, getChargeTime(player.stats) + 100);
    release(socket);
    await server.run(socket, 50);
    expect(swings).toHaveLength(1);
    await server.run(socket, SWING_MS);
    expect(swings).toHaveLength(2);
    expect(swings[1].count).toBe(2);
    expect(swings[1].charge).toBe(swings[0].charge);
  });

  it("a tap swings one hand only", async () => {
    const { socket, swings } = await dualWielder();
    release(socket);
    await server.run(socket, SWING_MS + 100);
    expect(swings).toHaveLength(1);
  });
});
