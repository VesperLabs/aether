import { broadcastPlayerUpdate } from "@/server/net/room-broadcast";
import { goldItem, goldToDrop } from "@/rules/loot";
import { spawnLoot } from "../../loot-adapter";
import { dropItemCommand, dropPosition } from "@/rules/inventory";
import type { ParsedCommand } from "@/network";
import type { CommandContext } from "@/server/net/command-context";
import { isInRoom } from "@/server/player-room";
import { consume, grab } from "@/server/actions";
import { itemCount, sendItemMessage } from "@/server/net/item-messages";

export function grabLoot(
  ctx: CommandContext,
  { lootId, direction }: ParsedCommand<"grabLoot"> = {},
) {
  const { world, actor, socketId } = ctx;
  const player = world.players[socketId];
  if (!isInRoom(player)) return;
  const { outcome, loot } = grab(player, lootId, direction ?? undefined);
  if (outcome === "inventoryFull") {
    return actor.emit("message", { type: "error", message: "Inventory is full." });
  }
  if (outcome === "notYours") {
    return actor.emit("message", { type: "error", message: "That isn't yours yet." });
  }
  const item = loot?.item;
  if (outcome === "ignore" || !loot?.grabMessage || !item) return;
  /* Gold is announced to everyone who got a share (`loot-messages.ts`) */
  if (outcome === "gold") return;
  sendItemMessage(actor, "reward", `Found ${itemCount(item, Number(item.amount) || 1)}`, [item]);
}

export function dropItem(ctx: CommandContext, request: ParsedCommand<"dropItem"> = {}) {
  const { world, actor, socketId } = ctx;
  const player = world?.players?.[socketId];
  if (!isInRoom(player)) return;
  const result = dropItemCommand(player, request ?? {});
  if (!result.ok) {
    if (result.error) actor.emit("message", { type: "error", message: result.error });
    return;
  }

  player.calculateStats();
  const dropped = result.item;
  sendItemMessage(actor, "system", `Dropped ${itemCount(dropped, Number(dropped.amount) || 1)}`, [
    dropped,
  ]);

  /* Make the item pop up where they dropped it */
  spawnLoot(world, player.roomName, {
    ...dropPosition(player),
    item: result.item,
    npcId: null,
    playerId: socketId,
  });
  /* Save the users data */
  world.db.updateUser(player);
  broadcastPlayerUpdate(ctx.world, player);
}

/** Drops some of the purse as a gold pile in front of the player. */
export function dropGold(ctx: CommandContext, { amount }: ParsedCommand<"dropGold">) {
  const { world, actor, socketId } = ctx;
  const player = world?.players?.[socketId];
  if (!isInRoom(player) || player.state?.isDead) return;
  const gold = goldToDrop(player.gold, amount);
  if (gold === 0) return;
  player.gold -= gold;
  sendItemMessage(actor, "system", `Dropped ${gold} gold`, []);
  spawnLoot(world, player.roomName, {
    ...dropPosition(player),
    item: goldItem(gold),
    npcId: null,
    playerId: socketId,
  });
  world.db.updateUser(player);
  broadcastPlayerUpdate(ctx.world, player);
}

export function consumeItem(ctx: CommandContext, request: ParsedCommand<"consumeItem"> = {}) {
  const { world, socketId } = ctx;
  const player = world?.players?.[socketId];
  if (!isInRoom(player) || player.state?.isDead) return;
  if (!consume(player, request ?? {}).consumed) return;
  /* Save the users data */
  world.db.updateUser(player);
  broadcastPlayerUpdate(ctx.world, player);
}
