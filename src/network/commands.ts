import { z } from "zod";
import { PET_SLOTS } from "@/rules/capture";
import {
  faceTextures,
  genders,
  hairTextures,
  hairTints,
  skinTints,
  whiskersTextures,
} from "@/content";
import type { ServerHealthMessage } from "./messages";

/*
 * Everything a client may send to the server. One zod schema per command; the types come from the
 * schemas. The server drops a payload that does not match (see server/net/dispatcher.ts).
 *
 * The schemas are as permissive as the server code behind them: fields that the server tolerates
 * missing are optional, so no message the client sends today is rejected.
 */

const slotKey = z.union([z.number(), z.string()]);
const text = z.string().nullish();
const amount = z.union([z.number(), z.string()]).nullish();

/** The item a client points at. Only the id is trusted; the server looks the item up itself. */
const itemRef = z.looseObject({
  id: z.string().nullish(),
  base: z.string().nullish(),
  items: z.array(z.unknown()).nullish(),
});

/** One end of an inventory move. */
const itemSlot = z.looseObject({
  location: z.string().nullish(),
  slot: slotKey.nullish(),
  bagId: z.string().nullish(),
  amount,
});

const spellSlot = z.union([z.number(), z.string()]).nullish();

/** A choice from one of the profile screen's option lists; anything else is refused. */
const lookOption = (options: readonly [string, ...string[]]) => z.enum(options).optional();

