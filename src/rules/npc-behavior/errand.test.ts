import { describe, expect, it } from "vitest";
import { countErrand, errandKey, isAvoiding, settleErrand } from "./errand";

const rng = () => 0.5;

describe("errands", () => {
  it("waits out its pause before going through", () => {
    const first = settleErrand(undefined, "sell:a", "sell", 1000, rng);
    expect(first).toMatchObject({ started: true, ready: false });
    const doneAt = first.pending!.doneAt;
    expect(doneAt).toBeGreaterThan(1000);
    expect(settleErrand(first.pending, "sell:a", "sell", doneAt - 1, rng).ready).toBe(false);
    const last = settleErrand(first.pending, "sell:a", "sell", doneAt, rng);
    expect(last).toMatchObject({ ready: true, pending: undefined });
  });

  it("starts over when it changes its mind", () => {
    const first = settleErrand(undefined, "sell:a", "sell", 0, rng);
    const other = settleErrand(first.pending, "sell:b", "sell", 99_999, rng);
    expect(other).toMatchObject({ started: true, ready: false });
  });

  it("only pauses for errands, not fights or doors", () => {
    expect(errandKey({ type: "grab", lootId: "x" })).toBe("grab:x");
    expect(errandKey({ type: "enterDoor", doorName: "d" })).toBeUndefined();
    expect(errandKey({ type: "idle" })).toBeUndefined();
  });
});

describe("errands that come to nothing", () => {
  it("gives up after the same one three times running, but not for visits spread out", () => {
    let { streak, giveUp } = countErrand(undefined, "sell:k", 0);
    ({ streak, giveUp } = countErrand(streak, "sell:k", 2000));
    expect(giveUp).toBe(false);
    expect(countErrand(streak, "sell:k", 4000).giveUp).toBe(true);
    expect(countErrand(streak, "sell:k", 60_000).giveUp).toBe(false);
    expect(countErrand(streak, "buy:k:1", 4000).giveUp).toBe(false);
  });

  it("leaves a keeper be until the time is up", () => {
    expect(isAvoiding({ k: 100 }, "k", 50)).toBe(true);
    expect(isAvoiding({ k: 100 }, "k", 100)).toBe(false);
    expect(isAvoiding(undefined, "k", 0)).toBe(false);
  });
});
