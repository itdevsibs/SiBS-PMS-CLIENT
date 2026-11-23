import { useMemo } from "react";
import { Users, Search, CheckCircle2, AlertCircle, Shield } from "lucide-react";

import AIReportLayout from "../AIReportLayout";
import AiPageHeader from "../../components/common/AiPageHeader";
import AiInsightCard from "../../components/common/AiInsightCard";
import AiEmptyState from "../../components/common/AiEmptyState";
import { useAiEmployeeLedgerData } from "../../hooks/useAiWorkforceData";
import { useUsVisaAiInsights } from "../../hooks/useUsVisaAiInsights";
import TablePagination from "@/components/common/tables/TablePagination";

function extractTaskOrderCode(value) {
  const match = String(value || "").match(/\b(TO\d+)\b/i);
  return match ? match[1].toUpperCase() : "all";
}

export default function AIEmployeeLedgerPage() {
  const {
    ledgerData,
    pagination,
    setPagination,
    summary,
    loading,
    error,
    search,
    setSearch,
    account,
    setAccount,
    taskOrder,
    setTaskOrder,
    accountsList,
    taskOrdersList,
    refreshLedger,
  } = useAiEmployeeLedgerData();

  const isUsVisaAccount = account === "all" || String(account).trim().toLowerCase() === "us visa";
  const aiTaskOrder = useMemo(
    () => (taskOrder === "all" ? "all" : extractTaskOrderCode(taskOrder)),
    [taskOrder]
  );
  // Table pagination and text search intentionally do NOT affect the aggregate AI snapshot scope
  const aiFilters = useMemo(
    () => ({
      period: "weekly",
      sourceSystem: "US_VISA",
      taskOrder: aiTaskOrder,
    }),
    [aiTaskOrder]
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
    reportType: "US_VISA_WFM_LEDGER",
    filters: aiFilters,
    enabled: isUsVisaAccount,
    supported: isUsVisaAccount,
  });

  const totalCount = pagination.total ?? 0;
  const pageActiveCount = ledgerData.filter(
    (e) => String(e.status || "").trim().toLowerCase() === "active"
  ).length;
  const activeCount = summary?.activeCount ?? pageActiveCount;
  const otherStatusCount = summary?.inactiveCount ?? Math.max(0, ledgerData.length - pageActiveCount);
  const isPageScopedCounts = !summary;

  return (
    <AIReportLayout
      title="Employee Master Data Ledger (AI Report)"
      subtitle="Workforce Management • Read-Only Operational Roster • Hermes Policy Audit Ready"
    >
      <div className="space-y-3 pb-6">
        <AiPageHeader
          title="Employee Master Data Ledger (AI Report)"
          subtitle="Authorized read-only view of employee workforce records for policy audit and performance evaluation."
          category="Workforce Management"
          onRefresh={refreshLedger}
          isLoading={loading}
        />

        <AiInsightCard
          title="Hermes Workforce Data-Quality Audit"
          category="Workforce Management"
          supported={isUsVisaAccount}
          unsupportedReason="Hermes AI Employee Ledger insights are available only for the authorized US Visa roster scope."
          policyNotice="Aggregate roster hygiene audit only (zero employee PII). Table search and pagination do not alter the aggregate AI scope."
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

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Matching Records
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-[#082B60]">
                <Users size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-[#14233F]">
              {totalCount}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Authoritative US Visa ledger rows matching filters
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isPageScopedCounts ? "Active (This Page)" : "Active Employees"}
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-emerald-700">
              {activeCount}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {isPageScopedCounts
                ? `Out of ${ledgerData.length} rows on page ${pagination.page}`
                : "Across all matching records"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isPageScopedCounts ? "Other Statuses (This Page)" : "Inactive / Other"}
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <AlertCircle size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-amber-700">
              {otherStatusCount}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {isPageScopedCounts
                ? `Non-Active statuses on page ${pagination.page}`
                : "Across all matching records"}
            </p>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by SIBS ID, Name, Task Order, or Email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-hidden focus:border-[#082B60] transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              aria-label="Filter by Account"
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-medium text-slate-700 focus:outline-hidden"
            >
              <option value="all">All Accounts (US Visa Default)</option>
              {accountsList.map((acc) => (
                <option key={acc} value={acc}>{acc}</option>
              ))}
            </select>

            <select
              value={taskOrder}
              onChange={(e) => setTaskOrder(e.target.value)}
              aria-label="Filter by Task Order"
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-medium text-slate-700 focus:outline-hidden"
            >
              <option value="all">All Task Orders</option>
              {taskOrdersList.map((to) => (
                <option key={to} value={to}>{to}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3">SIBS ID</th>
                  <th className="py-2.5 px-3">Full Name</th>
                  <th className="py-2.5 px-3">Account</th>
                  <th className="py-2.5 px-3">Task Order</th>
                  <th className="py-2.5 px-3">Site</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Policy Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Loading employee master data records...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-rose-600 font-medium">
                      Unable to load employee ledger records. Please try refreshing.
                    </td>
                  </tr>
                ) : ledgerData.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8">
                      <AiEmptyState
                        title="No Employee Records Found"
                        message="No master data records match the current filter selection in the authorized database."
                      />
                    </td>
                  </tr>
                ) : (
                  ledgerData.map((emp, index) => {
                    const rawStatus = String(emp.status || "").trim();
                    const isEmpActive = rawStatus.toLowerCase() === "active";
                    const displayName = emp.agentName || emp.kronosName || "—";
                    const displaySibsId = emp.sibsId || emp.employee_id || "—";
                    const displayAccount = account !== "all" ? account : "US Visa";

                    return (
                      <tr key={emp.id ?? `${displaySibsId}-${index}`} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {displaySibsId}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          {displayName}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {displayAccount}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {emp.taskOrder || "—"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {emp.site || "—"}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isEmpActive
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}>
                            {rawStatus || "—"}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#082B60] bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                            <Shield size={10} className="text-[#ff5c28]" />
                            <span>Audit Active</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {pagination.total > 0 && (
            <div className="p-2 border-t border-slate-100">
              <TablePagination
                currentPage={pagination.page}
                totalPages={pagination.totalPages || Math.ceil(pagination.total / pagination.limit)}
                pageSize={pagination.limit}
                totalItems={pagination.total}
                onPageChange={(p) => setPagination((prev) => ({ ...prev, page: p }))}
              />
            </div>
          )}
        </div>
      </div>
    </AIReportLayout>
  );
}
