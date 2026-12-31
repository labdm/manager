import { setTaskDone } from "./taskDone";
import type { DatabaseWriter } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { unlockNextQuestStep } from "./questService";
import {
  applyTaskResourceEffects,
  setTaskResourceEffect,
  type ResourceEffect,
} from "./resourceService";
import {
  assertCanWriteGroup,
  readableGroupIds,
  resolveGroupId,
} from "./groupService";
import { resolveCategoryForItem } from "./categoryService";
import { fireStateRoutings, stateRevision } from "./routingService";
import {
  DEFAULT_TIMEZONE,
  nextReminderAt,
  readRoutine,
} from "./routinePeriod";
import {
  assertEpoch,
  assertOrigin,
  assertPlannedTime,
  normalizeOverduePolicy,
  normalizePresentation,
  normalizeTitle,
  resolvePlannedDates,
  resolvePriorityAndRank,
} from "./taskFields";
import { assertCheckableTaskTitle } from "./calendarKind";
import { resetMinuteFor } from "./userSettings";

import {
  periodsForTask,
  presentTask,
  type TaskView,
} from "./taskRead";
export type CreateTaskInput = {
  title: string;
  dueAt?: number;
  plannedOn?: number;
  plannedTime?: number;
  location?: string;
  notes?: string;
  deadlineAt?: number;
  remindAt?: number;
  priority?: string;
  priorityRank?: number;
  overduePolicy?: string;
  origin?: "self" | "agent" | "member";
  groupId?: Id<"spaces">;
  categoryId?: Id<"categories"> | null;
  presentationHint?: string;
  presentation?: string;
  resourceEffect?: ResourceEffect;
  recurrenceId?: Id<"recurrences">;
  periodStart?: number;
  routineKind?: string;
  intervalEvery?: number;
  intervalUnit?: string;
  routineAnchor?: number;
  timezone?: string;
  waiting?: boolean;
  waitingReason?: string;
  remindMinutes?: number;
};

/** Creates a task owned by the specified user. */
export async function createTask(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  input: CreateTaskInput,
): Promise<TaskView> {
  const title = normalizeTitle(input.title);
  assertCheckableTaskTitle(title);
  const { dueAt, plannedOn } = resolvePlannedDates({
    dueAt: input.dueAt,
    plannedOn: input.plannedOn,
  });
  assertPlannedTime(input.plannedTime);
  assertEpoch(input.deadlineAt, "deadlineAt");
  assertEpoch(input.remindAt, "remindAt");
  if (
    input.remindMinutes !== undefined &&
    (!Number.isInteger(input.remindMinutes) ||
      input.remindMinutes < 0 ||
      input.remindMinutes > 1439)
  ) {
    throw new Error("Invalid remindMinutes");
  }
  assertOrigin(input.origin);
  const routine = readRoutine({
    routineKind: input.routineKind,
    intervalEvery: input.intervalEvery,
    intervalUnit: input.intervalUnit,
    routineAnchor: input.routineAnchor,
  });
  if (input.waiting && !input.waitingReason?.trim()) {
    throw new Error("Waiting reason is required");
  }
  const zone = input.timezone?.trim() || DEFAULT_TIMEZONE;
  const resetMinute = await resetMinuteFor(db, ownerId);
  if (routine.kind !== "none") {
    // Throws "Invalid timezone" when the stored zone cannot be resolved.
    nextReminderAt(Date.now(), zone, routine, input.remindMinutes ?? 0, resetMinute);
  }

  const { priority, priorityRank } = resolvePriorityAndRank(
    input.priority,
    input.priorityRank,
  );
  const overduePolicy = normalizeOverduePolicy(input.overduePolicy);

  const origin = input.origin ?? "self";
  const seenAt = origin === "self" ? Date.now() : undefined;
  const presentation = normalizePresentation(input.presentation);
  const groupId = await resolveGroupId(db, ownerId, input.groupId);
  await assertCanWriteGroup(db, ownerId, groupId);
  const categoryId = await resolveCategoryForItem(
    db,
    ownerId,
    input.categoryId,
    groupId,
  );
  const now = Date.now();
  const anchor = routine.kind === "interval" ? (input.routineAnchor ?? now) : undefined;
  const storedRoutine = routine.kind === "interval" ? { ...routine, anchorOn: anchor } : routine;
  const remindAt =
    input.remindAt ??
    (input.remindMinutes !== undefined
      ? nextReminderAt(now, zone, storedRoutine, input.remindMinutes, resetMinute)
      : undefined);

  const id = await db.insert("tasks", {
    title,
    done: false,
    dueAt,
    plannedOn,
    plannedTime: input.plannedTime,
    location: input.location,
    notes: input.notes,
    deadlineAt: input.deadlineAt,
    remindAt,
    priority,
    priorityRank,
    overduePolicy,
    origin,
    seenAt,
    ownerId,
    groupId,
    categoryId: categoryId ?? undefined,
    presentationHint: input.presentationHint,
    presentation,
    recurrenceId: input.recurrenceId,
    periodStart: input.periodStart,
    open: true,
    ...(routine.kind !== "none"
      ? {
          routineKind: routine.kind,
          routineTimezone: zone,
          ...(routine.kind === "interval"
            ? {
                intervalEvery: routine.every,
                intervalUnit: routine.unit,
                routineAnchor: anchor,
              }
            : {}),
        }
      : {}),
    ...(input.waiting
      ? { waiting: true, waitingReason: input.waitingReason?.trim() }
      : {}),
    ...(input.remindMinutes !== undefined ? { remindMinutes: input.remindMinutes } : {}),
  });

  if (input.resourceEffect !== undefined) {
    await setTaskResourceEffect(
      db,
      ownerId,
      id,
      input.resourceEffect.resourceId,
      input.resourceEffect.delta,
    );
  }

  const task = await db.get(id);
  if (!task) throw new Error("Task not found");
  return presentTask(task, new Set(), Date.now(), await resetMinuteFor(db, ownerId));
}

