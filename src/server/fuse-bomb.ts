import { getFuseMs, getSpell } from "@/rules/spells";
import { announcePlaced, flyStruck, strikeIfSwung } from "./struck-spells";
import type { Spell } from "./spell";

/** Bombs that have gone off. */
const burst = new WeakSet<Spell>();

/**
 * Runs a dropped bomb (a burst with a fuse, the smoke bomb) for a tick: it goes off when its fuse
 * runs out, wherever it is. Struck (`struck-spells`), it flies, and goes off early if it runs into a
 * foe or a wall. Returns whether it has yet to go off, so touches no one; false for any other spell.
 */
export function updateFuseBomb(spell: Spell): boolean {
  const definition = getSpell(spell.spellName);
  const fuseMs = getFuseMs(definition);
  if (!fuseMs || definition.delivery.type !== "burst") return false;
  if (burst.has(spell)) return false;
  announcePlaced(spell);
  const now = spell.world.now();
  const flight = flyStruck(spell);
  if (flight === "lying" || flight === "stopped") strikeIfSwung(spell);
  if (flight !== "met" && now - spell.state.spawnTime < fuseMs) return true;
  burst.add(spell);
  spell.velocityX = 0;
  spell.velocityY = 0;
  /* What it knocks back goes away from the blast, not its caster */
  const ability = spell.ability ?? spell.caster.getAbilityDetails(spell.abilitySlot);
  spell.ability = { ...ability, origin: { x: spell.x, y: spell.y } };
  /* Its cloud or blast touches foes for its `hitMs` from now */
  spell.maxActiveTime = now - spell.state.spawnTime + definition.delivery.hitMs;
  spell.world.events.emit("fuseBombBurst", {
    roomName: spell.room.name,
    spellId: spell.id,
    x: spell.x,
    y: spell.y,
  });
  return false;
}
