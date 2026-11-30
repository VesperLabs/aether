import { describe, expect, it } from "vitest";
import { formatRestockIn } from "./restock-timer";

describe("formatRestockIn", () => {
  it("counts down to the second, hours only while there are some", () => {
    expect(formatRestockIn((1 * 3600 + 23 * 60 + 5) * 1000)).toBe("1:23:05");
    expect(formatRestockIn((23 * 60 + 5) * 1000)).toBe("23:05");
    expect(formatRestockIn(45 * 1000)).toBe("0:45");
  });
  it("never goes below zero", () => {
    expect(formatRestockIn(-5000)).toBe("0:00");
  });
});
