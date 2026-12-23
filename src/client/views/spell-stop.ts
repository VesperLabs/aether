import Phaser from "phaser";
import { areAllies, toSide } from "@/rules/allegiance";
import {
  characterHitBox,
  findSpellHits,
  getSpell,
  piercesThrough,
  takeHits,
  toSpellVictims,
} from "@/rules/spells";
import { getLungeHit } from "@/rules/movement";
import { isBallSpell } from "./ball-sheet";
import { ballLanding } from "./capture-ball";
import { parkOn } from "./parked-shot";
import { endFlight, followShot, piercesFoe } from "./shot-impact";
import { findLyingSpell } from "./struck-spells";
import { arrowLanding, stickArrowIn } from "./stuck-arrow";
import type { Player } from "./player";

/** What a flying spell on screen needs to know whether it has stopped on someone. */
interface FlyingSpell {
  scene: Phaser.Scene;
  x: number;
  y: number;
  scale: number;
  bodySize: number;
  spellName: string;
  caster: Player;
  /** The attack that loosed it: which hand's bow it came from. */
  action: string;
  /** What it's drawn as: a thrown ball's frame carries on as the ball its target struggles in. */
  spell: Phaser.GameObjects.Sprite;
  /** How much longer it would fly, ms. */
  msLeft(): number;
}

/** Everyone on screen. Straight from the scene's groups: its entity helpers import the views. */
function charactersIn(scene: Phaser.Scene) {
  const { npcs, players } = scene as {
    npcs?: Phaser.GameObjects.Group;
    players?: Phaser.GameObjects.Group;
  };
  return [...(npcs?.getChildren() ?? []), ...(players?.getChildren() ?? [])].filter(
    (c) => c.active,
  ) as Player[];
}

/** The id the server knows a character on screen by: players go by socket id. */
const wireId = (c: Player) => (c.kind === "player" ? c.socketId || c.id : c.id);

/**
 * Whether two on screen are allies, by the server's own rule (`rules/allegiance`): sides, and
 * party members on the same side.
 */
export function areAlliesOnScreen(scene: Phaser.Scene, a: Player, b: Player) {
  const partyOf = (sideId: string) =>
    charactersIn(scene).find((c) => wireId(c) === sideId)?.partyId;
  return areAllies(toSide(a), toSide(b), (memberA, memberB) => {
    const party = partyOf(memberA);
    return !!party && party === partyOf(memberB);
  });
}

/** Those on screen whose hit box `circle`'s bounds reach: few, so the full check stays cheap. */
function charactersNear(scene: Phaser.Scene, circle: { x: number; y: number; radius: number }) {
  return charactersIn(scene).filter((c) => {
    const box = characterHitBox(c);
    return (
      Math.abs(box.x - circle.x) <= circle.radius + box.halfWidth &&
      Math.abs(box.y - circle.y) <= circle.radius + box.halfHeight
    );
  });
}

/**
 * Who a spell that doesn't pierce has reached and stops on, if anyone, by the same rules the server
 * uses (`takeHits`), so it stops where the server stops it instead of flying on through them. The
 * server alone decides what the hit does.
 */
function stoppedOn(
  spell: Pick<FlyingSpell, "scene" | "x" | "y" | "scale" | "bodySize" | "spellName" | "caster">,
): Player | undefined {
  const definition = getSpell(spell.spellName);
  if (piercesThrough(definition)) return undefined;
  const radius = Math.floor(spell.bodySize * spell.scale);
  const shape = { kind: "circle" as const, x: spell.x, y: spell.y, radius };
  const characters = charactersNear(spell.scene, shape);
  if (characters.length === 0) return undefined;
  const byId = new Map(characters.map((c) => [c.id, c]));
  const { caster } = spell;
  const overlapped = findSpellHits({
    shape,
    victims: toSpellVictims(characters),
    hitIds: [],
    allowedTargets: definition.targets,
    caster: { id: caster.id, x: caster.x, y: caster.y, isPlayer: caster.kind === "player" },
    isMeleeAttack: false,
  });
  const mayTouch = (id: string) => {
    const victim = byId.get(id);
    if (!victim) return false;
    const isOnSide = areAlliesOnScreen(spell.scene, caster, victim);
    /* A shot whose pierce went off goes on through as many foes as the server rolled */
    return definition.targets.includes(isOnSide ? "ally" : "enemy") && !piercesFoe(spell, id);
  };
  const [stopper] = takeHits(overlapped, { pierces: false, mayTouch }).hits;
  return stopper === undefined ? undefined : byId.get(stopper);
}

/** How `spell` lands on `victim`: a ball is caught, an arrow sticks. Other spells just end. */
function landingOf(spell: FlyingSpell, victim: Player) {
  if (isBallSpell(spell.spellName)) return ballLanding(victim, spell.spell);
  if (spell.spellName === "attack-ranged") return arrowLanding(victim.scene, spell);
  return undefined;
}

/** Stops `spell` on `victim`: it parks there until the server says how it went (`parkOn`). */
function landOn(spell: FlyingSpell, victim: Player) {
  const landing = landingOf(spell, victim);
  if (landing) parkOn(spell, { victim, victimId: wireId(victim) }, landing);
}

/** Whether a spell that doesn't pierce has stopped on someone here (see `stoppedOn`), landing it. */
export function hasStoppedOnSomeone(spell: FlyingSpell) {
  const stopper = stoppedOn(spell);
  if (stopper) landOn(spell, stopper);
  return !!stopper;
}

/**
 * Whether a lunge that doesn't pierce (shield charge) has reached a foe, by the same rules as a
 * shot (`stoppedOn`): its hit is fitted to the caster's body (`getLungeHit`), as on the server.
 */
export function lungeReachesFoe(caster: Player, spellName: string, angle: number) {
  const { delivery } = getSpell(spellName);
  const { lead, radius } = getLungeHit(caster, delivery.size);
  const at = {
    x: caster.x + Math.cos(angle) * lead,
    y: caster.y + caster.bodyCenterY + Math.sin(angle) * lead,
  };
  return !!stoppedOn({
    scene: caster.scene,
    ...at,
    scale: 1,
    bodySize: radius,
    spellName,
    caster,
  });
}

/**
 * Follows a flying spell by the server's id for it (see `shot-impact`). Its flight ends when it's
 * destroyed; the server saying it reached someone first lands it on them there and then.
 */
export function followFlight(
  spell: FlyingSpell & Phaser.GameObjects.GameObject,
  { id, pierces }: { id?: string | null; pierces?: number },
) {
  followShot(spell, {
    id,
    pierces,
    stopOn: (victimId) => {
      const victim = charactersIn(spell.scene).find((c) => wireId(c) === victimId);
      if (!victim) return;
      landOn(spell, victim);
      spell.destroy();
    },
    stickIn: (spellId) => {
      const target = findLyingSpell(spell.scene, spellId);
      if (target && spell.spellName === "attack-ranged") stickArrowIn(spell.scene, spell, target);
      spell.destroy();
    },
  });
  spell.once(Phaser.GameObjects.Events.DESTROY, () => endFlight(spell));
}
