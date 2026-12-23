import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import type { ThemeUIStyleObject } from "theme-ui";
import { Box, Flex } from "theme-ui";
import { CONTROL_GOLD } from "./modal-gilding";
import { CONTROL_TEXT } from "./theme";

const LIST_MAX_HEIGHT = 260;

/** Room between the box and its open list, in pixels. */
const LIST_GAP = 4;

/*
 * The open list lives on the page, not in the box's panel, so no window or modal that scrolls or
 * clips its contents can cut it off. It's placed by the box's spot on screen.
 */
const LIST_SX: ThemeUIStyleObject = {
  position: "fixed",
  zIndex: "dropdown",
  p: 1,
  maxHeight: LIST_MAX_HEIGHT,
  width: "max-content",
  overflowY: "auto",
  bg: "yellow.900",
  border: "1px solid #000",
  borderRadius: 4,
  boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, .25), 0 4px 10px rgba(0, 0, 0, .5)",
};

export interface DropdownOption {
  value: string;
  label: string;
  /** Shown before the label. */
  icon?: ReactNode;
}

/**
 * The open list of a dropdown, under (or over, when there's no room below) the box `anchorRef`
 * points at. It follows the box as the page scrolls or resizes, and a press anywhere outside the
 * box and the list closes it.
 */
export const DropdownList = ({
  anchorRef,
  label,
  value,
  options,
  onChange,
  onClose,
  isFitted = false,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  label: string;
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  onClose: () => void;
  /** As wide as its options only, not the box: a menu off a wide anchor. */
  isFitted?: boolean;
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLDivElement>(null);
  const [dropUp, setDropUp] = useState(false);
  /* Where the box is on screen, which places the list */
  const [anchor, setAnchor] = useState<DOMRect>();
  /* How much the box is zoomed (a modal's zoom), so the list on the page is drawn the same size */
  const [scale, setScale] = useState(1);

  /* Measured before painting, so the list never flashes on the wrong side. It follows the box as
     the page or its window scrolls, resizes or is dragged. */
  useLayoutEffect(() => {
    const place = () => {
      if (!anchorRef.current) return;
      const box = anchorRef.current.getBoundingClientRect();
      const below = window.innerHeight - box.bottom;
      const width = anchorRef.current.offsetWidth;
      const zoom = width ? box.width / width : 1;
      const height = (listRef.current?.offsetHeight ?? 0) * zoom;
      setDropUp(height > below && box.top > below);
      setAnchor(box);
      setScale(zoom);
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("pointermove", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("pointermove", place);
    };
  }, [anchorRef]);

  /* Once the list is on screen its height is known: open it upward if it won't fit below */
  const isPlaced = !!anchor;
  useLayoutEffect(() => {
    if (!isPlaced || !anchorRef.current || !listRef.current) return;
    const { top, bottom } = anchorRef.current.getBoundingClientRect();
    const below = window.innerHeight - bottom;
    setDropUp(listRef.current.offsetHeight * scale > below && top > below);
  }, [isPlaced, anchorRef, scale]);

  const close = useEffectEvent(onClose);
  useEffect(() => {
    selectedRef.current?.scrollIntoView?.({ block: "nearest" });
    const closeOnOutsidePress = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!anchorRef.current?.contains(target) && !listRef.current?.contains(target)) close();
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePress);
  }, [anchorRef]);

  if (!anchor) return null;
  return createPortal(
    <Box
      ref={listRef}
      role="listbox"
      aria-label={label}
      sx={LIST_SX}
      style={{
        left: anchor.left,
        /* At least as wide as the box, and wider when its options need it */
        minWidth: isFitted ? undefined : Math.max(anchor.width / scale, 0),
        transform: scale === 1 ? undefined : `scale(${scale})`,
        transformOrigin: dropUp ? "bottom left" : "top left",
        ...(dropUp
          ? { bottom: window.innerHeight - anchor.top + LIST_GAP }
          : { top: anchor.bottom + LIST_GAP }),
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Flex
            key={option.value}
            ref={selected ? selectedRef : undefined}
            role="option"
            aria-selected={selected}
            onClick={() => {
              onChange(option.value);
              onClose();
            }}
            sx={{
              alignItems: "center",
              gap: 2,
              px: 2,
              py: 1,
              ...CONTROL_TEXT,
              borderRadius: 3,
              cursor: "pointer",
              color: selected ? CONTROL_GOLD : "text",
              bg: selected ? "shadow.30" : "transparent",
              "&:hover": { bg: "shadow.25" },
            }}
          >
            {option.icon}
            {option.label}
          </Flex>
        );
      })}
    </Box>,
    document.body,
  );
};
