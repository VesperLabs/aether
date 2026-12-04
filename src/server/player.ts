import { broadcastLeveled } from "@/server/net/room-broadcast";
import type { AbilityDetails, AbilitySlot } from "@/rules/spells";
import type { Hand } from "@/rules/combat";
import type { ServerWorld } from "./server-world";
import { ServerCharacter, type CharacterArgs } from "./character";
import {
  expAfterDeath,
  getAbilityCosts,
  getHeldCharge,
  mergeDrainHits,
  mobKilledEvents,
  recordSwing,
} from "@/rules/combat";
import { canHitNpc, canHitPlayer } from "@/rules/spells";
import type { Npc } from "./npc";
import { sendHits, type ShotContact } from "./shot-impact";
import { isAlly } from "./allegiance-adapter";
import { createSpell } from "./spell-adapter";
import { rollShotPierce } from "./shot-pierce";
import { vanish } from "./stealth";
import { updateCast, type PlayerCast } from "./player-cast";
import { updateDoubleStrike } from "./player-double-strike";
import { PLAYER_DEFAULT_SPAWN } from "./auth/character-defaults";
import { entitiesInRoom } from "@/rules/world";
import { expForMobKill, withExpGain } from "@/rules/stats";
import { isPartyMember, sharedRecipientIds } from "@/rules/party";
import { markKeeperObjectivesReady, nextNpcKillCount } from "@/rules/quests";
import { applyAcceptQuest, applyCompleteQuest } from "./player-quests";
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

import { readPetSlots, type PetSlots } from "@/rules/capture";
/** What a player is created from: the stored user plus the connection it logged in on. */
export type PlayerArgs = CharacterArgs & {
  email?: string;
  isDemoAccount?: boolean;
  userSettings?: UserSettings;
  spawn?: SpawnPoint;
};

/** A client's attack request, after the transport has validated it. */
export interface PlayerAttackRequest {
  count: number;
  direction: string;
  castAngle?: number;
  abilitySlot?: AbilitySlot;
  /** A double strike's second swipe keeps the first one's charge (`player-double-strike.ts`). */
  charge?: number;
  /** The client's timing of the held charge, capped by the server's own (see `trustHeldMs`). */
  heldMs?: number | null;
}

/** A client's spell request, after the transport has validated it. */
export interface PlayerCastRequest {
  abilitySlot: AbilitySlot;
  castAngle?: number;
  charge?: number;
  isLanding?: boolean;
}

