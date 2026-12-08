import { markJumped } from "@/network/sync";
import type { ActorBehaviors } from "@/content";
import { changeHabitat, npcHabitat } from "./npc-habitat";
import {
  ServerCharacter as Character,
  type CharacterArgs,
  type ServerCharacter,
} from "./character";
import type { ServerWorld } from "./server-world";
import type { Player } from "./player";
import { findCharacter } from "./find-character";
import { applyNpcHits } from "./npc-hits";
import { findLeader, homeOf } from "./npc-leader";
import { isAlly } from "./allegiance-adapter";
import type { Point, RoomData } from "@/rules/world";
import { buildNpcBehaviorInput } from "./npc-behavior-adapter";
import { buildEquipment, buildServices, type ItemRecipe, type ShopEntry } from "./npc-build";
import {
  addThreat,
  checkInRange,
  decayThreat,
  decideNpcAction,
  slowBuffToDrop,
  isNpcAggressive,
  pickThreatTarget,
  pruneThreat,
  shouldRespawn,
  type NpcDecision,
  type ThreatTable,
  type ErrandStreak,
  type PendingErrand,
} from "@/rules/npc-behavior";
import { performNpcMovement } from "./npc-movement";
import {
  createRng,
  createTimers,
  getCharacterDirection,
  seedFromString,
  type Rng,
} from "@/rules/world";
import { isRoomWatched } from "./room-index";
import { sendHomeIfUnwatched } from "./npc-party";
import { cancelWindup, type WindupTrack } from "./npc-windup";
import { aimAt, performNpcAction } from "./npc-intents";
import { cancelCast } from "./actions";
import { endErrand, isBusyEquipping } from "./npc-errand";
import { isBusyClaimingReward } from "./npc-level-rewards";
import type { LevelReward } from "@/rules/level-rewards";
import { tendSupplies } from "./npc-supplies";
import { dropDeathGold } from "./death-gold";
import { checkBehaviorNeeds, resetOnRespawn, senseOptIns } from "./npc-opt-in";
import {
  canWalkTo,
  habitatMap,
  isNextToSolidTile,
  isOutOfHabitat,
  type Habitat,
} from "@/rules/movement";
import { isSwinging } from "@/rules/combat";
import { hushNarration, narrateErrand, settleNarration } from "./speech-bubble";
import { catchUpRegen } from "@/rules/buffs";

/** What an NPC is created from: a content definition placed in a room. */
type NpcArgs = CharacterArgs &
  Pick<NpcServices, "home" | "spellcraft" | "forge" | "smelt" | "jewelcraft" | "music"> & {
    name: string;
    equipment?: Record<string, ItemRecipe>;
    abilities?: Record<string, ItemRecipe>;
    dialogues?: NpcServices["dialogues"];
    shop?: Array<ShopEntry>;
    quests?: readonly string[];
    drops?: Array<Drop>;
    playerLike?: boolean;
    behaviors?: ActorBehaviors;
    habitat?: Habitat;
  };

/**
 * An NPC. What it does each tick is decided by `rules/npc-behavior`; this class builds the input
 * for it and carries out the answer with the movement and socket code.
 */
