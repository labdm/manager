import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Id } from "@manager/backend/convex/_generated/dataModel";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  mutations: new Map<unknown, (...args: never[]) => Promise<unknown>>(),
  queries: new Map<unknown, unknown>(),
  subscriptions: [] as Array<{ query: unknown; args: unknown }>,
  connection: { hasEverConnected: true, isWebSocketConnected: true },
  listeners: new Set<(value: { hasEverConnected: boolean; isWebSocketConnected: boolean }) => void>(),
}));

vi.mock("convex/react", async () => {
  const React = await import("react");
  return {
    useConvex: () => ({
      connectionState: () => state.connection,
      subscribeToConnectionState: (listener: (value: typeof state.connection) => void) => {
        state.listeners.add(listener);
        return () => state.listeners.delete(listener);
      },
      query: (ref: unknown) => {
        const result = state.queries.get(ref);
        if (result instanceof Error) return Promise.reject(result);
        return result === undefined ? Promise.reject(new Error("function not deployed")) : Promise.resolve(result);
      },
    }),
    useMutation: (ref: unknown) => {
      return async (args: unknown) => {
        const fn = state.mutations.get(ref) ?? (async () => ({}));
        const result = await fn(args as never);
        for (const listener of state.listeners) listener(state.connection);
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
      const stored = state.queries.get(query);
      const result = typeof stored === "function" ? stored(args) : stored;
      if (result instanceof Error) return { status: "error", error: result };
      if (result === undefined) return { status: "error", error: new Error("function not deployed") };
      return { status: "success", data: result };
    },
  };
});

import {
  boardReadRef,
  listTasksRef,
  boardSliceRef,
  createAlertRef,
  createEventRef,
  createGroupRef,
  createTaskRef,
  listAlertsRef,
  listGroupsRef,
  meRef,
  removeTaskRef,
  setActivityRef,
  toggleTaskRef,
  updateTaskRef,
} from "../src/homeApi";
import type { BoardSlice } from "../src/homeTypes";
import { activityVisible } from "../src/shellFacts";
import type { FeedRow } from "../src/shellTypes";
import { OFFLINE_MESSAGE } from "../src/offline";
import { Shell } from "../src/Shell";

const taskId = "task-1" as Id<"tasks">;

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
  progressions: [],
  quests: [],
  alerts: [],
  questions: [],
};

function mutation(ref: unknown) {
  const fn = state.mutations.get(ref);
  if (!fn) throw new Error("Missing fake mutation");
  return fn;
}

function destinationButton(name: string) {
  const navigation = screen.getAllByRole("navigation", { name: "Destinations" })[0];
  return within(navigation).getByRole("button", { name });
}

beforeEach(() => {
  state.mutations.clear();
  state.queries.clear();
  state.subscriptions.length = 0;
  state.listeners.clear();
  state.mutations.set(boardSliceRef, vi.fn(async () => board));
  state.queries.set(boardReadRef, board);
  state.mutations.set(createTaskRef, vi.fn(async () => ({ id: "created" })));
  state.mutations.set(createEventRef, vi.fn(async () => ({ id: "event-1" })));
  state.mutations.set(removeTaskRef, vi.fn(async () => ({ success: true })));
  state.mutations.set(updateTaskRef, vi.fn(async () => ({ id: "task-1" })));
  state.mutations.set(createGroupRef, vi.fn(async () => ({ id: "group-2" })));
  state.mutations.set(createAlertRef, vi.fn(async () => ({ id: "alert-1" })));
});

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
  state.connection = { hasEverConnected: true, isWebSocketConnected: true };
  state.listeners.clear();
  localStorage.removeItem("manager.theme");
  document.documentElement.classList.remove("dark");
});

function dropSocket() {
  state.connection = { hasEverConnected: true, isWebSocketConnected: false };
  act(() => {
    for (const listener of state.listeners) listener(state.connection);
  });
}

