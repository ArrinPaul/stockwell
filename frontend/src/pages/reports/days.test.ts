import { expect, it } from "vitest";
import { withEmptyDays } from "./days";

it("fills the days in between with zero, across a month end", () => {
  const rows = [{ groupKey: "2026-02-27", totalQuantity: 5 }, { groupKey: "2026-03-02", totalQuantity: 7 }];
  expect(withEmptyDays(rows).map((r) => [r.groupKey, r.totalQuantity])).toEqual([["2026-02-27", 5], ["2026-02-28", 0], ["2026-03-01", 0], ["2026-03-02", 7]]);
  expect(withEmptyDays([])).toEqual([]);
});

it("returns rows that are not days as they are, instead of counting forever", () => {
  const rows = [{ groupKey: "2026-02-27", totalQuantity: 5 }, { groupKey: "Main store", totalQuantity: 7 }];
  expect(withEmptyDays(rows)).toEqual(rows);
});
