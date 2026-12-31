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

