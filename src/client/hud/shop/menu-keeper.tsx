import { useEffect } from "react";
import { focusNavOn } from "@/client/input/pad-nav";
import { getLastDevice } from "@/client/input/last-device";
import { useAppContext, type KeeperTab } from "@/client/hud/app/context";
import { BigPortrait } from "@/client/hud/status/big-portrait";
import { Slot } from "@/client/hud/inventory/slot";
import { Quest } from "@/client/hud/quests/quest";
import { countKeeperQuestsToAct } from "@/client/hud/quests/quest-badges";
import { MenuButton } from "@/client/hud/menu/menu-button";
import { SpellcraftPanel } from "./spellcraft-panel";
import { ForgePanel } from "./forge-panel";
import { SmeltPanel } from "./smelt-panel";
import { JewelPanel } from "./jewel-panel";
import { RestockTimer } from "./restock-timer";
import {
  Flex,
  Text,
  MENU_MAX_WIDTH,
  Menu,
  MenuHeader,
  SELL_DROP_ATTR,
  Typewriter,
  GILDED_TOP_LEFT_CORNER,
} from "@/ui";

const KEEPER_CHAT_ID = "keeper-chat";

/** Each tab's icon: on its button, and in the header while it is open. */
const TAB_ICONS: Record<KeeperTab, string> = {
  greet: "chat",
  shop: "gold",
  quests: "quests",
  spellcraft: "book",
  forge: "axe",
  smelt: "ingot",
  ring: "ring1",
  amulet: "amulet",
  home: "pen",
};

