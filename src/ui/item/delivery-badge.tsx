import type { ReactNode } from "react";
import type { SpellDefinition } from "@/content";
import { Box } from "@/ui/kit";

export type DeliveryType = SpellDefinition["delivery"]["type"];

/** How a spell reaches its victims, as one letter and a word to hover. */
const DELIVERY_MARKS: Record<DeliveryType, { letter: string; name: string }> = {
  projectile: { letter: "P", name: "projectile" },
  burst: { letter: "B", name: "burst" },
  swing: { letter: "S", name: "swing" },
  dash: { letter: "D", name: "dash" },
  aura: { letter: "A", name: "aura" },
  channel: { letter: "C", name: "channel" },
};

/**
 * Art with its spell's delivery as a letter tucked in the bottom corner. A spell's own icon wears
 * it, and so can the icon of a mod that only fits some deliveries.
 */
export const DeliveryBadge = ({
  type,
  children,
}: {
  type: DeliveryType | undefined;
  children: ReactNode;
}) => {
  if (!type) return <>{children}</>;
  const { letter, name } = DELIVERY_MARKS[type];
  return (
    <Box sx={{ position: "relative", flexShrink: 0, lineHeight: 0 }}>
      {children}
      <Box
        title={name}
        aria-label={name}
        sx={{
          position: "absolute",
          right: "-2px",
          bottom: "-2px",
          color: "white",
          fontSize: "8px",
          lineHeight: "8px",
          /* Hard pixel shadow only, so it reads over any art */
          textShadow: "1px 1px 0 #000",
        }}
      >
        {letter}
      </Box>
    </Box>
  );
};
