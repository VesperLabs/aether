import { getChargeTime } from "@/rules/combat";
import { checkCastReady, getCastTime, isChargedAbility } from "@/rules/spells";
import type { CardinalDirection, Rng } from "@/rules/world";
import {
  findSuitableAbility,
  getCastingBand,
  isSelfBuff,
  pickWeaponStrike,
  type NpcAbility,
} from "./abilities";
import { getNpcCharge, isNpcHunter } from "./behavior-options";
import { NPC_EXTRA_CAST_TIME, NPC_LUNGE_EXTRA_WINDUP, NPC_WARNING_DELAY } from "./constants";
import type { NpcBehaviorInput } from "./decide";
import { isLungeSpell } from "./lunge";
import { getSpellBudget } from "./spell-worth";

/**
 * What the NPC does with its hands this tick: intents in the shape of a player's commands, carried
 * out through the same actions. `windupMs` is how long it holds before letting go (its tell, longer
 * than a player would: AI pacing, not a combat rule), `heldMs` how charged the release counts as.
 */
export type NpcAction =
  | { type: "idle" }
  /**
   * Hold a swing for `windupMs`, then let go as if held `heldMs` (`charge` of its charge time).
   * With `abilitySlot`, the swing carries that weapon spell (flame slash), as a player's does.
   */
  | {
      type: "chargeAttack";
      abilitySlot?: string;
      direction: CardinalDirection;
      castAngle: number;
      windupMs: number;
      heldMs: number;
      charge: number;
    }
  /**
   * Begin a timed spell. One that isn't charged lands on its own after its cast time plus
   * `extraMs`; a charged one is let go after `windupMs`, as if held `heldMs`, its bar filling
   * over exactly that so it never sits full.
   */
  | {
      type: "startCast";
      abilitySlot: string;
      ability: NpcAbility;
      windupMs: number;
      isCharged: boolean;
      heldMs?: number;
      extraMs?: number;
    }
  /** Wind up for `windupMs`, then cast an instant spell. */
  | { type: "castSpell"; abilitySlot: string; ability: NpcAbility; windupMs: number }
  /** Pick up a drop it stands at. */
  | { type: "grab"; lootId: string }
  /** Sell what it carries to the shopkeeper it stands next to. */
  | { type: "sell"; npcId: string }
  /** Take a quest from, or turn one in to, the keeper it stands next to. */
  | { type: "acceptQuest" | "turnInQuest"; npcId: string; questId: string }
  /** Talk to the keeper it stands next to, for a quest that asks it to. */
  | { type: "talkTo"; npcId: string }
  /** Buy `amount` from the shelf `slot` of the keeper it stands next to. */
  | { type: "buy"; npcId: string; slot: number; amount: number }
  /** Eat or drink something it carries. */
  | { type: "consume"; itemId: string }
  /** Walk through a door it stands at. */
  | { type: "enterDoor"; doorName: string };

/** How it casts `ability`: timed spells through a cast bar, instant ones after a tell. */
function planCast(
  npc: NpcBehaviorInput["npc"],
  chargeStep: number | undefined,
  abilitySlot: string,
  ability: NpcAbility,
): NpcAction {
  const castMs = getCastTime(ability, npc.stats ?? {});
  if (castMs && isChargedAbility(ability)) {
    /* Charged as far as its pattern says, let go the moment it gets there: never without a tell */
    const heldMs = getNpcCharge(npc, chargeStep) * castMs;
    const windupMs = Math.max(NPC_WARNING_DELAY, heldMs);
    return { type: "startCast", abilitySlot, ability, isCharged: true, heldMs, windupMs };
  }
  if (castMs) {
    /* Its cast time plus a beat to dodge */
    const extraMs = NPC_EXTRA_CAST_TIME;
    const windupMs = castMs + extraMs;
    return { type: "startCast", abilitySlot, ability, isCharged: false, extraMs, windupMs };
  }
  /* Instant spells wind up on the NPC's stats */
  const pace = isLungeSpell(ability.base)
    ? (npc.stats?.attackDelay as number) + NPC_LUNGE_EXTRA_WINDUP
    : (npc.stats?.castDelay as number);
  return { type: "castSpell", abilitySlot, ability, windupMs: NPC_WARNING_DELAY + pace };
}

/** How long it holds a swing charged to `charge` of its charge time: never without a tell. */
export function planSwingHold(npc: NpcBehaviorInput["npc"], charge: number) {
  const heldMs = charge * getChargeTime(npc.stats);
  return { heldMs, windupMs: Math.max(NPC_WARNING_DELAY, heldMs) };
}

/**
 * The weapon spell (flame slash) to charge into the swing it starts `now`, as a player does: only
 * one whose cooldown is up, else it's a plain swing.
 */
export function planSwingSpell(
  npc: NpcBehaviorInput["npc"],
  state: NpcBehaviorInput["state"],
  now: number,
) {
  const { abilities, buffs, stats } = npc;
  const castDelay = stats?.castDelay as number | undefined;
  return pickWeaponStrike({
    self: npc,
    abilities,
    buffs,
    lastCast: state.lastCast,
    castDelay,
    stats,
    now,
  });
}

/**
 * The spell it would cast now at `target` (none without a clear shot: then only buffs on itself),
 * or undefined: its shared cast delay not up, nothing fits, or it's `midMelee` and the spell is
 * one to cast from range that would root it. A buff on itself is over in a moment, and a spell made
 * for point blank (quake) is what melee is for, so those go ahead.
 */
export function planSpellCast(
  input: NpcBehaviorInput,
  fight: { target: NpcBehaviorInput["lockedPlayer"]; inFight: boolean; midMelee: boolean },
  rng: Rng,
): NpcAction | undefined {
  const { npc, state, now } = input;
  const castDelay = npc.stats?.castDelay as number | undefined;
  if (!checkCastReady({ lastCast: state.lastCast, castDelay, now })) return undefined;
  const { ability, abilitySlot } = findSuitableAbility(
    {
      self: npc,
      target: fight.target,
      inFight: fight.inFight,
      abilities: npc.abilities,
      buffs: npc.buffs,
      lastCast: state.lastCast,
      castDelay,
      now,
      stats: npc.stats,
      budget: isNpcHunter(npc) ? getSpellBudget(npc.stats, fight.target?.stats) : undefined,
      pointBlank: isNpcHunter(npc),
      /* Only one with a player to keep pace with has a pace (`leadSneaking` is set for it) */
      pace:
        input.leadSneaking === undefined
          ? undefined
          : { isOnTheMove: input.isOnTheMove, leadSneaking: input.leadSneaking },
    },
    rng,
  );
  if (!ability) return undefined;
  const cast = planCast(npc, state.chargeStep, abilitySlot as string, ability);
  const forClose = (getCastingBand({ pointBlank: isNpcHunter(npc) }, ability.base)?.min ?? 1) === 0;
  const roots = cast.type === "startCast" && !isSelfBuff(ability.base) && !forClose;
  return roots && fight.midMelee ? undefined : cast;
}
