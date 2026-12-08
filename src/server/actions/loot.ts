import { cloneJson } from "@/content";
import type { LootMessage } from "@/network";
import { addStackAmounts, resolveGrab, splitGold, type GrabOutcome } from "@/rules/loot";
import { sharedRecipientIds } from "@/rules/party";
import { findCharacter } from "../find-character";
import type { ServerCharacter } from "../character";
import { removeLoot } from "../loot-adapter";

interface GrabResult {
  outcome: GrabOutcome;
  /** The loot as it lay, for messages: a copy, since the ground's is gone. */
  loot?: LootMessage;
}

/**
 * Picks loot up off the ground, by a player or an NPC: gold to the purse, a stackable onto a stack
 * it already holds, else into the inventory, overflowing into the first bag with room. The loot
 * leaves the ground and the room hears who took it.
 */
export function grab(character: ServerCharacter, lootId: unknown, direction?: string): GrabResult {
  const { world } = character;
  /* A missing id looks up nothing, as before. */
  const key = `${lootId}`;
  const ground = world.loots[key];
  const loot = cloneJson(ground) as LootMessage | undefined;
  const item = loot?.item;
  /* Stackables join a stack it already has, wherever it is */
  const stackTarget =
    item?.type === "stackable"
      ? character.findBagItemById(item.id)?.["item"] ||
        character.findAbilityById(item.id)?.["item"] ||
        character.findInventoryItemById(item.id)
      : null;
  const inventoryFull = character.isInventoryFull(item);
  const overflowBag = inventoryFull && item ? character.findFirstOpenBag(item) : null;
  const outcome = resolveGrab({
    loot: ground,
    hasGrabber: true,
    grabberId: character.id,
    now: world.now(),
    grabberIsDead: character.state?.isDead,
    grabberPosition: { roomName: character.roomName ?? undefined, x: character.x, y: character.y },
    hasStackToJoin: !!stackTarget,
    inventoryFull: inventoryFull && !overflowBag,
  });
  if (outcome === "ignore" || !character.room || !character.roomName) return { outcome: "ignore" };
  /* Face the loot */
  if (direction) character.direction = direction;
  if (outcome === "inventoryFull" || outcome === "notYours" || !item) return { outcome, loot };

  removeLoot(world, key);
  const { characterId, roomName } = character;
  if (outcome === "gold") {
    shareGold(character, Number(item?.amount) || 0, loot?.grabMessage !== false);
  } else {
    if (outcome === "stack" && stackTarget) {
      stackTarget.amount = addStackAmounts(stackTarget.amount, item?.amount);
    } else if (overflowBag) {
      character.setBagItem(overflowBag.bagId, overflowBag.slot, item);
    } else {
      character.addInventoryItem(item);
      /* A carried bag counts towards its set */
      if (item.base === "bag" && item.setName) character.calculateStats();
    }
    world.events.emit("characterInventoryChanged", { characterId });
  }
  world.events.emit("characterLootGrabbed", { characterId, roomName, loot: loot as never });
  return { outcome, loot };
}

/**
 * Splits picked-up gold with the grabber's party in the room, as it is picked up: each member
 * finds their share as if they had picked it up themselves.
 */
function shareGold(character: ServerCharacter, amount: number, announce: boolean) {
  const { world, id, partyId, roomName } = character;
  const ids = sharedRecipientIds(world.partyState, {
    partyId,
    id,
    roomName: roomName ?? "",
  });
  /* The grabber first, so it keeps what doesn't divide */
  const order = [id, ...ids.filter((other) => other !== id)];
  for (const part of splitGold(amount, order)) {
    const member = part.id === id ? character : findCharacter(world, part.id);
    if (!member) continue;
    member.gold = (member.gold || 0) + part.amount;
    world.events.emit("characterGoldChanged", { characterId: member.characterId });
    world.events.emit("characterGoldFound", {
      characterId: member.characterId,
      amount: part.amount,
      announce,
    });
  }
}
