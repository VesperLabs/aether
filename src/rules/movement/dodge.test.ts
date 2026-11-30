import { describe, expect, it } from "vitest";
import {
  DODGE_COOLDOWN,
  DODGE_DISTANCE,
  DODGE_DURATION,
  DODGE_INVULNERABLE_MS,
  canDodge,
  DODGE_GRACE_MAX_MS,
  getHitGraceMs,
  getWindupSeenMs,
  getDodgeVelocity,
  isDodgeInvulnerable,
  isDodging,
} from "./dodge";

describe("canDodge", () => {
  const ready = { state: {}, isStunned: false, now: 10_000 };

  it("allows a roll off cooldown", () => {
    expect(canDodge(ready)).toBe(true);
  });
  it("waits for the cooldown", () => {
    const state = { lastDodge: ready.now - DODGE_COOLDOWN + 1 };
    expect(canDodge({ ...ready, state })).toBe(false);
    expect(canDodge({ ...ready, state: { lastDodge: ready.now - DODGE_COOLDOWN } })).toBe(true);
  });
  it("refuses the dead and the stunned", () => {
    expect(canDodge({ ...ready, state: { isDead: true } })).toBe(false);
    expect(canDodge({ ...ready, isStunned: true })).toBe(false);
  });
});

describe("isDodging", () => {
  it("lasts the roll's duration", () => {
    expect(isDodging({ lastDodge: 1000 }, 1000)).toBe(true);
    expect(isDodging({ lastDodge: 1000 }, 1000 + DODGE_DURATION - 1)).toBe(true);
    expect(isDodging({ lastDodge: 1000 }, 1000 + DODGE_DURATION)).toBe(false);
  });
  it("is timed from when the roller saw it start, so their lag doesn't shorten it", () => {
    const state = { lastDodge: 1100, dodgeSeenAt: 1000 };
    expect(isDodgeInvulnerable(state, 1050)).toBe(true);
    expect(isDodgeInvulnerable(state, 1000 + DODGE_INVULNERABLE_MS)).toBe(false);
  });
  it("is false before any roll", () => {
    expect(isDodging({}, 1000)).toBe(false);
  });
});

describe("isDodgeInvulnerable", () => {
  it("lasts its own window from the start of the roll", () => {
    expect(isDodgeInvulnerable({ lastDodge: 1000 }, 1000)).toBe(true);
    expect(isDodgeInvulnerable({ lastDodge: 1000 }, 1000 + DODGE_INVULNERABLE_MS - 1)).toBe(true);
    expect(isDodgeInvulnerable({ lastDodge: 1000 }, 1000 + DODGE_INVULNERABLE_MS)).toBe(false);
  });
  it("is false before any roll", () => {
    expect(isDodgeInvulnerable({}, 1000)).toBe(false);
  });
});

describe("getDodgeVelocity", () => {
  it("covers the roll distance over its duration", () => {
    const { x, y } = getDodgeVelocity(0);
    expect(x * (DODGE_DURATION / 1000)).toBeCloseTo(DODGE_DISTANCE);
    expect(y).toBeCloseTo(0);
  });
});

describe("dodge lag", () => {
  it("holds a hit for the victim's view lag, capped", () => {
    expect(getHitGraceMs(80)).toBe(80);
    expect(getHitGraceMs(400)).toBe(DODGE_GRACE_MAX_MS);
    expect(getHitGraceMs(-5)).toBe(0);
  });
  it("ends the windup bar when the hit lands as the player sees it", () => {
    /* No lag: the windup as is */
    expect(getWindupSeenMs({ windupMs: 500, oneWayMs: 0, viewLagMs: 0 })).toBe(500);
    /* 40ms each way and 60ms of interpolation: heard 40ms late, seen 60ms behind */
    expect(getWindupSeenMs({ windupMs: 500, oneWayMs: 40, viewLagMs: 100 })).toBe(520);
    /* Past the cap, the hit waits no longer for them: less time on their screen */
    expect(getWindupSeenMs({ windupMs: 500, oneWayMs: 150, viewLagMs: 250 })).toBe(350);
    expect(getWindupSeenMs({ windupMs: 100, oneWayMs: 150, viewLagMs: 250 })).toBe(0);
  });
});
