import { broadcastLeveled } from "@/server/net/room-broadcast";
import type { AbilityDetails, AbilitySlot } from "@/rules/spells";
import type { Hand } from "@/rules/combat";
import type { ServerWorld } from "./server-world";
import { ServerCharacter, type CharacterArgs } from "./character";
import { expAfterDeath, mergeDrainHits, mobKilledEvents } from "@/rules/combat";
import { canHitNpc, canHitPlayer } from "@/rules/spells";
import type { Npc } from "./npc";
import { sendHits, type ShotContact } from "./shot-impact";
import { isAlly } from "./allegiance-adapter";
import { updateCast, updateDoubleStrike } from "./actions";
import { PLAYER_DEFAULT_SPAWN } from "./auth/character-defaults";
import { entitiesInRoom } from "@/rules/world";
import { expForMobKill, withExpGain } from "@/rules/stats";
import { isPartyMember, sharedRecipientIds } from "@/rules/party";
import { markKeeperObjectivesReady, nextNpcKillCount } from "@/rules/quests";
import { applyAcceptQuest, applyCompleteQuest } from "./player-quests";

import { readPetSlots, type PetSlots } from "@/rules/capture";
/** What a player is created from: the stored user plus the connection it logged in on. */
export type PlayerArgs = CharacterArgs & {
  email?: string;
  isDemoAccount?: boolean;
  userSettings?: UserSettings;
  spawn?: SpawnPoint;
};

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
