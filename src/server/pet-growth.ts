import { actors, isActorId } from "@/content";
import { gainPetExp, isActiveOut, petLevel } from "@/rules/capture";
import { calculateExpValue, npcBaseStats } from "@/rules/stats";
import type { Npc } from "./npc";
import type { Player } from "./player";
import type { ServerWorld } from "./server-world";

/*
 * Pets grow: the active one, out with its owner, gains exp from its owner's kills and levels on the
 * player's curve, with no cap. What a kill is worth to it goes by its own level, never its owner's,
 * nor its owner's exp gain: a pet far below its owner still learns from what they fight. Its entry changes in memory only, saved with the owner, and reaches
 * the owner's HUD in the update every kill already sends them.
 */

/** The owner's active pet, out in the world and alive. */
function activeOut(world: ServerWorld, owner: Player): Npc | undefined {
  const { active } = owner.pets;
  if (!active || !isActiveOut(owner.pets)) return undefined;
  const npc = Object.values(world.npcs).find((n) => n.state?.petId === active.id);
  return npc && !npc.state.isDead ? npc : undefined;
}

/** What a pet's exp reads off a kill. */
type Kill = { mobLevel: number; noExp?: boolean };

/** The owner's active pet out in the world, and the exp `kill` is worth to it at its own level. */
export function activePetExp(world: ServerWorld, owner: Player, kill: Kill) {
  const active = owner.pets.active;
  if (kill.noExp || !active || !isActorId(active.name)) return undefined;
  const npc = activeOut(world, owner);
  if (!npc) return undefined;
  const level = petLevel(active, actors[active.name].baseStats.level);
  const amount = calculateExpValue({ playerLevel: level, mobLevel: kill.mobLevel });
  return amount > 0 ? { npc, amount } : undefined;
}

/** Gives the owner's active pet its exp for `kill`, at its own level. */
export function growActivePet(world: ServerWorld, owner: Player, kill: Kill) {
  const gain = activePetExp(world, owner, kill);
  if (gain) givePetExp(world, owner, gain.amount);
}

/** Gives the owner's active pet `amount` exp; on a level, its stats grow and it heals as a player does. */
export function givePetExp(world: ServerWorld, owner: Player, amount: number) {
  const active = owner.pets.active;
  if (!active || !isActorId(active.name) || !(amount > 0)) return;
  const npc = activeOut(world, owner);
  if (!npc) return;
  const actor = actors[active.name];
  const actorLevel = actor.baseStats.level;
  const grown = gainPetExp(active, actorLevel, amount);
  owner.pets = { ...owner.pets, active: grown };
  if (grown.level === petLevel(active, actorLevel)) return;
  npc.baseStats = npcBaseStats({
    ...actor,
    charClass: npc.charClass,
    baseStats: { ...actor.baseStats, level: grown.level },
  }) as Npc["baseStats"];
  npc.calculateStats();
  npc.fillHpMp();
  world.events.emit("npcLeveled", { npcId: npc.id, roomName: npc.room.name });
}
