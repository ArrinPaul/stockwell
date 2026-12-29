import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertItem, seedWorld } from "./test.setup";

describe("governance: GDPR export", () => {
  it("exports org data, for admins only", async () => {
    const { t, a, b } = await seedWorld();
    await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Exported Item",
      quantity: 10,
    });

    // Non-admin cannot export
    await expectConvexError(
      a.as.MANAGER.query(api.governance.exportOrganizationData, { organizationId: a.orgId }),
      /Permission denied/
    );

    const overview = await a.as.ADMIN.query(api.governance.exportOrganizationData, {
      organizationId: a.orgId,
    });
    expect(overview.organization?._id).toBe(a.orgId);
    expect(overview.tables).toContain("items");
    const items = await a.as.ADMIN.query(api.governance.exportOrganizationPage, { organizationId: a.orgId, table: "items" });
    expect(items.rows).toHaveLength(1);
  });

  it("exports every table the delete path covers, except secrets, in pages", async () => {
    const { t, a } = await seedWorld();
    for (let i = 0; i < 5; i++) await insertItem(t, a.orgId, { name: `Item ${i}` });

    const overview = await a.as.ADMIN.query(api.governance.exportOrganizationData, { organizationId: a.orgId });
    // These were missing from the old single-query export although deleting an organization removes them.
    for (const table of ["itemCategories", "unitDefinitions", "customFieldDefinitions", "savedViews", "warehousePermissions", "customRoles"]) {
      expect(overview.tables).toContain(table);
    }
    // Secrets never leave: API key hashes, webhook signing secrets, invite token hashes.
    for (const table of ["apiKeys", "webhooks", "orgInvites"]) expect(overview.tables).not.toContain(table);
    for (const table of ["apiKeys", "webhooks", "orgInvites", "users", "nope"]) {
      await expectConvexError(
        a.as.ADMIN.query(api.governance.exportOrganizationPage, { organizationId: a.orgId, table }),
        /Unknown export table/
      );
    }

    // Walk the pages two rows at a time: all 5 rows arrive once, and the walk ends.
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await a.as.ADMIN.query(api.governance.exportOrganizationPage, {
        organizationId: a.orgId,
        table: "items",
        numItems: 2,
        cursor,
      });
      for (const row of page.rows as { name: string }[]) seen.push(row.name);
      cursor = page.nextCursor ?? undefined;
      pages++;
    } while (cursor && pages < 10);
    expect(pages).toBe(3);
    expect(new Set(seen).size).toBe(5);
  });

  it("another organization's admin cannot read an export page", async () => {
    const { a, b } = await seedWorld();
    await expectConvexError(
      b.as.ADMIN.query(api.governance.exportOrganizationPage, { organizationId: a.orgId, table: "items" }),
      /do not belong/
    );
  });
});
