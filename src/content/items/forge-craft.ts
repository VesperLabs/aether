import { coreMaterial } from "./core-material";
import { getResource } from "./resource-lines";

/** Who raises gear at a forge: a smith works metal and wood, a tailor hide and cloth. */
export type ForgeCraft = "smith" | "tailor";

/** The craft that forges `item`: a tailor for hide and cloth, a smith for anything else. */
export function forgeCraftOf(item: { base?: string; tier?: number }): ForgeCraft {
  const line = getResource(coreMaterial(item))?.line;
  return line === "hide" || line === "cloth" ? "tailor" : "smith";
}
