import type { TileGrid } from "./tilemap";

/*
 * Which parts of a map connect on foot: every open tile labelled with the region it belongs to,
 * flood-filled once per map. Whether a walker can reach a spot at all is then one lookup, so it
 * never picks a keeper, a drop or prey behind walls it has no way round, and pushes at them.
 */

const regionsByGrid = new WeakMap<TileGrid, Int32Array>();

/** Each tile's region, 0 for walls; connected through the four sides, as a body must pass. */
function regionsOf(grid: TileGrid): Int32Array {
  const cached = regionsByGrid.get(grid);
  if (cached) return cached;
  const height = grid.solid.length;
  const width = grid.solid[0]?.length ?? 0;
  const regions = new Int32Array(width * height);
  let next = 0;
  const stack: number[] = [];
  for (let start = 0; start < regions.length; start++) {
    if (regions[start] || grid.solid[Math.floor(start / width)]?.[start % width]) continue;
    next++;
    regions[start] = next;
    stack.push(start);
    while (stack.length) {
      const at = stack.pop() as number;
      const x = at % width;
      const y = Math.floor(at / width);
      for (const [nx, ny] of [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ] as const) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const index = ny * width + nx;
        if (regions[index] || grid.solid[ny]?.[nx]) continue;
        regions[index] = next;
        stack.push(index);
      }
    }
  }
  regionsByGrid.set(grid, regions);
  return regions;
}

/** The region a world point stands in; 0 inside a wall or off the map. */
function regionAt(grid: TileGrid, point: { x: number; y: number }) {
  const x = Math.floor(point.x / grid.tileWidth);
  const y = Math.floor(point.y / grid.tileHeight);
  const width = grid.solid[0]?.length ?? 0;
  if (x < 0 || y < 0 || x >= width || y >= grid.solid.length) return 0;
  return regionsOf(grid)[y * width + x] ?? 0;
}

/**
 * Whether a walker at `from` can reach `to` on foot at all. A point in a wall (a keeper behind its
 * counter) counts as reachable from any open tile beside it.
 */
export function canWalkTo(
  grid: TileGrid,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const here = regionAt(grid, from);
  if (!here) return true;
  const there = regionAt(grid, to);
  if (there) return there === here;
  /* In a wall: reachable if any tile beside it is in our region */
  const { tileWidth: w, tileHeight: h } = grid;
  for (const [dx, dy] of [
    [w, 0],
    [-w, 0],
    [0, h],
    [0, -h],
  ] as const) {
    if (regionAt(grid, { x: to.x + dx, y: to.y + dy }) === here) return true;
  }
  return false;
}
