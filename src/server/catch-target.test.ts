import { describe, expect, it } from "vitest";
import { isCatchable } from "@/rules/capture";
import { catchTargetOf } from "./catch-target";

describe("catchTargetOf", () => {
  it("never lets a ball catch an adventurer", () => {
    const wild = { kind: "npc", state: {} };
    expect(isCatchable(catchTargetOf(wild))).toBe(true);
    expect(isCatchable(catchTargetOf({ ...wild, behaviors: { party: {} } }))).toBe(false);
  });
});
