import type { Quest } from "@/content";
import type { PlayerQuestStatus } from "@/rules/quests";
import type { ComponentProps } from "react";
import { ItemSlot, RewardBox } from "@/ui/item";
import { Flex, Text, TextDivider } from "@/ui/kit";
import { questDescription, questGiver } from "./quest-text";

/** What a quest tooltip shows: its name and giver, what to do, and the rewards. */
export const QuestDetails = ({
  quest,
  playerQuest,
  player,
}: {
  quest: Quest;
  playerQuest?: PlayerQuestStatus;
  /** Whose requirements the reward items are coloured against. */
  player?: ComponentProps<typeof ItemSlot>["player"];
}) => {
  const { rewards } = quest ?? {};
  const done = playerQuest?.isCompleted || playerQuest?.isReady;
  return (
    <Flex
      sx={{
        maxWidth: 200,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        "& strong": { fontStyle: "normal", color: done ? "success" : "warning" },
      }}
    >
      <Text sx={{ fontWeight: "bold" }}>
        {playerQuest?.isCompleted && "🏆 "}
        {quest?.name}
        <Text sx={{ color: "gray.500" }}> ({questGiver(quest?.id)?.profile?.userName})</Text>
      </Text>
      <TextDivider />
      <Text dangerouslySetInnerHTML={{ __html: questDescription(quest, playerQuest) ?? "" }} />
      <TextDivider>Quest Rewards</TextDivider>
      <Flex sx={{ gap: 2 }}>
        {rewards?.items?.map((reward, idx) => (
          /* Its own location, so its tooltip's id is unique even when items share an id. */
          <ItemSlot
            player={player}
            item={reward}
            key={idx}
            location={`quest-${quest?.id}-${idx}`}
            disabled
          />
        ))}
        {(rewards?.gold as number) > 0 && (
          <RewardBox
            icon="./assets/icons/gold.png"
            amount={rewards?.gold as number}
            rarity="unique"
          />
        )}
        {(rewards?.exp as number) > 0 && (
          <RewardBox
            icon="./assets/icons/exp.png"
            amount={rewards?.exp as number}
            rarity="legendary"
            size="100%"
          />
        )}
      </Flex>
    </Flex>
  );
};
