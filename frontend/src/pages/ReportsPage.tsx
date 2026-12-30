import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useQuery } from "convex/react";
import { AlertCircle, Download, FileText, Printer } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { useOrganization } from "../contexts/OrganizationContext";
import { getDomainConfig } from "../config/domain";
import { formatDate, formatDateTime } from "../i18n";
import { PageHeader, Button, Tabs } from "../components/ui";
import { SkeletonChart, SkeletonTable } from "../components/Skeleton";
import { useToast } from "../components/Toast";
import { escapeCsvCell, localDay, triggerDownload } from "../utils/exportUtils";
import { AllocationView, ItemView, OverviewView, Segmented, SupplyView, ValuationView, WarehouseView } from "./reports/views";

export type Tab = "dashboard" | "warehouse" | "allocation" | "resource" | "item" | "valuation";
export type GroupBy = "item" | "warehouse" | "date";
export type ValuationMethod = "FIFO" | "FEFO" | "WEIGHTED_AVG";

const PERIODS = [7, 30, 90, 365];

function daysAgo(n: number) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return localDay(d);
}

function makeCSV(headers: string[], rows: string[][]) {
    return [headers, ...rows].map((r) => r.map(escapeCsvCell).join(",")).join("\n");
}

function downloadCSV(filename: string, csv: string) {
    triggerDownload(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }), filename);
}

const round2 = (n: number) => String(Math.round(n * 100) / 100);

