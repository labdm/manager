import type { DatabaseReader, DatabaseWriter } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import {
  addMembership,
  assertCanInvite,
  defaultGroupForUser,
  membershipFor,
  readableGroupIds,
  resolveGroupId,
} from "./groupService";
import { userError } from "./userErrors";

export type InviteOrigin = "self" | "agent" | "member";

/** Every email comparison, stored row and invite match uses this form. */
export function normalizeEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (!email || !email.includes("@")) userError("Invalid email");
  return email;
}

/** Safe form for data that predates normalization or comes from an identity. */
export function normalizedEmailOrUndefined(
  value: string | null | undefined,
): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    return normalizeEmail(value);
  } catch {
    return undefined;
  }
}

/** True when two stored addresses refer to the same mailbox. */
export function sameEmail(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  const a = normalizedEmailOrUndefined(left);
  const b = normalizedEmailOrUndefined(right);
  return a !== undefined && a === b;
}

/** Only owner, admin, or an explicit canInvite member may send an invite. */
export async function createInvite(
  db: DatabaseWriter,
  inviterId: Id<"users">,
  input: { groupId?: Id<"spaces">; email: string; origin?: InviteOrigin },
  now = Date.now(),
): Promise<Doc<"invites">> {
  const groupId = await resolveGroupId(db, inviterId, input.groupId);
  await assertCanInvite(db, inviterId, groupId);
  const email = normalizeEmail(input.email);
  const origin = input.origin ?? "self";
  const id = await db.insert("invites", {
    groupId,
    inviterId,
    email,
    status: "pending",
    origin,
    seenAt: origin === "self" ? now : undefined,
    deletedAt: undefined,
  });
  const created = await db.get(id);
  if (!created) throw new Error("Invite not found");
  return created;
}

/** The push and the in-app message both land on the Groups destination. */
export const INVITE_DESTINATION_URL = "/?view=groups";

export function inviteMessageSource(inviteId: Id<"invites">): string {
  return `invite:${inviteId}`;
}

