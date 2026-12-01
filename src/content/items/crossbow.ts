import type { Families, Uniques } from "./gear-types";

/** Crossbows: one hand, so a shield fits beside them. Slower than any bow, but each bolt hits hard. */
export const crossbowFamilies = {
  crossbow: {
    type: "crossbow",
    material: "wood",
    texture: "crossbow",
    stats: { range: 3.5, attackDelay: 1800, chargeTime: 900, minDamage: 2.2, maxDamage: 5.5 },
    requirements: { dexterity: 3 },
    tiers: [
      {
        key: "crossbow",
        name: "Crossbow",
        flavor: "A wooden stock and a stiff prod. Point, squeeze, wind it back.",
      },
      {
        key: "steelCrossbow",
        name: "Steel Crossbow",
        flavor: "A steel prod that takes a crank to span and punches through mail.",
        texture: "crossbow-metal",
        material: "ingot",
      },
      {
        key: "arbalest",
        name: "Arbalest",
        flavor: "A gilded siege crossbow, cut down to fit one hand. Barely.",
        texture: "crossbow-gold",
        material: "ingot",
      },
      null,
      null,
      null,
    ],
  },
} as const satisfies Families;

export const crossbowUniques = {
  roseThorn: {
    family: "crossbow",
    tier: 2,
    name: "Rose Thorn",
    flavor: "Its bolts bloom red where they land, and the wound won't close.",
    texture: "crossbow-rose",
    mod: "venomous",
  },
} as const satisfies Uniques<typeof crossbowFamilies>;
