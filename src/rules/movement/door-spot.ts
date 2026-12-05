import type { DoorData } from "./doors";
import { findPath, type Pathfinder } from "./pathfinding";

/** How far past its edges, px, a tile may lie and still be a spot to use a door from. */
const DOOR_SPOT_REACH = 32;

/**
 * Where a walker at `from` goes to use `door`: the centre of the nearest tile on or beside it that a
 * path reaches. Not the door's middle: one on a map's edge can have walls cutting part of it off,
 * and walking at a spot no path reaches pins it against those walls. Undefined when none is reachable.
 */
export function findDoorSpot(
  pathfinder: Pathfinder,
  from: { x: number; y: number },
  door: Pick<DoorData, "x" | "y" | "width" | "height">,
  radius = 0,
): { x: number; y: number } | undefined {
  const { grid, tileWidth, tileHeight } = pathfinder;
  const spots: { x: number; y: number; distance: number }[] = [];
  const firstX = Math.max(0, Math.floor((door.x - DOOR_SPOT_REACH) / tileWidth));
  const firstY = Math.max(0, Math.floor((door.y - DOOR_SPOT_REACH) / tileHeight));
  const lastX = Math.floor((door.x + door.width + DOOR_SPOT_REACH) / tileWidth);
  const lastY = Math.floor((door.y + door.height + DOOR_SPOT_REACH) / tileHeight);
  for (let ty = firstY; ty <= lastY && ty < grid.solid.length; ty++) {
    for (let tx = firstX; tx <= lastX && tx < (grid.solid[ty]?.length ?? 0); tx++) {
      if (grid.solid[ty][tx]) continue;
      const x = (tx + 0.5) * tileWidth;
      const y = (ty + 0.5) * tileHeight;
      spots.push({ x, y, distance: Math.hypot(x - from.x, y - from.y) });
    }
  }
  spots.sort((a, b) => a.distance - b.distance);
  const spot = spots.find((at) => findPath(pathfinder, from, at, [], radius));
  return spot && { x: spot.x, y: spot.y };
}
