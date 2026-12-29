/// <reference types="node" />
// Sends account emails (verification, password reset) through Resend.
// Without RESEND_API_KEY nothing is sent; set AUTH_LOG_LINKS=true on a dev
// deployment to print the link in the Convex logs instead.

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { RESET_TOKEN_TTL_MS, VERIFY_TOKEN_TTL_MS } from "./authInternal";
import { escapeHtml } from "./lib/escapeHtml";
import { randomToken, sha256Hex } from "./lib/password";

/** Looks the address up and emails the link it should get, if any. Run in the background by convex/authApi.ts. */
export const mailLink = internalAction({
  args: { email: v.string(), why: v.union(v.literal("signUp"), v.literal("signUpAgain"), v.literal("resend"), v.literal("reset")) },
  handler: async (ctx, { email, why }): Promise<void> => {
    const user = await ctx.runQuery(internal.authInternal.findUserByEmail, { email });
    if (!user || (why !== "reset" && user.emailVerifiedAt)) return;
    if (why === "signUpAgain") await ctx.runMutation(internal.authInternal.forgetUnprovenPassword, { userId: user._id });
    const kind = why === "reset" ? "reset" : why === "signUpAgain" || !user.passwordHash ? "finish" : "verify";
    const token = randomToken();
    await ctx.runMutation(internal.authInternal.storeToken, {
      userId: user._id,
      type: kind === "verify" ? "VERIFY_EMAIL" : "RESET_PASSWORD",
      tokenHash: await sha256Hex(token),
      ttlMs: kind === "verify" ? VERIFY_TOKEN_TTL_MS : RESET_TOKEN_TTL_MS,
    });
    const site = (process.env.SITE_URL || "http://localhost:5173").replace(/\/$/, "");
    const link = `${site}/${kind === "verify" ? "verify-email" : "reset-password"}?token=${encodeURIComponent(token)}`;
    await ctx.runAction(internal.authEmail.sendAuthEmail, { to: email, kind, link });
  },
});

export const sendAuthEmail = internalAction({
  args: {
    to: v.string(),
    kind: v.union(v.literal("verify"), v.literal("reset"), v.literal("finish"), v.literal("changeEmail"), v.literal("invite")),
    link: v.string(),
    organizationName: v.optional(v.string()),
    inviterName: v.optional(v.string()),
  },
  handler: async (_ctx, args) => {
    const subject: string =
      args.kind === "verify"
        ? "Verify your email address"
        : args.kind === "finish"
          ? "Finish creating your account"
        : args.kind === "changeEmail"
          ? "Confirm your new email address"
          : args.kind === "invite"
            ? `You are invited to join ${args.organizationName ?? "a Stockwell workspace"}`
            : "Reset your password";
    const intro =
      args.kind === "verify"
        ? "Welcome to Stockwell. Confirm your email address to finish creating your account. If you did not sign up, do not use this link: ignore this email."
        : args.kind === "finish"
          ? "This address was used to sign up for Stockwell more than once. Choose your password to confirm the address and finish. If this was not you, ignore this email."
        : args.kind === "invite"
          ? `${args.inviterName ?? "An administrator"} invited you to join ${args.organizationName ?? "their workspace"} on Stockwell. Sign in or create an account with this email address to accept.`
        : args.kind === "changeEmail"
          ? "Confirm that this address should become the sign-in email for your Stockwell account. If this was not you, ignore this email."
          : "We received a request to reset your Stockwell password. If this was not you, ignore this email.";
    const action = args.kind === "verify" ? "Verify email" : args.kind === "finish" ? "Choose password" : args.kind === "changeEmail" ? "Confirm email" : args.kind === "invite" ? "Accept invitation" : "Reset password";
    const apiKey = process.env.RESEND_API_KEY;

    if (process.env.AUTH_LOG_LINKS === "true") {
      console.log(`[auth] ${args.kind} link for ${args.to}: ${args.link}`);
    }
    if (!apiKey) {
      console.warn(`[auth] RESEND_API_KEY not set; ${args.kind} email to ${args.to} was not sent.`);
      return { sent: false as const };
    }

    const from = process.env.AUTH_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || "Stockwell <onboarding@resend.dev>";
    // Organization and inviter names are typed by users, so everything is escaped before it goes into HTML.
    const html = `<p>${escapeHtml(intro)}</p><p><a href="${escapeHtml(args.link)}">${escapeHtml(action)}</a></p><p>This link expires soon and works once.</p>`;
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [args.to], subject: subject.replace(/\s+/g, " ").trim(), html, text: `${intro}\n\n${args.link}` }),
      });
      if (!res.ok) {
        console.error(`[auth] Resend rejected ${args.kind} email (${res.status}).`);
        return { sent: false as const };
      }
      return { sent: true as const };
    } catch (err) {
      console.error("[auth] Resend request failed", err instanceof Error ? err.message : err);
      return { sent: false as const };
    }
  },
});
