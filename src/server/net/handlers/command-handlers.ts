import { demoLogin, ticketLogin } from "../../auth/commands";
import type { CommandHandlers } from "../dispatcher";
import { attack, cancelCastCommand, castSpell, releaseCastCommand, startCast } from "./combat";
import { throwItem } from "./capture";
import { movePet, releasePet, swapPet } from "./pets";
import { claimLevelReward, rerollLevelReward } from "./level-rewards";
import { consumeItem, dropGold, dropItem, grabLoot } from "./inventory";
import { moveItem } from "./inventory-move";
import { mergeSpells } from "./spellcraft";
import { craftJewel, smeltOre, upgradeItem } from "./forge";
import {
  changeDirection,
  enterDoor,
  playerInput,
  reportLag,
  respawn,
  setSpawn,
  updateState,
} from "./movement";
import { observe } from "./observe";
import { resyncRoom } from "./resync-room";
import { updateProfile } from "./profile";
import { latency, peerConnect, peerInit, updateUserSetting } from "./session";
import {
  acceptQuest,
  chatNpc,
  completeQuest,
  inviteToParty,
  leaveNpc,
  listPlayers,
  message,
  partyAccept,
  partyLeave,
  partyKick,
} from "./social";

/** Which function answers which command. The compiler fails here if a command has no handler. */
export const commandHandlers: CommandHandlers = {
  demoLogin,
  ticketLogin,
  observe,
  resyncRoom,
  latency,
  attack,
  castSpell,
  startCast,
  cancelCast: cancelCastCommand,
  releaseCast: releaseCastCommand,
  playerInput,
  changeDirection,
  updateState,
  reportLag,
  enterDoor,
  respawn,
  setSpawn,
  grabLoot,
  dropItem,
  dropGold,
  moveItem,
  mergeSpells,
  upgradeItem,
  smeltOre,
  craftJewel,
  consumeItem,
  throwItem,
  movePet,
  claimLevelReward,
  rerollLevelReward,
  swapPet,
  releasePet,
  message,
  chatNpc,
  leaveNpc,
  acceptQuest,
  completeQuest,
  inviteToParty,
  partyAccept,
  partyLeave,
  partyKick,
  listPlayers,
  updateProfile,
  updateUserSetting,
  peerInit,
  peerConnect,
};
