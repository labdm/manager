import { afterEach, describe, expect, it, vi } from "vitest";
import { isIos, pushCapability, subscribeToPush } from "../src/pushClient";

const original = {
  userAgent: navigator.userAgent,
  Notification: window.Notification,
  PushManager: (window as unknown as { PushManager?: unknown }).PushManager,
  serviceWorker: (navigator as unknown as { serviceWorker?: unknown }).serviceWorker,
  pushManager: (window as unknown as { pushManager?: unknown }).pushManager,
  maxTouchPoints: navigator.maxTouchPoints,
  standalone: (navigator as Navigator & { standalone?: boolean }).standalone,
};

function setIosSafariTab() {
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
  });
  Reflect.deleteProperty(window, "Notification");
  Reflect.deleteProperty(window, "PushManager");
  Reflect.deleteProperty(navigator, "serviceWorker");
}

afterEach(() => {
  Object.defineProperty(navigator, "userAgent", { configurable: true, value: original.userAgent });
  Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: original.maxTouchPoints });
  if (original.Notification === undefined) Reflect.deleteProperty(window, "Notification");
  else Object.defineProperty(window, "Notification", { configurable: true, value: original.Notification });
  if (original.PushManager === undefined) Reflect.deleteProperty(window, "PushManager");
  else Object.defineProperty(window, "PushManager", { configurable: true, value: original.PushManager });
  if (original.serviceWorker === undefined) Reflect.deleteProperty(navigator, "serviceWorker");
  else Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: original.serviceWorker });
  if (original.standalone === undefined) Reflect.deleteProperty(navigator, "standalone");
  else Object.defineProperty(navigator, "standalone", { configurable: true, value: original.standalone });
  if (original.pushManager === undefined) Reflect.deleteProperty(window, "pushManager");
  else Object.defineProperty(window, "pushManager", { configurable: true, value: original.pushManager });
  vi.restoreAllMocks();
});

describe("push capability", () => {
  it("reports that an iOS Safari tab needs a Home Screen install", async () => {
    setIosSafariTab();
    expect(pushCapability()).toMatchObject({ supported: false, needsInstall: true });
    await expect(subscribeToPush("test-key")).rejects.toThrow(/Home Screen/);
  });

  it("detects an iPadOS desktop-mode user agent", () => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15",
    });
    Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 5 });
    expect(isIos()).toBe(true);
  });

  it("does not treat undefined API properties as supported", async () => {
    setIosSafariTab();
    Object.defineProperty(window, "Notification", { configurable: true, value: undefined });
    Object.defineProperty(window, "PushManager", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: undefined });
    expect(pushCapability().supported).toBe(false);
    await expect(subscribeToPush("test-key")).rejects.toThrow(/Home Screen/);
  });

  it("succeeds when the same iOS device runs as an installed web app", async () => {
    setIosSafariTab();
    Object.defineProperty(navigator, "standalone", { configurable: true, value: true });
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: { permission: "granted", requestPermission: vi.fn().mockResolvedValue("granted") },
    });
    Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
    const subscribe = vi.fn().mockResolvedValue({
      endpoint: "https://web.push.apple.com/test",
      toJSON: () => ({
        endpoint: "https://web.push.apple.com/test",
        keys: { p256dh: "p", auth: "a" },
      }),
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { ready: Promise.resolve({ pushManager: { getSubscription: vi.fn().mockResolvedValue(null), subscribe } }) },
    });

    expect(pushCapability().supported).toBe(true);
    await expect(subscribeToPush("test-key")).resolves.toMatchObject({
      endpoint: "https://web.push.apple.com/test",
    });
    expect(subscribe).toHaveBeenCalled();
  });

  it("reports granted and denied permission separately from API support", () => {
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: { permission: "granted", requestPermission: vi.fn() },
    });
    Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
    expect(pushCapability()).toMatchObject({ supported: true, permission: "granted" });

    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: { permission: "denied", requestPermission: vi.fn() },
    });
    expect(pushCapability()).toMatchObject({ supported: true, permission: "denied" });
  });

  it("uses window.pushManager when ITP evicts the service worker", async () => {
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: { permission: "granted", requestPermission: vi.fn().mockResolvedValue("granted") },
    });
    Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
    Reflect.deleteProperty(navigator, "serviceWorker");
    const subscribe = vi.fn().mockResolvedValue({
      endpoint: "https://web.push.apple.com/direct",
      toJSON: () => ({
        endpoint: "https://web.push.apple.com/direct",
        keys: { p256dh: "p", auth: "a" },
      }),
    });
    Object.defineProperty(window, "pushManager", {
      configurable: true,
      value: { getSubscription: vi.fn().mockResolvedValue(null), subscribe },
    });

    await expect(subscribeToPush("test-key")).resolves.toMatchObject({
      endpoint: "https://web.push.apple.com/direct",
    });
    expect(subscribe).toHaveBeenCalled();
  });
});
