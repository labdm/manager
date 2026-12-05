import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductRow } from "../src/Row";
import { SwipeSettings } from "../src/SwipeSettings";
import { SWIPE_OPEN_PX, SWIPE_STORAGE_KEY, writeSwipePreferences } from "../src/rowSwipe";
import type { FeedRow } from "../src/shellTypes";

const task: FeedRow = {
  id: "task:1",
  type: "task",
  title: "Water the plants",
  action: "Done",
  taskId: "task-1",
};

const message: FeedRow = {
  id: "message:1",
  type: "message",
  title: "Note from Ada",
  alertId: "alert-1",
};

function swipeRow(face: HTMLElement, fromX: number, toX: number) {
  fireEvent.pointerDown(face, { pointerId: 1, clientX: fromX, clientY: 40 });
  fireEvent.pointerMove(face, { pointerId: 1, clientX: fromX - 20, clientY: 42 });
  fireEvent.pointerMove(face, { pointerId: 1, clientX: toX, clientY: 42 });
  fireEvent.pointerUp(face, { pointerId: 1, clientX: toX, clientY: 42 });
}

describe("row swipe", () => {
  beforeEach(() => {
    window.localStorage.removeItem(SWIPE_STORAGE_KEY);
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(SWIPE_STORAGE_KEY);
  });

  it("reveals the action as the row moves and snaps it open", () => {
    const onReveal = vi.fn();
    const onOpen = vi.fn();
    render(
      <ProductRow
        row={task}
        selected={false}
        swipe={{ left: "archive", right: "complete" }}
        revealed={null}
        onReveal={onReveal}
        onOpen={onOpen}
        onAction={() => undefined}
      />,
    );
    const face = screen.getByRole("button", { name: "Open Water the plants" });
    fireEvent.pointerDown(face, { pointerId: 1, clientX: 180, clientY: 20 });
    fireEvent.pointerMove(face, { pointerId: 1, clientX: 160, clientY: 20 });
    fireEvent.pointerMove(face, { pointerId: 1, clientX: 80, clientY: 22 });
    expect(face.style.transform.startsWith("translate3d(-")).toBe(true);
    expect(Number.parseFloat(face.style.transform.slice("translate3d(".length))).toBeLessThanOrEqual(-SWIPE_OPEN_PX);
    fireEvent.pointerUp(face, { pointerId: 1, clientX: 80, clientY: 22 });
    expect(onReveal).toHaveBeenCalledWith("left");
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("runs the revealed action on tap and asks the parent to confirm delete", () => {
    const onSwipeAction = vi.fn();
    const { rerender } = render(
      <ProductRow
        row={task}
        selected={false}
        swipe={{ left: "delete", right: "complete" }}
        revealed={null}
        onReveal={() => undefined}
        onSwipeAction={onSwipeAction}
        onOpen={() => undefined}
        onAction={() => undefined}
      />,
    );
    const face = screen.getByRole("button", { name: "Open Water the plants" });
    swipeRow(face, 200, 200 - SWIPE_OPEN_PX);
    rerender(
      <ProductRow
        row={task}
        selected={false}
        swipe={{ left: "delete", right: "complete" }}
        revealed="left"
        onReveal={() => undefined}
        onSwipeAction={onSwipeAction}
        onOpen={() => undefined}
        onAction={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete Water the plants" }));
    expect(onSwipeAction).toHaveBeenCalledWith("delete");
  });

  it("does not reveal an action a message cannot use", () => {
    const onReveal = vi.fn();
    render(
      <ProductRow
        row={message}
        selected={false}
        swipe={{ left: null, right: "edit" }}
        revealed={null}
        onReveal={onReveal}
        onOpen={() => undefined}
        onAction={() => undefined}
      />,
    );
    const face = screen.getByRole("button", { name: "Open Note from Ada" });
    fireEvent.pointerDown(face, { pointerId: 1, clientX: 40, clientY: 40 });
    fireEvent.pointerMove(face, { pointerId: 1, clientX: 60, clientY: 40 });
    fireEvent.pointerMove(face, { pointerId: 1, clientX: 40 + SWIPE_OPEN_PX, clientY: 40 });
    expect(document.querySelector('[aria-label="Archive Note from Ada"]')).toBeNull();
    expect(document.querySelector('[aria-label="Edit Note from Ada"]')).toBeTruthy();
    fireEvent.pointerUp(face, { pointerId: 1, clientX: 40 + SWIPE_OPEN_PX, clientY: 40 });
    expect(onReveal).toHaveBeenCalledWith("right");
  });

  it("saves the Settings choice", async () => {
    const user = userEvent.setup();
    writeSwipePreferences({ left: "archive", right: "complete" });
    render(<SwipeSettings />);
    expect(screen.getByRole("region", { name: "Swipe actions" })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Swipe left"), "delete");
    await user.selectOptions(screen.getByLabelText("Swipe right"), "edit");
    expect(JSON.parse(window.localStorage.getItem(SWIPE_STORAGE_KEY) ?? "{}")).toEqual({
      left: "delete",
      right: "edit",
    });
  });
});
