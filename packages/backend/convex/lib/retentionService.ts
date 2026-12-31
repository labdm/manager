import type { DatabaseWriter } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Soft-deleted and superseded rows are history for a while, not forever. */
export const RETENTION_DAYS = 90;
/** Completion history feeds streaks; keep a little over a year. */
export const COMPLETION_RETENTION_DAYS = 400;
const BATCH = 200;

/**
 * Daily hard-delete of rows that have been soft-deleted, superseded, missed
 * or archived past the retention window, plus old routing runs and
 * completion records. Each table is bounded per run; the next day's run
 * continues where this one stopped.
 */
export async function purgeRetained(
  db: DatabaseWriter,
  now = Date.now(),
): Promise<{ deleted: number }> {
  const cutoff = now - RETENTION_DAYS * DAY_MS;
  let deleted = 0;

  // Scan past skipped rows (recurrence occurrences, legacy outcomes,
  // rows still inside the window): a fixed head batch would stall
  // behind them forever. Bounded by deletions and pages per run.
  const MAX_PAGES = 10;
  type TaskQuery = {
    paginate: (options: {
      numItems: number;
      cursor: string | null;
    }) => Promise<{
      page: Array<Doc<"tasks">>;
      isDone: boolean;
      continueCursor: string;
    }>;
  };
  async function scanTasks(
    query: () => TaskQuery,
    eligible: (task: Doc<"tasks">) => boolean,
  ): Promise<void> {
    let cursor: string | null = null;
    let removed = 0;
    for (let page = 0; page < MAX_PAGES && removed < BATCH; page += 1) {
      const result = await query().paginate({ numItems: BATCH, cursor });
      for (const task of result.page) {
        if (removed >= BATCH) break;
        if (!eligible(task)) continue;
        await db.delete(task._id);
        removed += 1;
        deleted += 1;
      }
      if (result.isDone) break;
      cursor = result.continueCursor;
    }
  }

  await scanTasks(
    () =>
      db
        .query("tasks")
        .withIndex("by_deleted_at", (q) => q.gt("deletedAt", 0).lt("deletedAt", cutoff)),
    // A recurrence occurrence owns its periodStart even when deleted;
    // removing the row would let reconcile mint the period again.
    (task) => task.recurrenceId === undefined,
  );

  for (const outcome of ["superseded", "missed", "archived"]) {
    await scanTasks(
      () =>
        db
          .query("tasks")
          .withIndex("by_outcome", (q) => q.eq("outcome", outcome)),
      // The retention clock starts when the outcome was recorded. Rows
      // from before outcomeAt existed are kept rather than guessed at.
      (task) =>
        task.recurrenceId === undefined &&
        task.outcomeAt !== undefined &&
        task.outcomeAt < cutoff,
    );
  }

  const deletedAlerts = await db
    .query("alerts")
    .withIndex("by_deleted_at", (q) => q.gt("deletedAt", 0).lt("deletedAt", cutoff))
    .take(BATCH);
  for (const alert of deletedAlerts) {
    await db.delete(alert._id);
    deleted += 1;
  }

  const deletedRoutings = await db
    .query("routings")
    .withIndex("by_deleted_at", (q) => q.gt("deletedAt", 0).lt("deletedAt", cutoff))
    .take(BATCH);
  for (const routing of deletedRoutings) {
    await db.delete(routing._id);
    deleted += 1;
  }

  const oldRuns = await db
    .query("routingRuns")
    .withIndex("by_ran_at", (q) => q.lt("ranAt", cutoff))
    .take(BATCH);
  for (const run of oldRuns) {
    await db.delete(run._id);
    deleted += 1;
  }

  const oldCompletions = await db
    .query("taskCompletions")
    .withIndex("by_completed_at", (q) =>
      q.lt("completedAt", now - COMPLETION_RETENTION_DAYS * DAY_MS),
    )
    .take(BATCH);
  for (const row of oldCompletions) {
    await db.delete(row._id);
    deleted += 1;
  }

  return { deleted };
}
