import { describe, expect, it } from "vitest";
import { BASE_CHARGE_TIME, getCharge, getChargeTime } from "./charge";

describe("getChargeTime", () => {
  it("is the base with no charge speed and shrinks as it grows", () => {
    expect(getChargeTime()).toBe(BASE_CHARGE_TIME);
    expect(getChargeTime({ chargeSpeed: 100 })).toBe(BASE_CHARGE_TIME / 2);
    expect(getChargeTime({ chargeSpeed: -50 })).toBe(BASE_CHARGE_TIME);
  });
  it("starts from the weapon's own charge time when it has one", () => {
    expect(getChargeTime({ chargeTime: 500 })).toBe(500);
    expect(getChargeTime({ chargeTime: 500, chargeSpeed: 100 })).toBe(250);
  });
});

describe("getCharge", () => {
  it("fills from 0 to 1 over the charge time", () => {
    expect(getCharge(undefined, 500, 1000)).toBe(0);
    expect(getCharge(1000, 1000, 1000)).toBe(0);
    expect(getCharge(1000, 1500, 1000)).toBe(0.5);
    expect(getCharge(1000, 9000, 1000)).toBe(1);
  });
});
