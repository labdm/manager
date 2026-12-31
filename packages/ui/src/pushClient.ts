import { useEffect, useState } from "react";

export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const userAgent = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(userAgent)) return true;
  // iPadOS 13+ reports a desktop Mac user agent. Touch points distinguish it
  // from a real Mac, which is relevant because iOS Web Push has different rules.
  return /Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1;
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.("(display-mode: standalone)").matches === true || nav.standalone === true;
}

export type PushPermission = "granted" | "denied" | "default" | "unavailable";

export type PushCapability = {
  /** Browser APIs exist; this does not mean the user granted permission. */
  supported: boolean;
  /** iOS/iPadOS Safari tab: the app must be launched from a Home Screen icon. */
  needsInstall: boolean;
  permission: PushPermission;
};

function currentPermission(): PushPermission {
  if (typeof window === "undefined" || typeof window.Notification === "undefined") return "unavailable";
  const value = window.Notification.permission;
  return value === "granted" || value === "denied" || value === "default" ? value : "default";
}

/**
 * Capability check for the Settings screen. Use value checks, not `in`: some
 * engines expose these APIs as present-but-undefined properties.
 */
export function pushCapability(): PushCapability {
  const hasWindow = typeof window !== "undefined";
  const hasNotification = hasWindow && typeof window.Notification !== "undefined";
  const hasServiceWorker =
    typeof navigator !== "undefined" && typeof navigator.serviceWorker !== "undefined";
  const hasPushManager =
    hasWindow &&
    typeof (window as unknown as { PushManager?: unknown }).PushManager !== "undefined";
  return {
    supported: hasNotification && hasPushManager && (hasServiceWorker || hasWindow),
    needsInstall: isIos() && !isStandalone(),
    permission: currentPermission(),
  };
}

/** Keeps Settings current when permission changes in iOS Settings or Chrome site settings. */
export function usePushCapability(): PushCapability {
  const [capability, setCapability] = useState(pushCapability);

  useEffect(() => {
    const refresh = () => setCapability(pushCapability());
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);

    let status: PermissionStatus | null = null;
    try {
      void navigator.permissions
        ?.query({ name: "notifications" as PermissionName })
        .then((result) => {
          status = result;
          result.addEventListener?.("change", refresh);
        })
        .catch(() => undefined);
    } catch {
      // Permissions API is optional; focus/visibility still refresh the state.
    }

    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      status?.removeEventListener?.("change", refresh);
    };
  }, []);

  return capability;
}

export type PushRegistration = {
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime?: number;
};

export type PushTimingReport = {
  type: "manager:push-timing";
  requestId?: string;
  requestedAt?: number;
  sentAt?: number;
  receivedAt: number;
  shownAt: number;
  networkMs?: number;
  queueMs?: number;
  displayMs: number;
};

/** Reports the last push receipt/display timing from the service worker. */
export function watchPushTimings(onReport: (report: PushTimingReport) => void): () => void {
  if (typeof navigator === "undefined" || !navigator.serviceWorker) return () => undefined;
  const listener = (event: MessageEvent) => {
    const report = event.data as PushTimingReport | undefined;
    if (report?.type === "manager:push-timing") onReport(report);
  };
  navigator.serviceWorker.addEventListener("message", listener);
  return () => navigator.serviceWorker.removeEventListener("message", listener);
}

function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let index = 0; index < raw.length; index += 1) output[index] = raw.charCodeAt(index);
  return output;
}

type PushManagerWindow = Window & { pushManager?: PushManager };

/** WebKit can expose pushManager directly when ITP evicts the service worker. */
async function getPushManager(): Promise<PushManager> {
  const win = window as PushManagerWindow;
  if (win.pushManager) return win.pushManager;
  if (!navigator.serviceWorker) throw new Error("This browser cannot receive notifications");
  return (await navigator.serviceWorker.ready).pushManager;
}

