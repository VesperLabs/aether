import { useSyncExternalStore } from "react";

/** Which top bar disc has its pane open, so opening one closes the other, never overlapping. */
let openId: string | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Whether the disc `id` is open, and a setter that closes whichever other disc was. */
export function useOpenDisc(id: string) {
  const isOpen = useSyncExternalStore(subscribe, () => openId === id);
  const setOpen = (open: boolean) => {
    const next = open ? id : openId === id ? null : openId;
    if (next === openId) return;
    openId = next;
    listeners.forEach((listener) => listener());
  };
  return [isOpen, setOpen] as const;
}
