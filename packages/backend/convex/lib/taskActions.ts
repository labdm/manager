import type { DatabaseWriter } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import {
  reverseAppliedTaskEffects,
} from "./resourceService";
import { fireStateRoutings, stateRevision } from "./routingService";
import {
  DEFAULT_TIMEZONE,
  periodId,
  readRoutine,
} from "./routinePeriod";
import { resetMinuteFor } from "./userSettings";

import {
  liveTaskForRead,
  liveTaskForWrite,
  periodsForTask,
  presentTask,
  taskView,
  type TaskView,
} from "./taskRead";
import { setTaskDone } from "./taskDone";
export async function toggleTask(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  taskId: Id<"tasks">,
  now = Date.now(),
): Promise<TaskView> {
  const task = await liveTaskForWrite(db, ownerId, taskId);
  const routine = readRoutine(task);
  let currentDone = task.done;
  if (routine.kind !== "none") {
    const [periods, resetMinute] = await Promise.all([
      periodsForTask(db, task),
      resetMinuteFor(db, ownerId),
    ]);
    const current = periodId(
      routine,
      now,
      task.routineTimezone || DEFAULT_TIMEZONE,
      resetMinute,
    );
    currentDone = current !== null && periods.has(current);
  }
  if (task.waiting === true && !currentDone) throw new Error("Task is waiting");
  return await setTaskDone(db, ownerId, taskId, !currentDone, now);
}

/** Blocks a recurring task until someone clears the reason, or clears that block. */
export async function setTaskWaiting(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  taskId: Id<"tasks">,
  waiting: boolean,
  reason?: string,
  now = Date.now(),
): Promise<TaskView> {
  const task = await liveTaskForWrite(db, ownerId, taskId);
  if (waiting) {
    const text = reason?.trim() ?? "";
    if (!text) throw new Error("Waiting reason is required");
    await db.patch(task._id, { waiting: true, waitingReason: text });
  } else {
    const note = reason?.trim();
    await db.patch(task._id, {
      waiting: false,
      waitingReason: undefined,
      ...(note ? { notes: [task.notes, note].filter(Boolean).join("\n") } : {}),
    });
  }
  const updated = await db.get(task._id);
  if (!updated) throw new Error("Task not found");
  return presentTask(
    updated,
    await periodsForTask(db, updated),
    now,
    await resetMinuteFor(db, ownerId),
  );
}

/** Marks a task as seen by the viewer. Sets seenAt if empty; idempotent. */
export async function markTaskSeen(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  taskId: Id<"tasks">,
): Promise<TaskView> {
  const task = await liveTaskForRead(db, ownerId, taskId);

  const resetMinute = await resetMinuteFor(db, ownerId);
  if (task.seenAt === undefined) {
    const seenAt = Date.now();
    await db.patch(task._id, { seenAt });
    return taskView({ ...task, seenAt }, Date.now(), resetMinute);
  }

  return taskView(task, Date.now(), resetMinute);
}

/** Soft-deletes a task owned by the specified user. */
export async function deleteTask(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  taskId: Id<"tasks">,
): Promise<{ success: true; id: Id<"tasks"> }> {
  const task = await liveTaskForWrite(db, ownerId, taskId);

  const deletedAt = Date.now();
  await reverseAppliedTaskEffects(db, ownerId, taskId, deletedAt);
  await db.patch(task._id, { deletedAt });
  await fireStateRoutings(db, task.groupId, {
    subjectType: "task",
    subjectId: String(task._id),
    event: "deleted",
    revision: stateRevision(`${String(task._id)}:deleted`),
  });
  return { success: true, id: taskId };
}

/** Hides a task from the open board without treating it as trash. */
export async function archiveTask(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  taskId: Id<"tasks">,
): Promise<{ success: true; id: Id<"tasks"> }> {
  const task = await liveTaskForWrite(db, ownerId, taskId);
  await db.patch(task._id, { outcome: "archived", outcomeAt: Date.now(), open: false });
  return { success: true, id: taskId };
}

