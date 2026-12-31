import { z } from "zod";
import { api } from "@manager/backend/convex/_generated/api";
import type { Id } from "@manager/backend/convex/_generated/dataModel";

import type { McpServer } from "@modelcontextprotocol/server";
import {
  convexClient,
  knownError,
  signedProof,
  toolError,
  toolJson,
} from "./toolHelpers.js";

export function registerBoardTools(server: McpServer): void {
server.registerTool(
  "get_slice",
  {
    title: "Get Home slice",
    description:
      "Returns the Home rail, the current tab's tasks, progressions, quests, alerts and questions for a timezone.",
    inputSchema: z.object({
      tab: z.enum(["tasks", "daily", "weekly", "monthly", "events"]),
      viewId: z.string().optional(),
      timezone: z.string(),
      groupId: z.string().optional(),
      eventId: z.string().optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.getSlice, {
          ...signed.proof,
          tab: args.tab,
          viewId: args.viewId as Id<"views"> | undefined,
          timezone: args.timezone,
          groupId: args.groupId as Id<"spaces"> | undefined,
          eventId: args.eventId as Id<"events"> | undefined,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not get slice"));
    }
  },
);

server.registerTool(
  "create_view",
  {
    title: "Create view",
    description:
      "Installs a catalog template by slug, enables a computed view by key (new, high, today), or creates a custom view with a title.",
    inputSchema: z.object({
      slug: z.string().optional(),
      key: z.string().optional(),
      title: z.string().optional(),
      icon: z.string().optional(),
      color: z.string().optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.createViewTool, {
          ...signed.proof,
          ...args,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create view"));
    }
  },
);

server.registerTool(
  "attach",
  {
    title: "Attach subject to target",
    description:
      "Links a task, progression, quest, event or category to a category, event, quest, progression or space. A second attachment is allowed.",
    inputSchema: z.object({
      subjectType: z.string(),
      subjectId: z.string(),
      targetType: z.string(),
      targetId: z.string(),
      role: z.enum(["primary", "extra"]).optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.attachTool, {
          ...signed.proof,
          ...args,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not attach"));
    }
  },
);

server.registerTool(
  "detach",
  {
    title: "Detach",
    description: "Soft-deletes an attachment without deleting the subject.",
    inputSchema: z.object({ attachmentId: z.string() }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.detachTool, {
          ...signed.proof,
          attachmentId: args.attachmentId as Id<"attachments">,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not detach"));
    }
  },
);

const pinSchemas = {
  viewId: z.string(),
  subjectType: z.string(),
  subjectId: z.string(),
};
const pinBody = (args: {
  viewId: string;
  subjectType: string;
  subjectId: string;
}) => ({
  viewId: args.viewId as Id<"views">,
  subjectType: args.subjectType,
  subjectId: args.subjectId,
});

server.registerTool(
  "pin",
  {
    title: "Pin to view",
    description: "Sorts a subject first in one view without changing its priority or date.",
    inputSchema: z.object(pinSchemas),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.pinTool, {
          ...signed.proof,
          ...pinBody(args),
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not pin"));
    }
  },
);

server.registerTool(
  "unpin",
  {
    title: "Unpin from view",
    description: "Removes a pin from one view.",
    inputSchema: z.object(pinSchemas),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.unpinTool, {
          ...signed.proof,
          ...pinBody(args),
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not unpin"));
    }
  },
);

for (const mode of ["include", "exclude"] as const) {
  server.registerTool(
    mode,
    {
      title: mode === "include" ? "Include in view" : "Exclude from view",
      description:
        mode === "include"
          ? "Adds a subject to a computed view without changing its fields."
          : "Hides a subject from a computed view without deleting it.",
      inputSchema: z.object(pinSchemas),
    },
    async (args, ctx) => {
      const signed = await signedProof(ctx.http?.authInfo);
      if (signed.kind !== "ok") return toolError(signed.text);
      try {
        const fn =
          mode === "include"
            ? api.mcpBoard.includeTool
            : api.mcpBoard.excludeTool;
        return toolJson(
          await convexClient().mutation(fn, {
            ...signed.proof,
            ...pinBody(args),
          }),
        );
      } catch (error) {
        return toolError(knownError(error, `Could not ${mode}`));
      }
    },
  );
}

server.registerTool(
  "create_progression",
  {
    title: "Create progression",
    description: "Creates a meter or step track shown as a bar in the Home column.",
    inputSchema: z.object({
      title: z.string(),
      mode: z.enum(["meter", "steps"]).optional(),
      target: z.number(),
      unit: z.string().optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.createProgressionTool, {
          ...signed.proof,
          ...args,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create progression"));
    }
  },
);

server.registerTool(
  "log_progress",
  {
    title: "Log progress",
    description: "Adds an amount to a meter progression.",
    inputSchema: z.object({
      progressionId: z.string(),
      amount: z.number(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.logProgressTool, {
          ...signed.proof,
          progressionId: args.progressionId as Id<"progressions">,
          amount: args.amount,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not log progress"));
    }
  },
);

server.registerTool(
  "create_quest",
  {
    title: "Create quest",
    description:
      "Creates a chain of checkable tasks. Steps are added with add_quest_step. A visit, lesson, meeting, or appointment is not a step.",
    inputSchema: z.object({
      title: z.string(),
      status: z.string().optional(),
      scripting: z.string().optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.createQuestTool, {
          ...signed.proof,
          ...args,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create quest"));
    }
  },
);

server.registerTool(
  "add_quest_step",
  {
    title: "Add quest step",
    description:
      "Adds a task as a quest step. Later steps start locked and unlock when the available step is completed.",
    inputSchema: z.object({
      questId: z.string(),
      taskId: z.string(),
      position: z.number().optional(),
      gate: z.enum(["available", "locked"]).optional(),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.addQuestStepTool, {
          ...signed.proof,
          questId: args.questId as Id<"quests">,
          taskId: args.taskId as Id<"tasks">,
          position: args.position,
          gate: args.gate,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not add quest step"));
    }
  },
);

server.registerTool(
  "create_question",
  {
    title: "Create question",
    description: "Creates an open question with options. Not a task and has no checkbox.",
    inputSchema: z.object({
      prompt: z.string(),
      options: z.array(
        z.object({
          id: z.string().optional(),
          label: z.string(),
          effect: z.any().optional(),
        }),
      ),
    }),
  },
  async (args, ctx) => {
    const signed = await signedProof(ctx.http?.authInfo);
    if (signed.kind !== "ok") return toolError(signed.text);
    try {
      return toolJson(
        await convexClient().mutation(api.mcpBoard.createQuestionTool, {
          ...signed.proof,
          ...args,
        }),
      );
    } catch (error) {
      return toolError(knownError(error, "Could not create question"));
    }
  },
);

}
