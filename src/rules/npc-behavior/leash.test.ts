import { describe, expect, it } from "vitest";
import { DEFAULT_WANDER_RADIUS } from "@/content";
import { NPC_LEASH_RANGE } from "./constants";
import { isPastLeash } from "./leash";
import type { NpcBehaviorInput } from "./decide";

const npcAt = (x: number, behaviors = {}) => ({ x, y: 0, behaviors }) as NpcBehaviorInput["npc"];
const home = { x: 0, y: 0 };

describe("isPastLeash", () => {
  it("measures from the edge of where it roams, not from home", () => {
    const edge = DEFAULT_WANDER_RADIUS + NPC_LEASH_RANGE;
    expect(isPastLeash(npcAt(NPC_LEASH_RANGE + 1), home)).toBe(false);
    expect(isPastLeash(npcAt(edge), home)).toBe(false);
    expect(isPastLeash(npcAt(edge + 1), home)).toBe(true);
  });
  it("follows its own wander radius", () => {
    const wide = { wander: { radius: 1000 } };
    expect(isPastLeash(npcAt(1000 + NPC_LEASH_RANGE, wide), home)).toBe(false);
  });
});
