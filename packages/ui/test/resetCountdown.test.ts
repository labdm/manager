import { describe, expect, it } from "vitest";
import { nextDailyResetAt, observeReset, resetCountdown, resetPeriodKey } from "../src/resetCountdown";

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

  it("does not roll when the saved reset minute arrives or the clock was stale", () => {
    const unknown = observeReset({ period: null, resetMinute: null }, at(2026, 11, 28, 1, 30), 0, false);
    expect(unknown.rolled).toBe(false);
    expect(unknown.watch.period).toBeNull();

    const defaultMinute = observeReset(unknown.watch, at(2026, 11, 28, 1, 30), 0, true);
    expect(defaultMinute.rolled).toBe(false);
    const arrived = observeReset(defaultMinute.watch, at(2026, 11, 28, 1, 30), 120, true);
    expect(arrived.rolled).toBe(false);
    const baseline = arrived;

    const afterReset = at(2026, 11, 28, 2, 10);
    const signedInLate = observeReset({ period: null, resetMinute: null }, afterReset, 120, true);
    expect(signedInLate.rolled).toBe(false);
    const laterTick = observeReset(signedInLate.watch, at(2026, 11, 28, 2, 40), 120, true);
    expect(laterTick.rolled).toBe(false);

    const crossed = observeReset(baseline.watch, afterReset, 120, true);
    expect(crossed.rolled).toBe(true);
  });

  it("rolls when the profile arrives after a reset the opening slice missed", () => {
    const slicedAt = at(2026, 11, 28, 1, 50);
    const profileAt = at(2026, 11, 28, 2, 10);
    const missed = observeReset(
      { period: null, resetMinute: null },
      profileAt,
      120,
      true,
      slicedAt,
    );
    expect(missed.rolled).toBe(true);

    const samePeriod = observeReset(
      { period: null, resetMinute: null },
      at(2026, 11, 28, 1, 55),
      120,
      true,
      slicedAt,
    );
    expect(samePeriod.rolled).toBe(false);
  });

  it("has no countdown for slices that do not reset", () => {
    expect(resetCountdown("all", at(2026, 11, 28, 10), 0)).toBeNull();
    expect(resetCountdown("events", at(2026, 11, 28, 10), 0)).toBeNull();
  });
});
