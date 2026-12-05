import { useState } from "react";
import type { ServerToClientEvents } from "@/network";
import type { HudCharacter } from "./context";

/**
 * Characters the room sync never shows: party members in other rooms (`partyMembers`) and everyone
 * online (`onlinePlayers`, asked for by the social window). `reset` forgets both on disconnect.
 */
export function useAwayParty() {
  const [awayMembers, setAwayMembers] = useState<Array<HudCharacter>>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<Array<HudCharacter>>([]);
  const partyMembers: ServerToClientEvents["partyMembers"] = (members) =>
    setAwayMembers(members as HudCharacter[]);
  const online: ServerToClientEvents["onlinePlayers"] = (players) =>
    setOnlinePlayers(players as HudCharacter[]);
  const reset = () => {
    setAwayMembers([]);
    setOnlinePlayers([]);
  };
  return {
    awayMembers,
    onlinePlayers,
    handlers: { partyMembers, onlinePlayers: online },
    reset,
  };
}
