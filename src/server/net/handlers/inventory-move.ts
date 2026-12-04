import { broadcastPlayerUpdate } from "@/server/net/room-broadcast";
import type { MoveItemCommand } from "@/network";
import type { CommandContext } from "@/server/net/command-context";
import { findNearbyNpc } from "@/server/net/nearby-keeper";
import { itemCount, itemLink, sendItemMessage } from "@/server/net/item-messages";
import { isInRoom } from "@/server/player-room";
import { moveItem as moveItemAction } from "@/server/actions";

export function moveItem(ctx: CommandContext, { to, from }: MoveItemCommand = {}) {
  const { world, actor, socketId } = ctx;
  const player = world?.players?.[socketId];
  if (!isInRoom(player)) return;

  /* Shop moves need the keeper to still be next to the player. */
  const keeper = findNearbyNpc(world, socketId, player.state?.targetNpcId);
  const result = moveItemAction(player, { from, to }, keeper);
  if (!result.ok) {
    if ("error" in result && result.error)
      actor.emit("message", { type: "error", message: result.error });
    return;
  }

  const { outcome } = result;
  if (outcome?.type === "bought" || outcome?.type === "sold") {
    const verb = outcome.type === "bought" ? "Bought" : "Sold";
    const line = `${verb} ${itemCount(outcome.item, outcome.amount)} for ${outcome.gold}g`;
    sendItemMessage(actor, outcome.type === "bought" ? "reward" : "system", line, [outcome.item]);
  }
  if (outcome?.type === "socketed") {
    const { card, gear } = outcome;
    sendItemMessage(actor, "system", `Socketed ${itemLink(card)} into ${itemLink(gear)}`, [
      card,
      gear,
    ]);
  }

  broadcastPlayerUpdate(ctx.world, player);
}
