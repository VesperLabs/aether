import { ABILITY_SLOTS, EQUIPMENT_SLOTS, itemHasRequiredStats } from "@/rules/inventory";
import { moveItem } from "./actions";
import type { Npc } from "./npc";

type Gear = {
  type?: string;
  base?: string;
  slot?: string;
  cost?: number;
  requirements?: Record<string, unknown>;
};

/** Where a piece goes: worn in an equipment slot, or a spell learnt into an ability slot. */
type Placement = { location: "equipment" | "abilities"; slot: string };

/**
 * An NPC that `equip`s puts on the best of what it carries. A piece replaces a cheaper one of the
 * same kind (a coat for a robe, a sword for a hatchet), or fills an empty slot it is made for (boots
 * on bare feet), when the NPC meets its requirements. Hands are only ever swapped, never filled, so
 * a fighter never takes up a second weapon or a bow and changes how it fights. What it takes off
 * goes in its bag, through the same item move players use. Spells it can cast are learnt the same
 * way (see `spellSlot`).
 */
export function equipUpgrades(npc: Npc) {
  if (!npc.behaviors?.equip) return;
  let changed = false;
  (npc.inventory ?? []).forEach((item: Gear | null, slot: number) => {
    const to = upgradeSlot(npc, item ?? {});
    if (!to) return;
    const moved = moveItem(npc, { from: { location: "inventory", slot }, to }, null);
    changed ||= moved.ok;
  });
  if (changed) npc.world.events.emit("npcGearChanged", { npcId: npc.id, roomName: npc.room.name });
}

/** The equipment slots an item is made for: `hands` fits either hand, `ring` either ring. */
const slotsFor = (itemSlot: string) =>
  EQUIPMENT_SLOTS.filter(
    (name) => name === itemSlot || name.startsWith(itemSlot.replace(/s$/, "")),
  );

/** Where it would wear `item`, if it can and it beats what's there; `cost` as it would value it. */
export function upgradeSlot(npc: Npc, item: Gear, cost = item.cost): Placement | undefined {
  if (!item.slot || !meetsRequirements(npc, item)) return undefined;
  if (item.slot === "spell") {
    const slot = spellSlot(npc, { ...item, cost });
    return slot ? { location: "abilities", slot } : undefined;
  }
  const slot = bestSlot(npc, { ...item, cost });
  return slot ? { location: "equipment", slot } : undefined;
}

/**
 * Where it would learn `spell`: over a cheaper one of the same spell, else the first empty ability
 * slot. Never a second copy of a spell it knows as well or better, and never over another spell.
 */
function spellSlot(npc: Npc, spell: Gear): string | undefined {
  const abilities = (npc.abilities ?? {}) as Record<string, Gear | null | undefined>;
  let empty: string | undefined;
  for (const name of ABILITY_SLOTS) {
    const known = abilities[name];
    if (!known) {
      empty ??= name;
      continue;
    }
    if (known.base !== spell.base) continue;
    return (known.cost ?? 0) < (spell.cost ?? 0) ? name : undefined;
  }
  return empty;
}

/** Where `item` would go: over the cheapest worn piece of its kind it beats, else an empty slot. */
function bestSlot(npc: Npc, item: Gear): string | undefined {
  const equipment = (npc.equipment ?? {}) as Record<string, Gear | null | undefined>;
  let best: { name: string; cost: number } | undefined;
  for (const name of slotsFor(item.slot as string)) {
    const worn = equipment[name];
    if (!worn) {
      if (name.startsWith("hand")) continue;
      return name;
    }
    if (worn.type !== item.type) continue;
    const cost = worn.cost ?? 0;
    if (cost < (item.cost ?? 0) && (!best || cost < best.cost)) best = { name, cost };
  }
  return best?.name;
}

function meetsRequirements(npc: Npc, item: Gear) {
  return Object.keys(item.requirements ?? {}).every((key) =>
    itemHasRequiredStats({ requirements: item.requirements ?? {}, player: npc as never, key }),
  );
}
