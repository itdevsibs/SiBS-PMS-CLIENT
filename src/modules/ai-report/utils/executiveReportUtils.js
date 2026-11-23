/**
 * Pure utilities for the Phase 8A US Visa AI Reporting Executive Summary.
 * Preserves reporting-window integrity, NO_DATA / UNAVAILABLE / NO_TARGET
 * discipline, and configured target provenance without inventing policies.
 */

export function extractMetricMap(snapshot) {
  const map = {};
  const list = Array.isArray(snapshot?.metricResults) ? snapshot.metricResults : [];
  for (const item of list) {
    const code = item.metric_code || item.metricCode;
    if (!code) continue;
    map[code] = {
      metricCode: code,
      metricLabel: item.metric_label || item.metricLabel || code,
      metricStatus: item.metric_status || item.metricStatus || "NO_DATA",
      rawValue:
        item.raw_value !== null && item.raw_value !== undefined
          ? Number(item.raw_value)
          : item.rawValue !== null && item.rawValue !== undefined
            ? Number(item.rawValue)
            : null,
      unit: item.unit || null,
      targetValue:
        item.target_value !== null && item.target_value !== undefined
          ? Number(item.target_value)
          : item.targetValue !== null && item.targetValue !== undefined
            ? Number(item.targetValue)
            : null,
      targetOperator: item.target_operator || item.targetOperator || null,
      targetVersionId: item.target_version_id ?? item.targetVersionId ?? null,
      blockingReason: item.blocking_reason || item.blockingReason || null,
      metadataJson: item.metadata_json || item.metadataJson || null,
    };
  }
  return map;
}

export function formatWindowRange(reportingWindow) {
  if (!reportingWindow) return "Window unavailable";
  const { dateFrom, dateTo, period } = reportingWindow;
  if (dateFrom && dateTo) {
    return dateFrom === dateTo ? `${dateFrom}` : `${dateFrom} to ${dateTo}`;
  }
  if (reportingWindow.referenceDate) {
    return `Ref: ${reportingWindow.referenceDate}`;
  }
  return period ? `${String(period).toUpperCase()} window` : "Window unavailable";
}

/**
 * Verifies strict reporting-window compatibility between the Executive foundation
 * snapshot and a secondary channel snapshot (e.g. US_VISA_OPS_CHAT).
 * Never presents a single-day Chat snapshot as covering a weekly/monthly Executive window.
 */
export function checkReportingWindowCompatibility(execSnapshot, candidateSnapshot) {
  if (!execSnapshot || !candidateSnapshot) {
    return {
      compatible: false,
      reason: !candidateSnapshot
        ? "No matching published snapshot found for the selected scope."
        : "Executive foundation snapshot is unavailable.",
    };
  }

  const execWin = execSnapshot.reportingWindow || null;
  const candWin = candidateSnapshot.reportingWindow || null;
  if (!execWin || !candWin) {
    return {
      compatible: false,
      reason: "Reporting window boundaries could not be verified across snapshots.",
    };
  }

  const execPeriod = String(execSnapshot.reporting_period || execWin.period || "").toLowerCase();
  const candPeriod = String(candidateSnapshot.reporting_period || candWin.period || "").toLowerCase();

  if (execPeriod && candPeriod && execPeriod !== candPeriod) {
    return {
      compatible: false,
      reason: `Period mismatch (${candPeriod} snapshot cannot represent ${execPeriod} Executive window).`,
    };
  }

  if (
    execWin.dateFrom &&
    execWin.dateTo &&
    candWin.dateFrom &&
    candWin.dateTo &&
    (execWin.dateFrom !== candWin.dateFrom || execWin.dateTo !== candWin.dateTo)
  ) {
    return {
      compatible: false,
      reason: `Date window mismatch (${candWin.dateFrom}–${candWin.dateTo} vs ${execWin.dateFrom}–${execWin.dateTo}).`,
    };
  }

  return { compatible: true, reason: null };
}

