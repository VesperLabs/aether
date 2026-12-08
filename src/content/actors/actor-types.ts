import type { BiomeId } from "./biomes";
import type { MaterialDrop } from "./material-drops";
import type { BodyData, BodyId } from "../bodies/bodies";
import type { DropEntry } from "../items/drop-rates";
import type { ItemRef } from "../items/item-refs";
import type { ActorBehaviors } from "./behaviors";
import type { QuestId } from "../quests/quest-list";
import type { CharClass, StatName } from "../stats";
import type { Season } from "../maps/seasons";
import type { ForgeCraft } from "../items/forge-craft";

interface TexturedLook {
  readonly texture: string;
  readonly tint?: string;
}

export interface MobProfile {
  readonly userName: string;
  readonly race: BodyId;
  readonly gender?: "male" | "female";
  readonly tint?: string;
  /**
   * Each spawn rolls its own look (gender, skin, face, hair, whiskers) from what players can pick:
   * a crowd of adventurers rather than one face. It keeps that look through respawns.
   */
  readonly randomLook?: boolean;
  /** Each spawn rolls a given name for its gender (`ADVENTURER_NAMES`) over `userName`. */
  readonly randomName?: boolean;
  /** Colors it may come in: each spawn picks one at random (butterflies). A map's `tint` wins. */
  readonly tints?: readonly string[];
  readonly scale?: number;
  readonly face?: TexturedLook;
  readonly hair?: TexturedLook;
  readonly whiskers?: TexturedLook;
}

type MobEquipment = {
  readonly [
    slot in
      | "handLeft"
      | "handRight"
      | "helmet"
      | "accessory"
      | "armor"
      | "pants"
      | "boots"
      | "gloves"
  ]?: ItemRef | null;
};

/** Ability slots "1" to "5" hold a spell item. */
type MobAbilities = { readonly [slot in "1" | "2" | "3" | "4" | "5"]?: ItemRef };

interface ShopEntry {
  readonly item: ItemRef;
  /** How many a stackable sells per game day. Gear always sells one a day, rolled fresh. */
  readonly stock: number;
  /** The odds, 0 to 1, it's on the shelves on a given day; unset, always. */
  readonly chance?: number;
}

/** What players see when they talk to an actor, by topic. */
interface ActorDialogues {
  readonly greet?: string;
  readonly quests?: string;
  readonly shop?: string;
  readonly home?: string;
  readonly spellcraft?: string;
  readonly forge?: string;
  readonly smelt?: string;
  readonly ring?: string;
  readonly amulet?: string;
}

/**
 * When an actor is about. Unset parts never keep it away: no `seasons` is every season, no `hours`
 * every hour.
 */
export interface ActiveTimes {
  /** The seasons it's out in, by its map's season (a map pinned to winter is always winter). */
  readonly seasons?: readonly Season[];
  /** From and to hour of the day, 0 to 24; `[20, 6]` wraps past midnight. */
  readonly hours?: readonly [from: number, to: number];
  /** Shelters from showers and storms: away while anything falls on its map. */
  readonly fairWeather?: boolean;
}

/**
 * Anything in the world that isn't a player: a crab, a shopkeeper, a pet. There are no kinds of
 * actor; what one does comes from the parts it has. `dialogues` lets players talk to it, `shop`
 * sells, `quests` hands them out, `drops` is its loot, and `behaviors` say how it moves and fights.
 */
export interface ActorDefinition {
  /** A line or two of lore shown in the wiki. */
  readonly flavor: string;
  readonly charClass: CharClass;
  /**
   * Each spawn rolls its own class instead, starting with that class's weapon and spell, as a new
   * player does (adventurers). `charClass` is then only what the wiki shows.
   */
  readonly randomClass?: boolean;
  /**
   * Starts with a new player's stats instead of a monster's, and dies like one: no loot table or
   * world drop, only a share of the gold it carries (adventurers).
   */
  readonly playerLike?: boolean;
  readonly profile: MobProfile;
  /** A boss: several times the hp of a plain monster of its level. */
  readonly boss?: boolean;
  readonly baseStats: { readonly level: number } & { readonly [K in StatName]?: number };
  readonly abilities?: MobAbilities;
  readonly equipment?: MobEquipment;
  /**
   * `noWorldDrops` drops only its own `drops`, never random loot. `catchable: false` can't be caught
   * in a ball (keepers the game needs): it always breaks free. `noExp` is worth no experience.
   */
  readonly state?: {
    readonly noWorldDrops?: boolean;
    readonly catchable?: boolean;
    readonly noExp?: boolean;
  };
  /** When it's out in the world; the rest of the time it's away: hidden and out of reach. */
  readonly active?: ActiveTimes;
  /** What it does, merged over the defaults (see `behaviors.ts`). */
  readonly behaviors?: ActorBehaviors;
  /** Where it can go, when not where its body can (the body file's `habitat`). */
  readonly habitat?: BodyData["habitat"];
  /** Items it can drop when it dies. */
  readonly drops?: readonly DropEntry[];
  /** Where it lives: what crafting materials it drops (see `BIOMES`), at its level's grade. */
  readonly biome?: BiomeId;
  /** Its own odds for a material kind, over its biome's. */
  readonly materials?: readonly MaterialDrop[];
  readonly dialogues?: ActorDialogues;
  readonly shop?: readonly ShopEntry[];
  readonly quests?: readonly QuestId[];
  /** Where players who set their home here respawn. */
  readonly home?: { readonly x: number; readonly y: number };
  /** Merges two copies of a spell into one of the next tier. */
  readonly spellcraft?: boolean;
  /**
   * Raises gear of its craft one rarity, a mod slot at a time, up to pristine, for gold: a smith
   * metal and wood, a tailor hide and cloth.
   */
  readonly forge?: ForgeCraft;
  /** Smelts ore into ingots, two to one, for gold. */
  readonly smelt?: boolean;
  /** Sets a gem in a bar: a ring or an amulet of the gem's family, for gold. */
  readonly jewelcraft?: boolean;
  /** Plays instead of the map's music while a player is talking to it. */
  readonly music?: string;
}
