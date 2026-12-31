import { describe, expect, it } from "vitest";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { civilDayStart, periodStartFor } from "../convex/lib/civilDates";
import { applyOverdue } from "../convex/lib/overdueService";
import {
  createRecurrence,
  reconcileOwner,
  reconcileRecurrence,
} from "../convex/lib/recurrenceService";
import {
  createTask,
  deleteTask,
  listTasks,
  setTaskDone,
} from "../convex/lib/taskService";
import { fakeDb, seedUser } from "./fakeDb";

const OWNER = "user_1" as Id<"users">;
const TZ = "UTC";
const NOW = civilDayStart(Date.UTC(2026, 0, 7, 15, 30), TZ) + 12 * 3_600_000;
const TWO_DAYS_AGO = periodStartFor("daily", NOW - 2 * 86_400_000, TZ);

function openTasks(db: ReturnType<typeof fakeDb>): Doc<"tasks">[] {
  return db
    .all("tasks")
    .filter(
      (row) =>
        row.deletedAt === undefined &&
        row.outcome === undefined &&
        row.done === false,
    ) as unknown as Doc<"tasks">[];
}

describe("recurrence", () => {
  it("dishes: replace daily leaves one open row and supersedes the older one", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const recurrence = await createRecurrence(
      writer,
      OWNER,
      {
        behavior: "replace",
        cadence: "daily",
        timezone: TZ,
        title: "Dishes",
        anchorOn: TWO_DAYS_AGO,
      },
      NOW,
    );

    await reconcileRecurrence(writer, recurrence, NOW);

    const open = openTasks(db);
    expect(open).toHaveLength(1);
    expect(open[0].periodStart).toBe(periodStartFor("daily", NOW, TZ));
    expect(open[0].plannedOn).toBe(open[0].periodStart);
    expect(open[0].dueAt).toBe(open[0].periodStart);
    expect(open[0].deadlineAt).toBeUndefined();
    expect(open[0].origin).toBe("self");
    expect(open[0].seenAt).toBeDefined();

    const superseded = db
      .all("tasks")
      .filter((row) => row.outcome === "superseded");
    expect(superseded).toHaveLength(1);
    expect(superseded[0].periodStart).toBe(TWO_DAYS_AGO);
    expect(superseded[0].deletedAt).toBeUndefined();
    const listed = await listTasks(writer, OWNER, NOW);
    expect(listed).toHaveLength(1);
    // The occurrence has no routine of its own; its section is the series cadence.
    expect(listed[0].section).toBe("daily");
  });

  it("replace hides a completed older occurrence after the reset", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const recurrence = await createRecurrence(
      writer,
      OWNER,
      {
        behavior: "replace",
        cadence: "daily",
        timezone: TZ,
        title: "Dishes",
        anchorOn: TWO_DAYS_AGO,
      },
      NOW,
    );
    const old = db.all("tasks")[0] as unknown as Doc<"tasks">;
    await setTaskDone(writer, OWNER, old._id, true, TWO_DAYS_AGO + 60_000);
    expect((await listTasks(writer, OWNER, TWO_DAYS_AGO + 60_000)).some((row) => row.done)).toBe(true);

    await reconcileRecurrence(writer, recurrence, NOW);

    const storedOld = await db.get(old._id);
    expect(storedOld?.done).toBe(true);
    expect(storedOld?.outcome).toBe("superseded");
    expect(storedOld?.open).toBe(false);

    const visible = await listTasks(writer, OWNER, NOW);
    expect(visible).toHaveLength(1);
    expect(visible[0].periodStart).toBe(periodStartFor("daily", NOW, TZ));
    expect(visible[0].done).toBe(false);
  });

  it("replace leaves non-repeating tasks alone", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    await createRecurrence(
      writer,
      OWNER,
      {
        behavior: "replace",
        cadence: "daily",
        timezone: TZ,
        title: "Dishes",
        anchorOn: TWO_DAYS_AGO,
      },
      NOW,
    );
    const oneOff = await createTask(writer, OWNER, {
      title: "One-off",
      dueAt: TWO_DAYS_AGO,
    });
    await setTaskDone(writer, OWNER, oneOff.id, true, TWO_DAYS_AGO + 60_000);

    await reconcileOwner(writer, OWNER, NOW);

    const visible = await listTasks(writer, OWNER, NOW);
    expect(visible).toHaveLength(2);
    const row = visible.find((task) => task.id === oneOff.id);
    expect(row?.done).toBe(true);
    expect(row?.outcome).toBeUndefined();
  });

  it("journal: stack keeps all three periods open", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const recurrence = await createRecurrence(
      writer,
      OWNER,
      {
        behavior: "stack",
        cadence: "daily",
        timezone: TZ,
        title: "Journal",
        anchorOn: TWO_DAYS_AGO,
      },
      NOW,
    );

    await reconcileRecurrence(writer, recurrence, NOW);

    const open = openTasks(db).sort(
      (a, b) => (a.periodStart ?? 0) - (b.periodStart ?? 0),
    );
    expect(open).toHaveLength(3);
    expect(open.map((row) => row.periodStart)).toEqual([
      TWO_DAYS_AGO,
      TWO_DAYS_AGO + 86_400_000,
      TWO_DAYS_AGO + 2 * 86_400_000,
    ]);
    expect(db.all("tasks").some((row) => row.outcome !== undefined)).toBe(false);
  });

  it("a second reconcile mints nothing and changes nothing", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const recurrence = await createRecurrence(
      writer,
      OWNER,
      {
        behavior: "stack",
        cadence: "daily",
        timezone: TZ,
        title: "Journal",
        anchorOn: TWO_DAYS_AGO,
      },
      NOW,
    );
    await reconcileRecurrence(writer, recurrence, NOW);
    const before = JSON.stringify(db.all("tasks"));

    await reconcileRecurrence(writer, recurrence, NOW);

    expect(JSON.stringify(db.all("tasks"))).toBe(before);
    expect(db.all("tasks")).toHaveLength(3);
  });

  it("weekly periods start on Monday in the series timezone", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const midweek = civilDayStart(Date.UTC(2026, 0, 8, 9, 0), TZ);
    const recurrence = await createRecurrence(
      writer,
      OWNER,
      {
        behavior: "stack",
        cadence: "weekly",
        timezone: TZ,
        title: "Weekly review",
        anchorOn: midweek,
      },
      NOW,
    );

    await reconcileRecurrence(writer, recurrence, NOW);

    expect(recurrence.anchorOn).toBe(civilDayStart(Date.UTC(2026, 0, 5), TZ));
    expect(db.all("tasks")).toHaveLength(1);
    expect(db.all("tasks")[0].periodStart).toBe(recurrence.anchorOn);
  });

  it("replace: a deleted weekly occurrence is never re-minted, later weeks still are", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const lastWeek = periodStartFor("weekly", NOW - 7 * 86_400_000, TZ);
    const recurrence = await createRecurrence(
      writer,
      OWNER,
      {
        behavior: "replace",
        cadence: "weekly",
        timezone: TZ,
        title: "Weekly review",
        anchorOn: lastWeek,
      },
      NOW,
    );
    await reconcileRecurrence(writer, recurrence, NOW);

    const currentStart = periodStartFor("weekly", NOW, TZ);
    const current = db
      .all("tasks")
      .find((row) => row.periodStart === currentStart) as unknown as Doc<"tasks">;
    expect(current).toBeDefined();
    await deleteTask(writer, OWNER, current._id);

    await reconcileOwner(writer, OWNER, NOW);

    expect(db.all("tasks")).toHaveLength(2);
    expect(
      db
        .all("tasks")
        .filter((row) => row.periodStart === currentStart && row.deletedAt === undefined),
    ).toHaveLength(0);
    expect(await listTasks(writer, OWNER, NOW)).toHaveLength(0);

    const nextNow = NOW + 7 * 86_400_000;
    const nextStart = periodStartFor("weekly", nextNow, TZ);
    await reconcileRecurrence(writer, recurrence, nextNow);

    const open = openTasks(db);
    expect(open).toHaveLength(1);
    expect(open[0].periodStart).toBe(nextStart);
    expect(
      db
        .all("tasks")
        .filter((row) => row.periodStart === currentStart && row.deletedAt === undefined),
    ).toHaveLength(0);
  });

  it("stack: a deleted period is never re-minted, only future periods are", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const recurrence = await createRecurrence(
      writer,
      OWNER,
      {
        behavior: "stack",
        cadence: "daily",
        timezone: TZ,
        title: "Journal",
        anchorOn: TWO_DAYS_AGO,
      },
      NOW,
    );
    await reconcileRecurrence(writer, recurrence, NOW);
    expect(db.all("tasks")).toHaveLength(3);

    const deletedStart = TWO_DAYS_AGO + 86_400_000;
    const deleted = db
      .all("tasks")
      .find((row) => row.periodStart === deletedStart) as unknown as Doc<"tasks">;
    expect(deleted).toBeDefined();
    await deleteTask(writer, OWNER, deleted._id);

    await reconcileRecurrence(writer, recurrence, NOW);
    await reconcileOwner(writer, OWNER, NOW);

    expect(db.all("tasks")).toHaveLength(3);
    expect(
      db
        .all("tasks")
        .filter((row) => row.periodStart === deletedStart && row.deletedAt === undefined),
    ).toHaveLength(0);
    expect(openTasks(db).map((row) => row.periodStart)).toEqual([
      TWO_DAYS_AGO,
      periodStartFor("daily", NOW, TZ),
    ]);

    const nextNow = NOW + 86_400_000;
    await reconcileRecurrence(writer, recurrence, nextNow);

    expect(db.all("tasks")).toHaveLength(4);
    expect(openTasks(db).map((row) => row.periodStart)).toEqual([
      TWO_DAYS_AGO,
      periodStartFor("daily", NOW, TZ),
      periodStartFor("daily", nextNow, TZ),
    ]);
    expect(
      db
        .all("tasks")
        .filter((row) => row.periodStart === deletedStart && row.deletedAt === undefined),
    ).toHaveLength(0);
  });

  it("behavior is required", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    await expect(
      createRecurrence(db.asWriter(), OWNER, {
        behavior: "" as "replace",
        cadence: "daily",
        timezone: TZ,
        title: "Dishes",
        anchorOn: TWO_DAYS_AGO,
      }),
    ).rejects.toThrow("Invalid behavior");
  });
});

