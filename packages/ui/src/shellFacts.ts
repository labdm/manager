import type { Id } from "@manager/backend/convex/_generated/dataModel";
import type { AchievementCounts, AlertItem, BoardSlice, BoardTask, QuestItem, QuestionItem } from "./homeTypes";
import { ZERO_ACHIEVEMENTS } from "./homeApi";
import type { Chip, FeedRow, GroupItem, InviteItem, ActivityValue, CategoryRecord, TaskFormDraft } from "./shellTypes";
import {
  civilDayToTimestamp,
  dateTimeLocalToTimestamp,
  formatCountdown,
  formatShortDay,
  isOverdue,
  isTaskNew,
  mapDraftToCreatePayload,
  mapDraftToUpdatePayload,
  timeStrToMinutes,
} from "./taskFacts";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * A calendar event needs a span. An explicit start and end win. A start alone
 * lasts an hour. A planned day with no clock is that civil day. Otherwise the
 * span is today.
 */
export function eventSpanFromDraft(
  draft: Pick<TaskFormDraft, "startsAt" | "endsAt" | "remindAt" | "plannedDay">,
  now = Date.now(),
): { startsAt: number; endsAt: number } {
  const start = dateTimeLocalToTimestamp(draft.startsAt);
  const end = dateTimeLocalToTimestamp(draft.endsAt);
  if (start != null && end != null) return { startsAt: start, endsAt: end };
  if (start != null) return { startsAt: start, endsAt: start + HOUR_MS };
  const remind = dateTimeLocalToTimestamp(draft.remindAt);
  if (remind != null) return { startsAt: remind, endsAt: remind + HOUR_MS };
  const day = civilDayToTimestamp(draft.plannedDay);
  if (day != null) return { startsAt: day, endsAt: day + DAY_MS };
  const today = new Date(now);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return { startsAt: startOfToday, endsAt: startOfToday + DAY_MS };
}

export function resolvedTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Only the palette tokens the shell draws. Unknown tokens fall back to gray. */
export const COLOR_CLASSES: Record<string, string> = {
  gray: "bg-gray-100 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300",
  red: "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300",
  orange: "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  yellow: "bg-yellow-100 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300",
  lime: "bg-lime-100 text-lime-700 dark:bg-lime-500/20 dark:text-lime-300",
  green: "bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300",
  emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  teal: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300",
  cyan: "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300",
  sky: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  blue: "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
  indigo: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  purple: "bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300",
  fuchsia: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/20 dark:text-fuchsia-300",
  pink: "bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
};

export const COLOR_OPTIONS = Object.keys(COLOR_CLASSES).map((id) => ({
  id,
  label: id.charAt(0).toUpperCase() + id.slice(1),
}));

/** categories:list returns Convex docs (`_id`). The form options need `id`. */
export function categoryRecord(row: CategoryRecord & { _id?: string }): CategoryRecord {
  return {
    id: String(row.id || row._id || ""),
    name: row.name,
    title: row.title,
    icon: row.icon ?? null,
    color: row.color ?? null,
    groupId: row.groupId ?? null,
  };
}

export function colorClass(token: string | null | undefined): string {
  return COLOR_CLASSES[token ?? ""] ?? COLOR_CLASSES.gray;
}

export function dueTextFor(task: BoardTask): string | null {
  const deadline = task.deadlineAt;
  const overdue = task.overdue ?? isOverdue(task.deadlineAt, task.done);
  const shortDate = (ts: number | null | undefined): string | null =>
    ts == null || !Number.isFinite(ts) ? null : formatShortDay(ts);
  const when = deadline != null ? shortDate(deadline) : shortDate(task.plannedOn ?? task.dueAt);
  if (when == null) return null;
  if (deadline == null) return when;
  return overdue ? `Overdue ${when}` : when;
}

function recordIsNew(record: {
  origin?: string | null;
  seenAt?: number | null;
}): boolean {
  return record.origin !== "self" && record.seenAt == null;
}

