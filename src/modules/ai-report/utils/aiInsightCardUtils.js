/**
 * Pure helper utilities for AiInsightCard.
 * Extracted to keep component files free of non-component exports for React Fast Refresh.
 */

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
