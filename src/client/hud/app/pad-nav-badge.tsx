import { useEffect, useRef, useSyncExternalStore } from "react";
import { Box, PadCombo, Portal } from "@/ui";
import { getLastDevice, subscribeLastDevice } from "@/client/input/last-device";
import { NO_CORNER_BADGE, onNavChange } from "@/client/input/pad-nav";
import { getNavBadges, type NavBadges } from "@/client/input/pad-nav-badges";
import { drawsOwnBadge, fieldBadgeHost } from "@/client/input/pad-highlight";
import { PAD_KEYBOARD_ATTR } from "@/client/input/pad-keyboard-events";

/** How far the menu buttons' key badges reach past their corner (`MenuButton`). */
const KEY_OVERHANG = 3;

const BUTTONS = ["A", "START", "SELECT"] as const;
/* Standard mapping */
const PAD_INDEX = { A: 0, START: 9, SELECT: 8 };

/* Not on a slider, nor on the on-screen keyboard, whose keys draw their own */
const NO_BADGE = `${NO_CORNER_BADGE}, [${PAD_KEYBOARD_ATTR}]`;

/**
 * Moves the badge onto its target, or hides it. Written straight to the element, not through
 * React state, so it lands in the same frame as the highlight's outline.
 */
function place(box: HTMLElement, button: keyof NavBadges, badges: NavBadges) {
  const target = badges[button];
  /* The highlight draws a control's A with it (its own key badge, or beside it); this only
   * covers the rest, and Start and Select where menu mode will come back to */
  const drawnWithIt = button === "A" && !!target && drawsOwnBadge(target);
  if (!target || target.closest(NO_BADGE) || drawnWithIt) {
    box.style.display = "none";
    return;
  }
  const r = target.getBoundingClientRect();
  /* A round control (the minimap): centred on its rim at the bottom right (45°), where its key sits */
  if (getComputedStyle(target).borderTopLeftRadius === "50%") {
    const half = r.width / 2;
    box.style.display = "block";
    box.style.left = `${Math.round(r.left + half * (1 + Math.SQRT1_2))}px`;
    box.style.top = `${Math.round(r.top + (r.height / 2) * (1 + Math.SQRT1_2))}px`;
    box.style.transform = "translate(-50%, -50%)";
    return;
  }
  /* The scale it's drawn at (the HUD's zoom, or 1 for a modal) */
  const width = (target as HTMLElement).offsetWidth;
  const scale = width ? r.width / width : 1;
  /* From inside the border, where a key badge's corner is measured from */
  const style = getComputedStyle(target);
  const right = r.right - (parseFloat(style.borderRightWidth) || 0) * scale;
  const bottom = r.bottom - (parseFloat(style.borderBottomWidth) || 0) * scale;
  box.style.display = "block";
  box.style.left = `${Math.round(right + KEY_OVERHANG * scale)}px`;
  box.style.top = `${Math.round(bottom + KEY_OVERHANG * scale)}px`;
  /* Placed as the key badges are: its bottom-right just past the corner, at the HUD's size */
  box.style.transform = `translate(-100%, -100%) scale(${scale})`;
}

/**
 * The controller button that acts on the menus, on the bottom-right corner of what it acts on,
 * like the key badges: A on the highlight, Start on where the menu bar left off and Select on
 * where the top did.
 */
export const PadNavBadge = () => {
  const device = useSyncExternalStore(subscribeLastDevice, getLastDevice);
  const refs = {
    A: useRef<HTMLDivElement>(null),
    START: useRef<HTMLDivElement>(null),
    SELECT: useRef<HTMLDivElement>(null),
  };

  useEffect(() => {
    if (device !== "gamepad") return;
    const update = () => {
      const badges = getNavBadges();
      for (const button of BUTTONS) {
        const box = refs[button].current;
        if (box) place(box, button, badges);
      }
    };
    update();
    const stop = onNavChange(update);
    /* And every frame after, as menus scroll and panels move */
    let frame = requestAnimationFrame(function follow() {
      update();
      frame = requestAnimationFrame(follow);
    });
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, [device]);

  if (device !== "gamepad") return null;
  return (
    /* On the body: under the HUD's scaled boxes, fixed would be relative to them */
    <Portal container={document.body}>
      {BUTTONS.map((button) => (
        <Box
          key={button}
          ref={refs[button]}
          sx={{
            display: "none",
            position: "fixed",
            transformOrigin: "100% 100%",
            zIndex: "padBadge",
            pointerEvents: "none",
          }}
        >
          <PadCombo pad={{ button: PAD_INDEX[button] }} />
        </Box>
      ))}
      {/* A field's A, drawn beside the field by the highlight (`fieldBadgeHost`) */}
      {fieldBadgeHost && (
        <Portal container={fieldBadgeHost}>
          <PadCombo pad={{ button: 0 }} />
        </Portal>
      )}
    </Portal>
  );
};
