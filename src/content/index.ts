export { assetList } from "./assets/asset-list";
export { baseAssets } from "./assets/recolor-assets";
export type { AssetDefinition } from "./assets/asset-types";
export { CLASS_ICON_MAP } from "./assets/class-icons";
export { getAttackHandOffset, getFrameHands } from "./assets/attack-hands";
export {
  HAND_REACH,
  RANGE_MULTIPLIER,
  WEAPON_GRIP,
  WEAPON_TIPS,
  getMeleeRange,
  getWeaponLength,
  getPreviewGrip,
  getWeaponTip,
} from "./assets/weapon-tips";
export {
  getBody,
  getBodyShape,
  type HandPose,
  hasAnyHand,
  type BodyData,
  type BodyDefinition,
  type BodyHabitat,
  type BodyShape,
} from "./bodies/bodies";
export { shadowOf, shadowPixels, type ShadowShape } from "./bodies/shadow";
export { currentHabitat, habitatTexture } from "./bodies/habitats";
export { iconList } from "./assets/icon-list";
export { getLayerOrder } from "./assets/layer-order";
export { resolveAsset } from "./assets/resolve-asset";
export { soundList } from "./assets/sound-list";
export { hairTintNames, hairTints, skinTints } from "./assets/tints";
export {
  DEFAULT_WHISKERS,
  faceTextures,
  genders,
  rolledBeardTextures,
  hairTextureNames,
  hairTextures,
  whiskersTextureNames,
  whiskersTextures,
} from "./assets/looks";
export { buffList, type BuffName } from "./buffs/buff-list";
export type { BuffDefinition } from "./buffs/buff-types";
export { buffAtLevel, growsWithLevel } from "./buffs/buff-level";
export { buffIcon } from "./buffs/buff-icon";
export { bubbleIconKeys, type BubbleIcon } from "./assets/bubble-icons";
export { DOT_TICK_MS, isDotStat } from "./buffs/damage-over-time";
export { HEAL_TICK_MS, REST_TICK_MS } from "./buffs/heal-over-time";
export type { TriggerDefinition } from "./buffs/trigger-types";
export { mergeTriggers } from "./buffs/trigger-merge";
export {
  ACCESSORY_HIDING_HELMETS,
  FACE_HIDING_ACCESSORIES,
  FACE_HIDING_HELMETS,
  HAIR_HIDING_ACCESSORIES,
  HAIR_HIDING_HELMETS,
  helmetArt,
} from "./items/hiding";
export { Item } from "./items/item";
export { ItemBuilder, rarityForSlots, takesSlots } from "./items/item-builder";
export { ITEM_CATALOG, getCatalogItem, type CatalogItem } from "./items/item-catalog";
export { MAGIC_FIND_HALF_POINT, randomDropLevels, rollSlots } from "./items/item-drops";
export { ITEM_KEYS, findItemKey, joinItemWords, type ItemLook } from "./items/item-keys";
export { readRef, type AnyItemRef, type ItemDrop } from "./items/item-refs";
export { getSetBonus, reachedSetBonus, type SetBonus } from "./items/item-sets";
export { gearFamilies } from "./items/gear-data";
export { coreMaterial, salvageMaterial } from "./items/core-material";
export { forgeCraftOf, type ForgeCraft } from "./items/forge-craft";
export { ORE_PER_INGOT, smeltPrice, smeltsInto } from "./items/smelting";
export { isBar, isGem, jewelFor, jewelPrice, type JewelKind } from "./items/jewelcraft";
export {
  MAX_SLOTS,
  RANGED_TYPES,
  WEAPON_TYPE_NAMES,
  isRangedType,
  type GearType,
} from "./items/gear-types";
export {
  canSlotMod,
  itemEffects,
  weaponEffects,
  modGearTypes,
  sumMods,
  type ItemEffect,
  type ModName,
  type ScaledMod,
} from "./items/mods";
export { ITEM_RARITIES, type BuiltItem, type ItemRarity } from "./items/item-types";
export { getMapByName } from "./maps/get-map";
export { currentMapName, type MapName } from "./maps/renamed-maps";
export { mapImageList } from "./maps/map-image-list";
export { mapList } from "./maps/map-list";
export { mapTitle } from "./maps/map-title";
export { musicCredits } from "./maps/music-credits";
export {
  SEASONS,
  SEASON_ICONS,
  EARTH_ICON,
  type MapSeasons,
  type Season,
  type SeasonIcon,
} from "./maps/seasons";
export { actors, isActorId, type ActorId } from "./actors/actors";
export type { ActiveTimes, ActorDefinition, MobProfile } from "./actors/actor-types";
export { ADVENTURER_NAMES } from "./actors/adventurer-names";
export {
  BEHAVIOR_NEEDS,
  DEFAULT_BEHAVIORS,
  DEFAULT_HUNT_RANGE,
  DEFAULT_HUNT_CROWD,
  DEFAULT_HUNT_REST,
  DEFAULT_LOOT_RANGE,
  DEFAULT_SUMMON_EVERY,
  DEFAULT_SUMMON_MAX,
  DEFAULT_TRAVEL_STAY,
  DEFAULT_WANDER_RADIUS,
  type ActorBehaviors,
  type BehaviorId,
  type BehaviorOptions,
} from "./actors/behaviors";
export { Quest, type QuestObjective } from "./quests/quest";
export { QuestBuilder } from "./quests/quest-builder";
export { questList, type QuestId } from "./quests/quest-list";
export { findSpell, spellDetails } from "./spells/spell-details";
export type { SpellDefinition, SpellLook, Strikable } from "./spells/spell-types";
export { CHAR_CLASSES } from "./stats";
export type { CharClass } from "./stats";
export { PREVIEW_DICE, cloneJson, randomNumber, type Dice } from "./random";
export { toRoman } from "./roman";
export { itemLinkName } from "./items/item-link-name";
export { LEVELS_PER_POWER, levelPower, tierLevel } from "./power-curve";
