import { describe, expect, it } from "vitest";
import { DEFAULT_WHISKERS } from "@/content";
import { APPEARANCE_OPTIONS, rollAppearance } from "./appearance";

describe("rollAppearance", () => {
  it("picks every part from what the profile screen offers, brows on everyone, beards only on men", () => {
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 50; i++) {
      const look = rollAppearance(rng);
      expect(APPEARANCE_OPTIONS.gender).toContain(look.gender);
      expect(APPEARANCE_OPTIONS.tint).toContain(look.tint);
      expect(APPEARANCE_OPTIONS.hairTexture).toContain(look.hair?.texture);
      expect(APPEARANCE_OPTIONS.faceTexture).toContain(look.face?.texture);
      expect(look.whiskers?.texture).not.toBe("whiskers-0");
      if (look.gender === "female") expect(look.whiskers?.texture).toBe(DEFAULT_WHISKERS);
    }
  });
});