/** Clerk's JWT may omit email, so recipients are matched on the users row. */
export async function findUserByEmail(
  db: DatabaseReader,
  email: string,
): Promise<Doc<"users"> | null> {
  const normalized = normalizedEmailOrUndefined(email);
  if (!normalized) return null;
  const users = await db.query("users").collect();
  return users.find((row) => sameEmail(row.email, normalized)) ?? null;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildInviteEmail(input: {
  to: string;
  groupName: string;
  inviterName: string;
  appUrl: string;
}): { to: string; subject: string; text: string; html: string } {
  const groupName = escapeHtml(input.groupName);
  const inviterName = escapeHtml(input.inviterName);
  const link = escapeHtml(`${input.appUrl.replace(/\/$/, "")}${INVITE_DESTINATION_URL}`);
  return {
    to: input.to,
    subject: `You're invited to ${input.groupName}`,
    text: `${input.inviterName} invited you to join ${input.groupName} in Manager. Open ${link} and sign in as ${input.to} to see the invitation under Groups.`,
    html: `<p><strong>${inviterName}</strong> invited you to join <strong>${groupName}</strong> in Manager.</p><p><a href="${link}">Open your groups</a> and sign in as ${escapeHtml(input.to)} to accept or decline the invitation.</p>`,
  };
}

async function inviteNames(
  db: DatabaseReader,
  invite: Doc<"invites">,
): Promise<{ groupName: string; inviterName: string }> {
  const group = await db.get(invite.groupId);
  const inviter = await db.get(invite.inviterId);
  return {
    groupName: group?.name ?? "a group",
    inviterName: inviter?.name?.trim() || inviter?.email || "Someone",
  };
}

/**
 * A pending invite becomes a message in the recipient's own default group.
 * That keeps it visible without making them a member of the target group.
 */
export async function ensureInviteAlert(
  db: DatabaseWriter,
  userId: Id<"users">,
  invite: Doc<"invites">,
  now = Date.now(),
): Promise<Doc<"alerts"> | null> {
  if (invite.deletedAt !== undefined) return null;
  const source = inviteMessageSource(invite._id);
  const existing = await db
    .query("alerts")
    .withIndex("by_owner", (q) => q.eq("ownerId", userId))
    .collect();
  const found = existing.find(
    (row) => row.source === source && row.deletedAt === undefined,
  );
  if (found) return found;

  const { groupName, inviterName } = await inviteNames(db, invite);
  const ownGroup = await defaultGroupForUser(db, userId);
  const id = await db.insert("alerts", {
    ownerId: userId,
    groupId: ownGroup._id,
    title: `Invitation to ${groupName}`,
    body: `${inviterName} invited you. Open Groups to respond.`,
    source,
    kind: "note",
    authorOrigin: "member",
    seenAt: invite.status === "pending" ? undefined : now,
    deletedAt: undefined,
  });
  return (await db.get(id)) as Doc<"alerts"> | null;
}

/** Called on invite creation and when a user is provisioned with that email. */
export async function syncInviteAlerts(
  db: DatabaseWriter,
  userId: Id<"users">,
  email: string,
  now = Date.now(),
): Promise<void> {
  const normalized = normalizedEmailOrUndefined(email);
  if (!normalized) return;
  const indexed = await db
    .query("invites")
    .withIndex("by_email", (q) => q.eq("email", normalized))
    .collect();
  const seen = new Set(indexed.map((invite) => invite._id));
  const invites: Doc<"invites">[] = [...(indexed as Doc<"invites">[])];
  // Invites written before normalization can still be pending. The index
  // lookup cannot see them, so catch legacy casing or surrounding spaces here.
  for (const invite of await db.query("invites").collect()) {
    if (!seen.has(invite._id) && sameEmail(invite.email, normalized)) {
      invites.push(invite as Doc<"invites">);
    }
  }
  for (const invite of invites) {
    if (invite.status !== "pending" || invite.deletedAt !== undefined) continue;
    await ensureInviteAlert(db, userId, invite, now);
  }
}

/** The mutation schedules the email and push after the row is committed. */
export async function prepareInviteDelivery(
  db: DatabaseWriter,
  invite: Doc<"invites">,
  now = Date.now(),
): Promise<{
  recipient: Doc<"users"> | null;
  groupName: string;
  inviterName: string;
}> {
  const recipient = await findUserByEmail(db, invite.email);
  const { groupName, inviterName } = await inviteNames(db, invite);
  if (recipient) await ensureInviteAlert(db, recipient._id, invite, now);
  return { recipient, groupName, inviterName };
}

export async function markInviteAlertSeen(
  db: DatabaseWriter,
  userId: Id<"users">,
  inviteId: Id<"invites">,
  now = Date.now(),
): Promise<void> {
  const source = inviteMessageSource(inviteId);
  const alerts = await db
    .query("alerts")
    .withIndex("by_owner", (q) => q.eq("ownerId", userId))
    .collect();
  for (const alert of alerts) {
    if (
      alert.source === source &&
      alert.deletedAt === undefined &&
      alert.seenAt === undefined
    ) {
      await db.patch(alert._id, { seenAt: now });
    }
  }
}

export async function listInvites(
  db: DatabaseReader,
  userId: Id<"users">,
): Promise<Doc<"invites">[]> {
  const user = await db.get(userId);
  const groups = await readableGroupIds(db, userId);
  const rows = await db.query("invites").collect();
  return rows
    .filter(
      (row) =>
        row.deletedAt === undefined &&
        (groups.has(String(row.groupId)) || sameEmail(row.email, user?.email)),
    )
    .sort((a, b) => b._creationTime - a._creationTime);
}

async function invitableInvite(
  db: DatabaseReader,
  userId: Id<"users">,
  inviteId: Id<"invites">,
): Promise<{ invite: Doc<"invites">; user: Doc<"users"> }> {
  const invite = await db.get(inviteId);
  const user = await db.get(userId);
  if (!invite || invite.deletedAt !== undefined) {
    throw new Error("Invite not found");
  }
  if (!user || !sameEmail(invite.email, user.email)) {
    throw new Error("Invite not found");
  }
  if (invite.status !== "pending") userError("Invite already answered");
  return { invite, user };
}

/** Accept creates a membership only. No starter rows, no default-group removal. */
export async function acceptInvite(
  db: DatabaseWriter,
  userId: Id<"users">,
  inviteId: Id<"invites">,
  now = Date.now(),
): Promise<Doc<"invites">> {
  const { invite } = await invitableInvite(db, userId, inviteId);
  // Accepting an invite must not downgrade someone who already has a role.
  if (!await membershipFor(db, userId, invite.groupId)) {
    await addMembership(db, userId, invite.groupId, {
      role: "editor",
      canInvite: false,
    });
  }
  await db.patch(inviteId, { status: "accepted", seenAt: now });
  await markInviteAlertSeen(db, userId, inviteId, now);
  const updated = await db.get(inviteId);
  if (!updated) throw new Error("Invite not found");
  return updated;
}

/** Decline changes the status and marks the row read. Nothing else. */
export async function declineInvite(
  db: DatabaseWriter,
  userId: Id<"users">,
  inviteId: Id<"invites">,
  now = Date.now(),
): Promise<Doc<"invites">> {
  await invitableInvite(db, userId, inviteId);
  await db.patch(inviteId, { status: "declined", seenAt: now });
  await markInviteAlertSeen(db, userId, inviteId, now);
  const updated = await db.get(inviteId);
  if (!updated) throw new Error("Invite not found");
  return updated;
}

export async function markInviteSeen(
  db: DatabaseWriter,
  userId: Id<"users">,
  inviteId: Id<"invites">,
  now = Date.now(),
): Promise<Doc<"invites">> {
  const invite = await db.get(inviteId);
  const user = await db.get(userId);
  if (
    !invite ||
    invite.deletedAt !== undefined ||
    !sameEmail(invite.email, user?.email)
  ) {
    throw new Error("Invite not found");
  }
  if (invite.seenAt === undefined) {
    await db.patch(inviteId, { seenAt: now });
  }
  const updated = await db.get(inviteId);
  if (!updated) throw new Error("Invite not found");
  return updated;
}
