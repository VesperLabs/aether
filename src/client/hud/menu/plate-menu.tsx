import { useRef, useState, type ReactNode } from "react";
import { DropdownList, Flex, Icon, type DropdownOption } from "@/ui";
import { useAppContext } from "@/client/hud/app/context";
import { getPlayerAction, type SocialPlayer } from "@/client/hud/social/player-row";
import { findInRoom, inspectPlayer } from "./inspect-gear";

/** Tapping a plate targets its character, as clicking it in the world does. */
const target = (id: string) =>
  window.dispatchEvent(new CustomEvent("HERO_TARGET_NPC", { detail: id }));
const untarget = () => window.dispatchEvent(new CustomEvent("HERO_UNTARGET"));

const icon = (name: string) => (
  <Icon size={32} icon={`./assets/icons/${name}.png`} sx={{ m: "-4px 0 -4px -6px" }} />
);

/**
 * Any plate, tappable to target its character. A small plate only selects: tapping it again lets
 * the target go. A big one (yours, the target's frame) opens a list on a second tap or a right
 * click, as a dropdown's: let it go, see another player's gear, invite them or (the leader) kick
 * them, or leave the party from your own.
 */
export const TargetablePlate = ({
  id,
  isSelected,
  other,
  isDisabled = false,
  hasMenu = false,
  children,
}: {
  id: string;
  isSelected: boolean;
  /** Another player: the list offers their gear, and an invite when they're not in the party. */
  other?: SocialPlayer;
  isDisabled?: boolean;
  /** A big plate's: tapping it again, or a right click, opens the list. */
  hasMenu?: boolean;
  children: ReactNode;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const isMenuShown = isOpen && isSelected;

  return (
    <Flex
      ref={ref}
      onClick={() => {
        if (isDisabled) return;
        if (!isSelected) {
          setIsOpen(false);
          return target(id);
        }
        if (!hasMenu) return untarget();
        setIsOpen(!isMenuShown);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        if (isDisabled) return;
        if (!isSelected) target(id);
        if (hasMenu) setIsOpen(true);
      }}
      sx={{ pointerEvents: "all", cursor: isDisabled ? "default" : "pointer", minWidth: 0 }}
    >
      {children}
      {isMenuShown && (
        <PlateMenu anchor={ref} id={id} other={other} onClose={() => setIsOpen(false)} />
      )}
    </Flex>
  );
};

const PlateMenu = ({
  anchor,
  id,
  other: given,
  onClose,
}: {
  anchor: React.RefObject<HTMLDivElement | null>;
  id: string;
  other?: SocialPlayer;
  onClose: () => void;
}) => {
  const context = useAppContext();
  /* Any plate of a player or an adventurer finds them, whichever list they're in */
  const found = given ?? findInRoom(context, id);
  const heroId = context.hero?.id;
  const isSelf = id === heroId || id === context.hero?.socketId;
  const other = isSelf || found?.id === heroId ? undefined : found;
  const members: { id?: string; isLeader?: boolean }[] = context.party?.members ?? [];
  const isInParty = members.some((m) => m?.id === (other?.id ?? id));
  const amLeader = members.some((m) => m?.id === heroId && m?.isLeader);
  const socket = context.socket;
  const invite = other && !isInParty ? getPlayerAction(other, context) : undefined;

  const actions: (DropdownOption & { run: () => void })[] = [
    { value: "untarget", label: "Untarget", icon: icon("untarget"), run: untarget },
    ...(other?.id
      ? [
          {
            value: "inspect",
            label: "Inspect",
            icon: icon("helmet"),
            run: () => inspectPlayer(String(other.id)),
          },
        ]
      : []),
    ...(invite?.run
      ? [
          {
            value: "invite",
            label: invite.label,
            icon: icon("social"),
            run: invite.run,
          },
        ]
      : []),
    /* The leader can remove anyone else in the party, players and adventurers alike */
    ...(!isSelf && amLeader && isInParty
      ? [
          {
            value: "kick",
            label: "Kick",
            icon: icon("social"),
            run: () => socket.emit("partyKick", String(other?.id ?? id)),
          },
        ]
      : []),
    ...(isSelf && members.length > 0
      ? [
          {
            value: "leave",
            label: "Leave Party",
            icon: icon("social"),
            run: () => socket.emit("partyLeave", heroId),
          },
        ]
      : []),
  ];
  return (
    <DropdownList
      anchorRef={anchor}
      label="target"
      value=""
      options={actions}
      onChange={(value) => actions.find((action) => action.value === value)?.run()}
      onClose={onClose}
      isFitted
    />
  );
};
