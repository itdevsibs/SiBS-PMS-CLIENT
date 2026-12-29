import assert from "node:assert/strict";
import test from "node:test";

import { getMonthDateBounds } from "../src/lib/wfm-import-reporting-dates.js";
import {
  buildMonthCalendarCells,
  computeCoverageSummaryMetrics,
  formatProductionDateKey,
  resolveCoverageDayStatus,
} from "../src/lib/wfm-production-coverage-utils.js";

test("pure YYYY-MM-DD date-keying helpers produce no off-by-one timezone shifts", () => {
  assert.equal(formatProductionDateKey(2026, 0, 1), "2026-01-01");
  assert.equal(formatProductionDateKey(2026, 11, 31), "2026-12-31");

  // Leap year Feb vs non-leap year Feb
  assert.deepEqual(getMonthDateBounds("2024-02"), {
    startDate: "2024-02-01",
    endDate: "2024-02-29",
  });
  assert.deepEqual(getMonthDateBounds("2026-02"), {
    startDate: "2026-02-01",
    endDate: "2026-02-28",
  });

  // DST-transition months (March & November) and December boundary
  assert.deepEqual(getMonthDateBounds("2026-03"), {
    startDate: "2026-03-01",
    endDate: "2026-03-31",
  });
  assert.deepEqual(getMonthDateBounds("2026-12"), {
    startDate: "2026-12-01",
    endDate: "2026-12-31",
  });

  const dec = buildMonthCalendarCells("2026-12");
  const decDays = dec.cells.filter(Boolean);
  assert.equal(dec.title, "December 2026");
  assert.equal(decDays.length, 31);
  assert.equal(decDays[0], "2026-12-01");
  assert.equal(decDays[decDays.length - 1], "2026-12-31");
  assert.equal(dec.cells.length % 7, 0);
});

test("summary stats and day status classification match API payloads", () => {
  const apiPayload = {
    range: { startDate: "2026-12-01", endDate: "2026-12-31", today: "2026-12-28" },
    expectedReportTypes: [
      { key: "calls", label: "Call Details", level: "CALL DETAILS", cadence: "daily" },
      { key: "chats", label: "Chat Details", level: "CHAT DETAILS", cadence: "daily" },
      { key: "emails", label: "Email Raw Data", level: "EMAIL LEVEL", cadence: "daily" },
    ],
    summary: {
      elapsedDays: 28,
      completeDays: 21,
      partialDays: 5,
      missingDays: 2,
      missingCountByType: { calls: 2, chats: 6, emails: 3 },
    },
    days: {
      "2026-12-14": { date: "2026-12-14", status: "complete", coveredCount: 3, expectedCount: 3 },
      "2026-12-15": { date: "2026-12-15", status: "partial", coveredCount: 2, expectedCount: 3 },
      "2026-12-16": { date: "2026-12-16", status: "missing", coveredCount: 0, expectedCount: 3 },
      "2026-12-30": { date: "2026-12-30", status: "future", coveredCount: 0, expectedCount: 3 },
    },
  };

  const metrics = computeCoverageSummaryMetrics(apiPayload);
  assert.equal(metrics.completeDays, 21);
  assert.equal(metrics.daysWithGaps, 7);
  assert.equal(metrics.totalMissingSlots, 11);
  assert.equal(metrics.mostMissingType.key, "chats");
  assert.equal(metrics.mostMissingType.missingDays, 6);
  assert.deepEqual(
    metrics.missingTypesRanked.map((item) => item.key),
    ["chats", "emails", "calls"],
  );

  // Day status resolution matches API payload and falls back accurately for unpopulated days
  assert.equal(resolveCoverageDayStatus("2026-12-14", apiPayload.days["2026-12-14"], "2026-12-28"), "complete");
  assert.equal(resolveCoverageDayStatus("2026-12-15", apiPayload.days["2026-12-15"], "2026-12-28"), "partial");
  assert.equal(resolveCoverageDayStatus("2026-12-16", apiPayload.days["2026-12-16"], "2026-12-28"), "missing");
  assert.equal(resolveCoverageDayStatus("2026-12-30", apiPayload.days["2026-12-30"], "2026-12-28"), "future");
  assert.equal(resolveCoverageDayStatus("2026-12-29", undefined, "2026-12-28"), "future");
  assert.equal(resolveCoverageDayStatus("2026-12-20", undefined, "2026-12-28"), "missing");
});
