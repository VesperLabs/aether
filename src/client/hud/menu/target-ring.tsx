import { Box } from "@/ui";

/** The world's target red (`click-marker.ts`), as CSS. */
/** The world's colours (`click-marker.ts`): red for a foe, the party's blue for an ally. */
const TARGET_RED = "#e2483d";
const ALLY_BLUE = "#22d3ee";
/** How often the brackets step a pixel out and back, as the world's do, ms. */
const STEP_MS = 260;
/** Each of the bracket's art pixels, in CSS px: as thick as the world's, drawn at the camera's 2x. */
const PIXEL = 2;
/** The corner's art is 6 pixels square. */
const CORNER = 6 * PIXEL;

/* One corner, its arms going right and down from the top left, a dark rim round a red line: the
 * same pixels as the world's brackets */
const Corner = ({ flipX, flipY, color }: { flipX: boolean; flipY: boolean; color: string }) => (
  <Box
    as="svg"
    {...{ viewBox: "0 0 6 6", width: CORNER, height: CORNER, shapeRendering: "crispEdges" }}
    sx={{
      position: "absolute",
      [flipY ? "bottom" : "top"]: 0,
      [flipX ? "right" : "left"]: 0,
      transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`,
    }}
  >
    <path d="M0 0h6v3H3v3H0z" fill="rgba(0,0,0,.75)" />
    <path d="M1 1h4v1H2v3H1z" fill={color} />
  </Box>
);

/**
 * Red corner brackets snug round a small plate's portrait ring (`ringSize` px, at the plate's top
 * left) while its NPC is the selected target, stepping in and out like the ones on it in the world.
 */
export const TargetRing = ({ ringSize, isAlly }: { ringSize: number; isAlly?: boolean }) => {
  const color = isAlly ? ALLY_BLUE : TARGET_RED;
  return (
    <Box
      aria-label="Targeted"
      sx={{ position: "absolute", top: 0, left: 0, width: ringSize, height: ringSize }}
    >
      <Box
        sx={{
          position: "absolute",
          inset: `-${2 * PIXEL}px`,
          pointerEvents: "none",
          animation: `target-step ${STEP_MS * 2}ms steps(1) infinite`,
          "@keyframes target-step": {
            "0%": { inset: `-${2 * PIXEL}px` },
            "50%": { inset: `-${3 * PIXEL}px` },
          },
        }}
      >
        <Corner flipX={false} flipY={false} color={color} />
        <Corner flipX flipY={false} color={color} />
        <Corner flipX={false} flipY color={color} />
        <Corner flipX flipY color={color} />
      </Box>
    </Box>
  );
};
