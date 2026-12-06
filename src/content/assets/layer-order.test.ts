import { describe, expect, it } from "vitest";
import { getLayerOrder } from "./layer-order";

const above = (order: string[], a: string, b: string) => order.indexOf(a) > order.indexOf(b);

describe("getLayerOrder", () => {
  it("puts the near glove over a weapon side on, so the grip shows", () => {
    expect(above(getLayerOrder("right"), "gloves", "handRight")).toBe(true);
    expect(above(getLayerOrder("left"), "gloves", "handLeft")).toBe(true);
  });

  it("hides the near glove behind a shield in either hand", () => {
    expect(above(getLayerOrder("right", { handRight: true }), "handRight", "gloves")).toBe(true);
    expect(above(getLayerOrder("left", { handLeft: true }), "handLeft", "gloves")).toBe(true);
  });

  it("leaves the glove over the near hand when only the far one holds a shield", () => {
    expect(above(getLayerOrder("right", { handLeft: true }), "gloves", "handRight")).toBe(true);
  });
});
