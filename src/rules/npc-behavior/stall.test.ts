import { describe, expect, it } from "vitest";
import { trackWalk } from "./stall";

describe("a walker against a wall", () => {
  it("is stalled after a moment of trying to walk and going nowhere", () => {
    let step = trackWalk(undefined, { x: 0, y: 0 }, true, 0);
    step = trackWalk(step.progress, { x: 1, y: 0 }, true, 200);
    expect(step.stalled).toBe(false);
    expect(trackWalk(step.progress, { x: 2, y: 0 }, true, 450).stalled).toBe(true);
  });

  it("isn't stalled while it gets somewhere, or stands still on purpose", () => {
    const start = trackWalk(undefined, { x: 0, y: 0 }, true, 0).progress;
    expect(trackWalk(start, { x: 20, y: 0 }, true, 450).stalled).toBe(false);
    expect(trackWalk(start, { x: 0, y: 0 }, false, 5000).stalled).toBe(false);
  });
});
