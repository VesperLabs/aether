import { isSupply } from "./npc-supplies";
import { aimNpcShot, aimNpcSwing, canTalkToNpc, type NpcAction } from "@/rules/npc-behavior";
import {
  acceptQuest,
  attack,
  consume,
  castInstantSpell,
  enterDoor,
  grab,
  moveItem,
  releaseCast,
  startCast,
  turnInQuest,
} from "./actions";
import { arrivedInRoom, questKeeps } from "./npc-opt-in";
import { equipSoon, errandReady } from "./npc-errand";
import { isWorthKeeping } from "./npc-equip";
import type { ServerCharacter } from "./character";
import { findCharacter } from "./find-character";
import type { Npc } from "./npc";
import { stepIntoSwing } from "./npc-movement";
import { afterWindup, emitNpcWindup } from "./npc-windup";

/**
 * Carries out what the brain decided through the same actions players use: costs, cooldowns,
 * charge-to-damage and cast rooting all come from one place. The NPC's longer holds (its tells)
 * are timed here; what happens when it lets go is the shared action's.
 */
export function performNpcAction(npc: Npc, action: NpcAction, target: ServerCharacter | undefined) {
  /* A drop already taken (its senses lag a moment): no grab to start, nor its icon */
  if (action.type === "grab" && !npc.world.loots[action.lootId]) return;
  /* Errands take a moment, as a player's do */
  if (!errandReady(npc, action)) return;
  if (action.type === "chargeAttack") chargeAttack(npc, action, target);
  if (action.type === "startCast") beginTimedCast(npc, action, target);
  if (action.type === "castSpell") windUpInstantSpell(npc, action, target);
  if (action.type === "grab") pickUp(npc, action.lootId);
  if (action.type === "sell") sellAll(npc, action.npcId);
  if (action.type === "enterDoor" && enterDoor(npc, action.doorName)) arrivedInRoom(npc);
  if (action.type === "acceptQuest" || action.type === "turnInQuest") questWith(npc, action);
  if (action.type === "talkTo") talkTo(npc, action.npcId);
  if (action.type === "buy") buyFrom(npc, action);
  if (action.type === "consume") eat(npc, action.itemId);
}

/** Picks up a drop; gear it would wear goes on after a look at it, gold and stacks never do. */
function pickUp(npc: Npc, lootId: string) {
  if (grab(npc, lootId).outcome === "pickup") equipSoon(npc);
}

/** The keeper with this id, if it stands close enough to talk to. */
function keeperBeside(npc: Npc, keeperId: string) {
  const keeper = npc.world.npcs[keeperId];
  if (!keeper || !canTalkToNpc(npc, { x: keeper.x, y: keeper.y, roomName: keeper.room.name })) {
    return undefined;
  }
  return keeper;
}

/** Talks to the keeper beside it: a talk objective naming them is done, as a player's would be. */
function talkTo(npc: Npc, keeperId: string) {
  const keeper = keeperBeside(npc, keeperId);
  if (keeper) npc.updateChatQuests(keeper.name);
}

/** Buys what its quest needs off the shelf of the keeper beside it, into its first free slot. */
function buyFrom(
  npc: Npc,
  { npcId, slot, amount }: { npcId: string; slot: number; amount: number },
) {
  const keeper = keeperBeside(npc, npcId);
  if (!keeper) return;
  const free = (npc.inventory ?? []).findIndex((item: unknown) => !item);
  const to = { location: "inventory", slot: free >= 0 ? free : (npc.inventory ?? []).length };
  /* Gear it bought for itself goes on after a look at it */
  if (moveItem(npc, { from: { location: "shop", slot, amount }, to }, keeper).ok) equipSoon(npc);
}

/** Eats what it carries, if it still has it. */
function eat(npc: Npc, itemId: string) {
  consume(npc, { location: "inventory", item: { id: itemId } });
}

/** Takes or turns in a quest with the keeper it stands next to. */
function questWith(
  npc: Npc,
  { type, npcId, questId }: { type: "acceptQuest" | "turnInQuest"; npcId: string; questId: string },
) {
  const keeper = npc.world.npcs[npcId];
  if (!keeper || !canTalkToNpc(npc, { x: keeper.x, y: keeper.y, roomName: keeper.room.name }))
    return;
  if (type === "acceptQuest") acceptQuest(npc, questId);
  else if (!turnInQuest(npc, questId).error) equipSoon(npc);
}

/** Sells everything it carries to the keeper it stands next to, a whole stack at a time. */
function sellAll(npc: Npc, keeperId: string) {
  const keeper = npc.world.npcs[keeperId];
  if (!keeper || keeper.room?.name !== npc.room.name) return;
  if (!canTalkToNpc(npc, { x: keeper.x, y: keeper.y, roomName: keeper.room.name })) return;
  /* Not what its quest needs, nor its potions and food */
  const keep = questKeeps(npc);
  (npc.inventory ?? []).forEach(
    (item: { id?: string; key?: string; base?: string; amount?: number } | null, slot: number) => {
      if (!item || isSupply(item) || keep.includes(item.key ?? "") || isWorthKeeping(npc, item))
        return;
      const from = { location: "inventory", slot, amount: item.amount };
      moveItem(npc, { from, to: { location: "shop" } }, keeper);
    },
  );
}

