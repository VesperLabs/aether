import {
  Box,
  Flex,
  GLASS_WASH_LAYER,
  KeyboardKey,
  Menu,
  MenuAbilities,
  MenuBag,
  MenuEquipment,
  MenuInventory,
  MenuStats,
} from "@/ui";
import { HUD_SLOT_EVENTS } from "@/client/hud/inventory/slot";
import { LOOT_TARGET_ID } from "@/client/hud/inventory/flying-loot";
import { AbilityButtons } from "@/client/hud/abilities/ability-buttons";
import { AbilityKeyBadge } from "@/client/hud/abilities/ability-key-badge";
import { ChatButton } from "@/client/hud/chat/chat-button";
import { MenuKeeper } from "@/client/hud/shop/menu-keeper";
import { PetsRow } from "@/client/hud/pets/pets-row";
import { MenuQuests } from "@/client/hud/quests/menu-quests";
import { countQuestsToTurnIn } from "@/client/hud/quests/quest-badges";
import { MessageBox } from "@/client/hud/chat/message-box";
import { useAppContext, type DropItem } from "@/client/hud/app/context";
import { MenuButton } from "./menu-button";
import { useScrollToOpened } from "./use-scroll-to-opened";
import { useOpenOrder } from "./use-open-order";
import { OVERHANG_VAR, useOverhangPadding } from "./use-overhang-padding";
import { SkillButtons } from "@/client/hud/abilities/skill-buttons";
import { useNextAttack } from "@/client/hud/abilities/use-next-attack";
import { useBindings } from "@/client/hud/settings/use-key-bindings";
import { keyFor } from "@/client/input/key-bindings";
import { setMenusOpen } from "@/client/input/last-device";
import { PAD_SCOPE_ATTR, PAD_SKIP_ATTR, setMenuMode } from "@/client/input/pad-nav";
import { useEffect } from "react";

/* Stable, so the memoized abilities menu doesn't re-render for it */
const abilityBadge = (slotKey: string) => <AbilityKeyBadge slotKey={slotKey} />;

/** The side menus, in the order `useOpenOrder` tracks them. */
const MENU_KEYS = [
  "keeper",
  "abilities",
  "equipment",
  "bag",
  "inventory",
  "quests",
  "stats",
] as const;

