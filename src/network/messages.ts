import type { BuiltItem, Season } from "@/content";
import type { Weather } from "@/rules/weather";
import type { BuffCharacterWire, FullCharacterWire } from "./sync/character-state";
import type { RoomStatuses } from "./sync/statuses";
import type { EffectWire } from "./sync/effects";
import type { Box, Shape } from "@/rules/movement";
import type { Party, PartyUpdatePayload } from "@/rules/party";
import type { ControlScheme } from "@/rules/world";

/*
 * Everything the server sends to clients.
 */

/** Ground loot, as the server world keeps it. */
export type LootMessage = Loot;

export interface RoomStateMessage {
  players: FullCharacterWire[];
  npcs: FullCharacterWire[];
  loots: LootMessage[];
  /** What is in flight right now: see `sync/effects`. */
  effects?: EffectWire[];
  /** The world's season; each map shows it or its own (see `mapSeason`). */
  season: Season;
  /** The hour of the day, 0 to 24; clients run it on themselves (see `hourAfter`). */
  hour: number;
  /** The sky over outdoor maps, and the wind its clouds drift on. */
  weather: Weather;
  /** The world's time when this was sent (ms): clients keep their own in step for the clouds. */
  now: number;
}

/**
 * What a chat line is, which sets its color. Pick by what it means to the player:
 * - `chat`: a player talking (has `from`)
 * - `party`: party chat, invites and joins
 * - `system`: the game telling you something (spawn point set, a command's answer)
 * - `whisper`: private, between two players
 * - `yell`: reaches every room
 * - `emote`: a player acting something out; `message` already starts with their name
 * - `reward`: something good happened to you (level up, loot)
 * - `error`: what you tried didn't work
 */
export type ChatMessageType =
  | "chat"
  | "party"
  | "whisper"
  | "yell"
  | "emote"
  | "system"
  | "reward"
  | "error";

/** One chat line. `message` is plain text, never HTML: anything rich gets its own field. */
export interface ChatMessage {
  from?: string;
  /** Who a whisper you sent went to. */
  to?: string;
  type: ChatMessageType;
  message: string;
  /** Items the text names as `[Item Name]`, shown with their tooltip. */
  links?: BuiltItem[];
  timestamp?: number;
}

/** A party, as the party rules keep it. */
export type PartyMessage = Party;

export interface HitMessage {
  type: string;
  isCritical?: boolean;
  /** Landed from behind with a backstab readied: its icon shows by the number. */
  isBackstab?: boolean;
  /** Taken from `from` and given to `to` by an attack's steal stats. */
  isDrain?: boolean;
  /** A death that was a catch: the body goes into a ball instead of dissolving. */
  isCaught?: boolean;
  amount?: number;
  buffName?: string;
  elements?: string[];
  from: string;
  to: string;
  /** The flying shot that carried it, and where it touched them, from their feet. */
  shot?: { id: string; x: number; y: number };
}

interface UserSettingsMessage {
  playMusic: boolean;
  /** 0 to 1 slider position, see `musicGain` */
  musicVolume: number;
  playSfx: boolean;
  /** 0 to 1 slider position */
  sfxVolume: number;
  /* Kept once for desktop and once for mobile (`…OnMobile`), unset until chosen: see
   * client/net/device-settings.ts */
  showMinimap?: boolean;
  showMinimapOnMobile?: boolean;
  controlScheme?: ControlScheme;
  controlSchemeOnMobile?: ControlScheme;
  videoChat: boolean;
  charLevels: boolean;
  screenShake: boolean;
}

/** What `GET /players/lookup` tells the login form: a character's look, never account data. */
export type LoginCharacter = Partial<
  Pick<FullCharacterWire, "charClass" | "profile" | "equipment" | "activeItemSlots">
> & { level?: number };

export interface ServerToClientEvents {
  /* Auth */
  formError: (payload: { error: string }) => void;
  /** First message after login, respawn and door travel: the whole room. */
  heroInit: (
    state: RoomStateMessage & {
      socketId: string;
      userSettings?: UserSettingsMessage;
      /** Sent on login: whether cheat chat commands are on. */
      cheats?: boolean;
    },
    meta?: { isLogin?: boolean; isRespawn?: boolean },
  ) => void;

