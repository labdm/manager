import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { findCurrentUser, requireUser } from "./users";
import { flatCronRouting, routingWire } from "./lib/clientWire";
import {
  createRouting,
  listRoutings,
  removeRouting,
  runCronRouting,
} from "./lib/routingService";

/** Shell create. Nested cron and state triggers stay on the MCP tool. */
export const create = mutation({
  args: {
    name: v.string(),
    trigger: v.literal("cron"),
    cadence: v.union(
      v.literal("daily"),
      v.literal("weekly"),
      v.literal("monthly"),
    ),
    executionKind: v.literal("createTask"),
    title: v.string(),
    groupId: v.optional(v.id("spaces")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const created = await createRouting(
      ctx.db,
      user._id,
      flatCronRouting({
        name: args.name,
        cadence: args.cadence,
        title: args.title,
        groupId: args.groupId,
      }),
    );
    return { id: created._id };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await findCurrentUser(ctx);
    if (!user) return { routings: [] };
    const rows = await listRoutings(ctx.db, user._id);
    return { routings: rows.map(routingWire) };
  },
});

export const remove = mutation({
  args: { id: v.id("routings") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return await removeRouting(ctx.db, user._id, args.id);
  },
});

/** One routing runs in its own transaction, so one failure cannot block the tick. */
export const runOne = internalMutation({
  args: { routingId: v.id("routings") },
  handler: async (ctx, args) => {
    const routing = await ctx.db.get(args.routingId);
    if (!routing || routing.deletedAt !== undefined || routing.trigger.type !== "cron") {
      return { ran: false };
    }
    return await runCronRouting(ctx.db, routing);
  },
});

/** The cron calls this beside recurrence reconcile. */
export const runDue = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, args) => {
    // Paginate: soft-deleted cron routings stay in the index until the
    // retention purge, so a fixed head batch would drop later live rows.
    const page = await ctx.db
      .query("routings")
      .withIndex("by_trigger_type", (q) => q.eq("trigger.type", "cron"))
      .paginate({ numItems: 500, cursor: args.cursor ?? null });
    const due = page.page.filter((row) => row.deletedAt === undefined);
    for (const row of due) {
      await ctx.scheduler.runAfter(0, internal.routings.runOne, {
        routingId: row._id,
      });
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.routings.runDue, {
        cursor: page.continueCursor,
      });
    }
    return { scheduled: due.length };
  },
});
