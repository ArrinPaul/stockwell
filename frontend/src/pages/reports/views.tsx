import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { FunctionReturnType } from "convex/server";
import { ArrowRight } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { api } from "../../../../convex/_generated/api";
import { Button, KPI, StatusPill } from "../../components/ui";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { getDomainConfig, getResourceTypeLabel, getStatusMeta } from "../../config/domain";
import { formatCurrency } from "../../config/i18n";
import { formatDate, formatNumber } from "../../i18n";
import type { CustomDomainConfig, IndustryProfile } from "../../types";
import { withEmptyDays } from "./days";
import type { GroupBy, Tab, ValuationMethod } from "../ReportsPage";

/* One screen per report. Amounts are compared with bars inside the table, all in one colour. Status always has a word. */

type Report<K extends keyof typeof api.reports> = FunctionReturnType<(typeof api.reports)[K]>;
interface Org {
  currency?: string;
  industry?: IndustryProfile;
  customDomainConfig?: CustomDomainConfig;
}

const words = (org: Org) => getDomainConfig(org.industry, org.customDomainConfig);
const oneDecimal = (n: number) => formatNumber(Math.round(n * 10) / 10);
const percent = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

/** A bar `pct` long, with the figure beside it. The figure has a set width, so every bar in a column has the same full length. */
function BarCell({ pct, money, children }: { pct: number; money?: boolean; children: ReactNode }) {
  const width = pct > 0 ? Math.min(100, Math.max(2, pct)) : 0;
  return (
    <span className="flex min-w-[10rem] flex-1 items-center gap-3">
      <span className="report-track h-2 flex-1 overflow-hidden rounded-full bg-[var(--chart-track)]" aria-hidden="true">
        <span className="report-bar block h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${width}%` }} />
      </span>
      <span className={`${money ? "min-w-[7rem]" : "min-w-[3.5rem]"} flex-shrink-0 text-right tabular-nums text-[var(--text-primary)]`}>{children}</span>
    </span>
  );
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value?: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
            o.id === value
              ? "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)]"
              : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card min-w-0 p-5">
      <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
        <h2 className="font-display font-semibold text-[var(--text-primary)]">{title}</h2>
        {action && <div className="no-print">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="card py-12 text-center text-sm text-[var(--text-muted)]">{children}</p>;
}

function Cards({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{children}</div>;
}

function Name({ name, note }: { name: string; note?: string }) {
  return (
    <span className="block">
      <span className="font-medium text-[var(--text-primary)]">{name}</span>
      {note && <span className="block text-xs text-[var(--text-muted)]">{note}</span>}
    </span>
  );
}

/** Named bars under each other, for the overview. */
function BarList({ money, rows }: { money?: boolean; rows: { id: string; name: string; pct: number; text: string }[] }) {
  return (
    <ul className="space-y-3 text-sm">
      {rows.map((r) => (
        <li key={r.id} className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)]">
          <span className="truncate text-[var(--text-secondary)]" title={r.name}>{r.name}</span>
          <BarCell pct={r.pct} money={money}>{r.text}</BarCell>
        </li>
      ))}
    </ul>
  );
}

