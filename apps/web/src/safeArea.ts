/**
 * Keeps the shell clear of the iOS status bar without stacking insets.
 *
 * `env(safe-area-inset-top)` is the only measurement that describes space the
 * page cannot paint. `screen.height - innerHeight` also counts browser chrome
 * and the on-screen keyboard, so using it as a substitute inset produced a
 * second, much larger empty band on some Home Screen apps. We take the CSS
 * value directly and cap it so a notch-heavy device cannot push the whole
 * header far down the screen.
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