export const MenuKeeper = () => {
  const { hero, keeper, tabKeeper, setTabKeeper, setHomeModal, keeperTab: tab } = useAppContext();
  const { setKeeperTab: setTab } = useAppContext();
  const { dialogues, shop, quests, home, spellcraft, forge, smelt, jewelcraft, restockAt } =
    keeper?.services ?? {};

  const hasQuests = (quests?.length as number) > 0;
  const hasShop = (shop?.length as number) > 0;
  const hasGreet = (dialogues?.greet?.length as number) > 0;
  const hasHome = !!home;
  const hasSpellcraft = !!spellcraft;
  const hasForge = !!forge;
  const hasSmelt = !!smelt;
  const hasJewelcraft = !!jewelcraft;

  const tabShop = tab === "shop";
  const tabQuests = tab === "quests";
  const tabGreet = tab === "greet";
  const tabHome = tab === "home";
  const tabSpellcraft = tab === "spellcraft";
  const tabForge = tab === "forge";
  const tabSmelt = tab === "smelt";

  /* Talking to them with a controller: the highlight starts on the chat button. Backing out of
   * a tab doesn't come here: it goes back to that tab's button */
  useEffect(() => {
    if (!tabKeeper || getLastDevice() !== "gamepad") return;
    const chat = document.getElementById(KEEPER_CHAT_ID);
    if (chat) focusNavOn(chat);
  }, [tabKeeper, keeper]);

  const keeperButtons = (hasQuests ||
    hasShop ||
    hasSpellcraft ||
    hasForge ||
    hasSmelt ||
    hasJewelcraft) && (
    <Flex
      sx={{
        gap: 2,
        mt: 2,
        flexWrap: "wrap",
        justifyContent: "end",
      }}
    >
      {hasGreet &&
        (hasShop || hasQuests || hasSpellcraft || hasForge || hasSmelt || hasJewelcraft) && (
          <MenuButton
            keyboardKey="G"
            springOpen
            iconName={TAB_ICONS.greet}
            id={KEEPER_CHAT_ID}
            isActive={tabGreet}
            onClick={() => setTab("greet")}
          />
        )}
      {hasShop && (
        <MenuButton
          keyboardKey="B"
          springOpen
          iconName={TAB_ICONS.shop}
          isActive={tabShop}
          onClick={() => setTab("shop")}
        />
      )}
      {hasQuests && (
        <MenuButton
          keyboardKey="U"
          springOpen
          iconName={TAB_ICONS.quests}
          onClick={() => setTab("quests")}
          isActive={tabQuests}
          badge={countKeeperQuestsToAct(quests, hero?.quests)}
        />
      )}
      {hasSpellcraft && (
        <MenuButton
          keyboardKey="C"
          springOpen
          iconName={TAB_ICONS.spellcraft}
          isActive={tabSpellcraft}
          onClick={() => setTab("spellcraft")}
        />
      )}
      {hasForge && (
        <MenuButton
          keyboardKey="F"
          springOpen
          iconName={TAB_ICONS.forge}
          isActive={tabForge}
          onClick={() => setTab("forge")}
        />
      )}
      {hasSmelt && (
        <MenuButton
          keyboardKey="M"
          springOpen
          iconName={TAB_ICONS.smelt}
          isActive={tabSmelt}
          onClick={() => setTab("smelt")}
        />
      )}
      {hasJewelcraft &&
        (["ring", "amulet"] as const).map((kind) => (
          <MenuButton
            key={kind}
            keyboardKey={kind === "ring" ? "R" : "N"}
            springOpen
            iconName={TAB_ICONS[kind]}
            isActive={tab === kind}
            onClick={() => setTab(kind)}
          />
        ))}
      {hasHome && (
        <MenuButton
          keyboardKey="H"
          iconName={TAB_ICONS.home}
          onClick={() => {
            setTab("home");
            setHomeModal(keeper ?? null);
          }}
          isActive={tabHome}
        />
      )}
    </Flex>
  );

  return (
    <Menu className="menu-keeper" {...(tabShop && { [SELL_DROP_ATTR]: "" })}>
      <MenuHeader icon={`./assets/icons/${TAB_ICONS[tab]}.png`} onClick={() => setTabKeeper(false)}>
        Npc: {capitalize(tab)}
      </MenuHeader>
      <Flex sx={{ flexDirection: "column", gap: 2, alignItems: "flex-end" }}>
        <Flex sx={{ gap: 2, justifyContent: "end" }}>
          <BigPortrait
            key={keeper?.id}
            player={keeper}
            filteredSlots={["hands"]}
            walking
            rise
            sx={{ ml: 4 }}
          />
          <Flex
            sx={{
              gap: 1,
              flexDirection: "column",
              flex: 1,
              minWidth: 200,
              maxWidth: MENU_MAX_WIDTH / 2,
            }}
          >
            <Flex
              sx={{
                ...GILDED_TOP_LEFT_CORNER,
                bg: "shadow.30",
                flexDirection: "column",
                p: 2,
                gap: 3,
                borderRadius: 6,
                flex: 1,
              }}
            >
              <Text sx={{ lineHeight: 1.5 }}>
                <Text as="span" sx={{ fontWeight: "bold", color: "success" }}>
                  {keeper?.profile?.userName}:{" "}
                </Text>
                <Typewriter html={dialogues?.[tab as keyof typeof dialogues] ?? ""} />
              </Text>
              {tabKeeper && keeperButtons}
            </Flex>
          </Flex>
        </Flex>
        {/* The restock clock leads, so the shelves keep to the menu's right edge */}
        <Flex sx={{ gap: 2, alignItems: "center", display: tabShop ? "flex" : "none" }}>
          {restockAt !== undefined && <RestockTimer restockAt={restockAt} />}
          <Flex
            /* A panel of its own: its tab button takes the highlight into it */
            data-pad-panel=""
            sx={{ gap: 2, flexWrap: "wrap", justifyContent: "end" }}
          >
            {shop?.map(({ item, stock }, idx) => {
              return (
                <Slot
                  key={idx}
                  location="shop"
                  slotKey={`${idx}`}
                  icon="./assets/icons/chest.png"
                  item={item}
                  stock={item?.type === "stackable" ? stock : undefined}
                  player={hero}
                />
              );
            })}
          </Flex>
        </Flex>
        <Flex
          /* A panel of its own: its tab button takes the highlight into it */
          data-pad-panel=""
          sx={{
            gap: 2,
            flexWrap: "wrap",
            display: tabQuests ? "flex" : "none",
            justifySelf: "start",
            justifyContent: "end",
          }}
        >
          {quests?.map((quest, idx) => {
            return <Quest key={idx} quest={quest} parent="keeper" />;
          })}
        </Flex>
        {tabKeeper && tabSpellcraft && <SpellcraftPanel />}
        {tabKeeper && tabForge && <ForgePanel />}
        {tabKeeper && tabSmelt && <SmeltPanel />}
        {tabKeeper && (tab === "ring" || tab === "amulet") && <JewelPanel kind={tab} />}
      </Flex>
    </Menu>
  );
};

function capitalize(str: string) {
  if (str.length == 0) return str;
  return str[0].toUpperCase() + str.substr(1);
}
