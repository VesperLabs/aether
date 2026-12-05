import { describe, expect, it } from "vitest";
import { DODGE_COOLDOWN } from "@/rules/movement";
import { NPC_ROLL_CHANCE, NPC_ROLL_LEAD_MS, planNpcRoll } from "./roll";

describe("planNpcRoll", () => {
  it("rolls just before the windup ends, on a lucky roll", () => {
    expect(planNpcRoll({ windupMs: 500, now: 10_000, roll: 0 })).toBe(500 - NPC_ROLL_LEAD_MS);
  });

  it("lets most attacks through", () => {
    expect(planNpcRoll({ windupMs: 500, now: 10_000, roll: NPC_ROLL_CHANCE })).toBeUndefined();
  });

  it("waits out the dodge's cooldown", () => {
    const now = 10_000;
    expect(planNpcRoll({ windupMs: 100, now, lastDodge: now, roll: 0 })).toBeUndefined();
    const ready = planNpcRoll({
      windupMs: DODGE_COOLDOWN + NPC_ROLL_LEAD_MS,
      now,
      lastDodge: now,
      roll: 0,
    });
    expect(ready).toBe(DODGE_COOLDOWN);
  });
});
