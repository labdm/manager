import { z } from "zod";
import { CALENDAR_TASK_REFUSALS } from "@manager/backend/convex/lib/calendarKind";
import type { Id } from "@manager/backend/convex/_generated/dataModel";
import { ConvexHttpClient } from "convex/browser";
import {
  clerkUserIdFromAuthInfo,
  convexDeploymentUrl,
  mcpRoleProof,
} from "./mcp-auth.js";

const NO_STORE = { "Cache-Control": "no-store" };

const KNOWN_TOOL_ERRORS = [
  "MCP_ROLE_SECRET is not set",
  "CLERK_FRONTEND_API_URL is not set",
  "CLERK_FRONTEND_API_URL must not have a trailing slash",
  "CONVEX_URL is not set",
  "Admin required",
  "User required",
  "Task not found",
  "Title is required",
  "Invalid dueAt",
  "Invalid plannedOn",
  "Invalid plannedTime",
  "Invalid deadlineAt",
  "Invalid remindAt",
  "Invalid priorityRank",
  "Invalid overduePolicy",
  "Invalid origin",
  "Invalid presentation",
  "Invalid quantity",
  "Invalid lowAt",
  "Invalid delta",
  "Resource not found",
  "Invalid behavior",
  "Unsupported cadence",
  "Invalid timezone",
  "Invalid epoch",
  "Invalid tab",
  "Invalid computed key",
  "Unknown template",
  "Invalid subject type",
  "Invalid target type",
  "Invalid role",
  "Invalid override mode",
  "Home cannot be deleted",
  "View not found",
  "Attachment not found",
  "Progression not found",
  "Quest not found",
  "Question not found",
  "Question answered",
  "Unknown option",
  "Options are required",
  "Invalid amount",
  "Invalid target",
  "Invalid gate",
  "Invalid quest status",
  "Recurrence not found",
  "Default group not found",
  "Group not found",
  "Group write denied",
  "Invite permission required",
  "Invalid email",
  "Invite not found",
  "Invite already answered",
  "Name is required",
  "Invalid cadence",
  "Invalid anchorOn",
  "Task is waiting",
  "Waiting reason is required",
  "Invalid routine",
  "Invalid remindMinutes",
  "No push subscription",
  "Invalid push subscription",
  ...CALENDAR_TASK_REFUSALS,
] as const;

export function misconfigured(message: string): Response {
  return Response.json({ error: message }, { status: 503, headers: NO_STORE });
}

export function toolError(text: string) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text }],
  };
}

export function toolJson(value: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value) }],
  };
}

export function knownError(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : "";
  for (const known of KNOWN_TOOL_ERRORS) {
    if (message.includes(known)) return known;
  }
  return fallback;
}

export const routingTriggerSchema = z.union([
  z.object({
    type: z.literal("cron"),
    cadence: z.enum(["daily", "weekly", "monthly"]),
    timezone: z.string(),
    anchorOn: z.number(),
  }),
  z.object({
    type: z.literal("state"),
    subjectType: z.enum(["task", "resource", "questStep"]),
    event: z.enum(["completed", "reopened", "deleted", "low"]),
  }),
]);

export const routingExecutionSchema = z.union([
  z.object({
    type: z.literal("createTask"),
    title: z.string(),
    notes: z.string().optional(),
    plannedOn: z.number().optional(),
  }),
  z.object({
    type: z.literal("logProgress"),
    progressionId: z.string(),
    amount: z.number(),
  }),
  z.object({
    type: z.literal("createMessage"),
    title: z.string(),
    body: z.string().optional(),
  }),
  z.object({
    type: z.literal("resourceDelta"),
    resourceId: z.string(),
    delta: z.number(),
  }),
  z.object({
    type: z.literal("addQuestStep"),
    questId: z.string(),
    title: z.string(),
    gate: z.string().optional(),
  }),
]);

export type RoutingExecution = z.infer<typeof routingExecutionSchema>;

export function routingExecutionBody(execution: RoutingExecution) {
  if (execution.type === "logProgress") {
    return {
      ...execution,
      progressionId: execution.progressionId as Id<"progressions">,
    };
  }
  if (execution.type === "resourceDelta") {
    return {
      ...execution,
      resourceId: execution.resourceId as Id<"resources">,
    };
  }
  if (execution.type === "addQuestStep") {
    return { ...execution, questId: execution.questId as Id<"quests"> };
  }
  return execution;
}

export const routineShape = {
  recurrence: z.enum(["none", "daily", "weekly", "monthly", "interval"]).optional(),
  every: z.number().int().min(1).max(366).optional(),
  everyUnit: z.enum(["days", "weeks"]).optional(),
  waiting: z.boolean().optional(),
  waitingReason: z.string().optional(),
  remindMinutes: z.number().int().min(0).max(1439).optional(),
  timezone: z.string().optional(),
};

export function routineBody(args: {
  recurrence?: "none" | "daily" | "weekly" | "monthly" | "interval";
  every?: number;
  everyUnit?: "days" | "weeks";
  waiting?: boolean;
  waitingReason?: string;
  remindMinutes?: number;
  timezone?: string;
}) {
  const interval = args.recurrence === "interval" || args.every !== undefined;
  return {
    ...(interval
      ? {
          routineKind: "interval" as const,
          intervalEvery: args.every,
          intervalUnit: args.everyUnit,
        }
      : args.recurrence
        ? { routineKind: args.recurrence }
        : {}),
    ...(args.waiting !== undefined ? { waiting: args.waiting } : {}),
    ...(args.waitingReason !== undefined ? { waitingReason: args.waitingReason } : {}),
    ...(args.remindMinutes !== undefined ? { remindMinutes: args.remindMinutes } : {}),
    ...(args.timezone !== undefined ? { timezone: args.timezone } : {}),
  };
}

export function convexClient(): ConvexHttpClient {
  return new ConvexHttpClient(convexDeploymentUrl());
}

export async function signedProof(authInfo: Parameters<typeof clerkUserIdFromAuthInfo>[0]) {
  const clerkUserId = clerkUserIdFromAuthInfo(authInfo);
  if (!clerkUserId) return { kind: "error" as const, text: "User required" };
  const proof = await mcpRoleProof(clerkUserId);
  if (proof.kind !== "ok") return { kind: "error" as const, text: proof.message };
  return {
    kind: "ok" as const,
    proof: {
      clerkUserId: proof.clerkUserId,
      expiresAt: proof.expiresAt,
      signature: proof.signature,
    },
  };
}