export function formatMetricValue(metric) {
  if (!metric) return "NO_DATA";
  if (metric.metricStatus === "UNAVAILABLE") return "UNAVAILABLE";
  if (metric.metricStatus === "NO_DATA" || metric.rawValue === null || !Number.isFinite(metric.rawValue)) {
    return "NO_DATA";
  }

  const val = metric.rawValue;
  switch (metric.unit) {
    case "%":
      return `${val.toFixed(2)}%`;
    case "sec": {
      const rounded = Math.round(val);
      const mins = Math.floor(rounded / 60);
      const secs = rounded % 60;
      return mins > 0 ? `${mins}m ${String(secs).padStart(2, "0")}s` : `${rounded}s`;
    }
    case "calls":
    case "emails":
    case "chats":
    case "audits":
    case "agents":
    case "employees":
      return val.toLocaleString("en-US");
    default:
      return String(val);
  }
}

export function formatTargetBadge(metric) {
  if (!metric || metric.targetValue === null || !Number.isFinite(metric.targetValue)) {
    return {
      status: "NO_TARGET",
      label: "NO_TARGET",
      tone: "slate",
    };
  }

  const op =
    metric.targetOperator === "LTE" ? "≤" : metric.targetOperator === "EQ" ? "=" : "≥";
  const valStr =
    metric.unit === "%"
      ? `${metric.targetValue}%`
      : metric.unit === "sec"
        ? `${metric.targetValue}s`
        : `${metric.targetValue}`;

  const met =
    metric.metricStatus === "CALCULATED" && metric.rawValue !== null
      ? metric.targetOperator === "LTE"
        ? metric.rawValue <= metric.targetValue
        : metric.targetOperator === "EQ"
          ? metric.rawValue === metric.targetValue
          : metric.rawValue >= metric.targetValue
      : null;

  return {
    status: "CONFIGURED_DB_TARGET",
    label: `Target ${op} ${valStr}`,
    met,
    tone: met === true ? "emerald" : met === false ? "rose" : "sky",
  };
}

