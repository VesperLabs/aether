import { isAvoiding, type NpcSenses } from "@/rules/npc-behavior";
import { consume } from "./actions";
import type { Npc } from "./npc";
import type { ShopSlot } from "./npc-build";
import { hasGearToChange, isWorthKeeping, upgradeSlot, wornStrength, type Gear } from "./npc-equip";
import { equipSoon } from "./npc-errand";
import { mayRunErrandWith } from "./party-lead-idle";
import { getSenses, isOptInSenseDue, questKeeps } from "./npc-opt-in";

/*
 * What an adventurer does with its gold and its bag, as a player would: buys gear it would wear,
 * eats while it rests, and drinks a potion when it runs low. All of it is sensed every few ticks.
 */

/** It spends at most this share of its gold on one piece, so it never walks out broke. */
const GEAR_SPEND_SHARE = 0.6;
/** Below these shares of max hp and mp it reaches for a potion, mid-fight or not. */
const POTION_HP_BELOW = 0.4;
const POTION_MP_BELOW = 0.25;
/** Resting with less mp than this share, it eats for mp too. */
const SNACK_MP_BELOW = 0.6;

type Carried = { id?: string; key?: string; base?: string; buffs?: Record<string, unknown> };

/** Each tick after its senses: shops, snacks and potions, on their own beats. */
export function tendSupplies(npc: Npc) {
  const senses = getSenses(npc);
  if (!senses || !npc.behaviors?.loot) return;
  if (isOptInSenseDue(npc, "equip")) senses.gear = senseGear(npc);
  if (senses.shop && !readyToSell(npc)) senses.shop = undefined;
  if (isOptInSenseDue(npc, "hunt")) {
    drinkIfLow(npc, questKeeps(npc));
    senses.snack = senseSnack(npc, senses.recovering, questKeeps(npc));
  }
}

/** Potions and food it never sells, as a player keeps a belt of them: it drinks and eats them. */
export function isSupply(item: { base?: string } | null | undefined) {
  return item?.base === "hpPotion" || item?.base === "mpPotion" || item?.base === "food";
}

/**
 * Whether it is ready to go and sell: it puts on what's worth wearing first, and only goes with
 * something it wouldn't use (see `isWorthKeeping`).
 */
function readyToSell(npc: Npc) {
  if (npc.equipAt !== undefined) return false;
  if (hasGearToChange(npc)) {
    equipSoon(npc);
    return false;
  }
  const keep = questKeeps(npc);
  return (npc.inventory ?? []).some(
    (item: Gear | null) =>
      !!item && !isSupply(item) && !keep.includes(item.key ?? "") && !isWorthKeeping(npc, item),
  );
}

/** The best gear (see `wornStrength`) on a shelf in its room that it would wear and can afford: what it shops for. */
export function senseGear(npc: Npc): NpcSenses["gear"] {
  if (!npc.behaviors?.equip || npc.isInventoryFull()) return undefined;
  const budget = (npc.gold ?? 0) * GEAR_SPEND_SHARE;
  let best: NpcSenses["gear"];
  let bestValue = 0;
  for (const keeper of Object.values(npc.world.npcs)) {
    if (keeper === npc || keeper.room?.name !== npc.room.name || keeper.state.isDead) continue;
    if (isAvoiding(npc.avoiding, keeper.id, npc.world.now()) || !npc.canReach(keeper)) continue;
    if (!mayRunErrandWith(npc, keeper)) continue;
    ((keeper.services?.shop ?? []) as ShopSlot[]).forEach((shelf, slot) => {
      const item = shelf.item;
      if (!item?.slot || !shelf.stock || (item.cost ?? 0) > budget) return;
      /* Gear by how good it is, a spell by its level: never by its price */
      const value = item.slot === "spell" ? (item.level ?? 0) : wornStrength(npc, item);
      if (value <= bestValue || !upgradeSlot(npc, item)) return;
      best = { id: keeper.id, x: keeper.x, y: keeper.y, slot };
      bestValue = value;
    });
  }
  return best;
}

/** Whether a quest it has (taken, not yet finished) asks for `key`: that's for handing in. */
function isWantedForQuest(npc: Npc, key: string | undefined) {
  if (!key) return false;
  return (npc.quests ?? []).some((record: { questId?: string; isCompleted?: boolean }) => {
    if (record.isCompleted) return false;
    const quest = npc.world.quests?.[record.questId ?? ""];
    return !!quest?.objectives?.some((o) => o.type === "item" && o.item === key);
  });
}

/**
 * Food to eat while it rests, one it isn't already enjoying. Never what a quest it has asks for:
 * those crab claws are for handing in. Without the quest, they're food.
 */
export function senseSnack(npc: Npc, recovering: boolean | undefined, keep: string[]) {
  if (!recovering) return undefined;
  const mpLow = npc.stats.maxMp ? npc.stats.mp / npc.stats.maxMp < SNACK_MP_BELOW : false;
  const food = (npc.inventory ?? []).find((item: Carried | null) => {
    if (item?.base !== "food" || !item.id || keep.includes(item.key ?? "")) return false;
    if (isWantedForQuest(npc, item.key)) return false;
    const buffs = Object.keys(item.buffs ?? {});
    /* vitamins are for mp: only worth it short on mp */
    if (buffs.includes("vitamins") && !mpLow) return false;
    return buffs.length > 0 && buffs.every((name) => !npc.hasBuff(name));
  }) as Carried | undefined;
  return food?.id ? { itemId: food.id } : undefined;
}

/** Drinks a potion when hp or mp runs low and its potion cooldown is up, as a player would. */
export function drinkIfLow(npc: Npc, keep: string[]) {
  if (npc.state.isDead) return;
  const { hp, maxHp, mp, maxMp } = npc.stats;
  const base =
    maxHp && hp / maxHp < POTION_HP_BELOW
      ? "hpPotion"
      : maxMp && mp / maxMp < POTION_MP_BELOW
        ? "mpPotion"
        : undefined;
  if (!base) return;
  /* Never drunk one yet: the cooldown counts from the start of time, not from nothing */
  npc.state.lastPotion ??= 0;
  if (!npc.checkPotionCooldown().isReady) return;
  const potion = (npc.inventory ?? []).find(
    (item: Carried | null) => item?.base === base && !keep.includes(item.key ?? ""),
  ) as Carried | undefined;
  if (potion) consume(npc, { location: "inventory", item: { id: potion.id } });
}
