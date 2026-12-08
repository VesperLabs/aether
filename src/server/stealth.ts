import type { ServerCharacter } from "./character";
import { loseTrackOf } from "./lose-track";

/**
 * Going into stealth gets a player out of danger: a moment where hits miss, and every NPC in the
 * room drops its threat on them, lets go of them and calls off any windup aimed at them.
 */
export function vanish(player: ServerCharacter) {
  player.state.lastStealth = player.world.now();
  loseTrackOf(player);
}
