import type { SpellDefinition } from "@/content";
import { getAngleFromDirection } from "@/rules/world";

/** How long a dropped burst (a smoke bomb) lies there before it goes off, in ms; 0 for any other. */
export function getFuseMs(spell: SpellDefinition) {
  return spell.delivery.type === "burst" ? (spell.delivery.fuseMs ?? 0) : 0;
}

/**
 * Where a spell starts: the caster's body centre, or for a burst dropped `ahead`, on the ground
 * that far in front of their feet, the way they face. Never aimed.
 */
export function getSpawnPoint(
  spell: SpellDefinition,
  caster: { x: number; y: number; bodyCenterY: number },
  direction: string | undefined,
) {
  const ahead = spell.delivery.type === "burst" ? spell.delivery.ahead : undefined;
  if (!ahead) return { x: caster.x, y: caster.y + caster.bodyCenterY };
  const angle = (getAngleFromDirection(direction ?? "down") * Math.PI) / 180;
  return { x: caster.x + Math.cos(angle) * ahead, y: caster.y + Math.sin(angle) * ahead };
}
