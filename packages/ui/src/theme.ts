import { useCallback, useEffect, useState } from "react";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_PREFERENCES: ReadonlyArray<{
  id: ThemePreference;
  label: string;
  description: string;
}> = [
  { id: "system", label: "System", description: "Follow this device" },
  { id: "light", label: "Light", description: "Always light" },
  { id: "dark", label: "Dark", description: "Always dark" },
];

export const THEME_STORAGE_KEY = "manager.theme";

const LIGHT_BACKGROUND = "#fcfbf8";
const DARK_BACKGROUND = "#2a2833";

function isPreference(value: unknown): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

/** Stored per device: the theme is a local setting, not a synced user row. */
export function readThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isPreference(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

export function writeThemePreference(preference: ThemePreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Private browsing can reject storage; the in-memory choice still applies.
  }
}

function darkQuery(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  return window.matchMedia("(prefers-color-scheme: dark)");
}

export function prefersDarkSystem(): boolean {
  return darkQuery()?.matches ?? false;
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === "system") return prefersDarkSystem() ? "dark" : "light";
  return preference;
}

/** Applies the class Tailwind tokens use and tints native browser chrome too. */
export function applyTheme(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(preference);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.style.colorScheme = resolved;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", resolved === "dark" ? DARK_BACKGROUND : LIGHT_BACKGROUND);
  }
  return resolved;
}

/** Keeps the theme live when the OS switches between light and dark. */
export function useThemePreference() {
  const [preference, setPreferenceState] = useState<ThemePreference>(readThemePreference);
  const [systemDark, setSystemDark] = useState(prefersDarkSystem);

  useEffect(() => {
    const query = darkQuery();
    if (!query) return;
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    }
    query.addListener(onChange);
    return () => query.removeListener(onChange);
  }, []);

  useEffect(() => {
    applyTheme(preference);
  }, [preference, systemDark]);

  const setPreference = useCallback((next: ThemePreference) => {
    writeThemePreference(next);
    setPreferenceState(next);
  }, []);

  return {
    preference,
    resolved: (preference === "system" ? (systemDark ? "dark" : "light") : preference) as ResolvedTheme,
    setPreference,
  };
}

/** Inline head script string so native clients repaint in the right theme. */
export const THEME_BOOTSTRAP_SCRIPT = `(()=>{try{var p=localStorage.getItem('${THEME_STORAGE_KEY}')||'system';var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light';document.querySelector('meta[name="theme-color"]')?.setAttribute('content',d?'${DARK_BACKGROUND}':'${LIGHT_BACKGROUND}')}catch(e){}})();`;
