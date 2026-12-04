import { describe, expect, it } from "vitest";
import { decideNpcAction } from ".";
import { activeBehaviorIds } from "./behaviors/behavior-list";
import { input, never } from "./behavior-fixtures";

describe("opt-in behaviors", () => {
  it("are only in the list of an NPC that names them, built once per set of options", () => {
    const plain = activeBehaviorIds({ fight: {} });
    expect(plain).not.toContain("loot");
    expect(plain).not.toContain("travel");
    const looter = { loot: {}, trade: {} };
    expect(activeBehaviorIds(looter)).toEqual(expect.arrayContaining(["loot", "trade"]));
    expect(activeBehaviorIds(looter)).toBe(activeBehaviorIds(looter));
  });

  it("an NPC without them ignores what it might have sensed", () => {
    const senses = { loot: { id: "l1", x: 100, y: 0 } };
    const decision = decideNpcAction(input({ npc: { behaviors: {} }, rest: { senses } }), never);
    expect(decision.behavior).not.toBe("loot");
  });

  it("a looter walks onto a drop it sensed, then picks it up", () => {
    const behaviors = { loot: {}, fight: false as const };
    const far = { loot: { id: "l1", x: 100, y: 0 } };
    const walking = decideNpcAction(input({ npc: { behaviors }, rest: { senses: far } }), never);
    expect(walking.behavior).toBe("loot");
    expect(walking.movement).toMatchObject({ type: "walkTo", to: { x: 100, y: 0 } });
    // Beside it isn't enough: it steps right onto it first
    const beside = { loot: { id: "l1", x: 10, y: 0 } };
    const close = decideNpcAction(input({ npc: { behaviors }, rest: { senses: beside } }), never);
    expect(close.action.type).toBe("idle");
    expect(close.movement).toMatchObject({ type: "walkTo" });
    const under = { loot: { id: "l1", x: 2, y: 0 } };
    const there = decideNpcAction(input({ npc: { behaviors }, rest: { senses: under } }), never);
    expect(there.action).toEqual({ type: "grab", lootId: "l1" });
  });

  it("a trader sells at the shopkeeper; a traveller uses its door", () => {
    const shop = { shop: { id: "keeper", x: 20, y: 0 } };
    const trading = decideNpcAction(
      input({ npc: { behaviors: { loot: {}, trade: {} } }, rest: { senses: shop } }),
      never,
    );
    expect(trading.action).toEqual({ type: "sell", npcId: "keeper" });
    const door = { door: { name: "east", x: 5, y: 0 } };
    const travelling = decideNpcAction(
      input({ npc: { behaviors: { travel: { route: "roam" } } }, rest: { senses: door } }),
      never,
    );
    expect(travelling.action).toEqual({ type: "enterDoor", doorName: "east" });
  });

  it("a hurt hunter rests, but still picks up a drop first", () => {
    const behaviors = { hunt: {}, loot: {} };
    const resting = decideNpcAction(
      input({ npc: { behaviors }, rest: { senses: { recovering: true } } }),
      never,
    );
    expect(resting.behavior).toBe("recover");
    expect(resting.movement).toEqual({ type: "standStill" });
    const looting = decideNpcAction(
      input({
        npc: { behaviors },
        rest: { senses: { recovering: true, loot: { id: "l", x: 100, y: 0 } } },
      }),
      never,
    );
    expect(looting.behavior).toBe("loot");
  });

  it("never loots over a fight", () => {
    const foe = { socketId: "p1", x: 20, y: 0, isDead: false, stats: { level: 1 } };
    const decision = decideNpcAction(
      input({
        npc: { behaviors: { loot: {}, fight: { starts: "onSight" } } },
        state: { lockedPlayerId: "p1" },
        rest: { lockedPlayer: foe, nearestPlayer: foe, senses: { loot: { id: "l", x: 5, y: 0 } } },
      }),
      never,
    );
    expect(decision.behavior).toBe("chase");
  });
});
