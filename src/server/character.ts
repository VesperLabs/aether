import { addStackAmounts } from "@/rules/loot";
import type { AbilitySlot } from "@/rules/spells";
import type { Hand } from "@/rules/combat";
import type { StatBag } from "@/rules/stats";
import type { ServerWorld } from "./server-world";
import { CharacterModel, getActiveItemSlots } from "@/rules/character";
import { applyCalculatedStats } from "./character-stats";
import {
  applyAttackDamage,
  applyDamage,
  applyElementalDamage,
  applySpellDamage,
} from "./character-combat";
import {
  applyAddBuff,
  applyCheckIsResting,
  applyDispel,
  applyExpireBuff,
  applyExpireBuffs,
  applyRegen,
} from "./character-buffs";
import {
  getPlayerQuests,
  markKeeperObjectivesReady,
  nextNpcKillCount,
  type PlayerQuestRecord,
} from "@/rules/quests";
import type { Quest } from "@/content";
import { applyAcceptQuest, applyCompleteQuest } from "./character-quests";
import { calculateNextMaxExp, classAttributes } from "@/rules/stats";
import type { ElementalDamages } from "@/rules/combat";
import type { AbilityDetails } from "@/rules/spells";
import { expireUnfitBuffs } from "@/rules/buffs";
import type { BuffRequest } from "./character-buffs";
import { applyDotDeath } from "./dot-death";
import type { ShotContact } from "./shot-impact";
import type { CharacterCast } from "./actions";
import {
  type FoundSlot,
  addInventoryItem,
  deleteAbilityAtId,
  deleteBagItemAtId,
  deleteInventoryItemAtId,
  findAbilityById,
  findBagItemById,
  findBagItemBySlot,
  findFirstOpenBag,
  findEquipmentById,
  findInventoryItemById,
  findOpenBagSlot,
  isInventoryFull,
  setBagItem,
  subtractAbilityAtId,
  subtractBagItemAtId,
  subtractInventoryItemAtId,
  updateBagItemAtId,
  updateInventoryItemAtId,
  withoutSlot,
} from "@/rules/inventory";

/** What a character is created from: the shared constructor args, plus the room it is in. */
// Legacy: loaded users and NPC definitions both flow in here untyped.
export type CharacterArgs = Record<string, any>;

