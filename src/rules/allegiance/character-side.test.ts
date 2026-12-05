import { describe, expect, it } from "vitest";
import { isIndependentNpc, toSide } from "./character-side";
import { areAllies } from "./rules";

const crab = { id: "crab", kind: "npc" };
const adventurer = { id: "adv", kind: "npc", isIndependent: true };
const hero = { id: "h", socketId: "sock", kind: "player" };

describe("a character's side", () => {
  it("puts an adventurer against the wild, so its spells stop on a crab", () => {
    expect(areAllies(toSide(adventurer), toSide(crab))).toBe(false);
    expect(areAllies(toSide({ ...crab, id: "fish" }), toSide(crab))).toBe(true);
  });

  it("knows an adventurer by its hunt", () => {
    expect(isIndependentNpc({ behaviors: { hunt: {} } })).toBe(true);
    expect(isIndependentNpc({ behaviors: { fight: {} } } as never)).toBe(false);
  });

  it("files players under their socket id, which pets' owner ids hold", () => {
    const pet = { id: "pet", kind: "npc", state: { ownerId: "sock" } };
    expect(areAllies(toSide(hero), toSide(pet))).toBe(true);
  });

  it("lets an adventurer in a party stand for itself there, as a player does", () => {
    expect(toSide({ ...adventurer, partyId: "p1" }).isPlayer).toBe(true);
  });
});
