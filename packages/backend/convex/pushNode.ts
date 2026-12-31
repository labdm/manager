"use node";

// Static import so `convex deploy` bundles this package. `createRequire`
// left a runtime `require("web-push")` that the Convex Node analyzer could
// not resolve (`Cannot find module 'web-push'`).
import { sendNotification, setVapidDetails } from "web-push";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { buildPushPayload, pushTtlSeconds } from "./lib/pushPayload";

function statusCode(error: unknown): number {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const value = error.statusCode;
    return typeof value === "number" ? value : 0;
  }
  return 0;
}

function errorLabel(error: unknown): string {
  const status = statusCode(error);
  if (status === 404 || status === 410) return "subscription_gone";
  if (status > 0) return `http_${status}`;
  if (error instanceof Error && error.name) return error.name;
  return "unknown_error";
}

function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "invalid_endpoint";
  }
}

/** Sends a Web Push message with timing logs and an urgency/TTL suited to visible reminders. */
export const sendToUser = internalAction({
  args: {
    userId: v.id("users"),
    title: v.string(),
    body: v.string(),
    url: v.string(),
    kind: v.union(
      v.literal("test"),
      v.literal("reminder"),
      v.literal("invite"),
    ),
    requestId: v.string(),
    requestedAt: v.number(),
    taskId: v.optional(v.id("tasks")),
    remindAt: v.optional(v.number()),
    reminderAttemptAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const actionStartedAt = Date.now();
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT;
    const missing = [
      !publicKey && "VAPID_PUBLIC_KEY",
      !privateKey && "VAPID_PRIVATE_KEY",
      !subject && "VAPID_SUBJECT",
    ].filter((name): name is string => Boolean(name));
    const reminder =
      args.kind === "reminder" && args.taskId !== undefined && args.remindAt !== undefined
        ? { taskId: args.taskId, remindAt: args.remindAt }
        : null;
    const release = reminder
      ? { ...reminder, attemptAt: args.reminderAttemptAt ?? 0 }
      : null;
    if (missing.length > 0) {
      console.warn(
        "push_timing",
        JSON.stringify({
          kind: args.kind,
          requestId: args.requestId,
          requestedAt: args.requestedAt,
          actionStartedAt,
          scheduleDelayMs: actionStartedAt - args.requestedAt,
          skipped: "vapid_not_configured",
          missing,
        }),
      );
      if (release) {
        await ctx.runMutation(internal.push.releaseReminderAttempt, release);
      }
      return { sent: 0, skipped: "vapid_not_configured" as const };
    }
    setVapidDetails(subject!, publicKey!, privateKey!);

    const subs = await ctx.runQuery(internal.push.listForUser, { userId: args.userId });
    const queryFinishedAt = Date.now();
    const sentAt = Date.now();
    const payload = buildPushPayload({
      title: args.title,
      body: args.body,
      url: args.url,
      requestId: args.requestId,
      requestedAt: args.requestedAt,
      sentAt,
    });
    // Send in parallel with a socket timeout so one stalled push service
    // cannot outlive the five-minute reminder attempt lock and get resent
    // by the next pass while still in flight.
    type SendResult = { host: string; status: string; durationMs: number };
    const results: SendResult[] = await Promise.all(
      subs.map(async (sub): Promise<SendResult> => {
        const startedAt = Date.now();
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
            {
              TTL: pushTtlSeconds(args.kind),
              urgency: "high",
              timeout: 30_000,
            },
          );
          return {
            host: endpointHost(sub.endpoint),
            status: "accepted",
            durationMs: Date.now() - startedAt,
          };
        } catch (error) {
          const status = statusCode(error);
          if (status === 404 || status === 410) {
            await ctx.runMutation(internal.push.removeSubscription, { id: sub.id });
          }
          return {
            host: endpointHost(sub.endpoint),
            status: errorLabel(error),
            durationMs: Date.now() - startedAt,
          };
        }
      }),
    );
    const finishedAt = Date.now();
    const sent = results.filter((result) => result.status === "accepted").length;
    if (reminder) {
      if (sent > 0) {
        await ctx.runMutation(internal.push.markReminderAccepted, reminder);
      } else if (release) {
        await ctx.runMutation(internal.push.releaseReminderAttempt, release);
      }
    }
    console.info(
      "push_timing",
      JSON.stringify({
        kind: args.kind,
        requestId: args.requestId,
        requestedAt: args.requestedAt,
        actionStartedAt,
        queryFinishedAt,
        sentAt,
        finishedAt,
        scheduleDelayMs: actionStartedAt - args.requestedAt,
        queryDurationMs: queryFinishedAt - actionStartedAt,
        sendDurationMs: finishedAt - sentAt,
        subscriptionCount: subs.length,
        sent,
        results,
      }),
    );
    return { sent, results };
  },
});
