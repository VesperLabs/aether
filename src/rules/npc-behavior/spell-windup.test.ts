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
    expect(windupFor({})).toMatchObject({ type: "castSpell", windupMs: 500 });
  });

  it("a timed spell casts through its bar for its cast time plus a beat to dodge", () => {
    expect(windupFor({ cast: { castTime: 700 } })).toMatchObject({
      type: "startCast",
      isCharged: false,
      extraMs: 1000,
      windupMs: 1700,
    });
  });

  it("a charged spell holds to its pattern's charge, plus a beat to dodge", () => {
    // The default half charge of a 3000ms spell, held 1000ms longer than that
    expect(windupFor({ cast: { castTime: 3000 }, effects: { damage: 1 } })).toMatchObject({
      type: "startCast",
      isCharged: true,
      heldMs: 1500,
      windupMs: 2500,
    });
  });
});