export const commands = {
  /* Auth */
  demoLogin: z
    .object({ charClass: z.string().nullish(), gender: z.enum(genders).optional() })
    .optional(),
  /** Log in with the one-time ticket from logging in on the wiki. */
  ticketLogin: z.object({ ticket: z.string() }),
  /** Watch a room without a character, from behind the login screen. */
  observe: z.object({ roomName: z.string() }),
  /** Back from a hidden tab: send the hero's room whole again, to draw from instead of replaying what was missed. */
  resyncRoom: z.unknown(),
  /** The payload is an acknowledgement callback, which the server calls right away. */
  latency: z.custom<(health: ServerHealthMessage) => void>((value) => typeof value === "function"),

  /* Combat */
  attack: z
    .object({
      count: z.number().nullish(),
      direction: text,
      castAngle: z.number().nullish(),
      abilitySlot: spellSlot,
      /** The client's own number for this attack, echoed in `shotFired` to name its shot. */
      shotKey: z.number().int().nullish(),
      /** How long the client timed the charge; the server caps it by its own (`trustHeldMs`). */
      heldMs: z.number().nonnegative().nullish(),
    })
    .optional(),
  castSpell: z
    .object({
      abilitySlot: spellSlot,
      castAngle: z.number().nullish(),
      /** The client's own number for this cast, echoed in `shotFired` to name its shot. */
      shotKey: z.number().int().nullish(),
    })
    .optional(),
  /**
   * Begins a spell with a cast time. A charged one (it does damage) fills until `releaseCast`; any
   * other fires at the player's aim when its time is up.
   */
  startCast: z.object({ abilitySlot: z.union([z.number(), z.string()]) }),
  /* The payload is ignored: it calls off whatever the player is casting. */
  cancelCast: z.unknown(),
  /** Lets go of a charged spell: it fires at `castAngle`, held `heldMs` as capped by the server's timing. */
  releaseCast: z.object({
    castAngle: z.number().optional(),
    heldMs: z.number().nonnegative().nullish(),
  }),
  /** Roll along `angle` (radians). */

  /* Movement and state */
  playerInput: z.object({
    x: z.number(),
    y: z.number(),
    vx: z.number(),
    vy: z.number(),
    /** Direction packed as a number, see `network/sync/net-wire.ts`. */
    d: z.number().optional(),
    direction: z.string().optional(),
    roomName: z.string().optional(),
  }),
  /** How far behind the server this client sees others (latency plus render delay), ms. */
  reportLag: z.object({ ms: z.number() }),
  changeDirection: z.object({
    direction: z.string().optional(),
    lastAngle: z.number().nullish(),
  }),
  updateState: z
    .object({
      isAiming: z.boolean().optional(),
      isHoldingAttack: z.boolean().optional(),
      aimingBall: z.string().nullable().optional(),
    })
    .strict(),
  enterDoor: z.string(),
  respawn: z.unknown(),
  /* The payload is ignored: the server uses the home of the keeper being talked to. */
  setSpawn: z.unknown(),

  /* Items */
  grabLoot: z
    .object({ lootId: z.string().optional(), direction: z.string().optional() })
    .optional(),
  dropItem: z
    .object({
      location: z.string().nullish(),
      bagId: z.string().nullish(),
      item: itemRef.nullish(),
      amount,
    })
    .optional(),
  /** Drops this much of the purse as a gold pile at the player's feet. */
  dropGold: z.object({ amount: z.number() }),
  moveItem: z.object({ to: itemSlot.nullish(), from: itemSlot.nullish() }).optional(),
  /** Two copies of a spell, by item id, merged into the next tier by the keeper being talked to. */
  mergeSpells: z.object({
    itemIds: z.tuple([z.string(), z.string()]),
    /** Where the new spell was dropped; the first free slot when unset or taken. */
    to: itemSlot.nullish(),
  }),
  /** Raises a carried or worn item one rarity at the forge keeper being talked to. */
  upgradeItem: z.object({
    itemId: z.string(),
    /** Where the forged piece was dropped; it stays where it was when unset or taken. */
    to: itemSlot.nullish(),
  }),
  /** Smelts the carried ore of this key into ingots at the smelting keeper being talked to. */
  smeltOre: z.object({
    oreKey: z.string(),
    /** How much of it to smelt at most; all that's carried when unset. */
    ore: z.number().int().positive().optional(),
    /** Where the ingots were dropped; with the ingots carried, else a free slot, when unset. */
    to: itemSlot.nullish(),
  }),
  /** Makes a ring or amulet of a carried bar and gem (none: a plain one) at the jeweller. */
  craftJewel: z.object({
    kind: z.enum(["ring", "amulet"]),
    barKey: z.string(),
    gemKey: z.string().nullish(),
    /** Where the piece was dropped; the first free slot when unset or taken. */
    to: itemSlot.nullish(),
  }),
  /** Throws an item (a pokeball) along `angle`. */
  throwItem: z.object({ location: z.string(), item: itemRef, angle: z.number() }),
  consumeItem: z.object({ location: z.string().nullish(), item: itemRef.nullish() }).optional(),
  /** Moves a pet between slots, swapping with what's there (into `active`: out). */
  movePet: z.object({ from: z.enum(PET_SLOTS), to: z.enum(PET_SLOTS) }),
  /** A double-click on a pet slot: stored swaps in to be active, active is stored. */
  swapPet: z.object({ slot: z.enum(PET_SLOTS) }),
  /** Lets the pet in a slot go for good. */
  releasePet: z.object({ slot: z.enum(PET_SLOTS) }),

  /** Picks choice `index` of the reward for reaching `level`. */
  claimLevelReward: z.object({
    level: z.number().int(),
    index: z.number().int().min(0).max(3),
  }),
  /** Spends a reroll dice to roll the reward for reaching `level` again. */
  rerollLevelReward: z.object({ level: z.number().int() }),

  /* Social */
  message: z
    .object({
      message: z.string().nullish(),
      /** Ids of the sender's items that the text links as `[Item Name]`. */
      items: z.array(z.string()).max(5).optional(),
    })
    .optional(),
  chatNpc: z.object({ npcId: z.string().optional() }).optional(),
  /** Closed the NPC's window: it stops talking to them, and stops facing them. */
  leaveNpc: z.unknown(),
  acceptQuest: z.string(),
  completeQuest: z.string(),
  inviteToParty: z.string(),
  partyAccept: z.string(),
  partyLeave: z.unknown(),
  /** The party's leader removes a member, by their id. */
  partyKick: z.string(),
  /** Asks for everyone online (`onlinePlayers`), to invite from any room. */
  listPlayers: z.unknown(),

  /* Profile and settings */
  updateProfile: z
    .object({
      userName: z.string().optional(),
      gender: lookOption(genders),
      tint: lookOption(skinTints),
      hair: z.object({ texture: lookOption(hairTextures), tint: lookOption(hairTints) }).optional(),
      face: z.object({ texture: lookOption(faceTextures) }).optional(),
      whiskers: z
        .object({ texture: lookOption(whiskersTextures), tint: lookOption(hairTints) })
        .optional(),
    })
    .optional(),
  updateUserSetting: z.object({ name: z.string(), value: z.unknown() }),

  /* Video chat */
  peerInit: z.string(),
  peerConnect: z.object({ peerId: z.string(), socketId: z.string() }),
} as const;

export type CommandName = keyof typeof commands;

/** The payload of a command, as the client writes it. */
type CommandPayload<K extends CommandName> = z.input<(typeof commands)[K]>;

/** The payload of a command after the server validated it. */
export type ParsedCommand<K extends CommandName> = z.output<(typeof commands)[K]>;

type CommandArgs<K extends CommandName> =
  undefined extends CommandPayload<K>
    ? [payload?: CommandPayload<K>]
    : [payload: CommandPayload<K>];

/** Socket.IO's map of client to server events: `socket.emit("moveItem", { ... })` is type checked. */
export type ClientToServerEvents = {
  [K in CommandName]: (...args: CommandArgs<K>) => void;
};

export type MoveItemCommand = ParsedCommand<"moveItem">;
