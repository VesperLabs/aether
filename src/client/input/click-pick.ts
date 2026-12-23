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
import { areAlliesOnScreen } from "@/client/views/spell-stop";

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
  /* Someone to talk to is selected like anyone else, and stays so through the chat: clicking
   * them again talks again rather than letting go */
  if (npc?.talks) {
    selectFoe(npc);
    return talkGoal(hero, npc);
  }
  /* Foes and allies alike (pets, party members, other players): the target stays through moving
   * and grabbing; clicking it again lets it go (a phone has no Escape), another takes its place */
  const player = (scene.players.getChildren() as Player[])
    .filter((p) => p !== hero && !p.state?.isDead && hoverOf(p, point).isOver)
    .sort((a, b) => hoverOf(a, point).distance - hoverOf(b, point).distance)[0];
  const character = npc ?? player;
  if (character) {
    selectFoe(getSelectedFoe() === character ? undefined : character);
    return foeGoal(character);
  }

  const sign = (scene.signs.getChildren() as Sign[]).find((s) => isOverBox(s, point));
  /* A sign is selected as someone to talk to is, and stays so while it's read */
  if (sign) {
    selectFoe(sign);
    return talkGoal(hero, sign);
  }
  return undefined;
}

/** Whether Tab can cycle to it: alive, not someone to talk to, not on the hero's side. */
export function isFoeOf(hero: Player, npc: Player) {
  return !npc.state?.isDead && !npc.talks && !areAlliesOnScreen(hero.scene, hero, npc);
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
