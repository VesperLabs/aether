import { MODAL_ATTR } from "@/ui/kit/shake-modal";
import {
  PAD_SCOPE_ATTR,
  POPUPS,
  candidates,
  getLastMenuFocus,
  getMenuArea,
  getNavFocus,
  isShown,
  type MenuArea,
} from "./pad-nav";

/** Where menu mode starts in the bar: the inventory's menu button. */
const HOME_SELECTOR = "#loot-target";

export type NavBadges = Partial<Record<"A" | "START" | "SELECT", Element>>;

/** Where menu mode would come back to in `area`: where it left off, else where it starts. */
function comeback(area: MenuArea) {
  const last = getLastMenuFocus(area);
  if (last?.isConnected) return last;
  if (area === "bar") return document.querySelector(HOME_SELECTOR);
  const top = document.querySelector(`[${PAD_SCOPE_ATTR}="top"]`);
  return top && candidates(top)[0];
}

/**
 * Where to badge the controller buttons that act there: A on the highlight, and Start (the menu
 * bar) or Select (the top) on where each area menu mode isn't in would come back to.
 */
export function getNavBadges(): NavBadges {
  const badges: NavBadges = {};
  const focused = getNavFocus();
  if (focused) badges.A = focused;
  if (document.querySelector(`[${MODAL_ATTR}], ${POPUPS}`)) return badges;
  const area = getMenuArea();
  const bar = area !== "bar" && comeback("bar");
  const top = area !== "top" && comeback("top");
  if (bar && isShown(bar)) badges.START = bar;
  if (top && isShown(top)) badges.SELECT = top;
  return badges;
}
