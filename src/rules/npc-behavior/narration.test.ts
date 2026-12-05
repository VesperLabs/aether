import { describe, expect, it } from "vitest";
import { narrate } from "./narration";

describe("narrate", () => {
  it("shows what it's busy with as an icon alone", () => {
    expect(narrate("buy")).toBe("&coin");
    expect(narrate("equip")).toBe("&bag");
    expect(narrate("rest")).toBe("&rest");
  });
});
