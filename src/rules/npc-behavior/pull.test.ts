import { describe, expect, it } from "vitest";
import { decideNpcAction } from ".";
import { input, never, player } from "./behavior-fixtures";
import { decidePull, findLureSpot, isInPackReach } from "./pull";

/* A pack mob 40px past the prey, noticing foes within 50px */
const pack = [{ x: 240, y: 0, radius: 50 }];
const prey = { x: 200, y: 0 };

describe("pulling a mob out of its pack", () => {
  it("lures from a spot no packmate notices, as near the hunter as it can", () => {
    const spot = findLureSpot({ x: 0, y: 0 }, prey, pack, 80);
    expect(spot).toBeDefined();
    expect(isInPackReach(spot!, pack)).toBe(false);
    expect(spot!.x).toBeLessThan(prey.x);
  });

  it("finds no spot when the pack notices all round its prey", () => {
    const ring = [0, 1, 2, 3].map((i) => ({
      x: 200 + Math.cos((i * Math.PI) / 2) * 30,
      y: Math.sin((i * Math.PI) / 2) * 30,
      radius: 100,
    }));
    expect(findLureSpot({ x: 0, y: 0 }, prey, ring, 80)).toBeUndefined();
  });

  it("drags the fight away once its prey has left the pack", () => {
    const sense = { pack, notice: 80 };
    const coming = { x: 180, y: 0 };
    const plan = decidePull({ x: 200, y: 0 }, coming, sense, 80);
    expect(plan?.phase).toBe("drag");
    expect(plan!.to.x).toBeLessThan(200);
    // Clear of them all: it just fights
    expect(decidePull({ x: 60, y: 0 }, { x: 80, y: 0 }, sense, 80)).toBeUndefined();
  });

  it("a hunter walks to its lure spot instead of charging into the pack", () => {
    const decision = decideNpcAction(
      input({
        npc: { behaviors: { hunt: {}, fight: {} } },
        state: { lockedPlayerId: "p1" },
        rest: {
          threatTarget: player({ x: 200, y: 0 }),
          lockedPlayer: player({ x: 200, y: 0 }),
          senses: { pull: { pack, notice: 80 } },
        },
      }),
      never,
    );
    expect(decision.behavior).toBe("pull");
    expect(decision.movement.type).toBe("walkTo");
  });
});
