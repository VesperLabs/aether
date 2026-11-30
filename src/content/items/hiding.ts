export const HAIR_HIDING_HELMETS = ["helmet-armet", "helmet-hood", "helmet-horned", "helmet-jake"];
export const FACE_HIDING_HELMETS = ["helmet-armet", "helmet-horned", "helmet-jake"];
export const ACCESSORY_HIDING_HELMETS = ["helmet-armet", "helmet-horned"];
export const FACE_HIDING_ACCESSORIES = ["accessory-jake"];
export const HAIR_HIDING_ACCESSORIES = ["accessory-jake"];

/**
 * The art a helmet is drawn from, which is what decides what it hides: a recoloured helmet hides
 * what its source art hides (the Squire's Helm is an armet).
 */
export function helmetArt(helmet: { texture?: string; recolorFrom?: string } | null | undefined) {
  return helmet?.recolorFrom ?? helmet?.texture ?? "";
}
