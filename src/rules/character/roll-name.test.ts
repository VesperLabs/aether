import { describe, expect, it } from "vitest";
import { ADVENTURER_NAMES } from "@/content";
import { rollName } from "./roll-name";

describe("rollName", () => {
  it("picks from the list for the gender", () => {
    expect(ADVENTURER_NAMES.female).toContain(rollName("female", () => 0.5));
    expect(ADVENTURER_NAMES.male).toContain(rollName("male", () => 0.99));
  });
});