export function getFreshnessBadgeMeta(freshness) {
  const status = String(freshness?.status || "MISSING").toUpperCase();
  switch (status) {
    case "FRESH":
      return {
        status: "FRESH",
        label: "FRESH",
        classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "STALE":
      return {
        status: "STALE",
        label: "STALE",
        classes: "bg-amber-50 text-amber-800 border-amber-200",
      };
    case "UNVERIFIED":
      return {
        status: "UNVERIFIED",
        label: "UNVERIFIED (READ-ONLY GET)",
        classes: "bg-sky-50 text-[#082B60] border-sky-200",
      };
    case "MISSING":
      return {
        status: "MISSING",
        label: "MISSING",
        classes: "bg-slate-100 text-slate-600 border-slate-200",
      };
    default:
      return {
        status: "UNKNOWN",
        label: status || "UNKNOWN",
        classes: "bg-slate-100 text-slate-600 border-slate-200",
      };
  }
}

export function buildExecutiveDomainHealthRows({
  execSnapshot,
  chatSnapshot,
  chatWindowCheck,
  ledgerSnapshot,
  filters = {},
}) {
  const execMetrics = extractMetricMap(execSnapshot);
  const chatMetrics = chatWindowCheck?.compatible ? extractMetricMap(chatSnapshot) : {};
  const execWindowText = formatWindowRange(execSnapshot?.reportingWindow);
  const execFreshness = getFreshnessBadgeMeta(execSnapshot?.freshness);

  const buildWowDrillDown = (section) => {
    const params = new URLSearchParams();
    params.set("section", section);
    if (filters.period) params.set("period", filters.period);
    if (filters.taskOrder && filters.taskOrder !== "all") params.set("taskOrder", filters.taskOrder);
    return `/ai-report/view-graphs?${params.toString()}`;
  };

  const countStatus = (codes, sourceMap) => {
    const list = codes.map((c) => sourceMap[c]).filter(Boolean);
    if (list.length === 0) return "NO_SNAPSHOT";
    const calculated = list.filter((m) => m.metricStatus === "CALCULATED").length;
    const unavail = list.filter((m) => m.metricStatus === "UNAVAILABLE").length;
    if (calculated === list.length) return "COMPLETE";
    if (calculated > 0 || unavail > 0) return "PARTIAL";
    return "NO_DATA";
  };

  const rows = [
    {
      key: "calls",
      channel: "Voice Calls",
      availability: execSnapshot
        ? countStatus(
            ["CALLS_OFFERED", "CALLS_ANSWERED", "CALLS_ABANDONED", "CALL_SERVICE_LEVEL", "CALL_AHT"],
            execMetrics
          )
        : "NO_SNAPSHOT",
      targetConfiguration: "DB Targets: SL & AHT (us_visa_kpi_targets)",
      periodAlignment: execSnapshot ? `Aligned (${execWindowText})` : "No published snapshot",
      snapshotStatus: execFreshness.status,
      drillDownPath: buildWowDrillDown("calls"),
      drillDownLabel: "Open Calls AI Report",
    },
    {
      key: "emails",
      channel: "Emails",
      availability: execSnapshot
        ? countStatus(["EMAIL_VOLUME", "EMAIL_HANDLED", "EMAIL_SERVICE_LEVEL"], execMetrics)
        : "NO_SNAPSHOT",
      targetConfiguration: "NO_TARGET (2-bd SLA def only)",
      periodAlignment: execSnapshot ? `Aligned (${execWindowText})` : "No published snapshot",
      snapshotStatus: execFreshness.status,
      drillDownPath: buildWowDrillDown("emails"),
      drillDownLabel: "Open Emails AI Report",
    },
    {
      key: "chat",
      channel: "Chat",
      availability: !chatSnapshot
        ? "NO_SNAPSHOT"
        : !chatWindowCheck?.compatible
          ? "WINDOW_MISMATCH"
          : countStatus(
              ["CHATS_RECEIVED", "CHATS_ANSWERED", "CHAT_SERVICE_LEVEL", "CHAT_AHT"],
              chatMetrics
            ),
      targetConfiguration: "DB Targets: SL & AHT (us_visa_kpi_targets)",
      periodAlignment: !chatSnapshot
        ? "No compatible Chat snapshot"
        : chatWindowCheck?.compatible
          ? `Aligned (${formatWindowRange(chatSnapshot.reportingWindow)})`
          : `Mismatch (${formatWindowRange(chatSnapshot.reportingWindow)})`,
      snapshotStatus: chatSnapshot
        ? getFreshnessBadgeMeta(chatSnapshot.freshness).status
        : "MISSING",
      drillDownPath: "/ai-report/chat-reports",
      drillDownLabel: "Open Chat AI Report",
    },
    {
      key: "qa",
      channel: "Quality Assurance",
      availability: execSnapshot
        ? countStatus(["QA_TRANSACTIONS", "QA_SCORE_PCT"], execMetrics)
        : "NO_SNAPSHOT",
      targetConfiguration: "NO_TARGET",
      periodAlignment: execSnapshot ? `Aligned (${execWindowText})` : "No published snapshot",
      snapshotStatus: execFreshness.status,
      drillDownPath: buildWowDrillDown("qa"),
      drillDownLabel: "Open QA AI Report",
    },
    {
      key: "workforce",
      channel: "Workforce & Headcount",
      availability: execSnapshot
        ? countStatus(
            [
              "OCCUPANCY_PCT",
              "ACTUAL_HEADCOUNT",
              "REQUIRED_HEADCOUNT",
              "STAFFING_BUFFER",
              "ABSENTEEISM_PCT",
            ],
            execMetrics
          )
        : "NO_SNAPSHOT",
      targetConfiguration: "NO_TARGET (Operational Staffing Baseline)",
      periodAlignment: execSnapshot ? `Aligned (${execWindowText})` : "No published snapshot",
      snapshotStatus: execFreshness.status,
      drillDownPath: buildWowDrillDown("occupancy"),
      drillDownLabel: "Open Occupancy & HC AI",
    },
  ];

  if (ledgerSnapshot) {
    rows.push({
      key: "ledger",
      channel: "Employee Roster (As-Of)",
      availability: "AS_OF_SNAPSHOT",
      targetConfiguration: "NO_TARGET (Roster Data Quality)",
      periodAlignment: `As-Of-Date (${ledgerSnapshot.reportingWindow?.asOfDate || "Latest"})`,
      snapshotStatus: getFreshnessBadgeMeta(ledgerSnapshot.freshness).status,
      drillDownPath: "/ai-report/employee-master-data",
      drillDownLabel: "Open Employee Ledger AI",
    });
  }

  return rows;
}
