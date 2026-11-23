import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Database,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";

import OccupancyKpiDashboard from "@/components/modules/kpi/OccupancyKpiDashboard";
import SingleSelectDropdown from "@/components/common/filters/SingleSelectDropdown";
import DatePicker from "@/components/common/filters/DatePicker";

import AiInsightCard from "../common/AiInsightCard";
import useUsVisaWorkforceTab from "../../hooks/useUsVisaWorkforceTab";
import { PERIOD_OPTIONS } from "../../adapters/wowDataAdapter";
import { getFreshnessBadgeMeta } from "../../utils/executiveReportUtils";
import {
  buildWorkforceOverviewCards,
  buildStaffingCoverageSummary,
  buildRosterDataQualityItems,
  formatHeadcount,
  formatSignedHeadcount,
} from "../../utils/workforceTabUtils";

const PAGE_SIZE = 15;

export default function UsVisaAiWorkforceTab({ onOpenEvidenceTab = null }) {
  const navigate = useNavigate();
  const [coveragePage, setCoveragePage] = useState(0);

  const {
    filters,
    updateFilters,
    taskOrderOptions,
    isSingleTaskOrder,
    monthRange,
    isCustomIncomplete,
    occupancyData,
    staffingCoverage,
    staffingRequirements,
    loading,
    error,
    coverageError,
    staffingCompatibility,
    occupancyCompatibility,
    staffingAi,
    ledgerAi,
    occupancyAi,
    refreshAll,
  } = useUsVisaWorkforceTab();

  const extractSelectValue = (e, fallback = "") =>
    typeof e === "string" ? e : e?.target?.value ?? e?.value ?? fallback;

  const overviewCards = useMemo(
    () =>
      buildWorkforceOverviewCards({
        occupancyData,
        staffingCoverage,
        staffingSnapshot: staffingAi.snapshot,
        ledgerSnapshot: ledgerAi.snapshot,
        taskOrder: filters.taskOrder,
      }),
    [occupancyData, staffingCoverage, staffingAi.snapshot, ledgerAi.snapshot, filters.taskOrder]
  );

  const coverageModel = useMemo(
    () =>
      buildStaffingCoverageSummary({
        coverageData: staffingCoverage,
        requirementsData: staffingRequirements,
        staffingSnapshot: staffingAi.snapshot,
        taskOrder: filters.taskOrder,
      }),
    [staffingCoverage, staffingRequirements, staffingAi.snapshot, filters.taskOrder]
  );

  const rosterQualityItems = useMemo(
    () => buildRosterDataQualityItems(ledgerAi.snapshot),
    [ledgerAi.snapshot]
  );

  const ledgerFreshness = getFreshnessBadgeMeta(ledgerAi.snapshot?.freshness);
  const staffingFreshness = getFreshnessBadgeMeta(staffingAi.snapshot?.freshness);

  const totalDays = coverageModel.days.length;
  const totalPages = Math.max(1, Math.ceil(totalDays / PAGE_SIZE));
  const safePage = Math.min(coveragePage, totalPages - 1);
  const pagedDays = coverageModel.days.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const occFilters = occupancyData?.occupancy?.filters || {};
  const occWindowLabel =
    occFilters.dateFrom && occFilters.dateTo
      ? `${occFilters.dateFrom} to ${occFilters.dateTo}`
      : "Authoritative Reporting Period";

  return (
    <div className="space-y-4">
      {/* Section A — Workforce Scope */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users size={15} className="text-[#082B60]" />
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Workforce & Staffing Scope
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={refreshAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => navigate("/ai-report/occupancy-hc")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#082B60] hover:bg-slate-100 cursor-pointer"
            >
              <span>AI Occupancy & HC</span>
              <ArrowUpRight size={12} />
            </button>
            <button
              type="button"
              onClick={() => navigate("/ai-report/staffing-requirements")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#082B60] hover:bg-slate-100 cursor-pointer"
            >
              <span>AI Staffing Requirements</span>
              <ArrowUpRight size={12} />
            </button>
            <button
              type="button"
              onClick={() => navigate("/ai-report/employee-ledger")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#082B60] hover:bg-slate-100 cursor-pointer"
            >
              <span>AI Employee Ledger</span>
              <ArrowUpRight size={12} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
          <SingleSelectDropdown
            label="Task Order"
            value={filters.taskOrder}
            onChange={(e) => {
              setCoveragePage(0);
              updateFilters({ taskOrder: extractSelectValue(e, "all") });
            }}
            options={taskOrderOptions}
            placeholder="All Task Orders"
          />

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Staffing Month (WFM)
            </label>
            <input
              type="month"
              value={filters.staffingMonth}
              onChange={(e) => {
                setCoveragePage(0);
                updateFilters({ staffingMonth: e.target.value });
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#082B60]"
            />
          </div>

          <SingleSelectDropdown
            label="Occupancy Period (WoW)"
            value={filters.period}
            onChange={(e) => {
              const nextPeriod = extractSelectValue(e, "weekly");
              updateFilters(
                nextPeriod === "custom"
                  ? { period: nextPeriod, referenceDate: "" }
                  : { period: nextPeriod, dateFrom: "", dateTo: "" }
              );
            }}
            options={PERIOD_OPTIONS}
            placeholder="Select Period"
          />

          {filters.period === "custom" ? (
            <div className="grid grid-cols-2 gap-1.5">
              <DatePicker
                label="Date From"
                value={filters.dateFrom}
                onChange={(e) => updateFilters({ dateFrom: extractSelectValue(e, "") })}
              />
              <DatePicker
                label="Date To"
                value={filters.dateTo}
                onChange={(e) => updateFilters({ dateTo: extractSelectValue(e, "") })}
              />
            </div>
          ) : (
            <DatePicker
              label="Occupancy Reference Date"
              value={filters.referenceDate}
              onChange={(e) => updateFilters({ referenceDate: extractSelectValue(e, "") })}
            />
          )}
        </div>
      </div>

      {isCustomIncomplete && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-800">
          Select both Date From and Date To to query a custom Occupancy & Headcount reporting window.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-start gap-2"
        >
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Unable to load Workforce KPIs</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Section B — Workforce KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
        {overviewCards.map((card) => (
          <div
            key={card.key}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                {card.label}
              </span>
              <span
                className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                  card.status === "CALCULATED"
                    ? "bg-slate-100 text-slate-700 border-slate-200"
                    : card.status === "UNAVAILABLE"
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-slate-50 text-slate-500 border-slate-200"
                }`}
              >
                {card.status}
              </span>
            </div>
            <div className="text-lg font-extrabold text-slate-900 tabular-nums">
              {loading && card.value === "—" ? "…" : card.value}
            </div>
            <div className="flex items-center justify-between gap-1 flex-wrap">
              <span className="text-[10px] text-slate-500">{card.basis}</span>
              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border bg-slate-50 text-slate-500 border-slate-200">
                {card.target}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Section C — Staffing Coverage */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays size={16} className="text-[#082B60]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Staffing Coverage & Readiness
              </h3>
              <p className="text-[11px] text-slate-500">
                {isSingleTaskOrder && monthRange
                  ? `${filters.taskOrder} • ${monthRange.dateFrom} to ${monthRange.dateTo} • Roster-Based Coverage (Not Daily Attendance)`
                  : "Single Task Order required for WFM Staffing Coverage"}
              </p>
            </div>
          </div>

          {isSingleTaskOrder && (
            <div className="flex flex-wrap items-center gap-1.5">
              {coverageModel.anchorDate && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-200">
                  Snapshot As-Of: {coverageModel.anchorDate}
                </span>
              )}
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${staffingFreshness.classes}`}
              >
                Staffing Snapshot: {staffingFreshness.label}
              </span>
            </div>
          )}
        </div>

        {coverageModel.isAllTaskOrders ? (
          <div className="p-4 bg-amber-50/70 text-xs text-amber-900">
            <p className="font-semibold">All Task Orders Selected — Portfolio Staffing Aggregation Restricted</p>
            <p className="mt-1 text-amber-800">{coverageModel.limitationReason}</p>
          </div>
        ) : coverageError ? (
          <div className="p-4 text-xs text-rose-700 bg-rose-50">{coverageError}</div>
        ) : (
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Published Days</p>
                <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                  {formatHeadcount(coverageModel.summary?.publishedDays)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Draft Days</p>
                <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                  {formatHeadcount(coverageModel.summary?.draftDays)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Missing Days</p>
                <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                  {formatHeadcount(coverageModel.summary?.missingDays)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Days Below Req</p>
                <p className="font-bold text-rose-700 mt-0.5 tabular-nums">
                  {formatHeadcount(coverageModel.summary?.daysBelowRequired)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Days Meeting Req</p>
                <p className="font-bold text-emerald-700 mt-0.5 tabular-nums">
                  {formatHeadcount(coverageModel.summary?.daysMeetingRequired)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Latest Buffer</p>
                <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                  {formatSignedHeadcount(coverageModel.summary?.buffer)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              {pagedDays.length === 0 ? (
                <p className="text-xs text-slate-500 py-5 text-center">
                  No daily coverage rows available for {filters.taskOrder} in {filters.staffingMonth}.
                </p>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Requirement Status</th>
                      <th className="py-2 px-3 text-right">Actual HC</th>
                      <th className="py-2 px-3 text-right">Published Req HC</th>
                      <th className="py-2 px-3 text-right">Buffer</th>
                      <th className="py-2 px-3">Temporal Basis</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {pagedDays.map((day) => (
                      <tr key={day.date} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-semibold text-slate-900">{day.date}</td>
                        <td className="py-2 px-3">
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                              day.requirementStatus === "PUBLISHED"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : day.requirementStatus === "DRAFT"
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {day.requirementStatus}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">{formatHeadcount(day.actualHeadcount)}</td>
                        <td className="py-2 px-3 text-right">
                          {day.requirementStatus === "PUBLISHED"
                            ? formatHeadcount(day.requiredHeadcount)
                            : "—"}
                        </td>
                        <td className="py-2 px-3 text-right">{formatSignedHeadcount(day.buffer)}</td>
                        <td className="py-2 px-3 text-slate-600">{day.temporalLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {totalDays > PAGE_SIZE && (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>
                  Page {safePage + 1} of {totalPages} ({totalDays} days)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage === 0}
                    onClick={() => setCoveragePage((p) => Math.max(0, p - 1))}
                    className="p-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                    aria-label="Previous coverage page"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages - 1}
                    onClick={() => setCoveragePage((p) => Math.min(totalPages - 1, p + 1))}
                    className="p-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                    aria-label="Next coverage page"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section D — Occupancy & Headcount Visualization */}
      {!isCustomIncomplete && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Occupancy & Headcount Trends
              </h3>
              <p className="text-[11px] text-slate-500">
                Reporting Window: {occWindowLabel} • Activity-based Occupancy separated from Roster Headcount
              </p>
            </div>
            {occupancyData?.absenteeismUnavailable && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200">
                Absenteeism: UNAVAILABLE (Kronos)
              </span>
            )}
          </div>

          <OccupancyKpiDashboard
            data={occupancyData?.merged || occupancyData?.occupancy || {}}
            period={filters.period}
            showSummaryCards={false}
            isSubmodule={true}
            showFilters={false}
            isLoading={loading}
          />
        </div>
      )}

      {/* Section E — Roster Data Quality */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database size={16} className="text-[#082B60]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Roster Data Quality (As-Of-Date Aggregate)
              </h3>
              <p className="text-[11px] text-slate-500">
                {ledgerAi.snapshot
                  ? `Snapshot #${ledgerAi.snapshot.id} (v${ledgerAi.snapshot.version_number}) • As-Of: ${ledgerAi.snapshot.reportingWindow?.asOfDate || "latest"} • Aggregate-only (zero PII)`
                  : "No published US_VISA_WFM_LEDGER snapshot for this Task Order."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded border ${ledgerFreshness.classes}`}
            >
              <ShieldCheck size={12} />
              {ledgerFreshness.label}
            </span>
            {onOpenEvidenceTab && (
              <button
                type="button"
                onClick={onOpenEvidenceTab}
                className="text-[11px] font-semibold text-[#082B60] hover:underline cursor-pointer"
              >
                View Data Quality & Evidence
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
          {rosterQualityItems.map((item) => (
            <div key={item.key} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <p className="text-[10px] font-semibold uppercase text-slate-500 truncate" title={item.label}>
                {item.label}
              </p>
              <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                {formatHeadcount(item.value)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Section F — Hermes AI Workforce Insights (Separate Scopes, Zero Auto-Generation) */}
      <div className="space-y-3">
        <AiInsightCard
          title="Hermes Staffing Requirements Analysis"
          category="Workforce Staffing (US_VISA_WFM_STAFFING)"
          policyNotice={
            isSingleTaskOrder
              ? `Scope: ${filters.taskOrder} (${monthRange?.dateFrom || ""} to ${monthRange?.dateTo || ""}). ${staffingCompatibility.reason}`
              : "Select a single Task Order to inspect validated US_VISA_WFM_STAFFING insights."
          }
          supported={isSingleTaskOrder && Boolean(monthRange)}
          snapshot={staffingCompatibility.compatible ? staffingAi.snapshot : null}
          hasPublishedSnapshot={staffingCompatibility.compatible && staffingAi.hasPublishedSnapshot}
          insightData={staffingCompatibility.compatible ? staffingAi.insightData : null}
          loading={staffingAi.loading}
          generating={staffingAi.generating}
          jobState={staffingAi.jobState}
          error={staffingAi.error}
          onGenerate={staffingAi.generateInsights}
        />

        <AiInsightCard
          title="Hermes Employee Ledger Data-Quality Analysis"
          category="Roster Data Quality (US_VISA_WFM_LEDGER)"
          policyNotice={`As-Of-Date aggregate roster audit for Task Order: ${filters.taskOrder}. Zero employee PII is sent to Hermes.`}
          supported={true}
          snapshot={ledgerAi.snapshot}
          hasPublishedSnapshot={ledgerAi.hasPublishedSnapshot}
          insightData={ledgerAi.insightData}
          loading={ledgerAi.loading}
          generating={ledgerAi.generating}
          jobState={ledgerAi.jobState}
          error={ledgerAi.error}
          onGenerate={ledgerAi.generateInsights}
        />

        <AiInsightCard
          title="Hermes Occupancy & Headcount Analysis"
          category="Occupancy & HC (US_VISA_WOW_OCCUPANCY_HC)"
          policyNotice={`Reporting-period Occupancy & HC (${filters.period}). ${occupancyCompatibility.reason}`}
          supported={!isCustomIncomplete}
          snapshot={occupancyCompatibility.compatible ? occupancyAi.snapshot : null}
          hasPublishedSnapshot={occupancyCompatibility.compatible && occupancyAi.hasPublishedSnapshot}
          insightData={occupancyCompatibility.compatible ? occupancyAi.insightData : null}
          loading={occupancyAi.loading}
          generating={occupancyAi.generating}
          jobState={occupancyAi.jobState}
          error={occupancyAi.error}
          onGenerate={occupancyAi.generateInsights}
        />
      </div>
    </div>
  );
}
