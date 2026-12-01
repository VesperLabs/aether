import { describe, expect, it } from "vitest";
import {
  SWING_MS,
  getChargeStart,
  getNextSwing,
  getSwingCooldown,
  isDoubleStrike,
  isSwinging,
  recordSwing,
} from "./swing-timing";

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

  it("double strikes only on a dual-wielder's full charge", () => {
    expect(isDoubleStrike(1, dual)).toBe(true);
    expect(isDoubleStrike(0.9, dual)).toBe(false);
    expect(isDoubleStrike(1, single)).toBe(false);
  });

  it("starts charging once the attack is ready, not before", () => {
    const clock = recordSwing(1, 0);
    expect(getChargeStart(200, clock, stats)).toBe(1000);
    expect(getChargeStart(1500, clock, stats)).toBe(1500);
    expect(getChargeStart(undefined, clock, stats)).toBeUndefined();
  });
});
