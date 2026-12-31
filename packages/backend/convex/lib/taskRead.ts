import type { DatabaseReader, DatabaseWriter } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import {
  type ResourceEffect,
} from "./resourceService";
import {
  assertCanWriteGroup,
  readableDocs,
  readableGroupIds,
} from "./groupService";
import {
  DEFAULT_TIMEZONE,
  periodId,
  readRoutine,
  resetHint,
  sectionForRoutine,
  streakFor,
  taskSection,
  type Routine,
  type Section,
} from "./routinePeriod";
import {
  isSeedPriority,
  normalizePresentation,
} from "./taskFields";
import { resetMinuteFor } from "./userSettings";

export type TaskView = {
  id: Id<"tasks">;
  title: string;
  done: boolean;
  dueAt: number | null;
  ownerId: Id<"users">;
  groupId: Id<"spaces">;
  categoryId?: Id<"categories">;
  deletedAt?: number;
  completedAt?: number;
  notes?: string;
  plannedOn?: number;
  plannedTime?: number;
  location?: string;
  deadlineAt?: number;
  remindAt?: number;
  priority: string;
  priorityRank: number;
  overduePolicy: string;
  outcome?: string;
  seenAt?: number;
  origin: string;
  effectiveRank: number;
  overdue: boolean;
  recurrenceId?: Id<"recurrences">;
  periodStart?: number;
  presentationHint?: string;
  presentation: "check" | "row" | "card";
  resourceEffect: ResourceEffect | null;
  open?: boolean;
  escalatedAt?: number;
  routineKind: Routine["kind"];
  intervalEvery?: number;
  intervalUnit?: Routine["unit"];
  routineTimezone?: string;
  waiting: boolean;
  waitingReason?: string;
  remindMinutes?: number;
  section: Section;
  streak: number;
  periodId?: string;
  resetHint: string | null;
};

export function taskView(
  task: Doc<"tasks">,
  now = Date.now(),
  resetMinute = 0,
): TaskView {
  const isOverdue =
    task.deadlineAt !== undefined &&
    task.deadlineAt < now &&
    !task.done &&
    task.deletedAt === undefined;

  const priority = task.priority ?? "normal";
  const priorityRank = task.priorityRank ?? 10;
  const overduePolicy = task.overduePolicy ?? "none";
  const origin = task.origin ?? "self";
  const routine = readRoutine(task);

  // The cron may already have persisted the bump. Never add it twice.
  const effectiveRank =
    isOverdue &&
    isSeedPriority(priority) &&
    overduePolicy === "escalate" &&
    task.escalatedAt === undefined
      ? Math.min(priorityRank + 10, 30)
      : priorityRank;

  return {
    id: task._id,
    title: task.title,
    done: task.done,
    dueAt: task.dueAt ?? null,
    ownerId: task.ownerId,
    groupId: task.groupId,
    ...(task.categoryId ? { categoryId: task.categoryId } : {}),
    deletedAt: task.deletedAt,
    completedAt: task.completedAt,
    notes: task.notes,
    plannedOn: task.plannedOn,
    plannedTime: task.plannedTime,
    location: task.location,
    deadlineAt: task.deadlineAt,
    remindAt: task.remindAt,
    priority,
    priorityRank,
    overduePolicy,
    outcome: task.outcome,
    seenAt: task.seenAt,
    origin,
    effectiveRank,
    overdue: isOverdue,
    recurrenceId: task.recurrenceId,
    periodStart: task.periodStart,
    presentationHint: task.presentationHint,
    presentation: normalizePresentation(task.presentation) ?? "check",
    resourceEffect: task.resourceEffect ?? null,
    open: task.open,
    escalatedAt: task.escalatedAt,
    routineKind: routine.kind,
    intervalEvery: routine.every,
    intervalUnit: routine.unit,
    routineTimezone: task.routineTimezone,
    waiting: task.waiting === true,
    waitingReason: task.waitingReason,
    remindMinutes: task.remindMinutes,
    section: sectionForRoutine(routine),
    streak: 0,
    resetHint: resetHint(routine.kind, resetMinute),
  };
}

export async function completionMap(
  db: DatabaseReader,
  ownerId: Id<"users">,
): Promise<Map<string, Set<string>>> {
  const rows = await db
    .query("taskCompletions")
    .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
    .collect();
  const map = new Map<string, Set<string>>();
  for (const row of rows) {
    const key = String(row.taskId);
    const set = map.get(key) ?? new Set<string>();
    set.add(row.periodId);
    map.set(key, set);
  }
  return map;
}

