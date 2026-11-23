import {
  extractMetricMap,
  formatWindowRange,
} from "./executiveReportUtils";

export const EMAIL_SUPPORTED_TASK_ORDERS = new Set(["ALL", "TO4", "TO10", "TO12", "TO14", "TO16"]);

export const CHANNEL_CONFIG = Object.freeze({
  calls: {
    key: "calls",
    label: "Calls",
    reportType: "US_VISA_WOW_CALLS",
    drillDownPath: "/ai-report/calls",
    drillDownLabel: "Open AI Calls Report",
    supportsSourceSystem: true,
    supportsCountry: true,
    supportsSkill: true,
    policyNotice:
      "Call SL (>= 90% default) and AHT (<= 420s default) reflect configured us_visa_kpi_targets provenance. Official US Visa policy documents are not yet provided.",
  },
  emails: {
    key: "emails",
    label: "Emails",
    reportType: "US_VISA_WOW_EMAILS",
    drillDownPath: "/ai-report/emails",
    drillDownLabel: "Open AI Emails Report",
    supportsSourceSystem: false,
    supportsCountry: true,
    supportsSkill: false,
    policyNotice:
      "Email Service Level uses a 2-business-day SLA definition; no percentage policy target is configured (NO_TARGET). Supported Task Orders: TO4, TO10, TO12, TO14, TO16.",
  },
  chat: {
    key: "chat",
    label: "Chat",
    reportType: "US_VISA_OPS_CHAT",
    drillDownPath: "/ai-report/chat-reports",
    drillDownLabel: "Open AI Chat Reports",
    supportsSourceSystem: true,
    supportsCountry: true,
    supportsSkill: true,
    policyNotice:
      "Chat SL and AHT targets reflect configured us_visa_kpi_targets provenance. Chat AHT is blocked as UNAVAILABLE whenever no-response sessions are mixed into duration rows.",
  },
  qa: {
    key: "qa",
    label: "Quality Assurance",
    reportType: "US_VISA_WOW_QA",
    drillDownPath: "/ai-report/qa",
    drillDownLabel: "Open AI QA Report",
    supportsSourceSystem: false,
    supportsCountry: true,
    supportsSkill: false,
    policyNotice:
      "QA metrics retain NO_TARGET until an approved US Visa QA policy target is configured. Snapshot scope aligns on Task Order and Country.",
  },
});

