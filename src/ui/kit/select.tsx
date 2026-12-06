import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { ThemeUIStyleObject } from "theme-ui";
import { Box, Flex, Text } from "theme-ui";
import { DropdownList } from "./dropdown-list";
import { CONTROL_GOLD } from "./modal-gilding";

export interface SelectOption {
  value: string;
  label: string;
  /** Shown before the label, in the open list and on the closed box. */
  icon?: ReactNode;
}

/** A dropdown in the game's look. Arrow keys step through the options without opening it. */
export const Select = ({
  label,
  value,
  options,
  onChange,
  placeholder = "None",
  disabled = false,
  sx,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** Shown dimmed when the value is none of the options, so the box keeps its size. */
  placeholder?: string;
  /** Shown dimmed, and it won't open or change. */
  disabled?: boolean;
  sx?: ThemeUIStyleObject;
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selectedIndex = options.findIndex((option) => option.value === value);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "Escape") setOpen(false);
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const step = e.key === "ArrowDown" ? 1 : -1;
    const next = options[Math.min(options.length - 1, Math.max(0, selectedIndex + step))];
    if (next) onChange(next.value);
  };

  return (
    <Box ref={rootRef} sx={{ position: "relative", width: "100%", minWidth: 0, ...sx }}>
      <Flex
        as="button"
        {...{
          type: "button",
          "aria-haspopup": "listbox",
          "aria-expanded": open,
          title: label,
          disabled,
        }}
        aria-label={label}
        onClick={() => setOpen(!open)}
        onKeyDown={handleKeyDown}
        variant="forms.input"
        sx={{
          width: "100%",
          boxSizing: "border-box",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          color: "text",
          cursor: disabled ? "default" : "pointer",
          opacity: disabled ? 0.5 : 1,
          borderRadius: 4,
          textAlign: "left",
        }}
      >
        {/* Every option sits in one grid cell, icon and all, unseen but for the chosen one, so the
            box is always the size of the biggest and never changes with the value. */}
        <Box sx={{ display: "grid", alignItems: "center", minWidth: 0, flex: 1 }}>
          {options.map((option) => (
            <Flex
              key={option.value}
              aria-hidden={option.value !== value || undefined}
              sx={{
                gridArea: "1 / 1",
                alignItems: "center",
                gap: 2,
                minWidth: 0,
                /* inherit, not visible, so a hidden tab or panel hides it too */
                visibility: option.value === value ? "inherit" : "hidden",
              }}
            >
              {option.icon}
              <Text sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {option.label}
              </Text>
            </Flex>
          ))}
          {selectedIndex < 0 && (
            <Flex sx={{ gridArea: "1 / 1", alignItems: "center", minWidth: 0 }}>
              <Text
                sx={{
                  opacity: 0.5,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {placeholder}
              </Text>
            </Flex>
          )}
        </Box>
        <Box
          aria-hidden
          sx={{
            flexShrink: 0,
            borderLeft: "4px solid transparent",
            borderRight: "4px solid transparent",
            borderTop: `4px solid ${CONTROL_GOLD}`,
            transform: open ? "rotate(180deg)" : undefined,
          }}
        />
      </Flex>
      {open && !disabled && (
        <DropdownList
          anchorRef={rootRef}
          label={label}
          value={value}
          options={options}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </Box>
  );
};
