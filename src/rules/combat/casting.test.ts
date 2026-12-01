import { describe, expect, it } from "vitest";
import { beginCast, getCastCharge, getCastFacing, isCastRooted, stepCast } from "./casting";

const ready = { isCasting: false, isMoving: false, canAfford: true, roomName: "town", castMs: 500 };

describe("beginCast", () => {
  it("starts a cast that lands after its cast time", () => {
    expect(beginCast(1, ready, 1000)).toEqual({
      abilitySlot: 1,
      startedAt: 1000,
      landsAt: 1500,
      isCharged: undefined,
      roomName: "town",
    });
  });

  it("fills a charged cast over its cast time", () => {
    const cast = beginCast(1, { ...ready, isCharged: true }, 1000)!;
    expect(getCastCharge(cast, 1000)).toBe(0);
    expect(getCastCharge(cast, 1250)).toBe(0.5);
    expect(getCastCharge(cast, 9000)).toBe(1);
  });

  it("goes by the client's hold of a charged cast, capped by the server's plus lag", () => {
    const cast = beginCast(1, { ...ready, isCharged: true }, 1000)!;
    const castMs = cast.landsAt - cast.startedAt;
    /* The bar starts a round trip late on the client, so its hold is shorter than the server's */
    expect(getCastCharge(cast, 1000 + castMs, castMs / 2)).toBe(0.5);
    /* A client can't claim far more than the server saw */
    expect(getCastCharge(cast, 1000, castMs)).toBeLessThan(1);
  });

  it.each([
    ["already casting", { isCasting: true }],
    ["moving", { isMoving: true }],
    ["short of the cost", { canAfford: false }],
    ["outside a room", { roomName: undefined }],
    ["an instant spell", { castMs: undefined }],
  ])("refuses a caster who is %s", (_, change) => {
    expect(beginCast(1, { ...ready, ...change }, 0)).toBeUndefined();
  });
});

describe("stepCast", () => {
  const cast = { abilitySlot: 1, startedAt: 0, landsAt: 500, roomName: "town" };
  const caster = { isStunned: false, roomName: "town" };

  it("waits, then lands", () => {
    expect(stepCast(cast, caster, 499)).toBe("wait");
    expect(stepCast(cast, caster, 500)).toBe("land");
  });

  it("holds a charged cast until it is let go", () => {
    expect(stepCast({ ...cast, isCharged: true }, caster, 9000)).toBe("wait");
  });

  it("is called off by death, a stun or leaving the room", () => {
    expect(stepCast(cast, { ...caster, isDead: true }, 0)).toBe("cancel");
    expect(stepCast(cast, { ...caster, isStunned: true }, 0)).toBe("cancel");
    expect(stepCast(cast, { ...caster, roomName: "cave" }, 0)).toBe("cancel");
  });
});

describe("casting roots and turns", () => {
  it("roots only while casting", () => {
    expect(isCastRooted(undefined)).toBe(false);
    expect(isCastRooted({ abilitySlot: 1, startedAt: 0, landsAt: 0 })).toBe(true);
  });

  it("faces the way the aim points", () => {
    expect(getCastFacing(0)).toBe("right");
    expect(getCastFacing(Math.PI / 2)).toBe("down");
    expect(getCastFacing(Math.PI)).toBe("left");
    expect(getCastFacing(-Math.PI / 2)).toBe("up");
  });
});
