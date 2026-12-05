import type { Id } from "@manager/backend/convex/_generated/dataModel";
import { describe, expect, it } from "vitest";
import { alertToRow, answerableInvites, eventSpanFromDraft, taskPayloadFromForm, taskToRow } from "../src/shellFacts";
import { emptyTaskDraft } from "../src/Forms";
import type { BoardTask } from "../src/homeTypes";
import type { GroupItem, InviteItem } from "../src/shellTypes";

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

  it("carries the linked category appearance onto the row", () => {
    const row = taskToRow(
      task({ categoryId: "cat-1", categoryIcon: "house", categoryColor: "green" }),
      new Set(),
      NOW,
    );
    expect(row.categoryId).toBe("cat-1");
    expect(row.categoryIcon).toBe("house");
    expect(row.categoryColor).toBe("green");
  });
});

describe("message rows", () => {
  it("carries the linked category appearance onto the row", () => {
    const row = alertToRow({
      id: "alert-1",
      title: "Landlord wrote",
      categoryId: "cat-2",
      categoryIcon: "mail",
      categoryColor: "blue",
    });
    expect(row.categoryId).toBe("cat-2");
    expect(row.categoryIcon).toBe("mail");
    expect(row.categoryColor).toBe("blue");
  });
});

describe("create payload", () => {
  it("sends trimmed notes and does not invent a recurrence series", () => {
    const payload = taskPayloadFromForm({
      ...emptyTaskDraft(),
      title: "Water plants",
      notes: "  Use the blue can  ",
    });
    expect(payload.notes).toBe("Use the blue can");
    expect(payload).not.toHaveProperty("series");
    expect(payload).not.toHaveProperty("behavior");
    expect(payload).not.toHaveProperty("cadence");
  });

  it("omits blank notes", () => {
    const payload = taskPayloadFromForm({
      ...emptyTaskDraft(),
      title: "Water plants",
      notes: "   ",
    });
    expect(payload.notes).toBeUndefined();
  });
});

describe("calendar event span", () => {
  const draft = {
    startsAt: "",
    endsAt: "",
    remindAt: "",
    plannedDay: "",
  };

  it("uses an explicit start and end, and an hour when only the start is set", () => {
    const both = eventSpanFromDraft({
      ...draft,
      startsAt: "2026-12-05T14:00",
      endsAt: "2026-12-05T15:30",
    });
    expect(both.endsAt - both.startsAt).toBe(90 * 60 * 1000);

    const startOnly = eventSpanFromDraft({ ...draft, startsAt: "2026-12-05T14:00" });
    expect(startOnly.endsAt - startOnly.startsAt).toBe(60 * 60 * 1000);
  });

  it("treats a planned day with no clock as that civil day", () => {
    const span = eventSpanFromDraft({ ...draft, plannedDay: "2026-12-05" });
    expect(span.endsAt - span.startsAt).toBe(24 * 60 * 60 * 1000);
  });
});

describe("answerable invites", () => {
  const groups: GroupItem[] = [{ id: "group-owned", name: "Household" }];

  it("keeps pending invites to groups the viewer has not joined", () => {
    const invites: InviteItem[] = [
      { id: "incoming", groupId: "group-other", status: "pending" },
      { id: "sent", groupId: "group-owned", status: "pending" },
      { id: "answered", groupId: "group-other", status: "accepted" },
    ];
    expect(answerableInvites(invites, groups).map((invite) => invite.id)).toEqual(["incoming"]);
  });
});
