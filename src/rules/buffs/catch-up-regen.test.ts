import { describe, expect, it } from "vitest";
import { catchUpRegen } from "./regen";

const hurt = { hp: 10, maxHp: 100, mp: 0, maxMp: 50, regenHp: 2, regenMp: 1 };

describe("catchUpRegen", () => {
  it("heals nothing for less than a tick", () => {
    /* No 5s rest tick yet; mp's four 1s ticks of 1% of 50: two whole mp */
    expect(catchUpRegen(hurt, 4000)).toEqual({ hp: 10, mp: 2 });
  });

  it("heals the resting ticks it missed", () => {
    /* Two 5s ticks of 2% of 100 */
    expect(catchUpRegen(hurt, 10_000).hp).toBe(14);
  });

  it("never heals past max", () => {
    expect(catchUpRegen(hurt, 10 * 60_000)).toEqual({ hp: 100, mp: 50 });
  });
});
