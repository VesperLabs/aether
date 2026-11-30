import type { ReactNode } from "react";
import { Divider, PAPER } from "./paper";

/** A part of the stats under a divider like a keeper card's, its rows flush with the rest. */
export const Section = ({
  title,
  note,
  color = PAPER.muted,
  children,
}: {
  title: string;
  note?: string;
  color?: string;
  children: ReactNode;
}) => (
  <>
    <Divider label={note ? `${title} · ${note}` : title} color={color} spacing={2} />
    {children}
  </>
);
