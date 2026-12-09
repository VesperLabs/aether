import {
  ITEM_CATALOG,
  MAX_SLOTS,
  randomDropLevels,
  sumMods,
  type CatalogItem,
  type Dice,
} from "@/content";

/** The item spent to roll a level reward again. */
export const REROLL_ITEM_KEY = "rerollDice";

/** One thing a level reward offers: an item by key, with its mod slots (gear) or amount (stacks). */
export interface RewardChoice {
  key: string;
  slots?: number;
  amount?: number;
}

/** A level's reward, waiting to be claimed: one choice from a skill, a card, an item and an extra. */
export interface LevelReward {
  level: number;
  choices: RewardChoice[];
}

/** What the roll reads about the player. */
export interface RewardInput {
  level: number;
  charClass?: string;
  /** Every item they hold anywhere (bags, skills, gear), by key and amount. */
  owned: readonly { key: string; amount?: number }[];
  /** The item type of each piece of gear they wear, and its level. */
  equipped: readonly { type: string; level: number }[];
}

/** Cards come from mobs this many levels below the player, so they never beat current drops. */
const CARD_LEVEL_SPREAD = 10;
/** Gear offered is at most this many levels below the player. */
const GEAR_LEVEL_SPREAD = 4;
/** A skill rank reached within this many levels counts as new: only new ones are offered. */
const NEW_SKILL_LEVELS = 4;
/** A card from a mob within this many levels of the player's is newly revealed, and comes up more. */
const NEW_CARD_LEVELS = 3;
const NEW_CARD_WEIGHT = 4;
/**
 * Gear choices are now and then a jackpot: a pristine (every slot), a unique or a set piece. Rare
 * enough that a whole character sees only a few, and far fewer than farming finds. A unique or set
 * roll with nothing the player can use becomes a pristine.
 */
const SET_CHANCE = 0.005;
const UNIQUE_CHANCE = 0.01;
const PRISTINE_CHANCE = 0.03;
/** Otherwise gear has 2 blank slots, or 3 this often. */
const THREE_SLOT_CHANCE = 0.15;
/** How often the item choice is a stack of potions instead of gear. */
const POTION_CHANCE = 0.3;
/** Each potion choice is this many potions, plus one per few levels. */
const POTION_BASE_AMOUNT = 5;
const POTION_LEVELS_PER_EXTRA = 3;
/**
 * How often the first choice is a skill, when one is new to the player. Few spells exist per
 * class, so a skill every level would run them dry: otherwise it's another card, gear or gold.
 */
const SKILL_CHANCE = 0.35;
/** A gold choice: this much, plus this much per level, so it keeps up as the player grows. */
const GOLD_BASE = 20;
const GOLD_PER_LEVEL = 10;
/** The key a gold choice goes by: it pays into the purse instead of the bags (see `claim`). */
export const GOLD_REWARD_KEY = "gold";
/**
 * A materials choice, since crafting materials are slow to farm: mostly a little stack of the
 * common ones at the player's newest tier (ore, wood, cloth, hide), sometimes a gem or two, and
 * rarely a precious ore (silver, gold, platinum). Always raw, as mobs drop them: never an ingot or
 * a bar, which are what the forge makes.
 */
const COMMON_MATERIALS = new Set(["ore", "wood", "cloth", "hide"]);
/** The materials each class makes its gear of come up this many times more often. */
const CLASS_MATERIALS: Record<string, readonly string[]> = {
  warrior: ["ore"],
  rogue: ["hide", "ore"],
  mage: ["wood", "cloth"],
  cleric: ["wood", "cloth"],
};
const OWN_MATERIAL_WEIGHT = 4;
const GEM_CHANCE = 0.2;
const PRECIOUS_CHANCE = 0.05;
const MATERIAL_STACK = [3, 5] as const;
/**
 * A choice of catching balls: the best one the player has reached (`capturing` balls, given out
 * on purpose, never dropped). The two lower tiers come 3 to a stack, the better ones 2.
 */
const BALL_STACK_BY_TIER: Record<number, number> = { 1: 3, 2: 3, 3: 2, 4: 2 };
/** Holding this many of a card makes it rarer to be offered again. */
const ENOUGH_CARDS = 2;

