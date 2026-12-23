import type { ItemRarityTable, SpellItemDefinition } from "./item-types";

/** The ranks above 1 every spell drops at: `fireball2` and `fireball3` are made from `fireball`. */
const HIGHER_RANKS = [2, 3] as const;

/**
 * Every spell at rank 1. Its higher ranks are made from it, its stats times the rank, so a spell
 * is written once. Exclusive spells (a monster's own) only come at rank 1.
 */
const rankOne = {
  fireball: {
    name: "Fireball",
    flavor: "Hurl a ball of flame. The first spell every mage learns.",
    base: "fireball",
    slot: "spell",
    texture: "scroll-red",
    effects: { minFireDamage: 3, maxFireDamage: 7 },
    buffs: { burn: 1 },
    buffChance: 25,
    cast: { mpCost: 4, castTime: 800 },
    requirements: { charClass: "mage" },
  },
  quake: {
    name: "Quake",
    flavor: "Shake the earth beneath your foes and knock them off their feet.",
    base: "quake",
    slot: "spell",
    texture: "scroll-green",
    effects: { minEarthDamage: 4, maxEarthDamage: 11 },
    buffs: { stun: 1 },
    cast: { mpCost: 6, castTime: 800 },
    requirements: { charClass: "mage" },
  },
  waterball: {
    name: "Waterball",
    flavor: "A crashing ball of water that slows what it hits.",
    base: "waterball",
    slot: "spell",
    texture: "scroll-blue",
    effects: { minWaterDamage: 4, maxWaterDamage: 10 },
    buffs: { slow: 1 },
    cast: { mpCost: 4, castTime: 800 },
    requirements: { charClass: "mage" },
  },
  waterSpit: {
    name: "Water Spit",
    flavor: "A mouthful of river water, spat with surprising aim. Mostly it just gets you wet.",
    base: "waterball",
    slot: "spell",
    texture: "scroll-blue",
    effects: { minWaterDamage: 1, maxWaterDamage: 1 },
    /* Charges up as long as a fireball does, so a fish's tell is as easy to read */
    cast: { castTime: 800 },
    exclusive: true,
  },
  lightball: {
    name: "Lightball",
    flavor: "A burst of pure light.",
    base: "lightball",
    slot: "spell",
    texture: "scroll-yellow",
    effects: { minLightDamage: 2, maxLightDamage: 12 },
    cast: { mpCost: 4, castTime: 800 },
    requirements: { charClass: "cleric" },
  },
  holyball: {
    name: "Holyball",
    flavor: "A sphere of holy power that burns the unholy.",
    base: "holyball",
    slot: "spell",
    texture: "scroll-gray",
    effects: { minHolyDamage: 4, maxHolyDamage: 11 },
    cast: { mpCost: 4, castTime: 800 },
    requirements: { charClass: "cleric" },
  },
  dodge: {
    name: "Dodge",
    flavor: "A quick step back, just out of reach.",
    base: "dodge",
    slot: "spell",
    texture: "scroll-gray",
    exclusive: true,
  },
  evasion: {
    name: "Evasion",
    flavor: "Move like the wind and slip past blows.",
    base: "evasion",
    slot: "spell",
    texture: "scroll-green",
    buffs: { evasion: 1 },
    requirements: { charClass: "rogue" },
    cast: { mpCost: 10, castTime: 150 },
  },
  haste: {
    name: "Haste",
    flavor: "Quicken your steps and your strikes.",
    base: "haste",
    slot: "spell",
    texture: "scroll-green",
    buffs: { haste: 1 },
    requirements: { charClass: "cleric" },
    cast: { mpCost: 4, castTime: 150 },
  },
  brute: {
    name: "Brute",
    flavor: "Swell with raw strength for a while.",
    base: "brute",
    slot: "spell",
    texture: "scroll-red",
    buffs: { brute: 1 },
    requirements: { charClass: "warrior" },
    cast: { mpCost: 4, castTime: 150 },
  },
  guard: {
    name: "Guard",
    flavor: "Harden your body against incoming blows.",
    base: "guard",
    slot: "spell",
    texture: "scroll-red",
    buffs: { guard: 1 },
    requirements: { charClass: "warrior" },
    cast: { mpCost: 4, castTime: 150 },
  },
  genius: {
    name: "Genius",
    flavor: "Sharpen your mind for stronger magic.",
    base: "genius",
    slot: "spell",
    texture: "scroll-blue",
    buffs: { genius: 1 },
    requirements: { charClass: "mage" },
    cast: { mpCost: 4, castTime: 150 },
  },
  endurance: {
    name: "Endurance",
    flavor: "Push past exhaustion and keep fighting.",
    base: "endurance",
    slot: "spell",
    texture: "scroll-yellow",
    buffs: { endurance: 1 },
    requirements: { charClass: "cleric" },
    cast: { mpCost: 4, castTime: 150 },
  },
  regeneration: {
    name: "Regeneration",
    flavor: "Wounds slowly close on their own.",
    base: "regeneration",
    slot: "spell",
    texture: "scroll-gray",
    buffs: { regeneration: 1 },
    requirements: { charClass: "cleric" },
    cast: { mpCost: 10, castTime: 150 },
  },
  stealth: {
    name: "Stealth",
    flavor: "Fade from sight and strike unseen.",
    base: "stealth",
    slot: "spell",
    texture: "scroll-gray",
    buffs: { stealth: 1 },
    requirements: { charClass: "rogue" },
    cast: { mpCost: 8, castTime: 150 },
  },
  shuriken: {
    name: "Shuriken",
    flavor:
      "A star of sharpened steel, thrown from the wrist. The wound it leaves may keep bleeding.",
    base: "shuriken",
    slot: "spell",
    texture: "scroll-gray",
    effects: { minDamage: 2, maxDamage: 6 },
    buffs: { bleed: 1 },
    buffChance: 30,
    cast: { mpCost: 3, castTime: 300 },
    requirements: { charClass: "rogue" },
  },
  smokeBomb: {
    name: "Smoke Bomb",
    flavor: "A glass bulb of soot and ash. Whoever it bursts on swings at shadows.",
    base: "smoke-bomb",
    slot: "spell",
    texture: "scroll-gray",
    buffs: { blind: 1, slow: 1 },
    /* Instant, as dropping an item: a timed cast turns the caster to the aim, off where they face */
    cast: { mpCost: 4 },
    requirements: { charClass: "rogue" },
  },
  fireBomb: {
    name: "Fire Bomb",
    flavor: "Black powder packed in red glass. Stand well back, or don't stand at all.",
    base: "fire-bomb",
    slot: "spell",
    texture: "scroll-red",
    effects: { minFireDamage: 2, maxFireDamage: 5 },
    /* Stun lands with a shove, away from the blast */
    buffs: { burn: 1, stun: 1 },
    /* Instant, as every bomb is */
    cast: { mpCost: 6 },
    requirements: { charClass: "rogue" },
  },
  poisonBomb: {
    name: "Poison Bomb",
    flavor: "A green glass bulb, sloshing. Nobody near it when it breaks breathes easy for long.",
    base: "poison-bomb",
    slot: "spell",
    texture: "scroll-green",
    buffs: { poison: 1 },
    /* Instant, as the smoke bomb is */
    cast: { mpCost: 5 },
    requirements: { charClass: "rogue" },
  },
  backstab: {
    name: "Backstab",
    flavor: "A blade between the shoulders. Best delivered to someone who never saw you.",
    base: "backstab",
    slot: "spell",
    texture: "scroll-gray",
    /* Readies the next hit: far harder from behind (see the buff) */
    buffs: { backstab: 1 },
    cast: { mpCost: 8, castTime: 150 },
    requirements: { charClass: "rogue", weaponType: "dagger" },
  },
  tackle: {
    name: "Tackle",
    flavor: "Close the gap in a heartbeat and bowl them over as you arrive.",
    base: "tackle",
    slot: "spell",
    texture: "scroll-red",
    cast: { mpCost: 6, castTime: 300 },
    buffs: { stun: 1 },
    requirements: { charClass: "warrior", weaponType: "melee" },
    exclusive: true,
  },
  throwingAxe: {
    name: "Throwing Axe",
    flavor: "A hand axe balanced for the throw. Whatever it hits, it cuts deep.",
    base: "throwing-axe",
    slot: "spell",
    texture: "scroll-red",
    effects: { minDamage: 4, maxDamage: 10 },
    buffs: { bleed: 1 },
    buffChance: 30,
    cast: { mpCost: 6, castTime: 600 },
    requirements: { charClass: "warrior" },
  },
  shieldCharge: {
    name: "Shield Charge",
    flavor: "Lower your shoulder behind your shield and run them down.",
    base: "shield-charge",
    slot: "spell",
    texture: "scroll-red",
    effects: { minDamage: 3, maxDamage: 8 },
    /* Charges like a spell: a tap hits lightly, a full hold hard */
    cast: { mpCost: 6, castTime: 600 },
    buffs: { stun: 1 },
    requirements: { charClass: "warrior", weaponType: "shield" },
  },
  shieldBlock: {
    name: "Shield Block",
    flavor: "Time it right and the blow that should have hurt you steadies you instead.",
    base: "shield-block",
    slot: "spell",
    texture: "scroll-red",
    /* Raises the block window (see the buff) */
    buffs: { shieldBlock: 1 },
    cast: { mpCost: 4 },
    requirements: { charClass: "warrior", weaponType: "shield" },
  },
  bandage: {
    name: "Bandage",
    flavor: "Clean linen and a firm knot. Not glamorous, but it keeps you standing.",
    base: "bandage",
    slot: "spell",
    texture: "scroll-red",
    /* The whole cast is the channel: it heals all the while (see the `bandaged` buff) */
    cast: { mpCost: 5, castTime: 5000 },
    requirements: { charClass: "warrior" },
  },
  flameSlash: {
    name: "Flame Slash",
    flavor: "Set your blade alight and cut with fire.",
    base: "flame-slash",
    slot: "spell",
    texture: "scroll-red",
    /* A quarter of the swing turns to fire per rank: all of it at rank 4, more than all past it */
    effects: { fireConversion: 25 },
    buffs: { burn: 1 },
    buffChance: 30,
    /* A swing: it charges at the weapon's pace, this only marks it as charged. A dual-wielder's
         charged one swipes twice and pays for each, so it costs a little less than a spell */
    cast: { mpCost: 3, castTime: 300 },
    requirements: { charClass: "warrior", weaponType: "melee" },
  },
} as const satisfies Record<string, SpellItemDefinition>;

type RankOne = typeof rankOne;
type RankedName = {
  [K in keyof RankOne]: RankOne[K] extends { exclusive: true } ? never : K;
}[keyof RankOne];

/** Every spell's key: `fireball` is rank 1, `fireball3` rank 3. */
export type SpellKey = keyof RankOne | `${RankedName}${(typeof HIGHER_RANKS)[number]}`;

const higherRanks = Object.entries(rankOne as Record<string, SpellItemDefinition>)
  .filter(([, spell]) => !spell.exclusive)
  .flatMap(([key, spell]) =>
    HIGHER_RANKS.map((tier) => [`${key}${tier}`, { tier, base: spell.base }] as const),
  );

export const spellItems: ItemRarityTable<SpellItemDefinition> = {
  common: { ...rankOne, ...Object.fromEntries(higherRanks) },
};
