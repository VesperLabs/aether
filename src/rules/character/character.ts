import { getAngleFromDirection, type Point } from "@/rules/world";
import { getBuff, hasBuff, type ActiveBuff } from "@/rules/buffs";
import { getBodyShape, type CharClass } from "@/content";
import type { RoomData } from "@/rules/world";
import type { PathPlan } from "@/rules/movement";
import type { PlayerQuestRecord } from "@/rules/quests";
import type { CharacterState } from "./state";
import {
  POTION_COOLDOWN,
  getNextSwing,
  getSwingCooldown,
  getSwingPoseMs,
  isSwinging,
  canAttack,
  isBareHanded,
  getAttackActionName,
  getCooldown,
  getSwingDelay,
  getWeaponRange,
  hasAttackableWeapons,
  hasMeleeWeapon,
  hasMeleeWeaponLeft,
  hasMeleeWeaponRight,
  hasRangedWeapon,
  hasRangedWeaponLeft,
  hasRangedWeaponRight,
  hasShield,
  hasShieldLeft,
  hasShieldRight,
  hasVisibleWeaponType,
  hasWeapon,
  hasWeaponLeft,
  hasWeaponRight,
  isDualWielding,
  isOutOfCombat,
  modifyStat,
  type EquipmentKey,
  type Hand,
} from "@/rules/combat";
import { getPlayerQuestStatus } from "@/rules/quests";
import { canCastSpell, checkCastReady, getAbilityDetails, type AbilitySlot } from "@/rules/spells";

/** An item as the character reads it. */
// TODO: narrow once server entities stop relying on the global Item interface.
export type CharacterItem = any;

/** Players' spell hit box sits this far inside their drawn box, top and bottom, in pixels. */
const PLAYER_HIT_BOX_INSET = 6;

/**
 * What a character is made from. Its body's size comes only from `profile.race` and
 * `profile.scale`, typed here so nothing else can sneak in; the rest is still legacy and loose.
 */
interface CharacterInit {
  profile?: { readonly race?: string; readonly scale?: number; readonly [key: string]: unknown };
  // TODO: type the rest as the character's own fields are typed.
  [key: string]: any;
}

/** The equipment a character can actually use right now (worn in an active slot). */
export function filterVisibleEquipment(player: {
  equipment?: Record<string, CharacterItem>;
  activeItemSlots?: string[];
}) {
  return Object.fromEntries(
    Object.entries(player?.equipment ?? {}).filter(([key]) =>
      player?.activeItemSlots?.includes(key),
    ),
  );
}

type Constructor<T = object> = new (...args: any[]) => T;

/**
 * Everything a character is, as plain data plus methods that call the rules. Mixed into a base
 * class so the server uses it plain and the client mixes it into a Phaser Container. Call
 * `initCharacter(args)` from the constructor.
 */
