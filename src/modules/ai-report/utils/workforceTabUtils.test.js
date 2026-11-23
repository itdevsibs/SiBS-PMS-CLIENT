import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  classifyTemporalRosterLabel,
  buildWorkforceOverviewCards,
  buildStaffingCoverageSummary,
  buildRosterDataQualityItems,
  checkWorkforceSnapshotCompatibility,
} from "./workforceTabUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_ROOT = path.resolve(__dirname, "../../../..");

test("Phase 8C: UsVisaAiReportingPage enables Workforce & Staffing tab and mounts UsVisaAiWorkforceTab", () => {
  const pageSrc = fs.readFileSync(
    path.join(CLIENT_ROOT, "src/modules/ai-report/pages/UsVisaAiReportingPage.jsx"),
    "utf8"
  );
  assert.match(pageSrc, /key:\s*"workforce".*enabled:\s*true/);
  assert.match(pageSrc, /<UsVisaAiWorkforceTab/);
});

test("Phase 8C: Temporal roster safeguard distinguishes Historical, Current, and Future Planned coverage", () => {
  assert.equal(classifyTemporalRosterLabel("2026-11-10", "2026-11-20"), "Historical Roster Coverage");
  assert.equal(classifyTemporalRosterLabel("2026-11-20", "2026-11-20"), "Current Roster Basis");
  assert.equal(classifyTemporalRosterLabel("2026-11-25", "2026-11-20"), "Future Planned Roster Coverage");
});

test("Phase 8C: Workforce overview distinguishes Roster HC, Actual HC, Required HC, Buffer, Occupancy & Unavailable Absenteeism", () => {
  const cards = buildWorkforceOverviewCards({
    occupancyData: {
      occupancy: { summary: { occupancyPct: 58.4, totalWorkTime: 1200, productiveTime: 2055 }, filters: { dateFrom: "2026-09-13", dateTo: "2026-10-24" } },
      absenteeismUnavailable: true,
    },
    staffingCoverage: {
      summary: { actualHeadcount: 26, requiredHeadcount: 18, buffer: 8 },
    },
    staffingSnapshot: null,
    ledgerSnapshot: {
      reportingWindow: { asOfDate: "2026-11-19" },
      metricResults: [
        { metric_code: "UNIQUE_EMPLOYEE_COUNT", raw_value: 138 },
        { metric_code: "ACTIVE_EMPLOYEE_COUNT", raw_value: 108 },
      ],
    },
    taskOrder: "TO4",
  });

  assert.equal(cards.find((c) => c.key === "UNIQUE_EMPLOYEE_COUNT").value, "138");
  assert.equal(cards.find((c) => c.key === "ACTIVE_EMPLOYEE_COUNT").value, "108");
  assert.equal(cards.find((c) => c.key === "ACTUAL_HEADCOUNT").value, "26");
  assert.equal(cards.find((c) => c.key === "REQUIRED_HEADCOUNT").value, "18");
  assert.equal(cards.find((c) => c.key === "STAFFING_BUFFER").value, "+8");
  assert.equal(cards.find((c) => c.key === "OCCUPANCY_PCT").value, "58.40%");
  const abs = cards.find((c) => c.key === "ABSENTEEISM_PCT");
  assert.equal(abs.value, "—");
  assert.equal(abs.status, "UNAVAILABLE");
});

test("Phase 8C: All Task Orders enforces single-TO staffing limitation and never fabricates portfolio totals", () => {
  const res = buildStaffingCoverageSummary({
    coverageData: null,
    requirementsData: [],
    staffingSnapshot: null,
    taskOrder: "all",
  });
  assert.equal(res.isAllTaskOrders, true);
  assert.match(res.limitationReason, /single Task Order/i);
  assert.equal(res.days.length, 0);
});

test("Phase 8C: Single-TO staffing coverage preserves PUBLISHED vs DRAFT vs MISSING and genuine zero buffer", () => {
  const res = buildStaffingCoverageSummary({
    coverageData: {
      summary: {
        actualHeadcount: 18,
        requiredHeadcount: 18,
        buffer: 0,
        publishedDays: 1,
        draftDays: 1,
        missingDays: 1,
        daysBelowRequired: 0,
        daysMeetingRequired: 1,
      },
      days: [
        { date: "2026-11-01", requirementStatus: "PUBLISHED", actualHeadcount: 18, requiredHeadcount: 18 },
        { date: "2026-11-02", requirementStatus: "DRAFT", actualHeadcount: 18, requiredHeadcount: 20 },
        { date: "2026-11-03", requirementStatus: "MISSING", actualHeadcount: 18, requiredHeadcount: null },
      ],
    },
    requirementsData: [],
    staffingSnapshot: null,
    taskOrder: "TO4",
  });

  assert.equal(res.isAllTaskOrders, false);
  assert.equal(res.summary.buffer, 0);
  assert.equal(res.days[0].requiredHeadcount, 18);
  assert.equal(res.days[1].requiredHeadcount, null); // DRAFT never treated as published target
  assert.equal(res.days[2].requiredHeadcount, null); // MISSING never treated as 0
});

