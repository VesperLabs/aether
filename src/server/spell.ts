import type { AbilitySlot } from "@/rules/spells";
import type { ServerWorld } from "./server-world";
import { distanceTo } from "@/rules/world";
import { entitiesInRoom } from "@/rules/world";
import {
  endedLungeMs,
  getLungeDuration,
  getLungeHit,
  moveBodyFreely,
  moveRicocheting,
  type Shape,
} from "@/rules/movement";
import {
  findSpellHits,
  getMeleeSwing,
  getSpellArea,
  getSpellShape,
  getSwingActiveMs,
  getSwingVisibleMs,
  getSwingShape,
  planSwing,
  usesLeftHand,
  usesRightHand,
  type SwingPlan,
  breaksCover,
  getSpellFlight,
  getSpell,
  getSpawnPoint,
  isSpellExpired,
  piercesThrough,
  takeHits,
  toSpellVictims,
  type AbilityDetails,
} from "@/rules/spells";
import { findSpell } from "@/content";
import { hasWeapon, type ShotPierce } from "@/rules/combat";
import { landPierced } from "./shot-pierce";
import { emitHitShapes } from "./spell-hit-debug";
import { updateFuseBomb } from "./fuse-bomb";
import { contactShot } from "./shot-impact";
import { isAlly } from "./allegiance-adapter";
import { ServerCharacter } from "./character";
import type { EffectSource, SpellEffectWire } from "@/network";

/** Who an NPC spell or attack is aimed at. */
export interface SpellTarget {
  id?: string;
  x: number;
  y: number;
}

/** What it takes to start a spell or attack. */
export interface SpellArgs {
  id: string;
  room: Room;
  caster: ServerCharacter;
  direction?: string;
  target?: SpellTarget;
  abilitySlot?: AbilitySlot;
  spellName: string;
  action?: string;
  castAngle?: number;
  rank?: number;
  /** What it carries (effects, buffs, costs), when not read from `abilitySlot`: a thrown item. */
  ability?: AbilityDetails;
  /** A shot whose pierce went off: how many foes it goes on through, and the damage it keeps. */
  pierce?: ShotPierce;
  /** A charged cast: how full it was let go, 0 to 1, carried to every hit (see `getCastCharge`). */
  charge?: number;
}

/** A spell or attack in flight. Plain data: where it is, how it moves and what it can hit. */
export class Spell implements EffectSource {
  public id: string;
  public x: number;
  public y: number;
  public room: Room;
  public caster: ServerCharacter;
  public target?: SpellTarget;
  public spellName: string;
  public spawnPoint: Coordinate;
  public state: { spawnTime: number; isExpired: boolean };
  public world: ServerWorld;
  public stickToCaster = false;
  /** Velocity in pixels per second. */
  public velocityX = 0;
  public velocityY = 0;
  private targets: readonly string[];
  public maxActiveTime: number | undefined;
  private maxDistance: number;
  private bodySize: number;
  private scale: number;
  /** Set for oval bursts instead of a circle (quake). */
  private oval: { halfWidth: number; halfHeight: number } | null = null;
  private hitIds: Array<string> = [];
  private direction: string;
  private isMeleeAttack: boolean;
  /** How many more foes it goes on through though its spell stops (see `SpellArgs.pierce`). */
  private piercesLeft: number;
  /** The damage it keeps from one foe to the next while piercing, and how many it has passed. */
  private pierceKeep: number;
  private pierced = 0;
  public abilitySlot?: AbilitySlot;
  /** What it carries when not read from its slot: a thrown item, used up before it lands. */
  public ability?: AbilityDetails;
  private action: string;
  /** Set for a lunge: how far ahead of its caster its hit rides (see `getLungeHit`). */
  private lungeLead?: number;
  /** Banks off walls (`ricochet`), meeting them at its ground point, this far below it. */
  public ricochet?: { depth: number; bounciness?: number };
  public groundOffset = 0;
  /** How far it has flown, bounces and all: a ricochet's range. */
  public travelled = 0;
  /** A spell that doesn't pierce stops here once it has hit someone. */
  private hasLanded = false;
  /** A melee swing: the wedge its blade sweeps, from the swinging hand. */
  private swing: SwingPlan | null = null;
  public castAngle: number;
  private rank: number;

