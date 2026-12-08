import { reachedSetBonus, isRangedType, RANGED_TYPES } from "@/content";
import { PLAYER_BASE_EXP } from "./exp";
import { classAttributes } from "./class-attributes";
import { finishDamage } from "./damage-stats";
import { isSwingStat } from "./swing-stats";
import {
  ATTACK_SPEED_PER_DEXTERITY,
  CAST_SPEED_PER_INTELLIGENCE,
  CRIT_PER_DEXTERITY,
  DODGE_PER_DEXTERITY,
  BASE_REGEN_HP,
  BASE_REGEN_MP,
  REGEN_MP_PER_INTELLIGENCE,
  HP_PER_VITALITY,
  REGEN_HP_PER_VITALITY,
  MIN_DELAY_MS,
  MP_PER_INTELLIGENCE,
  MAX_AVOIDANCE,
  MAX_RESISTANCE,
  RESISTANCES,
  SPELL_POWER_PER_INTELLIGENCE,
  WALK_SPEED_PER_DEXTERITY,
} from "./scaling";

/** An open-ended bag of stat name -> value. Also carries `triggers` once calculated. */
export type StatBag = Record<string, any>;

/** The part of an item (equipment piece or ability) that affects stats. */
interface StatsItem {
  key?: string;
  base?: string;
  /** "weapon", "bow", "crossbow", "shield", ...: decides how a held item counts (see `calculateStats`). */
  type?: string;
  setName?: string;
  stats?: Record<string, number>;
  percentStats?: Record<string, number>;
  triggers?: unknown[];
}

interface StatsBuff {
  stats?: Record<string, number>;
  percentStats?: Record<string, number>;
}

/** Everything `calculateStats` reads. Plain data: a character's fields, not the character. */
export interface StatsInput {
  baseStats: StatBag;
  /** Current stats. Only hp, mp and exp are carried over. */
  stats: StatBag;
  equipment?: Record<string, StatsItem | null | undefined>;
  abilities?: Record<string, StatsItem | null | undefined>;
  buffs?: StatsBuff[];
  /** Slots that are actually in use. Items in other slots are ignored. */
  activeItemSlots?: string[];
  /** Carried items: a bag anywhere in it counts as worn for its set. */
  inventory?: (StatsItem | null | undefined)[];
}

export interface StatsResult {
  /** Stats for the main hand's swings (the right, or the left when only it holds a weapon). */
  stats: StatBag;
  /** Dual-wielding only: stats for the left hand's swings. */
  offHandStats?: StatBag;
  /** How many pieces of each set are worn. */
  setPieces: Record<string, number>;
}

const PLAYER_BASE_ATTACK_DELAY = 100;
type CharClass = "mage" | "warrior" | "rogue" | "cleric";

/** Sum two stat bags key by key. Keys in only one bag are kept as they are. */
export function mergeAndAddValues(obj1: StatBag = {}, obj2: StatBag = {}): StatBag {
  const result: StatBag = {};

  for (const key in obj1) {
    if (Object.hasOwn(obj1, key) && Object.hasOwn(obj2, key)) {
      result[key] = obj1[key] + obj2[key];
    } else {
      result[key] = obj1[key];
    }
  }

  for (const key in obj2) {
    if (!Object.hasOwn(obj1, key)) {
      result[key] = obj2[key];
    }
  }

  return result;
}

/** Copy `obj1`, adding in the values of `obj2` for keys `obj1` already has. */
export function addValuesToExistingKeys(
  obj1: Record<string, number>,
  obj2: Record<string, number>,
): Record<string, number> {
  const result: Record<string, number> = {};

  Object.keys(obj1).forEach((key) => {
    result[key] = obj1[key];
  });

  Object.keys(result).forEach((key) => {
    if (Object.hasOwn(obj2, key)) {
      result[key] += obj2[key];
    }
  });

  return result;
}

