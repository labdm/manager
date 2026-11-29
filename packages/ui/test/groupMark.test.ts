import { describe, expect, it } from "vitest";
import type { Id } from "@manager/backend/convex/_generated/dataModel";
import { alertToRow, taskToRow, boardToRows } from "../src/shellFacts";
import type { BoardTask } from "../src/homeTypes";

const baseTask = (groupId: string): BoardTask => ({
  id: "task1" as unknown as Id<"tasks">,
  title: "Test task",
  done: false,
  dueAt: null,
  groupId,
});

describe("groupMark", () => {
  it("is false for a task in the default group", () => {
    const row = taskToRow(baseTask("g-default"), new Set(), Date.now(), "g-default");
    expect(row.groupMark).toBe(false);
  });

  it("is true for a task in a non-default group", () => {
    const row = taskToRow(baseTask("g-other"), new Set(), Date.now(), "g-default");
    expect(row.groupMark).toBe(true);
  });

  it("boardToRows propagates defaultGroupId", () => {
    const rows = boardToRows(
      [baseTask("g-default"), baseTask("g-other")],
      new Set(),
      Date.now(),
      "g-default",
    );
    expect(rows[0].groupMark).toBe(false);
    expect(rows[1].groupMark).toBe(true);
  });

  it("defaults to true when no defaultGroupId is provided", () => {
    const row = taskToRow(baseTask("g-default"), new Set());
    expect(row.groupMark).toBe(true);
  });

  it("is false for a message in the default group", () => {
    const row = alertToRow(
      { id: "a1", title: "Note", groupId: "g-default", origin: "self" },
      "g-default",
    );
    expect(row.groupMark).toBe(false);
  });

  it("is true for a message in a shared group", () => {
    const row = alertToRow(
      { id: "a2", title: "Note", groupId: "g-shared", origin: "self" },
      "g-default",
    );
    expect(row.groupMark).toBe(true);
  });

  it("does not offer a redundant mark-as-read action on messages", () => {
    const row = alertToRow({ id: "a3", title: "Note", origin: "member", seenAt: null });
    expect(row.action).toBeNull();
    expect(row.isNew).toBe(true);
  });
});