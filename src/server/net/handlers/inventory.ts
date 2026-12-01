import { broadcastPlayerUpdate, broadcastLootGrabbed } from "@/server/net/room-broadcast";
import { cloneJson } from "@/content";
import { addStackAmounts, goldItem, goldToDrop, resolveGrab } from "@/rules/loot";
import { removeLoot, spawnLoot } from "../../loot-adapter";
import { POTION_BASES, consumeItemCommand, dropItemCommand, dropPosition } from "@/rules/inventory";
import type { AbilitySlot } from "@/rules/spells";
import type { ParsedCommand } from "@/network";
import type { CommandContext } from "@/server/net/command-context";
import { isInRoom } from "@/server/player-room";
import { itemCount, sendItemMessage } from "@/server/net/item-messages";

export function grabLoot(
  ctx: CommandContext,
  { lootId, direction }: ParsedCommand<"grabLoot"> = {},
) {
  const { world, actor, socketId } = ctx;
  const player = world.players[socketId];
  /* A missing id looks up nothing, as before. */
  const key = `${lootId}`;
  const loot = cloneJson(world.loots[key]);
  const item = loot?.item;
  /* Stackables join a stack the player already has, wherever it is */
  const stackTarget =
    item?.type === "stackable" && player
      ? player.findBagItemById(item.id)?.["item"] ||
        player.findAbilityById(item.id)?.["item"] ||
        player.findInventoryItemById(item.id)
      : null;
  /* A full inventory overflows into the first bag with room */
  const inventoryFull = !!player?.isInventoryFull(item);
  const overflowBag = inventoryFull && item ? player?.findFirstOpenBag(item) : null;
  const outcome = resolveGrab({
    loot: world.loots[key],
    hasGrabber: !!player,
    grabberIsDead: player?.state?.isDead,
    grabberPosition: player && {
      roomName: player.roomName ?? undefined,
      x: player.x,
      y: player.y,
    },
    hasStackToJoin: !!stackTarget,
    inventoryFull: inventoryFull && !overflowBag,
  });
  if (outcome === "ignore" || !isInRoom(player)) return;
  /* Face the loot */
  if (direction) player.direction = direction;
  if (outcome === "inventoryFull") {
    return actor.emit("message", {
      type: "error",
      message: "Inventory is full.",
    });
  }
  /* Delete loot from server */
  removeLoot(world, key);
  if (outcome === "gold") {
    const amount = Number(item?.amount) || 0;
    player.gold = (player.gold || 0) + amount;
    if (loot?.grabMessage) sendItemMessage(actor, "reward", `Found ${amount} gold`, []);
    world.db.updateUser(player);
    return broadcastLootGrabbed(world, player.roomName, player, loot);
  }
  if (outcome === "stack" && stackTarget) {
    stackTarget.amount = addStackAmounts(stackTarget.amount, item?.amount);
  } else if (overflowBag) {
    player.setBagItem(overflowBag.bagId, overflowBag.slot, item);
  } else {
    player.addInventoryItem(item);
  }
  if (loot?.grabMessage && item) {
    sendItemMessage(actor, "reward", `Found ${itemCount(item, Number(item.amount) || 1)}`, [item]);
  }
  /* Save player */
  world.db.updateUser(player);
  /* TODO: This is a big state update. Probably only need to update inventory and quests */
  broadcastLootGrabbed(world, player.roomName, player, loot);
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
