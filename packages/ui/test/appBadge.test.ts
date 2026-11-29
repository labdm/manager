import { afterEach, describe, expect, it, vi } from "vitest";
import { badgeValue, readBadgePolicy, supportsAppBadge, syncAppBadge, writeBadgePolicy } from "../src/appBadge";

const original = {
  setAppBadge: (navigator as unknown as { setAppBadge?: unknown }).setAppBadge,
  clearAppBadge: (navigator as unknown as { clearAppBadge?: unknown }).clearAppBadge,
  stored: window.localStorage.getItem("manager.badgePolicy"),
};

afterEach(() => {
  if (original.setAppBadge === undefined) Reflect.deleteProperty(navigator, "setAppBadge");
  else Object.defineProperty(navigator, "setAppBadge", { configurable: true, value: original.setAppBadge });
  if (original.clearAppBadge === undefined) Reflect.deleteProperty(navigator, "clearAppBadge");
  else Object.defineProperty(navigator, "clearAppBadge", { configurable: true, value: original.clearAppBadge });
  if (original.stored === null) window.localStorage.removeItem("manager.badgePolicy");
  else window.localStorage.setItem("manager.badgePolicy", original.stored);
  vi.restoreAllMocks();
});

describe("app icon badge", () => {
  it("uses one documented policy for the single device badge", () => {
    const counts = { tasks: 3, messages: 2 };
    expect(badgeValue(counts, "total")).toBe(5);
    expect(badgeValue(counts, "messages")).toBe(2);
    expect(badgeValue(counts, "tasks")).toBe(3);
    expect(badgeValue(counts, "off")).toBe(0);
  });

  it("persists the chosen policy", () => {
    writeBadgePolicy("messages");
    expect(readBadgePolicy()).toBe("messages");
    writeBadgePolicy("total");
  });

  it("does nothing when badging is unavailable", async () => {
    Reflect.deleteProperty(navigator, "setAppBadge");
    Reflect.deleteProperty(navigator, "clearAppBadge");
    expect(supportsAppBadge()).toBe(false);
    await expect(syncAppBadge({ tasks: 1, messages: 1 }, "total")).resolves.toBeUndefined();
  });

  it("clears the badge for a zero count", async () => {
    const setAppBadge = vi.fn().mockResolvedValue(undefined);
    const clearAppBadge = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "setAppBadge", { configurable: true, value: setAppBadge });
    Object.defineProperty(navigator, "clearAppBadge", { configurable: true, value: clearAppBadge });
    expect(supportsAppBadge()).toBe(true);

    await syncAppBadge({ tasks: 2, messages: 1 }, "total");
    expect(setAppBadge).toHaveBeenCalledWith(3);

    await syncAppBadge({ tasks: 0, messages: 0 }, "off");
    expect(clearAppBadge).toHaveBeenCalled();
  });

  it("never throws when the OS refuses a badge", async () => {
    Object.defineProperty(navigator, "setAppBadge", {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error("denied")),
    });
    Object.defineProperty(navigator, "clearAppBadge", {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
    await expect(syncAppBadge({ tasks: 1, messages: 0 }, "tasks")).resolves.toBeUndefined();
  });
});
