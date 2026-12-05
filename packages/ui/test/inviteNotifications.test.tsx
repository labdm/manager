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

import {
  acceptInviteRef,
  boardReadRef,
  boardSliceRef,
  declineInviteRef,
  listAlertsRef,
  listGroupsRef,
  listInvitesRef,
  markInviteSeenRef,
  readAlertRef,
} from "../src/homeApi";
import { Shell } from "../src/Shell";

function mutation(ref: unknown) {
  const fn = state.mutations.get(ref);
  if (!fn) throw new Error("Missing fake mutation");
  return fn as ReturnType<typeof vi.fn>;
}

const personal = [
  { id: "g1", name: "Personal", isDefault: true, role: "owner", canInvite: true, memberCount: 1 },
];

beforeEach(() => {
  window.history.replaceState(null, "", "/");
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
  state.mutations.set(readAlertRef, vi.fn(async () => ({})));
  state.mutations.set(markInviteSeenRef, vi.fn(async () => ({})));
  state.mutations.set(acceptInviteRef, vi.fn(async () => {
    state.queries.set(listInvitesRef, { invites: [] });
    return {};
  }));
  state.mutations.set(declineInviteRef, vi.fn(async () => {
    state.queries.set(listInvitesRef, { invites: [] });
    return {};
  }));
  state.queries.set(listAlertsRef, []);
  state.queries.set(listGroupsRef, { groups: personal });
  state.queries.set(listInvitesRef, { invites: [] });
});

afterEach(() => cleanup());

describe("invitation delivery", () => {
  it("opens Groups from an invitation deep link and shows the pending invite", async () => {
    window.history.replaceState(null, "", "/?view=groups");
    state.queries.set(listInvitesRef, {
      invites: [
        {
          id: "inv-9",
          groupId: "g9",
          email: "sam@example.com",
          status: "pending",
          origin: "member",
          groupName: "Shared Household",
        },
      ],
    });

    render(<Shell />);
    await screen.findByText("Shared Household");
    const groups = screen.getByRole("region", { name: "Groups" });
    const invitations = within(groups).getByRole("region", { name: "Group invitations" });
    expect(invitations.textContent).toContain("Invitations for you");
    expect(invitations.textContent).toContain("Shared Household");
    expect(within(invitations).getByRole("button", { name: "Accept" })).toBeTruthy();
    expect(within(invitations).getByRole("button", { name: "Decline" })).toBeTruthy();
  });

  it("accepts an invitation from the Groups page", async () => {
    window.history.replaceState(null, "", "/?view=groups");
    state.queries.set(listInvitesRef, {
      invites: [
        { id: "inv-9", groupId: "g9", email: "sam@example.com", status: "pending", groupName: "Shared" },
      ],
    });
    const user = userEvent.setup();
    render(<Shell />);

    const invitations = await screen.findByRole("region", { name: "Group invitations" });
    await user.click(within(invitations).getByRole("button", { name: "Accept" }));

    await waitFor(() => expect(mutation(acceptInviteRef)).toHaveBeenCalledWith({ inviteId: "inv-9" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Group invitations" })).toBeNull());
  });

  it("navigates an invitation message to Groups and marks it read", async () => {
    const invitationBoard = {
      tasks: [],
      progressions: [],
      quests: [],
      alerts: [{
        id: "alert-inv",
        title: "Invitation to Shared",
        body: "Ada invited you. Open Groups to respond.",
        source: "invite:inv-9",
        origin: "member",
        seenAt: null,
      }],
      questions: [],
    };
    state.queries.set(boardReadRef, invitationBoard);
    state.mutations.set(boardSliceRef, vi.fn(async () => invitationBoard));
    state.queries.set(listAlertsRef, [
      {
        id: "alert-inv",
        title: "Invitation to Shared",
        body: "Ada invited you. Open Groups to respond.",
        source: "invite:inv-9",
        origin: "member",
        seenAt: null,
      },
    ]);
    const user = userEvent.setup();
    render(<Shell />);

    await user.click(await screen.findByRole("button", { name: "Open Invitation to Shared" }));

    await screen.findByRole("region", { name: "Groups" });
    await waitFor(() => expect(mutation(readAlertRef)).toHaveBeenCalledWith({ id: "alert-inv" }));
  });
});
