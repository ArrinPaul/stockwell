import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, type QueryCtx } from "./_generated/server";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { consumeKeyedRateLimit } from "./lib/rateLimit";
import { logAudit } from "./lib/activity";
import { isHexColor, LOGO_MAX_BYTES, LOGO_TYPES } from "./lib/branding";

/** Logo address, brand colour and default theme. Every signed-in member needs these to draw the app. */
export const getBranding = orgQuery({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    const org = await ctx.db.get(args.organizationId);
    if (!org) return null;
    return {
      brandColor: org.brandColor ?? null,
      defaultTheme: org.defaultTheme ?? null,
      logoUrl: org.logoStorageId ? await ctx.storage.getUrl(org.logoStorageId) : null,
    };
  },
});

const logoOwner = (ctx: QueryCtx, id: Id<"_storage">) =>
  ctx.db.query("organizations").withIndex("by_logo", (q) => q.eq("logoStorageId", id)).first();

/** Admin only. The file is checked (type, size) when it is attached with setBranding. */
export const generateLogoUploadUrl = orgMutation({
  args: { organizationId: v.id("organizations") },
  roles: ["ADMIN"],
  handler: async (ctx) => {
    const wait = await consumeKeyedRateLimit(ctx, `logo-upload:${ctx.orgId}`, { maxAttempts: 20, windowMs: 60 * 60 * 1000 });
    if (wait !== null) throw new ConvexError("Too many logo uploads. Please wait up to an hour and try again.");
    return await ctx.storage.generateUploadUrl();
  },
});

/** Hourly: removes uploaded files that no workspace uses as its logo, an hour after the upload. Logos are the only files stored. */
export const deleteUnusedFiles = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, args): Promise<void> => {
    const page = await ctx.db.system.query("_storage").paginate({ numItems: 200, cursor: args.cursor ?? null });
    const hourAgo = Date.now() - 60 * 60 * 1000;
    for (const file of page.page) {
      if (file._creationTime < hourAgo && !(await logoOwner(ctx, file._id))) await ctx.storage.delete(file._id);
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.branding.deleteUnusedFiles, { cursor: page.continueCursor });
  },
});

/** Admin only. null clears a setting; leaving it out keeps it. */
export const setBranding = orgMutation({
  args: {
    organizationId: v.id("organizations"),
    brandColor: v.optional(v.union(v.string(), v.null())),
    defaultTheme: v.optional(v.union(v.literal("light"), v.literal("dark"), v.null())),
    logoStorageId: v.optional(v.union(v.id("_storage"), v.null())),
  },
  roles: ["ADMIN"],
  handler: async (ctx, args) => {
    const org = await ctx.db.get(args.organizationId);
    if (!org) throw new ConvexError("Organization not found");
    const patch: {
      brandColor?: string | undefined;
      defaultTheme?: "light" | "dark" | undefined;
      logoStorageId?: typeof org.logoStorageId;
    } = {};

    if (args.brandColor !== undefined) {
      if (args.brandColor === null) patch.brandColor = undefined;
      else {
        const hex = args.brandColor.trim().toUpperCase();
        if (!isHexColor(hex)) throw new ConvexError("Brand colour must look like #C8442B");
        patch.brandColor = hex;
      }
    }
    if (args.defaultTheme !== undefined) patch.defaultTheme = args.defaultTheme ?? undefined;

    if (args.logoStorageId !== undefined) {
      if (args.logoStorageId === null) {
        if (org.logoStorageId) await ctx.storage.delete(org.logoStorageId);
        patch.logoStorageId = undefined;
      } else if (args.logoStorageId !== org.logoStorageId) {
        const meta = await ctx.db.system.get(args.logoStorageId);
        // A file another workspace uses is not this one's to attach, and so not to delete either
        if (!meta || (await logoOwner(ctx, args.logoStorageId))) throw new ConvexError("The uploaded file was not found");
        const okType = (LOGO_TYPES as readonly string[]).includes(meta.contentType ?? "");
        if (!okType || meta.size > LOGO_MAX_BYTES) {
          // Returned, not thrown: a throw would roll back this delete and keep the rejected file.
          await ctx.storage.delete(args.logoStorageId);
          return { ok: false as const, error: okType ? "too_big" : "bad_type" };
        }
        if (org.logoStorageId) await ctx.storage.delete(org.logoStorageId);
        patch.logoStorageId = args.logoStorageId;
      }
    }

    await ctx.db.patch(args.organizationId, { ...patch, updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "UPDATE_BRANDING",
      entityType: "organization",
      entityId: args.organizationId,
      performedBy: ctx.user._id,
      organizationId: args.organizationId,
      details: {
        brandColor: args.brandColor,
        defaultTheme: args.defaultTheme,
        logoChanged: args.logoStorageId !== undefined,
      },
    });
    return { ok: true as const };
  },
});
