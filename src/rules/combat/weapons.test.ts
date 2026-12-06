import { describe, expect, it } from "vitest";
import {
  getMeleeRange,
  getWeaponLength,
  HAND_REACH,
  ITEM_CATALOG,
  ItemBuilder,
  WEAPON_TIPS,
  PREVIEW_DICE,
} from "@/content";
import {
  canAttack,
  getFreeHand,
  getWeaponRange,
  hasAttackableWeapons,
  hasMeleeWeapon,
  hasRangedWeapon,
  hasShield,
  hasVisibleWeaponType,
  hasWeapon,
  hasWeaponLeft,
  hasWeaponRight,
  isDualWielding,
  RANGE_MULTIPLIER,
  getShotIcon,
  type WeaponHolder,
} from "./index";

const holding = (
  left: string | undefined,
  right: string | undefined,
  race = "human",
): WeaponHolder => ({
  visibleEquipment: {
    handLeft: left ? { type: left } : null,
    handRight: right ? { type: right } : null,
  },
  equipment: { handLeft: { type: "shield" }, handRight: { type: "shield" } },
  profile: { race },
});

describe("weapon queries", () => {
  it("sees weapons and ranged weapons as weapons, shields as not", () => {
    expect(hasWeaponLeft(holding("weapon", undefined))).toBe(true);
    expect(hasWeaponLeft(holding("bow", undefined))).toBe(true);
    expect(hasWeaponLeft(holding("shield", undefined))).toBe(false);
    expect(hasWeapon(holding(undefined, undefined))).toBe(false);
  });

  it("counts non-humans as armed in the right hand", () => {
    expect(hasWeaponRight(holding(undefined, undefined, "crab"))).toBe(true);
    expect(hasWeaponRight(holding(undefined, undefined, "human"))).toBe(false);
    expect(isDualWielding(holding("weapon", undefined, "bear"))).toBe(true);
  });

  it("reads the equipment set named by the key", () => {
    const character = holding("weapon", "weapon");
    expect(hasShield(character)).toBe(false);
    expect(hasShield(character, "equipment")).toBe(true);
  });

  it("tells melee from ranged", () => {
    expect(hasMeleeWeapon(holding("weapon", undefined))).toBe(true);
    expect(hasRangedWeapon(holding("weapon", undefined))).toBe(false);
    expect(hasRangedWeapon(holding(undefined, "crossbow"))).toBe(true);
  });

  it("shoots bolts from a crossbow and arrows from a bow", () => {
    expect(getShotIcon(holding("shield", "crossbow"))).toBe("bolt");
    expect(getShotIcon(holding("bow", undefined))).toBe("arrow");
    expect(getShotIcon(holding(undefined, "crossbow"), "fireball", "flame")).toBe("flame");
  });

  it("lets a crossbow, not a bow, go with a shield", () => {
    expect(hasAttackableWeapons(holding("crossbow", "shield"))).toBe(true);
    expect(hasAttackableWeapons(holding("shield", "crossbow"))).toBe(true);
    expect(hasAttackableWeapons(holding("crossbow", "weapon"))).toBe(false);
    expect(hasAttackableWeapons(holding("crossbow", "crossbow"))).toBe(false);
  });

  it("refuses double shields and a bow with anything else", () => {
    expect(hasAttackableWeapons(holding("shield", "shield"))).toBe(false);
    expect(hasAttackableWeapons(holding("bow", "shield"))).toBe(false);
    expect(hasAttackableWeapons(holding("bow", "weapon"))).toBe(false);
    expect(hasAttackableWeapons(holding("bow", undefined))).toBe(true);
    expect(hasAttackableWeapons(holding("weapon", "shield"))).toBe(true);
  });

  it("only checks the melee weapon type", () => {
    expect(hasVisibleWeaponType(holding("weapon", undefined), "melee")).toBe(true);
    expect(hasVisibleWeaponType(holding("weapon", "shield"), "melee")).toBe(true);
    expect(hasVisibleWeaponType(holding("bow", undefined), "melee")).toBe(false);
    expect(hasVisibleWeaponType(holding("bow", undefined), "ranged")).toBe(false);
  });

  it("needs a dagger or a katar in either hand for a dagger skill", () => {
    const holdingBase = (base: string) => ({
      visibleEquipment: { handRight: { type: "weapon", base } },
    });
    expect(hasVisibleWeaponType(holdingBase("dagger"), "dagger")).toBe(true);
    expect(hasVisibleWeaponType(holdingBase("fist"), "dagger")).toBe(true);
    expect(hasVisibleWeaponType(holdingBase("sword"), "dagger")).toBe(false);
  });

  it("needs a shield in either hand for a shield skill", () => {
    expect(hasVisibleWeaponType(holding("weapon", "shield"), "shield")).toBe(true);
    expect(hasVisibleWeaponType(holding("shield", undefined), "shield")).toBe(true);
    expect(hasVisibleWeaponType(holding("weapon", undefined), "shield")).toBe(false);
  });

  it("arms the right hand of a character without a known body, which has no hands", () => {
    expect(hasWeaponRight({})).toBe(true);
  });
});

