import { broadcastPlayerUpdate } from "@/server/net/room-broadcast";
import { goldItem, goldToDrop } from "@/rules/loot";
import { spawnLoot } from "../../loot-adapter";
import { POTION_BASES, consumeItemCommand, dropItemCommand, dropPosition } from "@/rules/inventory";
import type { AbilitySlot } from "@/rules/spells";
import type { ParsedCommand } from "@/network";
import type { CommandContext } from "@/server/net/command-context";
import { isInRoom } from "@/server/player-room";
import { grab } from "@/server/actions";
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
  const item = loot?.item;
  if (outcome === "ignore" || !loot?.grabMessage || !item) return;
  if (outcome === "gold") {
    return sendItemMessage(actor, "reward", `Found ${Number(item.amount) || 0} gold`, []);
  }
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
  /* The same cooldowns the client shows: potions share one, food in a slot uses that slot's */
  const isReady = (item: { id?: string; base?: string }, location: string) => {
    if (POTION_BASES.includes(item.base as string)) return player.checkPotionCooldown().isReady;
    if (item.base === "food" && location === "abilities") {
      const slot = Object.keys(player.abilities ?? {}).find(
        (s) => player.abilities?.[s]?.id === item.id,
      );
      return !!slot && !!player.canCastSpell(slot as AbilitySlot);
    }
    return true;
  };
  const result = consumeItemCommand(player, request ?? {}, isReady);
  if (!result.consumed) return;

  /* If the item has effects */
  if (result.isPotion) {
    /* Set potion cooldown */
    player.state.lastPotion = world.now();
    if (result.hp) player.modifyStat("hp", result.hp);
    if (result.mp) player.modifyStat("mp", result.mp);
  }

  /* If the item has buffs */
  if (result.isFood) {
    for (const [buffName, level] of Object.entries(result.buffs)) {
      player.addBuff({
        name: buffName,
        level,
        caster: player,
        shouldCalculateStats: false,
      });
    }
  }

  player.calculateStats();
  /* Save the users data */
  world.db.updateUser(player);
  broadcastPlayerUpdate(ctx.world, player);
}
