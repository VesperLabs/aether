import { describe, expect, it } from "vitest";
import { isBehind } from "./backstab";

describe("isBehind", () => {
  const victim = { x: 0, y: 0, direction: "right" };
  it("is true straight behind and within the back cone", () => {
    expect(isBehind({ x: -10, y: 0 }, victim)).toBe(true);
    expect(isBehind({ x: -10, y: 5 }, victim)).toBe(true);
  });
  it("is false in front or to the side", () => {
    expect(isBehind({ x: 10, y: 0 }, victim)).toBe(false);
    expect(isBehind({ x: 0, y: 10 }, victim)).toBe(false);
  });
  it("follows the way the victim faces", () => {
    expect(isBehind({ x: 0, y: -10 }, { x: 0, y: 0, direction: "down" })).toBe(true);
  });
});
