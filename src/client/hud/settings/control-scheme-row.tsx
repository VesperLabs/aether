import { useSyncExternalStore } from "react";
import { Flex, Icon, Select, Text, Tooltip } from "@/ui";
import {
  getControlScheme,
  setControlScheme,
  subscribeControlScheme,
  type ControlScheme,
} from "@/client/input/control-scheme";

const HINT_TOOLTIP = "control-scheme-hint";
const HINT_WIDTH = 240;
/** Drawn at this size, not scaled, so the two line up and stay crisp. */
const ICON_SIZE = 16;

/* One short line each: the tooltip says only what the chosen one does */
const OPTIONS: { value: ControlScheme; label: string; icon: string; hint: string }[] = [
  {
    value: "click",
    label: "Click",
    icon: "target-16",
    hint: "Click to walk, target, loot and talk.",
  },
  { value: "joystick", label: "Joystick", icon: "joystick-16", hint: "Hold and drag to steer." },
];

const SELECT_OPTIONS = OPTIONS.map(({ value, label, icon }) => ({
  value,
  label,
  icon: <Icon icon={`./assets/icons/${icon}.png`} size={ICON_SIZE} />,
}));

/** How the mouse or a finger moves the hero, explained on hovering its row. Saved on this device. */
export const ControlSchemeRow = () => {
  const scheme = useSyncExternalStore(subscribeControlScheme, getControlScheme);
  const hint = OPTIONS.find(({ value }) => value === scheme)?.hint;
  return (
    <Flex
      data-tooltip-id={HINT_TOOLTIP}
      data-tooltip-content={hint}
      sx={{ alignItems: "center", gap: 2, px: 2 }}
    >
      <Text sx={{ flex: 1, lineHeight: 1 }}>Movement</Text>
      <Select
        label="Movement"
        value={scheme}
        options={SELECT_OPTIONS}
        onChange={(value) => setControlScheme(value as ControlScheme)}
        sx={{ flex: 1 }}
      />
      <Tooltip id={HINT_TOOLTIP} style={{ maxWidth: HINT_WIDTH }} />
    </Flex>
  );
};
