import type { ThemeUIStyleObject } from "theme-ui";
import { Flex, isMobile, PadCombo, Text } from "@/ui/kit";
import { usePadHint } from "@/ui/kit/pad-glyph";

/** The controller's button that uses or equips the highlighted item (`pad-nav`'s X). */
const PAD_USE_BUTTON = 2;

/**
 * How to use an item, in the words of what's in the player's hands: "Double-click to use" with a
 * mouse, "Double-tap" on a touch screen, and the controller's own button while one is in use.
 */
export const UseHint = ({ verb, sx }: { verb: string; sx: ThemeUIStyleObject }) => {
  const isPad = !!usePadHint();
  if (isPad) {
    return (
      <Flex sx={{ alignItems: "center", gap: "4px" }}>
        <PadCombo pad={{ button: PAD_USE_BUTTON }} />
        <Text sx={sx}>to {verb}</Text>
      </Flex>
    );
  }
  return (
    <Text sx={sx}>
      {isMobile ? "Double-tap" : "Double-click"} to {verb}
    </Text>
  );
};
