import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  PhoneCall,
  Mail,
  MessageSquare,
  ClipboardCheck,
  RefreshCw,
  Search,
} from "lucide-react";

import CallKpiDashboard from "@/components/modules/kpi/CallKpiDashboard";
import EmailKpiDashboard from "@/components/modules/kpi/EmailKpiDashboard";
import QualityAuditKpiDashboard from "@/components/modules/kpi/QualityAuditKpiDashboard";
import SingleSelectDropdown from "@/components/common/filters/SingleSelectDropdown";
import MultiSelectDropdown from "@/components/common/filters/MultiSelectDropdown";
import DatePicker from "@/components/common/filters/DatePicker";

import AiInsightCard from "../common/AiInsightCard";
import AiEmptyState from "../common/AiEmptyState";
import ChatChannelVisualization from "./ChatChannelVisualization";
import useUsVisaChannelAnalysis from "../../hooks/useUsVisaChannelAnalysis";
import { SOURCE_OPTIONS, PERIOD_OPTIONS } from "../../adapters/wowDataAdapter";
import {
  CHANNEL_CONFIG,
  buildChannelKpiCards,
  buildChannelBreakdownRows,
  formatCount,
  formatDurationSeconds,
  formatPct,
} from "../../utils/channelAnalysisUtils";

const CHANNEL_BUTTONS = [
  { key: "calls", label: "Calls", icon: PhoneCall },
  { key: "emails", label: "Emails", icon: Mail },
  { key: "chat", label: "Chat", icon: MessageSquare },
  { key: "qa", label: "Quality Assurance", icon: ClipboardCheck },
];

const STATUS_BADGE_STYLES = {
  CALCULATED: "bg-slate-100 text-slate-700 border-slate-200",
  NO_DATA: "bg-slate-50 text-slate-500 border-slate-200",
  UNAVAILABLE: "bg-amber-50 text-amber-800 border-amber-200",
  MEETS_OR_EXCEEDS_TARGET: "bg-emerald-50 text-emerald-700 border-emerald-200",
  BELOW_TARGET: "bg-rose-50 text-rose-700 border-rose-200",
  CONFIGURED_TARGET: "bg-sky-50 text-[#082B60] border-sky-200",
  NO_TARGET: "bg-slate-50 text-slate-500 border-slate-200",
};

const PAGE_SIZE = 10;

