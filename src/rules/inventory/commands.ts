import { consumeItem, takeOneItem, type IsReadyToConsume } from "./consume";
import { dropItem } from "./drop";
import type { DropRequest } from "./drop";
import type { ConsumeRequest } from "./consume";
import { mergeSpells } from "./merge-spells";
import { upgradeRarity, type ForgeRequest, type ForgeRolls } from "./upgrade-rarity";
import { moveItem } from "./move";
import { smeltOre } from "./smelt";
import { craftJewel, type JewelOrder } from "./jewelcraft";
import type {
  InventoryItem,
  InventoryState,
  MoveContext,
  MoveEndpoint,
  MoveOutcome,
  MoveRequest,
} from "./types";

/**
 * Inventory commands: a validated network command goes through the pure rules and the result is
 * stored back on the player. The server handler only finds the player, applies side effects
 * (loot, buffs, saving) and broadcasts.
 */

/** A player as the inventory commands see it: its inventory fields, written in place. */
export type InventoryHolder = InventoryState;

/** What a refused command tells the player, if anything. */
export interface CommandRefusal {
  ok: false;
  error?: string;
}

function readState(holder: InventoryHolder): InventoryState {
  return {
    inventory: holder.inventory,
    equipment: holder.equipment,
    abilities: holder.abilities,
    gold: holder.gold,
  };
}

function writeState(holder: InventoryHolder, state: InventoryState) {
  holder.inventory = state.inventory;
  holder.equipment = state.equipment;
  holder.abilities = state.abilities;
  holder.gold = state.gold;
}

export function moveItemCommand(
  holder: InventoryHolder,
  command: MoveRequest,
  ctx: MoveContext,
): { ok: true; outcome?: MoveOutcome } | CommandRefusal {
  const result = moveItem(readState(holder), command, ctx);
  if (result.moved === false) return { ok: false, error: result.error };
  writeState(holder, result.state);
  return { ok: true, outcome: result.outcome };
}

/** Merges two copies of a spell the player carries into one of the next tier. */
export function mergeSpellsCommand(
  holder: InventoryHolder,
  itemIds: readonly [string, string],
  build: (key: string) => InventoryItem | null,
  to?: MoveEndpoint | null,
): { ok: true; item: InventoryItem; spent: [InventoryItem, InventoryItem] } | CommandRefusal {
  const result = mergeSpells(readState(holder), itemIds, build, to);
  if (!result.merged) return { ok: false, error: result.error };
  writeState(holder, result.state);
  return { ok: true, item: result.item, spent: result.spent };
}

/** Raises the item with this id one rarity, at the forge, for gold; its `rolls` may break it. */
export function upgradeRarityCommand(
  holder: InventoryHolder,
  request: ForgeRequest,
  rolls: ForgeRolls,
  build: (key: string) => InventoryItem | null,
):
  | { ok: true; item: InventoryItem; cost: number; broke: boolean; salvage?: InventoryItem }
  | CommandRefusal {
  const result = upgradeRarity(readState(holder), request, rolls, build);
  if (!result.upgraded) return { ok: false, error: result.error };
  writeState(holder, result.state);
  const { item, cost, broke, salvage } = result;
  return { ok: true, item, cost, broke, salvage };
}

/** Smelts the carried ore of this key, at most `limit` of it, into ingots, for gold. */
export function smeltOreCommand(
  holder: InventoryHolder,
  oreKey: string,
  build: (key: string, amount: number) => InventoryItem | null,
  limit?: number,
  to?: MoveEndpoint | null,
): { ok: true; ingot: InventoryItem; cost: number; ore: number } | CommandRefusal {
  const result = smeltOre(readState(holder), oreKey, build, limit, to);
  if (!result.smelted) return { ok: false, error: result.error };
  writeState(holder, result.state);
  const { ingot, cost, ore } = result;
  return { ok: true, ingot, cost, ore };
}

/** Makes a ring or amulet of a carried bar and gem, for gold. */
export function craftJewelCommand(
  holder: InventoryHolder,
  order: JewelOrder,
  build: (key: string) => InventoryItem | null,
  to?: MoveEndpoint | null,
): { ok: true; item: InventoryItem; cost: number } | CommandRefusal {
  const result = craftJewel(readState(holder), order, build, to);
  if (!result.made) return { ok: false, error: result.error };
  writeState(holder, result.state);
  return { ok: true, item: result.item, cost: result.cost };
}

const DROP_DISTANCE = 16;

/** Where a dropped item lands: one step in front of the player. */
export function dropPosition(at: { x: number; y: number; direction?: string | null }) {
  const pos = { x: at.x, y: at.y };
  if (at.direction === "left") pos.x -= DROP_DISTANCE;
  if (at.direction === "right") pos.x += DROP_DISTANCE;
  if (at.direction === "up") pos.y -= DROP_DISTANCE;
  if (at.direction === "down") pos.y += DROP_DISTANCE;
  return pos;
}

export function dropItemCommand(
  holder: InventoryHolder,
  command: DropRequest,
): { ok: true; item: InventoryItem } | CommandRefusal {
  const result = dropItem(readState(holder), command);
  if (result.dropped === false) return { ok: false, error: result.error };
  writeState(holder, result.state);
  return { ok: true, item: result.item };
}

export function consumeItemCommand(
  holder: InventoryHolder,
  command: ConsumeRequest,
  isReady?: IsReadyToConsume,
) {
  const result = consumeItem(readState(holder), command, isReady);
  if (result.consumed) writeState(holder, result.state);
  return result;
}

/** Takes one of a stack the player has, if `accepts` it; returns the item, or undefined. */
export function takeOneItemCommand(
  holder: InventoryHolder,
  command: ConsumeRequest,
  accepts: (item: InventoryItem) => boolean,
) {
  const taken = takeOneItem(readState(holder), command, accepts);
  if (taken) writeState(holder, taken.state);
  return taken?.item;
}
