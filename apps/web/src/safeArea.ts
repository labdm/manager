/**
 * The installed app uses viewport-fit=cover, so the page paints under the
 * status bar. Measure the real top inset and publish it as --shell-safe-top.
 * There is no cap: a Dynamic Island is taller than a plain status bar, and a
 * cap lets the header sit underneath it. Portaled sheets read the same
 * variable. Left, right, and bottom stay on env() because nothing clamps them.
 */

/** Pixel length of a measured top inset. Zero when the probe has no inset. */
export function safeTopPx(measuredHeight: number): number {
  if (!Number.isFinite(measuredHeight) || measuredHeight <= 0) return 0;
  return Math.round(measuredHeight);
}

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
    return safeTopPx(height);
  };

  const apply = (): void => {
    document.documentElement.style.setProperty("--shell-safe-top", `${readEnvTop()}px`);
  };

  apply();
  window.addEventListener("resize", apply);
  window.addEventListener("orientationchange", apply);
  window.visualViewport?.addEventListener("resize", apply);
}
