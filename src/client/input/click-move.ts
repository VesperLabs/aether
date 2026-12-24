import type Phaser from "phaser";
import { createPathfinder, findPath, type Pathfinder, type TileGrid } from "@/rules/movement";
import { ROOM_CHANGED_EVENT } from "@/client/scenes/room-changed";
import { getControlScheme } from "./control-scheme";

/** Close enough to a clicked spot on the ground to stop, px. */
const ARRIVE_PX = 3;
/** Given up when the hero gets no closer than this over STUCK_MS (walked into a wall), px. */
const STUCK_PX = 2;
const STUCK_MS = 400;
/** How often the path is found again while the goal keeps moving, ms. */
const REPATH_MS = 250;
/** Close enough to a waypoint on the way to move on to the next, px. */
const WAYPOINT_PX = 4;

export type Point = { x: number; y: number };

/**
 * Where a click sends the hero. A spot on the ground is walked to; a thing (loot, a foe, someone to
 * talk to) is followed until within `reach`, where `arrive` acts on it.
 */
export interface ClickGoal {
  /** Where it is now; undefined once it's gone (picked up, dead, left the room). */
  at: () => Point | undefined;
  /** How close to stand, px. */
  reach: number;
  /** Loot is framed in its own colour, so a click on it reads as picking it up. */
  isLoot?: boolean;
  /** The thing clicked, drawn with a ring under it; none for a spot on the ground. */
  entity?: Point & { bodySize?: number };
  /** Called every frame in reach; true keeps the goal (a fight goes on), false ends it. */
  arrive?: () => boolean;
}

let goal: ClickGoal | undefined;
/* Counts clicks, so a fresh one can be told from the spot moving under a held pointer */
let clickId = 0;
/* Where the goal was when last pathed */
let goalPoint: Point | undefined;
let isPointerHeld = false;
/* A press that landed on a thing: the joystick leaves it alone (see joystick-object.ts) */
let isPickPressed = false;
/* The world point under the cursor, re-read every frame while held: the camera moves with the hero */
let screenToWorld: (client: Point) => Point | undefined = () => undefined;
/* Where the pointer is on the page, tracked on the window: held, it can leave the canvas (over the
 * bottom bar, to walk down into the next map) and still steer */
let lastClient: Point = { x: 0, y: 0 };
/* The closest the hero has come, and when, to notice it's stuck */
let best = { distance: Infinity, at: 0 };
/* The tile centres still to walk through before heading straight for the goal */
let waypoints: Point[] = [];
let pathedAt = -Infinity;
let needsPath = false;

/* One A* per map's walls, built the first time the hero paths on it */
const pathfinders = new WeakMap<TileGrid, Pathfinder>();
function pathfinderOf(grid: TileGrid) {
  let pathfinder = pathfinders.get(grid);
  if (!pathfinder) pathfinders.set(grid, (pathfinder = createPathfinder(grid)));
  return pathfinder;
}

const groundGoal = (point: Point): ClickGoal => ({ at: () => point, reach: ARRIVE_PX });

function setGoal(next: ClickGoal) {
  goal = next;
  clickId++;
  goalPoint = undefined;
  best = { distance: Infinity, at: 0 };
  pathedAt = -Infinity;
}

/**
 * Point and click: a click or tap on a thing goes to it, as `pick` says, in either control scheme.
 * With the "click" scheme a click on the ground also walks there, and holding it down follows the
 * pointer. Movement keys or a stick take over at once.
 */
export function addClickMoveListeners(
  canvas: HTMLElement,
  toWorld: (client: Point) => Point | undefined,
  pick: (point: Point) => ClickGoal | undefined,
) {
  screenToWorld = toWorld;
  /* Captured on the window, so nothing on the canvas can swallow it first */
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      if (!(event.target instanceof Node) || !canvas.contains(event.target)) return;
      lastClient = { x: event.clientX, y: event.clientY };
      const point = toWorld(lastClient);
      if (!point) return;
      const picked = pick(point);
      /* The scheme only changes how you walk: with the joystick, the ground isn't walked to, but a
       * thing is still gone to and acted on. A drag of the stick then takes over (hero-movement.ts) */
      isPickPressed = !!picked;
      if (!picked && getControlScheme() !== "click") return;
      /* Held on the ground it follows the pointer; on a thing it stays on that thing */
      isPointerHeld = !picked;
      setGoal(picked ?? groundGoal(point));
    },
    true,
  );
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.isPrimary) lastClient = { x: event.clientX, y: event.clientY };
    },
    true,
  );
  window.addEventListener(
    "pointerup",
    (event) => {
      if (!event.isPrimary) return;
      isPointerHeld = false;
      isPickPressed = false;
    },
    true,
  );
  window.addEventListener("pointercancel", (event) => {
    if (!event.isPrimary) return;
    isPointerHeld = false;
    isPickPressed = false;
  });
  window.addEventListener("blur", () => {
    isPointerHeld = false;
    isPickPressed = false;
  });
  /* Through a door, where you were going was in the last room */
  window.addEventListener(ROOM_CHANGED_EVENT, clearClickMove);
}

