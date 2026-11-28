import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { buildInviteEmail } from "./lib/inviteService";

/**
 * Email is a side effect of `invites:create`, scheduled after the invite row is
 * committed. A missing key skips delivery instead of breaking the mutation;
 * the invitation is still waiting in the app.
 */
export const sendEmail = internalAction({
  args: {
    to: v.string(),
    groupName: v.string(),
    inviterName: v.string(),
  },
  handler: async (_ctx, args) => {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.INVITE_FROM_EMAIL;
    const missing = [
      !apiKey && "RESEND_API_KEY",
      !from && "INVITE_FROM_EMAIL",
    ].filter((name): name is string => Boolean(name));
    if (missing.length > 0) {
      console.warn(
        "invite_email_skipped",
        JSON.stringify({ to: args.to, missing }),
      );
      return { sent: false, skipped: "not_configured" as const };
    }

    const email = buildInviteEmail({
      to: args.to,
      groupName: args.groupName,
      inviterName: args.inviterName,
      appUrl: process.env.APP_URL ?? "https://manager.labdm.dev",
    });
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email.to],
        subject: email.subject,
        text: email.text,
        html: email.html,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Invite email failed (${response.status}): ${detail.slice(0, 200)}`);
    }
    return { sent: true as const };
  },
});
