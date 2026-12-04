import { EQUIPMENT_SLOTS, itemHasRequiredStats } from "@/rules/inventory";
import { moveItem } from "./actions";
import type { Npc } from "./npc";

type Gear = { type?: string; slot?: string; cost?: number; requirements?: Record<string, unknown> };

/**
 * An NPC that `equip`s puts on the best of what it carries. A piece replaces a cheaper one of the
 * same kind (a coat for a robe, a sword for a hatchet), or fills an empty slot it is made for (boots
 * on bare feet), when the NPC meets its requirements. Hands are only ever swapped, never filled, so
 * a fighter never takes up a second weapon or a bow and changes how it fights. What it takes off
 * goes in its bag, through the same item move players use.
 */
export function equipUpgrades(npc: Npc) {
  if (!npc.behaviors?.equip) return;
  let changed = false;
  (npc.inventory ?? []).forEach((item: Gear | null, slot: number) => {
    if (!item?.slot || !meetsRequirements(npc, item)) return;
    const slotName = bestSlot(npc, item);
    if (!slotName) return;
    const from = { location: "inventory", slot };
    const moved = moveItem(npc, { from, to: { location: "equipment", slot: slotName } }, null);
    changed ||= moved.ok;
  });
  if (changed) npc.world.events.emit("npcGearChanged", { npcId: npc.id, roomName: npc.room.name });
}

/** The equipment slots an item is made for: `hands` fits either hand, `ring` either ring. */
const slotsFor = (itemSlot: string) =>
  EQUIPMENT_SLOTS.filter(
    (name) => name === itemSlot || name.startsWith(itemSlot.replace(/s$/, "")),
  );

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
