/** Adds the days without any rows, as zero, so a chart over time keeps its gaps. Days are "YYYY-MM-DD", oldest first. */
export function withEmptyDays(rows: { groupKey: string; totalQuantity: number }[]) {
  // Anything that is not a day would never reach the last one and freeze the page.
  if (rows.length < 2 || !rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.groupKey))) return rows;
  const known = new Map(rows.map((r) => [r.groupKey, r]));
  const last = rows[rows.length - 1].groupKey;
  const out: typeof rows = [];
  for (const d = new Date(`${rows[0].groupKey}T00:00:00Z`); ; d.setUTCDate(d.getUTCDate() + 1)) {
    const groupKey = d.toISOString().slice(0, 10);
    if (groupKey > last) return out;
    out.push(known.get(groupKey) ?? { groupKey, totalQuantity: 0 });
  }
}