export const MenuBar = () => {
  /* Re-renders the keys when they are rebound */
  useBindings();
  const {
    homeModal,
    setHomeModal,
    tabEquipment,
    setTabEquipment,
    tabInventory,
    setTabInventory,
    tabChat,
    setTabKeeper,
    setTabChat,
    tabKeeper,
    keeperTab,
    setKeeperTab,
    dropItem,
    setDropItem,
    tabProfile,
    setTabProfile,
    tabStats,
    setTabStats,
    bottomOffset,
    tabQuests,
    setTabQuests,
    setTabSocial,
    tabSettings,
    setTabSettings,
    tabSocial,
    partyInvites,
    hero,
    tabAbilities,
    setTabAbilities,
    zoom,
    bagState,
    cooldowns,
    toggleBagState,
    sign,
    error,
  } = useAppContext();
  /* A dual-wielder's stats are the hand that swings next */
  const { hand: nextHand } = useNextAttack(hero);
  /* Only chat types into the bar, so only chat lifts it above the keyboard; other inputs (renaming) sit in modals */
  const keyboardOffset = tabChat ? bottomOffset : 0;
  const stackRef = useScrollToOpened<HTMLDivElement>();
  useOverhangPadding(stackRef);
  const orderOf = useOpenOrder({
    keeper: !!tabKeeper,
    abilities: tabAbilities,
    equipment: tabEquipment,
    bag: bagState.length > 0,
    inventory: tabInventory,
    quests: tabQuests,
    stats: tabStats,
  });

  /* Menus stack in the order they opened, except open bags, which sit right after the inventory */
  const shownOrder = (key: (typeof MENU_KEYS)[number]) =>
    key === "bag" && tabInventory ? orderOf("inventory") * 2 + 1 : orderOf(key) * 2;

  /* What Escape does to each menu, the newest open one first */
  const closeMenu: Record<(typeof MENU_KEYS)[number], () => void> = {
    keeper: () => {
      /* Out of an NPC's shop or quests, back to talking, before leaving them */
      if (keeperTab !== "greet") return setKeeperTab("greet");
      setTabKeeper(false);
      /* Nothing open under it: back to play, not to the menu bar */
      if (!menuBarOpen) setMenuMode(false);
    },
    abilities: () => setTabAbilities(false),
    equipment: () => setTabEquipment(false),
    bag: () => toggleBagState(bagState[bagState.length - 1]),
    inventory: () => setTabInventory(false),
    quests: () => setTabQuests(false),
    stats: () => setTabStats(false),
  };

  /* A controller's B closes these, as Esc does, instead of dodging */
  /* Menus other than the NPC's, which talking opens rather than the menu bar */
  const menuBarOpen =
    tabAbilities ||
    tabEquipment ||
    bagState.length > 0 ||
    tabInventory ||
    tabQuests ||
    tabStats ||
    !!dropItem ||
    !!homeModal;
  const anyMenuOpen = tabChat || !!tabKeeper || menuBarOpen;
  useEffect(() => setMenusOpen(anyMenuOpen), [anyMenuOpen]);

  const escCacheKey = JSON.stringify([
    tabChat,
    dropItem,
    tabEquipment,
    tabInventory,
    tabKeeper,
    keeperTab,
    tabProfile,
    tabStats,
    tabQuests,
    tabAbilities,
    tabSettings,
    tabSocial,
    sign,
    error,
    ...bagState,
  ]);

  return (
    <Box
      /* Menu mode keeps the controller's highlight in here */
      {...{ [PAD_SCOPE_ATTR]: true }}
      sx={{
        pointerEvents: "none",
        boxSizing: "border-box",
        position: "fixed",
        bottom: keyboardOffset,
        left: 0,
        zIndex: "menus",
        width: `calc(100% / ${zoom})`,
        transform: `scale(${zoom})`,
        transformOrigin: "bottom left",
        display: "flex",
        flexDirection: "column",
        maxHeight: `calc((100dvh - ${keyboardOffset}px) / ${zoom})`,
      }}
    >
      {/* One frost behind the menus, so their edges don't each frost on their own. Its tint and
      the menus' own make the dark glass the action buttons match. It starts below the room left
      for a portrait sticking out above the menus. */}
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          top: `var(${OVERHANG_VAR}, 0px)`,
          zIndex: -1,
          bg: "shadow.30",
          backgroundImage: GLASS_WASH_LAYER,
        }}
      />
      {/* Sits above the menus without taking their height, so menus can fill the screen. On the
      menu's top, not the room left for a portrait, which rises past these instead. */}
      {/* Chat and the action buttons: the controller has its own buttons for these */}
      <Flex
        {...{ [PAD_SKIP_ATTR]: true }}
        sx={{
          alignItems: "end",
          position: "absolute",
          bottom: `calc(100% - var(${OVERHANG_VAR}, 0px))`,
          left: 0,
          right: 0,
          /* Over the portrait's room in the menus below, which would take their clicks */
          zIndex: 1,
        }}
      >
        <MessageBox />
        <Flex sx={{ flexDirection: "column" }}>
          <AbilityButtons hero={hero} cooldowns={cooldowns} />
          <SkillButtons cooldowns={cooldowns} />
        </Flex>
      </Flex>
      {/* Open menus scroll on their own when they outgrow the screen; the buttons stay put */}
      <Box
        ref={stackRef}
        sx={{
          /* iOS only scrolls a box that takes touches itself, so this can't be "none" */
          pointerEvents: "all",
          /* Swipes scroll the stack; no pinch or double-tap zooming the page */
          touchAction: "pan-y",
          /* Buttons in menus must let a swipe through too; they ignore a slid finger (Button) */
          "& button": { touchAction: "pan-y" },
          flex: "0 1 auto",
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          overflowY: "auto",
          overflowX: "hidden",
          /* No rubber-band bounce at the ends, and no scrolling the page behind */
          overscrollBehavior: "none",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        }}
      >
        <Box sx={{ pointerEvents: "all", order: shownOrder("keeper") }}>
          {tabKeeper && <MenuKeeper />}
        </Box>
        <Box sx={{ pointerEvents: "all", order: shownOrder("abilities") }}>
          <MenuAbilities
            /* The pets you caught sit above your spells */
            top={<PetsRow />}
            slotBadge={abilityBadge}
            player={hero}
            events={HUD_SLOT_EVENTS}
            isOpen={tabAbilities}
            setIsOpen={setTabAbilities}
          />
        </Box>
        <Box sx={{ pointerEvents: "all", order: shownOrder("equipment") }}>
          <MenuEquipment
            player={hero}
            events={HUD_SLOT_EVENTS}
            isOpen={tabEquipment}
            setIsOpen={setTabEquipment}
          />
        </Box>
        <Box sx={{ pointerEvents: "all", order: shownOrder("bag") }}>
          <MenuBag
            player={hero}
            events={HUD_SLOT_EVENTS}
            bagState={bagState}
            toggleBagState={toggleBagState}
          />
        </Box>
        <Box sx={{ pointerEvents: "all", order: shownOrder("inventory") }}>
          <MenuInventory
            player={hero}
            events={HUD_SLOT_EVENTS}
            isOpen={tabInventory}
            setIsOpen={setTabInventory}
            onGoldClick={() =>
              setDropItem({
                amount: hero?.gold ?? 0,
                location: "gold",
                action: "DROP_GOLD",
              } as DropItem)
            }
          />
        </Box>
        <Box sx={{ pointerEvents: "all", order: shownOrder("quests") }}>
          <MenuQuests player={hero} isOpen={tabQuests} setIsOpen={setTabQuests} />
        </Box>
        <Box sx={{ pointerEvents: "all", order: shownOrder("stats") }}>
          <MenuStats player={hero} nextHand={nextHand} isOpen={tabStats} setIsOpen={setTabStats} />
        </Box>
      </Box>
      {/* Over the chat log and buttons above (zIndex 1), so the chat's `/` command list opens over them */}
      <Box sx={{ pointerEvents: "all", flexShrink: 0, position: "relative", zIndex: 2 }}>
        <Menu
          /* The buttons that open the panels, not a panel itself (`pad-panels`) */
          data-pad-panel={undefined}
          sx={{
            gap: 1,
            alignItems: "center",
            pointerEvents: "none",
            flexDirection: "row",
            flexWrap: "nowrap",
            "& > button": {
              flexShrink: 1,
            },
          }}
        >
          <Box sx={{ flex: tabChat ? "unset" : 1 }} />
          <ChatButton />
          {!tabChat && (
            <>
              <MenuButton
                keyboardKey={keyFor("settings")}
                springOpen
                iconName="pen"
                isActive={tabSettings}
                onClick={() => setTabSettings((prev) => !prev)}
              />
              <MenuButton
                keyboardKey={keyFor("social")}
                springOpen
                iconName="social"
                isActive={tabSocial}
                badge={partyInvites.length}
                onClick={() => setTabSocial((prev) => !prev)}
              />
              <MenuButton
                keyboardKey={keyFor("quests")}
                springOpen
                iconName="quests"
                isActive={tabQuests}
                badge={countQuestsToTurnIn(hero?.quests)}
                onClick={() => setTabQuests((prev) => !prev)}
              />
              <MenuButton
                keyboardKey={keyFor("stats")}
                springOpen
                iconName="stats"
                isActive={tabStats}
                onClick={() => setTabStats((prev) => !prev)}
              />
              <MenuButton
                keyboardKey={keyFor("profile")}
                springOpen
                iconName="mirror"
                isActive={tabProfile}
                onClick={() => setTabProfile((prev) => !prev)}
              />
              <MenuButton
                keyboardKey={keyFor("abilities")}
                springOpen
                iconName="book"
                isActive={tabAbilities}
                onClick={() => setTabAbilities((prev) => !prev)}
              />
              <MenuButton
                keyboardKey={keyFor("equipment")}
                springOpen
                iconName="helmet"
                isActive={tabEquipment}
                onClick={() => {
                  setTabEquipment((prev) => !prev);
                }}
              />
              <MenuButton
                id={LOOT_TARGET_ID}
                keyboardKey={keyFor("inventory")}
                springOpen
                iconName="bag"
                isActive={tabInventory}
                onClick={() => setTabInventory((prev) => !prev)}
              />
            </>
          )}
          <KeyboardKey
            key={escCacheKey}
            name={"ESCAPE"}
            hidden={true}
            onKeyUp={() => {
              /* These modals close themselves on Escape; leave the menus under them alone */
              if (tabSettings || tabSocial || sign || error) return;
              if (tabChat) return setTabChat(false);
              if (dropItem) return setDropItem(null);
              if (homeModal) return setHomeModal(null);
              if (tabProfile) return setTabProfile(false);
              /* The rest close newest first */
              const newest = MENU_KEYS.filter((key) => orderOf(key) > 0).sort(
                (a, b) => orderOf(b) - orderOf(a),
              )[0];
              if (newest) closeMenu[newest]();
            }}
          />
        </Menu>
      </Box>
    </Box>
  );
};
