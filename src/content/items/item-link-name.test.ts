import { describe, expect, it } from "vitest";
import { itemLinkName } from "./item-link-name";

describe("itemLinkName", () => {
  it("names a spell with its rank, so each rank reads differently", () => {
    expect(itemLinkName({ name: "Fireball", type: "spell", rank: 1 })).toBe("Fireball I");
    expect(itemLinkName({ name: "Fireball", type: "spell" })).toBe("Fireball I");
    expect(itemLinkName({ name: "Fireball", type: "spell", rank: 2 })).toBe("Fireball II");
    expect(itemLinkName({ name: "Fireball", slot: "spell", rank: 3 })).toBe("Fireball III");
  });

  it("leaves anything else as named, or keyed when unnamed", () => {
    expect(itemLinkName({ name: "Sword", type: "weapon", rank: 2 })).toBe("Sword");
    expect(itemLinkName({ key: "sword" })).toBe("sword");
  });
});
