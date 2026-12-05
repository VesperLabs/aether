import { useEffect, useState } from "react";
import { levelRangeLabel, type AreaBanner as AreaBannerData } from "@/rules/zones";
import { Box, Text } from "@/ui";
import { AREA_CHANGED_EVENT } from "@/client/scenes/area-changed";

/** How long a banner stays up, fades included. */
const SHOW_MS = 3500;
const FADE_MS = 500;

/** A crisp 1px dark outline and a drop under the letters so they read over any ground. No glow. */
const DROP = "1px 0 0 #000, -1px 0 0 #000, 0 1px 0 #000, 0 -1px 0 #000, 0 2px 0 rgba(0, 0, 0, 0.7)";
const GOLD = "#f1d58c";

/** Strongest in the middle, fading out to nothing at both ends. */
const fadeOut = (color: string) =>
  `linear-gradient(90deg, transparent, ${color} 30%, ${color} 70%, transparent)`;

/** A thin gold line with a dark border, faded at its ends, above and below the name. */
const Rule = () => (
  <Box
    sx={{
      width: "360px",
      maxWidth: "80vw",
      p: "1px 0",
      background: fadeOut("rgba(0, 0, 0, 0.35)"),
    }}
  >
    <Box sx={{ height: "1px", background: fadeOut("rgba(241, 213, 140, 0.9)") }} />
  </Box>
);

/** Names the area the hero just walked into, with the levels it's meant for, then fades away. */
export const AreaBanner = () => {
  const [shown, setShown] = useState<{ banner: AreaBannerData; key: number }>();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const onChange = (event: Event) => {
      setShown({ banner: (event as CustomEvent<AreaBannerData>).detail, key: performance.now() });
      setIsVisible(true);
    };
    window.addEventListener(AREA_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(AREA_CHANGED_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setIsVisible(false), SHOW_MS - FADE_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  if (!shown) return null;
  const { title, levels } = shown.banner;
  return (
    <Box
      key={shown.key}
      sx={{
        position: "fixed",
        top: "18%",
        left: "50%",
        transform: "translateX(-50%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        pointerEvents: "none",
        color: GOLD,
        fontFamily: "numeral",
        textShadow: DROP,
        whiteSpace: "nowrap",
        opacity: isVisible ? 1 : 0,
        transition: `opacity ${FADE_MS}ms ease-in-out`,
        "@keyframes areaBannerIn": { from: { opacity: 0 }, to: { opacity: 1 } },
        animation: `areaBannerIn ${FADE_MS}ms ease-in-out`,
      }}
    >
      <Rule />
      <Box
        sx={{
          width: "360px",
          maxWidth: "80vw",
          py: "10px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "6px",
          background: fadeOut("rgba(0, 0, 0, 0.65)"),
        }}
      >
        <Text
          sx={{
            fontSize: "24px",
            lineHeight: 1,
            fontVariant: "small-caps",
            letterSpacing: "0.12em",
            /* Letter spacing trails the last letter too; pad the left to keep it centered */
            pl: "0.12em",
          }}
        >
          {title}
        </Text>
        {levels && (
          <Text
            sx={{
              fontSize: "13px",
              lineHeight: 1,
              letterSpacing: "0.2em",
              pl: "0.2em",
              color: "#e8e0cc",
            }}
          >
            {levelRangeLabel(levels)} Zone
          </Text>
        )}
      </Box>
      <Rule />
    </Box>
  );
};
