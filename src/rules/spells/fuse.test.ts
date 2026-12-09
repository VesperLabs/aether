import { describe, expect, it } from "vitest";
import { getSpell } from "./shape";
import { getFuseMs, getSpawnPoint } from "./fuse";

const bomb = getSpell("smoke-bomb");
const caster = { x: 100, y: 100, bodyCenterY: -12 };

describe("fuse", () => {
  it("has a fuse only on a dropped bomb", () => {
    expect(getFuseMs(bomb)).toBeGreaterThan(0);
    expect(getFuseMs(getSpell("quake"))).toBe(0);
  });

  it("drops on the ground in front of the caster, the way they face", () => {
    const right = getSpawnPoint(bomb, caster, "right");
    expect(right.x).toBeGreaterThan(caster.x);
    expect(right.y).toBeCloseTo(caster.y);
    expect(getSpawnPoint(bomb, caster, "up").y).toBeLessThan(caster.y);
  });

  it("starts anything else at the caster's body centre", () => {
    expect(getSpawnPoint(getSpell("quake"), caster, "right")).toEqual({ x: 100, y: 88 });
  });
});
