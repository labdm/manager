import { describe, expect, it } from "vitest";
import { nextDailyResetAt, resetCountdown, resetPeriodKey } from "../src/resetCountdown";

const at = (year: number, month: number, day: number, hour: number, minute = 0): number =>
  new Date(year, month - 1, day, hour, minute, 0).getTime();

describe("reset countdown", () => {
  it("counts down to the next midnight for daily chips", () => {
    expect(resetCountdown("daily", at(2026, 11, 28, 10), 0)).toBe("reset in 14h");
    expect(resetCountdown("daily", at(2026, 11, 28, 23, 30), 0)).toBe("reset in 30m");
  });

  it("counts down to the next Monday for weekly chips", () => {
    expect(resetCountdown("weekly", at(2026, 11, 25, 10), 0)).toBe("reset in 4d");
    expect(resetCountdown("weekly", at(2026, 11, 28, 10), 0)).toBe("reset in 1d");
    expect(resetCountdown("weekly", at(2026, 11, 29, 23, 30), 0)).toBe("reset in 30m");
  });

  it("counts down to the first of the next month", () => {
    expect(resetCountdown("monthly", at(2026, 11, 28, 10), 0)).toBe("reset in 2d");
  });

  it("respects the configured reset minute", () => {
    expect(resetCountdown("daily", at(2026, 11, 28, 2), 240)).toBe("reset in 2h");
    expect(resetCountdown("daily", at(2026, 11, 28, 5), 240)).toBe("reset in 23h");
  });

  it("changes period when the reset time passes", () => {
    const before = at(2026, 11, 28, 1, 30);
    const after = at(2026, 11, 28, 2, 30);
    expect(resetPeriodKey(before, 120)).toBe(resetPeriodKey(at(2026, 11, 27, 12), 120));
    expect(resetPeriodKey(after, 120)).not.toBe(resetPeriodKey(before, 120));
    expect(nextDailyResetAt(before, 120)).toBe(at(2026, 11, 28, 2));
    expect(nextDailyResetAt(after, 120)).toBe(at(2026, 11, 29, 2));
  });

  it("has no countdown for slices that do not reset", () => {
    expect(resetCountdown("all", at(2026, 11, 28, 10), 0)).toBeNull();
    expect(resetCountdown("events", at(2026, 11, 28, 10), 0)).toBeNull();
  });
});
