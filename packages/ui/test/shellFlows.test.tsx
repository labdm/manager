import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Id } from "@manager/backend/convex/_generated/dataModel";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  mutations: new Map<unknown, (...args: never[]) => Promise<unknown>>(),
  queries: new Map<unknown, unknown>(),
  subscriptions: [] as Array<{ query: unknown; args: unknown }>,
  listeners: new Set<() => void>(),
}));

vi.mock("convex/react", async () => {
  const React = await import("react");
  return {
    useConvex: () => ({
      query: (ref: unknown) => {
        const result = state.queries.get(ref);
        return result === undefined ? Promise.reject(new Error("function not deployed")) : Promise.resolve(result);
      },
    }),
    useMutation: (ref: unknown) => {
      return async (args: unknown) => {
        const fn = state.mutations.get(ref) ?? (async () => ({}));
        const result = await fn(args as never);
        for (const listener of state.listeners) listener();
        return result;
      };
    },
    useQuery_experimental: ({ query, args }: { query: unknown; args: unknown }) => {
      const [, setVersion] = React.useState(0);
      React.useEffect(() => {
        const listener = () => setVersion((version) => version + 1);
        state.listeners.add(listener);
        return () => {
          state.listeners.delete(listener);
        };
      }, []);
      state.subscriptions.push({ query, args });
      if (args === "skip") return { status: "pending" };
      const result = state.queries.get(query);
      if (result instanceof Error) return { status: "error", error: result };
      if (result === undefined) return { status: "error", error: new Error("function not deployed") };
      return { status: "success", data: result };
    },
  };
});

import {
  acceptInviteRef,
  addQuestStepRef,
  answerQuestionRef,
  boardReadRef,
  boardSliceRef,
  createCategoryRef,
  createInviteRef,
  createProgressionRef,
  createQuestRef,
  createResourceRef,
  createRoutingRef,
  createTaskRef,
  declineInviteRef,
  listAlertsRef,
  listCategoriesRef,
  listGroupsRef,
  listInvitesRef,
  listResourcesRef,
  listRoutingsRef,
  logProgressionRef,
  meRef,
  readAlertRef,
  removeTaskRef,
  setActivityRef,
  toggleTaskRef,
  updateAlertRef,
  updateTaskRef,
} from "../src/homeApi";
import type { BoardSlice } from "../src/homeTypes";
import { Shell } from "../src/Shell";

const taskId = "task-1" as Id<"tasks">;

const DESTINATIONS = ["Messages", "Tasks", "Groups", "Categories", "Resources"] as const;

const CREATE_LABEL: Record<(typeof DESTINATIONS)[number], string> = {
  Messages: "Compose message",
  Tasks: "Create task",
  Groups: "Create group",
  Categories: "Create category",
  Resources: "Create resource",
};

const MENU = ["Achievements", "Manage", "Settings", "About", "Changelog"] as const;

const board: BoardSlice = {
  tasks: [
    {
      id: taskId,
      title: "Water the plants",
      done: false,
      dueAt: null,
      origin: "self",
      seenAt: 1,
    },
  ],
  progressions: [
    {
      id: "p1",
      title: "Finish the book",
      mode: "meter",
      current: 150,
      target: 320,
      unit: "pages",
    },
  ],
  quests: [
    {
      id: "quest-1",
      title: "Fix the window",
      status: "active",
      waiting: false,
      steps: [{ id: "step-1", title: "Call the landlord", gate: "available", done: false }],
    },
  ],
  alerts: [
    {
      id: "alert-9",
      title: "Landlord wrote",
      origin: "member",
      seenAt: null,
      groupId: "g1",
      source: "member",
    },
    {
      id: "alert-self",
      title: "Note to self",
      origin: "self",
      seenAt: 1,
      groupId: "g2",
      source: "self",
    },
  ],
  questions: [
    {
      id: "q1",
      prompt: "Buy glass?",
      origin: "agent",
      seenAt: null,
      options: [
        { id: "opt-buy", label: "Buy glass" },
        { id: "opt-else", label: "Something else" },
      ],
    },
  ],
  unseen: { tasks: 3, daily: 0, weekly: 0, monthly: 0, events: 0 },
  defaultGroupId: "g1",
  achievements: {
    completedTasks: 4,
    missedTasks: 1,
    supersededTasks: 0,
    progressionCurrent: 150,
    progressionTarget: 320,
    questsActive: 1,
    questsCompleted: 0,
  },
};

