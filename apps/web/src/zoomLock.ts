/**
 * PWA-app-like zoom lock.
 *
 * Manager is a task app shell, not a document: accidental pinch/double-tap zoom
 * breaks the fixed app layout on mobile. We disable browser zoom gestures on
 * touch devices while keeping normal taps and focus intact.
 *
 * Accessibility tradeoff: disabling zoom can make content harder to read for
 * low-vision users. Keep text sizing and layout responsive so the app remains
 * usable at default scale, and revisit if a supported accessibility zoom path
 * is needed.
 */
export function installZoomLock(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const touchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  if (!touchDevice) return;

  let lastTouchEnd = 0;

  document.addEventListener(
    "gesturestart",
    (event) => {
      event.preventDefault();
    },
    { passive: false },
  );

  document.addEventListener(
    "gesturechange",
    (event) => {
      event.preventDefault();
    },
    { passive: false },
  );

  document.addEventListener(
    "gestureend",
    (event) => {
      event.preventDefault();
    },
    { passive: false },
  );

  document.addEventListener(
    "touchmove",
    (event) => {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    },
    { passive: false },
  );

  // Prevent double-tap zoom without blocking normal taps/focus.
  document.addEventListener(
    "touchend",
    (event) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 300) {
        event.preventDefault();
      }
      lastTouchEnd = now;
    },
    { passive: false },
  );
}
