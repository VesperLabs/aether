import { narrate, type NpcBusyWith } from "@/rules/npc-behavior";
import type { ServerCharacter } from "./character";

/** How long a player's `!` line stays over their head, ms. */
const BUBBLE_MS = 5000;

/** Shows `message` over a player's head for `BUBBLE_MS`. */
export function sayOverHead(character: ServerCharacter, message: string) {
  character.state.bubbleMessage = message;
  character.state.lastBubbleMessage = character.world.now();
}

/** Clears the line over a player's head once it has shown long enough. */
export function expireBubble(character: ServerCharacter) {
  const { state } = character;
  if (state.bubbleMessage && character.world.now() - (state.lastBubbleMessage ?? 0) > BUBBLE_MS) {
    state.bubbleMessage = null;
  }
}

type Narrator = ServerCharacter & {
  behaviors?: { narrate?: unknown };
  /** When its icon goes, once hushed: a short grace so back-to-back errands don't flicker. */
  hushAt?: number;
};

/** How long a hushed icon lingers, ms: one errand straight into the next keeps it up. */
const HUSH_GRACE_MS = 400;

/**
 * An NPC that `narrate`s shows what it is busy with over its head (`&coin` at a shop) until
 * `hushNarration`: the icon lasts exactly as long as the errand's pause, or its rest.
 */
export function narrateErrand(npc: Narrator, busyWith: NpcBusyWith) {
  if (!npc.behaviors?.narrate) return;
  npc.hushAt = undefined;
  const line = narrate(busyWith);
  if (npc.state.bubbleMessage !== line) npc.state.bubbleMessage = line;
}

/** Done or called off: nothing over its head, or the rest icon again if it's still resting. */
export function hushNarration(npc: Narrator) {
  if (npc.state.behavior === "recover") return narrateErrand(npc, "rest");
  if (npc.state.bubbleMessage) npc.hushAt ??= npc.world.now() + HUSH_GRACE_MS;
}

/** Once a tick: clears a hushed icon when its grace is up and nothing took its place. */
export function settleNarration(npc: Narrator) {
  if (npc.hushAt === undefined || npc.world.now() < npc.hushAt) return;
  npc.hushAt = undefined;
  if (npc.state.bubbleMessage) npc.state.bubbleMessage = null;
}
