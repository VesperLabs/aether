import { describe, expect, it } from "vitest";
import { decideNpcAction } from ".";
import { NOW, input, never, player } from "./behavior-fixtures";

describe("a melee NPC in reach", () => {
  it("never backs off from a foe that has walked right up to it", () => {
    const upClose = player({ x: 10 });
    const decision = decideNpcAction(
      input({
        state: { lockedPlayerId: "p1", lastAttack: NOW - 100 },
        rest: { lockedPlayer: upClose, nearestPlayer: upClose },
      }),
      never,
    );
    expect(decision.movement).toEqual({ type: "standStill" });
  });

  it("never backs off from a foe charging in while it winds up a swing", () => {
    const upClose = player({ x: 6 });
    const decision = decideNpcAction(
      input({
        state: { lockedPlayerId: "p1", lastAttack: NOW - 100, isAiming: true },
        rest: { lockedPlayer: upClose, nearestPlayer: upClose },
      }),
      never,
    );
    expect(decision.movement).toEqual({ type: "standStill" });
  });
});
