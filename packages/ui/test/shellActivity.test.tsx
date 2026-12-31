import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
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
  boardSliceRef,
  createAlertRef,
  createEventRef,
  createGroupRef,
  createTaskRef,
  listAlertsRef,
  meRef,
  removeTaskRef,
  updateTaskRef,
} from "../src/homeApi";
import type { BoardSlice } from "../src/homeTypes";
import { activityVisible } from "../src/shellFacts";
import type { FeedRow } from "../src/shellTypes";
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
    await waitFor(() => expect(row.querySelector(".lucide-house")).toBeTruthy());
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