/** Every weapon definition, as `[rarity, key, definition]`. */
const weaponDefinitions = Object.values(ITEM_CATALOG)
  .filter((item) => item.type === "weapon")
  .map((item) => [item.rarity, item.key, item] as const);

describe("melee reach comes from the weapon art", () => {
  it("measures every weapon's art, so none falls back to a guessed tip", () => {
    for (const [rarity, key, item] of weaponDefinitions) {
      expect(WEAPON_TIPS[item.texture ?? ""], `${rarity} ${key} (${item.texture})`).toBeDefined();
    }
  });

  it("gives every built weapon its art's reach as its range stat", () => {
    for (const [rarity, key, item] of weaponDefinitions) {
      const built = ItemBuilder.buildItem(PREVIEW_DICE, key);
      expect(built?.stats?.range, `${rarity} ${key}`).toBe(getMeleeRange(item.texture));
    }
  });

  it("is the hand's reach plus the blade, so longer art reaches further", () => {
    const dagger = getMeleeRange("weapon-dagger");
    expect(dagger * RANGE_MULTIPLIER).toBeCloseTo(HAND_REACH + getWeaponLength("weapon-dagger"), 0);
    expect(getMeleeRange("weapon-spear")).toBeGreaterThan(dagger * 2);
  });
});

describe("getWeaponRange", () => {
  it("scales the weapon's range", () => {
    const character = {
      visibleEquipment: { handLeft: { type: "weapon", stats: { range: 2 } } },
      bodySize: 8,
    };
    expect(getWeaponRange(character, "handLeft")).toBe(2 * RANGE_MULTIPLIER);
  });

  it("falls back to the body size plus 8", () => {
    const character = { visibleEquipment: { handLeft: { type: "weapon" } }, bodySize: 8 };
    expect(getWeaponRange(character, "handLeft")).toBe(16);
    expect(getWeaponRange({ bodySize: 10 })).toBe(18);
  });
});

describe("getFreeHand", () => {
  it("picks the right hand, or the left beside a shield", () => {
    expect(getFreeHand(holding(undefined, undefined))).toBe("handRight");
    expect(getFreeHand(holding(undefined, "shield"))).toBe("handLeft");
    expect(getFreeHand(holding("shield", undefined))).toBe("handRight");
  });

  it("finds no fist to punch with when armed or holding two shields", () => {
    expect(getFreeHand(holding("weapon", undefined))).toBeUndefined();
    expect(canAttack(holding("weapon", undefined))).toBe(true);
    expect(getFreeHand(holding("shield", "shield"))).toBeUndefined();
    expect(canAttack(holding("shield", "shield"))).toBe(false);
  });
});
