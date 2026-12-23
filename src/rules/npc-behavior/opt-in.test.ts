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
    // A few steps off isn't enough: it walks up within reach first
    const beside = { loot: { id: "l1", x: 50, y: 0 } };
    const close = decideNpcAction(input({ npc: { behaviors }, rest: { senses: beside } }), never);
    expect(close.action.type).toBe("idle");
    expect(close.movement).toMatchObject({ type: "walkTo" });
    // Within reach it grabs, as against a wall it can't walk into
    const under = { loot: { id: "l1", x: 30, y: 0 } };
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

  it("a shopper sells before it buys gear, then buys at the keeper", () => {
    const behaviors = { loot: {}, trade: {}, equip: {}, fight: false as const };
    const gear = { id: "smith", x: 20, y: 0, slot: 3 };
    const both = { shop: { id: "smith", x: 200, y: 0 }, gear: { ...gear, x: 200 } };
    const selling = decideNpcAction(input({ npc: { behaviors }, rest: { senses: both } }), never);
    expect(selling.behavior).toBe("trade");
    const buying = decideNpcAction(
      input({ npc: { behaviors }, rest: { senses: { gear } } }),
      never,
    );
    expect(buying.action).toEqual({ type: "buy", npcId: "smith", slot: 3, amount: 1 });
  });

  it("a hunter eats while it rests", () => {
    const behaviors = { hunt: {}, loot: {}, fight: false as const };
    const senses = { recovering: true, snack: { itemId: "bread" } };
    const resting = decideNpcAction(input({ npc: { behaviors }, rest: { senses } }), never);
    expect(resting.behavior).toBe("recover");
    expect(resting.action).toEqual({ type: "consume", itemId: "bread" });
  });

  it("a looter stuck beside a drop reaches over for it", () => {
    const behaviors = { loot: {}, fight: false as const };
    const senses = { loot: { id: "l1", x: 40, y: 0, reach: true } };
    const decision = decideNpcAction(input({ npc: { behaviors }, rest: { senses } }), never);
    expect(decision.movement).toEqual({ type: "standStill" });
    expect(decision.action).toEqual({ type: "grab", lootId: "l1" });
  });

  it("one in a party leaves its leader's heel for a drop near them", () => {
    const behaviors = { loot: {}, fight: false as const };
    const senses = { loot: { id: "l1", x: 100, y: 0 } };
    const leader = { x: 20, y: 0 };
    const decision = decideNpcAction(
      input({ npc: { behaviors }, rest: { senses, leader } }),
      never,
    );
    expect(decision.behavior).toBe("loot");
  });

  it("one in a party sells only once its leader has stood still a while", () => {
    const behaviors = { loot: {}, trade: {}, fight: false as const };
    const senses = { shop: { id: "keeper", x: 200, y: 0 } };
    const leader = { x: 20, y: 0 };
    const decide = (leaderIdle: boolean) =>
      decideNpcAction(input({ npc: { behaviors }, rest: { senses, leader, leaderIdle } }), never);
    expect(decide(false).behavior).toBe("follow");
    expect(decide(true).behavior).toBe("trade");
  });

  it("one in a party mills about near its leader while they stand still", () => {
    const behaviors = { fight: false as const };
    const leader = { x: 20, y: 0 };
    const decision = decideNpcAction(
      input({ npc: { behaviors }, rest: { leader, leaderIdle: true } }),
      () => 0,
    );
    expect(decision.behavior).toBe("follow");
    expect(decision.movement).toMatchObject({ type: "wander" });
  });

  it("goes to a quest keeper in its room before selling, shopping or looting", () => {
    const behaviors = {
      loot: {},
      trade: {},
      equip: {},
      hunt: {},
      quest: {},
      fight: false as const,
    };
    const senses = {
      loot: { id: "l1", x: 50, y: 0 },
      shop: { id: "smith", x: 60, y: 0 },
      gear: { id: "smith", x: 60, y: 0, slot: 1 },
      quest: { id: "tudwick", x: 200, y: 0, questId: "q", intent: "accept" as const },
    };
    const decision = decideNpcAction(input({ npc: { behaviors }, rest: { senses } }), never);
    expect(decision.behavior).toBe("quest");
  });

  it("walks straight to a drop when nothing is in the way, and paths round what is", () => {
    const behaviors = { loot: {}, fight: false as const };
    const senses = { loot: { id: "l1", x: 100, y: 0 } };
    const walk = (canTravel: () => boolean) =>
      decideNpcAction(input({ npc: { behaviors }, rest: { senses, canTravel } }), never).movement;
    expect(walk(() => true)).toMatchObject({ type: "walkTo", pathed: false });
    expect(walk(() => false)).toMatchObject({ type: "walkTo", pathed: true });
  });
});
