import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_SWIPE_PREFERENCES,
  SWIPE_COMMIT_PX,
  SWIPE_OPEN_PX,
  SWIPE_STORAGE_KEY,
  actionsForRow,
  dragOffset,
  readSwipePreferences,
  settledSide,
  swipeActionLabel,
  swipeOffer,
  writeSwipePreferences,
} from "../src/rowSwipe";

describe("row swipe actions", () => {
  beforeEach(() => {
    window.localStorage.removeItem(SWIPE_STORAGE_KEY);
  });

  it("offers every task action, and hides complete while waiting", () => {
    expect(actionsForRow({ type: "task" })).toEqual([
      "complete",
      "waiting",
      "edit",
      "archive",
      "delete",
    ]);
    expect(actionsForRow({ type: "task", waiting: true })).not.toContain("complete");
    expect(actionsForRow({ type: "message" })).toEqual(["edit"]);
    expect(actionsForRow({ type: "question" })).toEqual([]);
    expect(actionsForRow({ type: "invite" })).toEqual([]);
    expect(actionsForRow({ type: "progression" })).toEqual([]);
    expect(actionsForRow({ type: "quest" })).toEqual([]);
  });

  it("drops a configured action the row cannot use", () => {
    expect(swipeOffer({ type: "message" }, { left: "delete", right: "edit" })).toEqual({
      left: null,
      right: "edit",
    });
    expect(swipeOffer({ type: "task", waiting: true }, DEFAULT_SWIPE_PREFERENCES).right).toBeNull();
  });

  it("names complete and waiting for the row's current state", () => {
    expect(swipeActionLabel("complete", { type: "task", done: true })).toBe("Reopen");
    expect(swipeActionLabel("waiting", { type: "task", waiting: true })).toBe("Unblock");
    expect(swipeActionLabel("delete", { type: "task" })).toBe("Delete");
  });

  it("follows the finger and snaps open or closed", () => {
    expect(dragOffset(20, true, true)).toBe(20);
    expect(dragOffset(SWIPE_OPEN_PX + 80, true, false)).toBeLessThan(SWIPE_OPEN_PX + 30);
    expect(dragOffset(30, false, true)).toBeGreaterThan(0);
    expect(dragOffset(30, false, true)).toBeLessThan(SWIPE_COMMIT_PX);
    expect(settledSide(SWIPE_COMMIT_PX, true, true)).toBe("right");
    expect(settledSide(-SWIPE_COMMIT_PX, true, true)).toBe("left");
    expect(settledSide(SWIPE_COMMIT_PX - 1, true, true)).toBeNull();
    expect(settledSide(SWIPE_OPEN_PX, false, true)).toBeNull();
  });

  it("persists the left and right choices", () => {
    expect(readSwipePreferences()).toEqual(DEFAULT_SWIPE_PREFERENCES);
    writeSwipePreferences({ left: "delete", right: "edit" });
    expect(readSwipePreferences()).toEqual({ left: "delete", right: "edit" });
    window.localStorage.setItem(SWIPE_STORAGE_KEY, "{");
    expect(readSwipePreferences()).toEqual(DEFAULT_SWIPE_PREFERENCES);
  });
});
