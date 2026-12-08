import type { BodyHabitat } from "../bodies/bodies";
import type { MapName } from "../maps/renamed-maps";

/*
 * What an actor can do, each with its options. Every actor starts with `DEFAULT_BEHAVIORS`; its
 * own `behaviors` merge over them and `false` turns one off. How it fights comes from what it
 * carries (weapons, spells, charges); these only tune it. Talking, following a leader or owner, and
 * getting home when stuck or pulled too far are built in, from its parts, never listed here.
 */

interface FightOptions {
  /** `onSight` goes after foes in aggro range; `whenHit` (default) only fights back. */
  readonly starts?: "onSight" | "whenHit";
  /** Backs off when a foe closes in, and holds at its longest spell's range between casts. Default: on when it holds a ranged weapon. */
  readonly keepAway?: boolean;
  /** Limps away once, for a few seconds, when its hp drops below this share of max. */
  readonly fleeBelow?: number;
  /** Fires across walls and water (fish) instead of moving for a clear shot. */
  readonly shootsOverWalls?: boolean;
  /**
   * How far it charges each attack, 0 to 1, looping: `[0.2, 0.2, 1]` is two quick jabs then a
   * heavy. As for players, a charge winds up for that share of the charge time and hits that far
   * from min to max damage. Default: `DEFAULT_NPC_CHARGE`.
   */
  readonly charge?: readonly number[];
}

interface WanderOptions {
  /** Walks back once it strays this far from home, px. Default: `DEFAULT_WANDER_RADIUS`. */
  readonly radius?: number;
}

/** How far an actor wanders from home unless its `wander` says otherwise, px. */
export const DEFAULT_WANDER_RADIUS = 240;

interface GuardOptions {
  /** Where it stands. Default: where it spawned. */
  readonly at?: { readonly x: number; readonly y: number };
}

interface SkittishOptions {
  /** Takes off when a player comes this close, px. Default: `SKITTISH_RANGE`. */
  readonly range?: number;
  /** Lands at the latest this long after it was last scared, even short of its spot, ms. Default: `SKITTISH_CALM_MS`. */
  readonly calmMs?: number;
  /** Where it goes while scared (a bird takes to the `air`), back to its first habitat once calm. */
  readonly to?: BodyHabitat;
  /** How fast it gets away, as a share of its walk speed. Default: `SKITTISH_SPEED_RATIO`. */
  readonly speed?: number;
}

/*
 * The opt-in behaviors below are in no actor's defaults. An NPC without them costs exactly what it
 * did: the brain never scores them and nothing senses for them.
 */

interface GrowOptions {
  /** Stops levelling here. Default: no cap. Growth is not saved: a respawn or restart resets it. */
  readonly maxLevel?: number;
}

interface HuntOptions {
  /** Goes after mobs this close, px. Default: `DEFAULT_HUNT_RANGE`. */
  readonly range?: number;
  /**
   * Out of a fight below this share of its max hp, it stops hunting and rests to heal (fighting
   * back if attacked) until it's back to `restUntil`. 0 never rests. Default: `DEFAULT_HUNT_REST`.
   */
  readonly restBelow?: number;
  /** The share of its max hp it rests up to before hunting again. Default: `DEFAULT_HUNT_REST`. */
  readonly restUntil?: number;
  /**
   * How many other hostile mobs may stand near a mob for it to go after that one: more, and it
   * picks a lonelier one rather than pull a pack. Default: `DEFAULT_HUNT_CROWD`.
   */
  readonly maxCrowd?: number;
}

/** A hunter takes on a mob with at most this many other hostile mobs near it, and how near counts, px. */
export const DEFAULT_HUNT_CROWD = { max: 1, range: 96 };

/** How far a hunter looks for mobs unless its `hunt` says otherwise, px. */
export const DEFAULT_HUNT_RANGE = 160;
/** When a hunter stops to heal, and how far it heals first, as shares of its max hp. */
export const DEFAULT_HUNT_REST = { below: 0.7, until: 0.9 };

interface LootOptions {
  /** Walks to drops this close, px. Default: `DEFAULT_LOOT_RANGE`. */
  readonly range?: number;
  /** What it picks up: `all` (default), only `gold`, or items of these types (`stackable`, `sword`…). */
  readonly take?: "all" | "gold" | readonly string[];
}

