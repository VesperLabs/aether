import type { TestServer } from "./test-server";

/* Setups shared by the combat tests over real sockets */

export type Anything = any;

/** Logs in a `charClass` player, recording the combat messages its socket gets. */
export async function loginWatching(server: TestServer, charClass: string) {
  const { socket, world, player } = await server.login(charClass);
  const events: Record<string, Anything[]> = {};
  for (const name of [
    "assignDamage",
    "characterStatChanged",
    "buffUpdate",
    "characterCastLanded",
  ]) {
    events[name] = [];
    socket.on(name, (payload: Anything) => events[name].push(payload));
  }
  return { socket, world, player, events };
}

/** A mob in the player's room, set up to die to one hit and to never dodge or block. */
export function weakMobNear(world: Anything, player: Anything, offset: { x: number; y: number }) {
  const mob = Object.values<Anything>(world.npcs).find(
    /* A real mob, worth exp: not a critter */
    (npc) => npc.room?.name === player.roomName && !npc.state.isDead && !npc.state.noExp,
  );
  mob.stats.hp = 1;
  mob.stats.dodgeChance = 0;
  mob.stats.blockChance = 0;
  const place = () => {
    player.x = mob.x - offset.x;
    player.y = mob.y - offset.y;
  };
  place();
  return { mob, place };
}
