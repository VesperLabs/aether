import { describe, expect, it } from "vitest";
import { nextDoorOnFoot } from "./door-walks";
import type { TileGrid } from "./tilemap";

/* Tiles 32px; `#` is wall. A map of three parts walled apart: left, middle, right. */
const grid = (rows: string[]): TileGrid => ({
  width: rows[0]!.length,
  height: rows.length,
  tileWidth: 32,
  tileHeight: 32,
  solid: rows.map((row) => [...row].map((tile) => tile === "#")),
  water: rows.map((row) => [...row].map(() => false)),
});
const at = (tx: number, ty: number) => ({ x: tx * 32 + 16, y: ty * 32 + 16 });
/* A door is a tile's worth, as the mine's are */
const door = (name: string, destMap: string, destDoor: string, tx: number, ty: number) => ({
  name,
  destMap,
  destDoor,
  x: tx * 32,
  y: ty * 32,
  width: 32,
  height: 32,
});

const mine = grid(["..#..#..", "..#..#..", "..#..#.."]);
const town = grid(["....", "...."]);
const doors = {
  /* exit (left) ↔ town; a (left) ↔ b (middle); c (middle) ↔ d (right) */
  mine: {
    exit: door("exit", "town", "gate", 0, 0),
    a: door("a", "mine", "b", 1, 2),
    b: door("b", "mine", "a", 3, 2),
    c: door("c", "mine", "d", 4, 0),
    d: door("d", "mine", "c", 6, 0),
  },
  town: { gate: door("gate", "mine", "exit", 0, 0) },
};
const gridOf = (map: string) => ({ mine, town })[map];

describe("nextDoorOnFoot", () => {
  it("needs no door to a spot it can walk to", () => {
    expect(
      nextDoorOnFoot(doors, gridOf, { map: "mine", ...at(0, 1) }, { map: "mine", point: at(1, 0) }),
    ).toBeUndefined();
  });

  it("goes through the doors inside a map to reach a part walled off from it", () => {
    const deep = { map: "mine", point: at(7, 2) };
    expect(nextDoorOnFoot(doors, gridOf, { map: "mine", ...at(0, 1) }, deep)).toBe("a");
    expect(nextDoorOnFoot(doors, gridOf, { map: "mine", ...at(3, 1) }, deep)).toBe("c");
  });

  it("finds its way out of a map from deep inside it", () => {
    expect(nextDoorOnFoot(doors, gridOf, { map: "mine", ...at(7, 1) }, { map: "town" })).toBe("d");
    expect(nextDoorOnFoot(doors, gridOf, { map: "mine", ...at(0, 1) }, { map: "town" })).toBe(
      "exit",
    );
  });

  it("finds into a map's walled off part from another map", () => {
    expect(
      nextDoorOnFoot(doors, gridOf, { map: "town", ...at(1, 1) }, { map: "mine", point: at(4, 1) }),
    ).toBe("gate");
  });

  it("has no door when nothing leads there", () => {
    expect(
      nextDoorOnFoot(doors, gridOf, { map: "town", ...at(1, 1) }, { map: "nowhere" }),
    ).toBeUndefined();
  });
});
