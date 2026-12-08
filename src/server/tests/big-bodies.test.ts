// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasClearWalk } from "@/rules/movement";
import { spawnNpc } from "../game-world";
import { startTestServer, type TestServer } from "./test-server";

/**
 * Mobs of every size land their swings and tackles: their reach comes from their own body (its
 * feet and hit box), so a big one hits what its body covers and a small one what its covers.
 */
let server: TestServer;
type Anything = any;
let hero: Anything;
let clearing: { x: number; y: number } | undefined;

beforeAll(async () => {
  server = await startTestServer();
}, 60000);
afterAll(() => server?.close());

const ANGLES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4);

/** Open ground near `near`, so no wall snags a chase or cuts a dash short. */
function findClearing(map: Anything, near: { x: number; y: number }) {
  const isOpen = (at: { x: number; y: number }) =>
    ANGLES.every((a) =>
      hasClearWalk(map.grid, at, { x: at.x + Math.cos(a) * 140, y: at.y + Math.sin(a) * 140 }, 30),
    );
  for (let r = 0; r < 2000; r += 16)
    for (let i = 0; i < 32; i++) {
      const at = { x: near.x + Math.cos(i / 5) * r, y: near.y + Math.sin(i / 5) * r };
      if (isOpen(at)) return at;
    }
  throw new Error("no open ground");
}

interface Duel {
  actor: string;
  /** Spells it keeps; the rest are taken away. */
  keeps?: string[];
  angle: number;
  /** Edge to edge, from the mob's body to the player's. */
  gap: number;
  /** Swings and tackles to wait for. */
  attacks: number;
}

/** A mob fights a player who stands still; counts its attacks and hits. */
async function duel({ actor, keeps = [], angle, gap, attacks }: Duel) {
  const { socket, world, player } = (hero ??= await server.login("warrior"));
  /* Tough enough that no mob fells them in one blow */
  player.baseStats.maxHp = 1_000_000;
  player.calculateStats(true);
  for (const npc of Object.values<Anything>(world.npcs))
    if (npc.room?.name === player.roomName) npc.state.isDead = true;
  const at = (clearing ??= findClearing(world.rooms[player.roomName].map, player));
  const mob: Anything = spawnNpc(world, world.rooms[player.roomName], { name: actor, ...at });
  mob.behaviors = { fight: { starts: "onSight" } };
  mob.abilities = Object.fromEntries(
    Object.entries(mob.abilities ?? {}).filter(([, a]: Anything) => keeps.includes(a?.base)),
  );
  const reach = gap + mob.bodySize + player.bodySize;
  const stand = { x: at.x + Math.cos(angle) * reach, y: at.y + Math.sin(angle) * reach };
  const counts = { swings: 0, tackles: 0, hits: 0 };
  let lastLunge: number | undefined;
  const place = () => {
    Object.assign(player.stats, { hp: player.stats.maxHp, dodgeChance: 0, blockChance: 0 });
    Object.assign(player, stand, { vx: 0, vy: 0 });
  };
  const onAttack = (e: Anything) => {
    if (e.characterId !== mob.id) return;
    if (!mob.state.lungeAt || mob.state.lungeAt === lastLunge) return void counts.swings++;
    lastLunge = mob.state.lungeAt;
    counts.tackles++;
  };
  const onHit = (e: Anything) => {
    if (e.attackerId !== mob.id || e.victimId !== socket.id) return;
    counts.hits++;
  };
  const offs = [
    world.events.on("characterAttacked", onAttack),
    world.events.on("characterDamaged", onHit),
  ];
  try {
    place();
    await server.until(socket, () => counts.swings + counts.tackles >= attacks, {
      step: place,
      maxMs: 20000,
    });
    /* The last one lands */
    await server.run(socket, 600);
    return counts;
  } finally {
    offs.forEach((off) => off());
    delete world.npcs[mob.id];
  }
}

describe("mobs of every size", () => {
  for (const actor of ["orchid", "bigMomma"])
    it(`${actor} lands its swings from every side`, async () => {
      for (const angle of ANGLES) {
        const { swings, hits } = await duel({ actor, angle, gap: 4, attacks: 3 });
        expect(hits).toBe(swings);
      }
    }, 120000);

  for (const actor of ["wolf", "bigMomma"])
    it(`${actor} lands its tackles from every side`, async () => {
      for (const angle of ANGLES) {
        const { tackles, hits } = await duel({
          actor,
          keeps: ["tackle"],
          angle,
          gap: 30,
          attacks: 1,
        });
        expect(tackles).toBeGreaterThan(0);
        expect(hits).toBeGreaterThan(0);
      }
    }, 120000);
});
