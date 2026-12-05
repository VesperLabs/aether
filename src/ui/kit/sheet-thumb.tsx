import { useEffect, useState } from "react";
import { Box } from "theme-ui";
import { assetList } from "@/content";
import { assetToCanvas } from "./asset-to-canvas";
import { Icon } from "./icon";

/** One size for every dropdown thumbnail, so options line up whatever they show. */
export const THUMB_SIZE = 24;
/** A colour chip sits inside a thumbnail's square, a little smaller so it reads as a chip. */
const SWATCH_SIZE = 18;

/**
 * A sheet's art, tinted if given, trimmed and fitted into a thumbnail: its preview, or the cell at
 * `rect` (`[x, y, width, height]`, such as one frame of a body).
 */
export const SheetThumb = ({
  texture,
  tint,
  rect,
}: {
  texture: string;
  tint?: string;
  rect?: readonly number[];
}) => {
  const [url, setUrl] = useState<string>();
  const rectKey = rect?.join(",");

  useEffect(() => {
    /* Keyed on the rect's numbers, not the array, which callers rebuild every render */
    const previewRect = rectKey?.split(",").map(Number);
    const asset = assetList.find((option) => option.texture === texture);
    const shown = asset && (previewRect ? { ...asset, previewRect } : asset);
    return shown && assetToCanvas({ asset: shown, tint, setImageData: setUrl });
  }, [texture, tint, rectKey]);

  return <Icon icon={url} size={THUMB_SIZE} sx={{ flexShrink: 0, backgroundSize: "contain" }} />;
};

/** A colour option: a round chip of the tint, centred in a thumbnail's square. */
export const SwatchThumb = ({ tint }: { tint: string }) => (
  <Box
    sx={{
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: THUMB_SIZE,
      height: THUMB_SIZE,
    }}
  >
    <Box
      sx={{
        width: SWATCH_SIZE,
        height: SWATCH_SIZE,
        borderRadius: "50%",
        bg: tint.replace(/^0x/, "#"),
        boxShadow: "inset 0 0 0 1px rgba(0, 0, 0, .5)",
      }}
    />
  </Box>
);

/**
 * The thumbnail for a "nothing" choice (no weapon, no layer): the grab hand, faded, so an empty
 * value still has an icon and its row lines up with the rest.
 */
export const NoneThumb = () => (
  <Icon
    icon="./assets/icons/grab.png"
    size={THUMB_SIZE}
    sx={{ flexShrink: 0, backgroundSize: "contain", opacity: 0.25 }}
  />
);
