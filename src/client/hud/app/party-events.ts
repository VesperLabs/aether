import type { Dispatch, SetStateAction } from "react";
import { localName } from "@/client/net/device-settings";
import { DEFAULT_USER_SETTINGS } from "@/rules/world";
import type { ChatMessage, PartyMessage } from "@/network";
import type { SocketHandlers } from "./app-events";
import type { PartyInvite } from "./context";

interface PartyDeps {
  partyInvites: PartyInvite[];
  addMessage: (payload: ChatMessage) => void;
  setPartyInvites: Dispatch<SetStateAction<PartyInvite[]>>;
  setParty: Dispatch<SetStateAction<PartyMessage | null | undefined>>;
  setUserSettings: Dispatch<SetStateAction<UserSettings>>;
}

/** Socket handlers for party invites and updates, and for the settings the server pushes. */
export function createPartyHandlers({
  partyInvites,
  addMessage,
  setPartyInvites,
  setParty,
  setUserSettings,
}: PartyDeps) {
  const onPartyInvite: SocketHandlers["partyInvite"] = (inviteData) => {
    // Check if the party invite already exists
    const existingInvite = partyInvites.find((invite) => invite.partyId === inviteData.partyId);
    // Party invite already exists, do not add it again
    if (existingInvite) return;
    addMessage({
      type: "party",
      message: `${inviteData?.inviter?.profile?.userName} has invited you to their party.`,
    });
    // Party invite doesn't exist, add it to the list
    setPartyInvites((prevInvites) => [...prevInvites, inviteData as PartyInvite]);
  };

  const onPartyUpdate: SocketHandlers["partyUpdate"] = ({ message, party }) => {
    // remove the invite
    setPartyInvites([]);
    setParty(party);
    if (message) {
      addMessage({ type: "party", message });
    }
  };

  const onUpdateUserSetting: SocketHandlers["updateUserSetting"] = ({ name: saved, value }) => {
    /* The other kind of device's copy of a split setting isn't this one's */
    const name = localName(saved);
    if (!name) return;
    setUserSettings((prev) => ({
      ...DEFAULT_USER_SETTINGS,
      ...prev,
      [name]: value,
    }));
  };

  return { onPartyInvite, onPartyUpdate, onUpdateUserSetting };
}