export function formatDurationSeconds(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return "—";
  const total = Math.round(Number(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, "0")}s` : `${secs}s`;
}

export function formatCount(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  return Math.round(Number(val)).toLocaleString();
}

export function formatPct(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  return `${Number(val).toFixed(2)}%`;
}

export function isUnsupportedEmailTaskOrder(taskOrder) {
  const token = String(taskOrder || "all").trim().toUpperCase();
  if (!token || token === "ALL") return false;
  return !EMAIL_SUPPORTED_TASK_ORDERS.has(token);
}

/**
 * Computes aggregated Chat summary and enforces the answered-only AHT safeguard.
 */
export function aggregateChatReportRows(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) {
    return {
      hasRows: false,
      chatsReceived: null,
      chatsAnswered: null,
      noResponse: null,
      chatsAbandoned: null,
      slaPct: null,
      ahtSeconds: null,
      ahtStatus: "NO_DATA",
      ahtBlockingReason: "No chat rows returned for the selected scope.",
    };
  }

  let chatsReceived = 0;
  let chatsAnswered = 0;
  let noResponse = 0;
  let chatsAbandoned = 0;
  let durationNumerator = 0;
  let durationDenominator = 0;

  for (const row of list) {
    chatsReceived += Number(row.chatsReceived ?? row.chats_received ?? 0);
    chatsAnswered += Number(row.chatsAnswered ?? row.chats_answered ?? 0);
    noResponse += Number(row.noResponse ?? row.no_response ?? 0);
    chatsAbandoned += Number(row.chatsAbandoned ?? row.chats_abandoned ?? 0);
    durationNumerator += Number(row.durationSecondsNumerator ?? row.duration_seconds_numerator ?? 0);
    durationDenominator += Number(row.durationSecondsDenominator ?? row.duration_seconds_denominator ?? 0);
  }

  const slaPct = chatsReceived > 0 ? (chatsAnswered / chatsReceived) * 100 : null;

  let ahtSeconds = null;
  let ahtStatus;
  let ahtBlockingReason = null;

  if (chatsAnswered === 0) {
    ahtStatus = "NO_DATA";
    ahtBlockingReason = "No answered chats in the selected scope.";
  } else if (noResponse > 0 || durationDenominator > chatsAnswered) {
    ahtStatus = "UNAVAILABLE";
    ahtBlockingReason =
      "Chat AHT withheld: duration rows include no-response sessions and cannot be separated from answered handle time.";
  } else if (durationDenominator > 0) {
    ahtSeconds = durationNumerator / durationDenominator;
    ahtStatus = "CALCULATED";
  } else {
    ahtStatus = "NO_DATA";
    ahtBlockingReason = "No duration telemetry available for answered chats.";
  }

  return {
    hasRows: true,
    chatsReceived,
    chatsAnswered,
    noResponse,
    chatsAbandoned,
    slaPct,
    ahtSeconds,
    ahtStatus,
    ahtBlockingReason,
  };
}

function buildTargetBadgeFromSnapshot(
  snapshotMetric,
  fallbackTargetValue = null,
  comparator = null,
  liveValue = null
) {
  const targetStatus = snapshotMetric?.targetStatus ?? snapshotMetric?.target_status;
  const targetVersionId = snapshotMetric?.targetVersionId ?? snapshotMetric?.target_version_id;
  const targetValue = snapshotMetric?.targetValue ?? snapshotMetric?.target_value;
  const targetOperator = String(
    snapshotMetric?.targetOperator ?? snapshotMetric?.target_operator ?? ""
  ).toUpperCase();

  if (targetStatus === "MET" || targetStatus === "MEETS_OR_EXCEEDS_TARGET") {
    return {
      status: "MEETS_OR_EXCEEDS_TARGET",
      label: "MEETS_OR_EXCEEDS_TARGET",
      provenance: targetVersionId
        ? `us_visa_kpi_targets (v${targetVersionId})`
        : "us_visa_kpi_targets",
    };
  }
  if (targetStatus === "MISSED" || targetStatus === "BELOW_TARGET") {
    return {
      status: "BELOW_TARGET",
      label: "BELOW_TARGET",
      provenance: targetVersionId
        ? `us_visa_kpi_targets (v${targetVersionId})`
        : "us_visa_kpi_targets",
    };
  }
  if (
    targetValue !== null &&
    targetValue !== undefined &&
    liveValue !== null &&
    liveValue !== undefined &&
    (targetOperator === "GTE" || targetOperator === "LTE")
  ) {
    const met =
      targetOperator === "GTE"
        ? Number(liveValue) >= Number(targetValue)
        : Number(liveValue) <= Number(targetValue);
    return {
      status: met ? "MEETS_OR_EXCEEDS_TARGET" : "BELOW_TARGET",
      label: met ? "MEETS_OR_EXCEEDS_TARGET" : "BELOW_TARGET",
      provenance: targetVersionId
        ? `us_visa_kpi_targets (v${targetVersionId})`
        : "us_visa_kpi_targets",
    };
  }
  if (fallbackTargetValue !== null && fallbackTargetValue !== undefined && comparator) {
    return {
      status: "CONFIGURED_TARGET",
      label: `${comparator} ${fallbackTargetValue}`,
      provenance: "us_visa_kpi_targets",
    };
  }
  return { status: "NO_TARGET", label: "NO_TARGET", provenance: null };
}

/**
 * Builds compact, authoritative KPI cards for Section B of Task Order & Channel Analysis.
 */
export function buildChannelKpiCards({ channel, liveData, snapshot }) {
  const snapMetrics = extractMetricMap(snapshot);

  if (channel === "calls") {
    const s = liveData?.summary || {};
    const hasSummary = Boolean(liveData && liveData.summary);
    const ahtSeconds = s.ahtSeconds ?? null;
    const ahtStatus =
      !hasSummary
        ? "NO_DATA"
        : ahtSeconds === null || ahtSeconds === undefined
          ? snapMetrics.CALL_AHT?.metricStatus || "UNAVAILABLE"
          : "CALCULATED";

    return [
      {
        key: "CALLS_OFFERED",
        label: "Calls Offered",
        value: hasSummary ? formatCount(s.callsOffered) : "—",
        status: hasSummary && s.callsOffered !== null && s.callsOffered !== undefined ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "CALLS_ANSWERED",
        label: "Calls Answered",
        value: hasSummary ? formatCount(s.callsHandled ?? s.callsAnswered) : "—",
        status: hasSummary && (s.callsHandled ?? s.callsAnswered) != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "CALLS_ABANDONED",
        label: "Calls Abandoned",
        value: hasSummary ? formatCount(s.callsAbandoned) : "—",
        status: hasSummary && s.callsAbandoned != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "ANSWER_RATE",
        label: "Answer Rate",
        value: hasSummary && s.answerRatePct != null ? formatPct(s.answerRatePct) : "—",
        status: hasSummary && s.answerRatePct != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "CALL_SERVICE_LEVEL",
        label: "Service Level",
        value: hasSummary && s.serviceLevelPct != null ? formatPct(s.serviceLevelPct) : "—",
        status: hasSummary && s.serviceLevelPct != null ? "CALCULATED" : "NO_DATA",
        target: buildTargetBadgeFromSnapshot(
          snapMetrics.CALL_SERVICE_LEVEL,
          liveData?.targets?.serviceLevelPct != null ? `${liveData.targets.serviceLevelPct}%` : null,
          ">=",
          s.serviceLevelPct
        ),
      },
      {
        key: "CALL_AHT",
        label: "Average Handle Time",
        value: ahtStatus === "CALCULATED" ? formatDurationSeconds(ahtSeconds) : "—",
        status: ahtStatus,
        target: buildTargetBadgeFromSnapshot(
          snapMetrics.CALL_AHT,
          liveData?.targets?.ahtSeconds != null ? `${liveData.targets.ahtSeconds}s` : null,
          "<=",
          ahtStatus === "CALCULATED" ? ahtSeconds : null
        ),
        hint:
          ahtStatus === "UNAVAILABLE"
            ? "Documented calls lack skill/sourceSystem granularity for this filter."
            : null,
      },
      {
        key: "CALL_ASA",
        label: "Avg Speed of Answer",
        value: hasSummary && s.asaSeconds != null ? formatDurationSeconds(s.asaSeconds) : "—",
        status: hasSummary && s.asaSeconds != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
    ];
  }

  if (channel === "emails") {
    const s = liveData?.summary || {};
    const hasSummary = Boolean(liveData && liveData.summary);
    const handled = s.handled ?? s.emailsHandled;
    const slPct = s.serviceLevelPct ?? s.emailServiceLevelPct;
    const errPct = s.errPct ?? s.emailResolutionRatePct;
    const withinSla = s.handledWithinSla ?? s.resolvedWithinSla;

    return [
      {
        key: "EMAIL_VOLUME",
        label: "Email Volume",
        value: hasSummary ? formatCount(s.emailVolume) : "—",
        status: hasSummary && s.emailVolume != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "EMAIL_HANDLED",
        label: "Emails Handled",
        value: hasSummary ? formatCount(handled) : "—",
        status: hasSummary && handled != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "EMAIL_SERVICE_LEVEL",
        label: "Email Service Level",
        value: hasSummary && slPct != null ? formatPct(slPct) : "—",
        status: hasSummary && slPct != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
        hint: "2-business-day SLA definition (no % policy target).",
      },
      {
        key: "EMAIL_RESOLUTION_RATE",
        label: "Email Resolution Rate",
        value: hasSummary && errPct != null ? formatPct(errPct) : "—",
        status: hasSummary && errPct != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "EMAIL_RESOLVED_WITHIN_SLA",
        label: "Resolved Within SLA",
        value: hasSummary && withinSla != null ? formatCount(withinSla) : "—",
        status: hasSummary && withinSla != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
    ];
  }

  if (channel === "chat") {
    const rows = Array.isArray(liveData?.rows) ? liveData.rows : [];
    const agg = aggregateChatReportRows(rows);
    return [
      {
        key: "CHATS_RECEIVED",
        label: "Chats Received",
        value: agg.hasRows ? formatCount(agg.chatsReceived) : "—",
        status: agg.hasRows ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "CHATS_ANSWERED",
        label: "Chats Answered",
        value: agg.hasRows ? formatCount(agg.chatsAnswered) : "—",
        status: agg.hasRows ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "CHAT_NO_RESPONSE",
        label: "No Response / Missed",
        value: agg.hasRows ? formatCount(agg.noResponse) : "—",
        status: agg.hasRows ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "CHAT_SERVICE_LEVEL",
        label: "Chat Service Level",
        value: agg.hasRows && agg.slaPct != null ? formatPct(agg.slaPct) : "—",
        status: agg.hasRows && agg.slaPct != null ? "CALCULATED" : "NO_DATA",
        target: buildTargetBadgeFromSnapshot(snapMetrics.CHAT_SERVICE_LEVEL, "90%", ">="),
      },
      {
        key: "CHAT_AHT",
        label: "Eligible Chat AHT",
        value: agg.ahtStatus === "CALCULATED" ? formatDurationSeconds(agg.ahtSeconds) : "—",
        status: agg.ahtStatus,
        target: buildTargetBadgeFromSnapshot(snapMetrics.CHAT_AHT, "420s", "<="),
        hint: agg.ahtBlockingReason,
      },
    ];
  }

  if (channel === "qa") {
    const s = liveData?.summary || {};
    const hasSummary = Boolean(liveData && liveData.summary);
    return [
      {
        key: "QA_TRANSACTIONS",
        label: "QA Transactions",
        value: hasSummary ? formatCount(s.qaTransactions) : "—",
        status: hasSummary && s.qaTransactions != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "QA_SCORE_PCT",
        label: "Average QA Score",
        value: hasSummary && s.qaScorePct != null ? formatPct(s.qaScorePct) : "—",
        status: hasSummary && s.qaScorePct != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "QA_CALL_AUDITS",
        label: "Call Audits",
        value: hasSummary && s.callAudits != null ? formatCount(s.callAudits) : "—",
        status: hasSummary && s.callAudits != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "QA_CASE_AUDITS",
        label: "Case Audits",
        value: hasSummary && s.caseAudits != null ? formatCount(s.caseAudits) : "—",
        status: hasSummary && s.caseAudits != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
      {
        key: "QA_AUDITED_AGENTS",
        label: "Audited Agents",
        value: hasSummary && s.auditedAgents != null ? formatCount(s.auditedAgents) : "—",
        status: hasSummary && s.auditedAgents != null ? "CALCULATED" : "NO_DATA",
        target: { status: "NO_TARGET", label: "NO_TARGET" },
      },
    ];
  }

  return [];
}

/**
 * Extracts filterable operational breakdown rows from authoritative live API data.
 */
export function buildChannelBreakdownRows({ channel, liveData }) {
  if (!liveData) return [];

  if (channel === "calls") {
    const series = Array.isArray(liveData.series) ? liveData.series : [];
    return series.map((item, idx) => ({
      id: item.key || item.label || `call-${idx}`,
      periodLabel: item.label || item.date || `Bucket ${idx + 1}`,
      callsOffered: item.callsOffered ?? null,
      callsAnswered: item.callsHandled ?? item.callsAnswered ?? null,
      callsAbandoned: item.callsAbandoned ?? null,
      answerRatePct: item.answerRatePct ?? null,
      serviceLevelPct: item.serviceLevelPct ?? null,
      ahtSeconds: item.ahtSeconds ?? null,
      asaSeconds: item.asaSeconds ?? null,
    }));
  }

  if (channel === "emails") {
    const series = Array.isArray(liveData.series) ? liveData.series : [];
    return series.map((item, idx) => ({
      id: item.key || item.label || `email-${idx}`,
      periodLabel: item.label || item.date || `Bucket ${idx + 1}`,
      emailVolume: item.emailVolume ?? null,
      emailsHandled: item.handled ?? item.emailsHandled ?? null,
      resolvedWithinSla: item.handledWithinSla ?? item.resolvedWithinSla ?? null,
      emailResolutionRatePct: item.errPct ?? item.emailResolutionRatePct ?? null,
      emailServiceLevelPct: item.serviceLevelPct ?? item.emailServiceLevelPct ?? null,
    }));
  }

  if (channel === "chat") {
    const rows = Array.isArray(liveData.rows) ? liveData.rows : [];
    return rows.map((row, idx) => {
      const received = Number(row.chatsReceived ?? row.chats_received ?? 0);
      const answered = Number(row.chatsAnswered ?? row.chats_answered ?? 0);
      const noResp = Number(row.noResponse ?? row.no_response ?? 0);
      const abandoned = Number(row.chatsAbandoned ?? row.chats_abandoned ?? 0);
      const denom = Number(row.durationSecondsDenominator ?? row.duration_seconds_denominator ?? 0);
      const num = Number(row.durationSecondsNumerator ?? row.duration_seconds_numerator ?? 0);
      const ahtEligible = answered > 0 && noResp === 0 && denom <= answered && denom > 0;

      return {
        id: `${row.country || "Other"}-${idx}`,
        country: row.country || "Other",
        chatsReceived: received,
        chatsAnswered: answered,
        noResponse: noResp,
        chatsAbandoned: abandoned,
        slaPct: received > 0 ? (answered / received) * 100 : null,
        ahtSeconds: ahtEligible ? num / denom : null,
        ahtStatus: answered === 0 ? "NO_DATA" : ahtEligible ? "CALCULATED" : "UNAVAILABLE",
      };
    });
  }

  if (channel === "qa") {
    const series = Array.isArray(liveData.series) ? liveData.series : [];
    return series.map((item, idx) => ({
      id: item.key || item.label || `qa-${idx}`,
      periodLabel: item.label || item.date || `Bucket ${idx + 1}`,
      qaTransactions: item.qaTransactions ?? null,
      qaScorePct: item.qaScorePct ?? null,
      callAudits: item.callAudits ?? null,
      caseAudits: item.caseAudits ?? null,
      auditedAgents: item.auditedAgents ?? null,
    }));
  }

  return [];
}

/**
 * Checks reporting-window and scope compatibility between the live channel dashboard and AI snapshot.
 */
export function checkChannelSnapshotCompatibility({
  channel,
  filters,
  isPartialMultiSource,
  liveData,
  snapshot,
}) {
  if (isPartialMultiSource) {
    return {
      status: "UNSUPPORTED_SCOPE",
      compatible: false,
      reason:
        "Partial multi-source selection is unsupported for AI snapshots. Select a single source or All Sources.",
    };
  }

  if (channel === "emails" && isUnsupportedEmailTaskOrder(filters?.taskOrder)) {
    return {
      status: "UNSUPPORTED_SCOPE",
      compatible: false,
      reason: `Task Order ${filters.taskOrder} has no Email KPI dataset (supported: TO4, TO10, TO12, TO14, TO16).`,
    };
  }

  if (!snapshot) {
    return {
      status: "MISSING_SNAPSHOT",
      compatible: false,
      reason: "No published AI snapshot exists for this channel and filter scope.",
    };
  }

  const snapWin = snapshot.reportingWindow || {};
  const livePeriod = String(liveData?.filters?.period || filters?.period || "weekly").toLowerCase();
  const snapPeriod = String(snapWin.period || snapshot.reporting_period || "").toLowerCase();

  if (snapPeriod && livePeriod && snapPeriod !== livePeriod) {
    return {
      status: "WINDOW_MISMATCH",
      compatible: false,
      reason: `Snapshot period (${snapPeriod}) does not match active filter period (${livePeriod}).`,
    };
  }

  const liveFrom = liveData?.filters?.dateFrom || filters?.dateFrom || null;
  const liveTo = liveData?.filters?.dateTo || filters?.dateTo || null;
  if (liveFrom && liveTo && snapWin.dateFrom && snapWin.dateTo) {
    if (liveFrom !== snapWin.dateFrom || liveTo !== snapWin.dateTo) {
      return {
        status: "WINDOW_MISMATCH",
        compatible: false,
        reason: `Snapshot window (${formatWindowRange(snapWin)}) differs from active window (${liveFrom} to ${liveTo}).`,
      };
    }
  }

  return {
    status: "ALIGNED",
    compatible: true,
    reason: `Aligned (${formatWindowRange(snapWin)})`,
  };
}
