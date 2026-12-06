import { ItemBuilder } from "@/content";
import { GOLD_REWARD_KEY, type LevelReward } from "@/rules/level-rewards";
import { errandPause, rollHandStyle, type NpcDecision } from "@/rules/npc-behavior";
import { claimReward } from "./level-rewards";
import { equipSoon } from "./npc-errand";
import { isWorthKeeping, type Gear } from "./npc-equip";
import { hushNarration, narrateErrand } from "./speech-bubble";
import type { Npc } from "./npc";

/** How often a level-up has it re-roll how it likes to fight (`handStyle`). */
const STYLE_CHANGE_CHANCE = 0.25;

/**
 * The choice it takes: the first it would use (a spell to learn, gear that beats what it wears, a
 * card for its gear), else the gold, else the first (it sells it later).
 */
function pickChoice(npc: Npc, reward: LevelReward): number {
  const useful = reward.choices.findIndex((choice) => {
    if (choice.key === GOLD_REWARD_KEY) return false;
    const item = ItemBuilder.buildItem(npc.world.dice, { key: choice.key, slots: choice.slots });
    return !!item && isWorthKeeping(npc, item as Gear);
  });
  if (useful >= 0) return useful;
  return Math.max(
    0,
    reward.choices.findIndex((choice) => choice.key === GOLD_REWARD_KEY),
  );
}

/**
 * Picks a waiting reward once a moment is up, the star over its head until then. It stands still
 * for it unless a fight comes: then it keeps fighting and picks as it goes. True while it stands
 * still for it.
 */
export function isBusyClaimingReward(npc: Npc, decision: Pick<NpcDecision, "lockedPlayerId">) {
  const reward = npc.levelRewards?.[0];
  if (!reward) return false;
  npc.rewardAt ??= npc.world.now() + errandPause("claimReward", npc.rng);
  if (npc.world.now() < npc.rewardAt) {
    narrateErrand(npc, "claimReward");
    return !decision.lockedPlayerId;
  }
  npc.rewardAt = undefined;
  hushNarration(npc);
  const { error } = claimReward(npc.world, npc, reward.level, pickChoice(npc, reward));
  /* No room in its bag: it lets this one go rather than stand there for good */
  if (error) npc.levelRewards = npc.levelRewards.filter((r) => r !== reward);
  /* Now and then it fancies another way to fight, so a dual-wielder may take up a bow */
  if (npc.rng() < STYLE_CHANGE_CHANCE) {
    npc.handStyle = rollHandStyle(npc.rng(), npc.charClass);
  }
  if (!error) equipSoon(npc);
  return false;
}
