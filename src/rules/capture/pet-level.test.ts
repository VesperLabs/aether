import { describe, expect, it } from "vitest";
import { calculateNextMaxExp } from "@/rules/stats";
import { gainPetExp, petExp, petLevel } from "./pet-level";
import type { SavedPet } from "./pet-slots";

const pet: SavedPet = { id: "p", name: "crab" };

describe("pet levels", () => {
  it("starts at its actor's level with no exp", () => {
    expect(petLevel(pet, 4)).toBe(4);
    expect(petExp(pet, 4)).toEqual({ exp: 0, maxExp: calculateNextMaxExp(4) });
  });

  it("keeps exp short of a level", () => {
    expect(gainPetExp(pet, 4, 10)).toEqual({ ...pet, level: 4, exp: 10 });
  });

  it("levels as often as the exp fills, carrying the rest", () => {
    const amount = calculateNextMaxExp(4) + calculateNextMaxExp(5) + 3;
    expect(gainPetExp(pet, 4, amount)).toEqual({ ...pet, level: 6, exp: 3 });
  });

  it("ignores no exp", () => {
    expect(gainPetExp(pet, 4, 0)).toBe(pet);
  });
});
