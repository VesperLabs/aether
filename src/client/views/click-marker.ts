import type Phaser from "phaser";
import type { TargetTone } from "@/client/scenes/npc-plates";
import { GROUND_MARKS_DEPTH } from "@/client/scenes/world-depths";
import { bakePixelTexture } from "./pixel-texture";

type Point = { x: number; y: number };

/** A thing a bracket frames: a character's hit box, or a plain spot (loot, a sign). */
type Framed = Point & {
  hitBox?: { x: number; y: number; displayWidth: number; displayHeight: number };
};

/** What `getClickGoal` says a click is going for. */
interface Marked {
  /** Changes with every click, so a fresh one lands again. */
  clickId: number;
  isLoot?: boolean;
  entity?: Framed;
  point?: Point;
}

const GOLD = 0xf5c542;
const RED = 0xe2483d;
/** A selected ally: the minimap's party colour. */
const ALLY = 0x22d3ee;
/** Loot about to be picked up. */
const GREEN = 0x6fd86a;
/** Over every body and prop, as the overhead bars are, so the frame is never hidden. */
const BRACKET_DEPTH = 999_999;
/** A loot or sign has no hit box: it's framed this far each way from its middle, px. */
const PLAIN_HALF = 6;
/** How often the brackets step in and out, ms. */
const BRACKET_STEP_MS = 260;

/* The ground marker's corners close in on the spot: how far out each step, px, and for how long */
const LAND = [
  { half: 10, ms: 45 },
  { half: 6, ms: 45 },
  { half: 2, ms: 60 },
];
/** Where the corners settle and stay still, px. */
const SETTLED_HALF = 3;
/* Once there, they spring back out and are gone: how far out each step, and how faint */
const FADE = [
  { half: 6, alpha: 0.7 },
  { half: 9, alpha: 0.35 },
];
const FADE_STEP_MS = 60;
/** The small corner's width, px. */
const SMALL_CORNER = 5;

/** One corner bracket, its arms going right and down from the top left, white with a dark rim. */
function bracketTexture(scene: Phaser.Scene) {
  return bakePixelTexture(scene, "click-bracket", 6, 6, (g) => {
    g.fillStyle(0xffffff);
    g.fillRect(1, 1, 4, 1);
    g.fillRect(1, 1, 1, 4);
  });
}

/** The dark rim round a corner bracket, under its coloured line. */
function bracketRimTexture(scene: Phaser.Scene) {
  return bakePixelTexture(scene, "click-bracket-rim", 6, 6, (g) => {
    g.fillStyle(0x000000, 0.75);
    /* The corner's L, 3 thick, less the line drawn on it */
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 6; x++) {
        const inL = y < 3 || x < 3;
        const onLine = (y === 1 && x >= 1 && x <= 4) || (x === 1 && y >= 1 && y <= 4);
        if (inL && !onLine) g.fillRect(x, y, 1, 1);
      }
    }
  });
}

/** A smaller corner, for the spot on the ground. */
function smallBracketTexture(scene: Phaser.Scene) {
  return bakePixelTexture(scene, "click-bracket-small", SMALL_CORNER, SMALL_CORNER, (g) => {
    g.fillStyle(0x000000, 0.75);
    g.fillRect(0, 0, 5, 3);
    g.fillRect(0, 0, 3, 5);
    g.fillStyle(0xffffff);
    g.fillRect(1, 1, 3, 1);
    g.fillRect(1, 1, 1, 3);
  });
}

interface Brackets {
  corners: Phaser.GameObjects.Image[];
  /** Under the corners, their cycling rims; none for the ground spot's, whose rim is baked in. */
  rims: Phaser.GameObjects.Image[];
}

interface Marker {
  spot: Brackets;
  foe: Brackets;
  goal: Brackets;
  point?: Point;
  clickId?: number;
  at: number;
  endedAt?: number;
}

const markers = new WeakMap<Phaser.Scene, Marker>();

const FLIPS = [
  [false, false],
  [true, false],
  [false, true],
  [true, true],
];

function makeBrackets(
  scene: Phaser.Scene,
  tint: number,
  key = bracketTexture(scene),
  depth = BRACKET_DEPTH,
  rimKey: string | undefined = bracketRimTexture(scene),
): Brackets {
  const image = (texture: string, [flipX, flipY]: boolean[]) =>
    scene.add
      .image(0, 0, texture)
      .setOrigin(0, 0)
      .setFlip(flipX, flipY)
      .setDepth(depth)
      .setVisible(false);
  /* Made first, so at the same depth the rims draw under the corners */
  const rims = rimKey ? FLIPS.map((flip) => image(rimKey, flip)) : [];
  const corners = FLIPS.map((flip) => image(key, flip).setTint(tint));
  return { corners, rims };
}

