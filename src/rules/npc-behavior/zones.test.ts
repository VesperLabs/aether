import { describe, expect, it } from "vitest";
import { isZoneInReach, pickZone, zoneLevel } from "./zones";

describe("zones", () => {
  it("roams only into maps at most a little over its level, or unrated ones", () => {
    expect(isZoneInReach(4, 2)).toBe(true);
    expect(isZoneInReach(5, 2)).toBe(false);
    expect(isZoneInReach(1, 10)).toBe(true);
    expect(isZoneInReach(undefined, 1)).toBe(true);
  });

  it("rates a map by its mobs' median level", () => {
    expect(zoneLevel([1, 2, 30])).toBe(2);
    expect(zoneLevel([])).toBeUndefined();
  });

  it("heads for the nearest map at its level, working up as it levels", () => {
    const levels = { meadow: 2, woods: 6, caves: 12 };
    const hops = { meadow: 0, woods: 1, caves: 2 };
    expect(pickZone(1, levels, hops)).toBe("meadow");
    expect(pickZone(6, levels, hops)).toBe("woods");
    expect(pickZone(11, levels, hops)).toBe("caves");
  });

  it("with nothing that suits it, takes the toughest it can, never one out of reach", () => {
    const levels = { meadow: 2, woods: 6, island: 4 };
    const hops = { meadow: 0, woods: 1 };
    expect(pickZone(30, levels, hops)).toBe("woods");
    expect(pickZone(30, { ...levels, meadow: 40 }, hops)).toBe("woods");
  });
});