export function OverviewView({ data, valuation, org, onOpen }: {
  data: Report<"getDashboardSummary">;
  valuation?: Report<"getValuationReport">;
  org: Org;
  onOpen: (tab: Tab) => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { terms } = words(org);
  const money = (n: number) => formatCurrency(n, { currency: org.currency, locale: i18n.language });
  const open = (tab: Tab) => (
    <Button variant="ghost" size="sm" onClick={() => onOpen(tab)}>
      {t("reports.seeReport")} <ArrowRight size={14} aria-hidden="true" />
    </Button>
  );
  const priced = valuation
    ? [
        ...valuation.items.map((r) => ({ id: r.itemId as string, name: r.name, value: r.totalValue })),
        ...valuation.resources.map((r) => ({ id: r.resourceId as string, name: r.name, value: r.totalValue })),
      ]
        .filter((r) => r.value > 0)
        .sort((a, b) => b.value - a.value)
    : [];
  const space = [...data.warehouseUtilization].sort((a, b) => b.utilization - a.utilization).slice(0, 6);
  const { outOfStock, lowStock, inStock } = data.resourceStatus;
  const stock = [
    { key: "outOfStock", n: outOfStock, tone: "danger" },
    { key: "lowStock", n: lowStock, tone: "warning" },
    { key: "inStock", n: inStock, tone: "success" },
  ] as const;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Panel title={t("reports.stockValue")} action={open("valuation")}>
        <p className="mb-5 text-4xl font-semibold tracking-tight text-[var(--text-primary)]">{valuation ? money(valuation.totalInventoryValue) : "…"}</p>
        {valuation && (
          <BarList
            money
            rows={[
              { id: "items", name: terms.items, pct: percent(valuation.totalItemsValue, valuation.totalInventoryValue), text: money(valuation.totalItemsValue) },
              { id: "resources", name: terms.resources, pct: percent(valuation.totalResourcesValue, valuation.totalInventoryValue), text: money(valuation.totalResourcesValue) },
            ]}
          />
        )}
      </Panel>

      <Panel title={t("reports.mostValuable")} action={open("valuation")}>
        {priced.length === 0 ? (
          <p className="py-6 text-sm text-[var(--text-muted)]">{valuation ? t("reports.noCosts") : "…"}</p>
        ) : (
          <BarList money rows={priced.slice(0, 5).map((r) => ({ id: r.id, name: r.name, pct: percent(r.value, priced[0].value), text: money(r.value) }))} />
        )}
      </Panel>

      <Panel title={t("reports.spaceUsed")} action={open("warehouse")}>
        {space.length === 0 ? (
          <p className="py-6 text-sm text-[var(--text-muted)]">{t("reports.noWarehousesFound")}</p>
        ) : (
          <>
            <BarList rows={space.map((w) => ({ id: w.id, name: w.name, pct: w.utilization, text: `${w.utilization}%` }))} />
            <p className="mt-4 text-xs text-[var(--text-muted)]">{t("reports.overallUse", { pct: Math.round(data.summary.avgUtilization) })}</p>
          </>
        )}
      </Panel>

      <Panel
        title={terms.resources}
        action={
          <Button variant="ghost" size="sm" onClick={() => navigate("/resources")}>
            {t("reports.openList")} <ArrowRight size={14} aria-hidden="true" />
          </Button>
        }
      >
        <ul className="divide-y divide-[var(--border)]">
          {stock.map((s) => (
            <li key={s.key} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
              <StatusPill tone={s.n > 0 ? s.tone : "neutral"} dot>{t(`reports.${s.key}`)}</StatusPill>
              <span className="text-xl font-semibold tabular-nums text-[var(--text-primary)]">{formatNumber(s.n)}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

const SPACE_TONE = { critical: "danger", warning: "warning", healthy: "success" } as const;

export function WarehouseView({ data, org }: { data: Report<"getWarehouseReport">; org: Org }) {
  const { t } = useTranslation();
  const { terms } = words(org);
  const { totalCapacity, totalUsed, criticalCount, warningCount } = data.summary;
  const full = criticalCount + warningCount;
  const columns: Column<(typeof data.warehouses)[number]>[] = [
    { key: "name", header: t("allocationDetail.name"), sortValue: (w) => w.name, render: (w) => <Name name={w.name} note={w.location} /> },
    { key: "use", header: t("reports.spaceUsed"), sortValue: (w) => w.utilizationPercent, render: (w) => <BarCell pct={w.utilizationPercent}>{w.utilizationPercent}%</BarCell> },
    { key: "used", header: t("reports.usedOfTotal"), align: "right", sortValue: (w) => w.usedCapacity, render: (w) => `${formatNumber(w.usedCapacity)} / ${formatNumber(w.totalCapacity)}` },
    { key: "free", header: t("reports.free"), align: "right", sortValue: (w) => w.remainingCapacity, render: (w) => formatNumber(Math.max(0, w.remainingCapacity)) },
    { key: "count", header: terms.allocations, align: "right", sortValue: (w) => w.totalAllocations, render: (w) => formatNumber(w.totalAllocations) },
    { key: "status", header: t("allocationDetail.status"), sortValue: (w) => w.utilizationPercent, render: (w) => <StatusPill dot tone={SPACE_TONE[w.status as keyof typeof SPACE_TONE]}>{t(`reports.space.${w.status as keyof typeof SPACE_TONE}`)}</StatusPill> },
  ];
  return (
    <>
      <Cards>
        <KPI label={t("reports.spaceUsed")} value={`${Math.round(percent(totalUsed, totalCapacity))}%`} meta={`${formatNumber(totalUsed)} / ${formatNumber(totalCapacity)}`} />
        <KPI label={t("reports.freeSpace")} value={formatNumber(Math.max(0, totalCapacity - totalUsed))} meta={t("reports.unitsMore")} />
        <KPI label={t("reports.needSpace")} value={full} meta={t(full > 0 ? "reports.needSpaceSome" : "reports.needSpaceNone")} metaTone={full > 0 ? "warning" : undefined} />
      </Cards>
      <DataTable rows={data.warehouses} columns={columns} getRowKey={(w) => w.warehouseId} defaultSort={{ key: "use", dir: "desc" }} caption={t("reports.spaceUsed")} empty={<Empty>{t("reports.noWarehousesFound")}</Empty>} />
    </>
  );
}

const dayOf = (key: string) => formatDate(`${key}T00:00:00`);
const shortDay = (key: string) => dayOf(key).replace(/ \d{4}$/, "");

export function AllocationView({ data, org, groupBy, onGroupBy }: {
  data: Report<"getAllocationReport">;
  org: Org;
  groupBy: GroupBy;
  onGroupBy: (g: GroupBy) => void;
}) {
  const { t } = useTranslation();
  const { terms } = words(org);
  const { totalQuantity, totalAllocations, averageQuantity } = data.summary;
  const largest = Math.max(0, ...data.groups.map((g) => g.totalQuantity));
  const byDate = data.groupBy === "date";
  const names = { item: terms.item, warehouse: terms.warehouse, date: t("reports.day") };
  const columns: Column<(typeof data.groups)[number]>[] = [
    { key: "group", header: names[data.groupBy as GroupBy], sortValue: (g) => g.groupKey, render: (g) => <Name name={byDate ? dayOf(g.groupKey) : g.groupKey} /> },
    { key: "quantity", header: t("reports.quantityPutAway"), sortValue: (g) => g.totalQuantity, render: (g) => <BarCell pct={percent(g.totalQuantity, largest)}>{oneDecimal(g.totalQuantity)}</BarCell> },
    { key: "share", header: t("reports.share"), align: "right", sortValue: (g) => g.totalQuantity, render: (g) => `${Math.round(percent(g.totalQuantity, totalQuantity))}%` },
    { key: "count", header: t("reports.timesPutAway"), align: "right", sortValue: (g) => g.count, render: (g) => formatNumber(g.count) },
    { key: "avg", header: t("reports.avgQuantity"), align: "right", sortValue: (g) => g.avgQuantity, render: (g) => oneDecimal(g.avgQuantity) },
  ];
  return (
    <>
      <Cards>
        <KPI label={t("reports.quantityPutAway")} value={oneDecimal(totalQuantity)} />
        <KPI label={t("reports.timesPutAway")} value={formatNumber(totalAllocations)} />
        <KPI label={t("reports.avgQuantity")} value={formatNumber(averageQuantity)} />
      </Cards>
      <div className="no-print">
        <Segmented
          label={t("reports.groupBy")}
          value={groupBy}
          onChange={onGroupBy}
          options={(["item", "warehouse", "date"] as const).map((id) => ({ id, label: t("reports.by", { name: names[id].toLowerCase() }) }))}
        />
      </div>
      {/* Only days have an order, so only they get a chart over time */}
      {byDate && data.groups.length > 1 && (
        <Panel title={t("reports.quantityPerDay")}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={withEmptyDays(data.groups)} margin={{ top: 8, right: 16, left: 0, bottom: 0 }} maxBarSize={24}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="groupKey" tickFormatter={shortDay} tick={{ fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border-strong)" }} minTickGap={24} />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={48} />
              <Tooltip
                cursor={{ fill: "var(--surface-hover)" }}
                labelFormatter={(d) => dayOf(String(d))}
                contentStyle={{ background: "var(--surface-elevated)", border: "1px solid var(--border-strong)", borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: "var(--text-primary)" }}
                itemStyle={{ color: "var(--text-secondary)" }}
              />
              <Bar dataKey="totalQuantity" name={t("reports.quantityPutAway")} fill="var(--chart-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      )}
      <DataTable
        key={data.groupBy}
        rows={data.groups}
        columns={columns}
        getRowKey={(g) => g.groupKey}
        defaultSort={byDate ? { key: "group", dir: "desc" } : { key: "quantity", dir: "desc" }}
        caption={t("reports.quantityPutAway")}
        empty={<Empty>{t("reports.noAllocationsInThisDate")}</Empty>}
      />
    </>
  );
}

const SUPPLY_TONE = { depleted: "danger", critical: "danger", warning: "warning", healthy: "success" } as const;

export function SupplyView({ data, org }: { data: Report<"getResourceUsageReport">; org: Org }) {
  const { t } = useTranslation();
  type Row = (typeof data.resources)[number];
  const { depleted, critical, warning, totalUsed } = data.summary;
  const soon = critical + warning;
  const most = Math.max(0, ...data.resources.map((r) => r.totalUsed));
  // Empty first, then the soonest to run out; what is not being used comes last
  const lasts = (r: Row) => (r.currentStock <= 0 ? -1 : r.daysUntilDepletion ?? Number.MAX_VALUE);
  const lastsText = (r: Row) => (r.currentStock <= 0 ? "—" : r.daysUntilDepletion === null ? t("reports.notUsed") : t("reports.days", { count: Math.floor(r.daysUntilDepletion) }));
  const columns: Column<Row>[] = [
    { key: "name", header: t("allocationDetail.name"), sortValue: (r) => r.name, render: (r) => <Name name={r.name} note={getResourceTypeLabel(r.type, org.industry)} /> },
    { key: "stock", header: t("reports.currentStock"), align: "right", sortValue: (r) => r.currentStock, render: (r) => `${formatNumber(r.currentStock)}${r.unit ? ` ${r.unit}` : ""}` },
    { key: "used", header: t("reports.usedInPeriod"), sortValue: (r) => r.totalUsed, render: (r) => <BarCell pct={percent(r.totalUsed, most)}>{oneDecimal(r.totalUsed)}</BarCell> },
    { key: "daily", header: t("reports.avgDailyUsage"), align: "right", sortValue: (r) => r.avgDailyUsage, render: (r) => oneDecimal(r.avgDailyUsage) },
    { key: "lasts", header: t("reports.lasts"), align: "right", sortValue: lasts, render: lastsText },
    { key: "status", header: t("allocationDetail.status"), sortValue: lasts, render: (r) => <StatusPill dot tone={SUPPLY_TONE[r.status as keyof typeof SUPPLY_TONE]}>{t(`reports.supply.${r.status as keyof typeof SUPPLY_TONE}`)}</StatusPill> },
  ];
  return (
    <>
      <Cards>
        <KPI label={t("reports.outOfStock")} value={depleted} meta={t(depleted > 0 ? "reports.reorderNow" : "reports.nothingEmpty")} metaTone={depleted > 0 ? "danger" : undefined} />
        <KPI label={t("reports.runsOutSoon")} value={soon} meta={t("reports.within30")} metaTone={soon > 0 ? "warning" : undefined} />
        <KPI label={t("reports.usedInPeriod")} value={oneDecimal(totalUsed)} meta={t("reports.usedMeta")} />
      </Cards>
      <DataTable rows={data.resources} columns={columns} getRowKey={(r) => r.resourceId} defaultSort={{ key: "lasts", dir: "asc" }} caption={t("reports.usedInPeriod")} empty={<Empty>{t("reports.noResourcesFound")}</Empty>} />
    </>
  );
}

export function ItemView({ data, org }: { data: Report<"getItemReport">; org: Org }) {
  const { t } = useTranslation();
  const { terms, statuses } = words(org);
  type Row = (typeof data.items)[number];
  const { totalQuantity, totalAllocated, totalItems, allocatedItems } = data.summary;
  const statusOf = (i: Row) => statuses.find((s) => s.value === i.status) ?? getStatusMeta(i.status, org.industry);
  const columns: Column<Row>[] = [
    { key: "name", header: t("allocationDetail.name"), sortValue: (i) => i.name, render: (i) => <Name name={i.name} /> },
    { key: "total", header: t("allocationDetail.totalQuantity"), align: "right", sortValue: (i) => i.totalQuantity, render: (i) => formatNumber(i.totalQuantity) },
    { key: "rate", header: t("reports.putAwayInPeriod"), sortValue: (i) => i.allocationRate, render: (i) => <BarCell pct={i.allocationRate}>{i.allocationRate}%</BarCell> },
    { key: "allocated", header: t("reports.quantityPutAway"), align: "right", sortValue: (i) => i.totalAllocated, render: (i) => formatNumber(i.totalAllocated) },
    { key: "count", header: terms.allocations, align: "right", sortValue: (i) => i.allocationCount, render: (i) => formatNumber(i.allocationCount) },
    { key: "status", header: t("allocationDetail.status"), sortValue: (i) => statusOf(i).label, render: (i) => <StatusPill tone={statusOf(i).tone}>{statusOf(i).label}</StatusPill> },
  ];
  return (
    <>
      <Cards>
        <KPI label={t("allocationDetail.totalQuantity")} value={formatNumber(totalQuantity)} meta={`${formatNumber(totalItems)} ${terms.items.toLowerCase()}`} />
        <KPI label={t("reports.putAwayInPeriod")} value={formatNumber(totalAllocated)} meta={t("reports.ofStock", { pct: Math.round(percent(totalAllocated, totalQuantity)) })} />
        <KPI label={t("reports.notMoved")} value={formatNumber(totalItems - allocatedItems)} meta={t("reports.notMovedMeta")} />
      </Cards>
      <DataTable rows={data.items} columns={columns} getRowKey={(i) => i.itemId} defaultSort={{ key: "total", dir: "desc" }} caption={t("reports.putAwayInPeriod")} empty={<Empty>{t("reports.noItemsFound")}</Empty>} />
    </>
  );
}

export function ValuationView({ data, org, method, onMethod }: {
  data: Report<"getValuationReport">;
  org: Org;
  method: ValuationMethod | "DEFAULT";
  onMethod: (m: ValuationMethod | "DEFAULT") => void;
}) {
  const { t, i18n } = useTranslation();
  const { terms } = words(org);
  const money = (n: number) => formatCurrency(n, { currency: org.currency, locale: i18n.language });
  const rows = [
    ...data.items.map((r) => ({ id: r.itemId as string, name: r.name, kind: terms.item, quantity: r.quantity, unitCost: r.unitCost, value: r.totalValue })),
    ...data.resources.map((r) => ({ id: r.resourceId as string, name: r.name, kind: terms.resource, quantity: r.stockQuantity, unitCost: r.unitCost, value: r.totalValue })),
  ];
  const total = data.totalInventoryValue;
  const largest = Math.max(0, ...rows.map((r) => r.value));
  const ofTotal = (value: number) => t("reports.ofValue", { pct: Math.round(percent(value, total)) });
  const columns: Column<(typeof rows)[number]>[] = [
    { key: "name", header: t("allocationDetail.name"), sortValue: (r) => r.name, render: (r) => <Name name={r.name} note={r.kind} /> },
    { key: "quantity", header: t("itemDetail.quantity"), align: "right", sortValue: (r) => r.quantity, render: (r) => oneDecimal(r.quantity) },
    { key: "cost", header: t("reports.unitCost"), align: "right", sortValue: (r) => r.unitCost, render: (r) => money(r.unitCost) },
    { key: "value", header: t("reports.totalValue"), sortValue: (r) => r.value, render: (r) => <BarCell money pct={percent(r.value, largest)}>{money(r.value)}</BarCell> },
    { key: "share", header: t("reports.share"), align: "right", sortValue: (r) => r.value, render: (r) => `${oneDecimal(percent(r.value, total))}%` },
  ];
  return (
    <>
      <Cards>
        <KPI label={t("reports.totalInventoryValue")} value={money(total)} />
        <KPI label={terms.items} value={money(data.totalItemsValue)} meta={ofTotal(data.totalItemsValue)} />
        <KPI label={terms.resources} value={money(data.totalResourcesValue)} meta={ofTotal(data.totalResourcesValue)} />
      </Cards>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <select value={method} onChange={(e) => onMethod(e.target.value as ValuationMethod | "DEFAULT")} className="input no-print w-full sm:w-60" aria-label={t("reports.overrideValuationMethod")}>
          <option value="DEFAULT">{t("reports.organizationDefault")}</option>
          <option value="FIFO">FIFO</option>
          <option value="FEFO">FEFO</option>
          <option value="WEIGHTED_AVG">{t("reports.weightedAverage")}</option>
        </select>
        <p className="text-sm text-[var(--text-secondary)]">{t(`reports.method.${data.method}`)}</p>
      </div>
      <DataTable rows={rows} columns={columns} getRowKey={(r) => r.id} defaultSort={{ key: "value", dir: "desc" }} caption={t("reports.totalInventoryValue")} empty={<Empty>{t("reports.noItemsFound")}</Empty>} />
    </>
  );
}
