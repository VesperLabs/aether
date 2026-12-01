import { gearFamilies } from "./gear-data";
import type { FamilyDefinition } from "./gear-types";
import { materialItems } from "./material";
import { oreFor } from "./smelting";

type MaterialKey = keyof (typeof materialItems)["common"];

/**
 * What a piece of gear is made of, and breaks back down into: the material of its family's kind
 * (or its tier's own, a wooden shield's) at its tier. Uniques and sets share their family and tier,
 * so theirs too. Undefined for gear made of no material (glasses, bags), or a tier whose grade
 * hasn't been made yet.
 */
export function coreMaterial(item: { base?: string; tier?: number }): MaterialKey | undefined {
  const family = (gearFamilies as Record<string, FamilyDefinition>)[item.base ?? ""];
  if (!family || !item.tier) return undefined;
  const kind = family.tiers[item.tier - 1]?.material ?? family.material;
  if (!kind) return undefined;
  const grades = Object.entries(materialItems.common) as [
    MaterialKey,
    { material: string; tier: number },
  ][];
  return grades.find(([, grade]) => grade.material === kind && grade.tier === item.tier)?.[0];
}

/**
 * What a piece of gear leaves when it breaks: its core material, or for metal the ore it was
 * smelted from, so a smith has to smelt it again.
 */
export function salvageMaterial(item: { base?: string; tier?: number }): string | undefined {
  const core = coreMaterial(item);
  return oreFor(core) ?? core;
}