/** Whether the press now held down landed on a thing, so it goes there rather than steering a stick. */
export function isPickPress() {
  return isPickPressed;
}

/** Drops the click goal, as when the player steers another way. */
export function clearClickMove() {
  goal = undefined;
  goalPoint = undefined;
  waypoints = [];
  isPointerHeld = false;
}

/** What a click is going for, to draw: the thing to ring, or the spot on the ground to mark. */
export function getClickGoal() {
  if (!goal) return undefined;
  return {
    clickId,
    entity: goal.entity,
    isLoot: !!goal.isLoot,
    point: goal.entity ? undefined : goal.at(),
  };
}

/**
 * The unit direction toward the click goal from `from`, round walls on `grid` when it has one, or
 * undefined when standing (there, acting on it, stuck, or no goal).
 */
export function getClickMoveInput(from: Point, now: number, grid?: TileGrid) {
  if (isPointerHeld && goal && !goal.entity) {
    const point = screenToWorld(lastClient);
    if (point) goal = groundGoal(point);
  }
  const target = goal?.at();
  if (!goal || !target) {
    clearClickMove();
    return undefined;
  }
  if (target.x !== goalPoint?.x || target.y !== goalPoint?.y) {
    goalPoint = target;
    needsPath = true;
  }
  if (Math.hypot(target.x - from.x, target.y - from.y) <= goal.reach) {
    waypoints = [];
    best = { distance: Infinity, at: 0 };
    const keep = goal.arrive?.() ?? isPointerHeld;
    if (!keep) clearClickMove();
    return undefined;
  }
  /* A goal that moves (a pointer held, a foe running) is found again only every so often */
  if (needsPath && grid && now - pathedAt >= REPATH_MS) {
    needsPath = false;
    pathedAt = now;
    /* No way there (a click on a wall): straight at it, until stuck */
    const path = findPath(pathfinderOf(grid), from, target) ?? [];
    /* The last tile is the goal's own: head for the exact spot instead */
    waypoints = path.slice(0, -1);
  }
  while (
    waypoints[0] &&
    Math.hypot(waypoints[0].x - from.x, waypoints[0].y - from.y) <= WAYPOINT_PX
  )
    waypoints.shift();
  const next = waypoints[0] ?? target;
  const dx = next.x - from.x;
  const dy = next.y - from.y;
  const distance = Math.hypot(dx, dy);
  /* Stuck is judged by the whole trip left, so turning a corner never counts as getting no closer */
  const remaining = distance + pathLength(waypoints, target);
  if (remaining < best.distance - STUCK_PX || !best.at) {
    best = { distance: remaining, at: now };
  } else if (now - best.at > STUCK_MS && !isPointerHeld && !goal.entity) {
    clearClickMove();
    return undefined;
  }
  return { x: dx / distance, y: dy / distance };
}

/** The length of walking from the first waypoint through the rest to the end. */
function pathLength(points: Point[], end: Point) {
  let length = 0;
  for (let i = 0; i < points.length; i++) {
    const next = points[i + 1] ?? end;
    length += Math.hypot(next.x - points[i].x, next.y - points[i].y);
  }
  return length;
}

/** The world point under a spot on the page, even off the canvas, for `addClickMoveListeners`. */
export function clientToWorld(scene: Phaser.Scene, client: Point) {
  const rect = scene.game.canvas.getBoundingClientRect();
  const x = ((client.x - rect.left) * scene.scale.width) / rect.width;
  const y = ((client.y - rect.top) * scene.scale.height) / rect.height;
  const point = scene.cameras.main.getWorldPoint(x, y);
  return { x: point.x, y: point.y };
}
