import { useMemo, useState } from "react";
import { ClipboardList, CalendarDays, CheckCircle2, AlertCircle, Layers } from "lucide-react";

import AIReportLayout from "../AIReportLayout";
import AiPageHeader from "../../components/common/AiPageHeader";
import AiInsightCard from "../../components/common/AiInsightCard";
import AiEmptyState from "../../components/common/AiEmptyState";
import { useAiStaffingRequirementsData } from "../../hooks/useAiWorkforceData";
import { useUsVisaAiInsights } from "../../hooks/useUsVisaAiInsights";
import { getMonthDateRange } from "../../adapters/workforceDataAdapter";
import TablePagination from "@/components/common/tables/TablePagination";

const PAGE_SIZE = 31;

function formatSignedNumber(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  const num = Number(value);
  return num > 0 ? `+${num}` : String(num);
}

export default function AIStaffingRequirementsPage() {
  const {
    selectedMonth,
    setSelectedMonth,
    taskOrder,
    setTaskOrder,
    taskOrdersList,
    requirementsData,
    coverageData,
    coverageError,
    loading,
    error,
    refreshStaffing,
  } = useAiStaffingRequirementsData();

  const [currentPage, setCurrentPage] = useState(1);

  const monthRange = useMemo(() => getMonthDateRange(selectedMonth), [selectedMonth]);
  const isSingleTaskOrder = Boolean(taskOrder && taskOrder !== "all");
  const aiFilters = useMemo(
    () => ({
      period: "custom",
      sourceSystem: "US_VISA",
      taskOrder: isSingleTaskOrder ? taskOrder : "all",
      dateFrom: monthRange?.dateFrom || "",
      dateTo: monthRange?.dateTo || "",
    }),
    [isSingleTaskOrder, taskOrder, monthRange]
  );

  const {
    snapshot: aiSnapshot,
    hasPublishedSnapshot,
    insightData: aiInsightData,
    loading: aiLoading,
    generating: aiGenerating,
    jobState: aiJobState,
    error: aiError,
    generateInsights,
  } = useUsVisaAiInsights({
    reportType: "US_VISA_WFM_STAFFING",
    filters: aiFilters,
    enabled: Boolean(monthRange) && isSingleTaskOrder,
    supported: isSingleTaskOrder,
  });

  const coverageByDate = useMemo(() => {
    const map = new Map();
    const days = Array.isArray(coverageData?.days) ? coverageData.days : [];
    for (const day of days) {
      if (day?.date) {
        map.set(day.date, day);
      }
    }
    return map;
  }, [coverageData]);

  const totalRequirements = requirementsData.length;
  const totalPages = Math.max(1, Math.ceil(totalRequirements / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return requirementsData.slice(start, start + PAGE_SIZE);
  }, [requirementsData, safeCurrentPage]);

  const coverageSummary = coverageData?.summary || null;
  const latestRequiredHc = coverageSummary?.requiredHeadcount ?? null;
  const latestActualHc = coverageSummary?.actualHeadcount ?? null;
  const latestBuffer = coverageSummary?.buffer ?? null;

  const handleMonthChange = (e) => {
    const val = e.target.value;
    if (/^\d{4}-\d{2}$/.test(val)) {
      setSelectedMonth(`${val}-01`);
      setCurrentPage(1);
    }
  };

  const handleTaskOrderChange = (e) => {
    setTaskOrder(e.target.value);
    setCurrentPage(1);
  };

  return (
    <AIReportLayout
      title="Staffing Requirements (AI Report)"
      subtitle="Workforce Management • Read-Only Coverage Target • Hermes AI Capacity Optimization"
    >
      <div className="space-y-3 pb-6">
        <AiPageHeader
          title="Staffing Requirements (AI Report)"
          subtitle="Authorized read-only view of client-approved headcount requirements and daily coverage targets."
          category="Workforce Management"
          onRefresh={refreshStaffing}
          isLoading={loading}
        />

        <AiInsightCard
          title="Hermes Staffing & Policy Optimization"
          category="Workforce Management"
          supported={isSingleTaskOrder}
          unsupportedReason="Select a specific Task Order (e.g., TO4 or TO10) to view or generate Hermes AI Staffing Requirements insights. All Task Orders is not supported for scoped staffing coverage analysis."
          policyNotice="Staffing calendar targets determine baseline required HC for Occupancy calculations. Generation requires explicit authorized action."
          snapshot={aiSnapshot}
          hasPublishedSnapshot={hasPublishedSnapshot}
          insightData={aiInsightData}
          loading={aiLoading}
          generating={aiGenerating}
          jobState={aiJobState}
          error={aiError}
          onGenerate={generateInsights}
        />

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {!error && coverageError && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-amber-600" />
            <span>Daily coverage unavailable: {coverageError}</span>
          </div>
        )}

        {/* Filters Toolbar */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <CalendarDays size={15} className="text-[#082B60]" />
              <span>Target Month:</span>
            </div>
            <input
              type="month"
              value={selectedMonth.slice(0, 7)}
              onChange={handleMonthChange}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700">Task Order:</span>
            <select
              value={taskOrder}
              onChange={handleTaskOrderChange}
              aria-label="Filter by Task Order"
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-hidden"
            >
              <option value="all">All Task Orders</option>
              {taskOrdersList.map((to) => {
                const id = typeof to === "string" ? to : to.taskOrderId;
                const label = typeof to === "string"
                  ? to
                  : (to.name ? `${to.taskOrderId} — ${to.name}` : to.taskOrderId);
                return <option key={id} value={id}>{label}</option>;
              })}
            </select>
          </div>
        </div>

        {/* Requirements & Coverage Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Configured Targets
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-[#082B60]">
                <Layers size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-[#14233F]">
              {totalRequirements}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Daily requirement rows for {selectedMonth.slice(0, 7)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Actual HC / Buffer
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-[#14233F]">
              {taskOrder === "all"
                ? "—"
                : `${latestActualHc ?? "—"} / ${formatSignedNumber(latestBuffer)}`}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {taskOrder === "all"
                ? "Select a specific Task Order to view Actual HC & Buffer"
                : `Latest Required HC: ${latestRequiredHc ?? "—"}`}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Policy Governance
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
                <ClipboardList size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-purple-700">
              Read-Only
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Mutations protected from AI Report module
            </p>
          </div>
        </div>

        {/* Requirements Records Table */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="p-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#14233F]">
              Daily Required Headcount Targets
            </h3>
            <span className="text-[11px] font-bold text-slate-500">
              Target Month: {selectedMonth.slice(0, 7)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Task Order</th>
                  <th className="py-2.5 px-3">Target Date</th>
                  <th className="py-2.5 px-3">Required HC</th>
                  <th className="py-2.5 px-3">Actual HC</th>
                  <th className="py-2.5 px-3">Staffing Buffer</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Loading staffing requirements targets...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-rose-600 font-medium">
                      Unable to load staffing requirements. Please try refreshing.
                    </td>
                  </tr>
                ) : paginatedRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8">
                      <AiEmptyState
                        title="No Staffing Requirements Target Found"
                        message="There are no staffing targets configured for the selected month and task order."
                      />
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((item, idx) => {
                    const reqDate = item.requirementDate || "—";
                    const reqHc = item.requiredHeadcount;
                    const covDay = taskOrder !== "all" ? coverageByDate.get(reqDate) : null;
                    const actualHc = covDay?.actualHeadcount ?? null;
                    const buffer = covDay?.buffer ?? null;
                    const rowStatus = item.status || "—";
                    const isPublished = String(rowStatus).toUpperCase() === "PUBLISHED";

                    return (
                      <tr key={item.id ?? `${item.taskOrderId}-${reqDate}-${idx}`} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          {item.taskOrderId || "—"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {reqDate}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {reqHc ?? "—"}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-700">
                          {actualHc ?? "—"}
                        </td>
                        <td className="py-2.5 px-3 font-bold">
                          {buffer === null || buffer === undefined ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span className={Number(buffer) >= 0 ? "text-emerald-600" : "text-rose-600"}>
                              {formatSignedNumber(buffer)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isPublished
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}>
                            {rowStatus}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalRequirements > PAGE_SIZE && (
            <div className="p-2 border-t border-slate-100">
              <TablePagination
                currentPage={safeCurrentPage}
                totalPages={totalPages}
                pageSize={PAGE_SIZE}
                totalItems={totalRequirements}
                itemLabel="targets"
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </div>
      </div>
    </AIReportLayout>
  );
}
