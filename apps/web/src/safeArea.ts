/**
 * Keeps the shell below the iOS status bar without double-insetting it.
 *
 * Safari can report a non-zero safe-area inset even when a Home Screen app's
 * viewport is already inset below the status bar, and can report zero when a
 * frosted bar overlays the content. Measure both inputs and publish a single
 * CSS variable for the shell to use.
 */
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

  const standalone = (): boolean => {
    const native = window.navigator as Navigator & { standalone?: boolean };
    return window.matchMedia?.("(display-mode: standalone)").matches || native.standalone === true;
  };

  const apply = (): void => {
    const envTop = readEnvTop();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const screenHeight = window.screen?.height ?? viewportHeight;
    const statusGap = Math.max(0, Math.round(screenHeight - viewportHeight));
    let safeTop = envTop;

    if (standalone() && statusGap > 4) {
      // A Home Screen app has no browser chrome, so the gap is the status bar.
      // Trust whichever measurement describes the real inset, not both.
      safeTop = envTop > statusGap / 2 ? 0 : statusGap;
    }

    document.documentElement.style.setProperty("--shell-safe-top", `${Math.round(safeTop)}px`);
  };

  apply();
  window.addEventListener("resize", apply);
  window.addEventListener("orientationchange", apply);
  window.visualViewport?.addEventListener("resize", apply);
}
