import { findSpell, type SpellDefinition } from "@/content";
import { getSpellArea, growsWithRank } from "@/rules/spells";

/** Pixels to a foot. */
const FOOT = 8;

/** How much ground a spell covers at a rank, in square feet. */
function squareFeet(spell: SpellDefinition, rank: number) {
  const area = getSpellArea(spell, rank);
  const px =
    area.kind === "oval" ? Math.PI * area.halfWidth * area.halfHeight : Math.PI * area.radius ** 2;
  return px / FOOT ** 2;
}

/** Whole feet, or tenths under 10 so a small ball doesn't read 0. */
const feet = (n: number) => String(n < 10 ? Math.round(n * 10) / 10 : Math.round(n));

/** How much ground a spell that grows with rank covers, and how much each rank adds. */
export function areaLines(base: string, rank: number) {
  const spell = findSpell(base);
  if (!spell || !growsWithRank(spell)) return [];
  const area = squareFeet(spell, rank);
  const step = squareFeet(spell, rank + 1) - area;
  return [{ label: "area", value: `${feet(area)} ft²`, note: `(+${feet(step)} ft²/rank)` }];
}
