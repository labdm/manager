/**
 * A task is a checkable action. A visit, lesson, meeting, or appointment is a
 * calendar event. A clock time does not decide: dishes at 19:00 stay a task.
 */

export const CALENDAR_KINDS = ["visit", "lesson", "meeting", "appointment"] as const;

export type CalendarKind = (typeof CALENDAR_KINDS)[number];

export function isCalendarKind(value: string | null | undefined): value is CalendarKind {
  return (
    value === "visit" ||
    value === "lesson" ||
    value === "meeting" ||
    value === "appointment"
  );
}

export function calendarTaskRefusal(kind: CalendarKind): string {
  const article = kind === "appointment" ? "An" : "A";
  return `${article} ${kind} belongs on the calendar, not in tasks.`;
}

export const CALENDAR_TASK_REFUSALS: readonly string[] = CALENDAR_KINDS.map(
  (kind) => calendarTaskRefusal(kind),
);

const ACTION_LEAD =
  /^(?:please\s+)?(?:re-schedule|reschedule|follow up|pick up|drop off|sign up|set up|signup|setup|schedule|book|cancel|confirm|prepare|prep|plan|practice|review|write|send|pay|register|arrange|pack|remind|buy|get|call|email|text|message|finish|complete|do|make|draft|outline|print|file|submit|ask|check|water|clean|wash|fold|walk|feed|cook|take|put|empty|load|unload|vacuum|mop|wipe|tidy|organise|organize|sort|reply|read|watch|listen|study|revise|rsvp|bring|pick|drop)\b/;

/** A title that ends on the work product is a task or a note, not the occasion. */
const TASK_TAIL =
  /\b(?:notes|recap|summary|agenda|homework|invoice|receipt|planning|plan|project)$/;

const KIND_RULES: ReadonlyArray<{ kind: CalendarKind; pattern: RegExp }> = [
  {
    kind: "appointment",
    pattern: /\b(?:appointments?|appts?|check-?ups?|consultations?)\b/g,
  },
  {
    kind: "lesson",
    pattern: /\b(?:lessons?|(?<!world )(?<!first )class(?:es)?)\b/g,
  },
  {
    kind: "meeting",
    pattern: /\b(?:meetings?|sessions?|conferences?|rehearsals?|interviews?)\b/g,
  },
  { kind: "visit", pattern: /\b(?:visits?|visiting)\b/g },
];

function normalizeCalendarTitle(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[!.?,;:]+$/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?$/, "")
    .trim();
}

/**
 * The kind of calendar event a title names, or null when it is a checkable
 * action. "Interview the …" stays an action. A later "job interview" does not.
 */
export function calendarKindFromTitle(title: string): CalendarKind | null {
  const text = normalizeCalendarTitle(title);
  if (!text) return null;
  if (TASK_TAIL.test(text)) return null;
  if (ACTION_LEAD.test(text)) return null;
  if (/^interview\s+the\b/.test(text)) return null;

  let best: { index: number; kind: CalendarKind } | null = null;
  for (const rule of KIND_RULES) {
    rule.pattern.lastIndex = 0;
    for (const match of text.matchAll(rule.pattern)) {
      const index = match.index ?? 0;
      if (!best || index >= best.index) best = { index, kind: rule.kind };
    }
  }
  return best?.kind ?? null;
}

/** An explicit form kind wins. Otherwise the title is the kind. */
export function resolveCalendarKind(input: {
  title: string;
  itemKind?: string | null;
}): CalendarKind | null {
  if (isCalendarKind(input.itemKind)) return input.itemKind;
  return calendarKindFromTitle(input.title);
}

export function assertCheckableTaskTitle(title: string): void {
  const kind = calendarKindFromTitle(title);
  if (kind) throw new Error(calendarTaskRefusal(kind));
}
