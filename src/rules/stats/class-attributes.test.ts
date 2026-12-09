import { describe, expect, it } from "vitest";
import { classAttributes } from "./class-attributes";

describe("classAttributes", () => {
  it("lets fighters' intelligence lag behind their level", () => {
    expect(classAttributes(20, "warrior").intelligence).toBe(13);
    expect(classAttributes(20, "rogue").intelligence).toBe(15);
    expect(classAttributes(20, "warrior").vitality).toBe(21);
  });

  it("keeps casters' attributes at their level", () => {
    expect(classAttributes(20, "mage").vitality).toBe(21);
    expect(classAttributes(20, "cleric").strength).toBe(21);
  });
});
