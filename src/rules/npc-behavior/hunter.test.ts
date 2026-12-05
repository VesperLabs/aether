import { describe, expect, it } from "vitest";
import type { NpcBehaviorInput } from "./decide";
import { isTradingBlows } from "./hunter";

const NOW = 100_000;
const hunter = { x: 0, y: 0, behaviors: { hunt: {}, fight: {} } } as NpcBehaviorInput["npc"];
const state = (over: Partial<NpcBehaviorInput["state"]>) =>
  ({ lastAttack: 0, lastCast: {}, ...over }) as NpcBehaviorInput["state"];

describe("a hunter mid-melee", () => {
  it("is trading blows for a while after it swings", () => {
    expect(isTradingBlows(hunter, state({ lastSwingAt: NOW - 1000 }), NOW)).toBe(true);
    expect(isTradingBlows(hunter, state({ lastSwingAt: NOW - 6000 }), NOW)).toBe(false);
  });

  it("isn't just for locking onto a new foe, so it casts right away", () => {
    /* Locking on holds its first swing by marking `lastAttack`, though it hasn't swung */
    expect(isTradingBlows(hunter, state({ lastAttack: NOW }), NOW)).toBe(false);
  });
});
