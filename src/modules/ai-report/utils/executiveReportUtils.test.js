import test from "node:test";
import assert from "node:assert/strict";

import {
  extractMetricMap,
  checkReportingWindowCompatibility,
  formatMetricValue,
  formatTargetBadge,
  getFreshnessBadgeMeta,
  buildExecutiveDomainHealthRows,
} from "./executiveReportUtils.js";

test("Phase 8A Frontend: extractMetricMap & formatMetricValue preserve NO_DATA, UNAVAILABLE, and genuine 0", () => {
  const map = extractMetricMap({
    metricResults: [
      { metric_code: "CALLS_OFFERED", metric_status: "CALCULATED", raw_value: 0, unit: "calls" },
      { metric_code: "CALL_AHT", metric_status: "UNAVAILABLE", raw_value: null, unit: "sec" },
      { metric_code: "QA_SCORE_PCT", metric_status: "NO_DATA", raw_value: null, unit: "%" },
    ],
  });

  assert.equal(formatMetricValue(map.CALLS_OFFERED), "0");
  assert.equal(formatMetricValue(map.CALL_AHT), "UNAVAILABLE");
  assert.equal(formatMetricValue(map.QA_SCORE_PCT), "NO_DATA");
  assert.equal(formatMetricValue(null), "NO_DATA");
});

test("Phase 8A Frontend: checkReportingWindowCompatibility rejects single-day Chat snapshot for weekly Executive window", () => {
  const execSnap = {
    reporting_period: "weekly",
    reportingWindow: { dateFrom: "2026-11-08", dateTo: "2026-11-14", period: "weekly" },
  };
  const singleDayChat = {
    reporting_period: "custom",
    reportingWindow: { dateFrom: "2026-11-14", dateTo: "2026-11-14", period: "custom" },
  };
  const alignedChat = {
    reporting_period: "weekly",
    reportingWindow: { dateFrom: "2026-11-08", dateTo: "2026-11-14", period: "weekly" },
  };

  const mismatch = checkReportingWindowCompatibility(execSnap, singleDayChat);
  assert.equal(mismatch.compatible, false);
  assert.match(mismatch.reason, /Period mismatch/i);

  const ok = checkReportingWindowCompatibility(execSnap, alignedChat);
  assert.equal(ok.compatible, true);
});

test("Phase 8A Frontend: formatTargetBadge retains NO_TARGET for unconfigured metrics and formats configured DB targets", () => {
  const noTarget = formatTargetBadge({ targetValue: null });
  assert.equal(noTarget.status, "NO_TARGET");
  assert.equal(noTarget.label, "NO_TARGET");

  const metTarget = formatTargetBadge({
    metricStatus: "CALCULATED",
    rawValue: 92,
    targetValue: 90,
    targetOperator: "GTE",
    unit: "%",
  });
  assert.equal(metTarget.status, "CONFIGURED_DB_TARGET");
  assert.equal(metTarget.met, true);
  assert.equal(metTarget.label, "Target ≥ 90%");
});

test("Phase 8A Frontend: getFreshnessBadgeMeta distinguishes UNVERIFIED on read-only GET from FRESH and STALE", () => {
  assert.equal(getFreshnessBadgeMeta({ status: "UNVERIFIED" }).status, "UNVERIFIED");
  assert.equal(getFreshnessBadgeMeta({ status: "FRESH" }).status, "FRESH");
  assert.equal(getFreshnessBadgeMeta({ status: "STALE" }).status, "STALE");
  assert.equal(getFreshnessBadgeMeta(null).status, "MISSING");
});

test("Phase 8A Frontend: buildExecutiveDomainHealthRows surfaces drill-down paths and window mismatches honestly", () => {
  const rows = buildExecutiveDomainHealthRows({
    execSnapshot: {
      reporting_period: "weekly",
      reportingWindow: { dateFrom: "2026-11-08", dateTo: "2026-11-14", period: "weekly" },
      freshness: { status: "UNVERIFIED" },
      metricResults: [
        { metric_code: "CALLS_OFFERED", metric_status: "CALCULATED", raw_value: 100 },
      ],
    },
    chatSnapshot: {
      reporting_period: "custom",
      reportingWindow: { dateFrom: "2026-11-14", dateTo: "2026-11-14", period: "custom" },
      freshness: { status: "UNVERIFIED" },
      metricResults: [],
    },
    chatWindowCheck: { compatible: false, reason: "Period mismatch" },
    ledgerSnapshot: null,
    filters: { period: "weekly", taskOrder: "TO4" },
  });

  const callsRow = rows.find((r) => r.key === "calls");
  const chatRow = rows.find((r) => r.key === "chat");
  assert.equal(callsRow.drillDownPath, "/ai-report/view-graphs?section=calls&period=weekly&taskOrder=TO4");
  assert.equal(chatRow.availability, "WINDOW_MISMATCH");
  assert.equal(chatRow.drillDownPath, "/ai-report/chat-reports");
});