/** Base stats for a brand new character of this class and level. */
export function getBaseStats({ level = 1, charClass }: { level?: number; charClass?: string }) {
  const isWarrior = charClass === ("warrior" satisfies CharClass);

  return {
    level,
    walkSpeed: 100,
    accuracy: 0,
    attackDelay: PLAYER_BASE_ATTACK_DELAY,
    spellPower: 0,
    castDelay: 1000,
    armorPierce: 0,
    ...classAttributes(level, charClass),
    defense: 0,
    blockChance: 0,
    critChance: 0,
    critMultiplier: 2,
    dodgeChance: 0,
    maxDamage: 0,
    minDamage: 0,
    magicFind: 1,
    regenHp: BASE_REGEN_HP,
    regenMp: BASE_REGEN_MP,
    maxHp: 30,
    maxMp: 10,
    maxExp: PLAYER_BASE_EXP,
    ...(isWarrior ? { fireResistance: 10 } : {}),
  };
}

function addTo(target: StatBag, key: string, amount: number | undefined) {
  if (!target[key]) target[key] = 0;
  if (amount) target[key] += amount;
}

const HANDS = ["handLeft", "handRight"];
const WEAPON_TYPES = ["weapon", ...RANGED_TYPES];

function heldItem(player: StatsInput, hand: string) {
  return player.activeItemSlots?.includes(hand) ? player.equipment?.[hand] : undefined;
}

/**
 * Work out a character's full stats from its base stats, gear, abilities, set bonuses and buffs.
 * Does not change its input: the caller stores `stats`, `offHandStats` and `setPieces`.
 *
 * Each weapon is its own: a dual-wielder's swings use one hand's weapon (its damage, delay,
 * effects, triggers), never both.
 */
export function calculateStats(player: StatsInput, shouldHeal = false): StatsResult {
  const isDualWielding = HANDS.every((hand) =>
    WEAPON_TYPES.includes(heldItem(player, hand)?.type ?? ""),
  );
  if (!isDualWielding) return calculateHandStats(player, shouldHeal);

  const main = calculateHandStats(player, shouldHeal, "handLeft");
  const off = calculateHandStats(player, shouldHeal, "handRight");
  main.stats.offHandAttackDelay = off.stats.attackDelay;
  return { ...main, offHandStats: off.stats };
}

