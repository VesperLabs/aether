import { decodeWireDirection } from "@/network/sync";
import type { Player } from "@/client/views/player";
import type { PoseSample } from "./interpolation";

/** Moves a remote player or npc sprite to its blended pose. */
export function applyPose(character: Player, pose: PoseSample) {
  if (character.state?.isDead) return;
  /* Jumped (a door, a respawn, a warp): it holds where it is until its new place is drawn */
  if (pose.isJumping) return;
  character.setPosition(pose.x, pose.y);
  character.direction = decodeWireDirection(pose.d, character.direction);
  character.vx = pose.vx;
  character.vy = pose.vy;
}
