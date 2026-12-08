import type { buffList } from "./buff-list";

type BuffList = typeof buffList;

/** Buffs of one kind, so a trigger can't apply a debuff to its own wearer or a buff to the foe. */
type BuffNameOfType<T extends "buff" | "debuff"> = {
  [K in keyof BuffList]: BuffList[K]["type"] extends T | (T extends "buff" ? "guard" : never)
    ? K
    : never;
}[keyof BuffList];

/**
 * A buff (lands on the wearer) or debuff (lands on the foe) that an item or set applies when
 * something happens, or a shot's arrow piercing (`onShoot`): going on through everyone it meets.
 */
export type TriggerDefinition = {
  readonly event: "onAttackHit" | "onHurt" | "onShoot";
  readonly level: number;
  /**
   * The chance it fires on each event, 0 to 100. The owner's own quicker hits and shots set it
   * off less (see `getProcScale`); an `onHurt` one rolls as written on any hit taken.
   */
  readonly percent: number;
} & (
  | { readonly type: "buff"; readonly name: BuffNameOfType<"buff"> }
  | { readonly type: "debuff"; readonly name: BuffNameOfType<"debuff"> }
  | { readonly type: "pierce"; readonly name: "pierce" }
);
