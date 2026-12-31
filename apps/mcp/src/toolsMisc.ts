import { z } from "zod";
import { api } from "@manager/backend/convex/_generated/api";
import type { Id } from "@manager/backend/convex/_generated/dataModel";

import type { McpServer } from "@modelcontextprotocol/server";
import {
  convexClient,
  knownError,
  routingExecutionBody,
  routingExecutionSchema,
  routingTriggerSchema,
  signedProof,
  toolError,
  toolJson,
} from "./toolHelpers.js";

export function registerMiscTools(server: McpServer): void {
server.registerTool(
  "answer_question",
  {
    title: "Answer question",
    description: "Records the chosen option and removes the question from the open board.",
    inputSchema: z.object({
      questionId: z.string(),
      optionId: z.string(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.answerQuestionTool, {
          ...signed.proof,
          questionId: args.questionId as Id<"questions">,
          optionId: args.optionId,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not answer question"));
    }
  },
);

server.registerTool(
  "create_alert",
  {
    title: "Create alert",
    description:
      "Writes an informational note to the alert band. Use this for summaries; alerts have no checkbox.",
    inputSchema: z.object({
      title: z.string(),
      body: z.string().optional(),
      source: z.enum(["agent", "member"]).optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.createAlertTool, {
          ...signed.proof,
          ...args,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create alert"));
    }
  },
);

server.registerTool(
  "create_resource",
  {
    title: "Create resource",
    description:
      "Tracks stock for a resource. A negative delta on a completed task uses stock; a low quantity raises an alert, never a task.",
    inputSchema: z.object({
      title: z.string(),
      unit: z.string().optional(),
      quantity: z.number(),
      lowAt: z.number().optional(),
      icon: z.string().optional(),
      color: z.string().optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.createResourceTool, {
          ...signed.proof,
          ...args,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create resource"));
    }
  },
);

server.registerTool(
  "list_resources",
  {
    title: "List resources",
    description:
      "Lists the signed-in user's live resources with quantity, unit and low-at threshold.",
    inputSchema: z.object({}),
  },
  async (_args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.listResourcesTool, signed.proof),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not list resources"));
    }
  },
);

server.registerTool(
  "set_task_resource_effect",
  {
    title: "Set task resource effect",
    description:
      "Attaches one stock effect to a task. Use a negative delta to consume stock on completion and a positive delta to add it. Reopening reverses the effect once.",
    inputSchema: z.object({
      taskId: z.string(),
      resourceId: z.string(),
      delta: z.number(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.setTaskResourceEffectTool, {
          ...signed.proof,
          taskId: args.taskId as Id<"tasks">,
          resourceId: args.resourceId as Id<"resources">,
          delta: args.delta,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not set task resource effect"));
    }
  },
);

server.registerTool(
  "create_group",
  {
    title: "Create group",
    description:
      "Creates a group for the signed-in user. The default Personal group already exists and stays the fallback for new items.",
    inputSchema: z.object({
      name: z.string(),
      icon: z.string().optional(),
      color: z.string().optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.createGroupTool, {
          ...signed.proof,
          ...args,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create group"));
    }
  },
);

server.registerTool(
  "invite",
  {
    title: "Invite to group",
    description:
      "Sends an invite to an email for a group. Only an owner, admin, or member with canInvite may invite.",
    inputSchema: z.object({
      groupId: z.string().optional(),
      email: z.string(),
      origin: z.enum(["self", "agent", "member"]).optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.inviteTool, {
          ...signed.proof,
          groupId: args.groupId as Id<"spaces"> | undefined,
          email: args.email,
          origin: args.origin,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not invite"));
    }
  },
);

server.registerTool(
  "create_routing",
  {
    title: "Create routing",
    description:
      "Creates a cron or state-change routing with a typed execution. A createTask execution is refused when the title is a visit, lesson, meeting, or appointment. Cron keys are idempotent per period; state keys use the caller's revision.",
    inputSchema: z.object({
      name: z.string(),
      groupId: z.string().optional(),
      trigger: routingTriggerSchema,
      execution: routingExecutionSchema,
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.createRoutingTool, {
          ...signed.proof,
          name: args.name,
          groupId: args.groupId as Id<"spaces"> | undefined,
          trigger: args.trigger,
          execution: routingExecutionBody(args.execution),
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create routing"));
    }
  },
);

server.registerTool(
  "list_routings",
  {
    title: "List routings",
    description: "Lists the signed-in user's live cron and state routings.",
    inputSchema: z.object({}),
  },
  async (_args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(
          api.mcpBoard.listRoutingsTool,
          signed.proof,
        ),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not list routings"));
    }
  },
);
}
