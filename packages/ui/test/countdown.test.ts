import { describe, expect, it } from "vitest";
import { formatCountdown } from "../src/taskFacts";

const NOW = 1_700_000_000_000;

describe("formatCountdown", () => {
  it("returns null without a target, with a non-finite target, or once done", () => {
    expect(formatCountdown(null, NOW, false)).toBeNull();
    expect(formatCountdown(undefined, NOW, false)).toBeNull();
    expect(formatCountdown(Number.NaN, NOW, false)).toBeNull();
    expect(formatCountdown(NOW, NOW, true)).toBeNull();
  });

  it("formats only the single most relevant unit in days", () => {
    expect(formatCountdown(NOW + 3 * 86_400_000, NOW, false)).toEqual({
      text: "3d",
      tone: "normal",
      icon: "timer",
      fullDate: expect.any(String),
    });
    expect(formatCountdown(NOW + 86_400_000, NOW, false)?.text).toBe("1d");
  });

  it("formats only the single most relevant unit in hours when under a day", () => {
    expect(formatCountdown(NOW + 23 * 3_600_000, NOW, false)?.text).toBe("23h");
    expect(formatCountdown(NOW + 3_600_000, NOW, false)?.text).toBe("1h");
  });

  it("formats only the single most relevant unit in minutes when under an hour", () => {
    expect(formatCountdown(NOW + 58 * 60_000, NOW, false)?.text).toBe("58m");
    expect(formatCountdown(NOW + 60_000, NOW, false)?.text).toBe("1m");
  });

  it("formats seconds under a minute, floored to at least one", () => {
    expect(formatCountdown(NOW + 45_000, NOW, false)?.text).toBe("45sec");
    expect(formatCountdown(NOW + 1_000, NOW, false)?.text).toBe("1sec");
  });

  it("marks sub-day targets as soon and day-plus targets as normal", () => {
    expect(formatCountdown(NOW + 5 * 60_000, NOW, false)?.tone).toBe("soon");
    expect(formatCountdown(NOW + 3_600_000, NOW, false)?.tone).toBe("soon");
    expect(formatCountdown(NOW + 86_400_000, NOW, false)?.tone).toBe("normal");
  });

  it("reports an overdue countdown with an alert tone", () => {
    expect(formatCountdown(NOW - 2 * 86_400_000, NOW, false)).toEqual({
      text: "Overdue 2d",
      tone: "overdue",
      icon: "alert",
      fullDate: expect.any(String),
    });
    expect(formatCountdown(NOW - 30_000, NOW, false)?.text).toBe("Overdue 30sec");
  });
});
