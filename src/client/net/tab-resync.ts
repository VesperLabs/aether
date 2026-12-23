import type { ClientGameSocket, ServerToClientEvents } from "@/network";

/*
 * A hidden tab draws no frames, but messages keep coming: each would start its animation (a hit, a
 * spell, a loot pop) and they'd all play at once on coming back. So while hidden the scene drops
 * them, and on coming back asks for its room whole (`resyncRoom`), drawing it as it is now.
 */

/**
 * Messages the scene keeps while hidden: the resync's answer, what isn't drawn, and poses, which
 * only place characters, so everyone is already where they are on the first frame back and the
 * rebuilt room lands on the same spots.
 */
const KEPT: (keyof ServerToClientEvents)[] = [
  "heroInit",
  "updateUserSetting",
  "partyUpdate",
  "poses",
];

/** How long to wait for the room before asking again (the server ignores asks too close together). */
const RETRY_MS = 1500;

/** Hidden, or back but still waiting for the room. */
let isPaused = false;
let retry: ReturnType<typeof setInterval> | undefined;

/**
 * Pauses the scene's messages while the tab is hidden, if there's a hero (an observer's tour
 * moves on by itself), and asks for the room on coming back.
 */
export function bindTabResync(socket: ClientGameSocket, hasHero: () => boolean) {
  const stopWaiting = () => {
    isPaused = false;
    clearInterval(retry);
    retry = undefined;
  };
  socket.on("heroInit", stopWaiting);
  /* A new connection sends its own room */
  socket.on("connect", stopWaiting);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (hasHero()) isPaused = true;
      return;
    }
    if (!isPaused || retry) return;
    const ask = () => socket.emit("resyncRoom");
    ask();
    retry = setInterval(ask, RETRY_MS);
  });
}

/** The scene's view of the socket: its messages are dropped while paused, but for `KEPT`. */
export function pausableSocket(socket: ClientGameSocket): Pick<ClientGameSocket, "on"> {
  const on = ((event: keyof ServerToClientEvents, listener: (...args: unknown[]) => void) =>
    socket.on(event, ((...args: unknown[]) => {
      if (!isPaused || KEPT.includes(event)) listener(...args);
    }) as never)) as ClientGameSocket["on"];
  return { on };
}
