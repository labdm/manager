import type { DatabaseWriter } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { unlockNextQuestStep } from "./questService";
import {
  applyTaskResourceEffects,
} from "./resourceService";
import { fireStateRoutings, stateRevision } from "./routingService";
import {
  DEFAULT_TIMEZONE,
  periodId,
  readRoutine,
} from "./routinePeriod";
import { resetMinuteFor } from "./userSettings";

import {
  liveTaskForWrite,
  periodsForTask,
  presentTask,
  type TaskView,
} from "./taskRead";
async function finishDone(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  task: Doc<"tasks">,
  wasDone: boolean,
  done: boolean,
  now: number,
  resetMinute: number,
  periodKey?: string,
): Promise<TaskView> {
  await applyTaskResourceEffects(db, ownerId, task._id, done, now, periodKey);
  if (done && !wasDone) await unlockNextQuestStep(db, task._id, ownerId);
  if (done !== wasDone) {
    const event = done ? "completed" : "reopened";
    await fireStateRoutings(db, task.groupId, {
      subjectType: "task",
      subjectId: String(task._id),
      event,
      revision: stateRevision(`${String(task._id)}:${event}`),
    });
  }
  const updated = await db.get(task._id);
  if (!updated) throw new Error("Task not found");
  return presentTask(updated, await periodsForTask(db, updated), now, resetMinute);
}

/** Sets the completion status of a task owned by the specified user. */
export async function setTaskDone(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  taskId: Id<"tasks">,
  done: boolean,
  now = Date.now(),
): Promise<TaskView> {
  const task = await liveTaskForWrite(db, ownerId, taskId);
  if (task.waiting === true && done) throw new Error("Task is waiting");
  const resetMinute = await resetMinuteFor(db, ownerId);

  const routine = readRoutine(task);
  if (routine.kind === "none") {
    const wasDone = task.done;
    if (!done) {
      await db.patch(task._id, { done: false, completedAt: undefined });
    } else if (!wasDone) {
      await db.patch(task._id, { done: true, completedAt: now });
    }
    return await finishDone(db, ownerId, task, wasDone, done, now, resetMinute);
  }

  const zone = task.routineTimezone || DEFAULT_TIMEZONE;
  const current = periodId(routine, now, zone, resetMinute);
  if (!current) throw new Error("Invalid routine");
  const existingRows = await db
    .query("taskCompletions")
    .withIndex("by_task_period", (q) => q.eq("taskId", task._id).eq("periodId", current))
    .collect();
  const existing = existingRows[0];
  const wasDone = existing !== undefined;
  if (done && !wasDone) {
    await db.insert("taskCompletions", {
      ownerId: task.ownerId,
      taskId: task._id,
      periodId: current,
      completedAt: now,
    });
    await db.patch(task._id, { done: true, completedAt: now });
  } else if (!done && wasDone && existing) {
    await db.delete(existing._id);
    await db.patch(task._id, { done: false, completedAt: undefined });
  }
  return await finishDone(db, ownerId, task, wasDone, done, now, resetMinute, current);
}

/** Toggles the completion status of a task. */

