/**
 * Every game event and its payload, in one place.
 * Payloads are plain data (ids, numbers, strings), never entity objects, so any feature can
 * react to an event without reaching into another feature's internals.
 */
import type { Box, Shape } from "./movement";

/** A mob died. Handled by stats (experience) now; loot and quests will subscribe later. */
export interface MobKilledEvent {
  /** Who landed the killing blow. */
  killerId: string;
  killerLevel: number;
  killerMagicFind: number;
  /** The killer's party, if any. */
  partyId?: string | null;
  /** Characters that share the kill: the killer's party members in the same room, or just the killer. */
  recipientIds: string[];
  mobId: string;
  mobName: string;
  mobLevel: number;
  /** Worth no experience (harmless critters). */
  noExp?: boolean;
  roomName: string;
  x: number;
  y: number;
}

/** A character lost hp to another one. NPCs gain threat from it. */
interface CharacterDamagedEvent {
  victimId: string;
  /** A player's id is their socket id, so this finds players and NPCs alike. */
  attackerId: string;
  amount: number;
}

/**
 * A character went for a foe: a swing, shot or spell reached them, hit or not (missed, blocked,
 * dodged, or for nothing). A player's and a party member's helpers join in on it.
 */
interface CharacterStruckEvent {
  victimId: string;
  attackerId: string;
}

/**
 * An NPC set its sights on someone new: it locked on to `targetId` (a player's socket id or an
 * NPC's id). Their helpers (pets, party adventurers) join in before it lands a blow.
 */
interface NpcTargetedEvent {
  npcId: string;
  targetId: string;
}

/** A buff ran out on its own (not dispelled, not on death). Its `onExpire` hook runs from this. */
interface BuffExpiredEvent {
  name: string;
  /** Who wore it: a player's socket id or an NPC's id. */
  wearerId: string;
  /** Who put it on them, filed the same way, if anyone. */
  casterId?: string;
  level: number;
}

/**
 * A player or NPC swung (or used an attack ability). `characterId` is a player's socket id or an
 * NPC's id. The swinger's own client already drew it, so it is shown to everyone else.
 */
interface CharacterAttackedEvent {
  characterId: string;
  roomName: string;
  /** Which hand, 1 or 2. */
  count: number;
  direction?: string;
  castAngle?: number;
  abilitySlot?: string | number;
  /** The shot it loosed, if it flies. */
  shotId?: string;
  pierces?: number;
}

/** A player or NPC cast an instant spell. Its own client already drew it. */
interface CharacterCastEvent {
  characterId: string;
  roomName: string;
  abilitySlot: string | number;
  castAngle: number;
  /** The shot it loosed, if it flies on its own. */
  shotId?: string;
}

/**
 * A player or NPC began something that lands in `castMs`: a timed spell, or an NPC's windup before
 * a swing (`kind: "attack"`). A charged one holds full until let go.
 */
interface CharacterCastStartedEvent {
  characterId: string;
  roomName: string;
  kind: "attack" | "cast";
  castMs: number;
  isCharged?: boolean;
  /** Socket id of the player it is aimed at, if any. */
  targetId?: string;
  abilitySlot?: string;
}

/** A character started a dodge roll along `angle` (radians). */
interface CharacterRolledEvent {
  characterId: string;
  roomName: string;
  angle: number;
}

/** A cast or windup was called off, so it never lands. */
interface CharacterCastCancelledEvent {
  characterId: string;
  roomName: string;
}

/** A timed spell finished casting and fired. */
interface CharacterCastLandedEvent {
  characterId: string;
  roomName: string;
  abilitySlot: string | number;
  castAngle: number;
  /** A dual-wielder's second swipe of a weapon spell: drawn only, the cast already ended. */
  isFollowUp?: boolean;
  /** The shot it loosed, if it flies on its own. */
  shotId?: string;
}

/** A character's hp or mp changed by `amount` (a cost paid, say). */
interface CharacterStatChangedEvent {
  characterId: string;
  roomName: string;
  type: string;
  amount: number;
}

/** What a character carries changed, so a player's save is due. */
interface CharacterCarryChangedEvent {
  characterId: string;
}

