import { describe, expect, it } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import { addMembership, createGroup, membershipFor } from "../convex/lib/groupService";
import {
  acceptInvite,
  buildInviteEmail,
  createInvite,
  findUserByEmail,
  inviteMessageSource,
  prepareInviteDelivery,
  syncInviteAlerts,
} from "../convex/lib/inviteService";
import { fakeDb, seedUser } from "./fakeDb";

const OWNER = "users-owner" as Id<"users">;
const RECIPIENT = "users-recipient" as Id<"users">;
const NOW = Date.UTC(2026, 10, 28, 12, 0);

describe("invite delivery", () => {
  it("writes an in-app message for a recipient who already exists", async () => {
    const db = fakeDb();
    const writer = db.asWriter();
    const owner = await seedUser(db, OWNER, { name: "Ada" });
    const recipient = await seedUser(db, RECIPIENT, {
      name: "Sam",
      email: "sam@example.com",
    });
    const group = await createGroup(writer, owner.user._id, { name: "Household" });

    const invite = await createInvite(
      writer,
      owner.user._id,
      { groupId: group._id, email: "  SAM@Example.com " },
      NOW,
    );
    const delivery = await prepareInviteDelivery(writer, invite, NOW);

    expect(delivery.recipient?._id).toBe(RECIPIENT);
    expect(delivery.groupName).toBe("Household");
    expect(delivery.inviterName).toBe("Ada");
    expect((await findUserByEmail(db.asReader(), "sam@example.com"))?._id).toBe(RECIPIENT);

    const message = db.all("alerts").find((row) => row.source === inviteMessageSource(invite._id));
    expect(message).toMatchObject({
      ownerId: RECIPIENT,
      groupId: recipient.group._id,
      title: "Invitation to Household",
      body: "Ada invited you. Open Groups to respond.",
      authorOrigin: "member",
      kind: "note",
      seenAt: undefined,
    });
    // The message lives in the recipient's own group, not the target group.
    expect(message?.groupId).not.toBe(group._id);
  });

  it("picks up invites sent before the recipient signs in", async () => {
    const db = fakeDb();
    const writer = db.asWriter();
    const owner = await seedUser(db, OWNER, { name: "Ada" });
    const group = await createGroup(writer, owner.user._id, { name: "Household" });
    const invite = await createInvite(
      writer,
      owner.user._id,
      { groupId: group._id, email: "later@example.com" },
      NOW,
    );

    expect((await prepareInviteDelivery(writer, invite, NOW)).recipient).toBeNull();
    expect(db.all("alerts")).toHaveLength(0);

    const later = await seedUser(db, RECIPIENT, {
      name: "Later",
      email: "LATER@example.com",
    });
    await syncInviteAlerts(writer, later.user._id, later.user.email!, NOW);
    expect(db.all("alerts")).toMatchObject([
      { ownerId: RECIPIENT, source: inviteMessageSource(invite._id) },
    ]);
    expect(db.all("alerts")[0]?.seenAt).toBeUndefined();

    await syncInviteAlerts(writer, later.user._id, later.user.email!, NOW + 1);
    expect(db.all("alerts")).toHaveLength(1);
  });

  it("syncs pending invites stored before email normalization", async () => {
    const db = fakeDb();
    const writer = db.asWriter();
    const owner = await seedUser(db, OWNER, { name: "Ada" });
    const recipient = await seedUser(db, RECIPIENT, { email: "andm2501@gmail.com" });
    const group = await createGroup(writer, owner.user._id, { name: "Household" });
    db.seed("invites", "invites-legacy", {
      groupId: group._id,
      inviterId: owner.user._id,
      email: "  ANDM2501@Gmail.com ",
      status: "pending",
      origin: "self",
      deletedAt: undefined,
    });

    await syncInviteAlerts(writer, recipient.user._id, "andm2501@gmail.com", NOW);

    expect(db.all("alerts")).toMatchObject([
      {
        ownerId: RECIPIENT,
        groupId: recipient.group._id,
        source: inviteMessageSource("invites-legacy" as Id<"invites">),
      },
    ]);
  });

  it("marks the message read when the invite is answered", async () => {
    const db = fakeDb();
    const writer = db.asWriter();
    const owner = await seedUser(db, OWNER, { name: "Ada" });
    await seedUser(db, RECIPIENT, { email: "sam@example.com" });
    const group = await createGroup(writer, owner.user._id, { name: "Household" });
    const invite = await createInvite(
      writer,
      owner.user._id,
      { groupId: group._id, email: "sam@example.com" },
      NOW,
    );
    await prepareInviteDelivery(writer, invite, NOW);

    await acceptInvite(writer, RECIPIENT, invite._id, NOW + 1000);

    expect(db.all("invites").find((row) => row._id === invite._id)?.status).toBe("accepted");
    expect(db.all("alerts").find((row) => row.source === inviteMessageSource(invite._id))?.seenAt).toBe(NOW + 1000);
  });

  it("does not downgrade an existing member when they accept", async () => {
    const db = fakeDb();
    const writer = db.asWriter();
    const owner = await seedUser(db, OWNER, { name: "Ada" });
    const recipient = await seedUser(db, RECIPIENT, {
      email: "sam@example.com",
      name: "Sam",
    });
    const group = await createGroup(writer, owner.user._id, { name: "Household" });
    await addMembership(writer, recipient.user._id, group._id, {
      role: "admin",
      canInvite: true,
    });
    const invite = await createInvite(
      writer,
      owner.user._id,
      { groupId: group._id, email: "sam@example.com" },
      NOW,
    );

    await acceptInvite(writer, recipient.user._id, invite._id, NOW + 1);

    expect(await membershipFor(db.asReader(), recipient.user._id, group._id)).toMatchObject({
      role: "admin",
      canInvite: true,
    });
  });

  it("builds an email that links to the Groups destination", () => {
    const email = buildInviteEmail({
      to: "sam@example.com",
      groupName: "<Household>",
      inviterName: "Ada <3",
      appUrl: "https://manager.labdm.dev/",
    });

    expect(email.to).toBe("sam@example.com");
    expect(email.subject).toBe("You're invited to <Household>");
    expect(email.html).toContain('href="https://manager.labdm.dev/?view=groups"');
    expect(email.html).not.toContain("<Household>");
    expect(email.text).toContain("Open https://manager.labdm.dev/?view=groups");
  });
});
