import { describe, expect, it } from "vitest";
import { purgeRetained } from "../convex/lib/retentionService";
import { getTask } from "../convex/lib/taskService";
import { fakeDb, seedUser } from "./fakeDb";
import type { Id } from "../convex/_generated/dataModel";

const NOW = Date.UTC(2026, 11, 31, 12, 0);
const DAY = 24 * 60 * 60 * 1000;
const OWNER = "user-1" as Id<"users">;

describe("retention purge", () => {
  it("hard-deletes old soft-deleted and superseded rows, keeps recent ones", async () => {
    const db = fakeDb();
    const { group } = await seedUser(db, OWNER);
    const writer = db.asWriter();
    const base = {
      title: "Task",
      done: false,
      ownerId: OWNER,
      groupId: group._id,
      origin: "self",
    };
    await writer.insert("tasks", { ...base, deletedAt: NOW - 100 * DAY });
    await writer.insert("tasks", { ...base, deletedAt: NOW - 10 * DAY });
    await writer.insert("tasks", {
      ...base,
      outcome: "missed",
      outcomeAt: NOW - 100 * DAY,
    });
    await writer.insert("tasks", {
      ...base,
      outcome: "archived",
      outcomeAt: NOW - 10 * DAY,
    });
    // Recurrence occurrences own their period forever; purging one would
    // let reconcile mint it again.
    await writer.insert("tasks", {
      ...base,
      outcome: "superseded",
      outcomeAt: NOW - 100 * DAY,
      recurrenceId: "recurrences-1" as Id<"recurrences">,
      periodStart: NOW - 100 * DAY,
    });
    await writer.insert("tasks", {
      ...base,
      deletedAt: NOW - 100 * DAY,
      recurrenceId: "recurrences-1" as Id<"recurrences">,
      periodStart: NOW - 100 * DAY,
    });
    // Legacy outcome rows without outcomeAt are kept, not guessed at.
    await writer.insert("tasks", { ...base, outcome: "archived" });
    await writer.insert("tasks", { ...base });
    await writer.insert("alerts", {
      ownerId: OWNER,
      groupId: group._id,
      title: "Old",
      source: "test",
      kind: "note",
      authorOrigin: "self",
      deletedAt: NOW - 100 * DAY,
    });
    await writer.insert("routingRuns", {
      routingId: "routings-1" as Id<"routings">,
      key: "k",
      ownerId: OWNER,
      groupId: group._id,
      ranAt: NOW - 100 * DAY,
    });
    await writer.insert("taskCompletions", {
      ownerId: OWNER,
      taskId: "tasks-x" as Id<"tasks">,
      periodId: "daily:1",
      completedAt: NOW - 500 * DAY,
    });
    await writer.insert("taskCompletions", {
      ownerId: OWNER,
      taskId: "tasks-x" as Id<"tasks">,
      periodId: "daily:2",
      completedAt: NOW - 100 * DAY,
    });

    const result = await purgeRetained(writer, NOW);

    expect(result.deleted).toBe(5);
    expect(db.all("tasks")).toHaveLength(6);
    expect(db.all("alerts")).toHaveLength(0);
    expect(db.all("routingRuns")).toHaveLength(0);
    expect(db.all("taskCompletions")).toHaveLength(1);
  });
});

describe("getTask", () => {
  it("returns one readable task and null for deleted or foreign tasks", async () => {
    const db = fakeDb();
    const { group } = await seedUser(db, OWNER);
    const writer = db.asWriter();
    const id = await writer.insert("tasks", {
      title: "Mine",
      done: false,
      ownerId: OWNER,
      groupId: group._id,
      origin: "self",
      routineKind: "daily",
    });
    const deletedId = await writer.insert("tasks", {
      title: "Gone",
      done: false,
      ownerId: OWNER,
      groupId: group._id,
      origin: "self",
      deletedAt: NOW,
    });

    const found = await getTask(writer, OWNER, id as Id<"tasks">, NOW);
    expect(found?.title).toBe("Mine");
    expect(found?.section).toBe("daily");
    expect(await getTask(writer, OWNER, deletedId as Id<"tasks">, NOW)).toBeNull();
    expect(
      await getTask(writer, "user-2" as Id<"users">, id as Id<"tasks">, NOW),
    ).toBeNull();
  });
});
