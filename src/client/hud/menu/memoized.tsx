import { memo, type ElementType } from "react";
import { Text } from "@/ui";

/**
 * Renders `as` with its props, but only again when `memoProps` change (compared by value), and
 * never to blank out when its player goes away: for a plate's portrait and name.
 */
export const Memoized = memo(
  (
    props: { as?: ElementType; player?: unknown; memoProps?: unknown } & Record<string, unknown>,
  ) => {
    const { as: As = Text } = props;
    return <As {...props}></As>;
  },
  (prev, next) => {
    if (prev?.player && !next?.player) return true;
    if (JSON.stringify(prev?.memoProps) === JSON.stringify(next?.memoProps)) return true;
    return false;
  },
);
