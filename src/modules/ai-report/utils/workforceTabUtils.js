import { extractMetricMap, formatWindowRange } from "./executiveReportUtils";

export function formatSignedHeadcount(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const num = Math.round(Number(value));
  return num > 0 ? `+${num}` : String(num);
}

export function formatHeadcount(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return Math.round(Number(value)).toLocaleString();
}

export function formatPercentValue(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return `${Number(value).toFixed(2)}%`;
}

export function toManilaIsoDate(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Classifies a date or range relative to an anchor date (Asia/Manila) for temporal safeguards.
 * Never labels planned roster coverage as verified attendance or statistical forecast.
 */
export function classifyTemporalRosterLabel(dateStr, anchorIso = null) {
  if (!dateStr) return "Current Roster Basis";
  const anchor =
    anchorIso ||
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

  if (dateStr > anchor) return "Future Planned Roster Coverage";
  if (dateStr < anchor) return "Historical Roster Coverage";
  return "Current Roster Basis";
}

/**
 * Builds Section B compact Workforce Overview cards with explicit population & date-basis labels.
 */
export function buildWorkforceOverviewCards({
  occupancyData,
  staffingCoverage,
  staffingSnapshot,
  ledgerSnapshot,
  taskOrder = "all",
}) {
  const ledgerMap = extractMetricMap(ledgerSnapshot);
  const staffMap = extractMetricMap(staffingSnapshot);
  const occSummary = occupancyData?.merged?.summary || occupancyData?.occupancy?.summary || {};
  const absSummary = occupancyData?.absenteeism?.summary || {};

  const isSingleTo = Boolean(taskOrder && String(taskOrder).toLowerCase() !== "all");
  const covSummary = staffingCoverage?.summary || null;

  const uniqueRoster = ledgerMap.UNIQUE_EMPLOYEE_COUNT?.rawValue ?? null;
  const activeRoster = ledgerMap.ACTIVE_EMPLOYEE_COUNT?.rawValue ?? null;

  const actualHc = isSingleTo
    ? covSummary?.actualHeadcount ?? staffMap.ACTUAL_HEADCOUNT?.rawValue ?? null
    : occSummary.actualHeadcount ?? null;

  const requiredHc = isSingleTo
    ? covSummary?.requiredHeadcount ?? staffMap.REQUIRED_HEADCOUNT?.rawValue ?? null
    : occSummary.requiredHeadcount ?? null;

  const buffer =
    isSingleTo && covSummary?.buffer != null
      ? covSummary.buffer
      : actualHc !== null && requiredHc !== null
        ? Number(actualHc) - Number(requiredHc)
        : occSummary.staffingBuffer ?? null;

  const hasOccSeries = Array.isArray(occupancyData?.occupancy?.series)
    ? occupancyData.occupancy.series.length > 0
    : Array.isArray(occupancyData?.merged?.series)
      ? occupancyData.merged.series.length > 0
      : Boolean(occupancyData);
  const productiveTime = Number(occSummary.productiveTime || 0);
  const hasOccActivity =
    Number(occSummary.totalWorkTime || 0) > 0 ||
    productiveTime > 0 ||
    Number(occSummary.totalHandlingTime || 0) > 0 ||
    Number(occSummary.actualHeadcount || 0) > 0;
  const occPct =
    hasOccSeries && hasOccActivity && productiveTime > 0
      ? (occSummary.occupancyPct ?? null)
      : null;
  const absPct =
    occupancyData?.absenteeismUnavailable || absSummary.absenteeismPct == null
      ? null
      : absSummary.absenteeismPct;

  const ledgerDate = ledgerSnapshot?.reportingWindow?.asOfDate || "Latest Snapshot";
  const occWindow = occupancyData?.occupancy?.filters
    ? `${occupancyData.occupancy.filters.dateFrom || ""} to ${occupancyData.occupancy.filters.dateTo || ""}`.trim()
    : "Reporting Period";

  return [
    {
      key: "UNIQUE_EMPLOYEE_COUNT",
      label: "Unique Roster Employees",
      value: formatHeadcount(uniqueRoster),
      status: uniqueRoster !== null ? "CALCULATED" : "NO_DATA",
      basis: `As-Of-Date Roster (${ledgerDate})`,
      target: "NO_TARGET",
    },
    {
      key: "ACTIVE_EMPLOYEE_COUNT",
      label: "Active Roster Employees",
      value: formatHeadcount(activeRoster),
      status: activeRoster !== null ? "CALCULATED" : "NO_DATA",
      basis: `As-Of-Date Roster (${ledgerDate})`,
      target: "NO_TARGET",
    },
    {
      key: "ACTUAL_HEADCOUNT",
      label: "Actual Headcount",
      value: formatHeadcount(actualHc),
      status: actualHc !== null ? "CALCULATED" : "NO_DATA",
      basis: isSingleTo
        ? `Employment-Date Roster Basis (${taskOrder})`
        : "Employment-Date Roster Basis",
      target: "NO_TARGET",
    },
    {
      key: "REQUIRED_HEADCOUNT",
      label: "Published Required HC",
      value: formatHeadcount(requiredHc),
      status: requiredHc !== null ? "CALCULATED" : "NO_DATA",
      basis: isSingleTo
        ? `Published Staffing Baseline (${taskOrder})`
        : "Published Staffing Baseline",
      target: "NO_TARGET",
    },
    {
      key: "STAFFING_BUFFER",
      label: "Staffing Buffer",
      value: formatSignedHeadcount(buffer),
      status: buffer !== null ? "CALCULATED" : "NO_DATA",
      basis: isSingleTo ? "Actual HC minus Published Required HC" : "Compatible HC Basis Only",
      target: "NO_TARGET",
    },
    {
      key: "OCCUPANCY_PCT",
      label: "Occupancy",
      value: formatPercentValue(occPct),
      status: occPct !== null ? "CALCULATED" : "NO_DATA",
      basis: occWindow || "Reporting Period",
      target: "NO_TARGET",
    },
    {
      key: "ABSENTEEISM_PCT",
      label: "Absenteeism",
      value: absPct !== null ? formatPercentValue(absPct) : "—",
      status: absPct !== null ? "CALCULATED" : "UNAVAILABLE",
      basis: absPct !== null ? "Kronos Schedule Basis" : "Actual Attendance Unavailable",
      target: "NO_TARGET",
    },
  ];
}

/**
 * Builds Section C Staffing Coverage summary & daily rows.
 * Enforces single-Task-Order rule when taskOrder === "all".
 */
export function buildStaffingCoverageSummary({
  coverageData,
  requirementsData,
  staffingSnapshot,
  taskOrder = "all",
  anchorDate = null,
}) {
  const isAll = !taskOrder || String(taskOrder).toLowerCase() === "all";
  if (isAll) {
    return {
      isAllTaskOrders: true,
      limitationReason:
        "US_VISA_WFM_STAFFING and /coverage require a single Task Order so multi-TO employee populations are not double-counted or summed across incompatible dates. Select a specific Task Order to inspect staffing readiness.",
      summary: null,
      days: [],
      anchorDate: null,
    };
  }

  const resolvedAnchor = anchorDate || toManilaIsoDate(staffingSnapshot?.calculated_at) || null;
  const staffMap = extractMetricMap(staffingSnapshot);
  const covSummary = coverageData?.summary || {};
  const rawDays = Array.isArray(coverageData?.days) ? coverageData.days : [];
  const reqByDate = new Map();
  for (const r of Array.isArray(requirementsData) ? requirementsData : []) {
    if (r?.requirement_date) reqByDate.set(String(r.requirement_date).slice(0, 10), r);
  }

  const days = rawDays.map((day) => {
    const date = String(day.date || "").slice(0, 10);
    const reqRow = reqByDate.get(date);
    const status = String(
      day.requirementStatus || reqRow?.status || (day.requiredHeadcount != null ? "PUBLISHED" : "MISSING")
    ).toUpperCase();
    const requiredHc = status === "PUBLISHED" ? day.requiredHeadcount ?? null : null;
    const actualHc = day.actualHeadcount ?? null;
    const buffer =
      requiredHc !== null && actualHc !== null ? Number(actualHc) - Number(requiredHc) : null;

    return {
      date,
      requirementStatus: status,
      requiredHeadcount: requiredHc,
      actualHeadcount: actualHc,
      buffer,
      temporalLabel: classifyTemporalRosterLabel(date, resolvedAnchor),
    };
  });

  const publishedDays =
    covSummary.publishedDays ??
    staffMap.PUBLISHED_REQUIREMENT_DAYS?.rawValue ??
    days.filter((d) => d.requirementStatus === "PUBLISHED").length;
  const draftDays =
    covSummary.draftDays ??
    staffMap.DRAFT_REQUIREMENT_DAYS?.rawValue ??
    days.filter((d) => d.requirementStatus === "DRAFT").length;
  const missingDays =
    covSummary.missingDays ??
    staffMap.MISSING_REQUIREMENT_DAYS?.rawValue ??
    days.filter((d) => d.requirementStatus === "MISSING").length;
  const daysBelow =
    covSummary.daysBelowRequired ??
    staffMap.DAYS_BELOW_REQUIRED_STAFFING?.rawValue ??
    days.filter((d) => d.buffer !== null && d.buffer < 0).length;
  const daysMeeting =
    covSummary.daysMeetingRequired ??
    staffMap.DAYS_MEETING_REQUIRED_STAFFING?.rawValue ??
    days.filter((d) => d.buffer !== null && d.buffer >= 0).length;

  return {
    isAllTaskOrders: false,
    limitationReason: null,
    anchorDate: resolvedAnchor,
    summary: {
      actualHeadcount: covSummary.actualHeadcount ?? staffMap.ACTUAL_HEADCOUNT?.rawValue ?? null,
      requiredHeadcount:
        covSummary.requiredHeadcount ?? staffMap.REQUIRED_HEADCOUNT?.rawValue ?? null,
      buffer: covSummary.buffer ?? staffMap.STAFFING_BUFFER?.rawValue ?? null,
      publishedDays,
      draftDays,
      missingDays,
      daysBelowRequired: daysBelow,
      daysMeetingRequired: daysMeeting,
    },
    days,
  };
}

/**
 * Extracts aggregate-only Roster Data Quality metrics from US_VISA_WFM_LEDGER.
 * Zero employee PII or individual rows.
 */
export function buildRosterDataQualityItems(ledgerSnapshot) {
  const m = extractMetricMap(ledgerSnapshot);
  const val = (code) => (m[code]?.rawValue !== undefined ? m[code].rawValue : null);
  return [
    { key: "UNIQUE_EMPLOYEE_COUNT", label: "Unique Employees", value: val("UNIQUE_EMPLOYEE_COUNT") },
    { key: "ACTIVE_EMPLOYEE_COUNT", label: "Active Employees", value: val("ACTIVE_EMPLOYEE_COUNT") },
    { key: "NON_ACTIVE_EMPLOYEE_COUNT", label: "Non-Active", value: val("NON_ACTIVE_EMPLOYEE_COUNT") },
    { key: "MISSING_JOIN_DATE_COUNT", label: "Missing Join Dates", value: val("MISSING_JOIN_DATE_COUNT") },
    {
      key: "INACTIVE_WITHOUT_DEPARTURE_COUNT",
      label: "Inactive w/o Departure",
      value: val("INACTIVE_WITHOUT_DEPARTURE_COUNT"),
    },
    { key: "INVALID_TASK_ORDER_COUNT", label: "Invalid Task Orders", value: val("INVALID_TASK_ORDER_COUNT") },
    { key: "DUPLICATE_IDENTITY_COUNT", label: "Duplicate Identities", value: val("DUPLICATE_IDENTITY_COUNT") },
  ];
}

/**
 * Verifies snapshot scope & reporting-window compatibility for a workforce domain.
 */
export function checkWorkforceSnapshotCompatibility({
  snapshot,
  expectedPeriod,
  expectedDateFrom,
  expectedDateTo,
  expectedTaskOrder,
}) {
  if (!snapshot) {
    return {
      status: "MISSING_SNAPSHOT",
      compatible: false,
      reason: "No published snapshot exists for the selected scope and window.",
    };
  }

  const snapTaskOrder = String(snapshot.task_order || snapshot.reportingWindow?.taskOrder || "all").toUpperCase();
  const targetTaskOrder = String(expectedTaskOrder || "all").toUpperCase();
  if (snapTaskOrder !== targetTaskOrder) {
    return {
      status: "SCOPE_MISMATCH",
      compatible: false,
      reason: `Snapshot Task Order (${snapTaskOrder}) does not match selected Task Order (${targetTaskOrder}).`,
    };
  }

  const snapWin = snapshot.reportingWindow || {};
  const snapPeriod = String(snapWin.period || snapshot.reporting_period || "").toLowerCase();
  if (expectedPeriod && snapPeriod && snapPeriod !== String(expectedPeriod).toLowerCase()) {
    return {
      status: "WINDOW_MISMATCH",
      compatible: false,
      reason: `Snapshot period (${snapPeriod}) differs from active period (${expectedPeriod}).`,
    };
  }

  if (expectedDateFrom && expectedDateTo && snapWin.dateFrom && snapWin.dateTo) {
    if (expectedDateFrom !== snapWin.dateFrom || expectedDateTo !== snapWin.dateTo) {
      return {
        status: "WINDOW_MISMATCH",
        compatible: false,
        reason: `Snapshot window (${formatWindowRange(snapWin)}) differs from selected window (${expectedDateFrom} to ${expectedDateTo}).`,
      };
    }
  }

  return {
    status: "ALIGNED",
    compatible: true,
    reason: `Aligned (${formatWindowRange(snapWin)})`,
  };
}