/** What each class leads with, so cards and gear for its stats come up more. */
const CLASS_LEADS: Record<string, readonly string[]> = {
  warrior: ["strength"],
  rogue: ["dexterity"],
  mage: ["intelligence"],
  cleric: ["intelligence", "vitality"],
};
const ATTRIBUTES = ["strength", "dexterity", "intelligence", "vitality"];

/** Gear types an item reward may be. Spells are the skill choice; bags never. */
const GEAR_TYPES = new Set([
  "weapon",
  "bow",
  "crossbow",
  "helmet",
  "armor",
  "boots",
  "pants",
  "gloves",
  "shield",
  "accessory",
  "ring",
  "amulet",
]);

const CATALOG = Object.values(ITEM_CATALOG);

/** One of `options`, each as likely as its weight; undefined when there are none. */
function pick<T>(dice: Dice, options: readonly { value: T; weight: number }[]): T | undefined {
  const total = options.reduce((sum, o) => sum + o.weight, 0);
  if (total <= 0) return undefined;
  let left = dice.random() * total;
  for (const { value, weight } of options) {
    left -= weight;
    if (left < 0) return value;
  }
  return options[options.length - 1]?.value;
}

const usableBy = (item: CatalogItem, charClass?: string) => {
  const needs = item.requirements?.charClass;
  return !needs || needs === charClass;
};

const leads = (charClass?: string) => CLASS_LEADS[charClass ?? ""] ?? [];

/**
 * A skill of the player's class, at the best rank they've reached, that they don't hold at that
 * rank or better: only one new to them (a rank just reached, or a spell they've never held), so
 * the levels between ranks don't offer the same spell again. Undefined when there's none.
 */
function rollSkill(dice: Dice, input: RewardInput, owned: Set<string>): RewardChoice | undefined {
  const reached = CATALOG.filter(
    (item) =>
      item.type === "spell" &&
      !item.exclusive &&
      item.requirements?.charClass === input.charClass &&
      item.level <= input.level,
  );
  const best = new Map<string, CatalogItem>();
  for (const item of reached) {
    if (item.level > (best.get(item.base)?.level ?? -1)) best.set(item.base, item);
  }
  const heldRank = (base: string) =>
    Math.max(0, ...reached.filter((i) => i.base === base && owned.has(i.key)).map((i) => i.level));
  const skills = [...best.values()].filter(
    (item) =>
      item.level > heldRank(item.base) &&
      (input.level - item.level < NEW_SKILL_LEVELS || heldRank(item.base) === 0),
  );
  const key = pick(
    dice,
    skills.map((item) => ({ value: item.key, weight: 1 })),
  );
  return key ? { key } : undefined;
}

/** How well a card's mod suits the class: its own stat more, another class's stat less. */
function cardWeight(item: CatalogItem, input: RewardInput, counts: Map<string, number>): number {
  const stats = item.mod ? Object.keys(sumMods([item.mod], 1).stats) : [];
  const own = leads(input.charClass);
  let weight = 1;
  if (stats.some((stat) => own.includes(stat))) weight *= 3;
  else if (stats.some((stat) => ATTRIBUTES.includes(stat))) weight *= 0.3;
  if ((counts.get(item.key) ?? 0) >= ENOUGH_CARDS) weight *= 0.2;
  return weight;
}

/** The newest cards the player has reached come up more, so each level shows off what's new. */
function revealWeight(mobLevel: number, newest: number): number {
  return mobLevel > newest - NEW_CARD_LEVELS ? NEW_CARD_WEIGHT : 1;
}

/** A plain mob's card from below the player's level (never a boss's), suited to their class. */
function rollCard(
  dice: Dice,
  input: RewardInput,
  counts: Map<string, number>,
  /** Another card already offered, never offered twice. */
  besides?: string,
): RewardChoice | undefined {
  const cards = CATALOG.filter(
    (item) => item.base === "card" && item.rarity === "magic" && item.key !== besides,
  );
  const mobLevel = (item: CatalogItem) => (item as { mobLevel?: number }).mobLevel ?? 1;
  const below = cards.filter((item) => mobLevel(item) < input.level);
  const inRange = below.filter((item) => mobLevel(item) >= input.level - CARD_LEVEL_SPREAD);
  /* At the first levels nothing is below: the weakest cards there are */
  const lowest = Math.min(...cards.map(mobLevel));
  const pool = inRange.length
    ? inRange
    : below.length
      ? below
      : cards.filter((c) => mobLevel(c) === lowest);
  const newest = Math.max(...pool.map(mobLevel));
  const key = pick(
    dice,
    pool.map((item) => ({
      value: item.key,
      weight: cardWeight(item, input, counts) * revealWeight(mobLevel(item), newest),
    })),
  );
  return key ? { key } : undefined;
}

