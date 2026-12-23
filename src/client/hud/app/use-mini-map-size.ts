import { useCallback, useState } from "react";
import { useViewportSizeEffect } from "@/ui/kit/hooks";
import { getMiniMapSize } from "@/client/views/minimap-size";

/** The minimap's size, following resizes: a quarter smaller on a small screen. */
export function useMiniMapSize() {
  const [size, setSize] = useState(getMiniMapSize);
  useViewportSizeEffect(useCallback(() => setSize(getMiniMapSize()), []));
  return size;
}
