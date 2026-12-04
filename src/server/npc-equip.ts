import { itemHasRequiredStats } from "@/rules/inventory";
import { moveItem } from "./actions";
import type { Npc } from "./npc";

type Gear = { type?: string; slot?: string; cost?: number; requirements?: Record<string, unknown> };

/**
 * An NPC that `equip`s puts on the best of what it carries: each piece goes in a slot holding the
 * same kind of item (or the empty slot it is made for) when it costs more than what is there and the
 * NPC meets its requirements. What it takes off goes in its bag, through the same item move players use.
 */
export function equipUpgrades(npc: Npc) {
  if (!npc.behaviors?.equip) return;
  let changed = false;
  (npc.inventory ?? []).forEach((item: Gear | null, slot: number) => {
    if (!item?.slot || !meetsRequirements(npc, item)) return;
    const target = Object.entries(npc.equipment ?? {}).find(([name, worn]) =>
      worn ? (worn as Gear).type === item.type : name === item.slot,
    );
    if (!target) return;
    const [slotName, worn] = target as [string, Gear | null];
    if (worn && (worn.cost ?? 0) >= (item.cost ?? 0)) return;
    const from = { location: "inventory", slot };
    const moved = moveItem(npc, { from, to: { location: "equipment", slot: slotName } }, null);
    changed ||= moved.ok;
  });
  if (changed) npc.world.events.emit("npcGearChanged", { npcId: npc.id, roomName: npc.room.name });
}

function meetsRequirements(npc: Npc, item: Gear) {
  return Object.keys(item.requirements ?? {}).every((key) =>
    itemHasRequiredStats({ requirements: item.requirements ?? {}, player: npc as never, key }),
  );
}