export class ServerCharacter extends CharacterModel {
  world: ServerWorld;
  /** Net id for the binary pose wire, set when the character joins the world. */
  nid!: number;
  /** How far behind the server this character sees others: players report it, npcs see live. */
  viewLagMs = 0;
  /** The party it is in: players', and adventurers who joined one. */
  partyId?: string | null;
  /** The timed spell being cast, if any (see `actions/casting.ts`). */
  pendingCast?: CharacterCast;
  /** Dual-wielding only: the stats the left hand's swings use (see `calculateStats`). */
  declare offHandStats?: StatBag;
  constructor(world: ServerWorld, args: CharacterArgs) {
    super();
    this.world = world;
    this.initCharacter(args, world.now);
    this.room = args?.room;
  }
  /** Who this is in events and messages: a player's socket id, an NPC's id. */
  get characterId(): string {
    return this.kind === "player" ? this.socketId : this.id;
  }
  /** Runs once per tick. Players and NPCs override it. */
  update(_time: number, _delta: number) {}
  destroy(_fromScene?: boolean) {}
  getQuests() {
    return getPlayerQuests(this, this.world.quests);
  }
  /* make sure character can wear items */
  calculateActiveItemSlots() {
    this.activeItemSlots = getActiveItemSlots(this);
    this.updateVisibleEquipment();
  }
  calculateElementalDamage(eleDamages: ElementalDamages, victim: ServerCharacter) {
    return applyElementalDamage(eleDamages, victim);
  }
  calculateStats(shouldHeal = false) {
    this.calculateActiveItemSlots();
    applyCalculatedStats(this, shouldHeal);
    //update server data on what hands we have items in
    this.visibleEquipment = this.getVisibleEquipment();
    /* A buff that needs a weapon in hand (a readied backstab) goes once it isn't held: the next
     * `expireBuffs` takes it off and tells everyone */
    this.buffs = expireUnfitBuffs(this.buffs, this);
  }
  calculateSpellDamage(
    victim: ServerCharacter,
    abilityDetails: AbilityDetails | undefined,
  ): Array<Hit> {
    return applySpellDamage(this, victim, abilityDetails);
  }
  calculateAttackDamage(
    victim: ServerCharacter,
    abilityDetails: AbilityDetails | undefined,
  ): Array<Hit> {
    return applyAttackDamage(this, victim, abilityDetails);
  }
  calculateDamage(
    victim: ServerCharacter,
    abilitySlot?: AbilitySlot,
    hand?: Hand,
    ability?: AbilityDetails,
    /** When the hit landed, if it was held back (see `npc-hits.ts`): dodges are judged then. */
    hitAt?: number,
  ): Array<Hit> {
    return applyDamage(this, victim, abilitySlot, hand, ability, hitAt);
  }
  /** `isHealing` false: damage over time still ticks, nothing heals. */
  doRegen(isHealing = true) {
    applyRegen(this, isHealing);
    applyDotDeath(this);
  }
  setDead() {
    //placeholder
  }
  fillHpMp(): void {
    this.stats.hp = this.stats.maxHp;
    this.stats.mp = this.stats.maxMp;
  }
  assignExp(amount: number): boolean {
    if (!Number.isInteger(amount)) return false;
    let didLevel = false;
    this.stats.exp += amount;
    while (this.stats.exp >= this.baseStats.maxExp) {
      let trailingExp = this.stats.exp - this.baseStats.maxExp;
      this.stats.exp = trailingExp;
      this.baseStats.level++;
      this.baseStats.maxExp = calculateNextMaxExp(this.baseStats.level);
      Object.assign(this.baseStats, classAttributes(this.baseStats.level, this.charClass));
      didLevel = true;
    }
    this.calculateStats();
    if (didLevel) this.fillHpMp();
    return didLevel;
  }
  addBuff(args: BuffRequest) {
    return applyAddBuff(this, args);
  }
  /** Starts a shove: NPCs are moved by the server, players by their own client when told. */
  knockBack(angle: number) {
    this.state.knockbackAt = this.world.now();
    this.state.knockbackAngle = angle;
    if (this.kind === "player" && this.socketId) {
      this.world.events.emit("playerKnockedBack", { socketId: this.socketId, angle });
    }
  }
  //checks if out of combat, adds rest buff it should be resting
  checkIsResting() {
    return applyCheckIsResting(this);
  }
  dispelBuffsByProperty(prop: keyof Buff, value = true) {
    applyDispel(this, prop, value);
  }
  expireBuff(name: string) {
    applyExpireBuff(this, name);
  }
  /* Runs in update loop and removed buffs from player that are expired.
  Will also flag the player to hasBuffChanges so their state gets sent to client */
  expireBuffs(forceExpire = false) {
    applyExpireBuffs(this, forceExpire);
  }
  /**
   * `ability` is what the spell carries, as it was cast: a thrown item is gone before it lands.
   * `shot`, for one that flew there, gets its impacts reported once they are rolled.
   */
  doHit(
    _ids: Array<string>,
    _abilitySlot?: AbilitySlot,
    _hand?: Hand,
    _ability?: AbilityDetails,
    _shot?: ShotContact,
  ): void {
    //placeholder
  }
  setLockedPlayerId(id: string | null | undefined) {
    //placeholder
  }
  /* Inventory, equipment, bags and abilities: the rules live in rules/inventory */
  findEquipmentById(id: string): FoundSlot {
    return findEquipmentById(this.equipment, id);
  }
  clearEquipmentSlot(slotName: string) {
    this.equipment = withoutSlot(this.equipment, slotName) as Record<string, Item>;
  }
  findBagItemById(id: string) {
    return findBagItemById(this.inventory, id);
  }
  findBagItemBySlot(bagId: string, slot: string) {
    return findBagItemBySlot(this.inventory, bagId, slot);
  }
  subtractBagItemAtId(id: string, amount: number) {
    const { result, subtracted } = subtractBagItemAtId(this.inventory, id, amount);
    this.inventory = result;
    return subtracted;
  }
  updateBagItemAtId(id: string, item: Item) {
    this.inventory = updateBagItemAtId(this.inventory, id, item);
  }
  deleteBagItemAtId(id: string) {
    this.inventory = deleteBagItemAtId(this.inventory, id);
  }
  setBagItem(bagId: string, slot: string | number, item: Item) {
    this.inventory = setBagItem(this.inventory, bagId, slot, item) ?? this.inventory;
  }
  findOpenBagSlot(bagId: string, item: Item) {
    return findOpenBagSlot(this.inventory, bagId, item);
  }
  findFirstOpenBag(item: Item) {
    return findFirstOpenBag(this.inventory, item);
  }
  findInventoryItemById(id: string) {
    return findInventoryItemById(this.inventory, id);
  }
  subtractInventoryItemAtId(id: string, amount: number) {
    const { result, subtracted } = subtractInventoryItemAtId(this.inventory, id, amount);
    this.inventory = result;
    return subtracted;
  }
  deleteInventoryItemAtId(id: string) {
    this.inventory = deleteInventoryItemAtId(this.inventory, id);
  }
  isInventoryFull(item?: Item | null) {
    return isInventoryFull(this.inventory, item);
  }
  updateInventoryItemAtId(id: string, item: Item) {
    this.inventory = updateInventoryItemAtId(this.inventory, id, item);
  }
  /** A stack of `item` it already has, wherever it is: in a bag, an ability slot or the inventory. */
  findStackToJoin(item: Item) {
    if (item.type !== "stackable") return null;
    return (
      this.findBagItemById(item.id)?.["item"] ||
      this.findAbilityById(item.id)?.["item"] ||
      this.findInventoryItemById(item.id) ||
      null
    );
  }
  /** Adds an item, a stackable onto a stack it already has (an equipped one too) before a new one. */
  addInventoryItem(item: Item) {
    const stack = this.findStackToJoin(item);
    if (stack) stack.amount = addStackAmounts(stack.amount, item.amount);
    else this.inventory = addInventoryItem(this.inventory, item);
  }
  findAbilityById(id: string): FoundSlot {
    return findAbilityById(this.abilities, id);
  }
  subtractAbilityAtId(id: string, amount: number) {
    const { result, subtracted } = subtractAbilityAtId(this.abilities, id, amount);
    this.abilities = result as Record<string, Item>;
    return subtracted;
  }
  deleteAbilityAtId(id: string) {
    this.abilities = deleteAbilityAtId(this.abilities, id) as Record<string, Item>;
  }
  clearAbilitySlot(slotName: string) {
    this.abilities = withoutSlot(this.abilities, slotName) as Record<string, Item>;
  }
  /* Quests: players and NPCs that `quest` carry them the same way */
  addNpcKill(npcName: string) {
    this.npcKills[npcName] = nextNpcKillCount(this.npcKills, npcName);
  }
  addQuest(quest: Quest) {
    applyAcceptQuest(this, quest);
  }
  updateChatQuests(npcName: string): PlayerQuestRecord[] {
    this.quests = markKeeperObjectivesReady(this.quests, this.world.quests, npcName);
    return this.quests;
  }
  completeQuest(questId: string) {
    return applyCompleteQuest(this, this.world.quests?.[questId], this.world.dice.newId);
  }
}
