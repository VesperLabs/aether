import { describe, expect, it } from "vitest";
import { createCalendar } from "./rules";
import { DAY_LENGTH_MS, dayAt, hourAfter, hourAt, msUntilNextDay, setHour } from "./time-of-day";

describe("time of day", () => {
  it("runs from midnight through the day and round again", () => {
    const calendar = createCalendar();
    expect(hourAt(0, calendar)).toBe(0);
    expect(hourAt(DAY_LENGTH_MS / 2, calendar)).toBe(12);
    expect(hourAt(DAY_LENGTH_MS * 3 + DAY_LENGTH_MS / 4, calendar)).toBe(6);
  });

  it("sets the hour now and carries on from it", () => {
    const calendar = createCalendar();
    const now = 987_654_321;
    setHour(calendar, now, 21);
    expect(hourAt(now, calendar)).toBeCloseTo(21);
    expect(hourAt(now + DAY_LENGTH_MS / 8, calendar)).toBeCloseTo(0);
  });

  it("moves an hour on by elapsed time, past midnight", () => {
    expect(hourAfter(23, DAY_LENGTH_MS / 12)).toBeCloseTo(1);
  });
});

describe("msUntilNextDay", () => {
  it("counts down to the moment the next day starts", () => {
    const calendar = createCalendar();
    expect(msUntilNextDay(0, calendar)).toBe(DAY_LENGTH_MS);
    const now = DAY_LENGTH_MS * 3 + 1000;
    const left = msUntilNextDay(now, calendar);
    expect(left).toBe(DAY_LENGTH_MS - 1000);
    expect(dayAt(now + left, calendar)).toBe(dayAt(now, calendar) + 1);
  });
});