function mutation(ref: unknown) {
  const fn = state.mutations.get(ref);
  if (!fn) throw new Error("Missing fake mutation");
  return fn as ReturnType<typeof vi.fn>;
}

function destinationButton(name: string) {
  const navigation = screen.getByRole("navigation", { name: "Destinations" });
  return within(navigation).getByRole("button", { name: new RegExp(`^${name}(, \\d+ new)?$`) });
}

function primaryButton(name: string) {
  const navigation = screen.getByRole("navigation", { name: "Primary" });
  return within(navigation).getByRole("button", { name: new RegExp(`^${name}(, \\d+ new)?$`) });
}

async function openMenu(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
  const drawer = await screen.findByRole("dialog", { name: "Menu" });
  await user.click(within(drawer).getByRole("button", { name: label }));
}

function renderShell(view?: string) {
  window.history.replaceState({}, "", view ? `/?view=${view}` : "/");
  return render(<Shell />);
}

beforeEach(() => {
  state.mutations.clear();
  state.queries.clear();
  state.subscriptions.length = 0;
  state.listeners.clear();
  state.mutations.set(boardSliceRef, vi.fn(async () => board));
  state.queries.set(boardReadRef, board);
  state.mutations.set(createTaskRef, vi.fn(async () => ({ id: "created-task" })));
  state.mutations.set(updateTaskRef, vi.fn(async () => ({})));
  state.mutations.set(toggleTaskRef, vi.fn(async () => ({})));
  state.mutations.set(removeTaskRef, vi.fn(async () => ({})));
  state.mutations.set(readAlertRef, vi.fn(async () => ({})));
  state.mutations.set(updateAlertRef, vi.fn(async () => ({})));
  state.mutations.set(acceptInviteRef, vi.fn(async () => ({})));
  state.mutations.set(declineInviteRef, vi.fn(async () => ({})));
  state.mutations.set(answerQuestionRef, vi.fn(async () => ({})));
  state.mutations.set(logProgressionRef, vi.fn(async () => ({})));
  state.mutations.set(createProgressionRef, vi.fn(async () => ({ id: "p2" })));
  state.mutations.set(createQuestRef, vi.fn(async () => ({ id: "quest-2" })));
  state.mutations.set(addQuestStepRef, vi.fn(async () => ({ id: "step-2" })));
  state.mutations.set(createCategoryRef, vi.fn(async () => ({ id: "cat-2" })));
  state.mutations.set(createResourceRef, vi.fn(async () => ({ id: "res-2" })));
  state.mutations.set(createInviteRef, vi.fn(async () => ({ id: "inv-2" })));
  state.mutations.set(createRoutingRef, vi.fn(async () => ({ id: "route-2" })));
  state.mutations.set(setActivityRef, vi.fn(async () => ({})));
  state.queries.set(listAlertsRef, []);
  state.queries.set(meRef, {
    _id: "u1",
    name: "Ada Lovelace",
    email: "ada@example.com",
    resetMinute: 0,
  });
  state.queries.set(listGroupsRef, {
    groups: [
      { id: "g1", name: "Personal", isDefault: true, role: "owner", canInvite: true },
      {
        id: "g2",
        name: "Household",
        role: "owner",
        canInvite: true,
        memberCount: 2,
        members: [{ id: "u1", role: "owner" }],
      },
    ],
    me: { id: "u1", name: "Ada Lovelace", email: "ada@example.com" },
  });
  state.queries.set(listInvitesRef, {
    invites: [{ id: "inv1", groupId: "g-other", email: "sam@example.com", status: "pending", origin: "member" }],
  });
  state.queries.set(listCategoriesRef, [{ id: "cat1", name: "Home" }]);
  state.queries.set(listResourcesRef, [{ id: "res1", title: "Milk", quantity: 1, unit: "L" }]);
  state.queries.set(listRoutingsRef, {
    routings: [{ id: "r1", name: "Morning", trigger: "cron", cadence: "daily", executionKind: "createTask" }],
  });
});

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
});