/** How much a piece of gear would help: an empty or outgrown slot, and the class's own stats. */
function gearWeight(item: CatalogItem, input: RewardInput): number {
  const worn = input.equipped.filter((e) => e.type === item.type);
  let weight = 1;
  if (!worn.length || worn.some((e) => e.level < item.level)) weight *= 3;
  const needs = Object.entries(item.requirements ?? {}).filter(([k]) => ATTRIBUTES.includes(k));
  const top = needs.sort(([, a], [, b]) => Number(b) - Number(a))[0]?.[0];
  if (top) weight *= leads(input.charClass).includes(top) ? 4 : 0.25;
  return weight;
}

/**
 * Gear at the player's newest tier that their class can use, with blank mod slots for cards:
 * mostly 2 or 3, rarely all of them, and more rarely still a unique or set piece (see
 * `SET_CHANCE`).
 */
function rollGear(dice: Dice, input: RewardInput): RewardChoice | undefined {
  const gear = CATALOG.filter(
    (item) =>
      GEAR_TYPES.has(item.type) &&
      randomDropLevels(item.key) &&
      item.level <= input.level &&
      item.level > input.level - GEAR_LEVEL_SPREAD - 8 &&
      usableBy(item, input.charClass),
  );
  const roll = dice.random();
  const special = roll < SET_CHANCE ? "set" : roll < SET_CHANCE + UNIQUE_CHANCE ? "unique" : null;
  if (special) {
    const key = pickGear(
      dice,
      input,
      gear.filter((item) => item.rarity === special),
    );
    if (key) return { key, slots: MAX_SLOTS };
  }
  const plain = gear.filter((item) => item.rarity !== "unique" && item.rarity !== "set");
  const key = pickGear(dice, input, plain);
  if (!key) return undefined;
  const pristine = special || roll < SET_CHANCE + UNIQUE_CHANCE + PRISTINE_CHANCE;
  return { key, slots: pristine ? MAX_SLOTS : dice.random() < THREE_SLOT_CHANCE ? 3 : 2 };
}

/** One of `gear` at its newest tier, so a reward is never already outgrown, weighted to help. */
function pickGear(dice: Dice, input: RewardInput, gear: CatalogItem[]): string | undefined {
  const top = Math.max(...gear.map((item) => item.level));
  return pick(
    dice,
    gear
      .filter((item) => item.level === top)
      .map((item) => ({ value: item.key, weight: gearWeight(item, input) })),
  );
}

/** The strongest HP or MP potion the player has reached, the one they hold fewer of. */
function rollPotions(input: RewardInput, counts: Map<string, number>): RewardChoice | undefined {
  const best = (base: string) =>
    CATALOG.filter(
      (item) => item.base === base && !item.exclusive && item.level <= input.level,
    ).sort((a, b) => b.level - a.level)[0];
  const potions = [best("hpPotion"), best("mpPotion")].filter((p): p is CatalogItem => !!p);
  const total = (base: string) =>
    CATALOG.filter((i) => i.base === base).reduce((sum, i) => sum + (counts.get(i.key) ?? 0), 0);
  const potion = potions.sort((a, b) => total(a.base) - total(b.base))[0];
  if (!potion) return undefined;
  const amount = POTION_BASE_AMOUNT + Math.floor(input.level / POTION_LEVELS_PER_EXTRA);
  return { key: potion.key, amount };
}

/** The newest tier of the materials `matches` takes that the player has reached. */
function newestOf(input: RewardInput, matches: (item: CatalogItem) => boolean) {
  const reached = CATALOG.filter(
    (item) => item.line && matches(item) && !item.exclusive && item.level <= input.level,
  );
  const top = Math.max(...reached.map((item) => item.level));
  return reached.filter((item) => item.level === top);
}

