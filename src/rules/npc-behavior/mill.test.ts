import { describe, expect, it } from "vitest";
import { decideMill } from "./mill";

describe("decideMill", () => {
  it("keeps on as it is until its time is up", () => {
    expect(
      decideMill({ time: 100, nextWanderAt: 200, walkSpeed: 100, moving: true }, () => 0.5),
    ).toEqual({});
  });

  it("pauses a good while after a stroll", () => {
    const step = decideMill({ time: 0, walkSpeed: 100, moving: true }, () => 0);
    expect(step).toMatchObject({ vx: 0, vy: 0 });
    expect(step.nextWanderAt).toBeGreaterThanOrEqual(1500);
  });

  it("strolls briefly after a pause", () => {
    const step = decideMill({ time: 0, walkSpeed: 100, moving: false }, () => 0);
    expect(step.vx).toBeGreaterThan(0);
    expect(step.direction).toBe("right");
    expect(step.nextWanderAt).toBeLessThanOrEqual(1100);
  });
});