  constructor(
    world: ServerWorld,
    {
      id,
      room,
      caster,
      direction,
      target,
      abilitySlot,
      spellName,
      action,
      castAngle = 0,
      rank = 1,
      ability,
      pierce = { count: 0, keep: 1 },
      charge,
    }: SpellArgs,
  ) {
    this.spawnPoint = getSpawnPoint(getSpell(spellName), caster, direction ?? caster.direction);
    this.x = this.spawnPoint.x;
    this.y = this.spawnPoint.y;
    this.id = id;
    this.world = world;
    this.room = room;
    this.caster = caster;
    this.target = target;
    this.spellName = spellName;
    this.direction = direction ?? caster?.direction;
    this.state = { spawnTime: this.world.now(), isExpired: false };
    this.abilitySlot = abilitySlot;
    this.ability =
      charge === undefined
        ? ability
        : { ...(ability ?? caster.getAbilityDetails(abilitySlot)), charge };
    this.action = action ?? "attack_right";
    this.castAngle = castAngle;
    this.rank = rank;
    this.piercesLeft = pierce.count;
    this.pierceKeep = pierce.keep;

    if (!findSpell(spellName)) console.warn(`Unknown spell "${spellName}", swinging instead`);
    const spell = getSpell(spellName);
    const { delivery } = spell;
    const shape = getSpellShape(spell, rank);

    this.isMeleeAttack = delivery.type === "swing";
    this.ricochet = spell.ricochet;
    this.groundOffset = -caster.bodyCenterY;
    this.targets = spell.targets;
    this.maxActiveTime = shape.hitMs;
    this.bodySize = shape.size;
    this.maxDistance = shape.maxDistance;
    this.scale = shape.scale;

    if (this.isMeleeAttack) {
      const swing = getMeleeSwing(
        {
          y: caster.y,
          bodyCenterY: caster.bodyCenterY,
          direction: caster.direction,
          race: caster.profile.race,
        },
        this.action,
        (hand) => caster.getWeaponRange(hand),
      );
      this.y = swing.y;
      this.bodySize = swing.reach ?? this.bodySize;
      const isLeft = usesLeftHand(this.action);
      const isRight = usesRightHand(this.action);
      const hand = isLeft && !isRight ? "handLeft" : "handRight";
      const held = caster.visibleEquipment?.[hand];
      this.swing = planSwing({
        direction: this.direction,
        action: this.action,
        race: caster.profile.race,
        reach: caster.getWeaponRange(hand),
        hasWeaponRange: !!held?.stats?.range,
        isPunching: (isLeft || isRight) && !hasWeapon(caster),
        isUppercut: held?.base === "fist",
        isEmptyHand: !held,
        bodyPivotY: swing.y - caster.y,
        bodyCenterY: caster.bodyCenterY,
        scale: caster.profile?.scale ?? 1,
        visibleMs: getSwingVisibleMs(shape.visibleMs, this.action, (count) =>
          caster.getSwingPoseMs(count),
        ),
      });
      this.maxActiveTime = getSwingActiveMs(this.swing, this.maxActiveTime);
    }

    const flight = getSpellFlight(spell, castAngle, this.action, (hand) =>
      caster.getWeaponRange(hand),
    );
    if (flight) {
      ({ x: this.velocityX, y: this.velocityY } = flight.velocity);
      this.maxDistance = flight.maxDistance;
    }
    const area = getSpellArea(spell, rank);
    if (area.kind === "oval")
      ({ oval: this.oval, y: this.y } = { oval: area, y: this.caster.y + 6 });
    if (delivery.type === "aura" || delivery.type === "channel") this.stickToCaster = true;
    if (delivery.type === "dash") {
      // The hit, fitted to the caster's body, rides with it along the aim (to just past a target)
      ({ lead: this.lungeLead, radius: this.bodySize } = getLungeHit(caster, delivery.size));
      this.stickToCaster = true;
      const lungeMs = getLungeDuration(target ? distanceTo(caster, target) : undefined);
      /* A player moves themselves, and their steps reach us late: the hit rides on until the end
       * of their dash does, or it could close before they reach the foe they stopped on */
      this.maxActiveTime = lungeMs + caster.viewLagMs;
      caster.state.lungeAt = world.now();
      caster.state.lungeAngle = castAngle;
      caster.state.lungeMs = lungeMs;
    }
    this.adjustSpellPosition();
    /* TODO: When we add buffs, make sure they do the same as adjustSpellPosition on clientside */
  }
  /**
   * This spell as an effect, for a client walking into the room mid-flight. Only spells flying on
   * their own: swings, buffs and lunges ride their caster and are over in a moment.
   */
  toEffect(now: number): SpellEffectWire | undefined {
    if (!this.isShot || this.state.isExpired) return undefined;
    return {
      kind: "spell",
      id: this.id,
      ageMs: now - this.state.spawnTime,
      casterId: this.caster.socketId || this.caster.id,
      spellName: this.spellName,
      castAngle: this.castAngle,
      action: this.action,
      rank: this.rank,
      spawnPoint: this.spawnPoint,
    };
  }
  /**
   * Hits something that isn't a character (an arrow striking a bomb) as it would a foe: it passes
   * through if it pierces, using up a pass, and lands there if not.
   */
  hitObject() {
    if (piercesThrough(getSpell(this.spellName))) return;
    if (this.piercesLeft > 0) this.piercesLeft -= 1;
    else this.hasLanded = true;
  }
  /** Whether it flies on its own (an arrow, a fireball), so clients follow it by its id. */
  get isShot() {
    return !this.stickToCaster && !this.isMeleeAttack;
  }
  /** Flies it `seconds` along its velocity: through walls, or banking off them with `ricochet`. */
  fly(seconds: number) {
    const velocity = { x: this.velocityX, y: this.velocityY };
    if (!this.ricochet || !this.room?.map) return moveBodyFreely(this, velocity, seconds);
    const flown = moveRicocheting(this.room.map, this, velocity, seconds, {
      depth: this.ricochet.depth,
      bounciness: this.ricochet.bounciness,
      groundOffset: this.groundOffset,
    });
    ({ x: this.velocityX, y: this.velocityY } = flown.velocity);
    this.travelled += flown.distance;
  }
  /** The area this spell hits right now. */
  getShape(): Shape | null {
    if (this.swing) {
      return getSwingShape(this.swing, this.caster, this.world.now() - this.state.spawnTime);
    }
    if (this.oval) {
      return {
        kind: "oval",
        x: this.x,
        y: this.y,
        halfWidth: this.oval.halfWidth,
        halfHeight: this.oval.halfHeight,
      };
    }
    const radius = Math.floor(this.bodySize * this.scale);
    return radius > 0 ? { kind: "circle", x: this.x, y: this.y, radius } : null;
  }
  update() {
    this.state.isExpired =
      this.hasLanded ||
      isSpellExpired({
        maxDistance: this.maxDistance,
        distanceFromSpawn: this.ricochet ? this.travelled : distanceTo(this, this.spawnPoint),
        spawnTime: this.state.spawnTime,
        /* Spells without a lifetime never time out (undefined compares false). */
        lifetime: this.maxActiveTime as number,
        now: this.world.now(),
      });

    if (this.state.isExpired) {
      /* Ticks are coarser than the blade: one last check of the whole sweep, so its end counts */
      if (this.swing) this.checkCollisions(true);
      if (breaksCover(getSpell(this.spellName))) {
        this.caster?.dispelBuffsByProperty("dispelAfterAttack");
      }
      return;
    }
    this.adjustSpellPosition();
    if (!updateFuseBomb(this)) this.checkCollisions();
  }
  checkCollisions(isFinalSweep = false) {
    if (this?.state?.isExpired && !isFinalSweep) return;
    const { target, caster, world } = this;
    const victims = [
      ...entitiesInRoom(world.npcs, this.room?.name),
      ...entitiesInRoom(world.players, this.room?.name),
    ] as unknown as Array<ServerCharacter>;
    const shape = this.getShape();
    /* A player aimed at where others looked on their screen, which lags the server: judge by that. */
    const rewind = caster?.viewLagMs ?? 0;
    const seenAt = world.now() - rewind;
    const history = this.room?.poseHistory;
    const victimShapes = toSpellVictims(
      victims,
      rewind && history
        ? (id) => (id === caster.id ? undefined : history.positionAt(id, seenAt))
        : undefined,
    );
    const overlapped = findSpellHits({
      shape,
      victims: victimShapes,
      hitIds: this.hitIds,
      allowedTargets: this.targets,
      caster: {
        id: caster?.id,
        x: caster.x,
        y: caster.y,
        isPlayer: caster?.kind === "player",
        bodySize: caster.bodySize,
      },
      targetId: target?.id,
      direction: this.direction,
      isMeleeAttack: this.isMeleeAttack,
    });
    if (overlapped.length === 0) return;
    /* Anyone it passed (an ally, for a hit on foes) is passed for good */
    this.hitIds = [...new Set([...this.hitIds, ...overlapped])];
    const { hits, stops } = takeHits(overlapped, {
      pierces: piercesThrough(getSpell(this.spellName)),
      passes: this.piercesLeft,
      mayTouch: (id) => this.mayTouch(victims.find((v) => v.id === id)),
    });
    /* A lunge that doesn't pierce stops its caster on the foe, not just its hit */
    if (stops) this.hasLanded = true;
    if (stops && this.lungeLead !== undefined)
      this.caster.state.lungeMs = endedLungeMs(this.caster.state, world.now());
    if (hits.length === 0) return;
    /* Without an ability slot it is an attack, made with the hand that swung */
    const hand = this.action === "attack_left" ? "handLeft" : "handRight";
    const shot = this.isShot ? contactShot(this.id, this, hits, victimShapes) : undefined;
    if (this.piercesLeft || this.pierced) {
      const passed = { keep: this.pierceKeep, passed: this.pierced };
      this.pierced = landPierced(this.caster, hits, passed, (ids) =>
        this.caster.doHit(ids, this.abilitySlot, hand, this.ability, shot),
      );
      this.piercesLeft -= hits.length - (stops ? 1 : 0);
    } else {
      /* Everyone hit this tick lands together, so their drains add up into one total */
      this.caster.doHit(hits, this.abilitySlot, hand, this.ability, shot);
    }
    const hitShapes = victimShapes.filter((v) => hits.includes(v.id));
    emitHitShapes(world, this.room.name, shape, hitShapes);
  }
  /** Whether it may touch `victim`: an ally only if it targets allies, anyone else if enemies. */
  private mayTouch(victim: ServerCharacter | undefined) {
    if (!victim) return false;
    const isOnSide = isAlly(this.world, this.caster, victim);
    return this.targets.includes(isOnSide ? "ally" : "enemy");
  }
  adjustSpellPosition() {
    if (this.stickToCaster) {
      this.x = this.caster.x;
      this.y = this.caster.y + this.caster.bodyCenterY;
    }
    if (this.lungeLead !== undefined) {
      const angle = this.caster.state.lungeAngle ?? 0;
      this.x += Math.cos(angle) * this.lungeLead;
      this.y += Math.sin(angle) * this.lungeLead;
    }
  }
}
