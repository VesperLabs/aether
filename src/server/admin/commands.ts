import { broadcastPlayerUpdate, broadcastLeveled } from "@/server/net/room-broadcast";
import { ITEM_RARITIES, ItemBuilder, randomNumber, type ItemRarity } from "@/content";
import type { CommandContext } from "@/server/net/command-context";
import { CHAT_COMMANDS } from "@/network";
import { spawnLoot } from "../loot-adapter";
import { growActivePet } from "../pet-growth";
import { DROP_USAGE, parseDropArgs } from "./drop-args";
import { isInRoom } from "@/server/player-room";
import type { Cheat } from "./cheat";
import { CHARACTER_CHEATS } from "./character-cheats";
import { PET_CHEATS } from "./pet-cheats";
import { NPC_CHEATS } from "./npc-cheats";
import { TRAVEL_CHEATS } from "./travel-cheats";
import { WORLD_CHEATS } from "./world-cheats";
import { isAdmin, isAdminPassword, markAdmin } from "./admin-role";
import type { Player } from "@/server/player";

/** Cheat chat commands (`/drop`, `/ding`...) only work when the server runs with ENABLE_CHEATS=true. */
function areCheatsEnabled(): boolean {
  return process.env.ENABLE_CHEATS === "true";
}

/** Whether this player may use cheats: everyone when the server has them on, else only admins. */
export function canCheat(player: Player | undefined): boolean {
  return areCheatsEnabled() || (!!player && isAdmin(player));
}

const CHEATS: Record<string, Cheat> = {
  ...CHARACTER_CHEATS,
  ...TRAVEL_CHEATS,
  ...NPC_CHEATS,
  ...PET_CHEATS,
  ...WORLD_CHEATS,
};

const ADMIN_COMMANDS = new Set<string>(CHAT_COMMANDS.filter((c) => c.cheat).map((c) => c.name));

/**
 * Runs a `/command` typed in chat. Returns true when the message was an admin command and has been
 * answered, false when it is not one (or admin commands are off) and should be sent as plain chat.
 */
export function runAdminCommand(ctx: CommandContext, rawMessage: string): boolean {
  const command = rawMessage.substr(1).split(" ");
  /* Hidden: never listed, and swallowed either way so the password is never sent as chat */
  if (command[0] === "admin") {
    grantAdmin(ctx, command[1]);
    return true;
  }
  if (!canCheat(ctx.world?.players?.[ctx.socketId])) return false;
  if (!ADMIN_COMMANDS.has(command[0])) return false;
  execute(ctx, command);
  return true;
}

/** `/admin <password>`: gives the account the admin role for good, and turns cheats on now. */
function grantAdmin(ctx: CommandContext, password: string | undefined) {
  const player = ctx.world?.players?.[ctx.socketId];
  if (!player || !isAdminPassword(password)) return;
  markAdmin(player);
  ctx.world.db.grantAdmin(player);
  ctx.actor.emit("cheatsChanged", true);
  ctx.actor.emit("message", { type: "system", message: "You are an admin." });
}

function execute(ctx: CommandContext, command: string[]) {
  const { world, actor } = ctx;
  const player = world?.players?.[ctx.socketId];
  if (!isInRoom(player)) return;
  const cmdErr = (message: string) => actor.emit("message", { type: "error", message });
  /* Cheats answer only the player who used them, as a status line, never as chat */
  const cmdInfo = (message: string) => actor.emit("message", { type: "system", message });
  const itemLabel = (item: Item, amount = 1) =>
    `${amount > 1 ? `${amount}× ` : ""}${item.rarity} ${item.name ?? item.key}`;

  const cheat = CHEATS[command[0]];
  if (cheat) return cheat(ctx, player, command.slice(1), { info: cmdInfo, error: cmdErr });

  switch (command[0]) {
    case "drop": {
      const drop = parseDropArgs(command.slice(1));
      if ("error" in drop) return cmdErr(drop.error);
      const built = ItemBuilder.buildItem(world.dice, drop, drop.amount) as Item | null;
      if (!built) return cmdErr(`There is no ${drop.key}. ${DROP_USAGE}`);
      spawnLoot(world, player?.roomName, {
        x: player?.x,
        y: player?.y,
        item: built,
        npcId: null,
        playerId: ctx.socketId,
      });
      return cmdInfo(`Dropped ${itemLabel(built, drop.amount)}.`);
    }
    case "coords":
      world.db.updateUserMapDetails(player);
      return cmdInfo(`x: ${Math.round(player.x)} y: ${Math.round(player.y)}`);
    case "ding": {
      const exp = parseInt(command[1], 10);
      if (!Number.isFinite(exp)) {
        return cmdErr("Usage: /ding <experience> — positive integer XP to grant.");
      }
      const didLevel = player.assignExp(exp);
      /* Its pet out with it grows by the same, as from a kill */
      growActivePet(world, player, exp);
      broadcastLeveled(world, player.roomName, [player], didLevel ? [player.id] : []);
      return cmdInfo(`Gained ${exp} experience.`);
    }
    case "booty": {
      const gold = parseInt(command[1], 10);
      if (!Number.isFinite(gold) || gold <= 0) {
        return cmdErr("Usage: /booty <amount> — positive integer gold to add.");
      }
      player.gold += gold;
      broadcastPlayerUpdate(ctx.world, player);
      return cmdInfo(`Added ${gold} gold.`);
    }
    case "guns": {
      const rarity = command[1];
      if (!ITEM_RARITIES.includes(rarity as ItemRarity)) {
        return cmdErr(`Usage: /guns <rarity>, one of: ${ITEM_RARITIES.join(", ")}.`);
      }
      let gun: Item | null = null;
      do {
        // any monster level from 1 to 30, so every item can come up
        const drop = ItemBuilder.rollDrop(world.dice, randomNumber(world.dice, 1, 30), 1000);
        gun = drop && (ItemBuilder.buildItem(world.dice, drop) as Item | null);
      } while (gun?.rarity !== rarity);
      spawnLoot(world, player?.roomName, {
        x: player?.x,
        y: player?.y,
        item: gun,
        npcId: null,
        playerId: ctx.socketId,
      });
      return cmdInfo(`Dropped ${itemLabel(gun)}.`);
    }
  }
}