export function withCharacterModel<TBase extends Constructor<{ x: number; y: number }>>(
  Base: TBase,
) {
  return class CharacterModel extends Base {
    startingCoords!: Point;
    socketId!: string;
    peerId!: string;
    id!: string;
    isHero!: boolean;
    roomName!: string | null;
    charClass?: CharClass;
    room!: RoomData | null;
    action!: string;
    direction!: string;
    currentSpeed!: number;
    /** The path an NPC is walking, kept between ticks so it is not searched every tick. */
    pathPlan?: PathPlan;
    vx!: any;
    vy!: any;
    kind!: any;
    gold!: any;
    profile!: any;
    equipment!: Record<string, CharacterItem>;
    visibleEquipment!: Record<string, CharacterItem>;
    inventory!: any;
    baseStats!: any;
    stats!: any;
    /** Dual-wielding only: the left hand's swing stats (see `calculateStats`). */
    offHandStats?: any;
    npcKills!: Record<string, number>;
    buffs!: ActiveBuff[];
    quests!: Array<PlayerQuestRecord>;
    abilities!: Record<string, CharacterItem>;
    activeItemSlots!: Array<string>;
    bodyOffsetY!: number;
    bodyCenterY!: number;
    hitBoxSize!: { width: number; height: number };
    /** How far spells must reach past the top and bottom of `hitBoxSize` to hit. */
    get hitBoxInset() {
      return this.kind === "player" ? PLAYER_HIT_BOX_INSET : 0;
    }
    headY!: number;
    bodySize!: number;
    proScale!: number;
    declare state: CharacterState;
    /** Current time in ms. Injected by the app so rules stay deterministic. */
    clock!: () => number;

    /** Copies the constructor args onto the character and fills in the defaults. */
    initCharacter(args: CharacterInit, clock: () => number) {
      this.clock = clock;
      const now = clock();
      const {
        x,
        y,
        socketId,
        peerId,
        id,
        isHero = false,
        room,
        equipment = {},
        inventory = [],
        profile,
        stats = {},
        kind,
        roomName,
        baseStats = {},
        direction,
        state = {},
        gold = 0,
        charClass,
        npcKills = {},
        quests = [],
        buffs = [],
        abilities = {},
        activeItemSlots = [],
      } = args;
      this.x = x;
      this.y = y;
      this.charClass = charClass;
      this.startingCoords = { x, y };
      this.socketId = socketId;
      this.peerId = peerId;
      this.id = id;
      this.isHero = isHero;
      this.roomName = roomName;
      this.room = room;
      this.action = "stand";
      this.direction = direction || "down";
      this.currentSpeed = 0;
      this.vx = 0;
      this.vy = 0;
      this.kind = kind;
      this.state = {
        isRobot: false,
        isAggro: false,
        doHpRegen: false,
        doBuffPoison: false,
        doBuffBleed: false,
        doBuffBurn: false,
        doHpBuffRegen: false,
        doMpRegen: false,
        deadTime: now,
        lastBuffPoison: now,
        lastBuffBleed: now,
        lastBuffBurn: now,
        lastHpRegen: now,
        lastHpBuffRegen: now,
        lastMpRegen: now,
        lastCombat: now - POTION_COOLDOWN,
        lastPotion: now - POTION_COOLDOWN,
        lastAttack: now - POTION_COOLDOWN,
        lastCast: {
          global: now - POTION_COOLDOWN,
        },
        lastFlash: now,
        isEnteringDoor: false,
        setFlash: false,
        isIdle: true,
        isAttacking: false,
        isPotioning: false,
        isCharging: false,
        // npcAttackReady: false, /* Used on server for only NPCs */
        isDead: false,
        activeSets: [],
        lastAngle: (getAngleFromDirection(this.direction) * Math.PI) / 180,
        isHovering: false,
        ...state,
      };
      this.buffs = buffs;
      this.activeItemSlots = activeItemSlots;
      this.gold = gold;
      this.profile = profile;
      this.equipment = equipment;
      this.abilities = abilities;
      this.inventory = inventory;
      this.baseStats = baseStats;
      this.stats = stats;
      this.npcKills = npcKills;
      this.quests = quests;
      this.proScale = this?.profile?.scale || 1;
      /* Size and points come from its body file, grown by its scale: the client works out the same */
      const body = getBodyShape(profile?.race, this.proScale);
      this.bodySize = body.feetRadius;
      this.bodyOffsetY = -body.spriteAboveFeet;
      this.hitBoxSize = body.hitBox;
      this.headY = body.headY;
      this.bodyCenterY = this.headY / 2 + this.bodySize;
      this.updateVisibleEquipment();
    }

    hasBuff(name: string): boolean {
      return hasBuff(this.buffs, name);
    }
    getBuff(name: string): ActiveBuff {
      return getBuff(this.buffs, name) as ActiveBuff;
    }
    doAttack(props: any) {
      //placeholder
    }
    doAttackRanged(props: any) {
      //placeholder
    }
    modifyStat(key: string, amount: any) {
      const value = modifyStat(this.stats, key, amount);
      if (value !== undefined) this.stats[key] = value;
    }
    /** The delay of swing `count`, by default the last one (what the next swing waits on). */
    getFullAttackDelay(count = this.state.lastAttackCount) {
      return getSwingDelay(this.stats, count);
    }
    /** How long swing `count` holds its pose (see `getSwingPoseMs`). */
    getSwingPoseMs(count = this.state.lastAttackCount) {
      return getSwingPoseMs(this.stats, count, this.hasRangedWeapon());
    }
    /** Which hand swings next (see `getNextSwing`). */
    getNextSwing() {
      return getNextSwing(this.state, this);
    }
    /** The cooldown before the next swing. Keeps `isAttacking` to the swing's pose. */
    checkAttackReady() {
      const now = this.clock();
      const result = getSwingCooldown(this.state, this.stats, now);
      this.state.isAttacking = isSwinging(this.state, this.stats, this.hasRangedWeapon(), now);
      return result;
    }
    checkPotionCooldown() {
      const { percentageRemaining, timeRemaining, isReady } = getCooldown(
        POTION_COOLDOWN,
        this.state.lastPotion,
        this.clock(),
      );
      this.state.isPotioning = !isReady;
      return { percentageRemaining, timeRemaining, isReady };
    }
    getWeaponRange(hand: Hand = "handLeft") {
      return getWeaponRange(this, hand);
    }
    checkOutOfCombat() {
      return isOutOfCombat(this.state.lastCombat, this.clock());
    }
    isDualWielding(key: EquipmentKey = "visibleEquipment") {
      return isDualWielding(this, key);
    }
    hasWeaponLeft(key: EquipmentKey = "visibleEquipment") {
      return hasWeaponLeft(this, key);
    }
    hasWeaponRight(key: EquipmentKey = "visibleEquipment") {
      return hasWeaponRight(this, key);
    }
    hasShieldLeft(key: EquipmentKey = "visibleEquipment") {
      return hasShieldLeft(this, key);
    }
    hasShieldRight(key: EquipmentKey = "visibleEquipment") {
      return hasShieldRight(this, key);
    }
    hasRangedWeaponLeft(key: EquipmentKey = "visibleEquipment") {
      return hasRangedWeaponLeft(this, key);
    }
    hasRangedWeaponRight(key: EquipmentKey = "visibleEquipment") {
      return hasRangedWeaponRight(this, key);
    }
    hasMeleeWeaponLeft(key: EquipmentKey = "visibleEquipment") {
      return hasMeleeWeaponLeft(this, key);
    }
    hasMeleeWeaponRight(key: EquipmentKey = "visibleEquipment") {
      return hasMeleeWeaponRight(this, key);
    }
    hasWeapon(key: EquipmentKey = "visibleEquipment") {
      return hasWeapon(this, key);
    }
    isBareHanded() {
      return isBareHanded(this);
    }
    canAttack() {
      return canAttack(this);
    }
    hasShield(key: EquipmentKey = "visibleEquipment") {
      return hasShield(this, key);
    }
    hasRangedWeapon(key: EquipmentKey = "visibleEquipment") {
      return hasRangedWeapon(this, key);
    }
    hasMeleeWeapon(key: EquipmentKey = "visibleEquipment") {
      return hasMeleeWeapon(this, key);
    }
    hasAttackableWeapons(key: EquipmentKey = "visibleEquipment") {
      return hasAttackableWeapons(this, key);
    }
    hasVisibleWeaponType(
      weaponType: "melee" | "shield" | "dagger" | "ranged",
      key: EquipmentKey = "visibleEquipment",
    ) {
      return hasVisibleWeaponType(this, weaponType, key);
    }
    checkCastReady(spellName?: string) {
      return checkCastReady({
        spellName,
        lastCast: this.state.lastCast,
        castDelay: this?.stats?.castDelay,
        now: this.clock(),
      });
    }
    canCastSpell(
      abilitySlot: AbilitySlot | undefined,
      shouldUpdateState = true,
      isLanding = false,
    ) {
      const { allowed, castTimes } = canCastSpell({
        abilitySlot,
        isStunned: this?.hasBuff("stun"),
        isDead: this.state.isDead,
        kind: this.kind,
        activeItemSlots: this.activeItemSlots,
        abilities: this.abilities,
        stats: this.stats,
        lastCast: this.state.lastCast,
        now: this.clock(),
        shouldUpdateState,
        isLanding,
      });
      if (castTimes) Object.assign(this.state.lastCast, castTimes);
      return allowed;
    }
    getAbilityDetails(abilitySlot?: AbilitySlot) {
      return getAbilityDetails(
        { abilities: this.abilities, hasRangedWeapon: this.hasRangedWeapon() },
        abilitySlot,
      );
    }
    updateVisibleEquipment() {
      this.visibleEquipment = this.getVisibleEquipment();
    }
    getVisibleEquipment() {
      return filterVisibleEquipment(this);
    }
    getAttackActionName({ count, abilitySlot }: { count: number; abilitySlot?: AbilitySlot }) {
      const ability = this.getAbilityDetails(abilitySlot);
      return getAttackActionName(this, { action: this.action, ability, count });
    }
    getPlayerQuestStatus(quest: Parameters<typeof getPlayerQuestStatus>[1]) {
      return getPlayerQuestStatus(
        {
          quests: this.quests,
          npcKills: this.npcKills,
          inventory: this.inventory,
          abilities: this.abilities as Parameters<typeof getPlayerQuestStatus>[0]["abilities"],
        },
        quest,
      );
    }
  };
}

/** A character with no engine behind it: what the server's players and NPCs are built on. */
export class CharacterModel extends withCharacterModel(
  class {
    x = 0;
    y = 0;
  },
) {}
