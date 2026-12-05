import {
  canAffordCosts,
  getAbilityCosts,
  isDoubleStrike,
  otherHand,
  SWING_MS,
} from "@/rules/combat";
import { swingsBlade, type AbilitySlot } from "@/rules/spells";
import { createSpell } from "../spell-adapter";
import type { ServerCharacter } from "../character";
import { payCosts, swing, type AttackRequest } from "./swing";

interface PendingStrike {
  at: number;
  request: AttackRequest;
}

/** Each character's queued second swipe, if a double strike is under way. */
const pending = new WeakMap<ServerCharacter, PendingStrike>();

interface PendingSpellStrike {
  at: number;
  abilitySlot: AbilitySlot;
  castAngle: number;
  charge: number;
}

/** The same for a charged weapon spell's second swipe. */
const pendingSpells = new WeakMap<ServerCharacter, PendingSpellStrike>();

/**
 * After a charged weapon spell (flame slash) lands: a dual-wielder's release past a tap swipes
 * the other blade too, with the same spell and charge, once the first swipe's pose ends. Its cost
 * is paid again for it (a plain swing costs nothing); its cooldown only once.
 */
export function queueSpellDoubleStrike(
  caster: ServerCharacter,
  { abilitySlot, castAngle, charge }: Omit<PendingSpellStrike, "at">,
) {
  if (!isDoubleStrike(charge, caster)) return;
  if (!swingsBlade(caster.getAbilityDetails(abilitySlot).spell)) return;
  pendingSpells.set(caster, { at: caster.world.now() + SWING_MS, abilitySlot, castAngle, charge });
}

/** Lands a queued weapon spell's second swipe once due; the room only draws it. */
function updateSpellDoubleStrike(caster: ServerCharacter) {
  const strike = pendingSpells.get(caster);
  if (!strike || caster.world.now() < strike.at) return;
  pendingSpells.delete(caster);
  const { room, roomName, characterId, state } = caster;
  if (!room || !roomName || state?.isDead || caster.hasBuff("stun")) return;
  const { abilitySlot, castAngle, charge } = strike;
  const { spellName, rank, cast } = caster.getAbilityDetails(abilitySlot);
  if (!spellName || !rank) return;
  /* Each swipe of a weapon spell costs it: without the mana for the second, it doesn't swing */
  const costs = getAbilityCosts({ cast });
  if (!canAffordCosts(caster.stats, costs)) return;
  payCosts(caster, costs);
  state.lastAttackCount = otherHand(state.lastAttackCount ?? 1);
  const shot = createSpell(room, { caster, spellName, castAngle, rank, abilitySlot, charge });
  caster.world.events.emit("characterCastLanded", {
    characterId,
    roomName,
    abilitySlot,
    castAngle,
    isFollowUp: true,
    shotId: shot.isShot ? shot.id : undefined,
  });
}

/**
 * After a swing, plain or a weapon spell's (flame slash): a dual-wielder's charged release (past a
 * tap) queues the other hand's swipe at the same charge, with the same spell, once the first
 * swing's pose ends. A spell's swipe pays its cost again; its cooldown only once. Its client draws
 * that swipe on its own.
 */
export function queueDoubleStrike(player: ServerCharacter, request: AttackRequest) {
  const charge = player.state.swingCharge ?? 0;
  if (!isDoubleStrike(charge, player)) return;
  if (!swingsBlade(player.getAbilityDetails(request.abilitySlot).spell)) return;
  const count = otherHand(player.state.lastAttackCount ?? 1);
  pending.set(player, {
    at: player.world.now() + SWING_MS,
    request: { ...request, count, charge },
  });
}

/** Swings a queued second swipe once due, and shows it to everyone else in the room. */
export function updateDoubleStrike(player: ServerCharacter) {
  updateSpellDoubleStrike(player);
  const strike = pending.get(player);
  if (!strike || player.world.now() < strike.at) return;
  pending.delete(player);
  const { roomName, characterId } = player;
  const swung = swing(player, strike.request);
  if (!swung || !roomName) return;
  const { count, direction, castAngle, abilitySlot } = strike.request;
  player.world.events.emit("characterAttacked", {
    characterId,
    roomName,
    count: count ?? 1,
    direction: direction ?? undefined,
    castAngle: castAngle ?? undefined,
    abilitySlot: abilitySlot ?? undefined,
    ...swung,
  });
}
