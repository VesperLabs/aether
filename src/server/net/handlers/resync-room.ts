import { getRoomState } from "@/server/net/room-sync";
import type { CommandContext } from "@/server/net/command-context";

/** A tab can flick hidden and back quickly; each answer sends a whole room. */
const MIN_RESYNC_GAP_MS = 1000;

/**
 * Sends the hero's room whole again, as on entering it: a client back from a hidden tab dropped
 * what happened meanwhile and draws the room as it is now.
 */
export function resyncRoom({ world, actor, socketId, session }: CommandContext) {
  const player = world.players[socketId];
  /* Between rooms there's nothing to send: the next room's `heroInit` is on its way */
  if (!player?.roomName) return;
  const now = world.now();
  if (session.lastResyncAt !== undefined && now - session.lastResyncAt < MIN_RESYNC_GAP_MS) return;
  session.lastResyncAt = now;
  actor.emit("heroInit", { ...getRoomState(world, player.roomName, socketId), socketId });
}
