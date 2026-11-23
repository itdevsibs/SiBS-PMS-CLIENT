import { useState, useMemo, useCallback } from "react";
import { AlertCircle, RefreshCw, ShieldCheck } from "lucide-react";

import AIReportLayout from "./AIReportLayout";
import AiInsightCard from "../components/common/AiInsightCard";
import AiEmptyState from "../components/common/AiEmptyState";
import ExecutiveKpiGrid from "../components/executive/ExecutiveKpiGrid";
import ExecutiveDomainHealthTable from "../components/executive/ExecutiveDomainHealthTable";
import DataQualityEvidenceSection from "../components/executive/DataQualityEvidenceSection";
import ChannelAnalysisTab from "../components/channels/ChannelAnalysisTab";
import UsVisaAiWorkforceTab from "../components/workforce/UsVisaAiWorkforceTab";
import useUsVisaExecutiveReport from "../hooks/useUsVisaExecutiveReport";

import SingleSelectDropdown from "@/components/common/filters/SingleSelectDropdown";
import MultiSelectDropdown from "@/components/common/filters/MultiSelectDropdown";
import DatePicker from "@/components/common/filters/DatePicker";
import {
  SOURCE_OPTIONS,
  PERIOD_OPTIONS,
  getCountryOptions,
} from "../adapters/wowDataAdapter";
import { getFreshnessBadgeMeta } from "../utils/executiveReportUtils";

const TABS = [
  { key: "executive", label: "Executive Summary", enabled: true },
  { key: "channels", label: "Task Order & Channel Analysis", enabled: true },
  { key: "workforce", label: "Workforce & Staffing", enabled: true },
  { key: "evidence", label: "Data Quality & Evidence", enabled: true },
];

