import { useSyncExternalStore } from "react";

/*
 * The ids of the items sitting in a keeper's slots (spellcraft's two spells, the forge's piece),
 * so the bags, gear and spell bar can gray them while the keeper's window is open.
 */
let picked: readonly string[] = [];
const listeners = new Set<() => void>();

export function setKeeperPicks(ids: readonly (string | null)[]) {
  const next = ids.filter((id): id is string => !!id);
  if (next.join() === picked.join()) return;
  picked = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Whether this item is in a keeper's slot right now. */
export function useIsKeeperPick(id: string | undefined) {
  return useSyncExternalStore(subscribe, () => !!id && picked.includes(id));
}
