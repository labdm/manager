import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { nextReminderAt, periodId, readRoutine, DEFAULT_TIMEZONE } from "./lib/routinePeriod";
import { findCurrentUser, requireUser } from "./users";
import { resetMinuteFor } from "./lib/userSettings";

function newRequestId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const subscribe = mutation({
  args: {
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
    expirationTime: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const endpoint = args.endpoint.trim();
    if (!endpoint || !args.p256dh.trim() || !args.auth.trim()) {
      throw new Error("Invalid push subscription");
    }
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        ownerId: user._id,
        p256dh: args.p256dh,
        auth: args.auth,
        expirationTime: args.expirationTime,
      });
      return { id: existing._id };
    }
    const id = await ctx.db.insert("pushSubscriptions", {
      ownerId: user._id,
      endpoint,
      p256dh: args.p256dh,
      auth: args.auth,
      expirationTime: args.expirationTime,
      createdAt: Date.now(),
    });
    return { id };
  },
});

export const unsubscribe = mutation({
  args: { endpoint: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .unique();
    if (existing && existing.ownerId === user._id) await ctx.db.delete(existing._id);
    return { success: true };
  },
});

export const sendTest = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const subs = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
    if (subs.length === 0) throw new Error("No push subscription");
    const requestId = newRequestId("test");
    const requestedAt = Date.now();
    await ctx.scheduler.runAfter(0, internal.pushNode.sendToUser, {
      userId: user._id,
      title: "Manager",
      body: "Test notification",
      url: "/",
      kind: "test",
      requestId,
      requestedAt,
    });
    return { scheduled: subs.length, requestId, requestedAt };
  },
});

/** Public so Settings can show whether this account has a saved subscription. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const user = await findCurrentUser(ctx);
    if (!user) return { subscribed: false, endpoints: [] as string[] };
    const rows = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
    return { subscribed: rows.length > 0, endpoints: rows.map((row) => row.endpoint) };
  },
});

export const listForUser = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_owner", (q) => q.eq("ownerId", args.userId))
      .collect();
    return rows.map((row) => ({
      id: row._id,
      endpoint: row.endpoint,
      p256dh: row.p256dh,
      auth: row.auth,
    }));
  },
});

export const removeSubscription = internalMutation({
  args: { id: v.id("pushSubscriptions") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.id);
    if (row) await ctx.db.delete(args.id);
  },
});

export async function armReminder(
  ctx: MutationCtx,
  task: { id: Id<"tasks">; remindAt?: number },
): Promise<void> {
  if (task.remindAt === undefined || task.remindAt <= Date.now()) return;
  await ctx.scheduler.runAt(task.remindAt, internal.push.deliverOne, {
    taskId: task.id,
    remindAt: task.remindAt,
  });
}

/** A send that never reports back can be tried again on the next five-minute pass. */
const REMINDER_ATTEMPT_MS = 5 * 60_000;

async function scheduleNextReminder(
  ctx: MutationCtx,
  task: Doc<"tasks">,
  expectedRemindAt: number,
): Promise<void> {
  const routine = readRoutine(task);
  if (task.remindMinutes === undefined || routine.kind === "none") return;
  const zone = task.routineTimezone || DEFAULT_TIMEZONE;
  // Anchor at now, not the (possibly long-past) accepted instant, so a
  // reminder recovered after a long outage does not replay missed periods.
  const next = nextReminderAt(
    Math.max(expectedRemindAt + 1, Date.now()),
    zone,
    { ...routine, anchorOn: task.routineAnchor },
    task.remindMinutes,
    await resetMinuteFor(ctx.db, task.ownerId),
  );
  await ctx.db.patch(task._id, { remindAt: next, reminderAttemptAt: undefined });
  await ctx.scheduler.runAt(next, internal.push.deliverOne, {
    taskId: task._id,
    remindAt: next,
  });
}

