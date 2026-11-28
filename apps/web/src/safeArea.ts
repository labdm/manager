/**
 * Fallback top inset for clients that paint under the status bar.
 *
 * The web app does not request `viewport-fit=cover`, so Safari reserves the
 * status bar area natively and this resolves to 0. We keep the measurement for
 * embedded/desktop shells that may still expose an inset, and cap it so a
 * notch-heavy client cannot push the header far down the screen.
 */
const MAX_TOP_INSET = 48;

export function installSafeArea(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;

  const readEnvTop = (): number => {
    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText =
      "position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top, 0px);visibility:hidden;pointer-events:none;";
    document.documentElement.appendChild(probe);
    const height = probe.getBoundingClientRect().height;
    probe.remove();
    return Math.max(0, Math.round(height));
  };

  const apply = (): void => {
    const safeTop = Math.min(readEnvTop(), MAX_TOP_INSET);
    document.documentElement.style.setProperty("--shell-safe-top", `${safeTop}px`);
  };

  apply();
  window.addEventListener("resize", apply);
  window.addEventListener("orientationchange", apply);
  window.visualViewport?.addEventListener("resize", apply);
}
