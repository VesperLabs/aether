import { useLayoutEffect, useRef, useState } from "react";
import { Box, Flex } from "theme-ui";
import { DropdownList } from "./dropdown-list";
import { Modal } from "./modal";
import { CONTROL_GOLD } from "./modal-gilding";

interface TabOption {
  value: string;
  label: string;
}

const tabSx = { px: 3, whiteSpace: "nowrap" as const, flexShrink: 0 };

/** The last tab, for the ones that don't fit: "+3" and a caret, opening them as a list. */
const MoreTab = ({ count, onClick }: { count: number; onClick?: () => void }) => (
  <Modal.Tab
    active={false}
    onClick={onClick}
    /* Tighter than a tab: it holds only a count */
    sx={{ ...tabSx, px: 2, gap: 1, alignItems: "center" }}
  >
    +{count}
    <Box
      aria-hidden
      sx={{
        borderLeft: "4px solid transparent",
        borderRight: "4px solid transparent",
        borderTop: `4px solid ${CONTROL_GOLD}`,
      }}
    />
  </Modal.Tab>
);

/** How many tabs fit in `room`, leaving room for the "more" tab when not all of them do. */
function countFitting(widths: number[], moreWidth: number, room: number): number {
  const total = widths.reduce((sum, w) => sum + w, 0);
  if (total <= room) return widths.length;
  let used = moreWidth;
  let count = 0;
  for (const width of widths) {
    if (used + width > room) break;
    used += width;
    count++;
  }
  /* Always at least the chosen one shows */
  return Math.max(1, count);
}

/**
 * A modal's row of tabs that never runs past its edge: the tabs that fit, then a "+N" tab that
 * opens the rest as a scrolling list. The chosen tab always shows, taking the last spot if it
 * would have been hidden.
 */
export const OverflowTabs = ({
  label,
  tabs,
  value,
  onChange,
}: {
  /** What the tabs pick, for screen readers. */
  label: string;
  tabs: readonly TabOption[];
  value: string;
  onChange: (value: string) => void;
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const [fitting, setFitting] = useState(tabs.length);
  const [open, setOpen] = useState(false);

  /* Every tab is laid out unseen to measure it; the row's width says how many show */
  useLayoutEffect(() => {
    const row = rowRef.current;
    const measure = measureRef.current;
    if (!row || !measure) return;
    const fit = () => {
      const widths = [...measure.children].map((tab) => (tab as HTMLElement).offsetWidth);
      const more = widths.pop() ?? 0;
      /* Only the chosen tab shows its icon: the room it takes, once */
      const iconRoom = (widths.pop() ?? 0) - (widths[0] ?? 0);
      setFitting(countFitting(widths, more, row.clientWidth - iconRoom));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(row);
    return () => observer.disconnect();
  }, [tabs]);

  const shown = tabs.slice(0, fitting);
  const chosen = tabs.find((tab) => tab.value === value);
  if (chosen && !shown.includes(chosen)) shown[shown.length - 1] = chosen;
  const hidden = tabs.filter((tab) => !shown.includes(tab));

  return (
    /* Takes no width of its own, only what the modal's body gives it, so many tabs never widen
       the modal: they move into the list instead. */
    <Box ref={rowRef} sx={{ position: "relative", width: 0, minWidth: "100%" }}>
      <Flex role="tablist" aria-label={label}>
        {shown.map((tab) => (
          <Modal.Tab
            key={tab.value}
            active={tab.value === value}
            onClick={() => onChange(tab.value)}
            sx={tabSx}
          >
            <Modal.TabIcon active={tab.value === value} />
            {tab.label}
          </Modal.Tab>
        ))}
        {hidden.length > 0 && (
          <Box ref={moreRef} sx={{ display: "flex" }}>
            <MoreTab count={hidden.length} onClick={() => setOpen(!open)} />
          </Box>
        )}
      </Flex>
      {open && hidden.length > 0 && (
        <DropdownList
          anchorRef={moreRef}
          label={label}
          value={value}
          options={hidden}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
      {/* Unseen copies to measure: each tab as it sits unchosen, then the first one chosen (its
          icon open), then the "more" tab */}
      <Flex
        ref={measureRef}
        aria-hidden
        sx={{ position: "absolute", top: 0, left: 0, visibility: "hidden", pointerEvents: "none" }}
      >
        {tabs.map((tab) => (
          <Modal.Tab key={tab.value} active={false} sx={tabSx} tabIndex={-1}>
            <Modal.TabIcon active={false} />
            {tab.label}
          </Modal.Tab>
        ))}
        <Modal.Tab active sx={tabSx} tabIndex={-1}>
          <Modal.TabIcon active />
          {tabs[0]?.label}
        </Modal.Tab>
        {/* Measured at the widest count it could show: one digit unless ten or more could hide */}
        <MoreTab count={Math.max(1, tabs.length - 1) < 10 ? 9 : 99} />
      </Flex>
    </Box>
  );
};