/** A character got gold from a pile on the ground: one they picked up, or their party's share of it. */
interface CharacterGoldFoundEvent {
  characterId: string;
  amount: number;
  /** Tell them in chat; off for piles placed without a grab message. */
  announce: boolean;
}

/** A player or NPC picked loot up off the ground. `loot` is a plain copy of it as it lay. */
interface CharacterLootGrabbedEvent {
  characterId: string;
  roomName: string;
  loot: { id: string } & Record<string, unknown>;
}

/** A dead NPC came back at its spawn point. */
/** An NPC left for a while (outside its actor's `active` times): hidden, not killed. */
interface NpcWentAwayEvent {
  npcId: string;
  roomName: string;
}

interface NpcRespawnedEvent {
  npcId: string;
  roomName: string;
  x: number;
  y: number;
  /** Wall clock time of the respawn. */
  at: number;
}

/** A spell hit someone: the shapes the server compared, for drawing while debugging. */
interface SpellHitShapesEvent {
  roomName: string;
  spell: Shape;
  victim: Box;
}

/** A spell that lies in the world (a smoke bomb) was put down at `x`, `y`: where it really is. */
interface SpellPlacedEvent {
  roomName: string;
  /** The spell's own id, as its cast named it to every client. */
  spellId: string;
  x: number;
  y: number;
}

/** A strikable spell (a smoke bomb) was struck by a swing and flies off at `vx`, `vy` px/s. */
interface SpellStruckEvent {
  roomName: string;
  /** The spell's own id, as its cast named it to every client. */
  spellId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** How far it flies before it stops and lies there again, px. */
  range: number;
  /** The arrow or bolt that struck it and stuck in it (it didn't pierce): its shot id. */
  stuckShotId?: string;
}

/** A dropped bomb went off at `x`, `y`: its fuse ran out, or it flew into a foe. */
interface FuseBombBurstEvent {
  roomName: string;
  spellId: string;
  x: number;
  y: number;
}

/** A player was shoved by a hit: their own client plays the shove (see `rules/movement/knockback.ts`). */
interface PlayerKnockedBackEvent {
  socketId: string;
  /** Which way it pushes, in radians. */
  angle: number;
}

export interface GameEvents {
  mobKilled: MobKilledEvent;
  characterDamaged: CharacterDamagedEvent;
  characterStruck: CharacterStruckEvent;
  npcTargeted: NpcTargetedEvent;
  characterAttacked: CharacterAttackedEvent;
  characterCast: CharacterCastEvent;
  characterCastStarted: CharacterCastStartedEvent;
  characterCastCancelled: CharacterCastCancelledEvent;
  characterRolled: CharacterRolledEvent;
  characterCastLanded: CharacterCastLandedEvent;
  characterStatChanged: CharacterStatChangedEvent;
  characterInventoryChanged: CharacterCarryChangedEvent;
  characterGoldChanged: CharacterCarryChangedEvent;
  characterLootGrabbed: CharacterLootGrabbedEvent;
  characterGoldFound: CharacterGoldFoundEvent;
  /** A keeper's shelves changed (something sold), so everyone browsing them needs the new stock. */
  shopStockChanged: { npcId: string };
  /** A character was moved to another room, or another spot in its own (a door, a respawn). */
  /** An NPC put on different gear: its room redraws it. */
  npcGearChanged: { npcId: string; roomName: string };
  /** A growing NPC levelled up from its kills. */
  npcLeveled: { npcId: string; roomName: string };
  characterMovedRoom: { characterId: string; fromRoom: string; toRoom: string; isRespawn: boolean };
  npcRespawned: NpcRespawnedEvent;
  npcWentAway: NpcWentAwayEvent;
  /** An owned NPC left far behind appeared beside its owner, in the same room. */
  npcWarped: NpcRespawnedEvent;
  spellHitShapes: SpellHitShapesEvent;
  spellPlaced: SpellPlacedEvent;
  spellStruck: SpellStruckEvent;
  fuseBombBurst: FuseBombBurstEvent;
  buffExpired: BuffExpiredEvent;
  playerKnockedBack: PlayerKnockedBackEvent;
}
