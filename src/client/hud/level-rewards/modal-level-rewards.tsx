import { useEffect, useMemo, useState } from "react";
import { ItemBuilder, PREVIEW_DICE, itemLinkName, type BuiltItem } from "@/content";
import { GOLD_REWARD_KEY, REROLL_ITEM_KEY, type LevelReward } from "@/rules/level-rewards";
import {
  Flex,
  ItemSlot,
  KeyboardButton,
  Modal,
  OverflowTabs,
  RewardBox,
  Text,
  isMobile,
} from "@/ui";
import { PAD_STOP_ATTR } from "@/client/input/pad-nav";
import { useAppContext } from "@/client/hud/app/context";
import { countByKey } from "@/rules/inventory";

/** The items a reward offers, built to show (their ids are only for the preview). */
const useChoiceItems = (reward?: LevelReward) =>
  useMemo(
    () =>
      (reward?.choices ?? []).map(
        ({ key, slots, amount }) =>
          ItemBuilder.buildItem(PREVIEW_DICE, { key, slots }, amount ?? 1) as BuiltItem | null,
      ),
    [reward],
  );

const choiceName = (reward: LevelReward, items: (BuiltItem | null)[], index: number) => {
  const item = items[index];
  const amount = reward.choices[index]?.amount ?? 1;
  if (reward.choices[index]?.key === GOLD_REWARD_KEY) return `${amount} Gold`;
  return `${item ? itemLinkName(item) : reward.choices[index]?.key}${amount > 1 ? ` x${amount}` : ""}`;
};

/**
 * One choice's slot. It has no slot key, so a controller's A presses it (selecting the choice)
 * instead of picking the item up; a tap or the highlight still opens its tooltip. The chosen one
 * glows with the crafting burst behind its item.
 */
const ChoiceSlot = ({
  item,
  id,
  chosen,
}: {
  item: BuiltItem | null;
  id: string;
  chosen?: boolean;
}) => {
  const { hero } = useAppContext();
  return (
    <ItemSlot
      location={`level-reward-${id}`}
      item={item}
      player={hero}
      beckons={chosen}
      {...{ [PAD_STOP_ATTR]: true }}
    />
  );
};

/**
 * A tab for each level reward waiting, oldest first. A choice is selected with a click, tap or
 * A, then taken after a confirm; the tab goes, and with none left the modal closes.
 */
export const ModalLevelRewards = ({ onClose }: { onClose: () => void }) => {
  const { hero, socket, zoom, bottomOffset } = useAppContext();
  const rewards = [...(hero?.levelRewards ?? [])].sort((a, b) => a.level - b.level);
  const [picked, setPicked] = useState<number>();
  const [selected, setSelected] = useState<number>();
  const [confirming, setConfirming] = useState(false);
  const reward = rewards.find((r) => r.level === picked) ?? rewards[0];
  const items = useChoiceItems(reward);
  /* A new tab (or the last one taken) starts with nothing selected */
  useEffect(() => {
    setSelected(undefined);
    setConfirming(false);
  }, [reward?.level, reward?.choices]);
  /* The last one taken: nothing left to show */
  useEffect(() => {
    if (!reward) onClose();
  }, [reward, onClose]);
  if (!reward) return null;
  const take = () => {
    if (selected === undefined) return;
    socket.emit("claimLevelReward", { level: reward.level, index: selected });
    setConfirming(false);
  };
  const modalZoom = isMobile ? 1 : zoom;
  const rerolls = hero ? countByKey(hero, REROLL_ITEM_KEY) : 0;

  if (confirming && selected !== undefined) {
    return (
      <>
        <Modal.Overlay sx={{ backgroundColor: "shadow.50" }} onClick={() => setConfirming(false)} />
        <Modal zoom={modalZoom} bottomOffset={bottomOffset}>
          <Modal.Header icon="./assets/icons/star.png">Take this reward?</Modal.Header>
          <Modal.Body sx={{ gap: 2, alignItems: "center", minWidth: 240 }}>
            <ChoiceSlot item={items[selected]} id={`confirm-${reward.level}-${selected}`} />
            <Text sx={{ textAlign: "center" }}>{choiceName(reward, items, selected)}</Text>
            <Text sx={{ textAlign: "center", fontSize: 0, opacity: 0.7 }}>
              The other choices are lost.
            </Text>
          </Modal.Body>
          <Modal.Footer>
            <KeyboardButton
              sx={{ flex: 1 }}
              onClick={() => setConfirming(false)}
              keyboardKey="ESCAPE"
            >
              Back
            </KeyboardButton>
            <KeyboardButton sx={{ flex: 1 }} onClick={take} keyboardKey="ENTER">
              Take
            </KeyboardButton>
          </Modal.Footer>
        </Modal>
      </>
    );
  }

  return (
    <>
      <Modal.Overlay sx={{ backgroundColor: "shadow.50" }} onClick={onClose} />
      <Modal zoom={modalZoom} bottomOffset={bottomOffset}>
        <Flex sx={{ flexDirection: "column" }}>
          <OverflowTabs
            label="level rewards"
            tabs={rewards.map(({ level }) => ({ value: String(level), label: String(level) }))}
            value={String(reward.level)}
            onChange={(level) => setPicked(Number(level))}
          />
          <Modal.Body
            sx={{
              flexDirection: "row",
              gap: 3,
              justifyContent: "center",
              borderRadius: Modal.tabPanelRadius(reward === rewards[0]),
            }}
          >
            {reward.choices.map((_, index) => (
              <Flex
                key={`${reward.level}-${index}`}
                onClick={() => setSelected(index)}
                sx={{ cursor: "pointer" }}
              >
                {reward.choices[index]?.key === GOLD_REWARD_KEY ? (
                  <RewardBox
                    icon="./assets/icons/gold.png"
                    amount={reward.choices[index]?.amount ?? 0}
                    rarity="unique"
                    beckons={selected === index}
                  />
                ) : (
                  <ChoiceSlot
                    item={items[index]}
                    id={`${reward.level}-${index}`}
                    chosen={selected === index}
                  />
                )}
              </Flex>
            ))}
          </Modal.Body>
        </Flex>
        <Modal.Footer>
          <KeyboardButton sx={{ flex: 1 }} onClick={onClose} keyboardKey="ESCAPE">
            Later
          </KeyboardButton>
          <KeyboardButton
            sx={{ flex: 1 }}
            onClick={() => socket.emit("rerollLevelReward", { level: reward.level })}
            keyboardKey="R"
            disabled={rerolls < 1}
          >
            Reroll ({rerolls})
          </KeyboardButton>
          <KeyboardButton
            sx={{ flex: 1 }}
            onClick={() => setConfirming(true)}
            keyboardKey="ENTER"
            disabled={selected === undefined}
          >
            Take
          </KeyboardButton>
        </Modal.Footer>
      </Modal>
    </>
  );
};
