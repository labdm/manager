import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { findCurrentUser, requireUser } from "./users";
import { rollOwner } from "./lib/rollService";
import {
  createRecurrence,
  listRecurrences,
  reconcileOwner,
} from "./lib/recurrenceService";

export const create = mutation({
  args: {
    behavior: v.union(v.literal("replace"), v.literal("stack")),
    cadence: v.string(),
    timezone: v.string(),
    title: v.string(),
    notes: v.optional(v.string()),
    plannedTime: v.optional(v.number()),
    location: v.optional(v.string()),
    priority: v.optional(v.string()),
    overduePolicy: v.optional(v.string()),
    presentation: v.optional(v.string()),
    resourceEffect: v.optional(
      v.object({ resourceId: v.id("resources"), delta: v.number() }),
    ),
    anchorOn: v.optional(v.number()),
    groupId: v.optional(v.id("spaces")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return await createRecurrence(ctx.db, user._id, args);
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await findCurrentUser(ctx);
    if (!user) return [];
    return await listRecurrences(ctx.db, user._id);
  },
});

/** Idempotent lazy mint for a signed-in user. The cron does this when closed. */
export const reconcile = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await reconcileOwner(ctx.db, user._id);
    return { success: true };
  },
});

/** One sweep for every user. Called by the cron, never by a client. */
const RECONCILE_BATCH = 25;

export const reconcileAll = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("users").paginate({
      cursor: args.cursor ?? null,
      numItems: RECONCILE_BATCH,
    });
    const now = Date.now();
    for (const user of page.page) {
      await rollOwner(ctx.db, user._id, now);
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.recurrences.reconcileAll, {
        cursor: page.continueCursor,
      });
    }
    return { users: page.page.length, done: page.isDone };
  },
});
