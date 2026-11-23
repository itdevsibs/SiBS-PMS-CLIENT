import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lightbulb,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

function formatTimestamp(val) {
  if (!val) return "Not yet generated";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function resolveSeverityTone(severity) {
  switch (String(severity || "INFO").toUpperCase()) {
    case "CRITICAL":
      return {
        border: "border-rose-200 bg-rose-50/40",
        badge: "bg-rose-100 text-rose-800 border-rose-200",
        label: "CRITICAL",
      };
    case "WARNING":
      return {
        border: "border-amber-200 bg-amber-50/40",
        badge: "bg-amber-100 text-amber-800 border-amber-200",
        label: "WARNING",
      };
    default:
      return {
        border: "border-slate-200 bg-slate-50/50",
        badge: "bg-sky-100 text-[#082B60] border-sky-200",
        label: "INFO",
      };
  }
}

function formatIsoDateLabel(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const d = new Date(`${isoDate.trim()}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatReportingWindowRange(reportingWindow) {
  const from = reportingWindow?.dateFrom;
  const to = reportingWindow?.dateTo;
  if (!from || !to) return null;

  const fromMatch = String(from).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const toMatch = String(to).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!fromMatch || !toMatch) {
    return `${from} – ${to}`;
  }

  const fromDate = new Date(`${fromMatch[0]}T00:00:00Z`);
  const toDate = new Date(`${toMatch[0]}T00:00:00Z`);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    return null;
  }

  const sameYear = fromMatch[1] === toMatch[1];
  const sameMonth = sameYear && fromMatch[2] === toMatch[2];
  const fromLabel = fromDate.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });

  if (sameMonth) {
    const toDay = toDate.toLocaleDateString("en-US", { day: "numeric", timeZone: "UTC" });
    return `${fromLabel}–${toDay}, ${toMatch[1]}`;
  }

  const toLabel = toDate.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${fromLabel}–${toLabel}`;
}

function formatTargetOperatorSymbol(op) {
  switch (String(op || "").toUpperCase()) {
    case "LTE":
      return "≤";
    case "GTE":
      return "≥";
    case "EQ":
      return "=";
    default:
      return "≥";
  }
}

function formatTargetStatusBadge(status) {
  switch (String(status || "").toUpperCase()) {
    case "BELOW_TARGET":
      return {
        label: "Below Target",
        className: "bg-rose-50 text-rose-700 border-rose-200",
      };
    case "MEETS_OR_EXCEEDS_TARGET":
      return {
        label: "Meets Target",
        className: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    default:
      return null;
  }
}

function formatCategoryLabel(cat) {
  return String(cat || "OPERATIONAL_PERFORMANCE")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function deduplicateInsightNotices(insight) {
  if (!insight || typeof insight !== "object") {
    return {
      dataQualityWarnings: [],
      overallLimitations: [],
      findingLimitationsByIndex: [],
    };
  }

  const normalizeKey = (text) =>
    String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const isPriorPeriodNotice = (norm) =>
    /\b(prior period|historical period|period over period|single period|single verified period|assert a trend|compar(?:e|ison)s? (?:are )?unsupported)\b/.test(
      norm
    );

  const isNoDataNotice = (norm) =>
    /\b(no verified data|has no data|missing data|data availability limitation)\b/.test(norm);

  const extractMetricSubject = (norm) => {
    const m = norm.match(
      /\b(call average handle time|call service level|calls offered|calls answered|calls abandoned|chat average handle time|chat service level|email service level|qa score|occupancy|absenteeism)\b/
    );
    return m ? m[1] : null;
  };

  const seenExact = new Set();
  let hasPriorPeriodNotice = false;
  const noDataSubjects = new Set();

  const findings = Array.isArray(insight.findings) ? insight.findings : [];
  const findingExplainedNoDataSubjects = new Set();
  for (const f of findings) {
    const evList = Array.isArray(f?.resolved_evidence) ? f.resolved_evidence : [];
    const hasMissing = evList.some(
      (ev) => ev?.metricStatus === "NO_DATA" || ev?.metricStatus === "UNAVAILABLE"
    );
    if (hasMissing) {
      for (const ev of evList) {
        if (ev?.metricStatus === "NO_DATA" || ev?.metricStatus === "UNAVAILABLE") {
          const subj = extractMetricSubject(normalizeKey(ev.metricLabel));
          if (subj) findingExplainedNoDataSubjects.add(subj);
        }
      }
      const obsSubj = extractMetricSubject(normalizeKey(f.observation));
      if (obsSubj) findingExplainedNoDataSubjects.add(obsSubj);
    }
  }

  const rawWarnings = Array.isArray(insight.dataQualityWarnings) ? insight.dataQualityWarnings : [];
  const rawOverall = Array.isArray(insight.overallLimitations) ? insight.overallLimitations : [];
  const overallHasPriorPeriod = rawOverall.some((item) => isPriorPeriodNotice(normalizeKey(item)));

  const dataQualityWarnings = [];
  for (const w of rawWarnings) {
    const text = String(w || "").trim();
    const norm = normalizeKey(text);
    if (!norm || seenExact.has(norm)) continue;
    if (overallHasPriorPeriod && isPriorPeriodNotice(norm) && !isNoDataNotice(norm)) {
      continue;
    }
    if (isNoDataNotice(norm)) {
      const subj = extractMetricSubject(norm);
      if (subj && findingExplainedNoDataSubjects.has(subj)) {
        noDataSubjects.add(subj);
        continue;
      }
      if (subj) noDataSubjects.add(subj);
    }
    seenExact.add(norm);
    if (isPriorPeriodNotice(norm)) hasPriorPeriodNotice = true;
    dataQualityWarnings.push(text);
  }

  const overallLimitations = [];
  for (const lim of rawOverall) {
    const text = String(lim || "").trim();
    const norm = normalizeKey(text);
    if (!norm || seenExact.has(norm)) continue;
    if (isPriorPeriodNotice(norm)) {
      if (hasPriorPeriodNotice) continue;
      hasPriorPeriodNotice = true;
    }
    if (isNoDataNotice(norm)) {
      const subj = extractMetricSubject(norm);
      if (
        (subj && (noDataSubjects.has(subj) || findingExplainedNoDataSubjects.has(subj))) ||
        (!subj && (noDataSubjects.size > 0 || findingExplainedNoDataSubjects.size > 0))
      ) {
        continue;
      }
    }
    seenExact.add(norm);
    overallLimitations.push(text);
  }

  const findingLimitationsByIndex = findings.map((finding) => {
    const limits = Array.isArray(finding?.limitations) ? finding.limitations : [];
    const evList = Array.isArray(finding?.resolved_evidence) ? finding.resolved_evidence : [];
    const findingHasNoData = evList.some(
      (ev) => ev?.metricStatus === "NO_DATA" || ev?.metricStatus === "UNAVAILABLE"
    );
    const kept = [];
    for (const item of limits) {
      const text = String(item || "").trim();
      const norm = normalizeKey(text);
      if (!norm || seenExact.has(norm)) continue;

      const isGenericPriorOnly =
        isPriorPeriodNotice(norm) &&
        hasPriorPeriodNotice &&
        !/\b(lower is better|higher is better|direction|polarity)\b/.test(norm);
      if (isGenericPriorOnly) continue;

      const isGenericNoDataOnly =
        (isNoDataNotice(norm) || (findingHasNoData && /\b(data absence|not indicate|cannot be interpreted)\b/.test(norm))) &&
        (noDataSubjects.size > 0 || findingExplainedNoDataSubjects.size > 0) &&
        !/\b(lower is better|higher is better|direction|polarity|feed|mapping)\b/.test(norm);
      if (isGenericNoDataOnly) continue;

      seenExact.add(norm);
      kept.push(text);
    }
    return kept;
  });

  return {
    dataQualityWarnings,
    overallLimitations,
    findingLimitationsByIndex,
  };
}

export function condenseToSentences(text, maxSentences = 2) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const parts = raw
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length <= maxSentences) return raw;
  return parts.slice(0, maxSentences).join(" ");
}

const CALL_VOLUME_SPECS = [
  { metricCode: "CALLS_OFFERED", shortLabel: "Offered" },
  { metricCode: "CALLS_ANSWERED", shortLabel: "Answered" },
  { metricCode: "CALLS_ABANDONED", shortLabel: "Abandoned" },
];

export function extractVerifiedCallsVolumeMetrics(snapshot, insight = null) {
  const metrics = Array.isArray(snapshot?.metricResults) ? snapshot.metricResults : [];
  if (metrics.length === 0) return { showSection: false, items: [], unavailable: false };

  const isCallsSnapshot =
    snapshot?.report_type === "US_VISA_WOW_CALLS" ||
    snapshot?.report_type === "US_VISA_OPS_CALLS" ||
    metrics.some((m) => CALL_VOLUME_SPECS.some((s) => s.metricCode === m.metric_code));

  if (!isCallsSnapshot) {
    return { showSection: false, items: [], unavailable: false };
  }

  const byCode = new Map();
  for (const m of metrics) {
    if (m?.metric_code && !byCode.has(m.metric_code)) {
      byCode.set(m.metric_code, m);
    }
  }

  const items = [];
  for (const spec of CALL_VOLUME_SPECS) {
    const row = byCode.get(spec.metricCode);
    if (!row || row.metric_status !== "CALCULATED") continue;
    const num = row.raw_value !== null && row.raw_value !== undefined ? Number(row.raw_value) : null;
    if (num === null || !Number.isFinite(num)) continue;
    items.push({
      metricCode: spec.metricCode,
      shortLabel: spec.shortLabel,
      metricLabel: row.metric_label || spec.shortLabel,
      formattedValue: num.toLocaleString("en-US"),
    });
  }

  // Avoid duplicating identical metric chips when Hermes already cited all available volume metrics
  const citedCodes = new Set();
  const findings = Array.isArray(insight?.findings) ? insight.findings : [];
  for (const f of findings) {
    const evList = Array.isArray(f?.resolved_evidence) ? f.resolved_evidence : [];
    for (const ev of evList) {
      if (ev?.metricCode) citedCodes.add(ev.metricCode);
    }
  }

  const allAlreadyCited =
    items.length > 0 && items.every((item) => citedCodes.has(item.metricCode));

  if (allAlreadyCited) {
    return { showSection: false, items: [], unavailable: false };
  }

  return {
    showSection: true,
    items,
    unavailable: items.length === 0,
  };
}

/**
 * Collapsible Contract v3 AI Insight Card for US Visa AI Reports.
 * Renders only backend-persisted, validated insights and authoritative resolved_evidence.
 */
export default function AiInsightCard({
  title = "Hermes AI Insights",
  category = "Analysis",
  policyNotice = "",
  supported = true,
  unsupportedReason = "Hermes AI insights are not yet enabled for this report type.",
  snapshot = null,
  hasPublishedSnapshot = false,
  insightData = null,
  loading = false,
  generating = false,
  jobState = null,
  error = null,
  onGenerate = null,
  className = "",
}) {
  const insight = insightData?.insight || null;
  const latestAttempt = insightData?.latestAttempt || null;
  const unavailableCode = insightData?.unavailableCode || null;
  const unavailableReason = insightData?.unavailableReason || null;
  const activeJob = insightData?.activeJob || null;

  const isForbidden =
    unavailableCode === "FORBIDDEN_SNAPSHOT_SCOPE" ||
    unavailableCode === "FORBIDDEN_TASK_ORDER_SCOPE" ||
    unavailableCode === "FORBIDDEN_INSIGHT_SCOPE";

  const isHermesDisabled = error?.code === "HERMES_DISABLED";
  const isBusy =
    generating ||
    Boolean(jobState && ["TRIGGERING", "QUEUED", "RUNNING", "RETRY_PENDING"].includes(jobState.status)) ||
    Boolean(activeJob && ["QUEUED", "RUNNING", "RETRY_PENDING"].includes(activeJob.status));

  const canTriggerGenerate =
    supported &&
    typeof onGenerate === "function" &&
    !isForbidden &&
    !isBusy &&
    unavailableCode !== "ALL_METRICS_NO_DATA" &&
    unavailableCode !== "INSUFFICIENT_EVIDENCE";

  const [userExpanded, setUserExpanded] = useState(null);
  const [showFullAnalysis, setShowFullAnalysis] = useState(false);
  const expanded =
    userExpanded !== null
      ? userExpanded
      : Boolean(insight || latestAttempt || error || jobState);

  const reportingWindowRange = formatReportingWindowRange(snapshot?.reportingWindow);
  const referenceDateLabel = formatIsoDateLabel(snapshot?.reportingWindow?.referenceDate);
  const deduplicatedNotices = deduplicateInsightNotices(insight);
  const compactExecutiveSummary = condenseToSentences(insight?.executiveSummary, 2);
  const verifiedCallsVolume = extractVerifiedCallsVolumeMetrics(snapshot, insight);

  return (
    <div className={`rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs ${className}`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
        <button
          type="button"
          onClick={() => setUserExpanded((prev) => !(prev ?? expanded))}
          className="flex items-start sm:items-center gap-2.5 text-left cursor-pointer group min-w-0"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#082B60] text-white shrink-0 mt-0.5 sm:mt-0">
            <Sparkles size={14} className="text-[#ff5c28]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-[#082B60]">
                {title}
              </h4>
              {insight && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                  <ShieldCheck size={10} />
                  Validated v{insight.versionNumber || 1}
                </span>
              )}
              {!supported && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold">
                  Not Yet Enabled
                </span>
              )}
              {expanded ? (
                <ChevronUp size={14} className="text-slate-400 group-hover:text-[#082B60]" />
              ) : (
                <ChevronDown size={14} className="text-slate-400 group-hover:text-[#082B60]" />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-500 font-medium mt-0.5">
              <span>{category}</span>
              {snapshot?.id && (
                <span>• Snapshot #{snapshot.id} (v{snapshot.version_number || 1})</span>
              )}
              {snapshot?.id && (
                <span>
                  • Reporting Window:{" "}
                  <strong className="font-semibold text-slate-600">
                    {reportingWindowRange || "Verified boundaries unavailable"}
                  </strong>
                </span>
              )}
              {referenceDateLabel && (
                <span>• Reference Date: {referenceDateLabel}</span>
              )}
              {insight?.generatedAt && (
                <span>• Generated {formatTimestamp(insight.generatedAt)}</span>
              )}
            </div>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {policyNotice && (
            <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-600 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200">
              <BookOpen size={12} className="text-[#082B60] shrink-0" />
              <span className="truncate max-w-xs">{policyNotice}</span>
            </div>
          )}

          {supported && typeof onGenerate === "function" && !isForbidden && (
            <button
              type="button"
              disabled={!canTriggerGenerate}
              onClick={() => onGenerate({ force: Boolean(insight) })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#ff5c28] hover:bg-[#e84f1d] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-2xs"
            >
              <RefreshCw size={12} className={isBusy ? "animate-spin" : ""} />
              <span>
                {isBusy
                  ? "Processing..."
                  : insight
                    ? "Regenerate AI Insight"
                    : "Generate AI Insight"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Body */}
      {expanded && (
        <div className="mt-3 space-y-3">
          {/* Unsupported Report Type */}
          {!supported && (
            <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <AlertCircle size={15} className="text-slate-400 mt-0.5 shrink-0" />
              <span>{unsupportedReason}</span>
            </div>
          )}

          {/* Loading */}
          {supported && loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
              <RefreshCw size={14} className="animate-spin text-[#082B60]" />
              <span>Checking published snapshot and stored AI insights...</span>
            </div>
          )}

          {/* Active Job Progress */}
          {supported && jobState && (
            <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50/70 p-2.5 text-xs text-[#082B60]">
              <Clock size={14} className="shrink-0 animate-pulse" />
              <span className="font-medium">{jobState.message}</span>
            </div>
          )}

          {/* Forbidden Scope */}
          {supported && !loading && isForbidden && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <ShieldAlert size={15} className="shrink-0 mt-0.5" />
              <span>{unavailableReason || "Access denied for the selected reporting scope."}</span>
            </div>
          )}

          {/* Error Banner (Hermes disabled, timeout, or terminal failure — never shown while active job is processing) */}
          {supported && !loading && !isBusy && error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  {isHermesDisabled ? "Hermes AI Dispatch Disabled" : "AI Insight Unavailable"}
                </div>
                <div className="mt-0.5">{error.message}</div>
              </div>
            </div>
          )}

          {/* Latest Attempt Rejected Warning (shown even when previous validated insight is preserved) */}
          {supported && !loading && !isBusy && latestAttempt?.validationStatus === "REJECTED" && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <ShieldAlert size={15} className="shrink-0 mt-0.5 text-amber-700" />
              <div>
                <div className="font-bold">
                  {insight
                    ? "Latest Regeneration Attempt Rejected by Contract v3 Validator (Previous Validated Insight Preserved)"
                    : "Latest Hermes Output Rejected by Contract v3 Validator"}
                </div>
                {latestAttempt.errorSummary && (
                  <div className="mt-0.5 text-amber-800">{latestAttempt.errorSummary}</div>
                )}
              </div>
            </div>
          )}

          {/* Empty / No Snapshot or No Insight Yet */}
          {supported && !loading && !insight && !isForbidden && !error && !isBusy && (
            <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600">
              <AlertCircle size={15} className="text-[#082B60] shrink-0 mt-0.5" />
              <span>
                {!hasPublishedSnapshot
                  ? "No published snapshot exists for the current filters. Click \"Generate AI Insight\" to capture an authoritative snapshot and generate insights."
                  : unavailableCode === "ALL_METRICS_NO_DATA" || unavailableCode === "INSUFFICIENT_EVIDENCE"
                    ? unavailableReason
                    : "No validated AI insight has been generated for this snapshot yet. Click \"Generate AI Insight\" to run Hermes."}
              </span>
            </div>
          )}

          {/* Validated Contract v3 Insight */}
          {supported && insight && (
            <div className="space-y-2.5">
              {/* Executive Summary */}
              {compactExecutiveSummary && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#082B60] mb-0.5">
                    Executive Summary
                  </div>
                  <p className="text-xs text-slate-800 leading-snug">{compactExecutiveSummary}</p>
                </div>
              )}

              {/* Findings */}
              {Array.isArray(insight.findings) && insight.findings.length > 0 && (
                <div className="space-y-2">
                  {insight.findings.map((finding, idx) => {
                    const tone = resolveSeverityTone(finding.severity);
                    const resolvedList = Array.isArray(finding.resolved_evidence)
                      ? finding.resolved_evidence
                      : [];
                    const policyCodes = Array.isArray(finding.policy_rule_codes)
                      ? finding.policy_rule_codes
                      : [];
                    const findingLimits =
                      deduplicatedNotices.findingLimitationsByIndex[idx] || [];

                    return (
                      <div key={idx} className={`rounded-lg border p-2.5 sm:p-3 space-y-1.5 ${tone.border}`}>
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${tone.badge}`}
                            >
                              {tone.label}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500">
                              {formatCategoryLabel(finding.category)}
                            </span>
                          </div>

                          {policyCodes.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1">
                              {policyCodes.map((code) => (
                                <span
                                  key={code}
                                  className="px-1.5 py-0.5 rounded bg-white/80 border border-slate-200 text-[9.5px] font-mono text-slate-600"
                                >
                                  {code}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="text-[13px] font-bold text-[#14233F] leading-snug">
                          {finding.headline}
                        </div>
                        <p className="text-xs text-slate-700 leading-snug">
                          {condenseToSentences(finding.observation, 1)}
                        </p>

                        {/* Authoritative PMS-Resolved Evidence Chips */}
                        {resolvedList.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {resolvedList.map((ev) => {
                              const isMissingData =
                                ev.metricStatus === "NO_DATA" || ev.metricStatus === "UNAVAILABLE";
                              const tBadge = !isMissingData
                                ? formatTargetStatusBadge(ev.targetStatus)
                                : null;
                              const targetOpSymbol = formatTargetOperatorSymbol(ev.targetOperator);
                              return (
                                <div
                                  key={ev.evidenceId}
                                  className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-2 py-1 rounded-md bg-white border border-slate-200 text-[11px] max-w-full"
                                >
                                  <span className="font-semibold text-[#082B60]">
                                    {ev.metricLabel}:
                                  </span>
                                  {isMissingData ? (
                                    <span className="font-bold text-slate-600">
                                      Status: {ev.metricStatus}
                                    </span>
                                  ) : (
                                    <span className="font-black text-[#14233F]">
                                      {ev.formattedValue ?? ev.metricStatus}
                                    </span>
                                  )}
                                  {ev.formattedTarget && (
                                    <span className="text-slate-500">
                                      (Target: {targetOpSymbol} {ev.formattedTarget})
                                    </span>
                                  )}
                                  {isMissingData ? (
                                    <span className="px-1.5 py-0.2 rounded border text-[9.5px] font-semibold bg-slate-100 text-slate-600 border-slate-200">
                                      Attainment: Not Evaluated
                                    </span>
                                  ) : (
                                    tBadge && (
                                      <span
                                        className={`px-1.5 py-0.2 rounded border text-[9.5px] font-bold ${tBadge.className}`}
                                      >
                                        {tBadge.label}
                                      </span>
                                    )
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {finding.recommendation && (
                          <div className="flex items-start gap-1.5 pt-0.5 text-xs text-slate-700 leading-snug">
                            <Lightbulb size={12} className="text-[#ff5c28] shrink-0 mt-0.5" />
                            <span>
                              <strong className="text-[#082B60]">Recommendation: </strong>
                              {condenseToSentences(finding.recommendation, 1)}
                            </span>
                          </div>
                        )}

                        {findingLimits.length > 0 && (
                          <div className="text-[10.5px] text-slate-500 leading-snug">
                            Note: {findingLimits.join(" ")}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Verified Calls Volume (Snapshot-Authoritative, Independent of Hermes Findings) */}
              {verifiedCallsVolume.showSection && (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#082B60]">
                      Verified Calls Volume
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Verified operational volumes · No approved targets
                    </span>
                  </div>
                  {verifiedCallsVolume.unavailable ? (
                    <div className="text-[11px] text-slate-500">
                      Verified call-volume metrics are unavailable for this snapshot.
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {verifiedCallsVolume.items.map((item) => (
                        <div
                          key={item.metricCode}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[11px]"
                        >
                          <span className="font-semibold text-[#082B60]">{item.shortLabel}:</span>
                          <span className="font-black text-[#14233F]">{item.formattedValue}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Limitations & Data Quality */}
              {(deduplicatedNotices.dataQualityWarnings.length > 0 ||
                deduplicatedNotices.overallLimitations.length > 0) && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 space-y-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#082B60]">
                    Limitations &amp; Data Quality
                  </div>
                  {deduplicatedNotices.dataQualityWarnings.map((w, i) => (
                    <div key={`dq-${i}`} className="flex items-start gap-1.5">
                      <AlertTriangle size={12} className="text-amber-600 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                  {deduplicatedNotices.overallLimitations.map((l, i) => (
                    <div key={`lim-${i}`} className="flex items-start gap-1.5">
                      <CheckCircle2 size={12} className="text-slate-400 shrink-0 mt-0.5" />
                      <span>{l}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Expandable Full Unmodified Validated Record */}
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowFullAnalysis((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#082B60] hover:text-[#ff5c28] transition-colors cursor-pointer"
                >
                  {showFullAnalysis ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  <span>{showFullAnalysis ? "Hide Full Analysis" : "View Full Analysis"}</span>
                </button>

                {showFullAnalysis && (
                  <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2.5 text-xs text-slate-700">
                    <div className="text-[10px] font-black uppercase tracking-wider text-[#082B60]">
                      Original Validated Analysis (Insight #{insight.id || "Current"}, v{insight.versionNumber || 1})
                    </div>
                    {insight.executiveSummary && (
                      <div>
                        <div className="font-semibold text-[#082B60] mb-0.5">Full Executive Summary</div>
                        <p className="leading-relaxed">{insight.executiveSummary}</p>
                      </div>
                    )}
                    {Array.isArray(insight.findings) && insight.findings.length > 0 && (
                      <div className="space-y-2">
                        {insight.findings.map((f, i) => (
                          <div key={`full-${i}`} className="rounded border border-slate-200 bg-white p-2.5 space-y-1">
                            <div className="font-bold text-[#14233F]">{f.headline}</div>
                            <p className="leading-relaxed">{f.observation}</p>
                            {f.recommendation && (
                              <p>
                                <strong className="text-[#082B60]">Recommendation: </strong>
                                {f.recommendation}
                              </p>
                            )}
                            {Array.isArray(f.limitations) && f.limitations.length > 0 && (
                              <p className="text-[11px] text-slate-500">
                                Note: {f.limitations.join(" ")}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {((insight.dataQualityWarnings && insight.dataQualityWarnings.length > 0) ||
                      (insight.overallLimitations && insight.overallLimitations.length > 0)) && (
                      <div className="space-y-1 text-[11px] text-slate-600">
                        <div className="font-semibold text-[#082B60]">All Validated Warnings &amp; Limitations</div>
                        {insight.dataQualityWarnings?.map((w, i) => (
                          <div key={`full-dq-${i}`}>• {w}</div>
                        ))}
                        {insight.overallLimitations?.map((l, i) => (
                          <div key={`full-lim-${i}`}>• {l}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
