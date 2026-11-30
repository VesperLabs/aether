import { describe, expect, it } from "vitest";
import { findSpellHits, type SpellHitInput } from "./hits";

const victim = (id: string, x: number, y = 0, isDead = false) => ({
  id,
  x,
  y,
  isDead,
  bodySize: 8,
  hitBoxSize: { width: 16, height: 32 },
});

const base: SpellHitInput = {
  shape: { kind: "circle", x: 0, y: 0, radius: 10 },
  victims: [victim("a", 0), victim("b", 500), victim("dead", 0, 0, true)],
  hitIds: [],
  allowedTargets: ["enemy"],
  caster: { id: "c", x: -20, y: 0, isPlayer: true },
  isMeleeAttack: false,
};

describe("findSpellHits", () => {
  it("hits living victims inside the shape", () => {
    expect(findSpellHits(base)).toEqual(["a"]);
  });
  it("skips victims already hit and hits nothing without a shape", () => {
    expect(findSpellHits({ ...base, hitIds: ["a"] })).toEqual([]);
    expect(findSpellHits({ ...base, shape: null })).toEqual([]);
  });
  it("only hits the target of a single-target spell", () => {
    expect(findSpellHits({ ...base, targetId: "b" })).toEqual([]);
  });
  it("melee misses what is behind the caster", () => {
    const melee = { ...base, isMeleeAttack: true, direction: "left" };
    expect(findSpellHits(melee)).toEqual([]);
    expect(findSpellHits({ ...melee, direction: "right" })).toEqual(["a"]);
  });
});

describe("a swing at a foe pressed against the swinger's feet", () => {
  /* A dagger's wedge, facing down from the hand above the feet: too short to reach a small foe below */
  const dagger: SpellHitInput = {
    shape: { kind: "sector", x: -5, y: -5, radius: 16, from: 15, span: 150 },
    victims: [
      { id: "bee", x: 0, y: 16, isDead: false, bodySize: 4, hitBoxSize: { width: 8, height: 8 } },
    ],
    hitIds: [],
    allowedTargets: ["enemy"],
    caster: { id: "c", x: 0, y: 0, isPlayer: true, bodySize: 8 },
    direction: "down",
    isMeleeAttack: true,
  };

  it("always hits it, however short the weapon", () => {
    expect(findSpellHits(dagger)).toEqual(["bee"]);
  });
  it("only in front, and only touching", () => {
    const behind = { ...dagger.victims[0], y: -16 };
    const away = { ...dagger.victims[0], y: 40 };
    expect(findSpellHits({ ...dagger, victims: [behind] })).toEqual([]);
    expect(findSpellHits({ ...dagger, victims: [away] })).toEqual([]);
  });
  it("needs the swinger's feet to know what touches them", () => {
    expect(findSpellHits({ ...dagger, caster: { ...dagger.caster, bodySize: undefined } })).toEqual(
      [],
    );
  });
});
