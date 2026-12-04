import type { DoorData } from "./doors";

/** Every map's doors, by map name then door name, as the world keeps them. */
type DoorsByMap = Record<string, Record<string, Pick<DoorData, "name" | "destMap" | "destDoor">>>;

/**
 * The door to take out of `from` to head for `to`, by the fewest doors on the way (a breadth-first
 * search over map → door → map). Undefined when already there or when no doors lead there.
 */
export function nextDoorToward(doors: DoorsByMap, from: string, to: string): string | undefined {
  if (from === to) return undefined;
  /* The first door taken out of `from` on the way to each map reached */
  const firstDoor = new Map<string, string>([[from, ""]]);
  const queue = [from];
  while (queue.length) {
    const map = queue.shift() as string;
    for (const door of Object.values(doors[map] ?? {})) {
      const next = door.destMap;
      if (!next || !doors[next] || firstDoor.has(next)) continue;
      const first = map === from ? door.name : (firstDoor.get(map) as string);
      if (next === to) return first;
      firstDoor.set(next, first);
      queue.push(next);
    }
  }
  return undefined;
}

/** The doors out of `from` that lead somewhere, for a traveller with no route that roams. */
export function doorsOutOf(doors: DoorsByMap, from: string): string[] {
  return Object.values(doors[from] ?? {})
    .filter((door) => door.destMap && doors[door.destMap])
    .map((door) => door.name);
}
