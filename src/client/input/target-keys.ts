import { distanceTo } from "@/rules/world";
import { getEventKeyName } from "@/ui/kit/keyboard-key";
import type { SceneMain } from "@/client/scenes/main-scene";
import type { Player } from "@/client/views/player";
import { isFoeOf } from "./click-pick";
import { getBindings } from "./key-bindings";
import { areMenusOpen, isModalOpen } from "./last-device";
import { getLockRange, getSelectedFoe, selectFoe, type Target } from "./selected-foe";
import { getBurningBombs } from "@/client/views/fuse-bomb";
import { isTypableFieldActive } from "./typable-field";
import { unpinTalkTarget } from "./talk-focus";
import { ROOM_CHANGED_EVENT } from "@/client/scenes/room-changed";

/**
 * The target after the selected one, of the foes and burning bombs in lock range, nearest first;
 * the nearest with none.
 */
function getNextTarget(scene: SceneMain) {
  const hero = scene.hero;
  if (!hero) return undefined;
  const range = getLockRange(hero);
  const foes: Target[] = [
    ...(scene.npcs.getChildren() as Player[]).filter((npc) => isFoeOf(hero, npc)),
    ...getBurningBombs(scene),
  ]
    .filter((target) => distanceTo(target, hero) <= range)
    .sort((a, b) => distanceTo(a, hero) - distanceTo(b, hero));
  const current = getSelectedFoe();
  const index = current ? foes.indexOf(current) : -1;
  return foes[(index + 1) % foes.length];
}

/**
 * The target keys: the "nextTarget" binding (Tab) cycles through the foes in lock range, and
 * Escape with no modal or menu open, or the talk button while targeting, drops the target.
 */
export function addTargetKeyListeners(scene: SceneMain) {
  window.addEventListener("HERO_UNTARGET", () => selectFoe(undefined));
  /* Through a door, the target and who you were going to talk to stay in the last room */
  window.addEventListener(ROOM_CHANGED_EVENT, () => {
    selectFoe(undefined);
    unpinTalkTarget();
  });
  /* A tapped plate: the big targets a phone can always hit, whatever is in the way in the world */
  window.addEventListener("HERO_TARGET_NPC", (event) => {
    const id = event.detail;
    const characters = [
      ...scene.npcs.getChildren(),
      ...scene.players.getChildren(),
      ...(scene.hero ? [scene.hero] : []),
    ] as Player[];
    const found = characters.find((c) => c.id === id || c.socketId === id);
    if (found) selectFoe(getSelectedFoe() === found ? undefined : found);
  });
  /* Captured, to read whether a modal is open before Escape closes it */
  window.addEventListener(
    "keydown",
    (event) => {
      if (isTypableFieldActive() || event.repeat) return;
      const key = getEventKeyName(event);
      if (key === "ESCAPE") {
        if (!isModalOpen() && !areMenusOpen()) selectFoe(undefined);
        return;
      }
      if (!getBindings().keyboard.nextTarget.includes(key)) return;
      /* Tab would move the browser's focus instead */
      event.preventDefault();
      if (isModalOpen() || areMenusOpen()) return;
      const next = getNextTarget(scene);
      if (next) selectFoe(next);
    },
    true,
  );
}