  /** The player's account just got the admin role, which turns cheat chat commands on. */
  cheatsChanged: (on: boolean) => void;
  /** Answers `/logout`: the client forgets its login and goes back to the login screen. */
  loggedOut: () => void;
  /** The room an observer asked to watch, whole. */
  roomObserved: (state: RoomStateMessage & { roomName: string }) => void;

  /* World */
  /** The world moved into a new season. */
  seasonChanged: (season: Season) => void;
  /** The sky or the wind turned, by the forecast or by `/weather`. */
  weatherChanged: (weather: Weather) => void;
  /** The clock was set to a new hour (by `/time`); it runs on from there. */
  hourSet: (hour: number) => void;
  /** Every character's position in the room, every tick. Each stands alone: see `network/sync/poses`. */
  poses: (poses: ArrayBuffer) => void;
  /** Characters whose state flags or vitals changed this tick. */
  statuses: (statuses: RoomStatuses) => void;
  playerJoin: (
    player: FullCharacterWire,
    meta?: { isLogin?: boolean; isRespawn?: boolean },
  ) => void;
  /** A character left the room or the game. */
  remove: (socketId: string) => void;
  /** The server rejected the hero's reported position: snap back to this one. */
  positionCorrection: (position: { x: number; y: number }) => void;
  /** A hit shoved the hero along `angle` (radians): play the knockback. */
  knockedBack: (payload: { angle: number }) => void;
  playerUpdate: (player: FullCharacterWire, meta?: { didLevel?: boolean }) => void;
  buffUpdate: (payload: {
    /** Buff changes from the tick, or whole characters when a party member levels. */
    players?: Array<BuffCharacterWire | FullCharacterWire>;
    npcs?: BuffCharacterWire[];
    playerIdsThatLeveled?: string[];
    /** NPCs that grew a level (adventurers), to play the level up on them. */
    npcIdsThatLeveled?: string[];
  }) => void;
  lootSpawned: (payload: {
    loot: LootMessage;
    npcId?: string | null;
    playerId?: string | null;
  }) => void;
  /** Ground loot timed out: clients remove it. */
  lootExpired: (id: string) => void;
  lootGrabbed: (payload: {
    /** Who took it: a player's socket id or an NPC's id. */
    id: string;
    loot: LootMessage;
    player: FullCharacterWire;
  }) => void;
  npcServices: (payload: {
    npcId: string;
    services: NpcServices;
    playerQuests: FullCharacterWire["quests"];
    /** A keeper with a shop: real ms until its shelves restock. */
    restockInMs?: number;
  }) => void;
  /** A keeper's shelves changed: something sold out or it restocked. */
  npcShop: (payload: { npcId: string; shop: NpcServices["shop"]; restockInMs?: number }) => void;
  respawnNpc: (payload: { id: string; x: number; y: number }) => void;
  /** An NPC left for a while (a butterfly at dusk); `respawnNpc` brings it back. */
  npcAway: (payload: { id: string }) => void;
  /** An owned NPC left far behind jumped to its owner, in the same room. */
  warpNpc: (payload: { id: string; x: number; y: number }) => void;
  /** An NPC appeared after the room was sent (a cheat spawned it). */
  npcJoin: (npc: FullCharacterWire) => void;
  /** An NPC left the world for good. */
  npcRemove: (id: string) => void;
  /** A spell that lies in the world (by the id its cast named) was really put down at `x`, `y`. */
  spellPlaced: (payload: { spellId: string; x: number; y: number }) => void;
  /** A spell lying in the world was struck at `x`, `y`: it flies off at `vx`, `vy` px/s for `range` px. */
  spellStruck: (payload: {
    spellId: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    /** How far it flies before it stops and lies there again, px. */
    range: number;
    /** The arrow or bolt that struck it and stuck in it (it didn't pierce): its shot id. */
    stuckShotId?: string;
  }) => void;
  /** A dropped bomb went off at `x`, `y`. */
  fuseBombBurst: (payload: { spellId: string; x: number; y: number }) => void;
  /** Debug only: the shapes the server compared when a spell hit. */
  spellHitShapes: (payload: { spell: Shape; victim: Box }) => void;

