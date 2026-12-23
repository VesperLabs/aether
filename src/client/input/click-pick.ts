import { areAllies, toSide } from "@/rules/allegiance";
import { distanceTo } from "@/rules/world";
import { hoverOf } from "@/client/scenes/proximity";
import type { SceneMain } from "@/client/scenes/main-scene";
import type { LootItem } from "@/client/views/loot-item";
import type { Player } from "@/client/views/player";
import type { Sign } from "@/client/views/sign";
import type { ClickGoal, Point } from "./click-move";
import { getSelectedFoe, selectFoe, type Target } from "./selected-foe";
import { BOMB_BOX, getBurningBombs } from "@/client/views/fuse-bomb";
import { pinTalkTarget } from "./talk-focus";

/** A bomb's ball is small: a click this near it still picks it. */
const BOMB_PICK_BOX = { ...BOMB_BOX, displayWidth: 20, displayHeight: 20 };
/** How near a click must land to a loot to pick it, px. */
const PICK_PX = 14;
/** Close enough to grab a loot: inside the grab range, so the grab always reaches. */
const LOOT_REACH = 24;
/** Close enough to talk to someone or read a sign: inside the range talking looks in. */
const TALK_REACH = 40;

const isGone = (thing: { active: boolean; scene?: unknown }) => !thing.active || !thing.scene;

/** What a click at `point` goes for: the nearest loot, foe, keeper or sign under it, if any. */
export function pickClickGoal(scene: SceneMain, point: Point): ClickGoal | undefined {
  const hero = scene.hero;
  if (!hero) return undefined;
  /* A burning bomb is targeted where it lies, to shoot it away */
  const bomb = getBurningBombs(scene).find((view) =>
    isOverBox({ x: view.x, y: view.y, hitBox: BOMB_PICK_BOX }, point),
  );
  if (bomb) {
    selectFoe(getSelectedFoe() === bomb ? undefined : bomb);
    return foeGoal(bomb);
  }

  const loot = nearest(scene.loots.getChildren() as LootItem[], point);
  if (loot) {
    return {
      at: () => (isGone(loot) ? undefined : loot),
      reach: LOOT_REACH,
      entity: loot,
      isLoot: true,
      arrive: () => {
        hero.doGrab?.();
        return false;
      },
    };
  }

  const npc = (scene.npcs.getChildren() as Player[])
    .filter((n) => !n.state?.isDead && hoverOf(n, point).isOver)
    .sort((a, b) => hoverOf(a, point).distance - hoverOf(b, point).distance)[0];
  if (npc?.talks) return talkGoal(hero, npc);
  if (npc && isFoeOf(hero, npc)) {
    /* The target stays through moving and grabbing; clicking it again lets it go (a phone has
     * no Escape), another foe takes its place */
    selectFoe(getSelectedFoe() === npc ? undefined : npc);
    return foeGoal(npc);
  }

  const sign = (scene.signs.getChildren() as Sign[]).find((s) => isOverBox(s, point));
  if (sign) return talkGoal(hero, sign);
  return undefined;
}

/** Whether a click can pick it as a foe: alive, not someone to talk to, not on the hero's side. */
export function isFoeOf(hero: Player, npc: Player) {
  return !npc.state?.isDead && !npc.talks && !areAllies(toSide(hero), toSide(npc));
}

/** Whether the point lands on where the thing is drawn, its `hitBox` from its foot. */
function isOverBox(thing: Point & Pick<Sign, "hitBox">, point: Point) {
  const box = thing.hitBox;
  return (
    Math.abs(point.x - (thing.x + box.x)) <= box.displayWidth / 2 &&
    Math.abs(point.y - (thing.y + box.y)) <= box.displayHeight / 2
  );
}

function nearest<T extends Point>(things: T[], point: Point) {
  let found: T | undefined;
  let closest = PICK_PX;
  for (const thing of things) {
    const distance = distanceTo(thing, point);
    if (distance <= closest) {
      found = thing;
      closest = distance;
    }
  }
  return found;
}

/** Walks up to a keeper or a sign and talks to it, as the talk key does. */
function talkGoal(hero: Player, target: Player | Sign): ClickGoal {
  return {
    at: () => (isGone(target) ? undefined : target),
    reach: TALK_REACH,
    entity: target,
    arrive: () => {
      pinTalkTarget(target.id);
      hero.state.targetNpcId = target.id;
      window.dispatchEvent(new CustomEvent("HERO_CHAT_NPC"));
      return false;
    },
  };
}

/** Only selects the foe: the hero stays where it is, and the player closes in and fights. */
function foeGoal(foe: Target): ClickGoal {
  return { at: () => foe, reach: Infinity, entity: foe, arrive: () => false };
}