async function claimReminder(
  ctx: MutationCtx,
  taskId: Id<"tasks">,
  expectedRemindAt: number,
): Promise<boolean> {
  const task = await ctx.db.get(taskId);
  if (!task || task.deletedAt !== undefined) return false;
  if (task.remindAt !== expectedRemindAt) return false;
  if (task.remindedAt === expectedRemindAt) return false;
  if (
    task.reminderAttemptAt !== undefined &&
    Date.now() - task.reminderAttemptAt < REMINDER_ATTEMPT_MS
  ) {
    return false;
  }
  // Waiting blocks the checkbox. Leave the reminder due so it can send after unblock.
  if (task.waiting) return false;
  const routine = readRoutine(task);
  const zone = task.routineTimezone || DEFAULT_TIMEZONE;
  const resetMinute = await resetMinuteFor(ctx.db, task.ownerId);
  // Judge completion for the period the reminder belongs to, but only sync
  // the stored done flag when that is still the current period. A late
  // reminder must not overwrite the current period's completion state.
  const reminderPeriod =
    routine.kind === "none" ? null : periodId(routine, expectedRemindAt, zone, resetMinute);
  const currentPeriod =
    routine.kind === "none" ? null : periodId(routine, Date.now(), zone, resetMinute);
  let alreadyDone = routine.kind === "none" && task.done === true;
  if (reminderPeriod) {
    const rows = await ctx.db
      .query("taskCompletions")
      .withIndex("by_task_period", (q) => q.eq("taskId", task._id).eq("periodId", reminderPeriod))
      .collect();
    alreadyDone = rows.length > 0;
    if (reminderPeriod === currentPeriod && task.done !== alreadyDone) {
      await ctx.db.patch(task._id, {
        done: alreadyDone,
        completedAt: alreadyDone ? task.completedAt : undefined,
      });
    }
  }
  if (alreadyDone) {
    await ctx.db.patch(task._id, { remindedAt: expectedRemindAt, reminderAttemptAt: undefined });
    await scheduleNextReminder(ctx, task, expectedRemindAt);
    return true;
  }
  const attemptAt = Date.now();
  await ctx.db.patch(task._id, { reminderAttemptAt: attemptAt });
  await ctx.scheduler.runAfter(0, internal.pushNode.sendToUser, {
    userId: task.ownerId,
    title: task.title,
    body: "Reminder",
    url: `/?task=${task._id}`,
    kind: "reminder",
    requestId: `reminder-${task._id}-${expectedRemindAt}`,
    requestedAt: expectedRemindAt,
    taskId: task._id,
    remindAt: expectedRemindAt,
    reminderAttemptAt: attemptAt,
  });
  return true;
}

/** Records the reminder only after the push service has accepted it. */
export const markReminderAccepted = internalMutation({
  args: { taskId: v.id("tasks"), remindAt: v.number() },
  handler: async (ctx, args) => {
    const task = await ctx.db.get(args.taskId);
    if (!task || task.remindAt !== args.remindAt) return;
    if (task.remindedAt === args.remindAt) return;
    await ctx.db.patch(task._id, {
      remindedAt: args.remindAt,
      reminderAttemptAt: undefined,
    });
    await scheduleNextReminder(ctx, task, args.remindAt);
  },
});

/** Lets the next pass retry a reminder the push service did not accept. */
export const releaseReminderAttempt = internalMutation({
  args: { taskId: v.id("tasks"), remindAt: v.number(), attemptAt: v.number() },
  handler: async (ctx, args) => {
    const task = await ctx.db.get(args.taskId);
    if (!task || task.remindAt !== args.remindAt) return;
    if (task.remindedAt === args.remindAt) return;
    // A newer attempt may already be in flight; only release our own lock.
    if (task.reminderAttemptAt !== args.attemptAt) return;
    await ctx.db.patch(task._id, { reminderAttemptAt: undefined });
  },
});

export const deliverOne = internalMutation({
  args: { taskId: v.id("tasks"), remindAt: v.number() },
  handler: async (ctx, args) => {
    await claimReminder(ctx, args.taskId, args.remindAt);
  },
});

const DELIVER_DUE_BATCH = 200;

export const deliverDue = internalMutation({
  args: { cursor: v.optional(v.string()), until: v.optional(v.number()) },
  handler: async (ctx, args) => {
    // Fixed upper bound across pages: a cursor belongs to one query, so
    // rebuilding the range from Date.now() would invalidate it.
    const now = args.until ?? Date.now();
    // Paginate rather than take(): handled reminders can keep a due
    // remindAt (waiting, already reminded, no accepted push yet), so a
    // fixed head batch would starve later rows and loop forever.
    const page = await ctx.db
      .query("tasks")
      .withIndex("by_remind_at", (q) => q.gt("remindAt", 0).lte("remindAt", now))
      .paginate({ numItems: DELIVER_DUE_BATCH, cursor: args.cursor ?? null });
    for (const task of page.page) {
      if (task.remindAt === undefined) continue;
      if (task.deletedAt !== undefined) {
        await ctx.db.patch(task._id, { remindAt: undefined });
        continue;
      }
      await claimReminder(ctx, task._id, task.remindAt);
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.push.deliverDue, {
        cursor: page.continueCursor,
        until: now,
      });
    }
  },
});
