import { sortExtras, type FeetGrid } from "./extras-sorting";
import Phaser from "phaser";
import { Door, type DoorObject } from "@/client/views/door";
import { Sign, type SignObject } from "@/client/views/sign";
import { changeMusic } from "@/client/audio/music";
import type { Player } from "@/client/views/player";
import { getGameZoomLevel } from "./camera-zoom";
import { layoutMinimap } from "./minimap";
import { announceRoomChange } from "./room-changed";
import { loadAreaZones } from "./area-changed";
import { seasonalTilesetKey } from "./map-season";
import { addTileLights } from "@/client/views/tile-lights";
import { ABOVE_LAYER_DEPTH } from "./world-depths";
import type { SceneMain } from "./main-scene";
import { readMapGround } from "./ground-terrain";
import type { TiledMapJson } from "@/rules/movement";

const { RectangleToRectangle } = Phaser.Geom.Intersects;

export function enableDoors(scene: SceneMain) {
  const coords = new Phaser.Geom.Rectangle();
  scene?.hero?.body?.getBounds(coords);
  for (const door of scene.doors.getChildren() as Door[]) {
    if (!RectangleToRectangle(coords, door.getBounds())) door.isEnabled = true;
  }
}

export function initCamera(scene: SceneMain, hero: Player | undefined) {
  if (!hero || !scene?.map) return;
  const zoomLevel = getGameZoomLevel(scene);

  scene.cameras.main.setZoom(zoomLevel);
  scene.cameras.main.startFollow(hero, true, 1, 1, 0, hero.bodyOffsetY);
  scene.cameras.main.setBounds(0, 0, scene.map.widthInPixels, scene.map.heightInPixels);

  layoutMinimap(scene, hero);
}

export function initPlayerCollision(
  scene: SceneMain,
  player: Player,
  colliders: Phaser.Tilemaps.TilemapLayer[] = [],
) {
  scene.physics.world.setBounds(0, 0, scene.map.widthInPixels, scene.map.heightInPixels);
  player.body.setCollideWorldBounds(true);
  colliders.forEach((c) => {
    scene.physics.add.collider(player, c);
  });

  scene.physics.add.overlap(
    scene.hero,
    scene.doors,
    undefined,
    (heroObject, doorObject) => {
      const hero = heroObject as Player;
      const door = doorObject as Door;
      /* If they spawned on the door, ignore it for now */
      const { x, y } = hero.startingCoords;
      if (door.getBounds().contains(x, y)) {
        door.heroSpawn = true;
      }
      /* If the door is not disabled let it teleport */
      if (!door.heroSpawn || door.isEnabled) {
        player.state.isEnteringDoor = true;
        door.destroy();
        /* Wait for the door to go away before emitting the event */
        setTimeout(() => {
          scene.socket.emit("enterDoor", door.name);
        }, 1);
      }
    },
    scene,
  );
}

/** Puts out the last map's lit tiles (campfires) when the next one loads. */
let removeTileLights = () => {};
/**
 * The layers drawn as props sorted with characters (see `sortExtras`), bottom to top. Each finds its
 * props on its own, so a bush on `Props 2` never joins the wall behind it on `Props 1`, and draws
 * over it only where it covers it.
 */
const SORTED_LAYERS = ["Props 1", "Props 2", "Props 3"];
/** Removes the last map's sorted extras images when the next one loads. */
let removeExtras = () => {};

export function changeMap(scene: SceneMain, roomName: string) {
  scene.roomName = roomName;
  announceRoomChange(roomName);
  scene.map = scene.make.tilemap({
    key: roomName,
  });
  /* The login screen stays quiet while it tours the rooms */
  if (scene.hero) changeMusic(scene);

  const { map } = scene;
  const mapJson = scene.cache.tilemap.get(roomName).data as TiledMapJson;
  readMapGround(map, mapJson);
  loadAreaZones(roomName, mapJson);
  // The map assets are bundled, so a missing tileset or layer is a build error, not a runtime case.
  // Every layer can draw from every tileset the map declares; each tileset's texture key is its Tiled
  // name, or that name plus the room's season when there is seasonal art (see `map-season`).
  const tilesets = map.tilesets.map(
    (tileset) =>
      map.addTilesetImage(
        tileset.name,
        seasonalTilesetKey(scene, tileset.name),
      ) as Phaser.Tilemaps.Tileset,
  );
  const createLayer = (name: string) =>
    map.createLayer(name, tilesets) as Phaser.Tilemaps.TilemapLayer;

  /* Only for collision, never drawn: physics still collides with a hidden layer */
  const collideLayer = createLayer("Collide")
    .setCollisionByProperty({ collides: true })
    .setVisible(false);

  createLayer("Ground").setDepth(0);
  createLayer("Shadows").setDepth(1);
  createLayer("Overlay").setDepth(2);
  const sorted = SORTED_LAYERS.filter((name) => map.getLayer(name)).map((name) =>
    createLayer(name).setDepth(3),
  );
  createLayer("Above").setDepth(ABOVE_LAYER_DEPTH);
  if (scene.animatedTiles) scene.animatedTiles.init(scene.map);
  removeTileLights();
  removeTileLights = addTileLights(map);
  removeExtras();
  /* Each layer sorts over the one under it, as Tiled stacks them */
  let below: FeetGrid | undefined;
  const removers = sorted.map((layer) => {
    const { remove, feet } = sortExtras(scene, layer, below);
    below = feet;
    return remove;
  });
  removeExtras = () => removers.forEach((remove) => remove());

  /* Create Doors */
  const mapDoors = (scene.map.getObjectLayer("Doors") as Phaser.Tilemaps.ObjectLayer).objects;
  for (const door of mapDoors) {
    const newDoor = new Door(scene, door as DoorObject);
    scene.doors.add(newDoor);
  }
  /* Create Signs */
  if (scene.map.getObjectLayer("Signs")) {
    const mapSigns = (scene.map.getObjectLayer("Signs") as Phaser.Tilemaps.ObjectLayer).objects;
    for (const sign of mapSigns) {
      const newSign = new Sign(scene, sign as SignObject);
      scene.signs.add(newSign);
    }
  }

  return { collideLayer };
}
