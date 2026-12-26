import { describe, expect, it } from "vitest";
import { buildPushPayload, pushTtlSeconds, REMINDER_TTL_SECONDS } from "../convex/lib/pushPayload";

describe("buildPushPayload", () => {
  it("uses the declarative format with a legacy fallback", () => {
    const payload = JSON.parse(
      buildPushPayload({
        title: "Manager",
        body: "Test notification",
        url: "/?task=123",
        requestId: "test-1",
        requestedAt: 1000,
        sentAt: 1200,
      }),
    );

    expect(payload.web_push).toBe(8030);
    expect(payload.notification).toMatchObject({
      title: "Manager",
      body: "Test notification",
      navigate: "/?task=123",
    });
    expect(payload.notification.data).toEqual({
      url: "/?task=123",
      timing: { requestId: "test-1", requestedAt: 1000, sentAt: 1200 },
    });
    expect(payload.title).toBe("Manager");
    expect(payload.body).toBe("Test notification");
    expect(payload.url).toBe("/?task=123");
  });

  it("keeps an undelivered reminder for a day", () => {
    expect(REMINDER_TTL_SECONDS).toBeGreaterThanOrEqual(24 * 60 * 60);
    expect(pushTtlSeconds("reminder")).toBe(REMINDER_TTL_SECONDS);
    expect(pushTtlSeconds("test")).toBe(60);
  });
});
