import type { DoorData } from "./doors";
import { canWalkTo } from "./regions";
import type { TileGrid } from "./tilemap";

/*
 * Which door to walk to next, on foot. A map's doors can lead into the same map, joining parts
 * walled off from each other (the mine's tunnels), so getting somewhere isn't just which map it is
 * on: it is which doors a walker can reach from where it stands, where each lets it out, and on
 * from there, until it stands where it can walk to its goal.
 */

type WalkDoor = Pick<DoorData, "name" | "destMap" | "destDoor" | "x" | "y" | "width" | "height">;
type DoorsByMap = Record<string, Record<string, WalkDoor>>;
type Point = { x: number; y: number };

/** Where a walk is headed: anywhere on a map, or a spot on it (a player, a keeper). */
export interface WalkGoal {
  map: string;
  point?: Point;
}

/** How far past a door's edges, px, a tile still counts as by it, as `findDoorSpot` reaches. */
const DOOR_REACH = 32;

/**
 * The open tiles on and beside a door, as centres, nearest its middle first. A door often lies in
 * a wall or on the map's edge, so its middle is no place to stand.
 */
function spotsBy(grid: TileGrid, door: WalkDoor): Point[] {
  const { tileWidth: w, tileHeight: h, solid } = grid;
  const middle = { x: door.x + door.width / 2, y: door.y + door.height / 2 };
  const spots: Point[] = [];
  const lastY = Math.floor((door.y + door.height + DOOR_REACH) / h);
  const lastX = Math.floor((door.x + door.width + DOOR_REACH) / w);
  for (let ty = Math.max(0, Math.floor((door.y - DOOR_REACH) / h)); ty <= lastY; ty++) {
    for (let tx = Math.max(0, Math.floor((door.x - DOOR_REACH) / w)); tx <= lastX; tx++) {
      if (solid[ty]?.[tx] !== false) continue;
      spots.push({ x: (tx + 0.5) * w, y: (ty + 0.5) * h });
    }
  }
  const away = (p: Point) => Math.hypot(p.x - middle.x, p.y - middle.y);
  return spots.sort((a, b) => away(a) - away(b));
}

/**
 * The door to take first, on the fewest doors' way from `from` to `goal`, through doors it can
 * walk to from where each one lets it out. Undefined when it can already walk there, or nothing
 * gets it there. `gridOf` is a map's walls; a map without one is never entered.
 */
export function nextDoorOnFoot(
  doors: DoorsByMap,
  gridOf: (map: string) => TileGrid | undefined,
  from: Point & { map: string },
  goal: WalkGoal,
): string | undefined {
  const isThere = (map: string, at: Point) => {
    if (map !== goal.map) return false;
    const grid = gridOf(map);
    return !goal.point || !grid || canWalkTo(grid, at, goal.point);
  };
  /* A door is in reach when a tile by it is, and lets out on the open tile nearest its middle */
  const reaches = (grid: TileGrid, at: Point, door: WalkDoor) =>
    spotsBy(grid, door).some((spot) => canWalkTo(grid, at, spot));
  if (isThere(from.map, from)) return undefined;
  /* Breadth first over where doors let out, remembering the first door each way began with */
  const queue: { map: string; at: Point; first?: string }[] = [{ map: from.map, at: from }];
  const seen = new Set<string>();
  while (queue.length) {
    const { map, at, first } = queue.shift()!;
    const grid = gridOf(map);
    if (!grid) continue;
    for (const door of Object.values(doors[map] ?? {})) {
      const out = door.destMap && door.destDoor ? doors[door.destMap]?.[door.destDoor] : undefined;
      const outGrid = door.destMap ? gridOf(door.destMap) : undefined;
      if (!out || !outGrid || !reaches(grid, at, door)) continue;
      const key = `${door.destMap}/${out.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const landing = spotsBy(outGrid, out)[0];
      if (!landing) continue;
      const way = first ?? door.name;
      if (isThere(door.destMap!, landing)) return way;
      queue.push({ map: door.destMap!, at: landing, first: way });
    }
  }
  return undefined;
}