describe("task invariants with the new tables", () => {
  it("a dueAt-only create leaves deadlineAt unset", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const created = await createTask(db.asWriter(), OWNER, {
      title: "Water the plants",
      dueAt: TWO_DAYS_AGO,
    });
    expect(created.dueAt).toBe(TWO_DAYS_AGO);
    expect(created.plannedOn).toBe(TWO_DAYS_AGO);
    expect(created.deadlineAt).toBeUndefined();
    expect(db.all("tasks")[0].deadlineAt).toBeUndefined();
  });

  it("soft delete keeps the row", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const created = await createTask(writer, OWNER, { title: "Old" });
    await deleteTask(writer, OWNER, created.id);

    expect(db.all("tasks")).toHaveLength(1);
    expect(db.all("tasks")[0].deletedAt).toBeDefined();
    expect(await listTasks(writer, OWNER)).toHaveLength(0);
  });

  it("retire becomes missed, not trash; escalate bumps once", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const past = NOW - 86_400_000;
    const retired = await createTask(writer, OWNER, {
      title: "Market weekend",
      deadlineAt: past,
      overduePolicy: "retire",
    });
    const escalated = await createTask(writer, OWNER, {
      title: "File taxes",
      deadlineAt: past,
      overduePolicy: "escalate",
      priority: "high",
    });
    const custom = await createTask(writer, OWNER, {
      title: "Custom",
      deadlineAt: past,
      overduePolicy: "escalate",
      priority: "weird",
    });

    expect(await applyOverdue(writer, db.all("tasks")[0] as unknown as Doc<"tasks">, NOW)).toBe(true);
    expect(await applyOverdue(writer, db.all("tasks")[1] as unknown as Doc<"tasks">, NOW)).toBe(true);
    expect(await applyOverdue(writer, db.all("tasks")[2] as unknown as Doc<"tasks">, NOW)).toBe(false);
    expect(await applyOverdue(writer, db.all("tasks")[1] as unknown as Doc<"tasks">, NOW)).toBe(false);

    expect(db.all("tasks")[0].outcome).toBe("missed");
    expect(db.all("tasks")[0].deletedAt).toBeUndefined();
    expect(db.all("tasks")[1].priorityRank).toBe(30);
    expect(db.all("tasks")[1].escalatedAt).toBeDefined();
    expect(db.all("tasks")[2].priorityRank).toBe(10);
    expect(retired.title).toBe("Market weekend");
    expect(escalated.title).toBe("File taxes");
    expect(custom.title).toBe("Custom");
  });
});
