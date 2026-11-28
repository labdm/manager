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

export type PushCapability = {
  supported: boolean;
  /** iOS/iPadOS Safari tab: the app must be launched from a Home Screen icon. */
  needsInstall: boolean;
  permissionDenied: boolean;
};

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
    supported: hasNotification && hasServiceWorker && hasPushManager,
    needsInstall: isIos() && !isStandalone() && !hasNotification,
    permissionDenied: hasNotification && window.Notification.permission === "denied",
  };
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

/** Must run from a click or tap. iOS only delivers push to an installed Home Screen app. */
export async function subscribeToPush(publicKey: string): Promise<PushRegistration> {
  if (!publicKey) throw new Error("Notifications are not configured");
  const capability = pushCapability();
  if (!capability.supported) {
    throw new Error(
      capability.needsInstall
        ? "Add Manager to your Home Screen to enable notifications"
        : "This browser cannot receive notifications",
    );
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked");
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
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
