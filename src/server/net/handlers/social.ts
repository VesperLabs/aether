import { broadcastPlayerUpdate, toRoomPlayers } from "@/server/net/room-broadcast";
import type { Player } from "../../player";
import { runAdminCommand } from "../../admin/commands";
import { runPlayerCommand } from "./chat-commands";
import { resolveChatLinks } from "./chat-links";
import {
  legacyAcceptPartyInvite,
  legacyInviteToParty,
  legacyLeaveParty,
} from "../../party-adapter";
import type { ParsedCommand } from "@/network";
import type { CommandContext } from "@/server/net/command-context";
import { findNearbyNpc } from "@/server/net/nearby-keeper";
import { isInRoom } from "@/server/player-room";
import { acceptQuest as acceptQuestAction, turnInQuest } from "@/server/actions";
import { restockIfNewDay, restockInMs } from "@/server/shop-stock";
import { joinParty } from "@/server/npc-party";

export function chatNpc(ctx: CommandContext, { npcId }: ParsedCommand<"chatNpc"> = {}) {
  const { world, actor, socketId } = ctx;
  const player: Player = world?.players?.[socketId];
  const npc = findNearbyNpc(world, socketId, npcId);
  if (!player || !npc?.talks) return;
  restockIfNewDay(world, npc);
  if (!npc.talkingIds.includes(socketId)) npc.talkingIds.push(socketId);
  player.state.targetNpcId = npcId;
  /* Quests that are of type: chat need to be updated */
  player.updateChatQuests(npc.name);
  actor.emit("npcServices", {
    npcId: npc.id,
    services: npc.services,
    playerQuests: player.getQuests(),
    restockInMs: restockInMs(world, npc),
  });
}

/** The player closed the window: whoever they were talking to stops, wherever they are. */
export function leaveNpc(ctx: CommandContext) {
  const { world, socketId } = ctx;
  const npc = world?.npcs?.[world?.players?.[socketId]?.state?.targetNpcId ?? ""];
  if (!npc) return;
  npc.talkingIds = npc.talkingIds.filter((id) => id !== socketId);
}

export function acceptQuest(ctx: CommandContext, questId: ParsedCommand<"acceptQuest">) {
  const { world, socketId } = ctx;
  const player: Player = world?.players?.[socketId];
  if (!isInRoom(player)) return;
  if (acceptQuestAction(player, questId)) broadcastPlayerUpdate(ctx.world, player);
}

export function completeQuest(ctx: CommandContext, questId: ParsedCommand<"completeQuest">) {
  const { world, actor, socketId } = ctx;
  const player: Player = world?.players?.[socketId];
  if (!isInRoom(player)) return;
  /* If the quest is ready, we turn it in */
  const questResults = turnInQuest(player, questId);
  /* Quest failed */
  if (questResults?.error) {
    return actor.emit("message", {
      type: "error",
      message: questResults.error,
    });
  }
  broadcastPlayerUpdate(ctx.world, player, {
    didLevel: questResults?.didLevel,
  });
}

export function inviteToParty(
  ctx: CommandContext,
  inviteeSocketId: ParsedCommand<"inviteToParty">,
) {
  /* An adventurer answers at once, joining as a player who accepted would */
  const npc = ctx.world.npcs[inviteeSocketId];
  const player = ctx.world.players[ctx.socketId];
  if (npc && player) {
    if (!joinParty(npc, player, ctx.actor)) {
      ctx.actor.emit("message", { type: "error", message: "They won't join you." });
    }
    return;
  }
  legacyInviteToParty(ctx.world, ctx.socketId, ctx.actor, inviteeSocketId);
}

export function partyAccept(ctx: CommandContext, partyId: ParsedCommand<"partyAccept">) {
  legacyAcceptPartyInvite(ctx.world, ctx.socketId, ctx.actor, partyId);
}

export function partyLeave(ctx: CommandContext) {
  legacyLeaveParty(ctx.world, ctx.socketId, ctx.actor);
}

export function message(ctx: CommandContext, args: ParsedCommand<"message">) {
  const { world } = ctx;
  if (!args?.message) return;
  const player = world?.players?.[ctx.socketId];
  if (!isInRoom(player)) return;
  // chat bubble
  if (args.message.charAt(0) === "!" && args.message.length > 1) {
    player.state.lastBubbleMessage = world.now();
    player.state.bubbleMessage = args.message.substr(1);
    return;
  }
  const links = resolveChatLinks(player, args.items, args.message);
  if (args.message.charAt(0) === "/") {
    if (runPlayerCommand(ctx, player, args.message, links) || runAdminCommand(ctx, args.message))
      return;
  }
  toRoomPlayers(world, player.roomName).emit("message", {
    from: player?.profile?.userName,
    type: "chat",
    message: args.message,
    links,
  });
}
