import { PAD_SKIP_ATTR } from "@/client/input/pad-nav";
import { Icon, KeyboardKey, Button } from "@/ui";
import { isMobile } from "@/ui";
import type { PressHandler } from "@/ui";
import type { ReactNode } from "react";
import type { ThemeUIStyleObject } from "theme-ui";
import { SkillDisc, type ResourceCosts } from "./skill-disc";
import { DISABLED_OPACITY } from "./cooldown-timer";

export const SkillButton = ({
  onTouchStart = () => {},
  onTouchEnd = () => {},
  icon,
  iconName,
  size,
  keyboardKey,
  sx,
  costs,
  disabled = false,
  children,
}: {
  onTouchStart?: PressHandler;
  onTouchEnd?: PressHandler;
  icon?: string;
  iconName?: string;
  size: number;
  keyboardKey?: string;
  sx?: ThemeUIStyleObject;
  /** What pressing it spends, shown on pills fused to its rim. */
  costs?: ResourceCosts;
  /** Not enough HP, MP or SP to pay its costs. Cooldowns show on the spinner instead. */
  disabled?: boolean;
  children?: ReactNode;
}) => {
  return (
    <Button
      /* Fired by their own controller buttons, so the menu highlight passes them over */
      {...{ [PAD_SKIP_ATTR]: true }}
      variant="skill"
      onTouchStart={(e) => onTouchStart(e)}
      onTouchEnd={(e) => onTouchEnd(e)}
      sx={{
        p: size,
        position: "relative",
        flexShrink: 0,
        opacity: disabled ? DISABLED_OPACITY : 1,
        /* Dimming (can't afford, chat with no one near) fades instead of snapping */
        transition: "opacity .3s ease",
        /* Its pane is the SkillDisc: over its cooldown ring, under its icon */
        isolation: "isolate",
        ...sx,
      }}
    >
      <SkillDisc costs={costs} />
      <Icon icon={icon || `./assets/icons/${iconName}.png`} />
      {keyboardKey && (
        <KeyboardKey
          name={keyboardKey}
          hidden={isMobile}
          onKeyDown={(e) => onTouchStart(e)}
          onKeyUp={() => onTouchEnd(undefined)}
        />
      )}
      {children}
    </Button>
  );
};