  /* Combat */
  /*
   * Every character's actions share one set of messages: `id` is a player's socket id or an NPC's
   * id, and the client finds the sprite either way.
   */
  /** A swing, or an attack ability. Not sent to the swinger, whose client drew it already. */
  characterAttack: (payload: {
    id: string;
    count?: number | null;
    direction?: string | null;
    castAngle?: number | null;
    abilitySlot?: number | string | null;
    /** The shot it loosed, if it flies: its hits name it (`HitMessage.shot`). */
    shotId?: string;
    /** A shot whose pierce went off: how many foes it goes on through before it sticks. */
    pierces?: number;
  }) => void;
  /** An attack or instant cast of this player's (by the `shotKey` it sent) loosed a shot: its id and its pierce. */
  shotFired: (payload: { shotKey: number; shotId: string; pierces?: number }) => void;
  /** Another player started a dodge roll along `angle` (radians). */
  playerDodge: (payload: { socketId: string; angle: number }) => void;
  /** An instant spell. Not sent to the caster, whose client drew it already. */
  characterCastSpell: (payload: {
    id: string;
    abilitySlot?: number | string | null;
    castAngle?: number | null;
    /** The shot it loosed, if it flies: its hits name it (`HitMessage.shot`). */
    shotId?: string;
  }) => void;
  /**
   * A timed spell, or an NPC's windup before a swing (`kind: "attack"`), began: it lands in `castMs`
   * unless cancelled. A charged one holds full until let go.
   */
  characterCastStarted: (payload: {
    id: string;
    kind: "attack" | "cast";
    castMs: number;
    isCharged?: boolean;
    targetId?: string;
    abilitySlot?: string;
  }) => void;
  characterCastCancelled: (payload: { id: string }) => void;
  /** A timed spell finished casting and fired. */
  characterCastLanded: (payload: {
    id: string;
    abilitySlot: number | string;
    castAngle: number;
    /** A dual-wielder's second swipe of a weapon spell: drawn only, the cast already ended. */
    isFollowUp?: boolean;
    /** The shot it loosed, if it flies: its hits name it (`HitMessage.shot`). */
    shotId?: string;
  }) => void;
  /** Something started in flight in the room: a spell on its own. */
  effectStarted: (effect: EffectWire) => void;
  /** A character's hp or mp changed by `amount`. The total itself comes with the tick (`v`). */
  characterStatChanged: (payload: { id: string; type: string; amount: number }) => void;
  assignDamage: (hits: HitMessage[]) => void;

  /* Social */
  /** Chat and system messages. Called without a payload when there is nothing to say. */
  message: (message?: ChatMessage) => void;
  partyInvite: (payload: { inviter: FullCharacterWire; partyId: string }) => void;
  partyUpdate: (payload: PartyUpdatePayload) => void;
  /** Your party members in other rooms, about once a second while the party is split up. */
  partyMembers: (members: FullCharacterWire[]) => void;
  /** Everyone you could invite from any room (players online, free adventurers), answering `listPlayers`. */
  onlinePlayers: (players: FullCharacterWire[]) => void;

  /* Settings and video chat */
  updateUserSetting: (payload: { name: string; value: unknown }) => void;
  connectPeer: (payload: { peerId: string; socketId: string }) => void;
}

/** How the server's tick loop kept up over the last few seconds. Answers the client's `latency` ping. */
export interface ServerHealthMessage {
  /** The tick interval it aims for, ms. */
  targetTickMs: number;
  /** Longest wait between two ticks, ms. Well over `targetTickMs` means the server stalled. */
  maxTickGapMs: number;
  /** Longest time one tick took to run, ms. */
  maxTickWorkMs: number;
  /** Event loop delay (GC, CPU throttling), ms. */
  loopDelayP99Ms: number;
  loopDelayMaxMs: number;
  playersOnline: number;
  upTimeMs: number;
}