export function taskToRow(task: BoardTask, locallySeen: ReadonlySet<string>, now: number = Date.now(), defaultGroupId?: string | null): FeedRow {
  const isNew = !locallySeen.has(String(task.id)) && isTaskNew(task);
  const waiting = Boolean(task.waiting);
  const streak = task.streak && task.streak > 1 ? `${task.streak} in a row` : null;
  // A planned day is an organizational label, not a deadline. Rows never show it.
  const plannedLabel = null;
  const countdown = formatCountdown(task.deadlineAt, now, task.done);
  const countdownPayload = countdown
    ? { text: countdown.text, tone: countdown.tone, fullDate: countdown.fullDate ?? undefined }
    : null;
  return {
    id: `task:${task.id}`,
    type: "task",
    title: task.title,
    body: waiting && task.waitingReason ? task.waitingReason : task.notes,
    isNew,
    categoryId: task.categoryId,
    categoryIcon: task.categoryIcon,
    categoryColor: task.categoryColor,
    groupId: task.groupId,
    progress:
      task.progression?.current != null && task.progression?.target != null
        ? `${task.progression.current} / ${task.progression.target}`
        : null,
    action: waiting ? "Unblock" : task.done ? null : "Done",
    groupMark: Boolean(task.groupId) && String(task.groupId) !== String(defaultGroupId ?? ""),
    dueText: task.deadlineAt != null ? dueTextFor(task) : null,
    plannedLabel,
    countdown: countdownPayload,
    resourceDelta:
      task.resourceDelta != null
        ? formatDelta(task.resourceDelta)
        : task.resourceEffect?.delta != null
          ? formatDelta(task.resourceEffect.delta)
          : null,
    questMark: Boolean(task.questMark),
    taskId: task.id,
    done: task.done,
    waiting,
    waitingReason: task.waitingReason,
    routineKind: task.routineKind,
    hint: streak,
  };
}

/** Task-only board slice to feed rows, with an optional clock for deterministic countdowns. */
export function boardToRows(
  tasks: ReadonlyArray<BoardTask>,
  locallySeen: ReadonlySet<string> = new Set<string>(),
  now: number = Date.now(),
  defaultGroupId?: string | null,
): FeedRow[] {
  return tasks.map((task) => taskToRow(task, locallySeen, now, defaultGroupId));
}

function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

export function alertToRow(alert: AlertItem, defaultGroupId?: string | null): FeedRow {
  return {
    id: `message:${alert.id}`,
    type: "message",
    title: alert.title,
    body: alert.body,
    isNew: recordIsNew(alert),
    // Opening a message marks it read; a separate action would be redundant.
    action: null,
    categoryId: alert.categoryId,
    categoryIcon: alert.categoryIcon,
    categoryColor: alert.categoryColor,
    groupMark: Boolean(alert.groupId) && String(alert.groupId) !== String(defaultGroupId ?? ""),
    alertId: alert.id,
    url:
      alert.source?.startsWith("invite:") || alert.source === "invite"
        ? "/?view=groups"
        : undefined,
    origin: alert.origin ?? alert.authorOrigin ?? null,
  };
}

export function questionToRow(question: QuestionItem): FeedRow {
  return {
    id: `question:${question.id}`,
    type: "question",
    title: question.prompt,
    body: question.options.map((option) => option.label).join(" · "),
    isNew: recordIsNew(question),
    action: "Answer",
    groupMark: Boolean(question.groupId),
    questMark: true,
    questionId: question.id,
    options: question.options,
  };
}

/** Invites the viewer can answer: pending and not for a group they are already in. */
export function answerableInvites(
  invites: ReadonlyArray<InviteItem>,
  groups: ReadonlyArray<GroupItem>,
): InviteItem[] {
  const joined = new Set(groups.map((group) => group.id));
  return invites.filter(
    (invite) =>
      (!invite.status || invite.status === "pending") && !joined.has(invite.groupId),
  );
}

export function inviteToRow(invite: InviteItem, groups: GroupItem[]): FeedRow {
  const groupName = invite.groupName ?? groups.find((group) => group.id === invite.groupId)?.name;
  return {
    id: `invite:${invite.id}`,
    type: "invite",
    title: invite.email ? `Invite ${invite.email}` : "Group invite",
    body: groupName ? `To ${groupName}` : null,
    isNew: recordIsNew(invite),
    action: "Accept",
    groupMark: true,
    inviteId: invite.id,
  };
}

