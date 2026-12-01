import { describe, expect, it } from "vitest";
import {
  coinsForGold,
  landingOrder,
  layoutPile,
  pileRows,
  renderPile,
  stackRows,
} from "./coin-pile";

const total = (coins: number, seed: number) =>
  layoutPile(coins, seed).reduce((sum, s) => sum + s.n, 0);

describe("stackRows", () => {
  it("adds a rim band for each coin under the top one", () => {
    expect(stackRows(1)).toHaveLength(6);
    expect(stackRows(3)).toHaveLength(10);
  });
});

describe("coinsForGold", () => {
  it("shows a few coins for a little and caps a lot", () => {
    expect(coinsForGold(1)).toBe(3);
    expect(coinsForGold(1000)).toBeGreaterThan(coinsForGold(10));
    expect(coinsForGold(1e12)).toBe(220);
    expect(coinsForGold(1000)).toBeGreaterThan(100);
    expect(coinsForGold(0)).toBe(1);
  });
});

describe("layoutPile", () => {
  it("is the same pile for the same seed", () => {
    expect(layoutPile(40, 7)).toEqual(layoutPile(40, 7));
  });

  it("never loses or adds coins", () => {
    for (const coins of [1, 2, 3, 5, 8, 20, 60, 100, 160, 220])
      for (const seed of [1, 2, 3]) expect(total(coins, seed)).toBe(coins);
  });

  it("stands the tallest stack in the middle", () => {
    const heap = layoutPile(60, 4).filter((s) => !s.loose);
    const tallest = heap.reduce((a, b) => (b.n > a.n ? b : a));
    expect(Math.abs(tallest.x)).toBeLessThanOrEqual(6);
  });
});

describe("landingOrder", () => {
  it("lands every coin once, the loose ones last", () => {
    const stacks = layoutPile(35, 9);
    const order = landingOrder(stacks);
    expect(order).toHaveLength(35);
    const firstLoose = order.findIndex((c) => stacks[c.stack].loose);
    if (firstLoose >= 0)
      expect(order.slice(firstLoose).every((c) => stacks[c.stack].loose)).toBe(true);
  });

  it("puts each coin on the one under it", () => {
    const order = landingOrder(layoutPile(50, 3));
    const height = new Map<number, number>();
    for (const { stack, layer } of order) {
      expect(layer).toBe((height.get(stack) ?? 0) + 1);
      height.set(stack, layer);
    }
  });
});

describe("renderPile", () => {
  it("never leaves a 2×2 block of outline inside the pile", () => {
    const size = 64;
    for (const seed of [11, 42, 97]) {
      const grid = renderPile(layoutPile(100, seed)).pixels;
      let doubles = 0;
      for (let y = 1; y < size - 1; y++)
        for (let x = 1; x < size - 1; x++) {
          const i = y * size + x;
          const inside = [i - 1, i + 1, i - size, i + size].every((j) => grid[j] !== ".");
          if (
            grid[i] === "a" &&
            inside &&
            grid[i + 1] === "a" &&
            grid[i + size] === "a" &&
            grid[i + size + 1] === "a"
          )
            doubles++;
        }
      expect(doubles).toBe(0);
    }
  });

  it("draws only the coins that have landed", () => {
    const stacks = layoutPile(20, 5);
    const empty = renderPile(
      stacks,
      stacks.map(() => 0),
    );
    expect(empty.pixels.every((c) => c === ".")).toBe(true);
  });
});

describe("pileRows", () => {
  it("splits every pixel into exactly one row, back to front", () => {
    const stacks = layoutPile(60, 8);
    const whole = renderPile(stacks);
    const rows = pileRows(stacks, whole);
    expect(rows.map((r) => r.baseY)).toEqual([...rows.map((r) => r.baseY)].sort((a, b) => a - b));
    whole.pixels.forEach((ch, i) => {
      const drawn = rows.filter((r) => r.pixels[i] !== ".");
      expect(drawn.length).toBe(ch === "." ? 0 : 1);
      if (drawn.length) expect(drawn[0].pixels[i]).toBe(ch);
    });
  });
});
