import type { Doc } from "../_generated/dataModel";
import { civilDayStart } from "./civilDates";
import { memberCanInvite, memberCanManageGroup, type MemberRole } from "./groupService";

/**
 * Clients do not send a timezone. Cron routings created from the shell use
 * UTC and anchor on the civil day of the call. Richer triggers stay on the
 * service and on the MCP tool.
 */
export const CLIENT_CRON_TIMEZONE = "UTC";

export function flatCronRouting(input: {
  name: string;
  cadence: "daily" | "weekly" | "monthly";
  title: string;
  groupId?: Doc<"spaces">["_id"];
  now?: number;
}): {
  name: string;
  groupId?: Doc<"spaces">["_id"];
  trigger: {
    type: "cron";
    cadence: "daily" | "weekly" | "monthly";
    timezone: string;
    anchorOn: number;
  };
  execution: { type: "createTask"; title: string };
} {
  const now = input.now ?? Date.now();
  return {
    name: input.name,
    groupId: input.groupId,
    trigger: {
      type: "cron",
      cadence: input.cadence,
      timezone: CLIENT_CRON_TIMEZONE,
      anchorOn: civilDayStart(now, CLIENT_CRON_TIMEZONE),
    },
    execution: { type: "createTask", title: input.title },
  };
}

export type GroupMemberPreview = {
  id: Doc<"users">["_id"];
  name?: string;
  email?: string;
  role: MemberRole;
};

/** Identity of the caller on `groups:list`, for matching their member row. */
export type CurrentUserWire = {
  id: Doc<"users">["_id"];
  name?: string;
  email?: string;
};

/** Prefer the fresh token's details over a stale stored member preview. */
export function memberPreviewsWithViewer(
  members: GroupMemberPreview[],
  viewer: CurrentUserWire | null,
): GroupMemberPreview[] {
  if (!viewer) return members;
  return members.map((member) =>
    member.id === viewer.id
      ? {
          ...member,
          name: viewer.name ?? member.name,
          email: viewer.email ?? member.email,
        }
      : member,
  );
}

/** Screen row for `groups:list`. Permission flags are effective permissions. */
export function groupWire(
  group: Doc<"spaces">,
  member: Doc<"spaceMembers"> | null,
  stats?: { memberCount: number; members: GroupMemberPreview[] },
): {
  id: Doc<"spaces">["_id"];
  name: string;
  isDefault: boolean;
  role?: Doc<"spaceMembers">["role"];
  canInvite: boolean;
  canManage: boolean;
  icon?: string;
  color?: string;
  memberCount?: number;
  members?: GroupMemberPreview[];
} {
  return {
    id: group._id,
    name: group.name,
    isDefault: group.isDefault,
    role: member?.role,
    canInvite: memberCanInvite(member),
    canManage: memberCanManageGroup(member),
    icon: group.icon,
    color: group.color,
    memberCount: stats?.memberCount,
    members: stats?.members,
  };
}

export function inviteWire(
  invite: Doc<"invites">,
  groupName?: string,
): {
  id: Doc<"invites">["_id"];
  groupId: Doc<"spaces">["_id"];
  email: string;
  status: Doc<"invites">["status"];
  seenAt?: number;
  origin: Doc<"invites">["origin"];
  groupName?: string;
} {
  return {
    id: invite._id,
    groupId: invite.groupId,
    email: invite.email,
    status: invite.status,
    seenAt: invite.seenAt,
    origin: invite.origin,
    groupName,
  };
}

/**
 * Flat row the shells draw. `title` repeats the routing name because Android
 * labels the row from `title`, while web and Apple use `name`.
 */
export function routingWire(routing: Doc<"routings">): {
  id: Doc<"routings">["_id"];
  name: string;
  title: string;
  trigger: Doc<"routings">["trigger"]["type"];
  cadence?: "daily" | "weekly" | "monthly";
  executionKind: Doc<"routings">["execution"]["type"];
  execution: Doc<"routings">["execution"]["type"];
} {
  const executionKind = routing.execution.type;
  return {
    id: routing._id,
    name: routing.name,
    title: routing.name,
    trigger: routing.trigger.type,
    cadence: routing.trigger.type === "cron" ? routing.trigger.cadence : undefined,
    executionKind,
    execution: executionKind,
  };
}
