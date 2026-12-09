import Phaser from "phaser";
import type { SpellDefinition } from "@/content";

/** A spell view lying in the world: it moves by its velocity and ends after `maxVisibleTime`. */
export interface LyingSpellView extends Phaser.GameObjects.Container {
  /** The server's id for it: given with the cast, or for the hero's own once `shotFired` names it. */
  id: string | null | undefined;
  velocityX: number;
  velocityY: number;
  maxVisibleTime: number;
  spellState: { spawnTime: number };
}

/** Views the server may name by id (a strikable one, a bomb). */
const lying = new Set<LyingSpellView>();
/** The hero's own, cast before the server named them, by the `shotKey` their cast sent. */
const unnamed = new Map<number, LyingSpellView>();

/**
 * Keeps `view` findable while it lies in the world, if its spell can be struck or goes off later
 * (`strikable`, a fuse), so the server's word about it reaches it.
 */
export function trackLyingSpell(view: LyingSpellView, spell: SpellDefinition) {
  const fuse = spell.delivery.type === "burst" && spell.delivery.fuseMs;
  if (!spell.strikable && !fuse) return;
  lying.add(view);
  view.once(Phaser.GameObjects.Events.DESTROY, () => lying.delete(view));
}

/** The hero's own `view`, cast with `shotKey`: named once the server answers (`nameLyingSpell`). */
export function awaitLyingSpellId(shotKey: number, view: LyingSpellView) {
  if (!lying.has(view)) return;
  unnamed.set(shotKey, view);
  view.once(Phaser.GameObjects.Events.DESTROY, () => unnamed.delete(shotKey));
}

/** The server named the hero's spell cast with `shotKey`. */
export function nameLyingSpell(shotKey: number, id: string) {
  const view = unnamed.get(shotKey);
  if (!view) return;
  unnamed.delete(shotKey);
  view.id = id;
}

/** The view of the spell the server calls `spellId` in `scene`, if it is still there. */
export function findLyingSpell(scene: Phaser.Scene, spellId: string) {
  for (const view of lying) if (view.scene === scene && view.id === spellId) return view;
  return undefined;
}

/** The server struck a spell lying in the world: it flies off from `x`, `y` at `vx`, `vy` px/s, for `range` px. */
export function strikeLyingSpell(
  scene: Phaser.Scene,
  struck: {
    spellId: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    range: number;
  },
) {
  const view = findLyingSpell(scene, struck.spellId);
  if (!view) return;
  view.setPosition(struck.x, struck.y);
  view.velocityX = struck.vx;
  view.velocityY = struck.vy;
  /* It stops once it has flown its range, as the server's does, and lies there again */
  const stopAtRange = () => {
    if (Phaser.Math.Distance.Between(view.x, view.y, struck.x, struck.y) < struck.range) return;
    view.velocityX = 0;
    view.velocityY = 0;
    scene.events.off("update", stopAtRange);
  };
  scene.events.on("update", stopAtRange);
  view.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off("update", stopAtRange));
}

/** The server says where a spell lying in the world really is: it moves there. */
export function placeLyingSpell(
  scene: Phaser.Scene,
  placed: { spellId: string; x: number; y: number },
) {
  findLyingSpell(scene, placed.spellId)?.setPosition(placed.x, placed.y);
}
