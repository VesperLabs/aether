import { describe, expect, it, vi } from "vitest";
import type { HitMessage } from "@/network";
import {
  awaitShotId,
  endFlight,
  followShot,
  nameShot,
  nextShotKey,
  parkShot,
  piercesFoe,
  playShotImpacts,
} from "./shot-impact";

const hit = (type: string, to: string, shotId: string): HitMessage => ({
  type,
  from: "archer",
  to,
  shot: { id: shotId, x: 3, y: -10 },
});

describe("shot impacts", () => {
  it("sticks a parked shot the server says hit", () => {
    const shot = {};
    followShot(shot, { id: "s1", stopOn: vi.fn() });
    const settle = vi.fn();
    parkShot(shot, "wolf", settle);
    playShotImpacts([hit("hp", "wolf", "s1")]);
    expect(settle).toHaveBeenCalledWith({ victimId: "wolf", outcome: "hit", x: 3, y: -10 });
  });

  it("glances off when dodged or blocked", () => {
    for (const [type, outcome] of [
      ["miss", "dodged"],
      ["block", "blocked"],
    ]) {
      const shot = {};
      followShot(shot, { id: `s-${type}`, stopOn: vi.fn() });
      const settle = vi.fn();
      parkShot(shot, "wolf", settle);
      playShotImpacts([hit(type, "wolf", `s-${type}`)]);
      expect(settle.mock.calls[0][0].outcome).toBe(outcome);
    }
  });

  it("vanishes a parked shot the server says hit someone else", () => {
    const shot = {};
    followShot(shot, { id: "s2", stopOn: vi.fn() });
    const settle = vi.fn();
    parkShot(shot, "wolf", settle);
    playShotImpacts([hit("hp", "bear", "s2")]);
    expect(settle).toHaveBeenCalledWith(undefined);
  });

  it("stops a still-flying shot on whoever the server says it reached", () => {
    const shot = {};
    const stopOn = vi.fn();
    followShot(shot, { id: "s3", stopOn });
    playShotImpacts([hit("hp", "wolf", "s3")]);
    expect(stopOn).toHaveBeenCalledWith("wolf");
  });

  it("names the hero's own shot when the server echoes it, with its pierce", () => {
    const shot = {};
    const stopOn = vi.fn();
    followShot(shot, { stopOn });
    const key = nextShotKey();
    awaitShotId(key, shot);
    nameShot(key, "s4", 1);
    playShotImpacts([hit("hp", "wolf", "s4")]);
    /* It pierces the first foe, and stops on the next */
    expect(stopOn).not.toHaveBeenCalled();
    expect(piercesFoe(shot, "wolf")).toBe(true);
    playShotImpacts([hit("hp", "bear", "s4")]);
    expect(stopOn).toHaveBeenCalledWith("bear");
  });

  it("names each of the hero's shots by its own key, however fast they're loosed", () => {
    const first = {};
    const second = {};
    const stopFirst = vi.fn();
    const stopSecond = vi.fn();
    followShot(first, { stopOn: stopFirst });
    const firstKey = nextShotKey();
    awaitShotId(firstKey, first);
    followShot(second, { stopOn: stopSecond });
    awaitShotId(nextShotKey(), second);
    /* The first shot's echo comes back after the second was loosed */
    nameShot(firstKey, "s6");
    playShotImpacts([hit("hp", "wolf", "s6")]);
    expect(stopFirst).toHaveBeenCalledWith("wolf");
    expect(stopSecond).not.toHaveBeenCalled();
  });

  it("ignores hits for a shot whose flight is over", () => {
    const shot = {};
    const stopOn = vi.fn();
    followShot(shot, { id: "s5", stopOn });
    endFlight(shot);
    playShotImpacts([hit("hp", "wolf", "s5")]);
    expect(stopOn).not.toHaveBeenCalled();
  });
});