export default function ChannelAnalysisTab() {
  const navigate = useNavigate();
  const [breakdownSearch, setBreakdownSearch] = useState("");
  const [breakdownPage, setBreakdownPage] = useState(0);

  const {
    channel,
    setChannel,
    channelMeta,
    filters,
    updateFilters,
    normalizedSource,
    isCustomIncomplete,
    unsupportedEmailTo,
    liveData,
    loading,
    error,
    taskOrderOptions,
    countryOptions,
    skillOptions,
    compatibility,
    aiSnapshot,
    hasPublishedAiSnapshot,
    aiInsightData,
    aiLoading,
    aiGenerating,
    aiJobState,
    aiError,
    generateAiInsights,
    refreshChannel,
  } = useUsVisaChannelAnalysis();

  const extractSelectValue = (e, fallback = "") =>
    typeof e === "string" ? e : e?.target?.value ?? e?.value ?? fallback;

  const kpiCards = useMemo(
    () => buildChannelKpiCards({ channel, liveData, snapshot: aiSnapshot }),
    [channel, liveData, aiSnapshot]
  );

  const breakdownRows = useMemo(
    () => buildChannelBreakdownRows({ channel, liveData }),
    [channel, liveData]
  );

  const filteredBreakdownRows = useMemo(() => {
    const q = breakdownSearch.trim().toLowerCase();
    if (!q) return breakdownRows;
    return breakdownRows.filter((row) =>
      String(row.periodLabel || row.country || "")
        .toLowerCase()
        .includes(q)
    );
  }, [breakdownRows, breakdownSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredBreakdownRows.length / PAGE_SIZE));
  const safePage = Math.min(breakdownPage, totalPages - 1);
  const pagedRows = filteredBreakdownRows.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE
  );

  const handleChannelChange = (nextKey) => {
    setBreakdownSearch("");
    setBreakdownPage(0);
    setChannel(nextKey);
  };

  const handleFilterPatch = (patch) => {
    setBreakdownPage(0);
    updateFilters(patch);
  };

  const handleDrillDown = () => {
    const params = new URLSearchParams();
    if (filters.taskOrder && filters.taskOrder !== "all") params.set("taskOrder", filters.taskOrder);
    if (filters.country && filters.country !== "all") params.set("country", filters.country);
    if (channelMeta.supportsSourceSystem && normalizedSource.sourceSystem !== "ALL") {
      params.set("sourceSystem", normalizedSource.sourceSystem);
    }
    if (filters.period && channel !== "chat") params.set("period", filters.period);
    if (filters.period === "custom" && filters.dateFrom && filters.dateTo) {
      params.set("dateFrom", filters.dateFrom);
      params.set("dateTo", filters.dateTo);
    } else if (filters.referenceDate) {
      params.set(channel === "chat" ? "date" : "referenceDate", filters.referenceDate);
    }
    const qs = params.toString();
    navigate(qs ? `${channelMeta.drillDownPath}?${qs}` : channelMeta.drillDownPath);
  };

  return (
    <div className="space-y-4">
      {/* Section A — Scope Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Channel selector">
            {CHANNEL_BUTTONS.map((btn) => {
              const Icon = btn.icon;
              const active = channel === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleChannelChange(btn.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#082B60] text-white shadow-2xs"
                      : "bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Icon size={13} />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshChannel}
              disabled={loading || aiLoading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleDrillDown}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#082B60]/20 bg-[#082B60]/5 text-xs font-semibold text-[#082B60] hover:bg-[#082B60]/10 cursor-pointer"
            >
              <span>{channelMeta.drillDownLabel}</span>
              <ArrowUpRight size={13} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
          <SingleSelectDropdown
            label="Reporting Period"
            value={filters.period}
            onChange={(e) => {
              const nextPeriod = extractSelectValue(e, "weekly");
              handleFilterPatch(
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
              handleFilterPatch({
                taskOrder: extractSelectValue(e, "all"),
                country: "all",
                skill: "all",
              })
            }
            options={taskOrderOptions}
            placeholder="All Task Orders"
          />

          {channelMeta.supportsSourceSystem && (
            <MultiSelectDropdown
              label="Source System"
              value={filters.sourceSystem}
              onChange={(val) => handleFilterPatch({ sourceSystem: val, skill: "all" })}
              options={SOURCE_OPTIONS}
              placeholder="All Sources"
            />
          )}

          {channelMeta.supportsCountry && (
            <SingleSelectDropdown
              label="Country"
              value={filters.country}
              onChange={(e) =>
                handleFilterPatch({ country: extractSelectValue(e, "all"), skill: "all" })
              }
              options={countryOptions}
              placeholder="All Countries"
            />
          )}

          {channelMeta.supportsSkill && (
            <SingleSelectDropdown
              label="Skill"
              value={filters.skill}
              onChange={(e) => handleFilterPatch({ skill: extractSelectValue(e, "all") })}
              options={skillOptions}
              placeholder="All Skills"
            />
          )}

          {filters.period === "custom" ? (
            <div className="grid grid-cols-2 gap-1.5">
              <DatePicker
                label="Date From"
                value={filters.dateFrom}
                onChange={(e) => handleFilterPatch({ dateFrom: extractSelectValue(e, "") })}
              />
              <DatePicker
                label="Date To"
                value={filters.dateTo}
                onChange={(e) => handleFilterPatch({ dateTo: extractSelectValue(e, "") })}
              />
            </div>
          ) : (
            <DatePicker
              label="Reference Date"
              value={filters.referenceDate}
              onChange={(e) => handleFilterPatch({ referenceDate: extractSelectValue(e, "") })}
            />
          )}
        </div>
      </div>

      {/* Scope / Error / Validation Alerts */}
      {isCustomIncomplete && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-800">
          Select both Date From and Date To to query a custom reporting window.
        </div>
      )}

      {normalizedSource.isPartialMultiSource && channelMeta.supportsSourceSystem && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          Partial multi-source selection ({normalizedSource.sourceSystem}) is unsupported for AI snapshots. Live operational charts remain available where supported; select a single source or All Sources for AI snapshot alignment.
        </div>
      )}

      {unsupportedEmailTo && (
        <AiEmptyState
          title={`Unsupported Task Order for Emails (${filters.taskOrder})`}
          description="Email KPI datasets only cover TO4, TO10, TO12, TO14, and TO16. Select one of these Task Orders or All Task Orders."
        />
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-start gap-2"
        >
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Unable to retrieve {channelMeta.label} KPIs</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Section B — Selected Channel KPI Overview */}
      {!unsupportedEmailTo && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {kpiCards.map((card) => (
            <div
              key={card.key}
              className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-col justify-between gap-1.5"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 truncate">
                  {card.label}
                </span>
                <span
                  className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                    STATUS_BADGE_STYLES[card.status] || STATUS_BADGE_STYLES.NO_DATA
                  }`}
                >
                  {card.status}
                </span>
              </div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                {loading && !liveData ? "…" : card.value}
              </div>
              <div className="flex items-center justify-between gap-1 flex-wrap">
                <span
                  className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border ${
                    STATUS_BADGE_STYLES[card.target?.status] || STATUS_BADGE_STYLES.NO_TARGET
                  }`}
                >
                  {card.target?.label || "NO_TARGET"}
                </span>
                {card.target?.provenance && (
                  <span className="text-[9px] text-slate-400 truncate" title={card.target.provenance}>
                    {card.target.provenance}
                  </span>
                )}
              </div>
              {card.hint && (
                <p className="text-[10px] text-amber-700 leading-tight" title={card.hint}>
                  {card.hint}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Section C — Performance Visualization */}
      {!unsupportedEmailTo && !isCustomIncomplete && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
          {channel === "calls" && (
            <CallKpiDashboard
              data={liveData || {}}
              period={filters.period}
              showSummaryCards={false}
              isSubmodule={true}
              showFilters={false}
              isLoading={loading}
            />
          )}
          {channel === "emails" && (
            <EmailKpiDashboard
              data={liveData || {}}
              period={filters.period}
              showSummaryCards={false}
              isSubmodule={true}
              showFilters={false}
              isLoading={loading}
            />
          )}
          {channel === "qa" && (
            <QualityAuditKpiDashboard
              data={liveData || {}}
              period={filters.period}
              showSummaryCards={false}
              isSubmodule={true}
              showFilters={false}
              isLoading={loading}
            />
          )}
          {channel === "chat" && (
            <ChatChannelVisualization
              rows={liveData?.rows || []}
              resolvedDate={liveData?.resolvedDate}
              loading={loading}
            />
          )}
        </div>
      )}

      {/* Section D — Operational Breakdown */}
      {!unsupportedEmailTo && !isCustomIncomplete && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {channelMeta.label} Operational Breakdown
              </h3>
              <p className="text-[11px] text-slate-500">
                Authoritative {channelMeta.label.toLowerCase()} series/region records for the selected scope.
              </p>
            </div>
            <div className="relative w-full sm:w-56">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={breakdownSearch}
                onChange={(e) => {
                  setBreakdownSearch(e.target.value);
                  setBreakdownPage(0);
                }}
                placeholder="Filter breakdown..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#082B60]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            {pagedRows.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No breakdown records available for the active filter scope.
              </p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    {channel === "calls" && (
                      <>
                        <th className="py-2 px-4">Period</th>
                        <th className="py-2 px-3 text-right">Offered</th>
                        <th className="py-2 px-3 text-right">Answered</th>
                        <th className="py-2 px-3 text-right">Abandoned</th>
                        <th className="py-2 px-3 text-right">Answer %</th>
                        <th className="py-2 px-3 text-right">SL %</th>
                        <th className="py-2 px-3 text-right">AHT</th>
                        <th className="py-2 px-4 text-right">ASA</th>
                      </>
                    )}
                    {channel === "emails" && (
                      <>
                        <th className="py-2 px-4">Period</th>
                        <th className="py-2 px-3 text-right">Volume</th>
                        <th className="py-2 px-3 text-right">Handled</th>
                        <th className="py-2 px-3 text-right">Resolved in SLA</th>
                        <th className="py-2 px-3 text-right">Resolution %</th>
                        <th className="py-2 px-4 text-right">Email SL % (2-bd)</th>
                      </>
                    )}
                    {channel === "chat" && (
                      <>
                        <th className="py-2 px-4">Country</th>
                        <th className="py-2 px-3 text-right">Received</th>
                        <th className="py-2 px-3 text-right">Answered</th>
                        <th className="py-2 px-3 text-right">No Response</th>
                        <th className="py-2 px-3 text-right">Abandoned</th>
                        <th className="py-2 px-3 text-right">Chat SL %</th>
                        <th className="py-2 px-4 text-right">Eligible AHT</th>
                      </>
                    )}
                    {channel === "qa" && (
                      <>
                        <th className="py-2 px-4">Period</th>
                        <th className="py-2 px-3 text-right">QA Transactions</th>
                        <th className="py-2 px-3 text-right">Avg QA Score</th>
                        <th className="py-2 px-3 text-right">Call Audits</th>
                        <th className="py-2 px-3 text-right">Case Audits</th>
                        <th className="py-2 px-4 text-right">Audited Agents</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {pagedRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      {channel === "calls" && (
                        <>
                          <td className="py-2 px-4 font-semibold text-slate-900">{row.periodLabel}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.callsOffered)}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.callsAnswered)}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.callsAbandoned)}</td>
                          <td className="py-2 px-3 text-right">{formatPct(row.answerRatePct)}</td>
                          <td className="py-2 px-3 text-right">{formatPct(row.serviceLevelPct)}</td>
                          <td className="py-2 px-3 text-right">{formatDurationSeconds(row.ahtSeconds)}</td>
                          <td className="py-2 px-4 text-right">{formatDurationSeconds(row.asaSeconds)}</td>
                        </>
                      )}
                      {channel === "emails" && (
                        <>
                          <td className="py-2 px-4 font-semibold text-slate-900">{row.periodLabel}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.emailVolume)}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.emailsHandled)}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.resolvedWithinSla)}</td>
                          <td className="py-2 px-3 text-right">{formatPct(row.emailResolutionRatePct)}</td>
                          <td className="py-2 px-4 text-right">{formatPct(row.emailServiceLevelPct)}</td>
                        </>
                      )}
                      {channel === "chat" && (
                        <>
                          <td className="py-2 px-4 font-semibold text-slate-900">{row.country}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.chatsReceived)}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.chatsAnswered)}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.noResponse)}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.chatsAbandoned)}</td>
                          <td className="py-2 px-3 text-right">{formatPct(row.slaPct)}</td>
                          <td className="py-2 px-4 text-right">
                            {row.ahtStatus === "CALCULATED"
                              ? formatDurationSeconds(row.ahtSeconds)
                              : row.ahtStatus}
                          </td>
                        </>
                      )}
                      {channel === "qa" && (
                        <>
                          <td className="py-2 px-4 font-semibold text-slate-900">{row.periodLabel}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.qaTransactions)}</td>
                          <td className="py-2 px-3 text-right">{formatPct(row.qaScorePct)}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.callAudits)}</td>
                          <td className="py-2 px-3 text-right">{formatCount(row.caseAudits)}</td>
                          <td className="py-2 px-4 text-right">{formatCount(row.auditedAgents)}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {filteredBreakdownRows.length > PAGE_SIZE && (
            <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>
                Page {safePage + 1} of {totalPages} ({filteredBreakdownRows.length} rows)
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setBreakdownPage((p) => Math.max(0, p - 1))}
                  className="p-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                  aria-label="Previous breakdown page"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setBreakdownPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="p-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                  aria-label="Next breakdown page"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section E — Hermes AI Analysis */}
      {compatibility.status !== "ALIGNED" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 flex items-center justify-between gap-2">
          <span>
            <strong>{compatibility.status}:</strong> {compatibility.reason}
          </span>
        </div>
      )}

      <AiInsightCard
        title={`Validated Hermes ${channelMeta.label} Analysis`}
        category={CHANNEL_CONFIG[channel]?.label || "Channel Analysis"}
        policyNotice={channelMeta.policyNotice}
        supported={!normalizedSource.isPartialMultiSource && !unsupportedEmailTo && !isCustomIncomplete}
        snapshot={compatibility.status === "WINDOW_MISMATCH" ? null : aiSnapshot}
        hasPublishedSnapshot={compatibility.status === "WINDOW_MISMATCH" ? false : hasPublishedAiSnapshot}
        insightData={compatibility.status === "WINDOW_MISMATCH" ? null : aiInsightData}
        loading={aiLoading}
        generating={aiGenerating}
        jobState={aiJobState}
        error={aiError}
        onGenerate={generateAiInsights}
      />
    </div>
  );
}