export class Npc extends Character {
  public respawnTime: number;
  public drops: Array<Drop>;
  /** Drops only the gold it carries when it dies, like a player (see the actor's `playerLike`). */
  public playerLike: boolean;
  public talkingIds: Array<string>;
  /** The content's shop lines and the game day they were stocked; see `server/shop-stock`. */
  public shopEntries?: Array<ShopEntry>;
  public shopStockedOn?: number;
  public services: NpcServices;
  /** Players can talk to it: it has `dialogues`. */
  public talks: boolean;
  /** Windups and waits, run from `update` so they stop with the world. */
  public timers = createTimers();
  /** Seeded from the id, so a replayed world rolls the same wanders and buff casts. */
  public rng: Rng;
  /** Threat by player socket id; the top player is who it fights. */
  public threat: ThreatTable = {};
  public windup: WindupTrack = { seq: 0 };
  /** The errand it is pausing over (see `npc-errand`), and the keeper it is dealing with. */
  public errand?: PendingErrand & { keeperId?: string };
  /** Its last finished errands, and keepers it leaves be (by id, until when) after they came to nothing. */
  public errandStreak?: ErrandStreak;
  public avoiding?: Record<string, number>;
  /** How it likes to fight when its kit allows several ways (see `rules/npc-behavior/loadout`). */
  public handStyle?: string;
  /** When it puts on what it just got, after a moment's look at it. */
  public equipAt?: number;
  /** When its room was last left empty: it catches up on resting once someone is back. */
  public unwatchedSince?: number;
  /** Level rewards waiting for it to pick one (growing NPCs), and when it picks the next. */
  public levelRewards: LevelReward[] = [];
  public rewardAt?: number;
  /** When its narration icon clears (see `hushNarration`). */
  public hushAt?: number;
  /** What it does: its actor's behaviors with its map spawn's merged over them. */
  public behaviors?: ActorBehaviors;
  public habitat?: Habitat; // unset walks on land
  public actorHabitat?: Habitat; // its actor's, over its body's
  /** A boss (its actor's `boss`): far tougher, never caught, marked out on screen. */
  public boss: boolean;
  declare name: string;
  /** Always set: an NPC is always in some room, travellers in whichever they walked into. */
  declare room: RoomData;
  declare roomName: string;
  constructor(
    world: ServerWorld,
    /* `quests` are the ones it hands out, for its services: never its own quest log */
    { equipment = {}, abilities = {}, quests: offered, ...args }: NpcArgs,
  ) {
    super(world, args);
    this.roomName = this.room?.name;
    this.name = args?.name;
    this.respawnTime = 10000;
    /* Actors without a `drops` part drop nothing of their own. */
    this.drops = args?.drops as Array<Drop>;
    this.playerLike = !!args.playerLike;
    this.boss = !!(args as { boss?: boolean }).boss;
    this.equipment = buildEquipment(world.dice, equipment);
    this.abilities = buildEquipment(world.dice, abilities);
    this.talkingIds = [];
    /* What players get when they talk to it; empty for actors without those parts. */
    this.services = buildServices(world.dice, world.quests, { ...args, quests: offered });
    this.shopEntries = args.shop;
    this.talks = !!args.dialogues;
    this.rng = createRng(seedFromString(String(this.id ?? this.name)));
    this.behaviors = args.behaviors;
    checkBehaviorNeeds(this.name, this.behaviors);
    /* Shown in the party screen to invite, as a player is */
    if (this.behaviors?.party) (this.state as { joinsParty?: boolean }).joinsParty = true;
    this.habitat = npcHabitat(this, (this.actorHabitat = args.habitat));
    this.calculateStats(true);
  }
  /** Attacks on sight; synced so the client can mark it. */
  get aggressive() {
    return isNpcAggressive(this);
  }
  addThreat(playerSocketId: string, amount: number) {
    if (this.state.isDead || this.state.isResetting) return;
    this.threat = addThreat(this.threat, playerSocketId, amount);
  }
  threatTargetId() {
    return pickThreatTarget(this.threat, this.state.lockedPlayerId);
  }
  /** The player this NPC belongs to, if it has one and they are still here. */
  owner(): Player | undefined {
    const { ownerId } = this.state;
    return ownerId ? this.world.players[ownerId] : undefined;
  }
  /** Who it follows: its owner, party lead or summoner. */
  findLeader(): Point | null {
    return findLeader(this);
  }
  /** Where it leashes to and walks back to. */
  home(): Point {
    return homeOf(this);
  }
  setDead() {
    this.expireBuffs(true);
    /* Nobody talks to the dead, nor does it keep a keeper waiting */
    this.talkingIds = [];
    endErrand(this);
    this.equipAt = undefined;
    dropDeathGold(this);
    this.threat = {};
    this.state.isDead = true;
    this.state.deadTime = this.world.now();
    this.setLockedPlayerId(null);
    this.vx = 0;
    this.vy = 0;
  }
  tryRespawn() {
    if (!this.state.isDead) return;
    if (
      shouldRespawn({
        deadTime: this.state.deadTime,
        respawnTime: this.respawnTime,
        now: this.world.now(),
      })
    ) {
      resetOnRespawn(this);
      const { x, y } = this.home();
      this.x = x;
      this.y = y;
      markJumped(this);
      this.calculateStats(true);
      this.state.isDead = false;
      this.state.retreatAt = undefined;
      this.world.events.emit("npcRespawned", {
        npcId: this.id,
        roomName: this.room.name,
        x: this.x,
        y: this.y,
        at: this.world.now(),
      });
    }
  }
  checkInRange(target: Point, range: number) {
    return checkInRange(this, target, range);
  }
  /** The room's map with what is outside its habitat as wall. */
  movementMap = () => habitatMap(this.room.map, this, this.habitat);
  /** Whether it can get to `point` on foot at all, rather than push at a wall it has no way round. */
  canReach(point: Point) {
    if (this.habitat && this.habitat !== "land") return true;
    return canWalkTo(this.room.pathfinder.grid, this, point);
  }
  isNearCollideTile() {
    return isNextToSolidTile(this.movementMap().grid, this.x, this.y, this.bodySize);
  }
  isOutOfBounds() {
    return isOutOfHabitat(this.room.map, this, this.habitat);
  }
  update(time: number, delta: number, now = this.world.now()) {
    const { state, room } = this ?? {};
    this.timers.advance(delta);

    // skip updates if no one is in the room, playing or observing
    if (!room || !isRoomWatched(this.world, room.name)) {
      if (room) sendHomeIfUnwatched(this);
      this.setLockedPlayerId(null);
      this.threat = {};
      this.vx = 0;
      this.vy = 0;
      /* It heals what it would have resting, all at once when someone comes back */
      this.unwatchedSince ??= now;
      this.pendingCast = undefined;
      /* No buff runs out on its own here, so none lasts: a ball's catch can't come. It rests,
       * so whoever joins sees it resting from the start, not after an update they may miss. */
      if (this.buffs.some((buff) => buff.name !== "rest")) this.expireBuffs(true);
      this.checkIsResting();
      return;
    }
    if (this.unwatchedSince !== undefined) {
      if (!state?.isDead) {
        Object.assign(this.stats, catchUpRegen(this.stats, now - this.unwatchedSince));
      }
      this.unwatchedSince = undefined;
    }

    this.checkIsResting();
    this.expireBuffs();

    // If dead, do not continue update
    if (state?.isDead) return this.tryRespawn();

    // Regenerate health points, except while running away hurt; damage over time ticks either way
    this.doRegen(state.behavior !== "retreat");

    this.threat = decayThreat(
      pruneThreat(this.threat, (id) => {
        const foe = findCharacter(this.world, id);
        return (
          foe?.room?.name === room.name && !foe.state?.isDead && !isAlly(this.world, this, foe)
        );
      }),
      delta,
    );

    senseOptIns(this);
    tendSupplies(this);
    const input = buildNpcBehaviorInput(this, { time, delta, now });
    /* Somewhere to be: it comes out of stealth rather than crawl there */
    const slowBuff = slowBuffToDrop({
      buffs: this.buffs,
      isOnTheMove: input.isOnTheMove,
      leadSneaking: input.leadSneaking,
      inFight: !!this.state.lockedPlayerId,
    });
    if (slowBuff) this.expireBuff(slowBuff);
    const decision = decideNpcAction(input, this.rng);
    this.applyDecision(decision);
    settleNarration(this);
  }
  applyDecision(decision: NpcDecision) {
    const { state, world } = this;
    if (state.npcAttackReady !== decision.npcAttackReady) {
      state.npcAttackReady = decision.npcAttackReady;
    }
    /* The pose lasts the swing, as a player's does, not its whole cooldown: an archer doesn't
     * walk about with its bow drawn between shots */
    const swinging =
      !!decision.isAttacking && isSwinging(state, this.stats, this.hasRangedWeapon(), world.now());
    if (!!state.isAttacking !== swinging) state.isAttacking = swinging;
    if (decision.resetAttackTimer) state.lastAttack = this.world.now();
    if (state.lockedPlayerId !== decision.lockedPlayerId) {
      state.lockedPlayerId = decision.lockedPlayerId;
      this.announceTarget(decision.lockedPlayerId);
    }

    const targetPlayer = findCharacter(world, decision.targetPlayerId);
    if (decision.expireStealthOfPlayerId) {
      world?.players?.[decision.expireStealthOfPlayerId]?.expireBuff("stealth");
    }

    if (decision.behavior !== state.behavior) {
      const wasResting = state.behavior === "recover";
      state.behavior = decision.behavior;
      /* Resting to heal shows over its head for as long as it rests */
      if (decision.behavior === "recover") narrateErrand(this, "rest");
      else if (wasResting) hushNarration(this);
    }
    changeHabitat(this, decision.habitat);
    if (decision.startReset) {
      state.isResetting = true;
      this.threat = {};
    }
    if (decision.finishReset) {
      state.isResetting = false;
      state.retreatAt = undefined;
      this.stats.hp = this.stats.maxHp;
    }

    if (decision.cancelWindup) {
      cancelWindup(this);
      /* A charged cast is let go when its windup lands: called off, it would root it for good */
      cancelCast(this);
    }
    /* Rooted mid-cast, as a player is */
    const movement =
      this.pendingCast || isBusyEquipping(this, decision) || isBusyClaimingReward(this, decision)
        ? ({ type: "standStill" } as const)
        : decision.movement;
    performNpcMovement(this, movement, targetPlayer, this.findLeader());
    // Winding up a shot or spell: keep facing the target even if movement turned it away, and
    // keep a timed spell's aim on it until it lands
    if (this.pendingCast)
      aimAt(this, targetPlayer, this.getAbilityDetails(this.pendingCast.abilitySlot).spellName);
    else if (this.state.isAiming && targetPlayer) this.faceTarget(targetPlayer);
    performNpcAction(this, decision.action, targetPlayer);
  }
  /**
   * Its windup was called off from outside (its target vanished): stops aiming, and drops a charged
   * cast, which is let go only when the windup lands and so would otherwise root it for good.
   */
  callOffCast() {
    this.state.isAiming = false;
    cancelCast(this);
  }
  faceTarget(target: Point) {
    this.direction = getCharacterDirection(this, target);
  }
  setLockedPlayerId(id: string | null | undefined) {
    // If they are switching targets
    const isNewTarget = this.state.lockedPlayerId !== id && !!id;
    if (isNewTarget) {
      this.state.lastAttack = this.world.now();
      this.state.npcAttackReady = false;
    }
    this.state.lockedPlayerId = id;
    if (isNewTarget) this.announceTarget(id);
  }
  /** Tells the world it set its sights on `targetId`, so their helpers join in. */
  private announceTarget(targetId: string | null | undefined) {
    if (targetId) this.world.events.emit("npcTargeted", { npcId: this.id, targetId });
  }
  doHit(...[ids, abilitySlot, hand, ability, shot]: Parameters<ServerCharacter["doHit"]>) {
    applyNpcHits(this, ids, { abilitySlot, hand, ability, shot });
  }
}
