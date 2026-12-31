import { z } from "zod";
import { api } from "@manager/backend/convex/_generated/api";
import type { Id } from "@manager/backend/convex/_generated/dataModel";
import {
  clerkUserIdFromAuthInfo,
  lookupMcpRole,
} from "./mcp-auth.js";

import type { McpServer } from "@modelcontextprotocol/server";
import {
  convexClient,
  knownError,
  routineBody,
  routineShape,
  signedProof,
  toolError,
  toolJson,
} from "./toolHelpers.js";

export function registerTaskTools(server: McpServer): void {
server.registerTool(
  "whoami",
  {
    title: "Who am I",
    description:
      "Returns the Manager users.role for the Clerk user in the verified OAuth token. Does not accept a user id.",
    inputSchema: z.object({}),
  },
  async (_args, ctx) => {
    const clerkUserId = clerkUserIdFromAuthInfo(ctx.http?.authInfo);
    if (!clerkUserId) return toolError("User required");
    const lookup = await lookupMcpRole(clerkUserId);
    if (lookup.kind === "misconfigured") return toolError(lookup.message);
    return toolJson({ role: lookup.role, clerkUserId });
  },
);

server.registerTool(
  "list_tasks",
  {
    title: "List tasks",
    description:
      "Lists tasks owned by the signed-in user. Does not accept a user id. Pass section to match a board tab: quests, daily, weekly, monthly, or events. Omit section for the full list.",
    inputSchema: z.object({
      section: z.enum(["quests", "daily", "weekly", "monthly", "events"]).optional(),
      timezone: z.string().optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpTasks.list, {
          ...signed.proof,
          section: args.section,
          timezone: args.timezone,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not list tasks"));
    }
  },
);

server.registerTool(
  "get_task",
  {
    title: "Get task",
    description:
      "Reads one task by id for the signed-in user, including its board section. Returns null when the task is deleted, finished, or in a group the user cannot read.",
    inputSchema: z.object({ id: z.string() }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpTasks.get, {
          ...signed.proof,
          id: args.id as Id<"tasks">,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not get task"));
    }
  },
);

server.registerTool(
  "create_task",
  {
    title: "Create task",
    description:
      "Creates a checkable task for the signed-in user. A visit, lesson, meeting, or appointment is a calendar event, not a task: do not call this for one. A planned time does not make a chore into an event; dishes at 19:00 stay a task. Booking, preparing, or paying for an event is still a task. recurrence is none (a quest), daily, weekly, monthly, or interval. For interval pass every and everyUnit (days or weeks); every 2 weeks is every=2, everyUnit=weeks. waiting with waitingReason blocks the checkbox. remindAt is an absolute instant; remindMinutes is a time of day for a routine. A planned day is not a deadline. Do not create a task for a summary.",
    inputSchema: z.object({
      title: z.string(),
      notes: z.string().optional(),
      plannedOn: z.number().optional(),
      plannedTime: z.number().int().min(0).max(1439).optional(),
      dueAt: z.number().optional(),
      location: z.string().optional(),
      deadlineAt: z.number().optional(),
      remindAt: z.number().optional(),
      priority: z.string().optional(),
      priorityRank: z.number().optional(),
      overduePolicy: z.string().optional(),
      presentation: z.enum(["check", "row", "card"]).optional(),
      ...routineShape,
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpTasks.create, {
          ...signed.proof,
          title: args.title,
          notes: args.notes,
          plannedOn: args.plannedOn,
          plannedTime: args.plannedTime,
          dueAt: args.dueAt,
          location: args.location,
          deadlineAt: args.deadlineAt,
          remindAt: args.remindAt,
          priority: args.priority,
          priorityRank: args.priorityRank,
          overduePolicy: args.overduePolicy,
          presentation: args.presentation,
          ...routineBody(args),
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create task"));
    }
  },
);

server.registerTool(
  "update_task",
  {
    title: "Update task",
    description:
      "Updates one of the signed-in user's tasks. Refuses a title that is a visit, lesson, meeting, or appointment; those belong on the calendar. A planned day is not a deadline; never copy one into deadlineAt. Do not create a task for a summary.",
    inputSchema: z.object({
      id: z.string(),
      title: z.string().optional(),
      notes: z.string().optional(),
      plannedOn: z.number().optional(),
      plannedTime: z.number().int().min(0).max(1439).optional(),
      dueAt: z.number().optional(),
      location: z.string().optional(),
      deadlineAt: z.number().optional(),
      remindAt: z.number().optional(),
      priority: z.string().optional(),
      priorityRank: z.number().optional(),
      overduePolicy: z.string().optional(),
      presentation: z.enum(["check", "row", "card"]).optional(),
      done: z.boolean().optional(),
      ...routineShape,
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpTasks.update, {
          ...signed.proof,
          id: args.id as Id<"tasks">,
          title: args.title,
          notes: args.notes,
          plannedOn: args.plannedOn,
          plannedTime: args.plannedTime,
          dueAt: args.dueAt,
          location: args.location,
          deadlineAt: args.deadlineAt,
          remindAt: args.remindAt,
          priority: args.priority,
          priorityRank: args.priorityRank,
          overduePolicy: args.overduePolicy,
          presentation: args.presentation,
          done: args.done,
          ...routineBody(args),
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not update task"));
    }
  },
);

server.registerTool(
  "complete_task",
  {
    title: "Complete task",
    description: "Marks one of the signed-in user's tasks done.",
    inputSchema: z.object({
      id: z.string(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpTasks.complete, {
          ...signed.proof,
          id: args.id as Id<"tasks">,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not complete task"));
    }
  },
);

server.registerTool(
  "reopen_task",
  {
    title: "Reopen task",
    description: "Marks one of the signed-in user's tasks not done (reopens it).",
    inputSchema: z.object({
      id: z.string(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpTasks.reopen, {
          ...signed.proof,
          id: args.id as Id<"tasks">,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not reopen task"));
    }
  },
);

server.registerTool(
  "set_task_waiting",
  {
    title: "Set task waiting",
    description:
      "Blocks a task until it is unblocked. The reason is shown in the UI. A waiting task cannot be completed.",
    inputSchema: z.object({
      id: z.string(),
      reason: z.string(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpTasks.setWaiting, {
          ...signed.proof,
          id: args.id as Id<"tasks">,
          waiting: true,
          reason: args.reason,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not mark the task waiting"));
    }
  },
);

server.registerTool(
  "unblock_task",
  {
    title: "Unblock task",
    description:
      "Clears the waiting state so the task can be checked. An optional note is appended to the task notes.",
    inputSchema: z.object({
      id: z.string(),
      note: z.string().optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpTasks.setWaiting, {
          ...signed.proof,
          id: args.id as Id<"tasks">,
          waiting: false,
          reason: args.note,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not unblock the task"));
    }
  },
);

server.registerTool(
  "delete_task",
  {
    title: "Delete task",
    description: "Deletes one of the signed-in user's tasks.",
    inputSchema: z.object({
      id: z.string(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpTasks.remove, {
          ...signed.proof,
          id: args.id as Id<"tasks">,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not delete task"));
    }
  },
);

server.registerTool(
  "create_recurrence",
  {
    title: "Create recurrence",
    description:
      "Creates a recurring series of checkable tasks. behavior is required: replace keeps one open occurrence (dishes), stack leaves every period open (journal). Do not use this for a repeating visit, lesson, meeting, or appointment. The planned day is never a deadline.",
    inputSchema: z.object({
      behavior: z.enum(["replace", "stack"]),
      cadence: z.string(),
      timezone: z.string(),
      title: z.string(),
      notes: z.string().optional(),
      plannedTime: z.number().int().min(0).max(1439).optional(),
      location: z.string().optional(),
      priority: z.string().optional(),
      overduePolicy: z.string().optional(),
      presentation: z.enum(["check", "row", "card"]).optional(),
      resourceEffect: z
        .object({ resourceId: z.string(), delta: z.number() })
        .optional(),
      anchorOn: z.number().optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.createRecurrenceTool, {
          ...signed.proof,
          ...args,
          resourceEffect: args.resourceEffect
            ? {
                resourceId: args.resourceEffect.resourceId as Id<"resources">,
                delta: args.resourceEffect.delta,
              }
            : undefined,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create recurrence"));
    }
  },
);

server.registerTool(
  "list_recurrences",
  {
    title: "List recurrences",
    description: "Lists the signed-in user's recurring series and mints due occurrences.",
    inputSchema: z.object({}),
  },
  async (_args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.listRecurrencesTool, signed.proof),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not list recurrences"));
    }
  },
);

}
