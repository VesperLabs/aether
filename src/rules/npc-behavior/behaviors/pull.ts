import { decidePull, lureReach } from "../pull";
import type { NpcMovement } from "../decide";
import type { BehaviorContext, NpcBehavior } from "./types";

/** Where a hunter's pull takes it this tick, if its prey is in a pack. */
function plan({ input, target, canChase, standBand }: BehaviorContext) {
  const sense = input.senses?.pull;
  if (!canChase || !target || !sense) return undefined;
  return decidePull(
    input.npc,
    target,
    sense,
    lureReach(sense.notice, standBand?.max),
    input.canTravel,
  );
}

/**
 * A hunter whose prey stands in a pack draws it out (see `pull.ts`): it waits for it at a spot no
 * packmate notices, shooting if it can reach, then backs the fight away from the rest. Still
 * fighting, so it swings or shoots whenever its prey is in reach; a getaway or a kite outranks it.
 */
export const pull: NpcBehavior = {
  optIn: "hunt",
  engaged: true,
  score: (ctx) => (plan(ctx) ? 1.02 : 0),
  move: (ctx): NpcMovement => {
    const to = plan(ctx)?.to;
    if (!to) return { type: "standStill" };
    const { npc } = ctx.input;
    if (Math.hypot(to.x - npc.x, to.y - npc.y) < 2) return { type: "standStill" };
    return { type: "walkTo", to, pathed: !!ctx.input.canTravel && !ctx.input.canTravel(to) };
  },
};
