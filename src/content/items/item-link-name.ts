import { toRoman } from "../roman";

/**
 * An item's name as chat writes it, inside `[...]`: a spell says its rank ("Fireball I", "Fireball
 * II"), since every rank shares one name. The server's lines and the client's links both use it, so
 * the text always matches its link.
 */
export function itemLinkName(item: object): string {
  const { name, key, type, slot, rank } = item as Record<string, unknown>;
  const base = String(name ?? key ?? "");
  const isSpell = type === "spell" || slot === "spell";
  return isSpell ? `${base} ${toRoman(Number(rank) || 1)}` : base;
}
