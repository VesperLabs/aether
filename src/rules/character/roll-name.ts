import { ADVENTURER_NAMES } from "@/content";

/** A given name for an adventurer of `gender`, picked with `rng`: a crowd of Wrens and Gideons. */
export function rollName(gender: string | undefined, rng: () => number): string {
  const list = gender === "female" ? ADVENTURER_NAMES.female : ADVENTURER_NAMES.male;
  return list[Math.floor(rng() * list.length)];
}
