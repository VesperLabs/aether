import { useEffect, useRef } from "react";

/**
 * Lets go of the selected target when the talk windows (a keeper's, a sign's) close, however they
 * closed: the one talked to stays selected through the talk and is let go once it's done. Called
 * where it stays mounted, so it sees the change rather than a window coming and going.
 */
export function useUntargetOnClose(isOpen: boolean) {
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (wasOpen.current && !isOpen) window.dispatchEvent(new CustomEvent("HERO_UNTARGET"));
    wasOpen.current = isOpen;
  }, [isOpen]);
}
