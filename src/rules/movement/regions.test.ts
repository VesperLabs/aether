import { describe, expect, it } from "vitest";
import { canWalkTo } from "./regions";
import type { TileGrid } from "./tilemap";

/** A map from rows of `#` (wall) and `.` (open), 10px tiles. */
function grid(rows: string[]): TileGrid {
  const solid = rows.map((row) => [...row].map((c) => c === "#"));
  return {
    solid,
    water: solid.map((row) => row.map(() => false)),
    tileWidth: 10,
    tileHeight: 10,
  } as TileGrid;
}

const at = (x: number, y: number) => ({ x: x * 10 + 5, y: y * 10 + 5 });

describe("reaching on foot", () => {
  const map = grid(["..#..", "..#..", "..#.."]);

  it("reaches what's on its side of a wall, not what's walled off", () => {
    expect(canWalkTo(map, at(0, 0), at(1, 2))).toBe(true);
    expect(canWalkTo(map, at(0, 0), at(4, 0))).toBe(false);
  });

  it("reaches one standing in a wall from beside it, only from that side", () => {
    expect(canWalkTo(map, at(1, 1), at(2, 1))).toBe(true);
    const sealed = grid(["...#.", "...##", "....."]);
    expect(canWalkTo(sealed, at(0, 0), at(4, 0))).toBe(false);
  });
});