export type UpdateTaskInput = {
  title?: string;
  notes?: string;
  plannedOn?: number;
  plannedTime?: number;
  dueAt?: number;
  location?: string;
  deadlineAt?: number;
  remindAt?: number;
  priority?: string;
  priorityRank?: number;
  overduePolicy?: string;
  presentation?: string;
  done?: boolean;
  groupId?: Id<"spaces">;
  categoryId?: Id<"categories"> | null;
  routineKind?: string;
  intervalEvery?: number;
  intervalUnit?: string;
  timezone?: string;
  waiting?: boolean;
  waitingReason?: string;
  remindMinutes?: number;
};

/** Partially updates a task owned by the specified user. */
export async function updateTask(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  taskId: Id<"tasks">,
  input: UpdateTaskInput,
): Promise<TaskView> {
  const task = await db.get(taskId);
  if (!task || task.deletedAt !== undefined) {
    throw new Error("Task not found");
  }
  const groups = await readableGroupIds(db, ownerId);
  if (!groups.has(String(task.groupId))) throw new Error("Task not found");
  // An omitted group stays on the task. Resolving a missing id would pick the
  // default group and then reject a category that belongs to the real one.
  const targetGroupId =
    input.groupId !== undefined
      ? await resolveGroupId(db, ownerId, input.groupId)
      : task.groupId;
  await assertCanWriteGroup(db, ownerId, task.groupId);
  if (targetGroupId !== task.groupId) {
    await assertCanWriteGroup(db, ownerId, targetGroupId);
  }
  const categoryId = await resolveCategoryForItem(
    db,
    ownerId,
    input.categoryId,
    targetGroupId,
  );

  const patch: Partial<Doc<"tasks">> = {};
  if (input.groupId !== undefined) patch.groupId = targetGroupId;
  if (categoryId !== undefined) patch.categoryId = categoryId ?? undefined;
  // A group move that does not name a category must not keep one from the old group.
  if (
    input.categoryId === undefined &&
    targetGroupId !== task.groupId &&
    task.categoryId
  ) {
    const current = await db.get(task.categoryId);
    if (
      !current ||
      current.deletedAt !== undefined ||
      String(current.groupId) !== String(targetGroupId)
    ) {
      patch.categoryId = undefined;
    }
  }

  if (input.title !== undefined) {
    patch.title = normalizeTitle(input.title);
    assertCheckableTaskTitle(patch.title);
  }

  if (input.notes !== undefined) {
    patch.notes = input.notes;
  }

  if (input.location !== undefined) {
    patch.location = input.location;
  }

  if (input.plannedTime !== undefined) {
    assertPlannedTime(input.plannedTime);
    patch.plannedTime = input.plannedTime;
  }

  if (input.deadlineAt !== undefined) {
    assertEpoch(input.deadlineAt, "deadlineAt");
    patch.deadlineAt = input.deadlineAt;
  }

  if (input.remindAt !== undefined) {
    assertEpoch(input.remindAt, "remindAt");
    patch.remindAt = input.remindAt;
  }

  if (input.dueAt !== undefined || input.plannedOn !== undefined) {
    const { dueAt, plannedOn } = resolvePlannedDates({
      dueAt: input.dueAt ?? (input.plannedOn !== undefined ? undefined : task.dueAt),
      plannedOn: input.plannedOn ?? (input.dueAt !== undefined ? undefined : task.plannedOn),
    });
    patch.dueAt = dueAt;
    patch.plannedOn = plannedOn;
  }

  if (input.priority !== undefined || input.priorityRank !== undefined) {
    const { priority, priorityRank } = resolvePriorityAndRank(
      input.priority ?? task.priority,
      input.priorityRank ?? (input.priority !== undefined ? undefined : task.priorityRank),
    );
    patch.priority = priority;
    patch.priorityRank = priorityRank;
  }

  if (input.overduePolicy !== undefined) {
    patch.overduePolicy = normalizeOverduePolicy(input.overduePolicy);
  }

  if (input.presentation !== undefined) {
    const presentation = normalizePresentation(input.presentation);
    if (presentation !== undefined) patch.presentation = presentation;
  }

  const nextRoutine = readRoutine({
    routineKind: input.routineKind ?? task.routineKind,
    intervalEvery: input.intervalEvery ?? task.intervalEvery,
    intervalUnit: input.intervalUnit ?? task.intervalUnit,
    routineAnchor: task.routineAnchor,
  });
  const routineTouched =
    input.routineKind !== undefined ||
    input.intervalEvery !== undefined ||
    input.intervalUnit !== undefined ||
    input.timezone !== undefined;
  if (routineTouched) {
    const zone = (input.timezone ?? task.routineTimezone ?? DEFAULT_TIMEZONE).trim();
    if (nextRoutine.kind === "none") {
      patch.routineKind = "none";
      patch.intervalEvery = undefined;
      patch.intervalUnit = undefined;
      patch.routineAnchor = undefined;
      patch.routineTimezone = undefined;
    } else {
      patch.routineKind = nextRoutine.kind;
      patch.routineTimezone = zone;
      if (nextRoutine.kind === "interval") {
        patch.intervalEvery = nextRoutine.every;
        patch.intervalUnit = nextRoutine.unit;
        patch.routineAnchor = task.routineAnchor ?? Date.now();
      } else {
        patch.intervalEvery = undefined;
        patch.intervalUnit = undefined;
        patch.routineAnchor = undefined;
      }
    }
  }
  if (input.remindMinutes !== undefined) {
    if (
      !Number.isInteger(input.remindMinutes) ||
      input.remindMinutes < 0 ||
      input.remindMinutes > 1439
    ) {
      throw new Error("Invalid remindMinutes");
    }
    patch.remindMinutes = input.remindMinutes;
    patch.remindedAt = undefined;
    patch.reminderAttemptAt = undefined;
  }
  if (input.remindAt === undefined && (input.remindMinutes !== undefined || routineTouched)) {
    const minutes = input.remindMinutes ?? task.remindMinutes;
    if (minutes !== undefined) {
      const zone = (patch.routineTimezone ?? task.routineTimezone ?? DEFAULT_TIMEZONE) as string;
      const anchor = (patch.routineAnchor ?? task.routineAnchor) as number | undefined;
      patch.remindAt = nextReminderAt(
        Date.now(),
        zone,
        { ...nextRoutine, anchorOn: anchor },
        minutes,
        await resetMinuteFor(db, task.ownerId),
      );
      patch.remindedAt = undefined;
      patch.reminderAttemptAt = undefined;
    }
  }
  if (input.waiting !== undefined) {
    if (input.waiting && !input.waitingReason?.trim() && !task.waitingReason) {
      throw new Error("Waiting reason is required");
    }
    patch.waiting = input.waiting;
    if (input.waitingReason !== undefined) patch.waitingReason = input.waitingReason.trim();
    if (!input.waiting) patch.waitingReason = undefined;
  }

  const routineDone = input.done !== undefined && nextRoutine.kind !== "none";
  if (input.done !== undefined && !routineDone) {
    patch.done = input.done;
    if (input.done && !task.done) {
      patch.completedAt = Date.now();
    } else if (!input.done && task.done) {
      patch.completedAt = undefined;
    }
  }

  const wasDone = task.done;
  await db.patch(task._id, patch);
  if (routineDone && input.done !== undefined) {
    return await setTaskDone(db, ownerId, taskId, input.done);
  }
  if (input.done !== undefined && !routineDone) {
    await applyTaskResourceEffects(db, ownerId, taskId, input.done);
  }
  if (input.done === true && !wasDone && !routineDone) {
    await unlockNextQuestStep(db, task._id, ownerId);
  }
  if (input.done !== undefined && input.done !== wasDone && !routineDone) {
    const event = input.done ? "completed" : "reopened";
    await fireStateRoutings(db, task.groupId, {
      subjectType: "task",
      subjectId: String(task._id),
      event,
      revision: stateRevision(`${String(task._id)}:${event}`),
    });
  }
  const updated = await db.get(taskId);
  if (!updated) throw new Error("Task not found");
  return presentTask(
    updated,
    await periodsForTask(db, updated),
    Date.now(),
    await resetMinuteFor(db, ownerId),
  );
}


