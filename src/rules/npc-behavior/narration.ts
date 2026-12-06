import type { BubbleIcon } from "@/content";
import type { ErrandType } from "./errand";

/** What an NPC can be seen busy with: an errand's pause, or resting to heal. */
export type NpcBusyWith = ErrandType | "rest";

/** The icon an NPC that `narrate`s shows over its head while busy with each. */
const NARRATION: { readonly [K in NpcBusyWith]: BubbleIcon } = {
  buy: "coin",
  sell: "coin",
  equip: "bag",
  grab: "grab",
  consume: "health",
  acceptQuest: "quest",
  turnInQuest: "success",
  talkTo: "chat",
  claimReward: "star",
  rest: "rest",
};

/** The speech-bubble line for what it's busy with: its icon alone (`&coin`), no words. */
export function narrate(busyWith: NpcBusyWith): string {
  return `&${NARRATION[busyWith]}`;
}