/** A little stack of crafting materials: common ones mostly, a gem now and then, a precious ore rarely. */
function rollMaterials(dice: Dice, input: RewardInput): RewardChoice | undefined {
  const roll = dice.random();
  const [matches, amount] =
    roll < PRECIOUS_CHANCE
      ? [(item: CatalogItem) => item.line === "ore" && item.rarity === "rare", 1]
      : roll < PRECIOUS_CHANCE + GEM_CHANCE
        ? [(item: CatalogItem) => item.line === "gem", dice.random() < 0.5 ? 1 : 2]
        : [
            (item: CatalogItem) =>
              COMMON_MATERIALS.has(item.line ?? "") && item.rarity === "common",
            MATERIAL_STACK[0] +
              Math.floor(dice.random() * (MATERIAL_STACK[1] - MATERIAL_STACK[0] + 1)),
          ];
  const own = CLASS_MATERIALS[input.charClass ?? ""] ?? [];
  const key = pick(
    dice,
    newestOf(input, matches).map((item) => ({
      value: item.key,
      weight: (item.dropWeight ?? 1) * (own.includes(item.line ?? "") ? OWN_MATERIAL_WEIGHT : 1),
    })),
  );
  return key ? { key, amount } : undefined;
}

/** A little stack of the best catching ball the player has reached. */
function rollBalls(input: RewardInput): RewardChoice | undefined {
  const ball = CATALOG.filter((item) => item.buffs?.capturing && item.level <= input.level).sort(
    (a, b) => b.level - a.level,
  )[0];
  if (!ball) return undefined;
  return { key: ball.key, amount: BALL_STACK_BY_TIER[ball.tier ?? 1] ?? 2 };
}

/** A stack of gold that grows with the player's level. */
const rollGold = (input: RewardInput): RewardChoice => ({
  key: GOLD_REWARD_KEY,
  amount: GOLD_BASE + GOLD_PER_LEVEL * input.level,
});

/** How many of each key the player holds. */
function countOwned(owned: RewardInput["owned"]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { key, amount } of owned) counts.set(key, (counts.get(key) ?? 0) + (amount ?? 1));
  return counts;
}

/**
 * The reward for reaching `input.level`: a first choice, a card from a lower mob, and gear or a
 * stack of potions. The first is now and then a skill of the player's class, new to them;
 * otherwise, or with none new, it's another card, more gear (or potions), crafting materials,
 * catching balls or a stack of gold. A
 * card with nothing to offer becomes gear too, so there are always three, plus a fourth: another card, gear, materials, balls or gold.
 */
export function rollLevelReward(dice: Dice, input: RewardInput): LevelReward {
  const counts = countOwned(input.owned);
  const owned = new Set(counts.keys());
  const item = () =>
    (dice.random() < POTION_CHANCE ? undefined : rollGear(dice, input)) ??
    rollPotions(input, counts);
  const skill = dice.random() < SKILL_CHANCE ? rollSkill(dice, input, owned) : undefined;
  const card = rollCard(dice, input, counts);
  const extra = () => {
    const roll = dice.random();
    if (roll < 1 / 5) return rollCard(dice, input, counts, card?.key) ?? item();
    if (roll < 2 / 5) return item();
    if (roll < 3 / 5) return rollMaterials(dice, input) ?? rollGold(input);
    if (roll < 4 / 5) return rollBalls(input) ?? rollGold(input);
    return rollGold(input);
  };
  const choices = [skill ?? extra(), card ?? item(), item(), extra()].filter(
    (choice): choice is RewardChoice => !!choice,
  );
  return { level: input.level, choices };
}

/**
 * Claims choice `index` of the reward for `level`: the choice, and the rewards left waiting.
 * Undefined when there is no such reward or choice.
 */
export function claimLevelReward(
  rewards: readonly LevelReward[],
  level: number,
  index: number,
): { choice: RewardChoice; rest: LevelReward[] } | undefined {
  const reward = rewards.find((r) => r.level === level);
  const choice = reward?.choices[index];
  if (!choice) return undefined;
  return { choice, rest: rewards.filter((r) => r !== reward) };
}
