import type { UserIdentity } from "convex/server";
import { describe, expect, it } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import type { MutationCtx } from "../convex/_generated/server";
import { memberPreviewsWithViewer } from "../convex/lib/clientWire";
import { createGroup } from "../convex/lib/groupService";
import { createInvite, inviteMessageSource } from "../convex/lib/inviteService";
import {
  identityDetails,
  upsertUserByTokenIdentifier,
  viewerFromIdentity,
} from "../convex/users";
import { fakeDb, seedUser, type FakeDb } from "./fakeDb";

const OWNER = "users-owner" as Id<"users">;
const RECIPIENT = "users-recipient" as Id<"users">;
const TOKEN = "https://clerk.manager.labdm.dev|user_hanna";
const NOW = Date.UTC(2026, 10, 28, 12, 0);

function ctxFor(db: FakeDb): MutationCtx {
  return { db: db.asWriter() } as unknown as MutationCtx;
}

function identityOf(overrides: Partial<UserIdentity> = {}): UserIdentity {
  return {
    tokenIdentifier: TOKEN,
    subject: "user_hanna",
    issuer: "https://clerk.manager.labdm.dev",
    ...overrides,
  } as UserIdentity;
}

describe("identity details on an existing user", () => {
  it("patches a blank row from the authenticated token and syncs its invites", async () => {
    const db = fakeDb();
    const writer = db.asWriter();
    const owner = await seedUser(db, OWNER, { name: "Ada" });
    const group = await createGroup(writer, owner.user._id, { name: "Household" });
    const invite = await createInvite(
      writer,
      owner.user._id,
      { groupId: group._id, email: "andm2501@gmail.com" },
      NOW,
    );
    const blank = await seedUser(db, RECIPIENT);
    db.seed("users", RECIPIENT, {
      ...blank.user,
      tokenIdentifier: TOKEN,
      name: undefined,
      email: undefined,
    });

    const patched = await upsertUserByTokenIdentifier(ctxFor(db), TOKEN, {
      name: "Hanna Domanska",
      email: "  ANDM2501@Gmail.com  ",
      clerkUserId: "user_hanna",
    });

    expect(patched.name).toBe("Hanna Domanska");
    expect(patched.email).toBe("andm2501@gmail.com");
    const stored = await db.get(RECIPIENT);
    expect(stored?.name).toBe("Hanna Domanska");
    expect(stored?.email).toBe("andm2501@gmail.com");
    expect(stored?._id).toBe(RECIPIENT);

    const alerts = db
      .all("alerts")
      .filter((row) => row.source === inviteMessageSource(invite._id));
    expect(alerts).toMatchObject([
      { ownerId: RECIPIENT, groupId: blank.group._id, seenAt: undefined },
    ]);

    // Every ensure re-syncs, but the message is written only once.
    await upsertUserByTokenIdentifier(ctxFor(db), TOKEN, {
      name: "Hanna Domanska",
      email: "andm2501@gmail.com",
    });
    expect(
      db.all("alerts").filter((row) => row.source === inviteMessageSource(invite._id)),
    ).toHaveLength(1);
  });

  it("reads name and email from standard identity claims", () => {
    expect(
      identityDetails(
        identityOf({
          name: undefined,
          givenName: " Mykyta ",
          familyName: " Kovalenko ",
          email: " NWEB2006@Gmail.com ",
        }),
      ),
    ).toMatchObject({
      name: "Mykyta Kovalenko",
      email: "nweb2006@gmail.com",
      clerkUserId: "user_hanna",
    });
    expect(identityDetails(identityOf({ name: "Hanna Domanska" })).name).toBe(
      "Hanna Domanska",
    );
  });

  it("exposes the current viewer so a blank member preview can be replaced", () => {
    const viewer = viewerFromIdentity(
      identityOf({ name: "Hanna Domanska", email: "ANDM2501@gmail.com" }),
      { _id: RECIPIENT } as never,
    );
    expect(viewer).toEqual({
      id: RECIPIENT,
      name: "Hanna Domanska",
      email: "andm2501@gmail.com",
    });
    expect(
      memberPreviewsWithViewer(
        [
          { id: RECIPIENT, role: "editor" },
          { id: OWNER, name: "Ada", role: "owner" },
        ],
        viewer,
      ),
    ).toEqual([
      {
        id: RECIPIENT,
        name: "Hanna Domanska",
        email: "andm2501@gmail.com",
        role: "editor",
      },
      { id: OWNER, name: "Ada", role: "owner" },
    ]);
  });
});
