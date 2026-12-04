import type { MobKilledEvent } from "../events";
import type { GameEventBus } from "../world";
import { goldItem, rollGoldDrop } from "./gold";
import { capDrops, rollMobDrops } from "./rules";
import type { DropRef, DropTableEntry, LootItem, LootSpawn, Rng } from "./rules";

/** What loot needs to know about a mob beyond the event: its own drop table. */
interface MobDropInfo {
  drops?: DropTableEntry[];
  noWorldDrops?: boolean;
  /** Someone's pet or follower: it drops nothing. */
  isOwned?: boolean;
  /** It fights, so it carries gold. Critters and keepers don't. */
  dropsGold?: boolean;
  /** What a looter picked up and was carrying: all of it falls where it died. */
  carried?: LootItem[];
  carriedGold?: number;
}

/** How the host game plugs into loot (the rules hold no state and do no I/O). */
export interface LootHooks {
  rng: Rng;
  /** Rolls the world drop for (mob level, magic find). */
  rollWorldDrop: (mobLevel: number, magicFind: number) => DropRef | null;
  buildItem: (ref: DropRef) => LootItem | null;
  /** The mob that died, if the host still knows it. */
  getMobDropInfo: (mobId: string) => MobDropInfo | undefined;
  /** Puts a drop on the ground. */
  spawnLoot: (roomName: string, spawn: LootSpawn) => void;
}

/** How far apart, in pixels, the drops of one kill land, left and right of where it died. */
const DROP_SPREAD = 12;
/** How far in front of where it died a gold pile lands, clear of the items. */
const GOLD_OFFSET_Y = 10;

/** The drops for one kill, side by side where it died; none if nothing dropped. */
function lootForMobKill(
  kill: MobKilledEvent,
  mob: MobDropInfo | undefined,
  hooks: Pick<LootHooks, "rng" | "rollWorldDrop" | "buildItem">,
): LootSpawn[] {
  if (mob?.isOwned) return [];
  const refs = rollMobDrops(
    {
      mobLevel: kill.mobLevel,
      magicFind: kill.killerMagicFind,
      noWorldDrops: mob?.noWorldDrops,
      drops: mob?.drops,
    },
    hooks.rng,
    hooks.rollWorldDrop,
  );
  const built = refs.flatMap(({ item, amount }) => {
    const made = hooks.buildItem(item);
    if (!made) return [];
    return [amount ? { ...made, amount } : made];
  });
  /* The first lands where it died, the next to its left, then its right */
  const offsets = [0, -DROP_SPREAD, DROP_SPREAD];
  const items: LootSpawn[] = capDrops(built).map((item, i) => ({
    x: kill.x + (offsets[i] ?? 0),
    y: kill.y,
    item,
    npcId: kill.mobId,
  }));
  /* What it carried falls too, past the cap: it was someone's to begin with */
  (mob?.carried ?? []).forEach((item, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const x = kill.x + side * DROP_SPREAD * (2 + Math.floor(i / 2));
    items.push({ x, y: kill.y, item, npcId: kill.mobId });
  });
  /* Gold is its own pile, on top of the item cap */
  const gold =
    (mob?.carriedGold ?? 0) +
    rollGoldDrop(
      {
        mobLevel: kill.mobLevel,
        dropsGold: !!mob?.dropsGold && !kill.noExp,
      },
      hooks.rng,
    );
  if (gold > 0) {
    items.push({ x: kill.x, y: kill.y + GOLD_OFFSET_Y, item: goldItem(gold), npcId: kill.mobId });
  }
  return items;
}

/** Loot reacts to `mobKilled`: the mob may drop a few items where it died. Returns an unsubscribe function. */
export function subscribeLoot(bus: GameEventBus, hooks: LootHooks): () => void {
  return bus.on("mobKilled", (kill) => {
    const spawns = lootForMobKill(kill, hooks.getMobDropInfo(kill.mobId), hooks);
    for (const spawn of spawns) hooks.spawnLoot(kill.roomName, spawn);
  });
}
