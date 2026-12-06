import { isBusy } from "@/rules/combat";
import { isRollSpell } from "@/rules/movement";
import type { ServerCharacter } from "../character";
import { cancelCast, hasCastTime } from "./casting";
import { queueDoubleStrike } from "./double-strike";
import { castSpell, swing, type AttackRequest, type CastRequest } from "./swing";

/**
 * A swing (or attack ability), by a player or an NPC: calls off a cast in progress, swings, queues
 * a dual-wielder's second swipe and shows it to the room. How it went, or undefined if it didn't.
 */
export function attack(character: ServerCharacter, request: AttackRequest) {
  cancelCast(character);
  /* Attack abilities like flame slash also respect the spell cooldown */
  const { abilitySlot } = request;
  if (abilitySlot && !character.canCastSpell(abilitySlot)) return undefined;
  /* Only a swing that happened is shown to others, or spamming attack would spam the animation */
  const swung = swing(character, request);
  if (!swung || !character.roomName) return undefined;
  queueDoubleStrike(character, request);
  character.world.events.emit("characterAttacked", {
    characterId: character.characterId,
    roomName: character.roomName,
    count: request.count ?? 1,
    direction: request.direction,
    castAngle: request.castAngle,
    abilitySlot: abilitySlot ?? undefined,
    ...swung,
  });
  return swung;
}

/**
 * An instant spell, by a player or an NPC. Timed ones only fire through `startCast`. Never while a
 * cast or a weapon charge is going: one action at a time (`isBusy`). Rolls are movement and go
 * through their own path, cutting in. Undefined if it didn't cast, else its shot's id (see
 * `castSpell`).
 */
export function castInstantSpell(character: ServerCharacter, request: CastRequest) {
  const { abilitySlot } = request;
  if (hasCastTime(character, abilitySlot)) return undefined;
  if (isRollSpell(character.getAbilityDetails(abilitySlot).spell)) return undefined;
  const busy = {
    isCasting: !!character.pendingCast,
    isHoldingAttack: character.state.isHoldingAttack,
  };
  if (isBusy(busy)) return undefined;
  const cast = castSpell(character, request);
  if (!cast) return undefined;
  if (!character.roomName) return cast;
  character.world.events.emit("characterCast", {
    characterId: character.characterId,
    roomName: character.roomName,
    abilitySlot: abilitySlot ?? 0,
    castAngle: request.castAngle ?? 0,
    shotId: cast.shotId,
  });
  return cast;
}