function assertCanSubscribe(): void {
  const capability = pushCapability();
  if (capability.needsInstall) {
    throw new Error("Add Manager to your Home Screen to enable notifications");
  }
  if (!capability.supported) throw new Error("This browser cannot receive notifications");
}

/** Must run from a click or tap. iOS only delivers push to an installed Home Screen app. */
export async function subscribeToPush(publicKey: string): Promise<PushRegistration> {
  if (!publicKey) throw new Error("Notifications are not configured");
  assertCanSubscribe();
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked");
  const manager = await getPushManager();
  const existing = await manager.getSubscription();
  const subscription =
    existing ??
    (await manager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
    throw new Error("Invalid push subscription");
  }
  return {
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    ...(json.expirationTime != null ? { expirationTime: json.expirationTime } : {}),
  };
}

/** Returns the local endpoint after unsubscribing, so Convex can drop it too. */
export async function unsubscribeFromPush(): Promise<string | null> {
  assertCanSubscribe();
  const manager = await getPushManager();
  const subscription = await manager.getSubscription();
  if (!subscription) return null;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  return endpoint;
}

/** Best-effort local endpoint lookup for the Settings state label. */
export async function localPushEndpoint(): Promise<string | null> {
  try {
    assertCanSubscribe();
    const manager = await getPushManager();
    return (await manager.getSubscription())?.endpoint ?? null;
  } catch {
    return null;
  }
}

/** Resolves when `work` settles or after `timeoutMs`, whichever comes first. */
export async function withTimeout(work: Promise<unknown>, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      work.catch(() => undefined),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Unsubscribes only if the current subscription is still `endpoint`. */
async function unsubscribeEndpoint(endpoint: string): Promise<void> {
  assertCanSubscribe();
  const manager = await getPushManager();
  const subscription = await manager.getSubscription();
  if (subscription?.endpoint === endpoint) await subscription.unsubscribe();
}

/**
 * Drops this device's push subscription before sign-out: deletes the saved
 * endpoint server-side and always unsubscribes locally, even when the server
 * call fails. Bounded by a deadline so a hung service-worker lookup or an
 * offline mutation can never block sign-out itself. Steps that would run
 * after the deadline are abandoned instead of continuing in the background,
 * so a slow cleanup cannot remove a subscription created by the next
 * sign-in; useDropPushOnSignOut covers the local unsubscribe in that case.
 */
export async function dropPushSubscriptionBeforeSignOut(
  removeSaved: (endpoint: string) => Promise<unknown>,
  timeoutMs = 3_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const cleanup = (async () => {
    const endpoint = await localPushEndpoint();
    if (!endpoint || Date.now() >= deadline) return;
    try {
      await removeSaved(endpoint);
    } finally {
      if (Date.now() < deadline) {
        await unsubscribeEndpoint(endpoint).catch(() => undefined);
      }
    }
  })();
  await withTimeout(cleanup, timeoutMs);
}

/**
 * Bumped whenever a session starts, so a pending sign-out drop can tell a
 * new sign-in apart from a plain unmount and leave the new session's
 * subscription alone.
 */
let pushSessionGeneration = 0;

/**
 * Covers sign-out paths that bypass the Settings button (the Clerk account
 * menu, session expiry): while signed out, unsubscribe this device locally
 * so the previous account's reminders stop arriving. The saved server row
 * is dropped by the push service returning 410 on the next send, which
 * sendToUser already cleans up. Unmounting does not cancel the drop; a new
 * sign-in does.
 */
export function useDropPushOnSignOut(isSignedIn: boolean | undefined): void {
  useEffect(() => {
    if (isSignedIn) {
      pushSessionGeneration += 1;
      return;
    }
    if (isSignedIn !== false) return;
    const generation = pushSessionGeneration;
    void (async () => {
      const endpoint = await localPushEndpoint();
      if (!endpoint || generation !== pushSessionGeneration) return;
      await unsubscribeEndpoint(endpoint).catch(() => undefined);
    })();
  }, [isSignedIn]);
}
