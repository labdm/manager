const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Chips that represent a resetting period rather than a one-off slice. */
export type CountdownChip = "daily" | "weekly" | "monthly";

function atResetMinute(day: Date, resetMinute: number): number {
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  at.setMinutes(resetMinute, 0, 0);
  return at.getTime();
}

function nextResetAt(chip: CountdownChip, now: number, resetMinute: number): number {
  const current = new Date(now);
  const today = new Date(current.getFullYear(), current.getMonth(), current.getDate());
  const tomorrow = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);

  if (chip === "daily") {
    const todayAtReset = atResetMinute(today, resetMinute);
    return todayAtReset > now ? todayAtReset : atResetMinute(tomorrow, resetMinute);
  }

  if (chip === "weekly") {
    const daysUntilMonday = (8 - current.getDay()) % 7;
    const monday = new Date(
      current.getFullYear(),
      current.getMonth(),
      current.getDate() + daysUntilMonday,
    );
    const mondayAtReset = atResetMinute(monday, resetMinute);
    return mondayAtReset > now
      ? mondayAtReset
      : atResetMinute(
          new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7),
          resetMinute,
        );
  }

  const first = new Date(current.getFullYear(), current.getMonth(), 1);
  const firstAtReset = atResetMinute(first, resetMinute);
  if (firstAtReset > now) return firstAtReset;
  return atResetMinute(
    new Date(current.getFullYear(), current.getMonth() + 1, 1),
    resetMinute,
  );
}

/** Next local instant when daily, weekly, monthly, and interval routines roll. */
export function nextDailyResetAt(now: number, resetMinute: number): number {
  return nextResetAt("daily", now, resetMinute);
}

/**
 * Identity of the reset period that contains `now`. It changes when the
 * configured reset time passes, including a reset that is not midnight.
 */
export function resetPeriodKey(now: number, resetMinute: number): string {
  const current = new Date(now);
  const todayAtReset = atResetMinute(current, resetMinute);
  const day =
    todayAtReset > now
      ? new Date(current.getFullYear(), current.getMonth(), current.getDate() - 1)
      : new Date(current.getFullYear(), current.getMonth(), current.getDate());
  return `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`;
}

export type ResetWatch = {
  period: string | null;
  resetMinute: number | null;
};

/**
 * Decide whether the open board should roll. The first known reset minute, and
 * a later change of that setting, only records a baseline. A roll happens only
 * when the wall clock crosses the reset for the minute already being watched.
 */
export function observeReset(
  watch: ResetWatch,
  now: number,
  resetMinute: number,
  resetMinuteKnown: boolean,
  slicedAt: number | null = null,
): { watch: ResetWatch; rolled: boolean } {
  if (!resetMinuteKnown) return { watch, rolled: false };
  const period = resetPeriodKey(now, resetMinute);
  if (watch.period === null) {
    // The opening slice can finish before the profile arrives. If that slice
    // was in the previous period, the board still needs another roll.
    const slicedPeriod = slicedAt == null ? period : resetPeriodKey(slicedAt, resetMinute);
    return { watch: { period, resetMinute }, rolled: slicedPeriod !== period };
  }
  if (watch.resetMinute !== resetMinute) {
    return { watch: { period, resetMinute }, rolled: false };
  }
  if (watch.period === period) return { watch, rolled: false };
  return { watch: { period, resetMinute }, rolled: true };
}

/** Compact reset countdown for the selected date chip, e.g. `reset in 4d`. */
export function resetCountdown(chip: string, now: number, resetMinute: number): string | null {
  if (chip !== "daily" && chip !== "weekly" && chip !== "monthly") return null;

  const diff = nextResetAt(chip as CountdownChip, now, resetMinute) - now;
  if (diff <= 0) return "reset in 1m";
  if (diff >= DAY) return `reset in ${Math.floor(diff / DAY)}d`;
  if (diff >= HOUR) return `reset in ${Math.floor(diff / HOUR)}h`;
  return `reset in ${Math.max(1, Math.floor(diff / MINUTE))}m`;
}