test("Phase 8C: Roster Data Quality extracts aggregate-only metrics with zero PII", () => {
  const items = buildRosterDataQualityItems({
    metricResults: [
      { metric_code: "UNIQUE_EMPLOYEE_COUNT", raw_value: 138 },
      { metric_code: "MISSING_JOIN_DATE_COUNT", raw_value: 3 },
      { metric_code: "INVALID_TASK_ORDER_COUNT", raw_value: 1 },
      { metric_code: "DUPLICATE_IDENTITY_COUNT", raw_value: 0 },
    ],
  });
  assert.equal(items.find((i) => i.key === "UNIQUE_EMPLOYEE_COUNT").value, 138);
  assert.equal(items.find((i) => i.key === "MISSING_JOIN_DATE_COUNT").value, 3);
  assert.equal(items.find((i) => i.key === "DUPLICATE_IDENTITY_COUNT").value, 0);
});

test("Phase 8C: Workforce snapshot compatibility rejects cross-TO and cross-window mismatches", () => {
  const toMismatch = checkWorkforceSnapshotCompatibility({
    snapshot: { task_order: "TO4", reporting_period: "custom", reportingWindow: { period: "custom", dateFrom: "2026-11-01", dateTo: "2026-11-30" } },
    expectedPeriod: "custom",
    expectedDateFrom: "2026-11-01",
    expectedDateTo: "2026-11-30",
    expectedTaskOrder: "TO10",
  });
  assert.equal(toMismatch.status, "SCOPE_MISMATCH");

  const winMismatch = checkWorkforceSnapshotCompatibility({
    snapshot: { task_order: "all", reporting_period: "weekly", reportingWindow: { period: "weekly", dateFrom: "2026-09-13", dateTo: "2026-10-24" } },
    expectedPeriod: "weekly",
    expectedDateFrom: "2026-11-01",
    expectedDateTo: "2026-11-30",
    expectedTaskOrder: "all",
  });
  assert.equal(winMismatch.status, "WINDOW_MISMATCH");
});

test("Phase 8C: Hook enforces zero Hermes generation on GET and excludes unsupported country/skill/sourceSystem filters", () => {
  const hookSrc = fs.readFileSync(
    path.join(CLIENT_ROOT, "src/modules/ai-report/hooks/useUsVisaWorkforceTab.js"),
    "utf8"
  );
  assert.doesNotMatch(hookSrc, /triggerUsVisa|enqueue/);
  assert.doesNotMatch(hookSrc, /getCountryOptions|getSkillOptions/);
});

test("Phase 8D-1A: Occupancy preserves genuine 0.00% when productiveTime > 0, and emits NO_DATA for missing population, zero denominator, or unavailable source", () => {
  const genuineZero = buildWorkforceOverviewCards({
    occupancyData: {
      occupancy: {
        summary: { occupancyPct: 0, totalWorkTime: 0, productiveTime: 3600, actualHeadcount: 5 },
        series: [{ label: "Week 45", occupancyPct: 0 }],
      },
    },
    taskOrder: "TO4",
  }).find((c) => c.key === "OCCUPANCY_PCT");
  assert.equal(genuineZero.value, "0.00%");
  assert.equal(genuineZero.status, "CALCULATED");

  const missingPop = buildWorkforceOverviewCards({
    occupancyData: {
      occupancy: {
        summary: { occupancyPct: 0, totalWorkTime: 0, productiveTime: 0, actualHeadcount: 0 },
        series: [{ label: "Week 45", occupancyPct: 0 }],
      },
    },
    taskOrder: "TO4",
  }).find((c) => c.key === "OCCUPANCY_PCT");
  assert.equal(missingPop.value, "—");
  assert.equal(missingPop.status, "NO_DATA");

  const zeroDenom = buildWorkforceOverviewCards({
    occupancyData: {
      occupancy: { summary: { occupancyPct: 0, totalWorkTime: 0, productiveTime: 0, actualHeadcount: 2 } },
    },
    taskOrder: "TO4",
  }).find((c) => c.key === "OCCUPANCY_PCT");
  assert.equal(zeroDenom.value, "—");
  assert.equal(zeroDenom.status, "NO_DATA");

  const unavailableSrc = buildWorkforceOverviewCards({
    occupancyData: null,
    taskOrder: "TO4",
  }).find((c) => c.key === "OCCUPANCY_PCT");
  assert.equal(unavailableSrc.value, "—");
  assert.equal(unavailableSrc.status, "NO_DATA");
});

test("Phase 8D-1: Staffing coverage anchors temporal labels to staffingSnapshot.calculated_at", () => {
  const res = buildStaffingCoverageSummary({
    coverageData: {
      summary: { actualHeadcount: 26, requiredHeadcount: 18, buffer: 8, publishedDays: 2, draftDays: 0, missingDays: 0, daysBelowRequired: 0, daysMeetingRequired: 2 },
      days: [
        { date: "2026-11-19", requirementStatus: "PUBLISHED", actualHeadcount: 26, requiredHeadcount: 18 },
        { date: "2026-11-20", requirementStatus: "PUBLISHED", actualHeadcount: 26, requiredHeadcount: 18 },
      ],
    },
    requirementsData: [],
    staffingSnapshot: { calculated_at: "2026-11-19T10:00:00.000Z" },
    taskOrder: "TO4",
  });
  assert.equal(res.anchorDate, "2026-11-19");
  assert.equal(res.days[0].temporalLabel, "Current Roster Basis");
  assert.equal(res.days[1].temporalLabel, "Future Planned Roster Coverage");
});
