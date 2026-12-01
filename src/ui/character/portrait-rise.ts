import type { ThemeUIStyleObject } from "theme-ui";

/** A portrait stepping up into view once its sprite is drawn; replays when remounted. */
export const PORTRAIT_RISE: ThemeUIStyleObject = {
  animation: "portrait-rise .35s ease-out both",
  "@keyframes portrait-rise": {
    from: { opacity: 0, transform: "translateY(12px)" },
  },
};
