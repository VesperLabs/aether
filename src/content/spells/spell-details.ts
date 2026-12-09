import type { SpellDefinition, SpellLook } from "./spell-types";

/** A ball that flies 120px along the aim, grows with rank and stops at the first one it hits. */
function ball(name: string, speed: number, look: Partial<SpellLook> = {}) {
  return {
    delivery: { type: "projectile", size: 16, speed, range: 120 },
    scale: { base: 0.25, perRank: 0.1 },
    npcRange: [50, 200],
    /* Bursts on the first one it hits, as an arrow sticks in it */
    pierces: false,
    look: { visibleMs: 1400, layer: "above", sprite: { animation: `spell-anim-${name}` }, ...look },
  } as const;
}

/**
 * Something thrown by hand at a foe: it stays upright as it flies (rolling or spinning instead of
 * turning to face its way), stops on the first one it hits, and casts a shadow it comes down onto.
 */
function thrown(
  delivery: { size: number; speed: number; range: number },
  look: Pick<SpellLook, "visibleMs" | "sprite"> & Partial<SpellLook>,
) {
  return {
    delivery: { type: "projectile", ...delivery },
    targets: ["enemy"],
    pierces: false,
    look: { layer: "above", upright: true, shadow: true, ...look },
  } as const;
}

/**
 * A bomb dropped in front of the caster, not aimed: it lies there through its fuse, then bursts
 * into a cloud that touches every foe in it, wider each rank. Struck by its caster's weapon first,
 * it flies off and goes off on the first foe or wall it meets.
 */
function droppedBomb(
  dropped: { icon: string; cloudTint: string; explodes?: boolean },
  description: string,
) {
  /* A cloud lingers, touching whoever walks in; a blast is over in a moment */
  const [hitMs, visibleMs] = dropped.explodes ? [150, 3300] : [1500, 5000];
  return {
    delivery: { type: "burst", shape: "circle", size: 32, hitMs, fuseMs: 2500, ahead: 16 },
    scale: { base: 1, perRank: 0.1 },
    targets: ["enemy"],
    cooldown: 8000,
    npcRange: [0, 30],
    strikable: { speed: [85, 230], range: [22, 95], radius: 7, height: 6 },
    look: { visibleMs, layer: "ground", dropped },
    description,
  } as const;
}

/** A thrown ball, playing its own row of the `pokeball-roll` sheet as it flies. */
function thrownBall(animation: string) {
  return {
    /* Drawn at half its art's size (about 8px across), and it hits, and meets walls, as big as it
     * looks: a radius of size times scale, 4px. Comes down onto its shadow as its flight ends,
     * then rolls on along the ground */
    ...thrown(
      { size: 8, speed: 200, range: 100 },
      { visibleMs: 1000, sprite: { animation }, spent: "rolls" },
    ),
    scale: { base: 0.5 },
    /* Sinks a little into a wall before it turns back, and comes off it slower than it went in */
    ricochet: { depth: 8, bounciness: 0.6 },
    cooldown: 800,
    description: "Aim and throw it at a wild creature to try to catch it.",
  } as const;
}

/** A buff that glows on the caster for a moment, catching any ally it overlaps. */
function aura(tint: string) {
  return {
    delivery: { type: "aura", size: 32, hitMs: 100 },
    targets: ["self", "ally"],
    scale: { base: 0.6 },
    npcRange: [100, 150],
    look: {
      visibleMs: 2200,
      layer: "below",
      sprite: { animation: "spell-anim-chakra" },
      tint,
      fades: true,
      sound: "spell-buff-1",
    },
  } as const;
}

/** Dashes the caster along the aim, hitting whoever it runs through with the weapon. */
const lunge = {
  delivery: { type: "dash", size: 16, speed: 350, hitMs: 160 },
  targets: ["enemy"],
  cooldown: 2500,
  npcRange: [16, 48],
  look: { visibleMs: 160, layer: "below" },
} as const;

