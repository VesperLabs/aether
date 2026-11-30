import { getNextAttackCount, POTION_COOLDOWN } from "@/rules/combat";
import { getSpellCooldown, SHARED_SPELL_COOLDOWN } from "@/rules/spells";
import { DODGE_COOLDOWN } from "@/rules/movement";
import type { Player } from "@/client/views/player";
import type { AbilitySlot } from "@/client/window-events";

export function updateAttackCooldown(hero: Player) {
  if (hero.state.isAttacking) return;
  const count = getNextAttackCount(hero.state.lastAttackCount, hero);
  const attackDelay = hero?.getFullAttackDelay(count);
  const duration = attackDelay;
  window.dispatchEvent(
    new CustomEvent("HERO_START_COOLDOWN", {
      detail: { spellName: "attack", duration: duration, startTime: Date.now() },
    }),
  );
}

export function updatePotionCooldown(hero: Player) {
  if (hero.state.isPotioning) return;
  hero.state.lastPotion = Date.now();
  window.dispatchEvent(
    new CustomEvent("HERO_START_COOLDOWN", {
      detail: {
        spellName: "potion",
        duration: POTION_COOLDOWN,
        startTime: Date.now(),
      },
    }),
  );
}

/**
 * Starts the ring on the slot's spell. `landed` is a cast the server already confirmed: it shows
 * even when the hero's own guess said the spell was still cooling down (the server's clock runs a
 * little ahead, as when two copies of a spell are cast back to back).
 */
export function updateSpellCooldown(hero: Player, abilitySlot: AbilitySlot, landed = false) {
  if (!landed && !hero.canCastSpell(abilitySlot, false)) return;
  const castDelay = hero?.stats?.castDelay;
  const ability = hero?.abilities?.[abilitySlot];
  const spellName = ability?.base;
  window.dispatchEvent(
    new CustomEvent("HERO_START_COOLDOWN", {
      detail: {
        spellName,
        duration: castDelay + getSpellCooldown(spellName),
        /* Every other spell button sweeps the shared cooldown */
        sharedDuration: SHARED_SPELL_COOLDOWN,
        startTime: Date.now(),
      },
    }),
  );
}

export function updateDodgeCooldown() {
  window.dispatchEvent(
    new CustomEvent("HERO_START_COOLDOWN", {
      detail: { spellName: "dodge", duration: DODGE_COOLDOWN, startTime: Date.now() },
    }),
  );
}

/** An item was thrown: its button shows the cooldown of the spell it flies as. */
export function updateThrowCooldown(base: string) {
  window.dispatchEvent(
    new CustomEvent("HERO_START_COOLDOWN", {
      detail: { spellName: base, duration: getSpellCooldown(base), startTime: Date.now() },
    }),
  );
}
