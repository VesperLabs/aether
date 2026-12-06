import {
  ABILITY_SLOTS,
  EQUIPMENT_SLOTS,
  itemHasRequiredStats,
  MAX_INVENTORY_ITEMS,
} from "@/rules/inventory";
import { hasAttackableWeapons } from "@/rules/combat";
import { canSlotMod, getBody } from "@/content";
import {
  chooseLoadout,
  gearScore,
  rollHandStyle,
  type HandItem,
  type HandStyle,
} from "@/rules/npc-behavior";
import { moveItem } from "./actions";
import type { Npc } from "./npc";

export type Gear = {
  key?: string;
  id?: string;
  tier?: number;
  type?: string;
  base?: string;
  slot?: string;
  level?: number;
  stats?: Record<string, number>;
  percentStats?: Record<string, number>;
  triggers?: { level?: number }[];
  mods?: (string | null)[];
  requirements?: Record<string, unknown>;
};

/** Where a piece goes: worn in an equipment slot, or a spell learnt into an ability slot. */
type Placement = { location: "equipment" | "abilities"; slot: string };

/**
 * An NPC that `equip`s puts on the best of what it carries. A piece replaces a weaker one of the
 * same kind with better stats or open slots to fill (a plate for a robe), or fills an empty slot it is
 * made for (boots on bare feet), when the NPC meets its requirements. Its hands it fills as a whole (see
 * `equipHands`). What it takes off goes in its bag, through the same item move players use.
 * Spells it can cast are learnt the same way (see `spellSlot`).
 */
export function equipUpgrades(npc: Npc) {
  if (!npc.behaviors?.equip) return;
  let changed = equipHands(npc);
  (npc.inventory ?? []).forEach((item: Gear | null, slot: number) => {
    if (item?.slot === "hands") return;
    const to = upgradeSlot(npc, item ?? {});
    if (!to) return;
    const moved = moveItem(npc, { from: { location: "inventory", slot }, to }, null);
    changed ||= moved.ok;
  });
  changed = socketCards(npc) || changed;
  if (changed) npc.world.events.emit("npcGearChanged", { npcId: npc.id, roomName: npc.room.name });
}

/**
 * Whether it has anything to put on or move: a hand to change, or a piece in its bag that beats
 * what it wears. Its "deciding what to wear" only shows when this is so.
 */
export function hasGearToChange(npc: Npc) {
  if (!npc.behaviors?.equip) return false;
  const loadout = chooseHands(npc);
  if (loadout && HANDS.some((hand) => handMove(npc, loadout, hand))) return true;
  if (!hasAttackableWeapons(npc, "equipment")) return true;
  return (npc.inventory ?? []).some(
    (item: Gear | null) =>
      !!item && (!!cardTarget(npc, item) || (item.slot !== "hands" && !!upgradeSlot(npc, item))),
  );
}

/**
 * Whether it would use `item`: a piece that beats what it wears, a card for its gear, or a weapon
 * its best loadout holds. Those it never sells.
 */
export function isWorthKeeping(npc: Npc, item: Gear) {
  if (!npc.behaviors?.equip) return false;
  if (item.slot === "hands") {
    const loadout = chooseHands(npc);
    return !!item.id && (loadout?.handRight === item.id || loadout?.handLeft === item.id);
  }
  return !!upgradeSlot(npc, item) || !!cardTarget(npc, item);
}

type Card = Gear & { base?: string; mod?: string; amount?: number };

/** The worn piece a card would socket into: its best one with an open slot the card fits. */
function cardTarget(npc: Npc, card: Card): string | undefined {
  if (card.base !== "card" || !card.mod) return undefined;
  const equipment = (npc.equipment ?? {}) as Record<string, Gear | null | undefined>;
  let best: { name: string; strength: number } | undefined;
  for (const name of EQUIPMENT_SLOTS) {
    const worn = equipment[name];
    if (!worn?.mods?.includes(null) || !canSlotMod(card.mod, worn.type ?? "")) continue;
    const strength = wornStrength(npc, worn);
    if (!best || strength > best.strength) best = { name, strength };
  }
  return best?.name;
}

/**
 * Sockets the cards it carries into what it wears, as a player drops a card on their gear: each
 * into the best worn piece with an open slot it fits. True if it socketed any.
 */
function socketCards(npc: Npc) {
  let changed = false;
  (npc.inventory ?? []).forEach((item: Card | null, slot: number) => {
    let to = item && cardTarget(npc, item);
    while (to) {
      const moved = moveItem(
        npc,
        { from: { location: "inventory", slot }, to: { location: "equipment", slot: to } },
        null,
      );
      if (!moved.ok) break;
      changed = true;
      const left = npc.inventory[slot] as Card | null;
      to = left && cardTarget(npc, left);
    }
  });
  return changed;
}

/** The equipment slots an item is made for: `hands` fits either hand, `ring` either ring. */
const slotsFor = (itemSlot: string) =>
  EQUIPMENT_SLOTS.filter(
    (name) => name === itemSlot || name.startsWith(itemSlot.replace(/s$/, "")),
  );

/** Where it would wear `item`, if it can and it beats what's there. */
export function upgradeSlot(npc: Npc, item: Gear): Placement | undefined {
  if (!item.slot || !meetsRequirements(npc, item)) return undefined;
  if (item.slot === "spell") {
    const slot = spellSlot(npc, item);
    return slot ? { location: "abilities", slot } : undefined;
  }
  if (item.slot === "hands") {
    /* Worth having if it would be in the loadout it'd hold with it */
    const id = item.id ?? "candidate";
    const loadout = chooseHands(npc, [{ ...item, id }]);
    if (loadout?.handRight === id) return { location: "equipment", slot: "handRight" };
    if (loadout?.handLeft === id) return { location: "equipment", slot: "handLeft" };
    return undefined;
  }
  const slot = bestSlot(npc, item);
  return slot ? { location: "equipment", slot } : undefined;
}