export default function ReportsPage() {
  const { t } = useTranslation();
  const [openedAt] = useState(() => Date.now());
    const { selectedOrganization } = useOrganization();
    const domain = getDomainConfig(selectedOrganization?.industry, selectedOrganization?.customDomainConfig);
    const { addToast } = useToast();
    const [tab, setTab] = useState<Tab>("dashboard");
    const [valMethod, setValMethod] = useState<ValuationMethod | "DEFAULT">("DEFAULT");
    const [groupBy, setGroupBy] = useState<GroupBy>("item");

    // Date range — default last 90 days
    const [startDate, setStartDate] = useState(() => daysAgo(90));
    const [endDate, setEndDate] = useState(() => localDay(new Date()));

    // From the start of the first day to the end of the last one, on this person's clock.
    const startTs = new Date(`${startDate}T00:00:00`).getTime();
    const endTs = new Date(`${endDate}T23:59:59.999`).getTime();
    const rangeProblem = !startDate || !endDate ? t("reports.dateMissing") : startTs > endTs ? t("reports.datesSwapped") : null;

    // Query Convex reports
    const warehouseReport = useQuery(
        api.reports.getWarehouseReport,
        tab === "warehouse" && selectedOrganization && !rangeProblem
            ? { organizationId: selectedOrganization._id, startDate: startTs, endDate: endTs }
            : "skip"
    );

    const allocationReport = useQuery(
        api.reports.getAllocationReport,
        tab === "allocation" && selectedOrganization && !rangeProblem
            ? { organizationId: selectedOrganization._id, groupBy, startDate: startTs, endDate: endTs }
            : "skip"
    );

    const resourceReport = useQuery(
        api.reports.getResourceUsageReport,
        tab === "resource" && selectedOrganization && !rangeProblem
            ? { organizationId: selectedOrganization._id, startDate: startTs, endDate: endTs }
            : "skip"
    );

    const itemReport = useQuery(
        api.reports.getItemReport,
        tab === "item" && selectedOrganization && !rangeProblem
            ? { organizationId: selectedOrganization._id, startDate: startTs, endDate: endTs }
            : "skip"
    );

    const dashboardSummary = useQuery(
        api.reports.getDashboardSummary,
        tab === "dashboard" && selectedOrganization
            ? { organizationId: selectedOrganization._id }
            : "skip"
    );

    const valuationReport = useQuery(
        api.reports.getValuationReport,
        (tab === "valuation" || tab === "dashboard") && selectedOrganization
            ? {
                organizationId: selectedOrganization._id,
                method: tab === "dashboard" || valMethod === "DEFAULT" ? undefined : valMethod,
            }
            : "skip"
    );

    // Export handlers
    function handleExport() {
        const current = { dashboard: dashboardSummary, warehouse: warehouseReport, allocation: allocationReport, resource: resourceReport, item: itemReport, valuation: valuationReport }[tab];
        const toCSV = (headers: string[], rows: string[][]) =>
            makeCSV(headers, current?.truncated ? [...rows, [t("reports.cutOff")]] : rows);
        if (tab === "warehouse" && warehouseReport) {
            const csv = toCSV(
                ["Name", "Location", "Total capacity", "Used Capacity", "Utilization %", "Status", "Allocations"],
                warehouseReport.warehouses.map((w) => [
                    w.name, w.location, String(w.totalCapacity), String(w.usedCapacity),
                    `${w.utilizationPercent}%`, w.status, String(w.totalAllocations)
                ])
            );
            downloadCSV("warehouse_report.csv", csv);
        } else if (tab === "allocation" && allocationReport) {
            const csv = toCSV(
                ["Group", "Count", "Total quantity", "Avg Quantity"],
                allocationReport.groups.map((a) => [
                    a.groupKey, String(a.count), round2(a.totalQuantity), round2(a.avgQuantity)
                ])
            );
            downloadCSV("allocation_report.csv", csv);
        } else if (tab === "resource" && resourceReport) {
            const csv = toCSV(
                ["Name", "Type", "Stock", "Used", "Avg Daily", "Days Until Depletion"],
                resourceReport.resources.map((r) => [
                    r.name, r.type, String(r.currentStock), String(r.totalUsed),
                    String(r.avgDailyUsage), r.daysUntilDepletion !== null ? String(r.daysUntilDepletion) : "N/A"
                ])
            );
            downloadCSV("resource_usage_report.csv", csv);
        } else if (tab === "item" && itemReport) {
            const csv = toCSV(
                ["Name", "Status", "Quantity", "Allocations", "Allocation Rate %", "Resources"],
                itemReport.items.map((c) => [
                    c.name, c.status, String(c.totalQuantity), String(c.allocationCount),
                    String(c.allocationRate), String(c.resourceCount)
                ])
            );
            downloadCSV("item_report.csv", csv);
        } else if (tab === "dashboard" && dashboardSummary) {
            const csv = toCSV(
                ["Metric", "Value"],
                [
                    ["Total warehouses", String(dashboardSummary.summary.totalWarehouses)],
                    ["Total items", String(dashboardSummary.summary.totalItems)],
                    ["Total allocations", String(dashboardSummary.summary.totalAllocations)],
                    ["Avg Utilization %", String(dashboardSummary.summary.avgUtilization)],
                ]
            );
            downloadCSV("dashboard_summary.csv", csv);
        } else if (tab === "valuation" && valuationReport) {
            const csv = toCSV(
                ["Kind", "Name", "Quantity", "Unit cost", "Total value"],
                [
                    ...valuationReport.items.map((r) => ["Item", r.name, round2(r.quantity), String(r.unitCost), String(r.totalValue)]),
                    ...valuationReport.resources.map((r) => ["Supply", r.name, round2(r.stockQuantity), String(r.unitCost), String(r.totalValue)]),
                    ["Total", valuationReport.method, "", "", String(valuationReport.totalInventoryValue)],
                ]
            );
            downloadCSV("valuation_report.csv", csv);
        }
    }

    async function handleExportPDF() {
        const orgName = selectedOrganization?.name || "Unknown";
        const shown = { dashboard: dashboardSummary, warehouse: warehouseReport, allocation: allocationReport, resource: resourceReport, item: itemReport, valuation: valuationReport }[tab];
        // The PDF font only has Latin letters; the browser's own "Save as PDF" has all of them.
        // eslint-disable-next-line no-control-regex
        if (/[^\u0000-\u024F\u2000-\u206F]/.test(orgName + JSON.stringify(shown ?? ""))) {
            addToast(t("reports.pdfNoHindi"), "info");
            return;
        }
        const range = tab !== "dashboard" ? { start: startDate, end: endDate } : undefined;
        try {
            const pdf = await import("../utils/pdfExport");
            let exported = false;
            if (tab === "warehouse" && warehouseReport) {
                pdf.exportWarehouseReportPDF(warehouseReport, orgName, range);
                exported = true;
            } else if (tab === "allocation" && allocationReport) {
                pdf.exportAllocationReportPDF(allocationReport, orgName, groupBy, range);
                exported = true;
            } else if (tab === "resource" && resourceReport) {
                pdf.exportResourceReportPDF(resourceReport, orgName, range);
                exported = true;
            } else if (tab === "item" && itemReport) {
                pdf.exportItemReportPDF(itemReport, orgName, range);
                exported = true;
            } else if (tab === "dashboard" && dashboardSummary) {
                pdf.exportDashboardSummaryPDF(dashboardSummary, orgName);
                exported = true;
            } else if (tab === "valuation" && valuationReport) {
                pdf.exportValuationReportPDF(valuationReport, orgName, selectedOrganization?.currency);
                exported = true;
            }
            if (!exported) {
                addToast(t("reports.nothingToExportForThis"), "error");
                return;
            }
            addToast(t("reports.pdfReportDownloaded"), "success");
        } catch {
            addToast(t("reports.failedToGeneratePdf"), "error");
        }
    }

    const tabs: { id: Tab; label: string }[] = [
        { id: "dashboard", label: t("reports.overview") },
        { id: "valuation", label: t("reports.valuation") },
        { id: "warehouse", label: domain.terms.warehouses },
        { id: "item", label: domain.terms.items },
        { id: "resource", label: domain.terms.resources },
        { id: "allocation", label: domain.terms.allocations },
    ];
    const hasDates = tab !== "dashboard" && tab !== "valuation";
    const today = localDay(new Date());
    const preset = endDate === today ? PERIODS.find((n) => startDate === daysAgo(n)) : undefined;
    const report = { dashboard: dashboardSummary, warehouse: warehouseReport, allocation: allocationReport, resource: resourceReport, item: itemReport, valuation: valuationReport }[tab];
    const problem = hasDates ? rangeProblem : null;

    if (!selectedOrganization) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-center">
                    <AlertCircle className="mx-auto mb-3" style={{ color: "var(--text-muted)" }} size={32} />
                    <p style={{ color: "var(--text-muted)" }}>{t("reports.pleaseSelectAnOrganization")}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <PageHeader
                title={t("nav.reports")}
                description={t("pageText.reportsSubtitle")}
                actions={
                    <>
                        <Button variant="secondary" onClick={() => window.print()} disabled={!report}>
                            <Printer size={14} aria-hidden="true" />
                            {t("reports.print")}
                        </Button>
                        <Button variant="secondary" onClick={handleExportPDF} disabled={!report}>
                            <FileText size={14} aria-hidden="true" />
                            {t("reports.exportPdf")}
                        </Button>
                        <Button variant="primary" onClick={handleExport} disabled={!report}>
                            <Download size={14} aria-hidden="true" />
                            {t("auditLog.exportCsv")}
                        </Button>
                    </>
                }
            />

            <div className="no-print">
                <Tabs ariaLabel={t("ui.reportTypes")} value={tab} onChange={setTab} items={tabs} />
            </div>

            {/* On paper the tabs and dates are hidden, so say what this report is */}
            <p className="hidden print:block text-base font-semibold">
                {selectedOrganization.name} · {tabs.find((x) => x.id === tab)?.label}
                {hasDates && !problem && ` · ${formatDate(startTs)} – ${formatDate(endTs)}`}
            </p>

            {hasDates && (
                <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-3">
                    <Segmented
                        label={t("reports.period")}
                        value={preset}
                        options={PERIODS.map((n) => ({ id: n, label: n === 365 ? t("reports.oneYear") : t("reports.days", { count: n }) }))}
                        onChange={(n) => {
                            setStartDate(daysAgo(n));
                            setEndDate(today);
                        }}
                    />
                    <div className="flex items-center gap-2">
                        <input type="date" aria-label={t("reports.startDate")} value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input w-auto min-w-0" />
                        <span aria-hidden="true" className="text-[var(--text-muted)]">–</span>
                        <input type="date" aria-label={t("reports.endDate")} value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input w-auto min-w-0" />
                    </div>
                </div>
            )}

            {problem && <p role="alert" className="text-sm text-[var(--status-danger-text)]">{problem}</p>}

            {report?.truncated && (
                <div role="status" className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                    {t("reports.partial")}
                </div>
            )}

            {!report && !problem && (
                <div className="space-y-5" aria-busy="true">
                    <SkeletonChart />
                    <SkeletonTable rows={4} cols={5} />
                </div>
            )}

            {tab === "dashboard" && dashboardSummary && <OverviewView data={dashboardSummary} valuation={valuationReport} org={selectedOrganization} onOpen={setTab} />}
            {tab === "valuation" && valuationReport && <ValuationView data={valuationReport} org={selectedOrganization} method={valMethod} onMethod={setValMethod} />}
            {tab === "warehouse" && warehouseReport && <WarehouseView data={warehouseReport} org={selectedOrganization} />}
            {tab === "item" && itemReport && <ItemView data={itemReport} org={selectedOrganization} />}
            {tab === "resource" && resourceReport && <SupplyView data={resourceReport} org={selectedOrganization} />}
            {tab === "allocation" && allocationReport && <AllocationView data={allocationReport} org={selectedOrganization} groupBy={groupBy} onGroupBy={setGroupBy} />}

            <p className="text-xs text-[var(--text-muted)]">
                {t("reports.reportGenerated")} {formatDateTime(openedAt, selectedOrganization.timezone)}
            </p>
        </div>
    );
}
