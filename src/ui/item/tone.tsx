import { createContext, useContext, type ReactNode } from "react";
import type { ThemeUIStyleObject } from "theme-ui";

/**
 * A section of a tooltip drawn in one color: a set's bonus, green while worn and the disabled grey
 * while not. Every row inside takes that one color, its secondary text (levels, "(hit)", a buff's
 * details) too, instead of the usual greys: size, weight and branches set them apart, not shade.
 */
const ToneContext = createContext<string | undefined>(undefined);

export const Tone = ({ color, children }: { color: string; children: ReactNode }) => (
  <ToneContext.Provider value={color}>{children}</ToneContext.Provider>
);

/** The section's color, if it has one. */
export const useTone = () => useContext(ToneContext);

/** Secondary text's style: the section's color, or the usual grey outside one. */
export function useSubTone(): ThemeUIStyleObject {
  return { color: useTone() ?? "gray.400" };
}