export function presentTask(
  task: Doc<"tasks">,
  periods: ReadonlySet<string>,
  now: number,
  resetMinute = 0,
): TaskView {
  const view = taskView(task, now, resetMinute);
  const routine = readRoutine(task);
  if (routine.kind === "none") return view;
  const zone = task.routineTimezone || DEFAULT_TIMEZONE;
  const current = periodId(routine, now, zone, resetMinute) ?? undefined;
  const done = current !== undefined && periods.has(current);
  return {
    ...view,
    done,
    overdue:
      task.deadlineAt !== undefined &&
      task.deadlineAt < now &&
      !done &&
      task.deletedAt === undefined,
    periodId: current,
    streak: streakFor(routine, periods, now, zone, resetMinute),
  };
}

export async function periodsForTask(
  db: DatabaseReader,
  task: Doc<"tasks">,
): Promise<Set<string>> {
  const rows = await db
    .query("taskCompletions")
    .withIndex("by_task_period", (q) => q.eq("taskId", task._id))
    .collect();
  return new Set(rows.map((row) => row.periodId));
}

/** Writes the stored done flag to match the current period so other readers are not stuck. */
export async function syncRoutineDoneFlags(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  now = Date.now(),
): Promise<void> {
  const [tasks, periods, resetMinute] = await Promise.all([
    readableDocs(db, ownerId, "tasks"),
    completionMap(db, ownerId),
    resetMinuteFor(db, ownerId),
  ]);
  for (const task of tasks) {
    if (task.deletedAt !== undefined) continue;
    const routine = readRoutine(task);
    if (routine.kind === "none") continue;
    const current = periodId(
      routine,
      now,
      task.routineTimezone || DEFAULT_TIMEZONE,
      resetMinute,
    );
    const done = current !== null && (periods.get(String(task._id))?.has(current) ?? false);
    if (task.done === done) continue;
    await db.patch(task._id, {
      done,
      completedAt: done ? (task.completedAt ?? now) : undefined,
    });
  }
}

/** Lists all tasks for a given user, sorted by pending first, then newest creation time. */
export async function listTasks(
  db: DatabaseReader,
  ownerId: Id<"users">,
  now = Date.now(),
): Promise<TaskView[]> {
  const tasks = await readableDocs(db, ownerId, "tasks");

  // Superseded and missed rows stay in storage, but not on the open board.
  const active = tasks.filter(
    (task) => task.deletedAt === undefined && task.outcome === undefined,
  );

  active.sort((a, b) => b._creationTime - a._creationTime);
  const [periods, resetMinute] = await Promise.all([
    completionMap(db, ownerId),
    resetMinuteFor(db, ownerId),
  ]);
  const views = active.map((task) =>
    presentTask(
      task,
      periods.get(String(task._id)) ?? new Set(),
      now,
      resetMinute,
    ),
  );
  // A series occurrence carries no routine of its own; its section comes
  // from the series cadence, matching where the board places it.
  const cadenceOf = new Map(
    (await readableDocs(db, ownerId, "recurrences"))
      .filter((row) => row.deletedAt === undefined)
      .map((row) => [String(row._id), row.cadence]),
  );
  for (const view of views) {
    view.section = taskSection(
      view,
      view.recurrenceId ? cadenceOf.get(String(view.recurrenceId)) : undefined,
    );
  }
  views.sort((a, b) => Number(a.done) - Number(b.done));
  return views;
}

/** One readable task by id, or null. Section follows the series cadence. */
export async function getTask(
  db: DatabaseReader,
  ownerId: Id<"users">,
  taskId: Id<"tasks">,
  now = Date.now(),
): Promise<TaskView | null> {
  const task = await db.get(taskId);
  if (!task || task.deletedAt !== undefined || task.outcome !== undefined) {
    return null;
  }
  let groups: Set<string>;
  try {
    groups = await readableGroupIds(db, ownerId);
  } catch {
    // No default group yet: the user has not been provisioned.
    return null;
  }
  if (!groups.has(String(task.groupId))) return null;
  const [periods, resetMinute] = await Promise.all([
    periodsForTask(db, task),
    resetMinuteFor(db, ownerId),
  ]);
  const view = presentTask(task, periods, now, resetMinute);
  if (view.recurrenceId) {
    const recurrence = await db.get(view.recurrenceId);
    view.section = taskSection(
      view,
      recurrence && recurrence.deletedAt === undefined
        ? recurrence.cadence
        : undefined,
    );
  }
  return view;
}

export async function liveTaskForRead(
  db: DatabaseReader,
  userId: Id<"users">,
  taskId: Id<"tasks">,
): Promise<Doc<"tasks">> {
  const task = await db.get(taskId);
  if (!task || task.deletedAt !== undefined) throw new Error("Task not found");
  const groups = await readableGroupIds(db, userId);
  if (!groups.has(String(task.groupId))) throw new Error("Task not found");
  return task;
}

export async function liveTaskForWrite(
  db: DatabaseWriter,
  userId: Id<"users">,
  taskId: Id<"tasks">,
): Promise<Doc<"tasks">> {
  const task = await liveTaskForRead(db, userId, taskId);
  await assertCanWriteGroup(db, userId, task.groupId);
  return task;
}

