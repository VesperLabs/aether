/** An item as taking by key sees it: what it is, how many, and a bag's contents. */
interface KeyedItem {
  key?: string;
  base?: string;
  amount?: number | string;
  items?: (KeyedItem | null | undefined)[];
}

interface Carried<T extends KeyedItem> {
  inventory: (T | null | undefined)[];
  abilities: Record<string, T | null | undefined>;
}

/** How many of the item with this key are carried: loose, in bags and on the ability bar. */
export function countByKey<T extends KeyedItem>(carried: Carried<T>, key: string): number {
  const count = (item: KeyedItem | null | undefined) =>
    item?.key === key ? Number(item.amount ?? 1) : 0;
  let total = 0;
  for (const item of carried.inventory) {
    total += count(item);
    if (item?.base === "bag") for (const inner of item.items ?? []) total += count(inner);
  }
  for (const item of Object.values(carried.abilities)) total += count(item);
  return total;
}

/**
 * Takes exactly `amount` of the item with this key, from loose stacks, then bags, then the
 * ability bar. Null (and nothing changed) when fewer are carried. Never changes `carried`.
 */
export function takeByKey<T extends KeyedItem>(
  carried: Carried<T>,
  key: string | undefined,
  amount: number,
): Carried<T> | null {
  let left = amount;
  /* Takes from one slot, returning what the slot becomes. */
  const take = <I extends KeyedItem>(item: I | null | undefined): I | null | undefined => {
    if (left <= 0 || !item || !key || item.key !== key) return item;
    const have = Number(item.amount ?? 1);
    const used = Math.min(have, left);
    left -= used;
    return used >= have ? null : { ...item, amount: have - used };
  };
  const inventory = carried.inventory.map((item) => {
    const next = take(item);
    return next?.base === "bag" && next.items ? { ...next, items: next.items.map(take) } : next;
  });
  const abilities: Record<string, T | null | undefined> = {};
  for (const [slotName, item] of Object.entries(carried.abilities)) {
    const next = take(item);
    if (next) abilities[slotName] = next;
  }
  if (left > 0) return null;
  return { inventory, abilities };
}
