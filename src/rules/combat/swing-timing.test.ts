import { describe, expect, it } from "vitest";
import {
  SWING_MS,
  getChargeStart,
  getHeldCharge,
  getNextSwing,
  getSwingCooldown,
  isDoubleStrike,
  isSwinging,
  recordSwing,
} from "./swing-timing";
import { CHARGE_LAG_ALLOWANCE_MS, trustHeldMs } from "./charge";

const profile = { race: "human" };
const sword = { type: "weapon" };
const dual = { profile, visibleEquipment: { handRight: sword, handLeft: sword } };
const single = { profile, visibleEquipment: { handRight: sword } };
const stats = { attackDelay: 1000, offHandAttackDelay: 600 };

describe("swing timing", () => {
  it("takes turns between a dual-wielder's hands", () => {
    expect(getNextSwing(recordSwing(1, 0), dual)).toBe(2);
    expect(getNextSwing(recordSwing(2, 0), dual)).toBe(1);
    expect(getNextSwing(recordSwing(1, 0), single)).toBe(1);
  });

  it("waits out the last swing's whole delay, past its pose", () => {
    expect(getSwingCooldown(recordSwing(1, 0), stats, SWING_MS).isReady).toBe(false);
    expect(getSwingCooldown(recordSwing(1, 0), stats, 1000).isReady).toBe(true);
    expect(getSwingCooldown(recordSwing(2, 0), stats, 600).isReady).toBe(true);
  });

  it("holds the pose for the swing only, a bow's for its whole draw", () => {
    const clock = recordSwing(1, 0);
    expect(isSwinging(clock, stats, false, SWING_MS - 1)).toBe(true);
    expect(isSwinging(clock, stats, false, SWING_MS)).toBe(false);
    expect(isSwinging(clock, stats, true, 999)).toBe(true);
  });

  it("double strikes on any dual-wielder's charge past a tap", () => {
    expect(isDoubleStrike(1, dual)).toBe(true);
    expect(isDoubleStrike(0.5, dual)).toBe(true);
    expect(isDoubleStrike(0.1, dual)).toBe(false);
    expect(isDoubleStrike(1, single)).toBe(false);
  });

  it("starts charging once the attack is ready, not before", () => {
    const clock = recordSwing(1, 0);
    expect(getChargeStart(200, clock, stats)).toBe(1000);
    expect(getChargeStart(1500, clock, stats)).toBe(1500);
    expect(getChargeStart(undefined, clock, stats)).toBeUndefined();
  });

  it("goes by the client's timing of a charge, up to the server's plus lag", () => {
    expect(trustHeldMs(900, 1000)).toBe(1000);
    expect(trustHeldMs(900, 5000)).toBe(900 + CHARGE_LAG_ALLOWANCE_MS);
    expect(trustHeldMs(900, 400)).toBe(400);
    expect(trustHeldMs(900, undefined)).toBe(900);
    expect(trustHeldMs(undefined, 1000)).toBeUndefined();
  });

  it("reaches a full charge the client held when lag shortened the server's timing", () => {
    const holder = {
      state: { ...recordSwing(1, 0), chargeStartedAt: 2000 },
      stats: { ...stats, chargeTime: 1000 },
    };
    expect(getHeldCharge(holder, 1, 2950)).toBeLessThan(1);
    expect(getHeldCharge(holder, 1, 2950, 1000)).toBe(1);
    expect(getHeldCharge(holder, 1, 2500, 1000)).toBeLessThan(1);
  });
});
