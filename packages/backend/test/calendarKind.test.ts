import { describe, expect, it } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import {
  calendarKindFromTitle,
  resolveCalendarKind,
} from "../convex/lib/calendarKind";
import { periodStartFor } from "../convex/lib/civilDates";
import { createRecurrence, reconcileOwner } from "../convex/lib/recurrenceService";
import { createRouting } from "../convex/lib/routingService";
import { createTask, updateTask } from "../convex/lib/taskService";
import { fakeDb, seedUser } from "./fakeDb";

const OWNER = "user_calendar" as Id<"users">;
const NOW = Date.UTC(2026, 0, 7, 15, 30);
const TZ = "UTC";

describe("calendar kind", () => {
  it("treats a visit, lesson, meeting, or appointment as a calendar event", () => {
    expect(calendarKindFromTitle("Visit grandma")).toBe("visit");
    expect(calendarKindFromTitle("Piano lesson")).toBe("lesson");
    expect(calendarKindFromTitle("Spanish class")).toBe("lesson");
    expect(calendarKindFromTitle("Team meeting")).toBe("meeting");
    expect(calendarKindFromTitle("Follow-up meeting")).toBe("meeting");
    expect(calendarKindFromTitle("Therapy session")).toBe("meeting");
    expect(calendarKindFromTitle("Job interview")).toBe("meeting");
    expect(calendarKindFromTitle("Dress rehearsal")).toBe("meeting");
    expect(calendarKindFromTitle("Doctor's appointment at 14:30")).toBe("appointment");
    expect(calendarKindFromTitle("Annual checkup")).toBe("appointment");
    expect(calendarKindFromTitle("class meeting")).toBe("meeting");
  });

  it("keeps checkable actions and timed chores as tasks", () => {
    expect(calendarKindFromTitle("Do the dishes at 19:00")).toBeNull();
    expect(calendarKindFromTitle("Take out the trash at 8")).toBeNull();
    expect(calendarKindFromTitle("Dentist at 14:30")).toBeNull();
    expect(calendarKindFromTitle("Book a dentist appointment")).toBeNull();
    expect(calendarKindFromTitle("Prepare for the meeting")).toBeNull();
    expect(calendarKindFromTitle("Pay for the lesson")).toBeNull();
    expect(calendarKindFromTitle("Take the dog to the vet appointment")).toBeNull();
    expect(calendarKindFromTitle("Meeting notes")).toBeNull();
    expect(calendarKindFromTitle("Lesson plan")).toBeNull();
    expect(calendarKindFromTitle("Practice piano")).toBeNull();
    expect(calendarKindFromTitle("Follow up on the meeting")).toBeNull();
    expect(calendarKindFromTitle("Interview the candidates")).toBeNull();
    expect(calendarKindFromTitle("1:1 with Sam")).toBeNull();
    expect(calendarKindFromTitle("Revisit the budget")).toBeNull();
  });

  it("lets an explicit kind win over a chore title", () => {
    expect(resolveCalendarKind({ title: "Dentist", itemKind: "appointment" })).toBe(
      "appointment",
    );
    expect(resolveCalendarKind({ title: "Piano lesson", itemKind: "task" })).toBe("lesson");
    expect(resolveCalendarKind({ title: "Dishes", itemKind: "task" })).toBeNull();
  });
});

describe("task writes refuse calendar events", () => {
  it("creates a timed chore and rejects a lesson", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();

    const created = await createTask(writer, OWNER, {
      title: "Do the dishes at 19:00",
      plannedTime: 19 * 60,
    });
    expect(created.title).toBe("Do the dishes at 19:00");
    expect(created.plannedTime).toBe(19 * 60);

    await expect(createTask(writer, OWNER, { title: "Piano lesson" })).rejects.toThrow(
      /calendar/,
    );
    await expect(
      updateTask(writer, OWNER, created.id, { title: "Team meeting" }),
    ).rejects.toThrow(/calendar/);
    expect(db.all("tasks").filter((row) => row.title === "Piano lesson")).toHaveLength(0);
    expect(db.all("tasks").filter((row) => row.title === "Team meeting")).toHaveLength(0);
  });

  it("refuses a recurring lesson and does not mint a task from an older one", async () => {
    const db = fakeDb();
    const { group } = await seedUser(db, OWNER);
    const writer = db.asWriter();

    await expect(
      createRecurrence(writer, OWNER, {
        behavior: "replace",
        cadence: "weekly",
        timezone: TZ,
        title: "Piano lesson",
        anchorOn: periodStartFor("weekly", NOW, TZ),
      }),
    ).rejects.toThrow(/calendar/);
    expect(db.all("recurrences")).toHaveLength(0);

    await writer.insert("recurrences", {
      ownerId: OWNER,
      groupId: group._id,
      behavior: "replace",
      cadence: "daily",
      timezone: TZ,
      title: "Piano lesson",
      anchorOn: periodStartFor("daily", NOW, TZ),
      createdAt: NOW,
    });
    await reconcileOwner(writer, OWNER, NOW);
    expect(db.all("tasks")).toHaveLength(0);
  });

  it("refuses a routing that would create a meeting, and still allows dishes", async () => {
    const db = fakeDb();
    await seedUser(db, OWNER);
    const writer = db.asWriter();
    const trigger = {
      type: "cron" as const,
      cadence: "daily" as const,
      timezone: TZ,
      anchorOn: periodStartFor("daily", NOW, TZ),
    };

    await expect(
      createRouting(writer, OWNER, {
        name: "Lessons",
        trigger,
        execution: { type: "createTask", title: "Team meeting" },
      }),
    ).rejects.toThrow(/calendar/);

    const dishes = await createRouting(writer, OWNER, {
      name: "Dishes",
      trigger,
      execution: { type: "createTask", title: "Do the dishes at 19:00" },
    });
    expect(dishes.name).toBe("Dishes");
  });
});
