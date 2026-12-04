import { describe, expect, it } from "vitest";
import { doorDistances, doorsOutOf, nextDoorToward } from "./door-routes";

const door = (name: string, destMap?: string) => ({ name, destMap, destDoor: "in" });
/* town ↔ road ↔ meadow, and town → shop (a dead end) */
const doors = {
  town: { east: door("east", "road"), shop: door("shop", "shop") },
  road: { west: door("west", "town"), north: door("north", "meadow") },
  meadow: { south: door("south", "road") },
  shop: { out: door("out", "town") },
};

describe("door routes", () => {
  it("takes the first door of the shortest way there", () => {
    expect(nextDoorToward(doors, "town", "road")).toBe("east");
    expect(nextDoorToward(doors, "town", "meadow")).toBe("east");
    expect(nextDoorToward(doors, "meadow", "shop")).toBe("south");
  });

  it("has no door to take when already there or when nothing leads there", () => {
    expect(nextDoorToward(doors, "town", "town")).toBeUndefined();
    expect(nextDoorToward(doors, "town", "nowhere")).toBeUndefined();
  });

  it("lists the doors out that lead to a known map", () => {
    expect(doorsOutOf({ ...doors, town: { ...doors.town, gap: door("gap") } }, "town")).toEqual([
      "east",
      "shop",
    ]);
  });

  it("counts how many doors away each map is", () => {
    expect(doorDistances(doors, "town")).toEqual({ town: 0, road: 1, shop: 1, meadow: 2 });
  });
});
