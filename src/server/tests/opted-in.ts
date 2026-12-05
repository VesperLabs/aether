import { actors, isActorId, type ActorDefinition } from "@/content";
import { moveCharacterToRoom } from "../actions";
import type { TestServer } from "./test-server";

type Anything = any;

/** A critter about only at some times (a butterfly by day): it may be gone mid-test. */
const comesAndGoes = (name: string) =>
  isActorId(name) && !!(actors[name] as ActorDefinition).active;

/**
 * Logs in and picks a peaceful NPC in `roomName` (the player's, by default) with these behaviors,
 * the player watching from afar, for the opt-in behavior tests.
 */
export async function optedIn(
  server: TestServer,
  behaviors: Record<string, unknown>,
  roomName?: string,
) {
  const { socket, world, player } = await server.login("warrior");
  const room = roomName ?? player.roomName;
  if (room !== player.roomName) moveCharacterToRoom(player, room, { x: player.x, y: player.y });
  /* A mob that walks about all day: not a keeper, a pet, or a critter that goes away at times */
  const candidates = Object.values<Anything>(world.npcs).filter(
    (n) =>
      n.room?.name === room &&
      !n.state.isDead &&
      !n.talks &&
      !n.state.ownerId &&
      !comesAndGoes(n.name),
  );
  const npc = candidates.find((n) => n.aggressive) ?? candidates[0];
  npc.behaviors = { fight: false, wander: false, ...behaviors };
  player.stats.hp = player.stats.maxHp = 100000;
  return { socket, world, player, npc };
}
