import { Box, Flex } from "@/ui/kit";
import { FORM_ROW_HEIGHT } from "./remember-row";

export type Gender = "male" | "female";

/* Drawn as lines rather than typed as ♂ and ♀, which most fonts lack: the fallback font's baseline
 * dropped them to the bottom of the button. A ring, and an arrow up-right or a cross below. */
const OPTIONS: { gender: Gender; ring: { cx: number; cy: number }; r: number; mark: string }[] = [
  { gender: "male", ring: { cx: 5, cy: 7 }, r: 3.25, mark: "M7.5 4.5 11 1M7.5 1H11V4.5" },
  { gender: "female", ring: { cx: 6, cy: 3.75 }, r: 3, mark: "M6 6.75V11.25M3.25 9.25H8.75" },
];

/** How big the symbol shows, px. */
const SYMBOL_SIZE = 12;

/** A small two-way pick, compact enough to sit beside an input. */
const GenderSwitch = ({
  gender,
  setGender,
}: {
  gender: Gender;
  setGender: (gender: Gender) => void;
}) => (
  <Flex role="radiogroup" aria-label="Gender" sx={{ flexShrink: 0, gap: 1 }}>
    {OPTIONS.map((option) => {
      const isSelected = option.gender === gender;
      return (
        <Box
          as="button"
          key={option.gender}
          {...{ type: "button" }}
          role="radio"
          tabIndex={-1}
          aria-checked={isSelected}
          aria-label={option.gender}
          onClick={() => setGender(option.gender)}
          sx={{
            width: 22,
            alignSelf: "stretch",
            p: 0,
            border: "none",
            borderRadius: 4,
            cursor: "pointer",
            color: "inherit",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            bg: isSelected ? "shadow.20" : "transparent",
            opacity: isSelected ? 1 : 0.4,
            "&:hover": { opacity: isSelected ? 1 : 0.7 },
          }}
        >
          <svg
            viewBox="0 0 12 12"
            width={SYMBOL_SIZE}
            height={SYMBOL_SIZE}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ display: "block" }}
          >
            <circle {...option.ring} r={option.r} />
            <path d={option.mark} />
          </svg>
        </Box>
      );
    })}
  </Flex>
);

/**
 * The gender pick where Login has "Remember me", for the tabs that don't remember you: the same
 * height, so every tab lines up, and on the right, where that switch is.
 */
export const GenderRow = (props: { gender: Gender; setGender: (gender: Gender) => void }) => (
  <Flex sx={{ height: FORM_ROW_HEIGHT, justifyContent: "flex-end" }}>
    <GenderSwitch {...props} />
  </Flex>
);