/** How far a looter looks for drops unless its `loot` says otherwise, px. */
export const DEFAULT_LOOT_RANGE = 200;

interface TradeOptions {
  /** Goes to sell once its bag is `full` (default), or once it carries this many items. */
  readonly sellWhen?: "full" | number;
}

interface TravelOptions {
  /** The maps it walks between, in order and looping, or `roam` to pick a door at random. */
  readonly route: readonly MapName[] | "roam";
  /** How long it stays in each map before moving on, ms. Default: `DEFAULT_TRAVEL_STAY`. */
  readonly stay?: number;
}

interface SummonOptions {
  /** The actor it calls in (a boss's brood): they appear beside it and fight with it. */
  readonly actor: string;
  /** At most this many of them alive at once. Default: `DEFAULT_SUMMON_MAX`. */
  readonly max?: number;
  /** How long between calls, ms. Default: `DEFAULT_SUMMON_EVERY`. */
  readonly every?: number;
}

/** How many summons a summoner keeps up unless its `summon` says otherwise. */
export const DEFAULT_SUMMON_MAX = 3;
/** How long a summoner waits between calls unless its `summon` says otherwise, ms. */
export const DEFAULT_SUMMON_EVERY = 8_000;

/** How long a traveller stays in a map unless its `travel` says otherwise, ms. */
export const DEFAULT_TRAVEL_STAY = 60_000;

export interface BehaviorOptions {
  /** Fights foes. `false` never fights, not even back (training dummies). */
  fight: FightOptions;
  /** Ambles about near home. */
  wander: WanderOptions;
  /** Holds a spot, facing down: shopkeepers, guards. */
  guard: GuardOptions;
  /** Flees anyone who comes near, taking to another habitat if it has one (birds take off). */
  skittish: SkittishOptions;
  /** Gains exp from what it kills and levels up, as a player does. */
  grow: GrowOptions;
  /**
   * Goes after mobs on sight, as an adventurer would. Hunters share a side of their own: mobs fight
   * back, as does any player who hits one, but hunters never fight each other.
   */
  hunt: HuntOptions;
  /** Picks up drops near it, any drop at all, players' too. Keeps them through death, as a player does. */
  loot: LootOptions;
  /**
   * Puts on what it picks up when it's stronger (costs more) than what it wears in that slot, and
   * it meets the item's requirements. Only like for like: a sword for a sword, never a bow. Needs `loot`.
   */
  equip: Record<string, never>;
  /**
   * Takes kill quests from keepers, hunts what they ask for (travelling to where it lives, with
   * `travel`) and turns them in for the rewards. Needs `hunt`.
   */
  quest: Record<string, never>;
  /**
   * Joins a player who asks (`/recruit`) for a while: it follows them and fights their fights, its
   * kills theirs, until they `/dismiss` it or leave. Then it goes back to what it was doing.
   */
  party: Record<string, never>;
  /** Sells what it looted to the nearest shopkeeper in its room. Needs `loot`. */
  trade: TradeOptions;
  /** Walks through doors from map to map along its route. */
  travel: TravelOptions;
  /**
   * In a fight, calls in helpers of `actor` beside it, up to `max` alive at once. They follow it
   * and fight its foes, never respawn, and vanish when it dies or gives up the fight.
   */
  summon: SummonOptions;
  /** Says what it's doing over its head as it does it, with an icon: `&coin buying` at a shop. */
  narrate: Record<string, never>;
}

/** The behaviors each one needs alongside it. */
export const BEHAVIOR_NEEDS: { readonly [K in BehaviorId]?: readonly BehaviorId[] } = {
  trade: ["loot"],
  equip: ["loot"],
  quest: ["hunt"],
};

export type BehaviorId = keyof BehaviorOptions;

/** An actor's behaviors: options per behavior, `false` to drop a default. */
export type ActorBehaviors = { readonly [K in BehaviorId]?: BehaviorOptions[K] | false };

/** What every actor does unless its `behaviors` say otherwise. */
export const DEFAULT_BEHAVIORS: ActorBehaviors = { fight: {}, wander: {} };
