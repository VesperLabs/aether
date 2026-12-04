import { describe, expect, it } from "vitest";
import { getNpcTemper } from ".";

describe("temper", () => {
  it("names how an actor treats you from its behaviors", () => {
    expect(getNpcTemper({ behaviors: { fight: { starts: "onSight" } } })).toBe("hostile");
    expect(getNpcTemper({ behaviors: {} })).toBe("fightsBack");
    expect(getNpcTemper({ behaviors: { fight: false, skittish: {} } })).toBe("skittish");
    expect(getNpcTemper({ behaviors: { fight: false } })).toBe("harmless");
  });
});
