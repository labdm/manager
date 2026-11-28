import type { Id } from "@manager/backend/convex/_generated/dataModel";
import { describe, expect, it } from "vitest";
import { taskToRow } from "../src/shellFacts";
import type { BoardTask } from "../src/homeTypes";

const NOW = Date.UTC(2026, 10, 28, 12, 0);

function task(input: Partial<BoardTask> = {}): BoardTask {
  return {
    id: "task-1" as Id<"tasks">,
    title: "Water plants",
    done: false,
    dueAt: null,
    plannedOn: NOW,
    ...input,
  };
}

describe("task rows", () => {
  it("does not show the planned day or a countdown built from it", () => {
    const row = taskToRow(task({ dueAt: NOW }), new Set(), NOW);
    expect(row.plannedLabel).toBeNull();
    expect(row.dueText).toBeNull();
    expect(row.countdown).toBeNull();
  });

  it("still shows a real deadline", () => {
    const deadlineAt = NOW + 3_600_000;
    const row = taskToRow(task({ deadlineAt }), new Set(), NOW);
    expect(row.countdown?.text).toBe("1h");
    expect(row.dueText).toBeTruthy();
  });
});
