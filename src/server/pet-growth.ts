import { actors, isActorId } from "@/content";
import { gainPetExp, isActiveOut, petLevel } from "@/rules/capture";
import { npcBaseStats } from "@/rules/stats";
import type { Npc } from "./npc";
import type { Player } from "./player";
import type { ServerWorld } from "./server-world";

/*
 * Pets grow: the active one, out with its owner, gains the exp its owner does and levels on the
 * player's curve, with no cap. Its entry changes in memory only, saved with the owner, and reaches
 * the owner's HUD in the update every kill already sends them.
 */

/** The owner's active pet, out in the world and alive. */
function activeOut(world: ServerWorld, owner: Player): Npc | undefined {
  const { active } = owner.pets;
  if (!active || !isActiveOut(owner.pets)) return undefined;
  const npc = Object.values(world.npcs).find((n) => n.state?.petId === active.id);
  return npc && !npc.state.isDead ? npc : undefined;
}

/** Gives the owner's active pet `amount` exp; on a level, its stats grow and it heals as a player does. */
export function growActivePet(world: ServerWorld, owner: Player, amount: number) {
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
