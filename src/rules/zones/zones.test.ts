import { describe, expect, it } from "vitest";
import type { TiledMapJson } from "@/rules/movement";
import { areaAt, levelRangeLabel, readMapAreas } from "./zones";

type TiledObjects = TiledMapJson["layers"][number]["objects"];

const mapWith = (zones: TiledObjects, spawns: TiledObjects): TiledMapJson => ({
  width: 10,
  height: 10,
  tilewidth: 32,
  tileheight: 32,
  tilesets: [],
  layers: [
    { name: "Zones", type: "objectgroup", objects: zones },
    { name: "Npcs", type: "objectgroup", objects: spawns },
  ],
});

const spawn = (name: string, x: number, y: number) => ({ name, x, y });

describe("map areas", () => {
  const areas = readMapAreas(
    "peak-camp",
    mapWith(
      [
        { name: "Dunes", x: 0, y: 0, width: 100, height: 100 },
        {
          name: "Hollow",
          x: 50,
          y: 50,
          polygon: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 0, y: 100 },
          ],
        },
        { name: "Camp", x: 200, y: 200, width: 50, height: 50 },
      ],
      [
        spawn("crab", 10, 10),
        spawn("raccoon", 20, 10),
        spawn("bigMomma", 60, 60),
        spawn("wolf", 400, 400),
        /* Critters and keepers don't count */
        spawn("butterfly", 210, 210),
        spawn("trista", 220, 220),
        spawn("fish", 410, 410),
      ],
    ),
  );

  it("names the zone under a point, the top one where they overlap", () => {
    expect(areaAt(areas, 10, 10).title).toBe("Dunes");
    expect(areaAt(areas, 60, 60).title).toBe("Hollow");
    expect(areaAt(areas, 40, 90).title).toBe("Dunes");
    expect(areaAt(areas, 400, 10).title).toBe("Peak Camp");
  });

  it("takes each area's levels from the mobs that spawn in it", () => {
    expect(areaAt(areas, 10, 10).levels).toEqual([1, 3]);
    expect(areaAt(areas, 60, 60).levels).toEqual([13, 13]);
    expect(areaAt(areas, 400, 10).levels).toEqual([10, 10]);
    expect(areaAt(areas, 210, 210).levels).toBeUndefined();
  });

  it("labels a range", () => {
    expect(levelRangeLabel([4, 7])).toBe("Lvl. 4–7");
    expect(levelRangeLabel([5, 5])).toBe("Lvl. 5");
  });
});
