import { actors, isActorId, mapTitle, type ActorDefinition } from "@/content";
import type { TiledMapJson, TiledObject } from "@/rules/movement";

/** Lowest and highest level of the mobs in an area. */
export type LevelRange = readonly [min: number, max: number];

/** A named part of a map, drawn on its `Zones` layer in Tiled. */
interface Zone {
  name: string;
  /** Its outline in world pixels. A rectangle is four corners. */
  outline: ReadonlyArray<{ x: number; y: number }>;
}

/** A map's zones, and the levels of the mobs in each and in the rest of the map. */
export interface MapAreas {
  mapName: string;
  zones: Zone[];
  /** By zone name. A zone with no mobs in it is safe and has none. */
  zoneLevels: Record<string, LevelRange>;
  /** The mobs outside every zone. */
  mapLevels?: LevelRange;
}

/** What a player is told when they walk into an area: its name, and the levels it's meant for. */
export interface AreaBanner {
  title: string;
  levels?: LevelRange;
}

const ZONES_LAYER = "Zones";
const SPAWNS_LAYER = "Npcs";

const objectLayer = (map: TiledMapJson, name: string) =>
  map.layers.find((layer) => layer.name === name && layer.type === "objectgroup")?.objects ?? [];

function outlineOf(object: TiledObject): Zone["outline"] {
  const { x, y, width = 0, height = 0, polygon } = object;
  if (polygon) return polygon.map((corner) => ({ x: x + corner.x, y: y + corner.y }));
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

/** The zones a Tiled map draws on its `Zones` layer, bottom to top. Each needs a name. */
function readZones(map: TiledMapJson): Zone[] {
  return objectLayer(map, ZONES_LAYER)
    .filter((object) => object.name)
    .map((object) => ({ name: object.name, outline: outlineOf(object) }));
}

/** Is (x, y) inside the outline? Even-odd ray casting, so any simple polygon works. */
function isInside(outline: Zone["outline"], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i];
    const b = outline[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The zone at (x, y). Where zones overlap, the one drawn on top in Tiled (last) wins. */
function zoneAt(zones: readonly Zone[], x: number, y: number): Zone | undefined {
  for (let i = zones.length - 1; i >= 0; i--) {
    if (isInside(zones[i].outline, x, y)) return zones[i];
  }
  return undefined;
}

/**
 * The level a spawn adds to its area, if it's a mob worth fighting: it fights, gives experience
 * and world loot, and isn't a keeper. Critters, fish and shopkeepers don't count.
 */
function mobLevel(id: string): number | undefined {
  if (!isActorId(id)) return undefined;
  const actor: ActorDefinition = actors[id];
  if (actor.behaviors?.fight === false || actor.state?.noExp || actor.state?.noWorldDrops) return;
  if ("shop" in actor || "quests" in actor || "dialogues" in actor) return undefined;
  return actor.baseStats.level;
}

const widen = (range: LevelRange | undefined, level: number): LevelRange =>
  range ? [Math.min(range[0], level), Math.max(range[1], level)] : [level, level];

/** A map's zones, with each area's levels taken from the mobs that spawn in it. */
export function readMapAreas(mapName: string, map: TiledMapJson): MapAreas {
  const areas: MapAreas = { mapName, zones: readZones(map), zoneLevels: {} };
  for (const spawn of objectLayer(map, SPAWNS_LAYER)) {
    const level = mobLevel(spawn.name);
    if (level === undefined) continue;
    const zone = zoneAt(areas.zones, spawn.x, spawn.y);
    if (zone) areas.zoneLevels[zone.name] = widen(areas.zoneLevels[zone.name], level);
    else areas.mapLevels = widen(areas.mapLevels, level);
  }
  return areas;
}

/** The area at (x, y): its zone, or else the map itself, by name and the levels of its mobs. */
export function areaAt(areas: MapAreas, x: number, y: number): AreaBanner {
  const zone = zoneAt(areas.zones, x, y);
  if (zone) return { title: zone.name, levels: areas.zoneLevels[zone.name] };
  return { title: mapTitle(areas.mapName), levels: areas.mapLevels };
}

/** "Lvl. 8–10", or "Lvl. 5" for a one-level range. */
export function levelRangeLabel([min, max]: LevelRange): string {
  return min === max ? `Lvl. ${min}` : `Lvl. ${min}–${max}`;
}
