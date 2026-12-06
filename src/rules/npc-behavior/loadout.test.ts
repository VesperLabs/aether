import { describe, expect, it } from "vitest";
import { chooseLoadout, type HandItem, rollHandStyle } from "./loadout";

/* Stats grow with the tier, as a family's do; a bow hits as hard as a sword, from further */
const hits = (tier: number, range: number) => ({
  minDamage: tier,
  maxDamage: 2 * tier,
  chargeTime: 700,
  range,
});
const sword = (tier: number, id = `sword${tier}`): HandItem => ({
  id,
  type: "weapon",
  tier,
  stats: hits(tier, 1),
});
const bow = (tier: number): HandItem => ({
  id: `bow${tier}`,
  type: "bow",
  tier,
  stats: hits(tier, 4.5),
});
const shield = (tier: number): HandItem => ({
  id: `shield${tier}`,
  type: "shield",
  tier,
  stats: { defense: 3 * tier },
});

describe("an NPC's loadout", () => {
  it("fills both hands over one: a blade in each, or a blade and a shield", () => {
    expect(chooseLoadout([sword(2), sword(2, "b")], "ranged")).toEqual({
      handRight: "sword2",
      handLeft: "b",
    });
    expect(chooseLoadout([sword(2), shield(2)], "ranged")).toEqual({
      handRight: "sword2",
      handLeft: "shield2",
    });
  });

  it("goes with its favourite style when the options are close, a bow too", () => {
    const kit = [sword(2), sword(2, "b"), shield(2), bow(2)];
    expect(chooseLoadout(kit, "ranged")?.handRight).toBe("bow2");
    expect(chooseLoadout(kit, "shield")?.handLeft).toBe("shield2");
    expect(chooseLoadout(kit, "dual")?.handLeft).toBe("b");
  });

  it("takes the stronger loadout when the gap is wide, whatever it favours", () => {
    expect(chooseLoadout([sword(3), sword(3, "b"), bow(1)], "ranged")).toEqual({
      handRight: "sword3",
      handLeft: "b",
    });
    expect(chooseLoadout([sword(1), shield(1), bow(3)], "shield")?.handRight).toBe("bow3");
  });

  it("counts open slots, which cards can fill", () => {
    const plain = { ...sword(2, "plain"), mods: ["sharp"] };
    const roomy = { ...sword(2, "roomy"), mods: [null, null] };
    expect(chooseLoadout([plain, roomy], "dual", false)?.handRight).toBe("roomy");
  });

  it("with one hand to hold things, takes its strongest piece", () => {
    expect(chooseLoadout([sword(1), bow(2), shield(3)], "shield", false)).toEqual({
      handRight: "bow2",
      handLeft: null,
    });
  });
  it("rolls a favourite style, rogues taking to bows more than others", () => {
    const share = (charClass: string) =>
      Array.from({ length: 100 }, (_, i) => rollHandStyle(i / 100, charClass)).filter(
        (style) => style === "ranged",
      ).length;
    expect(share("warrior")).toBe(34);
    expect(share("rogue")).toBe(50);
  });
});