describe("shell navigation", () => {
  it("opens Messages first, keeps messages out of Tasks, and hides the personal-group icon", async () => {
    renderShell();
    const personal = await screen.findByLabelText("Open Landlord wrote");
    const shared = await screen.findByLabelText("Open Note to self");
    expect(within(personal).queryByText("Group")).toBeNull();
    expect(within(shared).getByText("Group")).toBeTruthy();

    await userEvent.click(destinationButton("Tasks"));
    const tasks = screen.getByRole("region", { name: "Tasks" });
    expect(within(tasks).queryByText("Landlord wrote")).toBeNull();
    expect(within(tasks).queryByText("Note to self")).toBeNull();
    expect(within(tasks).getByText("Water the plants")).toBeTruthy();
  });

  it("shows new-message and new-task counters in the main menu", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByRole("region", { name: "Tasks" });

    await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
    const drawer = await screen.findByRole("dialog", { name: "Menu" });
    expect(within(drawer).getByRole("button", { name: "Messages, 1 new" })).toBeTruthy();
    expect(within(drawer).getByRole("button", { name: "Tasks, 3 new" })).toBeTruthy();
    for (const label of ["Groups", "Categories", "Resources"] as const) {
      expect(within(drawer).getByRole("button", { name: label })).toBeTruthy();
    }
  });

  it("opens Groups, Categories, and Resources from the menu", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByRole("region", { name: "Tasks" });

    for (const label of ["Groups", "Categories", "Resources"] as const) {
      await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
      const drawer = await screen.findByRole("dialog", { name: "Menu" });
      await user.click(within(drawer).getByRole("button", { name: label }));
      expect(await screen.findByRole("region", { name: label })).toBeTruthy();
    }
  });

  it("opens every destination from the sidebar and the phone bar", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    expect(await screen.findByRole("region", { name: "Tasks" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Menu" })).toBeNull();

    for (const label of DESTINATIONS) {
      await user.click(destinationButton(label));
      expect(screen.getByRole("region", { name: label })).toBeTruthy();
      expect(destinationButton(label).getAttribute("aria-current")).toBe("page");
      expect(screen.getAllByRole("button", { name: CREATE_LABEL[label] }).length).toBeGreaterThan(0);
      expect(screen.getByText("Select an item.")).toBeTruthy();

      await user.click(primaryButton(label));
      expect(primaryButton(label).getAttribute("aria-current")).toBe("page");
      expect(screen.getByRole("region", { name: label })).toBeTruthy();
    }
  });

  it("opens every menu page", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByRole("region", { name: "Tasks" });

    for (const label of MENU) {
      await openMenu(user, label);
      const page = screen.getByRole("region", { name: label });
      expect(within(page).getByRole("heading", { name: label })).toBeTruthy();
      if (label === "Achievements") {
        expect(within(page).getByText("Completed tasks").parentElement?.textContent).toContain("4");
        expect(within(page).getByText("Quests active").parentElement?.textContent).toContain("1");
      }
      if (label === "Manage") {
        await user.click(within(page).getByRole("tab", { name: "Routines" }));
        expect(within(page).getByText("Morning")).toBeTruthy();
      }
      if (label === "About") {
        expect(within(page).getByText("Manager")).toBeTruthy();
      }
    }

    await openMenu(user, "Settings");
    expect(screen.getByRole("button", { name: "Others" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Select an item.")).toBeTruthy();
  });

  it("keeps Contacts scoped to Groups and removes the Manage Groups tab", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByRole("region", { name: "Tasks" });

    await openMenu(user, "Manage");
    const page = screen.getByRole("region", { name: "Manage" });
    expect(within(page).queryByRole("tab", { name: "Groups" })).toBeNull();
    expect(within(page).queryByRole("button", { name: "Open groups" })).toBeNull();
    await user.click(within(page).getByRole("tab", { name: "Contacts" }));
    expect(within(page).queryByRole("button", { name: "Invite" })).toBeNull();
    await user.click(within(page).getByRole("button", { name: "Choose a group" }));
    expect(screen.getByRole("region", { name: "Groups" })).toBeTruthy();
  });

  it("reloads every Tasks chip and clears the open row", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await user.click(await screen.findByLabelText("Open Water the plants"));
    expect(within(screen.getByLabelText("Detail")).getByText("Water the plants")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /^Daily/ }));
    expect(screen.getByText("Select an item.")).toBeTruthy();

    const chips = [
      ["Quests", "tasks"],
      ["Daily", "daily"],
      ["Weekly", "weekly"],
      ["Monthly", "monthly"],
      ["Events", "events"],
    ] as const;
    expect(screen.getByRole("tab", { name: /^Quests/ }).textContent).toContain("2");
    for (const [label, tab] of chips) {
      await user.click(screen.getByRole("tab", { name: new RegExp(`^${label}`) }));
      expect(screen.getByText("Select an item.")).toBeTruthy();
      expect(
        state.subscriptions.some(
          (call) =>
            call.query === boardReadRef &&
            call.args !== "skip" &&
            (call.args as { tab?: string }).tab === tab,
        ),
      ).toBe(true);
    }
  });

  it("switches the group and can return to all groups", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByRole("region", { name: "Tasks" });
    expect(screen.getByRole("button", { name: "Group switcher" }).textContent).toContain("Groups");

    await user.click(screen.getByRole("button", { name: "Group switcher" }));
    await user.click(await screen.findByRole("menuitem", { name: /Personal/ }));
    await waitFor(() =>
      expect(
        state.subscriptions.some(
          (call) =>
            call.query === boardReadRef &&
            call.args !== "skip" &&
            (call.args as { groupId?: string }).groupId === "g1",
        ),
      ).toBe(true),
    );
    expect(screen.getByRole("button", { name: "Group switcher" }).textContent).toContain("Personal");

    await user.click(screen.getByRole("button", { name: "Group switcher" }));
    await user.click(await screen.findByRole("menuitem", { name: "All" }));
    await waitFor(() => {
      const reads = state.subscriptions.filter(
        (call) => call.query === boardReadRef && call.args !== "skip",
      );
      const last = reads.at(-1)?.args as { groupId?: string; tab: string };
      expect(last.groupId).toBeUndefined();
      expect(last.tab).toBe("tasks");
    });
    expect(screen.getByRole("button", { name: "Group switcher" }).textContent).toContain("Groups");
  });
});

