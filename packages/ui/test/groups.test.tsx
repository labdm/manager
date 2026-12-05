import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  mutations: new Map<unknown, (...args: never[]) => Promise<unknown>>(),
  queries: new Map<unknown, unknown>(),
  listeners: new Set<() => void>(),
}));

vi.mock("convex/react", async () => {
  const React = await import("react");
  return {
    useConvex: () => ({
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
      if (args === "skip") return { status: "pending" };
      const result = state.queries.get(query);
      if (result instanceof Error) return { status: "error", error: result };
      if (result === undefined) return { status: "error", error: new Error("function not deployed") };
      return { status: "success", data: result };
    },
  };
});

import { friendlyError } from "../src/ErrorReporting";
import {
  boardReadRef,
  boardSliceRef,
  createCategoryRef,
  createGroupRef,
  createInviteRef,
  listAlertsRef,
  listCategoriesRef,
  listGroupsRef,
  listInvitesRef,
  listResourcesRef,
  listRoutingsRef,
  removeGroupRef,
  renameGroupRef,
} from "../src/homeApi";
import { Shell } from "../src/Shell";

const groups = [
  {
    id: "g1",
    name: "Personal",
    isDefault: true,
    role: "owner",
    canInvite: true,
    memberCount: 1,
    members: [{ id: "u1", name: "Ada Lovelace", email: "ada@example.com", role: "owner" }],
  },
  {
    id: "g2",
    name: "Household",
    isDefault: false,
    icon: "house",
    color: "emerald",
    role: "owner",
    canInvite: true,
    memberCount: 3,
    members: [
      { id: "u1", name: "Ada Lovelace", email: "ada@example.com", role: "owner" },
      { id: "u2", name: "Sam Rivera", email: "sam@example.com", role: "editor" },
      { id: "u3", name: "Grace Hopper", email: "grace@example.com", role: "viewer" },
    ],
  },
];

function mutation(ref: unknown) {
  const fn = state.mutations.get(ref);
  if (!fn) throw new Error("Missing fake mutation");
  return fn as ReturnType<typeof vi.fn>;
}

async function openGroups(user: ReturnType<typeof userEvent.setup>) {
  const navigation = screen.getByRole("navigation", { name: "Destinations" });
  await user.click(within(navigation).getByRole("button", { name: "Groups" }));
  return screen.findByRole("region", { name: "Groups" });
}

beforeEach(() => {
  state.mutations.clear();
  state.queries.clear();
  state.listeners.clear();
  state.queries.set(boardReadRef, {
    tasks: [],
    progressions: [],
    quests: [],
    alerts: [],
    questions: [],
  });
  state.mutations.set(boardSliceRef, vi.fn(async () => ({
    tasks: [],
    progressions: [],
    quests: [],
    alerts: [],
    questions: [],
  })));
  state.mutations.set(createGroupRef, vi.fn(async () => ({ id: "g3" })));
  state.mutations.set(createCategoryRef, vi.fn(async () => ({ id: "cat-2" })));
  state.mutations.set(renameGroupRef, vi.fn(async () => ({ ...groups[1], name: "Home" })));
  state.mutations.set(removeGroupRef, vi.fn(async () => ({ success: true, id: "g2" })));
  state.mutations.set(createInviteRef, vi.fn(async (args: unknown) => {
    const { groupId, email } = args as { groupId: string; email: string };
    const current = state.queries.get(listInvitesRef) as { invites: unknown[] };
    state.queries.set(listInvitesRef, {
      invites: [
        ...current.invites,
        { id: "inv-2", groupId, email, status: "pending", origin: "self" },
      ],
    });
    return { id: "inv-2" };
  }));
  state.queries.set(listGroupsRef, { groups });
  state.queries.set(listAlertsRef, []);
  state.queries.set(listInvitesRef, {
    invites: [{ id: "inv1", groupId: "g2", email: "sam@example.com", status: "pending", origin: "member" }],
  });
  state.queries.set(listCategoriesRef, []);
  state.queries.set(listResourcesRef, []);
  state.queries.set(listRoutingsRef, { routings: [] });
});

afterEach(() => cleanup());

describe("Groups screen", () => {
  it("shows only group cards with member stats and no invite action before selection", async () => {
    const user = userEvent.setup();
    render(<Shell />);
    const list = await openGroups(user);

    expect(within(list).getByText("Groups hold the people and items you share.")).toBeTruthy();
    expect(within(list).getByRole("button", { name: "Open Household" })).toBeTruthy();
    expect(within(list).getByText("3 members")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send invite" })).toBeNull();
    expect(screen.queryByText("Invite sam@example.com")).toBeNull();
  });

  it("opens a group and scopes invitations to that group", async () => {
    const user = userEvent.setup();
    render(<Shell />);
    await openGroups(user);

    await user.click(screen.getByRole("button", { name: "Open Household" }));
    const detail = screen.getByLabelText("Group detail");
    expect(within(detail).getByRole("heading", { name: "Household" })).toBeTruthy();
    expect(within(detail).getByText("3 members")).toBeTruthy();
    const members = within(detail).getByRole("list", { name: "Group members" });
    expect(within(members).getByText("AL")).toBeTruthy();
    expect(within(members).getByText("SR")).toBeTruthy();

    await user.click(within(detail).getByRole("button", { name: "Invite people" }));
    const form = screen.getByLabelText("Invite to group");
    expect(within(form).getByText("Household")).toBeTruthy();
    await user.type(within(form).getByLabelText("Email"), "friend@example.com");
    await user.click(within(form).getByRole("button", { name: "Send invite" }));

    await waitFor(() =>
      expect(mutation(createInviteRef)).toHaveBeenCalledWith({ groupId: "g2", email: "friend@example.com" })
    );
    await waitFor(() => {
      const updated = screen.getByLabelText("Group detail");
      expect(within(updated).getByText("friend@example.com")).toBeTruthy();
      expect(within(updated).getAllByText("Invited").length).toBeGreaterThan(0);
    });
  });

  it("explains that the default group is private instead of offering an invite", async () => {
    const user = userEvent.setup();
    render(<Shell />);
    await openGroups(user);

    await user.click(screen.getByRole("button", { name: "Open Personal" }));
    const detail = screen.getByLabelText("Group detail");
    expect(within(detail).getByText("Personal is private. Create a group to invite people.")).toBeTruthy();
    expect(within(detail).queryByRole("button", { name: "Invite people" })).toBeNull();
  });

  it("sends group appearance with the new group", async () => {
    const user = userEvent.setup();
    render(<Shell />);
    await openGroups(user);

    await user.click(screen.getAllByRole("button", { name: "Create group" })[0]);
    const form = screen.getByLabelText("New group");
    await user.type(within(form).getByLabelText("Name"), "Holiday");
    await user.click(within(form).getByRole("button", { name: "house icon" }));
    await user.click(within(form).getByRole("button", { name: "Amber" }));
    await user.click(within(form).getByRole("button", { name: "Create group" }));

    await waitFor(() =>
      expect(mutation(createGroupRef)).toHaveBeenCalledWith({ name: "Holiday", icon: "house", color: "amber" })
    );
  });

  it("sends category appearance with the new category", async () => {
    const user = userEvent.setup();
    render(<Shell />);
    await user.click(
      within(screen.getByRole("navigation", { name: "Destinations" })).getByRole("button", { name: "Categories" })
    );

    await user.click(screen.getAllByRole("button", { name: "Create category" })[0]);
    const form = screen.getByLabelText("New category");
    await user.type(within(form).getByLabelText("Name"), "Health");
    await user.click(within(form).getByRole("button", { name: "heart-pulse icon" }));
    await user.click(within(form).getByRole("button", { name: "Rose" }));
    await user.click(within(form).getByRole("button", { name: "Create category" }));

    await waitFor(() =>
      expect(mutation(createCategoryRef)).toHaveBeenCalledWith({
        name: "Health",
        icon: "heart-pulse",
        color: "rose",
      })
    );
  });

  it("restores the selected group after a refresh", async () => {
    window.history.replaceState(null, "", "/?view=groups&open=g2");
    render(<Shell />);

    const detail = await screen.findByLabelText("Group detail");
    expect(within(detail).getByRole("heading", { name: "Household" })).toBeTruthy();

    cleanup();
    render(<Shell />);
    const restored = await screen.findByLabelText("Group detail");
    expect(within(restored).getByRole("heading", { name: "Household" })).toBeTruthy();
  });

  it("edits a group name and appearance", async () => {
    const user = userEvent.setup();
    render(<Shell />);
    await openGroups(user);
    await user.click(screen.getByRole("button", { name: "Open Household" }));

    const detail = screen.getByLabelText("Group detail");
    expect(within(detail).getByRole("button", { name: "Back" }).parentElement).toBe(
      within(detail).getByRole("button", { name: "Edit" }).parentElement,
    );
    await user.click(within(detail).getByRole("button", { name: "Edit" }));
    const form = screen.getByLabelText("Edit group");
    const name = within(form).getByLabelText("Name") as HTMLInputElement;
    expect(name.value).toBe("Household");
    await user.clear(name);
    await user.type(name, "Home");
    await user.click(within(form).getByRole("button", { name: "Save group" }));

    await waitFor(() =>
      expect(mutation(renameGroupRef)).toHaveBeenCalledWith({
        id: "g2",
        name: "Home",
        icon: "house",
        color: "emerald",
      })
    );
  });

  it("requires typed DELETE before deleting a group", async () => {
    const user = userEvent.setup();
    render(<Shell />);
    await openGroups(user);
    await user.click(screen.getByRole("button", { name: "Open Household" }));

    const detail = screen.getByLabelText("Group detail");
    expect(within(detail).queryByRole("button", { name: "Delete group" })).toBeNull();
    await user.click(within(detail).getByRole("button", { name: "Edit" }));
    await user.click(within(screen.getByLabelText("Edit group")).getByRole("button", { name: "Delete group" }));
    const form = screen.getByLabelText("Delete group");
    const confirmation = within(form).getByLabelText("Type DELETE to confirm");
    const button = within(form).getByRole("button", { name: "Delete group" }) as HTMLButtonElement;
    expect(button.className).toContain("text-muted-foreground");
    expect(button.className).not.toContain("bg-destructive");
    expect(button.disabled).toBe(true);

    await user.type(confirmation, "delete");
    expect(button.disabled).toBe(true);
    expect(mutation(removeGroupRef)).not.toHaveBeenCalled();

    await user.clear(confirmation);
    await user.type(confirmation, "DELETE");
    expect(button.disabled).toBe(false);
    await user.click(button);

    await waitFor(() =>
      expect(mutation(removeGroupRef)).toHaveBeenCalledWith({ id: "g2", confirmation: "DELETE" })
    );
  });
});

describe("friendly action errors", () => {
  it("replaces raw Convex and domain errors with user copy", () => {
    expect(friendlyError(new Error("Default group cannot be shared"), "Could not send the invite")).toContain(
      "Personal group is private"
    );
    expect(friendlyError(new Error("Server Error Called by client"), "Could not send the invite")).toBe(
      "Could not send the invite"
    );
    expect(friendlyError(new Error("Invalid email"), "Could not send the invite")).toBe(
      "Enter a valid email address."
    );
    expect(
      friendlyError(
        new Error("[Request ID: abc] Server Error Uncaught Error: Invalid email Called by client"),
        "Could not send the invite"
      )
    ).toBe("Enter a valid email address.");
    expect(
      friendlyError(
        { message: "Server Error", data: "Invite permission required" },
        "Could not send the invite"
      )
    ).toBe("You don’t have permission to invite people to this group.");
  });
});
