import type { ItemEffect } from "@/content/items/mods";
/**
 * A spell is how an ability behaves: how it reaches its victims (`delivery`), whom it may touch
 * (`targets`), and how it looks. How strong it is (damage, buffs, costs, rank) lives on the spell
 * item that names it as its `base`, so two items can share one spell at different power.
 */
export interface SpellDefinition {
  readonly delivery: Delivery;
  /** Who it may touch: anyone else is passed through. */
  readonly targets: readonly SpellTarget[];
  readonly look: SpellLook;
  /** Its own cooldown in ms, on top of the caster's shared cast delay. */
  readonly cooldown?: number;
  /** Size at rank `r` is `base + r * perRank` times the delivery's size. Default 1. */
  readonly scale?: { readonly base: number; readonly perRank?: number };
  /** Hides the caster. Casting it breaks none of the caster's buffs (stealth among them). */
  readonly vanishes?: boolean;
  /** NPCs cast it with their target this far away, edge to edge for bursts, else centre to centre. */
  readonly npcRange?: readonly [min: number, max: number];
  /**
   * Whether it goes on through everyone it hits (the default) or stops at the first one it may
   * touch (`false`: a thrown ball), passing anyone it may not. Not tied to projectiles: an arrow
   * or a weapon's swing could stop the same way.
   */
  readonly pierces?: boolean;
  /**
   * Banks off walls and the map's edge instead of flying through them (a thrown ball). Its range
   * is then how far it has flown, bounces and all.
   */
  readonly ricochet?: Ricochet;
  /**
   * Waits out only its own `cooldown`: not the caster's cast delay, nor the shared one after any
   * spell, and starts neither, so it goes between other spells (the dodge).
   */
  readonly standalone?: boolean;
  /**
   * A buff the caster wears only while casting it (a bandage heals as it's wound on). It starts
   * with the cast and ends when the cast lands or is cancelled.
   */
  readonly channel?: string;
  /** Hits on the caster miss for this long from the cast, in ms (the dodge). */
  readonly invulnerableMs?: number;
  /**
   * The attribute that scales its own physical damage (`minDamage`/`maxDamage` in its effects), as
   * strength scales a sword and dexterity a bow: a thrown axe's strength, a shuriken's dexterity.
   */
  readonly scalesWith?: "strength" | "dexterity";
  /** Its caster's swing knocks it flying (a smoke bomb), see `Strikable`. */
  readonly strikable?: Strikable;
  readonly description?: string;
}

/**
 * A spell lying in the world that its caster's swing can strike: it flies off along the
 * swing's aim and stops on the first foe it meets, or at the end of its flight. What it
 * does then is the spell's own (a bomb goes off).
 */
export interface Strikable {
  /** How fast it flies off a tap, and off a fully charged swing, px/s. */
  readonly speed: readonly [tap: number, charged: number];
  /** How far it flies off a tap, and off a fully charged swing, px. */
  readonly range: readonly [tap: number, charged: number];
  /** Its body: how big, and how far above the ground point it sits on, px. */
  readonly radius: number;
  readonly height: number;
}

type SpellTarget = "enemy" | "ally" | "self";

/** How a spell banks off walls. */
interface Ricochet {
  /**
   * How far past a wall's face its middle goes before it turns back, in pixels, so the bounce
   * lands: it sinks into the wall and comes back out. 0 bounces on the face; less, short of it.
   */
  readonly depth: number;
  /** The share of its speed into a wall it keeps coming off it, 0 to 1. Default 1. */
  readonly bounciness?: number;
}

/** How a spell reaches its victims. Sizes are radii in pixels, times in ms. */
type Delivery = Swing | Projectile | Dash | Burst | Aura | Channel;

/** A weapon swing from the caster's hand, as far as the weapon reaches. */
interface Swing {
  readonly type: "swing";
  readonly size: number;
  readonly hitMs: number;
}

/** Flies from the caster along the aim. Without a `range` it flies as far as the bow reaches. */
interface Projectile {
  readonly type: "projectile";
  readonly size: number;
  readonly speed: number;
  readonly range?: number;
}

/** Dashes the caster along the aim, hitting whoever it runs through. */
interface Dash {
  readonly type: "dash";
  readonly size: number;
  readonly speed: number;
  readonly hitMs: number;
  /**
   * `aim` (the default) faces and goes along the aim. `back` steps straight back from where the
   * caster faces, still facing that way, touching no one: the dodge.
   */
  readonly direction?: "aim" | "back";
}

/** A blast where the caster stands that stays put. */
type Burst = {
  readonly type: "burst";
  readonly hitMs: number;
  /** Lies there this long first, touching no one, then hits for `hitMs` (a smoke bomb). */
  readonly fuseMs?: number;
  /** Dropped this far in front of the caster's feet, the way they face, instead of on them. */
  readonly ahead?: number;
} & (
  | { readonly shape: "circle"; readonly size: number }
  /* `size` is half its width and `height` half its height, both before `scale` */
  | { readonly shape: "oval"; readonly size: number; readonly height: number }
);

/** Rides the caster for a moment, touching them and anyone it overlaps (buffs). */
interface Aura {
  readonly type: "aura";
  readonly size: number;
  readonly hitMs: number;
}

/**
 * Works on the caster for as long as they hold the cast (a bandage), through its `channel` buff:
 * nothing flies or lands but the caster themselves.
 */
interface Channel {
  readonly type: "channel";
  readonly size: number;
  readonly hitMs: number;
}

export interface SpellLook {
  /** How long it is drawn, in ms. Projectiles are drawn until they land. */
  readonly visibleMs: number;
  /**
   * Drawn under the caster (`below`), over the world (`above`), or standing on the ground where it
   * is (`ground`, a dropped bomb), in front of whoever stands behind it.
   */
  readonly layer: "below" | "above" | "ground";
  /** A looping animation, or an icon from the `icons` atlas (an arrow). Swings draw their own arc. */
  readonly sprite?: { readonly animation: string } | { readonly icon: string };
  /**
   * Stays upright as it flies instead of turning to face its way, mirrored when it flies left: a
   * ball whose animation already rolls.
   */
  readonly upright?: boolean;
  /** Spins as it flies, this many turns a second (a thrown star). */
  readonly spins?: number;
  /**
   * How it ends when it runs out without hitting: it fizzles (the default), or it drops and `rolls`
   * on a little, lies there, and pixelates away (a thrown ball). One with a shadow lands instead.
   */
  readonly spent?: "fizzles" | "rolls";
  readonly tint?: string;
  /** The light it gives off at night: a color and how far it reaches, in pixels. */
  readonly light?: { readonly color: string; readonly radius: number };
  readonly fades?: boolean;
  /** A swing that sets the weapon alight for a moment with this element, as an elemental weapon. */
  readonly weaponElement?: ItemEffect;
  /**
   * A bomb dropped on the ground (a burst with a fuse): its icon from the `icons` atlas, the tint
   * of the cloud it bursts into, and whether it goes up in a fiery blast first.
   */
  readonly dropped?: {
    readonly icon: string;
    readonly cloudTint: string;
    readonly explodes?: boolean;
  };
  /** Casts a faint copy of its sprite on the ground below it as it flies, at the caster's feet. */
  readonly shadow?: boolean;
  readonly sound?: string;
}