describe("shell item actions", () => {
  it("saves a group and category and shows them when the task is opened again", async () => {
    const user = userEvent.setup();
    state.queries.set(listCategoriesRef, [
      { id: "cat-home", name: "Home", groupId: "g1" },
      { id: "cat-kitchen", name: "Kitchen", groupId: "g2" },
    ]);
    state.queries.set(boardReadRef, {
      ...board,
      tasks: [
        {
          ...board.tasks[0],
          title: "Wash up",
          notes: "After dinner",
          groupId: "g2",
          categoryId: "cat-kitchen",
        },
      ],
    });
    renderShell("tasks");

    await user.click(screen.getByRole("button", { name: "Create task" }));
    const form = screen.getByLabelText("New task");
    expect(within(form).getByLabelText("Kind")).toBeTruthy();
    expect(within(form).getByLabelText("Notes")).toBeTruthy();
    await user.type(within(form).getByLabelText("Title"), "Wash the dishes");
    await user.type(within(form).getByLabelText("Notes"), "After dinner");
    await user.selectOptions(within(form).getByLabelText("Group"), "g2");
    await user.selectOptions(within(form).getByLabelText("Category"), "cat-kitchen");
    await user.click(within(form).getByRole("button", { name: "Create task" }));
    await waitFor(() =>
      expect(mutation(createTaskRef)).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Wash the dishes",
          notes: "After dinner",
          groupId: "g2",
          categoryId: "cat-kitchen",
        }),
      ),
    );

    await user.click(await screen.findByLabelText("Open Wash up"));
    const detail = screen.getByLabelText("Row detail");
    expect(within(detail).getByText("Household")).toBeTruthy();
    expect(within(detail).getByText("Kitchen")).toBeTruthy();
    await user.click(within(detail).getByRole("button", { name: "Edit" }));
    const edit = screen.getByLabelText("Edit task");
    expect((within(edit).getByLabelText("Kind") as HTMLSelectElement).value).toBe("task");
    expect((within(edit).getByLabelText("Group") as HTMLSelectElement).value).toBe("g2");
    expect((within(edit).getByLabelText("Category") as HTMLSelectElement).value).toBe("cat-kitchen");
    expect((within(edit).getByLabelText("Notes") as HTMLInputElement).value).toBe("After dinner");
  });

  it("does not offer a group the viewer cannot write", async () => {
    const user = userEvent.setup();
    state.queries.set(listGroupsRef, {
      groups: [
        { id: "g1", name: "Personal", isDefault: true, role: "owner", canInvite: true },
        { id: "g3", name: "Shared view", role: "viewer", canInvite: false },
      ],
      me: { id: "u1", name: "Ada Lovelace", email: "ada@example.com" },
    });
    renderShell("tasks");
    await user.click(screen.getByRole("button", { name: "Create task" }));
    const form = screen.getByLabelText("New task");
    const group = within(form).getByLabelText("Group") as HTMLSelectElement;
    expect(group.value).toBe("g1");
    expect(within(form).queryByRole("option", { name: "Shared view" })).toBeNull();
    expect(within(form).getByRole("option", { name: "Personal (default)" })).toBeTruthy();
  });

  it("creates a task", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByRole("region", { name: "Tasks" });
    await user.click(screen.getByRole("button", { name: "Create task" }));
    const form = screen.getByLabelText("New task");
    await user.type(within(form).getByLabelText("Title"), "Take the bins out");
    await user.click(within(form).getByRole("button", { name: "Create task" }));
    await waitFor(() =>
      expect(mutation(createTaskRef)).toHaveBeenCalledWith(expect.objectContaining({ title: "Take the bins out" }))
    );
  });

  it("edits a task from the detail pane and keeps delete on the edit screen", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await user.click(await screen.findByLabelText("Open Water the plants"));
    const detail = screen.getByLabelText("Row detail");
    expect(within(detail).queryByText("task")).toBeNull();
    expect(within(detail).queryByRole("button", { name: "Delete task" })).toBeNull();
    expect(within(detail).getByRole("button", { name: "Back" }).parentElement).toBe(
      within(detail).getByRole("button", { name: "Edit" }).parentElement,
    );

    await user.click(within(detail).getByRole("button", { name: "Edit" }));
    const form = screen.getByLabelText("Edit task");
    await user.clear(within(form).getByLabelText("Title"));
    await user.type(within(form).getByLabelText("Title"), "Water the herbs");
    await user.click(within(form).getByRole("button", { name: "Save task" }));
    await waitFor(() =>
      expect(mutation(updateTaskRef)).toHaveBeenCalledWith(
        expect.objectContaining({ id: String(taskId), title: "Water the herbs" }),
      )
    );

    await user.click(await screen.findByLabelText("Open Water the plants"));
    await user.click(within(screen.getByLabelText("Row detail")).getByRole("button", { name: "Edit" }));
    await user.click(within(screen.getByLabelText("Edit task")).getByRole("button", { name: "Delete task" }));
    const confirm = screen.getByRole("button", { name: "Delete" });
    expect(confirm.className).toContain("text-muted-foreground");
    expect(confirm.className).not.toContain("bg-destructive");
    await user.click(confirm);
    await waitFor(() => expect(mutation(removeTaskRef)).toHaveBeenCalledWith({ id: String(taskId) }));
  });

  it("opens a message to mark it read, then edits it without a redundant read action", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(await screen.findByLabelText("Open Landlord wrote"));
    await waitFor(() => expect(mutation(readAlertRef)).toHaveBeenCalledWith({ id: "alert-9" }));

    const detail = screen.getByLabelText("Row detail");
    expect(within(detail).queryByText("message")).toBeNull();
    expect(within(detail).queryByRole("button", { name: "Mark as read" })).toBeNull();
    await user.click(within(detail).getByRole("button", { name: "Edit" }));
    const form = screen.getByLabelText("Edit message");
    await user.clear(within(form).getByLabelText("Title"));
    await user.type(within(form).getByLabelText("Title"), "Landlord replied");
    await user.click(within(form).getByRole("button", { name: "Save message" }));
    await waitFor(() =>
      expect(mutation(updateAlertRef)).toHaveBeenCalledWith({
        id: "alert-9",
        title: "Landlord replied",
        body: "",
        categoryId: null,
      })
    );
  });

  it("creates a quest and adds a step from an existing task", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByText("Fix the window");

    await openMenu(user, "Manage");
    await user.click(screen.getByRole("tab", { name: "Tracks" }));
    await user.click(screen.getByRole("button", { name: "Create quest" }));
    const form = screen.getByLabelText("New quest");
    await user.type(within(form).getByLabelText("Title"), "Paint the hall");
    await user.click(within(form).getByRole("button", { name: "Create quest" }));
    await waitFor(() => expect(mutation(createQuestRef)).toHaveBeenCalledWith({ title: "Paint the hall" }));

    await user.click(screen.getByRole("button", { name: "Add step" }));
    expect(mutation(addQuestStepRef)).not.toHaveBeenCalled();
    const detail = screen.getByLabelText("Row detail");
    expect(within(detail).getByRole("list", { name: "Quest steps" }).textContent).toContain("Call the landlord");
    await user.click(within(detail).getByRole("button", { name: "Add step" }));
    await waitFor(() =>
      expect(mutation(addQuestStepRef)).toHaveBeenCalledWith({ questId: "quest-1", taskId: String(taskId) })
    );
    expect(screen.queryByText(/opens with its own flow/)).toBeNull();
  });

  it("creates a progression and logs an amount from the row and the detail", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByText("Finish the book");

    await openMenu(user, "Manage");
    await user.click(screen.getByRole("tab", { name: "Tracks" }));
    await user.click(screen.getByRole("button", { name: "Create progression" }));
    const form = screen.getByLabelText("New progression");
    await user.type(within(form).getByLabelText("Title"), "Read");
    await user.type(within(form).getByLabelText("Target"), "320");
    await user.type(within(form).getByLabelText("Unit"), "pages");
    await user.click(within(form).getByRole("button", { name: "Create progression" }));
    await waitFor(() =>
      expect(mutation(createProgressionRef)).toHaveBeenCalledWith({ title: "Read", target: 320, unit: "pages" })
    );

    await user.click(screen.getByRole("button", { name: "Log" }));
    await waitFor(() =>
      expect(mutation(logProgressionRef)).toHaveBeenCalledWith({ progressionId: "p1", amount: 1 })
    );

    await user.click(screen.getByLabelText("Open Finish the book"));
    const detail = screen.getByLabelText("Row detail");
    const amount = within(detail).getByLabelText("Amount");
    await user.clear(amount);
    await user.type(amount, "20");
    await user.click(within(detail).getByRole("button", { name: "Log" }));
    await waitFor(() =>
      expect(mutation(logProgressionRef)).toHaveBeenCalledWith({ progressionId: "p1", amount: 20 })
    );
    expect(screen.queryByText(/opens with its own flow/)).toBeNull();
  });

  it("marks a task done", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await user.click(await screen.findByRole("button", { name: "Done" }));
    await waitFor(() => expect(mutation(toggleTaskRef)).toHaveBeenCalledWith({ id: String(taskId) }));
  });

  it("shows the mutation error when marking a task done fails", async () => {
    state.mutations.set(toggleTaskRef, vi.fn(async () => {
      throw new Error("toggle failed");
    }));
    const user = userEvent.setup();
    renderShell("tasks");
    await user.click(await screen.findByRole("button", { name: "Done" }));
    expect((await screen.findByRole("alert")).textContent).toContain("toggle failed");
  });

  it("does not offer to accept an invite the viewer sent", async () => {
    state.queries.set(listInvitesRef, {
      invites: [
        { id: "sent", groupId: "g1", email: "sam2@example.com", status: "pending", origin: "self" },
        { id: "incoming", groupId: "g-other", email: "sam@example.com", status: "pending", origin: "member" },
      ],
    });
    renderShell("tasks");
    await screen.findByText("Invite sam@example.com");
    expect(screen.queryByText("Invite sam2@example.com")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Accept" })).toHaveLength(1);
  });

  it("accepts and declines an invite", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByText("Invite sam@example.com");

    await user.click(screen.getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(mutation(acceptInviteRef)).toHaveBeenCalledWith({ inviteId: "inv1" }));

    await user.click(screen.getByRole("button", { name: "Decline" }));
    await waitFor(() => expect(mutation(declineInviteRef)).toHaveBeenCalledWith({ inviteId: "inv1" }));
  });

  it("answers a question by choosing an option", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await user.click(await screen.findByRole("button", { name: "Answer" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mutation(answerQuestionRef)).not.toHaveBeenCalled();

    const detail = screen.getByLabelText("Row detail");
    await user.click(within(detail).getByRole("button", { name: "Buy glass" }));
    await waitFor(() =>
      expect(mutation(answerQuestionRef)).toHaveBeenCalledWith({ questionId: "q1", optionId: "opt-buy" })
    );
  });

  it("creates a category, a resource, and an invite; identifies the current group member", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByRole("region", { name: "Tasks" });

    await user.click(destinationButton("Categories"));
    expect(await screen.findByText("Home")).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "Create category" })[0]);
    const category = screen.getByLabelText("New category");
    await user.type(within(category).getByLabelText("Name"), "Health");
    await user.click(within(category).getByRole("button", { name: "Create category" }));
    await waitFor(() => expect(mutation(createCategoryRef)).toHaveBeenCalledWith({ name: "Health" }));

    await user.click(destinationButton("Resources"));
    expect(await screen.findByText("Milk")).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "Create resource" })[0]);
    const resource = screen.getByLabelText("New resource");
    await user.type(within(resource).getByLabelText("Title"), "Rice");
    await user.clear(within(resource).getByLabelText("Quantity"));
    await user.type(within(resource).getByLabelText("Quantity"), "2");
    await user.click(within(resource).getByRole("button", { name: "Create resource" }));
    await waitFor(() =>
      expect(mutation(createResourceRef)).toHaveBeenCalledWith({ title: "Rice", quantity: 2 })
    );

    await user.click(destinationButton("Groups"));
    expect(await screen.findByText("Personal")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send invite" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Open Household" }));
    const group = screen.getByLabelText("Group detail");
    expect(within(group).getByText("Ada Lovelace")).toBeTruthy();
    expect(within(group).getByText("You")).toBeTruthy();
    expect(within(group).getByText("ada@example.com")).toBeTruthy();
    expect(within(group).queryByRole("button", { name: "Delete group" })).toBeNull();
    await user.click(
      within(group).getByRole("button", { name: "Invite people" })
    );
    const invite = screen.getByLabelText("Invite to group");
    await user.type(within(invite).getByLabelText("Email"), "sam2@example.com");
    await user.click(within(invite).getByRole("button", { name: "Send invite" }));
    await waitFor(() =>
      expect(mutation(createInviteRef)).toHaveBeenCalledWith({ groupId: "g2", email: "sam2@example.com" })
    );
  });

  it("saves the Tasks activity setting and creates a routing", async () => {
    const user = userEvent.setup();
    renderShell("tasks");
    await screen.findByRole("region", { name: "Tasks" });

    await openMenu(user, "Settings");
    await user.click(screen.getByRole("button", { name: "None" }));
    await waitFor(() => expect(mutation(setActivityRef)).toHaveBeenCalledWith({ value: "none" }));

    await openMenu(user, "Manage");
    const page = screen.getByRole("region", { name: "Manage" });
    await user.click(within(page).getByRole("tab", { name: "Routines" }));
    expect(within(page).getByText("Morning")).toBeTruthy();
    await user.type(within(page).getByLabelText("Name"), "Evening");
    await user.type(within(page).getByLabelText("Task title"), "Lock the door");
    await user.click(within(page).getByRole("button", { name: "Create routing" }));
    await waitFor(() =>
      expect(mutation(createRoutingRef)).toHaveBeenCalledWith({
        name: "Evening",
        trigger: "cron",
        cadence: "daily",
        executionKind: "createTask",
        title: "Lock the door",
      })
    );
  });
});