export class Player extends ServerCharacter {
  public email?: string;
  public isDemoAccount?: boolean;
  public spawn?: SpawnPoint;
  public userSettings?: UserSettings;
  public pets: PetSlots; // caught and saved to the account (`pets`)
  public partyId?: string | null;
  /** Who last whispered this player, for `/reply`. */
  public lastWhisperFrom?: string;
  constructor(world: ServerWorld, args: PlayerArgs) {
    super(world, args);
    this.email = args?.email;
    this.isDemoAccount = args?.isDemoAccount;
    this.userSettings = args?.userSettings;
    this.kind = "player";
    this.spawn = args?.spawn;
    this.pets = readPetSlots(args?.pets);
    this.calculateStats(true);
  }
  setDead() {
    if (this.stats.exp > 0) {
      this.stats.exp = expAfterDeath(this.stats.exp);
    }
    const spawnPoint: SpawnPoint = this?.spawn ?? PLAYER_DEFAULT_SPAWN;
    this.world.db.updateUserMapDetails({
      email: this.email,
      isDemoAccount: this.isDemoAccount,
      ...spawnPoint,
    });
    this.expireBuffs(true);
    this.state.isDead = true;
  }
  /** The timed spell being cast, if any. */
  pendingCast?: PlayerCast;
  /** Swings if the attack is ready and affordable: how it went (a shot's pierce), or undefined. */
  doAttack({ count, direction, castAngle, abilitySlot, charge, heldMs }: PlayerAttackRequest) {
    const { room } = this ?? {};

    if (this?.hasBuff("stun")) return undefined;
    if (this?.state?.isDead) return undefined;
    const { roomName } = this;
    if (!roomName) return undefined;

    /* Only a dual-wielder or bare fists have a second hand to swing */
    const hand = count === 2 && (this.isDualWielding() || this.isBareHanded()) ? 2 : 1;
    /* Serverside attack may not actually be ready; a double strike's second swipe is the same attack */
    if (charge === undefined && this.checkAttackReady().percentageRemaining > 5) return undefined;

    const { stats: _, cast, ...spellDetails } = this.getAttackActionName({ count, abilitySlot });
    const costs = getAbilityCosts(cast);
    /* The charge is timed on the server's clock, from the press it saw to this release */
    const now = this.world.now();
    const swingStats = (count === 2 && this.offHandStats) || this.stats;
    this.state.swingCharge = charge ?? getHeldCharge(this, count, now, heldMs);
    this.state.chargeStartedAt = undefined;
    this.modifyStatIfCostExists("mp", costs.mp);
    this.modifyStatIfCostExists("hp", costs.hp);

    this.direction = direction;
    if (castAngle) this.state.lastAngle = castAngle;

    Object.assign(this.state, recordSwing(hand, this.world.now()));
    this.state.isAttacking = true;
    this.dispelBuffsByProperty("dispelBeforeAttack");

    const pierce = rollShotPierce(this, swingStats);
    const shot = room
      ? createSpell(room, { caster: this, castAngle, abilitySlot, pierce, ...spellDetails })
      : undefined;
    return { pierces: pierce.count, shotId: shot?.isShot ? shot.id : undefined };
  }
  modifyStatIfCostExists(statType: string, cost: number) {
    if (cost > 0) {
      this.modifyStat(statType, -cost);
      if (!this.roomName) return;
      this.world.events.emit("characterStatChanged", {
        characterId: this.characterId,
        roomName: this.roomName,
        type: statType,
        amount: -cost,
      });
    }
  }
  /** Casts if the spell is ready and affordable. Returns whether it cast. */
  doCast({ abilitySlot, castAngle, charge, isLanding }: PlayerCastRequest): boolean {
    const { spellName, spell, rank, cast } = this.getAbilityDetails(abilitySlot);
    if (!rank || !spellName) return false;
    if (!this.canCastSpell(abilitySlot, true, isLanding)) return false;
    this.modifyStatIfCostExists("mp", cast?.mpCost || 0);
    this.modifyStatIfCostExists("hp", cast?.hpCost || 0);

    this.dispelBuffsByProperty("dispelBeforeAttack");
    if (spell.vanishes) vanish(this);

    if (this.room)
      createSpell(this.room, {
        caster: this,
        spellName,
        castAngle,
        rank,
        abilitySlot,
        charge,
      });
    return true;
  }
  addNpcKill(npcName: string) {
    this.npcKills[npcName] = nextNpcKillCount(this.npcKills, npcName);
  }
  addQuest(quest: Quest) {
    applyAcceptQuest(this, quest);
  }
  updateChatQuests(npcName: string): Array<PlayerQuest> {
    this.quests = markKeeperObjectivesReady(this.quests, this.world.quests, npcName);
    return this.quests;
  }
  completeQuest(questId: string) {
    return applyCompleteQuest(this, this.world.quests?.[questId], this.world.dice.newId);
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
  addInventoryItem(item: Item) {
    this.inventory = addInventoryItem(this.inventory, item);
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
  checkBubbleMessage() {
    const now = this.world.now();
    if (now - (this.state.lastBubbleMessage ?? Number.NaN) > 5000) {
      this.state.bubbleMessage = null;
    }
  }
  update(time: number, delta: number) {
    updateCast(this);
    updateDoubleStrike(this);
    this.checkIsResting();
    this.expireBuffs();
    this.doRegen();
    this.checkBubbleMessage();
  }

  doHit(
    ids: Array<string>,
    abilitySlot?: AbilitySlot,
    hand?: Hand,
    ability?: AbilityDetails,
    shot?: ShotContact,
  ): void {
    const { world } = this ?? {};
    if (!this || this?.state?.isDead) return;
    const { roomName } = this;
    if (!roomName) return;

    const allowedTargets = (ability ?? this.getAbilityDetails(abilitySlot)).spell.targets;

    const hitList: Hit[] = [];
    const npcKills: Npc[] = [];

    const npcs = entitiesInRoom(world.npcs, roomName);
    const players = entitiesInRoom(world.players, roomName);

    for (const npc of npcs) {
      if (!ids.includes(npc.id)) continue;
      /* Owned NPCs are on their owner's side, so they take what a party member would. */
      const isOnSide = isAlly(world, this, npc);
      if (
        isOnSide
          ? !canHitPlayer({ allowedTargets, isSelf: false, isPartyMember: true })
          : !canHitNpc(allowedTargets)
      ) {
        continue;
      }

      const newHits = this.calculateDamage(npc, abilitySlot, hand, ability);

      if (newHits.find((hit) => hit.type === "death")) {
        npcKills.push(npc);
      }

      if (newHits.length > 0) {
        hitList.push(...newHits);
      }
    }

    for (const player of players) {
      const targetIsInParty = isPartyMember(world.partyState, this?.partyId, player.id);
      if (!ids.includes(player.id)) continue;
      /* `targetIsInParty` is also true for self (you're a member of your own party), so the rule
       * excludes self from the ally check — otherwise self-only spells like stealth get filtered
       * out when partied. */
      if (
        !canHitPlayer({
          allowedTargets,
          isSelf: player.id === this.id,
          isPartyMember: targetIsInParty,
        })
      ) {
        continue;
      }

      const newHits = this.calculateDamage(player, abilitySlot, hand, ability);
      if (newHits.length > 0) {
        hitList.push(...newHits);
      }
    }

    if (npcKills.length > 0) this.creditKills(npcKills, hitList);

    sendHits(world, roomName, mergeDrainHits(hitList), shot);
  }
  /**
   * Awards the kills to this player and the party members in the room with them: exp, loot and quest
   * progress (through `mobKilled`). Adds the exp hits to `hitList`. Owned NPCs' kills come here too.
   */
  creditKills(npcKills: Npc[], hitList: Hit[]) {
    const { world, roomName } = this;
    if (!roomName) return;
    const playerIdsToUpdate: string[] = [];
    const playerIdsThatLeveled: string[] = [];
    // either you are in a party, or you are in a fake party object
    // party members in same room share the kill
    const recipients: Player[] = sharedRecipientIds(world.partyState, {
      partyId: this?.partyId,
      id: this?.id,
      roomName: roomName,
    })
      .map((id) => world?.players?.[id])
      .filter(Boolean);
    const levelsBefore = recipients.map((member) => member.baseStats.level);
    // Read once so a level-up part way through the kills doesn't change what later kills are worth.
    const killerLevel = this.stats.level;
    const kills = mobKilledEvents(
      { id: this.id, level: killerLevel, magicFind: this.stats.magicFind, partyId: this.partyId },
      recipients.map((member) => member.id),
      roomName,
      npcKills,
    );
    /* Stats (experience) reacts to this and awards exp and kill credit to the recipients. */
    for (const kill of kills) world.events.emit("mobKilled", kill);
    recipients.forEach((member, i) => {
      for (const kill of kills.filter((k) => !k.noExp)) {
        hitList.push({
          type: "exp",
          amount: withExpGain(expForMobKill(kill), member.stats.expGain),
          from: kill.mobId,
          to: member.id,
        });
      }
      playerIdsToUpdate.push(member.id);
      if (member.baseStats.level > levelsBefore[i]) {
        playerIdsThatLeveled.push(member.id);
      }
    });

    if (playerIdsToUpdate.length > 0) {
      const updated = playerIdsToUpdate.map((id) => world.players[id]).filter(Boolean);
      broadcastLeveled(world, roomName, updated, playerIdsThatLeveled);
    }
  }
}
