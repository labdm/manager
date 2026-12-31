import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// A closed app still moves forward: mint due occurrences and run overdue policies.
crons.interval(
  "reconcile recurrences and overdue",
  { minutes: 5 },
  internal.recurrences.reconcileAll,
  {},
);

// Routings share the same tick. Each cron routing is idempotent per period.
crons.interval("run due routings", { minutes: 5 }, internal.routings.runDue, {});

// Reminders are also scheduled at their instant. This pass catches anything
// the scheduler missed and is idempotent per remindAt.
crons.interval("deliver due reminders", { minutes: 5 }, internal.push.deliverDue, {});

// Soft-deleted and superseded rows are history for a while, not forever.
crons.daily(
  "purge retained rows",
  { hourUTC: 3, minuteUTC: 17 },
  internal.retention.purge,
);

export default crons;
