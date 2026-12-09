import type { ParsedCommand } from "@/network";
import type { CommandContext } from "@/server/net/command-context";
import { broadcastPlayerUpdate } from "@/server/net/room-broadcast";
import { itemCount, sendItemMessage } from "@/server/net/item-messages";
import { claimReward, rerollReward } from "@/server/level-rewards";
import { isInRoom } from "@/server/player-room";

/** Picks one choice of a level reward: it goes in the bag (gold in the purse) and the reward is gone. */
export function claimLevelReward(
  ctx: CommandContext,
  { level, index }: ParsedCommand<"claimLevelReward">,
) {
  const { world, actor, socketId } = ctx;
  const player = world.players[socketId];
  if (!isInRoom(player)) return;
  const { item, gold, error } = claimReward(world, player, level, index);
  if (error || (!item && !gold)) {
    return actor.emit("message", { type: "error", message: error ?? "That reward is gone." });
  }
  if (item) {
    sendItemMessage(actor, "reward", `Got ${itemCount(item, Number(item.amount) || 1)}`, [item]);
  } else {
    sendItemMessage(actor, "reward", `Got ${gold} gold`, []);
  }
  world.db.updateUser(player);
  broadcastPlayerUpdate(world, player);
}

/** Spends a reroll dice to roll a level reward's choices again. */
export function rerollLevelReward(
  ctx: CommandContext,
  { level }: ParsedCommand<"rerollLevelReward">,
) {
  const { world, actor, socketId } = ctx;
  const player = world.players[socketId];
  if (!isInRoom(player)) return;
  const { error } = rerollReward(world, player, level);
  if (error) return actor.emit("message", { type: "error", message: error });
  world.db.updateUser(player);
  broadcastPlayerUpdate(world, player);
}
