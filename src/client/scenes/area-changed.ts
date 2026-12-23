import { areaAt, readMapAreas, type MapAreas } from "@/rules/zones";
import type { TiledMapJson } from "@/rules/movement";

/** Window event the HUD listens for when the hero walks into another area; `detail` is its banner. */
export const AREA_CHANGED_EVENT = "AREA_CHANGED";

let areas: MapAreas | undefined;
/** The area the hero was last in, so walking around inside it stays quiet. */
let lastTitle: string | undefined;

/** The room whose zones are loaded. */
let loadedRoom: string | undefined;

/**
 * A map loaded: read its zones and their mobs, and announce wherever the hero turns up. The same
 * room built again (a resync on coming back to the tab) stays quiet unless the hero moved area.
 */
export function loadAreaZones(roomName: string, map: TiledMapJson) {
  areas = readMapAreas(roomName, map);
  if (roomName !== loadedRoom) lastTitle = undefined;
  loadedRoom = roomName;
}

/** Announces the hero's area when it isn't the one they were in. Cheap enough for every frame. */
export function checkHeroArea(x: number, y: number) {
  if (!areas) return;
  const banner = areaAt(areas, x, y);
  if (banner.title === lastTitle) return;
  lastTitle = banner.title;
  window.dispatchEvent(new CustomEvent(AREA_CHANGED_EVENT, { detail: banner }));
}
