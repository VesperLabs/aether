import { ItemBuilder } from "@/content";
import type { ParsedCommand } from "@/network";
import { mergeSpellsCommand, type InventoryItem } from "@/rules/inventory";
import type { CommandContext } from "@/server/net/command-context";
import { findNearbyNpc } from "@/server/net/nearby-keeper";
import { broadcastPlayerUpdate } from "@/server/net/room-broadcast";
import { isInRoom } from "@/server/player-room";
import { itemLink, sendItemMessage } from "@/server/net/item-messages";

/** Two copies of a spell become one of the next tier, at a keeper who does spellcraft. */
export function mergeSpells(ctx: CommandContext, { itemIds, to }: ParsedCommand<"mergeSpells">) {
  const { world, actor, socketId } = ctx;
  const player = world?.players?.[socketId];
  if (!isInRoom(player)) return;
  const keeper = findNearbyNpc(world, socketId, player.state?.targetNpcId);
  if (!keeper?.services?.spellcraft) return;

  const build = (key: string) =>
    ItemBuilder.buildItem(world.dice, key) as unknown as InventoryItem | null;
  const result = mergeSpellsCommand(player, itemIds, build, to);
  if (!result.ok) {
    if (result.error) actor.emit("message", { type: "error", message: result.error });
    return;
  }
  const [first, second] = result.spent;
  sendItemMessage(
    actor,
    "reward",
    `Merged ${itemLink(first)} ${itemLink(second)} into ${itemLink(result.item)}`,
    [first, result.item],
  );

  player.calculateStats();
  world.db.updateUser(player);
  broadcastPlayerUpdate(world, player);
}
