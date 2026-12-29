import assert from "node:assert/strict";
import test from "node:test";

import {
  DAY_SLOT_MAX_VISIBLE,
  WEEK_SLOT_MAX_VISIBLE,
  formatHourRangeLabel,
  getSundayOfWeek,
  getWeekDateKeys,
  groupBatchesForHourlyGrid,
  partitionSlotOverflow,
  sortBatchesByUploadTime,
  toManilaUploadParts,
} from "../src/lib/wfm-import-calendar-time.js";

test("toManilaUploadParts handles Manila midnight rollover accurately across process timezones", () => {
  // 2026-12-21T16:30:00Z is 2026-12-22 12:30 AM in Asia/Manila (UTC+8)
  const parts = toManilaUploadParts("2026-12-21T16:30:00.000Z");
  assert.ok(parts);
  assert.equal(parts.dateKey, "2026-12-22");
  assert.equal(parts.hour, 0);
  assert.equal(parts.minute, 30);
  assert.equal(parts.timeLabel, "12:30 AM");

  // 2026-12-22T15:59:00Z is 2026-12-22 11:59 PM in Asia/Manila
  const lateParts = toManilaUploadParts("2026-12-22T15:59:00.000Z");
  assert.equal(lateParts.dateKey, "2026-12-22");
  assert.equal(lateParts.hour, 23);
  assert.equal(lateParts.minute, 59);
  assert.equal(lateParts.timeLabel, "11:59 PM");
});

test("getSundayOfWeek and getWeekDateKeys handle Sunday->Monday rollover and cross-month weeks", () => {
  // Sunday Dec 20 and Monday Dec 21 share the same Sun-Sat week
  assert.equal(getSundayOfWeek("2026-12-20"), "2026-12-20");
  assert.equal(getSundayOfWeek("2026-12-21"), "2026-12-20");
  assert.equal(getSundayOfWeek("2026-12-26"), "2026-12-20");
  assert.equal(getSundayOfWeek("2026-12-27"), "2026-12-27");

  // Cross-month Sun-Sat week containing 2026-12-02 -> 2026-11-29..2026-12-05
  assert.deepEqual(getWeekDateKeys("2026-12-02"), [
    "2026-11-29",
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
  ]);
});

test("upload-time placement ignores reportDateFrom/reportDateTo/updatedAt fields", () => {
  const batch = {
    id: "batch-10",
    batchId: 10,
    createdAt: "2026-12-22T01:15:00.000Z", // 2026-12-22 9:15 AM Manila
    updatedAt: "2026-12-25T10:00:00.000Z",
    reportDateFrom: "2026-10-01",
    reportDateTo: "2026-10-31",
  };
  const parts = toManilaUploadParts(batch);
  assert.equal(parts.dateKey, "2026-12-22");
  assert.equal(parts.hour, 9);
  assert.equal(parts.minute, 15);
});

test("sortBatchesByUploadTime sorts chronologically with deterministic batchId tie-breaker", () => {
  const batches = [
    { batchId: 30, createdAt: "2026-12-22T02:00:00.000Z" },
    { batchId: 12, createdAt: "2026-12-22T01:00:00.000Z" },
    { batchId: 5, createdAt: "2026-12-22T01:00:00.000Z" },
  ];
  const sorted = sortBatchesByUploadTime(batches);
  assert.deepEqual(sorted.map((b) => b.batchId), [5, 12, 30]);
});

test("groupBatchesForHourlyGrid computes slots, earliest hours, totalsByDate, and defensive untimedByDate", () => {
  const dateKeys = ["2026-12-21", "2026-12-22"];
  const batches = [
    { batchId: 1, createdAt: "2026-12-21T16:30:00.000Z" }, // 2026-12-22 00:30 Manila (hour 0)
    { batchId: 2, createdAt: "2026-12-22T07:10:00.000Z" }, // 2026-12-22 15:10 Manila (hour 15)
    { batchId: 3, createdAt: "2026-12-22T07:45:00.000Z" }, // 2026-12-22 15:45 Manila (hour 15)
    { batchId: 4, createdAt: null }, // untimed defensive bucket
  ];

  const grouped = groupBatchesForHourlyGrid(batches, dateKeys);
  assert.equal(grouped.slotsByDate["2026-12-22"][0].length, 1);
  assert.equal(grouped.slotsByDate["2026-12-22"][15].length, 2);
  assert.equal(grouped.earliestHourByDate["2026-12-22"], 0);
  assert.equal(grouped.earliestHourOverall, 0);
  assert.equal(grouped.totalsByDate["2026-12-22"], 3);
  assert.equal(grouped.untimedByDate["2026-12-21"].length, 1);
  assert.equal(grouped.totalsByDate["2026-12-21"], 1);
});

test("partitionSlotOverflow splits visible items and overflowCount for Day and Week caps", () => {
  const sixItems = Array.from({ length: 6 }, (_, i) => ({ batchId: i + 1 }));

  const daySplit = partitionSlotOverflow(sixItems, DAY_SLOT_MAX_VISIBLE);
  assert.equal(daySplit.visible.length, 4);
  assert.equal(daySplit.overflowCount, 2);

  const weekSplit = partitionSlotOverflow(sixItems, WEEK_SLOT_MAX_VISIBLE);
  assert.equal(weekSplit.visible.length, 2);
  assert.equal(weekSplit.overflowCount, 4);

  const twoItems = sixItems.slice(0, 2);
  assert.equal(partitionSlotOverflow(twoItems, WEEK_SLOT_MAX_VISIBLE).overflowCount, 0);
  assert.equal(formatHourRangeLabel(15), "3:00 PM – 3:59 PM (GMT+8)");
  assert.equal(formatHourRangeLabel(0), "12:00 AM – 12:59 AM (GMT+8)");
});
