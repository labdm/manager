const BUILD = "__MANAGER_VERSION__";
const SHA = "__MANAGER_SHA__";
const CACHE = `manager-shell-${BUILD}-${SHA}`;
const SPLASH_SIZES = [[1284,2778],[1179,2556],[1290,2796],[1320,2868],[1170,2532],[1125,2436],[1242,2688],[828,1792],[750,1624],[2048,2732],[1668,2388],[1536,2048],[2732,2048],[2388,1668],[2048,1536]];
const SHELL = [
  "/", "/index.html", "/manifest.webmanifest",
  "/icons/icon-192.png", "/icons/icon-maskable-512.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png",
  ...SPLASH_SIZES.flatMap(([width, height]) => [
    `/splash/splash-${width}x${height}.png`,
    `/splash/splash-dark-${width}x${height}.png`,
  ]),
];
/** Replaced at build time with the hashed Vite asset URLs for offline first paint. */
const ASSETS = "__MANAGER_ASSET_LIST__";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([...SHELL, ...ASSETS]))
      .catch(() => undefined),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/index.html")));
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && url.pathname.startsWith("/assets/")) {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request)),
  );
});

self.addEventListener("push", (event) => {
  let payload = { title: "Manager", body: "", url: "/" };
  try {
    payload = { ...payload, ...(event.data ? event.data.json() : {}) };
  } catch {
    payload.body = event.data ? event.data.text() : "";
  }
  const receivedAt = Date.now();
  // WebKit can display declarative messages without running this handler.
  // When it does run, read the declarative notification first and fall back
  // to the legacy top-level fields used by older deployments.
  const description = payload.notification ?? payload;
  const timing = description.data?.timing ?? payload.timing ?? {};
  const url = description.navigate ?? payload.url ?? "/";
  event.waitUntil(
    self.registration
      .showNotification(description.title || "Manager", {
        body: description.body || "",
        icon: description.icon || "/icons/icon-192.png",
        badge: description.badge || "/icons/icon-192.png",
        data: { url, timing },
      })
      .then(async () => {
        const shownAt = Date.now();
        const report = {
          type: "manager:push-timing",
          requestId: timing.requestId,
          requestedAt: timing.requestedAt,
          sentAt: timing.sentAt,
          receivedAt,
          shownAt,
          networkMs: timing.sentAt ? receivedAt - timing.sentAt : undefined,
          queueMs: timing.requestedAt ? receivedAt - timing.requestedAt : undefined,
          displayMs: shownAt - receivedAt,
        };
        console.info("push_sw_timing", JSON.stringify(report));
        const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        await Promise.all(clients.map((client) => client.postMessage(report)));
      }),
  );
});

async function openNotificationUrl(clients, origin, url) {
  const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of windows) {
    if (!client.url.startsWith(origin) || typeof client.focus !== "function") continue;
    const focused = await client.focus().catch(() => null);
    const target = focused ?? client;
    if (typeof target.navigate === "function") {
      try {
        if ((await target.navigate(url)) !== null) return;
      } catch {
        // navigate can reject. Open the URL in a window instead.
      }
    }
    await clients.openWindow(url);
    return;
  }
  await clients.openWindow(url);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(openNotificationUrl(self.clients, self.location.origin, url));
});