/**
 * Where it would learn `spell`: over a lower level of the same spell, else the first empty ability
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
    return (known.level ?? 0) < (spell.level ?? 0) ? name : undefined;
  }
  return empty;
}

/** Where `item` would go: over the cheapest worn piece of its kind it beats, else an empty slot. */
function bestSlot(npc: Npc, item: Gear): string | undefined {
  const equipment = (npc.equipment ?? {}) as Record<string, Gear | null | undefined>;
  let best: { name: string; strength: number } | undefined;
  for (const name of slotsFor(item.slot as string)) {
    const worn = equipment[name];
    if (!worn) {
      if (name.startsWith("hand")) continue;
      return name;
    }
    if (worn.type !== item.type) continue;
    const strength = wornStrength(npc, worn);
    if (strength < wornStrength(npc, item) && (!best || strength < best.strength))
      best = { name, strength };
  }
  return best?.name;
}

/** How good a worn piece is: what its stats give, and what its open slots could (see `gearScore`). */
export const wornStrength = (npc: Npc, item: Gear) => gearScore(item, npc.charClass);

const HANDS = ["handRight", "handLeft"] as const;

/** What it would hold, from what it wears and carries (and `extra`, a piece it's weighing up). */
function chooseHands(npc: Npc, extra: Gear[] = []) {
  const equipment = (npc.equipment ?? {}) as Record<string, Gear | null | undefined>;
  const carried = (npc.inventory ?? []) as (Gear | null)[];
  /* What it holds always counts: a debuff that dips its stats mid-fight never makes it put its
   * weapons down (and sell them after) */
  const held = HANDS.map((hand) => equipment[hand]).filter((item) => item?.slot === "hands");
  const fresh = [...carried, ...extra].filter(
    (item) => item?.slot === "hands" && meetsRequirements(npc, item),
  );
  const pool = [...held, ...fresh].filter((item): item is Gear => !!item?.id);
  npc.handStyle ??= rollHandStyle(npc.rng(), npc.charClass);
  const body = getBody(npc.profile?.race);
  const twoHands = !!(body.handLeft && body.handRight);
  return chooseLoadout(pool as HandItem[], npc.handStyle as HandStyle, twoHands, npc.charClass);
}

/**
 * Puts the loadout it would choose in its hands, through the same item moves players use: from
 * its bag, or across from the other hand, and what it puts down into its bag. True if it changed.
 */
function equipHands(npc: Npc) {
  const loadout = chooseHands(npc);
  if (!loadout) return clearClashingHands(npc, NO_HANDS);
  let changed = false;
  for (const hand of HANDS) {
    const move = handMove(npc, loadout, hand);
    if (move) changed = moveItem(npc, move, null).ok || changed;
  }
  return clearClashingHands(npc, loadout) || changed;
}

/**
 * Hands that can't attack together (two shields, a bow with anything, a crossbow with anything but
 * a shield) leave it punching: it puts in its bag what its loadout doesn't hold, so a new bow
 * never sits beside the katar it replaced. True if it put any down.
 */
function clearClashingHands(npc: Npc, loadout: Loadout) {
  if (hasAttackableWeapons(npc, "equipment")) return false;
  const equipment = (npc.equipment ?? {}) as Record<string, Gear | null | undefined>;
  let changed = false;
  for (const hand of HANDS) {
    const held = equipment[hand];
    if (!held || held.id === loadout[hand]) continue;
    const slot = openBagSlot(npc);
    if (slot === undefined) break;
    const to = { location: "inventory", slot } as const;
    changed =
      moveItem(npc, { from: { location: "equipment", slot: hand }, to }, null).ok || changed;
    if (hasAttackableWeapons(npc, "equipment")) break;
  }
  return changed;
}

/** The first open spot in its bag, if it has one. */
function openBagSlot(npc: Npc): number | undefined {
  const inventory = (npc.inventory ?? []) as (Gear | null)[];
  const empty = inventory.findIndex((item) => !item);
  if (empty >= 0 && empty < MAX_INVENTORY_ITEMS) return empty;
  return inventory.length < MAX_INVENTORY_ITEMS ? inventory.length : undefined;
}

type Loadout = { [K in (typeof HANDS)[number]]: string | null };

/** Nothing it would choose to hold: two shields alone, say. */
const NO_HANDS: Loadout = { handRight: null, handLeft: null };

/**
 * The move that puts `hand` to its part of `loadout`: a piece from its bag over what it holds (or
 * into an empty hand). The loadout picks what's worth holding, a style it fancies over a little
 * more damage (see `chooseLoadout`); it never shuffles between hands, and a hand its loadout leaves
 * empty is put down only when the pair can't attack together (see `clearClashingHands`).
 */
function handMove(npc: Npc, loadout: Loadout, hand: (typeof HANDS)[number]) {
  const want = loadout[hand];
  if (!want) return undefined;
  const equipment = (npc.equipment ?? {}) as Record<string, Gear | null | undefined>;
  if (HANDS.some((h) => equipment[h]?.id === want)) return undefined;
  const slot = (npc.inventory ?? []).findIndex((item: Gear | null) => item?.id === want);
  if (slot < 0) return undefined;
  return { from: { location: "inventory", slot }, to: { location: "equipment", slot: hand } };
}

function meetsRequirements(npc: Npc, item: Gear) {
  return Object.keys(item.requirements ?? {}).every((key) =>
    itemHasRequiredStats({ requirements: item.requirements ?? {}, player: npc as never, key }),
  );
}
