import { DEFAULT_SUMMON_EVERY, DEFAULT_SUMMON_MAX, isActorId } from "@/content";
import { getPublicCharacterState } from "@/network/sync";
import { behaviorOptions } from "@/rules/npc-behavior";
import type { System } from "@/rules/world";
import { spawnNpc } from "./game-world";
import type { Npc } from "./npc";
import { summonerOf } from "./npc-leader";
import { removeNpc } from "./owned-npcs";
import { partyLeadOf } from "./npc-party";
import type { ServerWorld } from "./server-world";

/*
 * Summons: an NPC with a `summon` behavior (a boss) calls in helpers while it fights. Each appears
 * beside it, already after its foe, follows it (`npc-leader`) and fights with it. Summons are
 * temporary: they never respawn, drop no random loot, and vanish once their summoner dies or leaves.
 */

/** How long a fallen summon lies there before it goes, ms: long enough to see it fall. */
const SUMMON_CORPSE_MS = 2_000;
/** How far from its summoner a summon appears, px. */
const SUMMON_OFFSET = 20;
/** The threat a summon gains each tick on its summoner's foe, so it keeps after them. */
const SUMMON_THREAT = 10;

/** When each summoner last called one in. */
const lastSummon = new WeakMap<Npc, number>();

/** Whether `npc` was called in by another NPC. */
const isSummon = (npc: Npc) => typeof npc.state.summonedBy === "string";

/** Neither a pet, a follower nor in a party: only these summon. */
const isWild = (npc: Npc) => !npc.state.ownerId && !partyLeadOf(npc);

/** The living summons `summoner` has out. */
function summonsOf(world: ServerWorld, summoner: Npc) {
  return Object.values(world.npcs).filter(
    (npc) => npc.state.summonedBy === summoner.id && !npc.state.isDead,
  );
}

/** Calls one helper in beside `summoner`, after the foe it is locked on to. */
function summon(world: ServerWorld, summoner: Npc, actor: string, foeId: string) {
  if (!isActorId(actor)) return;
  const angle = world.rng() * Math.PI * 2;
  const helper = spawnNpc(world, summoner.room, {
    name: actor,
    x: summoner.x + Math.cos(angle) * SUMMON_OFFSET,
    y: summoner.y + Math.sin(angle) * SUMMON_OFFSET,
    properties: [
      { name: "summonedBy", value: summoner.id },
      { name: "noWorldDrops", value: true },
    ],
  });
  if (!helper) return;
  /* Out of the summoner's wall or water, if it stands at one: its own feet decide */
  if (!helper.canReach(summoner)) Object.assign(helper, { x: summoner.x, y: summoner.y });
  helper.addThreat(foeId, SUMMON_THREAT);
  world.io.to(summoner.room.name).emit("npcJoin", getPublicCharacterState(helper));
}

/**
 * Clears summons whose summoner is gone, and fallen ones once they have lain a moment. The rest
 * fight whoever their summoner fights.
 */
function tendSummons(world: ServerWorld, now: number) {
  for (const npc of Object.values(world.npcs)) {
    if (!isSummon(npc)) continue;
    if (npc.state.isDead) {
      if (now - (npc.state.deadTime ?? now) >= SUMMON_CORPSE_MS) removeNpc(npc);
      continue;
    }
    const summoner = summonerOf(npc);
    if (!summoner) removeNpc(npc);
    else if (summoner.state.lockedPlayerId)
      npc.addThreat(summoner.state.lockedPlayerId, SUMMON_THREAT);
  }
}

/**
 * Each summoner in a fight calls in another helper every so often, up to its `max` alive at once.
 * Runs before rooms are indexed, as `keepOwnedNear` does.
 */
export const callSummons: System<ServerWorld> = (world) => {
  const now = world.now();
  tendSummons(world, now);
  for (const npc of Object.values(world.npcs)) {
    const options = behaviorOptions(npc, "summon");
    const foeId = npc.state.lockedPlayerId;
    /* Only wild ones call for help: a pet or party member fights for someone, and has no brood */
    if (!options || !isWild(npc)) continue;
    if (!foeId || npc.state.isDead || npc.state.isResetting || !npc.room) {
      /* Out of the fight: the next one starts its count afresh */
      lastSummon.delete(npc);
      continue;
    }
    const every = options.every ?? DEFAULT_SUMMON_EVERY;
    /* Its first call comes a moment into the fight, not on the first swing */
    const last = lastSummon.get(npc);
    if (last === undefined) {
      lastSummon.set(npc, now - every / 2);
      continue;
    }
    if (now - last < every) continue;
    if (summonsOf(world, npc).length >= (options.max ?? DEFAULT_SUMMON_MAX)) continue;
    lastSummon.set(npc, now);
    summon(world, npc, options.actor, foeId);
  }
};
