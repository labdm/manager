import { useCallback, useEffect, useState } from "react";
import type { RowType } from "./shellTypes";

/** Finger direction. Right reveals the action on the left edge. */
export type SwipeSide = "left" | "right";

export const SWIPE_ACTIONS = ["complete", "waiting", "edit", "archive", "delete"] as const;

export type SwipeAction = (typeof SWIPE_ACTIONS)[number];

export type SwipePreferences = { left: SwipeAction; right: SwipeAction };

export const SWIPE_STORAGE_KEY = "manager.swipeActions";

/** Swipe right completes. Swipe left archives. Delete stays opt-in because it asks first. */
export const DEFAULT_SWIPE_PREFERENCES: SwipePreferences = {
  left: "archive",
  right: "complete",
};

export const SWIPE_OPEN_PX = 96;
export const SWIPE_COMMIT_PX = 48;

const ACTION_LABELS: Record<SwipeAction, string> = {
  complete: "Complete",
  waiting: "Waiting",
  edit: "Edit",
  archive: "Archive",
  delete: "Delete",
};

export const SWIPE_ACTION_OPTIONS: ReadonlyArray<{ id: SwipeAction; label: string }> = SWIPE_ACTIONS.map(
  (id) => ({ id, label: ACTION_LABELS[id] }),
);

type RowSwipeFacts = {
  type: RowType | string;
  done?: boolean;
  waiting?: boolean;
};

function isSwipeAction(value: unknown): value is SwipeAction {
  return typeof value === "string" && (SWIPE_ACTIONS as readonly string[]).includes(value);
}

/** Tasks can use every action. A waiting task cannot be completed until it is unblocked. Messages can only be edited. */
export function actionsForRow(row: RowSwipeFacts): SwipeAction[] {
  if (row.type === "message") return ["edit"];
  if (row.type !== "task") return [];
  const actions: SwipeAction[] = ["waiting", "edit", "archive", "delete"];
  if (!row.waiting) actions.unshift("complete");
  return actions;
}

export function swipeOffer(
  row: RowSwipeFacts,
  preferences: SwipePreferences,
): { left: SwipeAction | null; right: SwipeAction | null } {
  const available = new Set(actionsForRow(row));
  return {
    left: available.has(preferences.left) ? preferences.left : null,
    right: available.has(preferences.right) ? preferences.right : null,
  };
}

export function swipeActionLabel(action: SwipeAction, row: RowSwipeFacts): string {
  if (action === "complete" && row.done) return "Reopen";
  if (action === "waiting" && row.waiting) return "Unblock";
  return ACTION_LABELS[action];
}

/** Follow the finger, and resist past the open point or into a side that has no action. */
export function dragOffset(offset: number, canRight: boolean, canLeft: boolean): number {
  const max = canRight ? SWIPE_OPEN_PX : 0;
  const min = canLeft ? -SWIPE_OPEN_PX : 0;
  if (offset > max) return max + Math.min(28, (offset - max) * 0.18);
  if (offset < min) return min - Math.min(28, (min - offset) * 0.18);
  return offset;
}

/** Snap open once the row has moved far enough, otherwise snap shut. */
export function settledSide(
  offset: number,
  canRight: boolean,
  canLeft: boolean,
): SwipeSide | null {
  if (canRight && offset >= SWIPE_COMMIT_PX) return "right";
  if (canLeft && offset <= -SWIPE_COMMIT_PX) return "left";
  return null;
}

export function offsetForSide(side: SwipeSide | null): number {
  if (side === "right") return SWIPE_OPEN_PX;
  if (side === "left") return -SWIPE_OPEN_PX;
  return 0;
}

export function readSwipePreferences(): SwipePreferences {
  if (typeof window === "undefined") return { ...DEFAULT_SWIPE_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(SWIPE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SWIPE_PREFERENCES };
    const parsed = JSON.parse(raw) as { left?: unknown; right?: unknown };
    return {
      left: isSwipeAction(parsed.left) ? parsed.left : DEFAULT_SWIPE_PREFERENCES.left,
      right: isSwipeAction(parsed.right) ? parsed.right : DEFAULT_SWIPE_PREFERENCES.right,
    };
  } catch {
    return { ...DEFAULT_SWIPE_PREFERENCES };
  }
}

export function writeSwipePreferences(preferences: SwipePreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SWIPE_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // The in-memory choice still applies when storage is unavailable.
  }
  for (const listener of listeners) listener();
}

const listeners = new Set<() => void>();

/** Settings and the list share one stored choice, including a change made in this tab. */
export function useSwipeActions() {
  const [preferences, setPreferences] = useState<SwipePreferences>(readSwipePreferences);

  useEffect(() => {
    const refresh = () => setPreferences(readSwipePreferences());
    listeners.add(refresh);
    window.addEventListener("storage", refresh);
    return () => {
      listeners.delete(refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const setSide = useCallback((side: SwipeSide, action: SwipeAction) => {
    const next = { ...readSwipePreferences(), [side]: action };
    writeSwipePreferences(next);
    setPreferences(next);
  }, []);

  return { ...preferences, setSide };
}
