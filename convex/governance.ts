import { ConvexError, v } from "convex/values";
import { toPublicUser } from "./lib/auth";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { logAudit } from "./lib/activity";
import { ORG_TABLES } from "./lib/orgData";

/**
 * Tables that hold secrets or only derived data: API key hashes, webhook signing secrets, invite token
 * hashes and the AI cache. Everything else in ORG_TABLES is exported.
 */
const NOT_EXPORTED = new Set<string>(["apiKeys", "webhooks", "orgInvites", "usageCounters"]);
export const EXPORT_TABLES = ORG_TABLES.filter((t) => !NOT_EXPORTED.has(t));

/**
 * GDPR-style export, step 1 (Admin only): the organization, its people (never credential fields) and the
 * list of tables to fetch. A whole export can be far larger than one query may read, so the data itself
 * comes from exportOrganizationPage, one page at a time.
 */
export const exportOrganizationData = orgQuery({
  args: { organizationId: v.id("organizations") },
  roles: ["ADMIN"],
  handler: async (ctx, args) => {
    const [organization, users] = await Promise.all([
      ctx.db.get(args.organizationId),
      ctx.db
        .query("users")
        .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
        .collect(),
    ]);
    return {
      exportedAt: Date.now(),
      organization,
      users: users.map(toPublicUser), // never export credential fields
      tables: [...EXPORT_TABLES],
    };
  },
});

/** GDPR-style export, step 2 (Admin only): one page of one table. Call again with `nextCursor` until it is null. */
export const exportOrganizationPage = orgQuery({
  args: {
    organizationId: v.id("organizations"),
    table: v.string(),
    cursor: v.optional(v.string()),
    numItems: v.optional(v.number()),
  },
  roles: ["ADMIN"],
  handler: async (ctx, args) => {
    if (!(EXPORT_TABLES as readonly string[]).includes(args.table)) {
      throw new ConvexError(`Unknown export table. Choose one of: ${EXPORT_TABLES.join(", ")}`);
    }
    const numItems = Math.min(Math.max(Math.floor(args.numItems ?? 500), 1), 1000);
    const page = await ctx.db
      .query(args.table as never)
      .withIndex("by_organization" as never, ((q: { eq: (field: string, value: unknown) => unknown }) =>
        q.eq("organizationId", args.organizationId)) as never)
      .paginate({ numItems, cursor: args.cursor ?? null });
    return { rows: page.page as unknown[], nextCursor: page.isDone ? null : page.continueCursor };
  },
});

/** The export itself is read-only, so the page records it here before it starts. */
export const recordExport = orgMutation({
  args: { organizationId: v.id("organizations") },
  roles: ["ADMIN"],
  handler: async (ctx, args) => {
    await logAudit(ctx, { action: "EXPORT_WORKSPACE_DATA", entityType: "organization", entityId: args.organizationId, performedBy: ctx.user._id, organizationId: args.organizationId });
  },
});