export const spellDetails = {
  "attack-melee": {
    delivery: { type: "swing", size: 16, hitMs: 120 },
    targets: ["enemy"],
    look: { visibleMs: 200, layer: "below", sound: "melee-swing-1" },
  },
  "attack-ranged": {
    delivery: { type: "projectile", size: 4, speed: 350 },
    targets: ["enemy"],
    /* Sticks in the first foe it meets, unless the bow's `onShoot` pierce goes off */
    pierces: false,
    look: { visibleMs: 2000, layer: "above", sprite: { icon: "arrow" }, shadow: true },
  },
  tackle: {
    ...lunge,
    description: "Dash forward and tackle whoever you run through with your weapon.",
  },
  /* The warrior's lunge, behind a raised shield: mobs keep tackle */
  "shield-charge": {
    ...lunge,
    /* Stops on the first foe it reaches, rather than running on through them */
    pierces: false,
    /* Its own damage, not the weapon's: it's the shield that hits */
    scalesWith: "strength",
    description:
      "Hold to build up, then charge behind your shield, hitting and knocking down whoever you run through. Its damage grows with your strength.",
  },
  /* The warrior's answer to the dodge: stand and catch the hit instead of stepping away */
  "shield-block": {
    ...aura("0xC8D8F0"),
    targets: ["self"],
    cooldown: 4000,
    standalone: true,
    description:
      "Raise your shield for a moment. The next hit you catch heals you for all it would have dealt plus a percent of it on top, more each level.",
  },
  /* Kneel and wind a bandage: heals as it's cast, only out of combat */
  bandage: {
    delivery: { type: "channel", size: 16, hitMs: 100 },
    targets: ["self"],
    cooldown: 15000,
    channel: "bandaged",
    look: { visibleMs: 0, layer: "below" },
    description:
      "Stand still and bandage your wounds: you heal every second while you hold the cast.",
  },
  dodge: {
    /* A shuffle of the feet: 8px back over 160ms */
    delivery: { type: "dash", size: 0, speed: 50, hitMs: 160, direction: "back" },
    targets: [],
    cooldown: 900,
    standalone: true,
    invulnerableMs: 150,
    look: { visibleMs: 0, layer: "below" },
    description: "Step back out of harm's way. Hits miss you for a moment.",
  },
  /* Small and quick, flying further than a ball, and spinning as it goes */
  shuriken: {
    ...thrown(
      { size: 6, speed: 320, range: 160 },
      { visibleMs: 1000, sprite: { icon: "shuriken" }, spins: 3 },
    ),
    npcRange: [50, 160],
    scalesWith: "dexterity",
    description:
      "Deals physical damage to the first enemy it hits, and may make them bleed. Its damage grows with your dexterity.",
  },
  "smoke-bomb": droppedBomb(
    { icon: "smoke-bomb", cloudTint: "0x8f8b99" },
    "Drop a bomb in front of you. Soon it bursts into smoke, blinding and slowing every enemy in it, so their weapon attacks often miss. Hit it with your weapon to knock it flying: it goes off on the first enemy it meets.",
  ),
  "fire-bomb": droppedBomb(
    { icon: "fire-bomb", cloudTint: "0x4a403c", explodes: true },
    "Drop a bomb in front of you. Soon it explodes, burning every enemy in the blast and throwing them back. Hit it with your weapon to knock it flying: it goes off on the first enemy it meets.",
  ),
  "poison-bomb": droppedBomb(
    { icon: "poison-bomb", cloudTint: "0x8eaa86" },
    "Drop a bomb in front of you. Soon it bursts into a toxic cloud, poisoning every enemy in it. Hit it with your weapon to knock it flying: it goes off on the first enemy it meets.",
  ),
  /* Heavier than a shuriken: slower, shorter, and tumbling end over end */
  "throwing-axe": {
    ...thrown(
      { size: 8, speed: 220, range: 120 },
      { visibleMs: 1000, sprite: { icon: "throwing-axe" }, spins: 2 },
    ),
    cooldown: 3000,
    npcRange: [50, 120],
    scalesWith: "strength",
    description:
      "Deals physical damage to the first enemy it hits, and may make them bleed. Its damage grows with your strength.",
  },
  /* Readies the next hit, as stealth readies a crit */
  backstab: {
    ...aura("0xFFE08A"),
    targets: ["self"],
    cooldown: 7000,
    description:
      "Readies your next weapon hit: struck from behind, it deals far more damage. A hit from the front spends it for nothing.",
  },
  "flame-slash": {
    delivery: { type: "swing", size: 16, hitMs: 120 },
    targets: ["enemy"],
    cooldown: 1000,
    look: {
      visibleMs: 300,
      layer: "below",
      weaponElement: "fire",
      sound: "melee-swing-1",
    },
    description:
      "A melee attack that turns part of your swing's damage into fire, and may set enemies alight. Past a full conversion, it hits harder still.",
  },
  fireball: {
    ...ball("fireball", 300, {
      visibleMs: 1000,
      light: { color: "0xFF8A3A", radius: 56 },
      sound: "spell-fireball",
    }),
    targets: ["enemy"],
    scale: { base: 0.15, perRank: 0.1 },
    description: "Deals fire damage to the first enemy it hits, and may set them alight.",
  },
  waterball: {
    ...ball("waterball", 200, { light: { color: "0x4A8AD8", radius: 32 }, sound: "spell-water" }),
    targets: ["enemy"],
    description: "Deals water damage to the first enemy it hits.",
  },
  lightball: {
    ...ball("lightball", 200, { light: { color: "0xFFF07A", radius: 64 }, sound: "spell-light" }),
    targets: ["enemy"],
    description: "Deals light damage to the first enemy it hits.",
  },
  holyball: {
    ...ball("holyball", 200, { tint: "0xCCFFCC", light: { color: "0xCCFFCC", radius: 48 } }),
    targets: ["ally", "enemy"],
    cooldown: 5000,
    description: "Aim to shoot. Heals the first ally or burns the first enemy it hits.",
  },
  quake: {
    /* The ring its animation draws at its widest (164×85 of its 192×96 frame), drawn and hit
       big enough to reach a foe swinging down from above */
    delivery: { type: "burst", shape: "oval", size: 82, height: 43, hitMs: 100 },
    targets: ["enemy"],
    cooldown: 2000,
    scale: { base: 0.5, perRank: 0.1 },
    npcRange: [0, 16],
    look: {
      visibleMs: 2000,
      layer: "below",
      sprite: { animation: "spell-anim-quake" },
      fades: true,
      sound: "spell-earth",
    },
    description: "Emits a ring of earth damage around hero. Damages enemies.",
  },
  evasion: aura("0xCCFFCC"),
  haste: { ...aura("0xCCFFFF"), cooldown: 30000 },
  brute: aura("0xFFCCCC"),
  endurance: aura("0xFFFFCC"),
  guard: { ...aura("0xCCDDFF"), description: "Grants increased defense while active." },
  genius: { ...aura("0xCCCCFF"), description: "Grants an increased MP pool while active." },
  regeneration: {
    ...aura("0xFFFFFF"),
    cooldown: 30000,
    description: "Grants HP regeneration while active.  Effects are boosted by caster spell power.",
  },
  /* Thrown balls: whoever one hits struggles in it (`capturing`), and may be caught when that ends */
  pokeball: thrownBall("pokeball-roll"),
  greatball: thrownBall("greatball-roll"),
  ultraball: thrownBall("ultraball-roll"),
  masterball: thrownBall("masterball-roll"),
  stealth: {
    ...aura("0x777777"),
    targets: ["self"],
    cooldown: 10000,
    vanishes: true,
  },
} as const satisfies Readonly<Record<string, SpellDefinition>>;

export type SpellName = keyof typeof spellDetails;

/** A spell by name, or undefined for a name that isn't one. */
export function findSpell(name: string | undefined): SpellDefinition | undefined {
  return name && Object.hasOwn(spellDetails, name) ? spellDetails[name as SpellName] : undefined;
}