function markerOf(scene: Phaser.Scene) {
  let marker = markers.get(scene);
  if (!marker || !marker.spot.corners[0].scene) {
    marker = {
      spot: makeBrackets(
        scene,
        GOLD,
        smallBracketTexture(scene),
        GROUND_MARKS_DEPTH + 0.75,
        undefined,
      ),
      foe: makeBrackets(scene, RED),
      goal: makeBrackets(scene, GOLD),
      at: 0,
    };
    markers.set(scene, marker);
  }
  return marker;
}

/**
 * Point and click's marks, in pixel art and stepped motion: four small corners snapping in on the
 * spot on the ground the hero is headed for (following the pointer while held), still while it
 * walks, and springing away once there; corner brackets
 * locked on a thing being gone for (green for loot, gold for someone to talk to), and on the
 * selected foe, red.
 */
export function drawClickMarker(
  scene: Phaser.Scene,
  marked: Marked | undefined,
  foe?: Framed,
  tone: TargetTone = "foe",
) {
  const marker = markerOf(scene);
  const now = scene.time.now;
  const step = Math.floor(now / BRACKET_STEP_MS) % 2;
  /* A selected ally (a pet, a party member) is marked in the party's colour, someone to talk to
   * (an adventurer let go from the party) in gold, a foe in red */
  const foeTint = { foe: RED, ally: ALLY, neutral: GOLD }[tone];
  for (const corner of marker.foe.corners) corner.setTint(foeTint);
  drawBrackets(marker.foe, foe, step);
  const tint = marked?.isLoot ? GREEN : GOLD;
  for (const corner of marker.goal.corners) corner.setTint(tint);
  drawBrackets(marker.goal, marked?.entity !== foe ? marked?.entity : undefined, step);

  const point = marked?.entity ? undefined : marked?.point;
  if (point && marked) {
    /* A fresh click lands it; held, it just follows the pointer, already landed */
    if (marked.clickId !== marker.clickId) marker.at = now;
    marker.clickId = marked.clickId;
    marker.point = point;
    marker.endedAt = undefined;
  } else if (marker.point && marker.endedAt === undefined) {
    marker.endedAt = now;
  }
  drawSpot(marker, now);
}

function drawBrackets({ corners, rims }: Brackets, framed: Framed | undefined, step: number) {
  if (!framed) {
    for (const corner of [...corners, ...rims]) corner.setVisible(false);
    return;
  }
  const box = framed.hitBox;
  const cx = framed.x + (box?.x ?? 0);
  const cy = framed.y + (box?.y ?? 0);
  /* Steps a pixel out and back, as if it's locking on */
  const halfW = Math.round((box ? box.displayWidth / 2 : PLAIN_HALF) + 2 + step);
  const halfH = Math.round((box ? box.displayHeight / 2 : PLAIN_HALF) + 2 + step);
  const left = Math.round(cx) - halfW;
  const top = Math.round(cy) - halfH;
  const spots = [
    [left, top],
    [left + halfW * 2 - 6, top],
    [left, top + halfH * 2 - 6],
    [left + halfW * 2 - 6, top + halfH * 2 - 6],
  ];
  corners.forEach((corner, i) => corner.setPosition(spots[i][0], spots[i][1]).setVisible(true));
  rims.forEach((rim, i) => rim.setPosition(spots[i][0], spots[i][1]).setVisible(true));
}

function drawSpot(marker: Marker, now: number) {
  const { corners } = marker.spot;
  const hide = () => corners.forEach((corner) => corner.setVisible(false));
  if (!marker.point) return hide();
  let half = SETTLED_HALF;
  let alpha = 1;
  if (marker.endedAt !== undefined) {
    const frame = FADE[Math.floor((now - marker.endedAt) / FADE_STEP_MS)];
    if (!frame) {
      marker.point = undefined;
      return hide();
    }
    ({ half, alpha } = frame);
  } else {
    let age = now - marker.at;
    for (const frame of LAND) {
      if (age < frame.ms) {
        half = frame.half;
        break;
      }
      age -= frame.ms;
    }
  }
  /* Not rounded: held still under a trailing camera, a rounded spot would flip between pixels */
  const { x, y } = marker.point;
  /* Each corner's outer edge sits `half` from the spot, its arms reaching in */
  const near = -half - 1;
  const far = half - SMALL_CORNER + 2;
  const spots = [
    [near, near],
    [far, near],
    [near, far],
    [far, far],
  ];
  corners.forEach((corner, i) =>
    corner
      .setPosition(x + spots[i][0], y + spots[i][1])
      .setAlpha(alpha)
      .setVisible(true),
  );
}