describe("activity on Tasks", () => {
  const message = (origin: string): FeedRow => ({
    id: origin,
    type: "message",
    title: origin,
    origin,
  });

  it("keeps other people's messages and hides your own by default", () => {
    expect(activityVisible(message("member"), "others")).toBe(true);
    expect(activityVisible(message("agent"), "others")).toBe(true);
    expect(activityVisible(message("self"), "others")).toBe(false);
    expect(activityVisible({ id: "task", type: "task", title: "Mine", origin: "self" }, "others")).toBe(
      true
    );
  });

  it("reads the saved setting and filters activity rows on the tasks feed", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/?view=tasks");
    state.queries.set(meRef, {
      _id: "user-1",
      name: "Ada",
      activityOnTasks: "others",
    });
    state.queries.set(listAlertsRef, [
      { id: "act-member", title: "Sam finished the dishes", kind: "activity", authorOrigin: "member" },
      { id: "act-self", title: "You logged a journal", kind: "activity", authorOrigin: "self" },
      { id: "note-1", title: "A private note", kind: "note", authorOrigin: "member" },
    ]);
    render(<Shell />);

    expect(await screen.findByLabelText("Open Water the plants")).toBeTruthy();
    expect(await screen.findByLabelText("Open Sam finished the dishes")).toBeTruthy();
    expect(screen.queryByLabelText("Open You logged a journal")).toBeNull();
    expect(screen.queryByLabelText("Open A private note")).toBeNull();

    await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
    const drawer = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(drawer).getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("button", { name: "Others" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "None" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("hides activity rows until the saved setting is known", async () => {
    window.history.replaceState({}, "", "/?view=tasks");
    state.queries.set(listAlertsRef, [
      { id: "act-member", title: "Sam finished the dishes", kind: "activity", authorOrigin: "member" },
    ]);
    render(<Shell />);

    expect(await screen.findByLabelText("Open Water the plants")).toBeTruthy();
    expect(screen.queryByLabelText("Open Sam finished the dishes")).toBeNull();
  });

  it("applies a saved none setting to the tasks feed", async () => {
    window.history.replaceState({}, "", "/?view=tasks");
    state.queries.set(meRef, { _id: "user-1", name: "Ada", activityOnTasks: "none" });
    state.queries.set(listAlertsRef, [
      { id: "act-member", title: "Sam finished the dishes", kind: "activity", authorOrigin: "member" },
    ]);
    render(<Shell />);

    expect(await screen.findByLabelText("Open Water the plants")).toBeTruthy();
    expect(screen.queryByLabelText("Open Sam finished the dishes")).toBeNull();
  });

  it("keeps board category appearance when history omits it", async () => {
    window.history.replaceState({}, "", "/?view=tasks");
    state.queries.set(meRef, { _id: "user-1", name: "Ada", activityOnTasks: "others" });
    state.queries.set(boardReadRef, {
      ...board,
      alerts: [
        {
          id: "act-member",
          title: "Sam finished the dishes",
          kind: "activity",
          authorOrigin: "member",
          categoryId: "cat-1",
          categoryIcon: "house",
          categoryColor: "green",
        },
      ],
    });
    state.queries.set(listAlertsRef, [
      { id: "act-member", title: "Sam finished the dishes", kind: "activity", authorOrigin: "member" },
    ]);
    render(<Shell />);

    const row = await screen.findByLabelText("Open Sam finished the dishes");
    expect(row.querySelector(".lucide-house")).toBeTruthy();
    expect(row.innerHTML).toContain("green");
  });

  it("scopes activity rows to the selected group", async () => {
    window.history.replaceState({}, "", "/?view=tasks&group=g1");
    state.queries.set(meRef, { _id: "user-1", name: "Ada", activityOnTasks: "all" });
    state.queries.set(listAlertsRef, [
      {
        id: "act-home",
        title: "Home activity",
        kind: "activity",
        authorOrigin: "member",
        groupId: "g1",
      },
      {
        id: "act-away",
        title: "Other group activity",
        kind: "activity",
        authorOrigin: "member",
        groupId: "g2",
      },
    ]);
    render(<Shell />);

    expect(await screen.findByLabelText("Open Home activity")).toBeTruthy();
    expect(screen.queryByLabelText("Open Other group activity")).toBeNull();
  });

  it("keeps board activity on Tasks when history is unavailable", async () => {
    window.history.replaceState({}, "", "/?view=tasks");
    state.queries.set(meRef, { _id: "user-1", name: "Ada", activityOnTasks: "others" });
    state.queries.set(boardReadRef, {
      ...board,
      alerts: [
        {
          id: "act-board",
          title: "Board activity",
          kind: "activity",
          authorOrigin: "member",
          groupId: "g1",
        },
        {
          id: "note-board",
          title: "Board note",
          kind: "note",
          authorOrigin: "member",
          groupId: "g1",
        },
      ],
    });
    state.queries.set(listAlertsRef, new Error("history unavailable"));
    render(<Shell />);

    expect(await screen.findByLabelText("Open Board activity")).toBeTruthy();
    expect(screen.queryByLabelText("Open Board note")).toBeNull();
    expect(screen.getByLabelText("Open Water the plants")).toBeTruthy();
  });

  it("does not show activity when the events board fails", async () => {
    window.history.replaceState({}, "", "/?view=tasks&tab=events");
    state.queries.set(meRef, { _id: "user-1", name: "Ada", activityOnTasks: "all" });
    state.queries.set(boardReadRef, new Error("events unavailable"));
    state.queries.set(listAlertsRef, [
      { id: "act-member", title: "Sam finished the dishes", kind: "activity", authorOrigin: "member" },
    ]);
    render(<Shell />);

    expect(await screen.findByRole("region", { name: "Tasks" })).toBeTruthy();
    expect(screen.queryByLabelText("Open Sam finished the dishes")).toBeNull();
  });
});

describe("signed-in shell", () => {
  it("shows Tasks, no selection, detail after opening a row, and clears on a chip change", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/?view=tasks");
    render(<Shell />);

    expect(await screen.findByRole("region", { name: "Tasks" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Tasks" })).toBeNull();
    expect(screen.queryByText("All groups")).toBeNull();
    expect(screen.getByText("Select an item.")).toBeTruthy();
    const row = await screen.findByLabelText("Open Water the plants");

    await user.click(row);
    const detail = screen.getByLabelText("Row detail");
    expect(within(detail).getByText("Water the plants")).toBeTruthy();

    await user.click(screen.getByRole("tab", { name: /^Quests/ }));
    await user.click(screen.getByRole("tab", { name: "Daily" }));
    await waitFor(() => expect(screen.getByText("Select an item.")).toBeTruthy());
    expect(
      state.subscriptions.some(
        (call) =>
          call.query === boardReadRef &&
          call.args !== "skip" &&
          (call.args as { tab?: string }).tab === "daily",
      ),
    ).toBe(true);
  });

  it("opens a reminder on the slice that contains the task", async () => {
    state.queries.set(listTasksRef, [
      {
        id: "daily-1" as Id<"tasks">,
        title: "Take medicine",
        done: false,
        dueAt: null,
        origin: "self",
        seenAt: 1,
        routineKind: "daily",
        section: "daily",
      },
    ]);
    window.history.replaceState({}, "", "/?task=daily-1");
    render(<Shell />);

    expect(await screen.findByRole("heading", { name: "Take medicine" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Daily", selected: true })).toBeTruthy();
    expect(destinationButton("Tasks").getAttribute("aria-current")).toBe("page");
    await waitFor(() =>
      expect(new URLSearchParams(window.location.search).get("task")).toBeNull(),
    );
  });

  it("moves the group filter to the reminder task's group", async () => {
    state.queries.set(listTasksRef, [
      {
        id: "daily-1" as Id<"tasks">,
        title: "Take medicine",
        done: false,
        dueAt: null,
        origin: "self",
        seenAt: 1,
        routineKind: "daily",
        section: "daily",
        groupId: "g2",
      },
    ]);
    window.history.replaceState({}, "", "/?task=daily-1&group=g1");
    render(<Shell />);

    expect(await screen.findByRole("heading", { name: "Take medicine" })).toBeTruthy();
    await waitFor(() =>
      expect(new URLSearchParams(window.location.search).get("group")).toBe("g2"),
    );
  });

  it("opens a reminder even when the board query fails", async () => {
    state.queries.set(boardReadRef, new Error("board unavailable"));
    state.queries.set(listTasksRef, [
      {
        id: "daily-1" as Id<"tasks">,
        title: "Take medicine",
        done: false,
        dueAt: null,
        origin: "self",
        seenAt: 1,
        routineKind: "daily",
        section: "daily",
        groupId: "g2",
      },
    ]);
    window.history.replaceState({}, "", "/?task=daily-1&group=g1");
    render(<Shell />);

    expect(await screen.findByRole("heading", { name: "Take medicine" })).toBeTruthy();
    await waitFor(() =>
      expect(new URLSearchParams(window.location.search).get("group")).toBe("g2"),
    );
  });

  it("stays on the starting slice when a reminder task is gone", async () => {
    state.queries.set(listTasksRef, []);
    window.history.replaceState({}, "", "/?task=missing-1&tab=weekly");
    render(<Shell />);

    await waitFor(() => {
      expect(new URLSearchParams(window.location.search).get("task")).toBeNull();
      expect(screen.getByRole("tab", { name: "Weekly", selected: true })).toBeTruthy();
    });
  });

  it("waits for the board reconcile before giving up on a reminder", async () => {
    let reconciled = false;
    let finishReconcile: () => void = () => undefined;
    state.mutations.set(
      boardSliceRef,
      vi.fn(
        () =>
          new Promise((resolve) => {
            finishReconcile = () => resolve(board);
          }),
      ),
    );
    state.queries.set(listTasksRef, () =>
      reconciled
        ? [
            {
              id: "monthly-1" as Id<"tasks">,
              title: "Pay rent",
              done: false,
              dueAt: null,
              origin: "self",
              seenAt: 1,
              routineKind: "monthly",
              section: "monthly",
            },
          ]
        : [],
    );
    window.history.replaceState({}, "", "/?task=monthly-1");
    render(<Shell />);

    // The id stays in the URL while reconcile is pending, instead of the
    // shell concluding the task is gone.
    await waitFor(() =>
      expect(
        state.subscriptions.some((call) => call.query === listTasksRef && call.args !== "skip"),
      ).toBe(true),
    );
    expect(new URLSearchParams(window.location.search).get("task")).toBe("monthly-1");

    reconciled = true;
    act(() => finishReconcile());
    expect(await screen.findByRole("heading", { name: "Pay rent" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Monthly", selected: true })).toBeTruthy();
  });

  it("opens the task form from the compose shortcut", async () => {
    window.history.replaceState({}, "", "/?compose=task");
    render(<Shell />);

    expect(await screen.findByRole("region", { name: "New task" })).toBeTruthy();
    expect(destinationButton("Tasks").getAttribute("aria-current")).toBe("page");
  });

  it("opens Messages from the tab shortcut without treating it as a chip", async () => {
    window.history.replaceState({}, "", "/?tab=messages");
    render(<Shell />);

    expect(await screen.findByRole("region", { name: "Messages" })).toBeTruthy();
    expect(destinationButton("Messages").getAttribute("aria-current")).toBe("page");
    await waitFor(() =>
      expect(
        state.subscriptions.some(
          (call) =>
            call.query === boardReadRef &&
            call.args !== "skip" &&
            (call.args as { tab?: string }).tab === "tasks",
        ),
      ).toBe(true),
    );
  });

  it("opens Settings from the left menu drawer and closes the drawer", async () => {
    const user = userEvent.setup();
    render(<Shell />);

    await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
    const drawer = await screen.findByRole("dialog", { name: "Menu" });
    expect(within(drawer).queryByRole("menuitem", { name: "Settings" })).toBeNull();
    await user.click(within(drawer).getByRole("button", { name: "Settings" }));

    expect(screen.queryByRole("dialog", { name: "Menu" })).toBeNull();
    expect(screen.getByRole("region", { name: "Settings" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Others" })).toBeTruthy();
  });

  it("clears the undo toast when the destination changes", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/?view=tasks");
    render(<Shell />);

    await user.click(await screen.findByRole("button", { name: "Done" }));
    expect(await screen.findByText("Completed")).toBeTruthy();

    await user.click(destinationButton("Messages"));
    expect(screen.queryByText("Completed")).toBeNull();
  });

  it("checks for an update when About opens", async () => {
    const user = userEvent.setup();
    const onCheck = vi.fn();
    render(
      <Shell
        update={{
          status: "idle",
          available: false,
          onCheck,
          onApply: vi.fn(),
        }}
      />,
    );

    await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
    const drawer = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(drawer).getByRole("button", { name: "About" }));

    expect(screen.getByRole("region", { name: "About" })).toBeTruthy();
    expect(onCheck).toHaveBeenCalledTimes(1);
  });

  it("shows an injected account control instead of the old account page", async () => {
    const user = userEvent.setup();
    render(<Shell accountControl={<button type="button">Injected account</button>} />);

    await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
    const drawer = await screen.findByRole("dialog", { name: "Menu" });

    expect(within(drawer).getByRole("button", { name: "Injected account" })).toBeTruthy();
    expect(within(drawer).queryByRole("button", { name: "Manage account" })).toBeNull();
  });

  it("shows the profile inline in the menu drawer and moves sign out to Settings", async () => {
    const user = userEvent.setup();
    const signOut = vi.fn();
    const onManageAccount = vi.fn();
    render(
      <Shell
        profile={{ name: "Ada Lovelace", email: "ada@lab.dev" }}
        onSignOut={signOut}
        onManageAccount={onManageAccount}
      />,
    );

    expect(screen.queryByText("Ada Lovelace")).toBeNull();
    await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
    const drawer = await screen.findByRole("dialog", { name: "Menu" });

    expect(within(drawer).getByText("Ada Lovelace")).toBeTruthy();
    expect(within(drawer).getByText("ada@lab.dev")).toBeTruthy();
    expect(within(drawer).queryByRole("button", { name: "Sign out" })).toBeNull();

    await user.click(within(drawer).getByRole("button", { name: "Manage account" }));
    expect(onManageAccount).toHaveBeenCalled();

    await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
    const drawerAgain = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(drawerAgain).getByRole("button", { name: "Settings" }));
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalled();
  });

  it("opens the same drawer from the phone menu button", async () => {
    const user = userEvent.setup();
    render(<Shell />);

    const buttons = screen.getAllByRole("button", { name: "Menu" });
    expect(buttons).toHaveLength(2);
    await user.click(buttons[1]);

    const drawer = await screen.findByRole("dialog", { name: "Menu" });
    expect(within(drawer).getByRole("button", { name: "Settings" })).toBeTruthy();
  });

  it("submits a task title from create", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/?view=tasks");
    render(<Shell />);

    await user.click(await screen.findByRole("button", { name: "Create task" }));
    const form = screen.getByLabelText("New task");
    await user.type(within(form).getByLabelText("Title"), "Take the bins out");
    await user.type(within(form).getByLabelText("Notes"), "Before the truck");
    await user.click(within(form).getByRole("button", { name: "Create task" }));

    await waitFor(() =>
      expect(mutation(createTaskRef)).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Take the bins out", notes: "Before the truck" })
      )
    );
  });

  it("files a lesson as an event and does not create a task", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/?view=tasks");
    render(<Shell />);

    await user.click(await screen.findByRole("button", { name: "Create task" }));
    const form = screen.getByLabelText("New task");
    await user.type(within(form).getByLabelText("Title"), "Piano lesson");
    await user.click(within(form).getByRole("button", { name: "Add to calendar" }));

    await waitFor(() =>
      expect(mutation(createEventRef)).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Piano lesson", kind: "lesson" }),
      ),
    );
    expect(mutation(createTaskRef)).not.toHaveBeenCalled();
  });

  it("moves an edited task onto the calendar when it becomes a lesson", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/?view=tasks");
    render(<Shell />);

    await user.click(await screen.findByLabelText("Open Water the plants"));
    await user.click(within(screen.getByLabelText("Row detail")).getByRole("button", { name: "Edit" }));
    const form = screen.getByLabelText("Edit task");
    await user.clear(within(form).getByLabelText("Title"));
    await user.type(within(form).getByLabelText("Title"), "Piano lesson");
    await user.click(within(form).getByRole("button", { name: "Save event" }));

    await waitFor(() =>
      expect(mutation(createEventRef)).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Piano lesson", kind: "lesson" }),
      ),
    );
    expect(mutation(removeTaskRef)).toHaveBeenCalledWith({ id: String(taskId) });
    expect(mutation(updateTaskRef)).not.toHaveBeenCalled();
  });

  it("submits a group name on Groups", async () => {
    const user = userEvent.setup();
    render(<Shell />);

    await user.click(destinationButton("Groups"));
    await user.click(screen.getAllByRole("button", { name: "Create group" })[0]);
    const form = screen.getByLabelText("New group");
    await user.type(within(form).getByLabelText("Name"), "Household");
    await user.click(within(form).getByRole("button", { name: "Create group" }));

    await waitFor(() =>
      expect(mutation(createGroupRef)).toHaveBeenCalledWith({ name: "Household" })
    );
  });

  it("shows a new group when message history is unavailable", async () => {
    const user = userEvent.setup();
    const groups = [
      { id: "g1", name: "Personal", isDefault: true, role: "owner", canInvite: true },
    ];
    state.queries.set(listGroupsRef, { groups });
    state.queries.set(listAlertsRef, new Error("function not deployed"));
    state.mutations.set(createGroupRef, vi.fn(async () => {
      state.queries.set(listGroupsRef, {
        groups: [
          ...groups,
          { id: "g2", name: "Household", isDefault: false, role: "owner", canInvite: true },
        ],
      });
      return { id: "g2" };
    }));
    render(<Shell />);

    await user.click(destinationButton("Groups"));
    await screen.findByText("Personal");
    await user.click(screen.getAllByRole("button", { name: "Create group" })[0]);
    const form = screen.getByLabelText("New group");
    await user.type(within(form).getByLabelText("Name"), "Household");
    await user.click(within(form).getByRole("button", { name: "Create group" }));

    await waitFor(() => expect(screen.getByText("Household")).toBeTruthy());
  });

  it("shows the error when group creation fails", async () => {
    const user = userEvent.setup();
    state.queries.set(listGroupsRef, { groups: [] });
    state.mutations.set(createGroupRef, vi.fn(async () => {
      throw new Error("[Request ID: abc] Server Error Called by client");
    }));
    render(<Shell />);

    await user.click(destinationButton("Groups"));
    await user.click(screen.getAllByRole("button", { name: "Create group" })[0]);
    const form = screen.getByLabelText("New group");
    await user.type(within(form).getByLabelText("Name"), "Household");
    await user.click(within(form).getByRole("button", { name: "Create group" }));

    await waitFor(() =>
      expect(within(form).getByText("Could not create the group")).toBeTruthy()
    );
  });

  it("submits a message title from the Messages composer", async () => {
    const user = userEvent.setup();
    render(<Shell />);

    await user.click(destinationButton("Messages"));
    // Only the top-bar + creates a message; the list has no second composer.
    await user.click(screen.getByRole("button", { name: "Compose message" }));
    const form = screen.getByLabelText("New message");
    await user.type(within(form).getByLabelText("Title"), "Flight is Thursday");
    await user.click(within(form).getByRole("button", { name: "Send message" }));

    await waitFor(() =>
      expect(mutation(createAlertRef)).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Flight is Thursday" })
      )
    );
  });

  it("keeps scrolling, undo, and Settings usable when the websocket drops", async () => {    const user = userEvent.setup();
    const toggle = vi.fn(async () => ({}));
    const saveActivity = vi.fn(async () => ({}));
    state.mutations.set(toggleTaskRef, toggle);
    state.mutations.set(setActivityRef, saveActivity);
    window.history.replaceState({}, "", "/?view=tasks");
    render(<Shell />);

    await user.click(await screen.findByRole("button", { name: "Done" }));
    expect(await screen.findByText("Completed")).toBeTruthy();
    expect(toggle).toHaveBeenCalledTimes(1);

    dropSocket();

    expect(screen.getByText("You are offline")).toBeTruthy();
    const frame = document.querySelector(".shell-frame");
    expect(frame?.getAttribute("data-offline")).toBe("true");
    for (const child of Array.from(frame?.children ?? [])) {
      expect((child as HTMLElement).hasAttribute("inert")).toBe(false);
    }
    const viewport = document.querySelector("[data-radix-scroll-area-viewport]");
    expect(viewport).toBeTruthy();
    expect((viewport as HTMLElement).closest("[inert]")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.queryByText("Completed")).toBeNull();
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Done" }));
    expect((await screen.findByRole("alert")).textContent).toContain(OFFLINE_MESSAGE);
    expect(toggle).toHaveBeenCalledTimes(1);

    await user.click(screen.getAllByRole("button", { name: "Menu" })[0]);
    const drawer = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(drawer).getByRole("button", { name: "Settings" }));
    const settings = screen.getByRole("region", { name: "Settings" });
    expect(settings).toBeTruthy();

    await user.click(within(settings).getByRole("button", { name: "All" }));
    expect(saveActivity).not.toHaveBeenCalled();
    expect(within(settings).getByRole("alert").textContent).toContain(OFFLINE_MESSAGE);

    await user.click(within(settings).getByRole("button", { name: "Dark" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("shows a task that arrives from the server after the first paint", async () => {
    window.history.replaceState({}, "", "/?view=tasks");
    render(<Shell />);
    expect(await screen.findByLabelText("Open Water the plants")).toBeTruthy();

    state.queries.set(boardReadRef, {
      ...board,
      tasks: [
        ...board.tasks,
        { id: "task-2", title: "Feed the cat", done: false, dueAt: null, origin: "agent" },
      ],
    });
    for (const listener of state.listeners) listener(state.connection);

    expect(await screen.findByLabelText("Open Feed the cat")).toBeTruthy();
  });

  it("does not refresh or clear undo when the saved reset minute arrives", async () => {
    const user = userEvent.setup();
    state.queries.set(meRef, {
      _id: "u1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      resetMinute: 120,
    });
    state.mutations.set(toggleTaskRef, vi.fn(async () => ({})));
    const slice = vi.fn(async () => board);
    state.mutations.set(boardSliceRef, slice);
    window.history.replaceState({}, "", "/?view=tasks");
    render(<Shell />);

    await user.click(await screen.findByRole("button", { name: "Done" }));
    expect(await screen.findByRole("button", { name: "Undo" })).toBeTruthy();
    const slices = slice.mock.calls.length;

    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy());
    expect(slice.mock.calls.length).toBe(slices);
  });

  it("slices again when the profile arrives after a reset the opening slice missed", async () => {
    const user = userEvent.setup();
    const slicedAt = new Date(2026, 10, 28, 1, 50).getTime();
    const profileAt = new Date(2026, 10, 28, 2, 10).getTime();
    let now = slicedAt;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    const slice = vi.fn(async () => board);
    state.mutations.set(boardSliceRef, slice);
    state.mutations.set(toggleTaskRef, vi.fn(async () => ({})));
    window.history.replaceState({}, "", "/?view=tasks");
    render(<Shell />);

    await user.click(await screen.findByRole("button", { name: "Done" }));
    expect(await screen.findByRole("button", { name: "Undo" })).toBeTruthy();
    const slices = slice.mock.calls.length;

    now = profileAt;
    state.queries.set(meRef, {
      _id: "u1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      resetMinute: 120,
    });
    act(() => {
      for (const listener of state.listeners) listener(state.connection);
    });

    await waitFor(() => expect(slice.mock.calls.length).toBe(slices + 1));
    clock.mockRestore();
  });
});
