import { describe, expect, it } from "vitest";
import {
  acceptPartyInvite,
  createPartyState,
  getParty,
  inviteToParty,
  kickFromParty,
  type PartyPlayer,
  type PartyState,
} from "./index";

const player = (id: string, extra: Partial<PartyPlayer> = {}): PartyPlayer => ({
  id,
  userName: id.toUpperCase(),
  partyId: null,
  roomName: "town",
  ...extra,
});

/** A party "p1" led by a, with b and c as members. */
function threeMemberParty(): PartyState {
  let state = inviteToParty(createPartyState(), {
    inviter: player("a"),
    inviterId: "a",
    invitee: player("b"),
    newPartyId: "p1",
  }).state;
  state = acceptPartyInvite(state, { player: player("b"), playerId: "b", partyId: "p1" }).state;
  state = inviteToParty(state, {
    inviter: player("a", { partyId: "p1" }),
    inviterId: "a",
    invitee: player("c"),
    newPartyId: "unused",
  }).state;
  return acceptPartyInvite(state, { player: player("c"), playerId: "c", partyId: "p1" }).state;
}

describe("kickFromParty", () => {
  it("lets the leader remove a member, who hears they were removed", () => {
    const { state, effects } = kickFromParty(threeMemberParty(), {
      leaderId: "a",
      player: player("c", { partyId: "p1" }),
      playerId: "c",
    });
    expect(getParty(state, "p1")?.members.map((m) => m.id)).toEqual(["a", "b"]);
    expect(effects).toContainEqual({
      type: "partyUpdate",
      to: { socketId: "c" },
      payload: { message: "You were removed from the party", party: null },
    });
  });

  it("changes nothing when a member who isn't the leader asks", () => {
    const before = threeMemberParty();
    const { state, effects } = kickFromParty(before, {
      leaderId: "b",
      player: player("c", { partyId: "p1" }),
      playerId: "c",
    });
    expect(state).toBe(before);
    expect(effects).toEqual([]);
  });

  it("changes nothing when the leader names themselves", () => {
    const before = threeMemberParty();
    const { effects } = kickFromParty(before, {
      leaderId: "a",
      player: player("a", { partyId: "p1" }),
      playerId: "a",
    });
    expect(effects).toEqual([]);
  });
});
