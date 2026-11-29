import { useCallback, useState } from "react";

export type BadgePolicy = "total" | "messages" | "tasks" | "off";

export type BadgeCounts = { tasks: number; messages: number };

export const BADGE_POLICY_STORAGE_KEY = "manager.badgePolicy";

export const BADGE_POLICIES: ReadonlyArray<{
  id: BadgePolicy;
  label: string;
  description: string;
}> = [
  { id: "total", label: "Both", description: "Messages + tasks" },
  { id: "messages", label: "Messages", description: "Unread only" },
  { id: "tasks", label: "Tasks", description: "New only" },
  { id: "off", label: "Off", description: "Hide the badge" },
];

function isPolicy(value: unknown): value is BadgePolicy {
  return value === "total" || value === "messages" || value === "tasks" || value === "off";
}

export function readBadgePolicy(): BadgePolicy {
  if (typeof window === "undefined") return "total";
  try {
    const stored = window.localStorage.getItem(BADGE_POLICY_STORAGE_KEY);
    return isPolicy(stored) ? stored : "total";
  } catch {
    return "total";
  }
}

export function writeBadgePolicy(policy: BadgePolicy): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BADGE_POLICY_STORAGE_KEY, policy);
  } catch {
    // The in-memory choice still applies when storage is unavailable.
  }
}

/** A device shows one icon badge, so the policy picks which count it represents. */
export function badgeValue(counts: BadgeCounts, policy: BadgePolicy): number {
  if (policy === "off") return 0;
  if (policy === "messages") return Math.max(0, counts.messages);
  if (policy === "tasks") return Math.max(0, counts.tasks);
  return Math.max(0, counts.messages + counts.tasks);
}

type BadgingNavigator = Navigator & {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

function badgingNavigator(): BadgingNavigator | null {
  if (typeof navigator === "undefined") return null;
  return navigator as BadgingNavigator;
}

export function supportsAppBadge(): boolean {
  const value = badgingNavigator();
  return typeof value?.setAppBadge === "function" && typeof value.clearAppBadge === "function";
}

/** Best effort: iOS users can hide badges in system Settings, which the web app cannot detect. */
export async function syncAppBadge(counts: BadgeCounts, policy: BadgePolicy): Promise<void> {
  const value = badgingNavigator();
  if (!value || typeof value.setAppBadge !== "function" || typeof value.clearAppBadge !== "function") {
    return;
  }
  try {
    const count = badgeValue(counts, policy);
    if (count > 0) await value.setAppBadge(count);
    else await value.clearAppBadge();
  } catch {
    // Badging is advisory; never break the app when the OS refuses a badge.
  }
}

export function useBadgePolicy() {
  const [policy, setPolicyState] = useState<BadgePolicy>(readBadgePolicy);

  const setPolicy = useCallback((next: BadgePolicy) => {
    writeBadgePolicy(next);
    setPolicyState(next);
  }, []);

  return { policy, setPolicy };
}
