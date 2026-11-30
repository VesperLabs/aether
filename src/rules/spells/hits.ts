import { shapesOverlap, type Shape } from "../movement";
import { characterBodyCircle, characterHitBox, type CharacterShapeInput } from "./overlap";
import { isBehindCaster, isSpellVictimCandidate, type SpellTargets } from "./targeting";

/** What the hit check reads from a possible victim. */
export interface SpellVictim extends CharacterShapeInput {
  id: string;
  isDead: boolean;
}

/** A character as the world holds it, before it is read as a victim. */
export interface VictimSource extends CharacterShapeInput {
  id: string;
  state?: { isDead?: boolean } | null;
}

/** Where a character stood at the moment a hit is judged; undefined means where it is now. */
export type PositionOf = (id: string) => { x: number; y: number } | undefined;

/** Reads characters as hit victims, placed by `positionOf` (e.g. rewound to what the caster saw). */
export function toSpellVictims(
  characters: readonly VictimSource[],
  positionOf: PositionOf = () => undefined,
): SpellVictim[] {
  return characters.filter(Boolean).map((c) => {
    const at = positionOf(c.id);
    return {
      id: c.id,
      isDead: !!c.state?.isDead,
      x: at?.x ?? c.x,
      y: at?.y ?? c.y,
      bodySize: c.bodySize,
      hitBoxSize: c.hitBoxSize,
      hitBoxInset: c.hitBoxInset,
    };
  });
}

export interface SpellHitInput {
  /** The area the spell covers now; null hits nothing. */
  shape: Shape | null;
  victims: readonly SpellVictim[];
  hitIds: readonly string[];
  allowedTargets: SpellTargets;
  /** `bodySize`: its feet, for the foes touching them that a swing always reaches. */
  caster: { id: string; x: number; y: number; isPlayer: boolean; bodySize?: number };
  targetId?: string;
  direction?: string;
  isMeleeAttack: boolean;
}

/** How far past touching feet a swing still counts a body as touching its swinger, px. */
const CONTACT_MARGIN = 4;

/**
 * Whether `victim` is touching the swinger's feet on the side it faces. A swing always reaches
 * them, however short the weapon: facing down, the hand it turns around sits above the feet, and
 * a foe pressed against them would otherwise be just out of a dagger's reach.
 */
function isTouchingFront(
  victim: SpellVictim,
  caster: SpellHitInput["caster"],
  direction: string | undefined,
) {
  if (caster.bodySize === undefined) return false;
  const reach = caster.bodySize + victim.bodySize + CONTACT_MARGIN;
  const dx = victim.x - caster.x;
  const dy = victim.y - caster.y;
  return dx * dx + dy * dy <= reach * reach && !isBehindCaster(direction, victim, caster);
}

/**
 * Which victims the spell hits this tick, in order. Returns the new ids only; the caller adds
 * them to its hit list. NPC single-target melee tests against the smaller body circle.
 */
export function findSpellHits(input: SpellHitInput): string[] {
  const { shape, victims, allowedTargets, caster, targetId, direction, isMeleeAttack } = input;
  if (!shape) return [];
  const hitIds = [...input.hitIds];
  const hits: string[] = [];
  const isNpcSingleTargetMelee = Boolean(targetId) && !caster.isPlayer && isMeleeAttack;
  for (const victim of victims) {
    if (
      !isSpellVictimCandidate({
        victimId: victim.id,
        victimIsDead: victim.isDead,
        hitIds,
        allowedTargets,
        casterId: caster.id,
        targetId,
      })
    ) {
      continue;
    }
    const area: Shape = isNpcSingleTargetMelee
      ? { kind: "circle", ...characterBodyCircle(victim) }
      : { kind: "box", ...characterHitBox(victim) };
    const isContact =
      isMeleeAttack && shape.kind === "sector" && isTouchingFront(victim, caster, direction);
    if (!isContact && !shapesOverlap(area, shape)) continue;
    /* A swing's wedge already faces the right way; the old round swing needs the back half cut */
    if (isMeleeAttack && shape.kind !== "sector" && isBehindCaster(direction, victim, caster)) {
      continue;
    }
    if (!hitIds.includes(victim.id)) hitIds.push(victim.id);
    hits.push(victim.id);
  }
  return hits;
}
