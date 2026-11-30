import type { ParsedCommand } from "@/network";
import { ItemBuilder } from "@/content";
import { upgradeRarityCommand, type InventoryItem } from "@/rules/inventory";
import type { CommandContext } from "@/server/net/command-context";
import { findNearbyNpc } from "@/server/net/nearby-keeper";
import { broadcastPlayerUpdate } from "@/server/net/room-broadcast";
import { isInRoom } from "@/server/player-room";
import { itemLink, sendItemMessage } from "@/server/net/item-messages";

/** Raises an item one rarity (a blank mod slot more) at a keeper who forges, for gold. */
export function upgradeItem(ctx: CommandContext, request: ParsedCommand<"upgradeItem">) {
  const { world, actor, socketId } = ctx;
  const player = world?.players?.[socketId];
  if (!isInRoom(player)) return;
  const keeper = findNearbyNpc(world, socketId, player.state?.targetNpcId);
  if (!keeper?.services?.forge) return;

  const result = upgradeRarityCommand(
    player,
    request,
    { roll: world.dice.random(), pick: world.dice.random() },
    (key) => ItemBuilder.buildItem(world.dice, key) as unknown as InventoryItem | null,
  );
  if (!result.ok) {
    if (result.error) actor.emit("message", { type: "error", message: result.error });
    return;
  }
  const { item, cost, broke, salvage } = result;
  const left = salvage ? `, leaving ${itemLink(salvage)}` : "";
  const message = broke
    ? `${itemLink(item)} broke on the anvil${left}. ${cost} gold lost`
    : `Forged ${itemLink(item)} for ${cost} gold`;
  sendItemMessage(actor, broke ? "system" : "reward", message, salvage ? [item, salvage] : [item]);

  player.calculateStats();
  world.db.updateUser(player);
  broadcastPlayerUpdate(world, player);
}