export function progressionToRow(progression: {
  id: string;
  title: string;
  current: number;
  target: number;
  unit?: string | null;
  icon?: string | null;
  color?: string | null;
  questMark?: boolean;
}): FeedRow {
  return {
    id: `progression:${progression.id}`,
    type: "progression",
    title: progression.title,
    isNew: false,
    categoryIcon: progression.icon,
    categoryColor: progression.color,
    progress: `${progression.current} / ${progression.target}${progression.unit ? ` ${progression.unit}` : ""}`,
    action: "Log",
    groupMark: false,
    questMark: Boolean(progression.questMark),
    progressionId: progression.id,
  };
}

export function questToRow(quest: QuestItem): FeedRow {
  const stepTitles = quest.steps.map((step) => step.title).filter(Boolean);
  return {
    id: `quest:${quest.id}`,
    type: "quest",
    title: quest.title,
    body: stepTitles.length ? stepTitles.join(" · ") : quest.waiting ? "Waiting" : quest.status,
    action: "Add step",
    questMark: true,
    questId: quest.id,
    steps: quest.steps.map((step) => ({ id: step.id, title: step.title, done: step.done })),
  };
}

/** Activity rows follow the Tasks-page setting. Your own tasks always stay. */
export function activityVisible(row: FeedRow, activity: ActivityValue): boolean {
  if (row.type !== "message") return true;
  if (activity === "none") return false;
  if (activity === "all") return true;
  return row.origin !== "self";
}

export function chipTab(chip: Chip): "tasks" | "daily" | "weekly" | "monthly" | "events" {
  return chip === "all" ? "tasks" : chip;
}

export function chipBadge(
  board: BoardSlice | null,
  chip: Chip,
  rows: FeedRow[]
): number {
  const fromBoard = board?.unseen?.[chip === "events" ? "events" : chip === "all" ? "all" : chip];
  if (typeof fromBoard === "number") return fromBoard;
  return rows.filter((row) => row.isNew).length;
}

export function achievementCounts(board: BoardSlice | null): AchievementCounts {
  const counts = { ...ZERO_ACHIEVEMENTS };
  const payload = board?.achievements;
  if (!payload) return counts;
  for (const key of Object.keys(counts) as Array<keyof AchievementCounts>) {
    const value = payload[key];
    if (typeof value === "number" && Number.isFinite(value)) counts[key] = value;
  }
  return counts;
}

export function taskPayloadFromForm(draft: TaskFormDraft, timezone?: string) {
  const base = mapDraftToCreatePayload({
    title: draft.title,
    notes: draft.notes,
    plannedDay: draft.plannedDay,
    remindAt: draft.remindAt,
  });
  const remindMinutes = timeStrToMinutes(draft.remindTime);
  return {
    ...base,
    timezone,
    ...(draft.groupId ? { groupId: draft.groupId } : {}),
    ...(draft.categoryId ? { categoryId: draft.categoryId } : {}),
    routineKind: draft.routine,
    ...(draft.routine === "interval"
      ? { intervalEvery: draft.every, intervalUnit: draft.everyUnit }
      : {}),
    ...(draft.waiting
      ? { waiting: true, waitingReason: draft.waitingReason.trim() }
      : {}),
    ...(remindMinutes != null ? { remindMinutes } : {}),
  };
}

/** Same draft contract as create, but keeps the task's id and clears omitted dates. */
export function taskUpdatePayloadFromForm(id: string, draft: TaskFormDraft) {
  const base = mapDraftToUpdatePayload(id as Id<"tasks">, {
    title: draft.title,
    notes: draft.notes,
    plannedDay: draft.plannedDay,
    location: draft.location,
    deadline: draft.deadline,
    remindAt: draft.remindAt,
    priority: draft.priority,
  });
  const remindMinutes = timeStrToMinutes(draft.remindTime);
  return {
    ...base,
    ...(draft.groupId ? { groupId: draft.groupId } : {}),
    categoryId: draft.categoryId ?? null,
    routineKind: draft.routine,
    ...(draft.routine === "interval"
      ? { intervalEvery: draft.every, intervalUnit: draft.everyUnit }
      : {}),
    ...(draft.waiting
      ? { waiting: true, waitingReason: draft.waitingReason.trim() }
      : {}),
    ...(remindMinutes != null ? { remindMinutes } : {}),
  };
}

