export type PushMessageInput = {
  title: string;
  body: string;
  url: string;
  requestId: string;
  requestedAt: number;
  sentAt: number;
};

export type PushTiming = Pick<PushMessageInput, "requestId" | "requestedAt" | "sentAt">;

/** Reminders stay with the push service for a day so an undelivered one is not dropped. */
export const REMINDER_TTL_SECONDS = 24 * 60 * 60;

export function pushTtlSeconds(kind: "test" | "reminder" | "invite"): number {
  if (kind === "test") return 60;
  if (kind === "reminder") return REMINDER_TTL_SECONDS;
  return 300;
}

/**
 * Build a Web Push payload that is native-declarative on WebKit and still
 * understandable by the original service worker handler.
 *
 * WebKit displays messages with `web_push: 8030` itself, without starting the
 * service worker. Older browsers fall back to the legacy top-level fields and
 * our service worker reads the same notification description either way.
 */
export function buildPushPayload(input: PushMessageInput): string {
  const timing: PushTiming = {
    requestId: input.requestId,
    requestedAt: input.requestedAt,
    sentAt: input.sentAt,
  };
  const notification = {
    title: input.title,
    body: input.body,
    navigate: input.url,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url: input.url, timing },
  };
  return JSON.stringify({
    web_push: 8030,
    notification,
    title: input.title,
    body: input.body,
    url: input.url,
    timing,
  });
}
