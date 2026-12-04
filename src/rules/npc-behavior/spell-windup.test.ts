import { describe, expect, it } from "vitest";
import { decideNpcAction } from ".";
import { input, never, NOW, player } from "./behavior-fixtures";

/** How long an NPC telegraphs a spell: the baseline its dodge window must keep. */
describe("spell windups", () => {
  const target = player({ x: 100 });
  const windupFor = (ability: Record<string, unknown>) =>
    decideNpcAction(
      input({
        npc: { abilities: { 1: { base: "fireball", ...ability } } },
        state: { lockedPlayerId: "p1", lastAttack: NOW - 100 },
        rest: { lockedPlayer: target, nearestPlayer: target },
      }),
      never,
    ).action;

  it("an instant spell winds up for the warning plus its cast delay", () => {
    expect(windupFor({})).toMatchObject({ type: "cast", windupMs: 500 });
  });

  it("a timed spell winds up for its cast time plus a beat to dodge", () => {
    expect(windupFor({ cast: { castTime: 700 } })).toMatchObject({ windupMs: 1700 });
  });

  it("a charged spell winds up at a fixed pace, whatever its cast time", () => {
    expect(windupFor({ cast: { castTime: 3000 }, effects: { damage: 1 } })).toMatchObject({
      windupMs: 1250,
    });
  });
});