/** Holds a swing as a player would, a tell's worth at least, then lets go at its target. */
function chargeAttack(
  npc: Npc,
  action: Extract<NpcAction, { type: "chargeAttack" }>,
  targetPlayer: ServerCharacter | undefined,
) {
  if (!targetPlayer) return;
  const { state } = npc;
  npc.direction = action.direction;
  Object.assign(state, { isAiming: true, isAimingCast: false });
  state.lastAngle = action.castAngle;
  /* The next attack takes the next step of its charge pattern */
  state.chargeStep = (state.chargeStep ?? 0) + 1;
  /* Held from now, as a player's press starts the charge its release is timed against */
  state.chargeStartedAt = npc.world.now();
  const { windupMs, abilitySlot } = action;
  emitNpcWindup(npc, { type: "attack", windupMs, abilitySlot }, targetPlayer.id);
  // Swings land a beat ahead of where the target is now, so circling it doesn't leave it facing off
  afterWindup(npc, action.windupMs, targetPlayer.id, () => {
    state.isAiming = false;
    const locked = findCharacter(npc.world, state.lockedPlayerId);
    if (!locked || locked.state?.isDead) return;
    const target = { id: targetPlayer.id, ...aimNpcSwing(targetPlayer) };
    npc.faceTarget(target);
    const count = npc.getNextSwing();
    /* A weapon spell rides the swing, as a player's flame slash does, if it's ready by now */
    const abilitySlot =
      action.abilitySlot && npc.canCastSpell(action.abilitySlot, false)
        ? action.abilitySlot
        : undefined;
    const { spellName, action: pose } = npc.getAttackActionName({ count, abilitySlot });
    // Ranged shots aim from where they spawn, at where the target is now
    const castAngle = npc.hasRangedWeapon()
      ? aimNpcShot(npc, targetPlayer, spellName, leadRatio(targetPlayer))
      : Math.atan2(target.y - npc.y, target.x - npc.x);
    const direction = `${npc.direction}`;
    const request = { count, direction, castAngle, heldMs: action.heldMs, target, abilitySlot };
    const swung = attack(npc, request);
    if (!swung) return;
    npc.action = pose;
    state.npcAttackReady = false;
    state.lastSwingAt = npc.world.now();
    stepIntoSwing(npc, { ...target, bodySize: targetPlayer.bodySize }, castAngle);
  });
}

/**
 * Starts a timed spell through the cast bar, standing still for it as a player must. One that
 * isn't charged lands on its own; a charged one is let go after its hold.
 */
function beginTimedCast(
  npc: Npc,
  action: Extract<NpcAction, { type: "startCast" }>,
  targetPlayer: ServerCharacter | undefined,
) {
  const { state } = npc;
  aimAt(npc, targetPlayer, action.ability.base);
  npc.vx = 0;
  npc.vy = 0;
  const showMs = action.isCharged ? action.windupMs : undefined;
  if (!startCast(npc, action.abilitySlot, { extraMs: action.extraMs, showMs })) return;
  Object.assign(state, { isAiming: true, isAimingCast: true });
  afterWindup(npc, action.windupMs, targetPlayer?.id, () => {
    state.isAiming = false;
    if (!action.isCharged) return;
    aimAt(npc, targetPlayer, action.ability.base);
    releaseCast(npc, state.lastAngle, action.heldMs);
  });
}

/** Winds up an instant spell for its tell, then casts it at its target. */
function windUpInstantSpell(
  npc: Npc,
  action: Extract<NpcAction, { type: "castSpell" }>,
  targetPlayer: ServerCharacter | undefined,
) {
  const { state } = npc;
  Object.assign(state, { isAiming: true, isAimingCast: true });
  if (targetPlayer) npc.faceTarget(targetPlayer);
  const { windupMs, abilitySlot } = action;
  emitNpcWindup(npc, { type: "cast", windupMs, abilitySlot }, targetPlayer?.id);
  afterWindup(npc, action.windupMs, targetPlayer?.id, () => {
    state.isAiming = false;
    const castAngle = aimAt(npc, targetPlayer, action.ability.base);
    const target = targetPlayer && { id: targetPlayer.id, x: targetPlayer.x, y: targetPlayer.y };
    castInstantSpell(npc, { abilitySlot: action.abilitySlot, castAngle, target });
  });
}

/** Faces its target and aims a shot at it, keeping the aim on the NPC for a cast that lands later. */
export function aimAt(npc: Npc, target: ServerCharacter | undefined, spellName?: string) {
  if (!target) return 0;
  npc.faceTarget(target);
  npc.state.lastAngle = aimNpcShot(npc, target, spellName as string, leadRatio(target));
  return npc.state.lastAngle;
}

/** Players juke, so shots lead them a little (the default); NPCs never do, so all the way. */
const leadRatio = (target: ServerCharacter) => (target.kind === "npc" ? 1 : undefined);
