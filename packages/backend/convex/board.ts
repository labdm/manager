import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { findCurrentUser, requireUser } from "./users";
import { boardSlice, readBoard } from "./lib/boardService";

const sliceArgs = {
  tab: v.union(
    v.literal("tasks"),
    v.literal("daily"),
    v.literal("weekly"),
    v.literal("monthly"),
    v.literal("events"),
  ),
  viewId: v.optional(v.id("views")),
  timezone: v.string(),
  groupId: v.optional(v.id("spaces")),
  eventId: v.optional(v.id("events")),
};

/** Reconciles, then returns the board. Call this to refresh, not to subscribe. */
export const slice = mutation({
  args: sliceArgs,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return await boardSlice(ctx.db, user._id, args);
  },
});

/** Live board. It does not mint occurrences or rhythm rows. */
export const read = query({
  args: sliceArgs,
  handler: async (ctx, args) => {
    const user = await findCurrentUser(ctx);
    if (!user) return null;
    return await readBoard(ctx.db, user._id, args);
  },
});
