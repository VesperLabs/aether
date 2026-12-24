import { useCallback, useState } from "react";
import { useViewportSizeEffect } from "@/ui/kit/hooks";
import { getMiniMapRight, getMiniMapSize } from "@/client/views/minimap-size";

/** The minimap's size, following resizes: a quarter smaller on a small screen. */
export function useMiniMapSize() {
  const [size, setSize] = useState(getMiniMapSize);
  useViewportSizeEffect(useCallback(() => setSize(getMiniMapSize()), []));
  return size;
}

/** How far the minimap sits from the screen's right edge, left of the top bar, following resizes. */
export function useMiniMapRight() {
  const [right, setRight] = useState(getMiniMapRight);
  useViewportSizeEffect(useCallback(() => setRight(getMiniMapRight()), []));
  return right;
}