/** `calculateStats` for one hand's swings: the weapon in `skipHand` gives no swing stats or triggers. */
function calculateHandStats(
  player: StatsInput,
  shouldHeal: boolean,
  skipHand?: string,
): StatsResult {
  const { equipment = {}, abilities = {}, buffs = [] } = player;
  // disregard items that are not actively equipped
  const allSlots = Object.keys({ ...abilities, ...equipment }).filter((slot) =>
    player.activeItemSlots?.includes(slot),
  );
  const totalPercentStats: StatBag = {};
  const ns: StatBag = JSON.parse(JSON.stringify(player.baseStats));
  const setList: Record<string, number> = {};

  const current = Object.keys(player.stats).length ? player.stats : { hp: 0, mp: 0, exp: 0 };

  if (!ns.triggers) {
    ns.triggers = [];
  }

  /* Get stats from equipped abilities and items */
  allSlots.forEach((eKey) => {
    const item = abilities[eKey] || equipment[eKey];
    if (item) {
      if (item.setName) {
        if (setList[item.setName]) {
          let amountThisItem = 0;
          allSlots.forEach((aKey) => {
            const aItem = abilities[aKey] || equipment[aKey];
            if (aItem && aItem.key == item.key) {
              amountThisItem++;
            }
          });
          if (amountThisItem == 1) {
            setList[item.setName]++;
          }
        } else {
          setList[item.setName] = 1;
        }
      }
      /* The other hand's weapon still gives what isn't about swinging (spell power, cast speed) */
      const isOtherHand = eKey === skipHand;
      if (item.percentStats) {
        Object.keys(item.percentStats).forEach((key) => {
          if (!totalPercentStats[key]) {
            totalPercentStats[key] = item.percentStats![key];
          } else {
            totalPercentStats[key] += item.percentStats![key];
          }
        });
      }
      if (item.stats) {
        Object.keys(item.stats).forEach((key) => {
          if (!isOtherHand || !isSwingStat(key)) addTo(ns, key, item.stats![key]);
        });
      }
      if (item.triggers && !isOtherHand) {
        item.triggers.forEach((trigger) => {
          ns.triggers.push(trigger);
        });
      }
    }
  });

  /* A carried bag is worn: it counts towards its set once, like any other piece */
  const bagKeys = new Set<string | undefined>();
  for (const bag of player.inventory ?? []) {
    if (bag?.base !== "bag" || !bag.setName || bagKeys.has(bag.key)) continue;
    bagKeys.add(bag.key);
    const worn = allSlots.some((slot) => (abilities[slot] || equipment[slot])?.key === bag.key);
    if (!worn) setList[bag.setName] = (setList[bag.setName] ?? 0) + 1;
  }

  /* Each set adds every bonus its worn pieces reach */
  Object.keys(setList).forEach((setName) => {
    const bonus = reachedSetBonus(setName, setList[setName]);
    Object.keys(bonus.percentStats).forEach((key) => {
      addTo(totalPercentStats, key, bonus.percentStats[key]);
    });
    Object.keys(bonus.stats).forEach((key) => {
      const itemStat = bonus.stats[key];
      // Unlike items and buffs, a stat the character doesn't have yet is not created here.
      if (itemStat) ns[key] += itemStat;
    });
    bonus.triggers.forEach((trigger) => ns.triggers.push(trigger));
  });

  buffs.forEach((buff) => {
    if (buff.stats) {
      Object.keys(buff.stats).forEach((key) => {
        addTo(ns, key, buff.stats![key]);
      });
    }
    if (buff.percentStats) {
      Object.keys(buff.percentStats).forEach((key) => {
        addTo(totalPercentStats, key, buff.percentStats![key]);
      });
    }
  });

  /* The base values get calculated here for percentStats */
  Object.keys(totalPercentStats).forEach((key) => {
    const percentIncrease = Math.floor(ns[key] * (totalPercentStats[key] / 100));
    if (key == "vitality" || key == "dexterity" || key == "strength" || key == "intelligence")
      ns[key] += percentIncrease;
  });

  ns.maxHp = ns.maxHp + ns.vitality * HP_PER_VITALITY;
  ns.maxMp = ns.maxMp + ns.intelligence * MP_PER_INTELLIGENCE;
  ns.magicFind = ns.magicFind || 0;
  ns.expGain = ns.expGain || 0;
  ns.maxExp = ns.maxExp || 0;
  ns.exp = current.exp || 0;
  ns.fireResistance = ns.fireResistance || 0;
  ns.lightResistance = ns.lightResistance || 0;
  ns.waterResistance = ns.waterResistance || 0;
  ns.earthResistance = ns.earthResistance || 0;
  /* Flat spell power (gear, intelligence), then more of it by percent, as hp is */
  ns.spellPower = Math.floor(
    ((ns.spellPower || 0) + ns.intelligence * SPELL_POWER_PER_INTELLIGENCE) *
      (1 + (totalPercentStats.spellPower ?? 0) / 100),
  );
  ns.attackDelay = ns.attackDelay || 0;
  ns.castDelay = ns.castDelay || 1000;
  ns.regenHp = (ns.regenHp ?? BASE_REGEN_HP) + Math.floor(ns.vitality / REGEN_HP_PER_VITALITY);
  ns.regenMp =
    (ns.regenMp ?? BASE_REGEN_MP) + Math.floor(ns.intelligence / REGEN_MP_PER_INTELLIGENCE);
  ns.chargeSpeed = ns.chargeSpeed || 0;
  ns.armorPierce = ns.armorPierce || 0;
  ns.defense = ns.defense + Math.floor(ns.strength / 2);
  ns.critChance = ns.critChance + ns.dexterity * CRIT_PER_DEXTERITY;
  ns.walkSpeed = ns.walkSpeed + ns.dexterity * WALK_SPEED_PER_DEXTERITY;
  ns.dodgeChance = ns.dodgeChance + ns.dexterity * DODGE_PER_DEXTERITY;
  ns.hpSteal = ns.hpSteal || 0;
  ns.mpSteal = ns.mpSteal || 0;

  // Capped values
  if (ns.walkSpeed < 15) ns.walkSpeed = 15;
  if (ns.walkSpeed > 600) ns.walkSpeed = 600;
  if (ns.critChance > 100) ns.critChance = 100;
  if (ns.dodgeChance > MAX_AVOIDANCE) ns.dodgeChance = MAX_AVOIDANCE;
  for (const element of RESISTANCES) {
    if (ns[element] > MAX_RESISTANCE) ns[element] = MAX_RESISTANCE;
  }
  if (ns.blockChance > MAX_AVOIDANCE) ns.blockChance = MAX_AVOIDANCE;
  if (ns.castDelay < MIN_DELAY_MS) ns.castDelay = MIN_DELAY_MS;
  if (ns.attackDelay < MIN_DELAY_MS) ns.attackDelay = MIN_DELAY_MS;

  const isRanged = HANDS.some(
    (hand) => hand !== skipHand && isRangedType(heldItem(player, hand)?.type),
  );
  finishDamage(ns, isRanged);

  /* Any percentStat value that needs to be pre-calculated goes here  */
  Object.keys(totalPercentStats).forEach((key) => {
    const percentIncrease = Math.floor(ns[key] * (totalPercentStats[key] / 100));
    if (key == "maxHp" || key == "maxMp" || key == "defense" || key == "walkSpeed")
      ns[key] += percentIncrease;
  });
  /* More weapon damage by percent (brute), after fists, weapon and attribute have added up */
  const damagePercent = (totalPercentStats.damage ?? 0) / 100;
  ns.minDamage += Math.floor(ns.minDamage * damagePercent);
  ns.maxDamage += Math.floor(ns.maxDamage * damagePercent);
  /* More fire or water damage from gear: combat scales every such roll by it, weapon or spell */
  ns.fireDamagePercent = totalPercentStats.fireDamage ?? 0;
  ns.waterDamagePercent = totalPercentStats.waterDamage ?? 0;

  /* Speed mods add up into one "increased speed" total, and the delay is divided by it (+100% is
     half the delay), so each one still helps but never reaches zero. A negative delay percent is
     more speed; a positive one is slowness and stretches the delay the same way. */
  const faster = (delay: number, percent = 0) => {
    const speed = -percent / 100;
    const scaled = speed >= 0 ? delay / (1 + speed) : delay * (1 - speed);
    return Math.max(MIN_DELAY_MS, Math.round(scaled));
  };
  const fromDexterity = -ns.dexterity * ATTACK_SPEED_PER_DEXTERITY;
  const fromIntelligence = -ns.intelligence * CAST_SPEED_PER_INTELLIGENCE;
  ns.attackDelay = faster(ns.attackDelay, (totalPercentStats.attackDelay ?? 0) + fromDexterity);
  ns.castDelay = faster(ns.castDelay, (totalPercentStats.castDelay ?? 0) + fromIntelligence);

  // Moving values
  if (current.hp <= 0) ns.hp = shouldHeal ? ns.maxHp : 0;
  else if (current.hp > ns.maxHp) ns.hp = ns.maxHp;
  else ns.hp = current.hp;
  if (current.mp <= 0) ns.mp = shouldHeal ? ns.maxMp : 0;
  else if (current.mp > ns.maxMp) ns.mp = ns.maxMp;
  else ns.mp = current.mp;

  return { stats: ns, setPieces: setList };
}