export default function UsVisaAiReportingPage() {
  const [activeTab, setActiveTab] = useState("executive");
  const [historyReportType, setHistoryReportType] = useState("US_VISA_WOW_EXECUTIVE");
  const [historyOffset, setHistoryOffset] = useState(0);

  const [filters, setFilters] = useState({
    period: "weekly",
    sourceSystem: "US_VISA",
    taskOrder: "all",
    country: "all",
    referenceDate: "",
    dateFrom: "",
    dateTo: "",
  });

  const countryOptions = useMemo(
    () => getCountryOptions(filters.sourceSystem, filters.taskOrder),
    [filters.sourceSystem, filters.taskOrder]
  );

  const extractSelectValue = (e, fallback = "") =>
    typeof e === "string" ? e : e?.target?.value ?? e?.value ?? fallback;

  const {
    taskOrderOptions,
    execSnapshot,
    hasPublishedExecSnapshot,
    execInsightData,
    execLoading,
    execGenerating,
    execJobState,
    execError,
    generateExecInsights,
    chatSnapshot,
    chatWindowCheck,
    ledgerSnapshot,
    snapshotHistory,
    latestPublishedExecSnapshot,
    insightHistory,
    isPartialMultiSource,
    isCustomIncomplete,
    refreshAll,
  } = useUsVisaExecutiveReport({
    filters,
    historyReportType,
    historyLimit: 10,
    historyOffset,
  });

  const freshnessBadge = getFreshnessBadgeMeta(execSnapshot?.freshness);

  const handleFilterChange = useCallback((patch) => {
    setHistoryOffset(0);
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleHistoryTypeChange = useCallback((nextType) => {
    setHistoryOffset(0);
    setHistoryReportType(nextType);
  }, []);

  return (
    <AIReportLayout
      title="US Visa AI Reporting"
      subtitle="Consolidated Executive Summary • Verified Operational Data • Zero Hermes on GET"
    >
      <div className="space-y-4 pb-8">
        {/* Header */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">US Visa AI Reporting</h1>
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded border ${freshnessBadge.classes}`}
              >
                <ShieldCheck size={12} />
                Snapshot: {freshnessBadge.label}
              </span>
              {execInsightData?.hasInsight && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                  Hermes Contract v3 Validated
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Consolidated cross-channel performance from published US Visa AI snapshots. Read-only GET views never trigger Hermes inference.
            </p>
          </div>

          <button
            type="button"
            onClick={refreshAll}
            disabled={execLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <RefreshCw size={13} className={execLoading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>

        {/* 4-Tab Bar (Phase 8A: Executive Summary + Data Quality & Evidence active) */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                disabled={!tab.enabled}
                onClick={() => tab.enabled && setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  !tab.enabled
                    ? "bg-slate-50 text-slate-400 border border-slate-200 cursor-not-allowed"
                    : isActive
                      ? "bg-[#082B60] text-white shadow-2xs cursor-pointer"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 cursor-pointer"
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-200/70 text-slate-500">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Global Filter Bar (Executive Summary & Data Quality tabs) */}
        {(activeTab === "executive" || activeTab === "evidence") && (
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
            <SingleSelectDropdown
              label="Reporting Period"
              value={filters.period}
              onChange={(e) => {
                const nextPeriod = extractSelectValue(e, "weekly");
                handleFilterChange(
                  nextPeriod === "custom"
                    ? { period: nextPeriod, referenceDate: "" }
                    : { period: nextPeriod, dateFrom: "", dateTo: "" }
                );
              }}
              options={PERIOD_OPTIONS}
              placeholder="Select Period"
            />

            <SingleSelectDropdown
              label="Task Order"
              value={filters.taskOrder}
              onChange={(e) =>
                handleFilterChange({ taskOrder: extractSelectValue(e, "all"), country: "all" })
              }
              options={taskOrderOptions}
              placeholder="All Task Orders"
            />

            <MultiSelectDropdown
              label="Source (Calls & Chat only)"
              value={filters.sourceSystem}
              onChange={(val) => handleFilterChange({ sourceSystem: val })}
              options={SOURCE_OPTIONS}
              placeholder="All Sources"
            />

            <SingleSelectDropdown
              label="Country (Calls/Email/Chat/QA)"
              value={filters.country}
              onChange={(e) => handleFilterChange({ country: extractSelectValue(e, "all") })}
              options={countryOptions}
              placeholder="All Countries"
            />

            {filters.period === "custom" ? (
              <div className="grid grid-cols-2 gap-1.5">
                <DatePicker
                  label="Date From"
                  value={filters.dateFrom}
                  onChange={(e) => handleFilterChange({ dateFrom: extractSelectValue(e, "") })}
                />
                <DatePicker
                  label="Date To"
                  value={filters.dateTo}
                  onChange={(e) => handleFilterChange({ dateTo: extractSelectValue(e, "") })}
                />
              </div>
            ) : (
              <DatePicker
                label="Reference Date"
                value={filters.referenceDate}
                onChange={(e) => handleFilterChange({ referenceDate: extractSelectValue(e, "") })}
              />
            )}
          </div>
          </div>
        )}

        {/* Error & Partial-Filter Warnings (Executive Summary & Data Quality tabs) */}
        {(activeTab === "executive" || activeTab === "evidence") && execError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-start gap-2"
          >
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to retrieve Executive snapshot</p>
              <p className="mt-0.5">{execError.message || "Read-only API request failed."}</p>
            </div>
          </div>
        )}

        {(activeTab === "executive" || activeTab === "evidence") && isPartialMultiSource && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
            Partial multi-source selection ({filters.sourceSystem}) is unsupported for Chat snapshots. Select a single source or All Sources for full cross-channel alignment.
          </div>
        )}

        {(activeTab === "executive" || activeTab === "evidence") && isCustomIncomplete && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-800">
            Select both Date From and Date To to query a custom reporting window.
          </div>
        )}

        {/* Active Tab Content */}
        {activeTab === "executive" && (
          <div className="space-y-4">
            {!execLoading && !execError && !hasPublishedExecSnapshot ? (
              <div className="space-y-2">
                <AiEmptyState
                  title="No Published Executive Snapshot for Selected Filters"
                  description="No published US_VISA_WOW_EXECUTIVE snapshot exists for this reporting period and scope. Read-only views never auto-capture snapshots or invoke Hermes."
                />
                {latestPublishedExecSnapshot?.reportingWindow && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900">
                    <span>
                      Latest published snapshot in history: <strong>#{latestPublishedExecSnapshot.id}</strong> (
                      {latestPublishedExecSnapshot.reportingWindow.dateFrom} to{" "}
                      {latestPublishedExecSnapshot.reportingWindow.dateTo}
                      {latestPublishedExecSnapshot.reportingWindow.referenceDate
                        ? `, ref ${latestPublishedExecSnapshot.reportingWindow.referenceDate}`
                        : ""}
                      )
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const latest = latestPublishedExecSnapshot;
                        const win = latest.reportingWindow || {};
                        const nextPeriod = win.period || latest.reportingPeriod || "weekly";
                        handleFilterChange({
                          period: nextPeriod,
                          taskOrder: latest.taskOrder || filters.taskOrder || "all",
                          sourceSystem:
                            latest.sourceSystem === "ALL"
                              ? "US_VISA"
                              : latest.sourceSystem || "US_VISA",
                          country: latest.country || "all",
                          ...(nextPeriod === "custom"
                            ? {
                                dateFrom: win.dateFrom || "",
                                dateTo: win.dateTo || "",
                                referenceDate: "",
                              }
                            : {
                                referenceDate: win.referenceDate || win.dateTo || "",
                                dateFrom: "",
                                dateTo: "",
                              }),
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#082B60] text-white text-xs font-semibold hover:bg-[#082B60]/90 cursor-pointer shrink-0"
                    >
                      Load Latest Published Window
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <ExecutiveKpiGrid
                execSnapshot={execSnapshot}
                chatSnapshot={chatSnapshot}
                chatWindowCheck={chatWindowCheck}
                ledgerSnapshot={ledgerSnapshot}
                loading={execLoading}
              />
            )}

            <AiInsightCard
              title="Validated Hermes Executive Analysis"
              category="Executive Summary"
              policyNotice="Operational Call & Chat target configurations come from us_visa_kpi_targets. Official US Visa policy documents are not yet provided; unconfigured metrics retain NO_TARGET."
              supported={true}
              snapshot={execSnapshot}
              hasPublishedSnapshot={hasPublishedExecSnapshot}
              insightData={execInsightData}
              loading={execLoading}
              generating={execGenerating}
              jobState={execJobState}
              error={execError}
              onGenerate={generateExecInsights}
            />

            <ExecutiveDomainHealthTable
              execSnapshot={execSnapshot}
              chatSnapshot={chatSnapshot}
              chatWindowCheck={chatWindowCheck}
              ledgerSnapshot={ledgerSnapshot}
              filters={filters}
            />
          </div>
        )}

        {activeTab === "channels" && <ChannelAnalysisTab />}

        {activeTab === "workforce" && (
          <UsVisaAiWorkforceTab onOpenEvidenceTab={() => setActiveTab("evidence")} />
        )}

        {activeTab === "evidence" && (
          <DataQualityEvidenceSection
            execSnapshot={execSnapshot}
            execInsightData={execInsightData}
            chatSnapshot={chatSnapshot}
            chatWindowCheck={chatWindowCheck}
            ledgerSnapshot={ledgerSnapshot}
            snapshotHistory={snapshotHistory}
            insightHistory={insightHistory}
            historyReportType={historyReportType}
            onChangeHistoryReportType={handleHistoryTypeChange}
            onHistoryPageChange={setHistoryOffset}
          />
        )}
      </div>
    </AIReportLayout>
  );
}
