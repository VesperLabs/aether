import { materialItems } from "./material";
import { oreItems } from "./ore";

type OreKey = keyof (typeof oreItems)["common"];
type MetalKey = keyof (typeof materialItems)["common"];

/** How much ore one ingot takes. */
export const ORE_PER_INGOT = 2;

/** Gold a smith asks to smelt one ingot, per tier of the ore. */
const SMELT_GOLD_PER_TIER = 5;

const grades = <T extends object>(table: T) =>
  Object.entries(table) as [keyof T & string, { tier: number; material?: string }][];

/** The ingot an ore smelts into: the metal of its tier. Undefined for anything that isn't ore. */
export function smeltsInto(oreKey: string | undefined): MetalKey | undefined {
  const ore = (oreItems.common as Record<string, { tier: number }>)[oreKey ?? ""];
  if (!ore) return undefined;
  return grades(materialItems.common).find(
    ([, grade]) => grade.material === "metal" && grade.tier === ore.tier,
  )?.[0];
}

/** The ore an ingot is smelted from. Undefined for anything that isn't a metal ingot. */
export function oreFor(ingotKey: string | undefined): OreKey | undefined {
  return grades(oreItems.common).find(([key]) => smeltsInto(key) === ingotKey)?.[0];
}

/** Gold to smelt one ingot out of this ore. */
export function smeltPrice(oreKey: string): number {
  const ore = (oreItems.common as Record<string, { tier: number }>)[oreKey];
  return (ore?.tier ?? 1) * SMELT_GOLD_PER_TIER;
}
