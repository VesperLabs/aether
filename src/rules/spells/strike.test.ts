import { describe, expect, it } from "vitest";
import { getStrikableBody, getStrikeRange, getStrikeVelocity } from "./strike";

const strikable = { speed: [200, 400] as const, range: [60, 220] as const, radius: 7, height: 6 };

describe("strike", () => {
  it("flies further the fuller the swing's charge", () => {
    expect(getStrikeRange(strikable)).toBe(60);
    expect(getStrikeRange(strikable, 0.5)).toBe(140);
    expect(getStrikeRange(strikable, 1)).toBe(220);
    expect(getStrikeRange(strikable, 3)).toBe(220);
  });

  it("flies faster the fuller the swing's charge", () => {
    expect(getStrikeVelocity(strikable, 0, 1).x).toBeCloseTo(400);
    expect(getStrikeVelocity(strikable, 0, 0.5).x).toBeCloseTo(300);
  });

  it("flies along the swing's aim, diagonals too", () => {
    const velocity = getStrikeVelocity(strikable, Math.PI / 4);
    expect(velocity.x).toBeCloseTo(200 / Math.SQRT2);
    expect(velocity.y).toBeCloseTo(200 / Math.SQRT2);
  });

  it("has its body a little above the ground it sits on", () => {
    expect(getStrikableBody(strikable, { x: 5, y: 20 })).toEqual({
      kind: "circle",
      x: 5,
      y: 14,
      radius: 7,
    });
  });
});
