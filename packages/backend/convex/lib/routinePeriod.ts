import {
  addPeriods,
  assertTimezone,
  civilDayStart,
  instantOnCivilDay,
  monthStart,
  periodsBetween,
  weekStart,
} from "./civilDates";

/** Used when a task has no stored timezone and the caller did not send one. */
export const DEFAULT_TIMEZONE = "Europe/Warsaw";

export type RoutineKind = "none" | "daily" | "weekly" | "monthly" | "interval";
export type IntervalUnit = "days" | "weeks";
export type Section = "quests" | "daily" | "weekly" | "monthly";

export type Routine = {
  kind: RoutineKind;
  every?: number;
  unit?: IntervalUnit;
  anchorOn?: number;
};

const KINDS = new Set<RoutineKind>(["none", "daily", "weekly", "monthly", "interval"]);

export function readRoutine(input: {
  routineKind?: string;
  intervalEvery?: number;
  intervalUnit?: string;
  routineAnchor?: number;
}): Routine {
  const kind = (input.routineKind ?? "none") as RoutineKind;
  if (!KINDS.has(kind)) throw new Error("Invalid routine");
  if (kind !== "interval") return { kind };
  const every = input.intervalEvery;
  const unit = input.intervalUnit;
  if (!Number.isInteger(every) || every === undefined || every < 1 || every > 366) {
    throw new Error("Invalid routine");
  }
  if (unit !== "days" && unit !== "weeks") throw new Error("Invalid routine");
  return { kind, every, unit, anchorOn: input.routineAnchor };
}

/** Quests are non-repeating. Day-based intervals sit on Daily; week-based on Weekly. */
export function sectionForRoutine(routine: Routine): Section {
  if (routine.kind === "daily") return "daily";
  if (routine.kind === "weekly") return "weekly";
  if (routine.kind === "monthly") return "monthly";
  if (routine.kind === "interval") return routine.unit === "weeks" ? "weekly" : "daily";
  return "quests";
}

export function sectionForCadence(cadence: string | undefined): Section | null {
  if (cadence === "daily") return "daily";
  if (cadence === "weekly" || cadence === "biweekly") return "weekly";
  if (cadence === "monthly") return "monthly";
  return null;
}

/** Section for a stored task. A series cadence is used only when the task itself has no routine. */
export function taskSection(
  task: { routineKind?: string; intervalUnit?: string },
  seriesCadence?: string,
): Section {
  if (task.routineKind === "daily") return "daily";
  if (task.routineKind === "weekly") return "weekly";
  if (task.routineKind === "monthly") return "monthly";
  if (task.routineKind === "interval") {
    return task.intervalUnit === "weeks" ? "weekly" : "daily";
  }
  return sectionForCadence(seriesCadence) ?? "quests";
}

function timezoneOf(timezone: string | undefined): string {
  const value = timezone?.trim() || DEFAULT_TIMEZONE;
  assertTimezone(value);
  return value;
}

function intervalDays(routine: Routine): number {
  const every = routine.every ?? 1;
  return routine.unit === "weeks" ? every * 7 : every;
}

/** Start of the period containing `now`, at the user's configured reset time. */
export function periodStartEpoch(
  routine: Routine,
  now: number,
  timezone: string,
  resetMinute = 0,
): number {
  const zone = timezoneOf(timezone);
  // Moving the clock back moves the civil boundary to the configured time.
  const moment = now - resetMinute * 60_000;
  if (routine.kind === "weekly") return weekStart(moment, zone);
  if (routine.kind === "monthly") return monthStart(moment, zone);
  if (routine.kind === "interval") {
    const anchor = civilDayStart(routine.anchorOn ?? moment, zone);
    const cursor = civilDayStart(moment, zone);
    const step = intervalDays(routine);
    const fromAnchor = periodsBetween("daily", anchor, cursor, zone);
    const index = Math.floor(fromAnchor / step);
    return addPeriods("daily", anchor, index * step, zone);
  }
  return civilDayStart(moment, zone);
}

export function periodIdFor(routine: Routine, start: number): string {
  if (routine.kind === "interval") {
    return `interval:${routine.every}:${routine.unit}:${start}`;
  }
  return `${routine.kind}:${start}`;
}

/** Null for a quest: quests do not reset. */
export function periodId(
  routine: Routine,
  now: number,
  timezone: string,
  resetMinute = 0,
): string | null {
  if (routine.kind === "none") return null;
  return periodIdFor(
    routine,
    periodStartEpoch(routine, now, timezone, resetMinute),
  );
}

export function shiftPeriod(
  routine: Routine,
  start: number,
  count: number,
  timezone: string,
): number {
  const zone = timezoneOf(timezone);
  if (routine.kind === "weekly") return addPeriods("weekly", start, count, zone);
  if (routine.kind === "monthly") return addPeriods("monthly", start, count, zone);
  if (routine.kind === "interval") {
    return addPeriods("daily", start, count * intervalDays(routine), zone);
  }
  return addPeriods("daily", start, count, zone);
}

export function streakFor(
  routine: Routine,
  periodIds: ReadonlySet<string>,
  now: number,
  timezone: string,
  resetMinute = 0,
): number {
  if (routine.kind === "none") return 0;
  const zone = timezoneOf(timezone);
  let start = periodStartEpoch(routine, now, zone, resetMinute);
  if (!periodIds.has(periodIdFor(routine, start))) {
    start = shiftPeriod(routine, start, -1, zone);
  }
  let count = 0;
  while (count < 24 && periodIds.has(periodIdFor(routine, start))) {
    count += 1;
    start = shiftPeriod(routine, start, -1, zone);
  }
  return count;
}

/**
 * Instant of `minutes` that belongs to the period starting at `start`.
 * A clock time before the reset is still the previous period, so that
 * reminder falls on the morning the period ends.
 */
function reminderInstantInPeriod(
  routine: Routine,
  start: number,
  minutes: number,
  resetMinute: number,
  zone: string,
): number {
  const day = minutes < resetMinute ? shiftPeriod(routine, start, 1, zone) : start;
  return instantOnCivilDay(day, minutes, zone);
}

/** Next future instant for a time-of-day reminder. Quests use the next civil day. */
export function nextReminderAt(
  now: number,
  timezone: string,
  routine: Routine,
  minutes: number,
  resetMinute = 0,
): number {
  const zone = timezoneOf(timezone);
  const on = (start: number) => instantOnCivilDay(start, minutes, zone);
  if (routine.kind === "none") {
    const today = civilDayStart(now, zone);
    const at = on(today);
    return at > now ? at : on(addPeriods("daily", today, 1, zone));
  }
  let start = periodStartEpoch(routine, now, zone, resetMinute);
  for (let step = 0; step < 4; step += 1) {
    const at = reminderInstantInPeriod(routine, start, minutes, resetMinute, zone);
    if (at > now) return at;
    start = shiftPeriod(routine, start, 1, zone);
  }
  return reminderInstantInPeriod(routine, start, minutes, resetMinute, zone);
}

function clockLabel(minutes: number): string {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mins = String(minutes % 60).padStart(2, "0");
  return `${hours}:${mins}`;
}

export function resetHint(
  kind: string | undefined,
  resetMinute = 0,
): string | null {
  const at = resetMinute > 0 ? ` at ${clockLabel(resetMinute)}` : "";
  if (kind === "daily") return resetMinute > 0 ? `Resets daily${at}` : "Resets at midnight";
  if (kind === "weekly") return `Resets Monday${at}`;
  if (kind === "monthly") return `Resets on the 1st${at}`;
  if (kind === "interval") return `Resets each period${at}`;
  return null;
}
