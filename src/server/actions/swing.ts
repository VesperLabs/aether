import { canAffordCosts, getAbilityCosts, getHeldCharge, recordSwing } from "@/rules/combat";
import type { AbilitySlot } from "@/rules/spells";
import type { ServerCharacter } from "../character";
import { rollShotPierce } from "../shot-pierce";
import { createSpell } from "../spell-adapter";
import type { SpellTarget } from "../spell";
import { vanish } from "../stealth";

/* The two things every character does in a fight, player or NPC: swing, and cast. */

export interface AttackRequest {
  count: number;
  direction: string;
  castAngle?: number;
  abilitySlot?: AbilitySlot;
  /** A double strike's second swipe keeps the first one's charge (`double-strike.ts`). */
  charge?: number;
  /** How long the swing was held, capped by the server's own timing (see `trustHeldMs`). */
  heldMs?: number | null;
  /** Who an NPC swings at: its melee hits only them. */
  target?: SpellTarget;
}

export interface CastRequest {
  abilitySlot: AbilitySlot;
  castAngle?: number;
  charge?: number;
  isLanding?: boolean;
  /** Who an NPC aims at: a lunge dashes to them. */
  target?: SpellTarget;
}

/** Takes an ability's costs (see `getAbilityCosts`) and tells the room. */
export function payCosts(character: ServerCharacter, costs: { mp: number; hp: number }) {
  payCost(character, "mp", costs.mp);
  payCost(character, "hp", costs.hp);
}

/** Takes `cost` of a stat (hp, mp) and tells the room. */
function payCost(character: ServerCharacter, statType: string, cost: number) {
  if (cost <= 0) return;
  character.modifyStat(statType, -cost);
  if (!character.roomName) return;
  character.world.events.emit("characterStatChanged", {
    characterId: character.characterId,
    roomName: character.roomName,
    type: statType,
    amount: -cost,
  });
}

/** Swings if the attack is ready and affordable: how it went (a shot's pierce), or undefined. */
export function swing(
  character: ServerCharacter,
  { count, direction, castAngle, abilitySlot, charge, heldMs, target }: AttackRequest,
) {
  const { room, roomName, state } = character;
  if (character.hasBuff("stun") || state?.isDead || !roomName) return undefined;

  /* Only a dual-wielder or bare fists have a second hand to swing */
  const hand = count === 2 && (character.isDualWielding() || character.isBareHanded()) ? 2 : 1;
  /* Serverside attack may not actually be ready; a double strike's second swipe is the same attack */
  if (charge === undefined && character.checkAttackReady().percentageRemaining > 5)
    return undefined;

  const { stats: _, cast, ...spellDetails } = character.getAttackActionName({ count, abilitySlot });
  const costs = getAbilityCosts({ cast });
  /* A double strike's second swipe pays again: without the mana for it, it doesn't swing */
  if (charge !== undefined && !canAffordCosts(character.stats, costs)) return undefined;
  /* The charge is timed on the server's clock, from the press it saw to this release */
  const now = character.world.now();
  const swingStats = (count === 2 && character.offHandStats) || character.stats;
  state.swingCharge = charge ?? getHeldCharge(character, count, now, heldMs);
  state.chargeStartedAt = undefined;
  payCosts(character, costs);

  character.direction = direction;
  if (castAngle) state.lastAngle = castAngle;

  Object.assign(state, recordSwing(hand, now));
  state.isAttacking = true;
  character.dispelBuffsByProperty("dispelBeforeAttack");

  const pierce = rollShotPierce(character, swingStats);
  const shot = room
    ? createSpell(room, {
        caster: character,
        target,
        castAngle,
        abilitySlot,
        pierce,
        ...spellDetails,
      })
    : undefined;
  return { pierces: pierce.count, shotId: shot?.isShot ? shot.id : undefined };
}

/**
 * Casts if the spell is ready and affordable. Returns undefined if it didn't, else the id of the
 * shot it loosed, if that flies on its own (clients follow it by that id).
 */
export function castSpell(
  character: ServerCharacter,
  { abilitySlot, castAngle, charge, isLanding, target }: CastRequest,
): { shotId?: string } | undefined {
  const ability = character.getAbilityDetails(abilitySlot);
  const { spellName, spell, rank } = ability;
  if (!rank || !spellName) return undefined;
  if (!character.canCastSpell(abilitySlot, true, isLanding)) return undefined;
  payCosts(character, getAbilityCosts({ cast: ability.cast }));

  character.dispelBuffsByProperty("dispelBeforeAttack");
  if (spell.vanishes) vanish(character);

  const shot = character.room
    ? createSpell(character.room, {
        caster: character,
        target,
        spellName,
        castAngle,
        rank,
        abilitySlot,
        charge,
      })
    : undefined;
  return { shotId: shot?.isShot ? shot.id : undefined };
}
