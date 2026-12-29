import test from 'node:test';
import assert from 'node:assert/strict';
import { formatManilaDate, exactEodDateRange } from '../src/pages/eodReport/eodDate.js';

test('Manila date rolls over at 16:00 UTC, not UTC midnight', () => {
  assert.equal(formatManilaDate(new Date('2026-11-30T15:59:59Z')), '2026-11-30');
  assert.equal(formatManilaDate(new Date('2026-11-30T16:00:00Z')), '2026-12-01');
});
test('current or historical selection always produces an explicit single-day range', () => {
  for (const date of ['2026-12-01', '2026-11-22', '2026-11-21']) {
    assert.deepEqual(exactEodDateRange(date), { dateFrom: date, dateTo: date });
  }
});
test('missing selection cannot produce an unrestricted report request', () => {
  for (const value of ['', null, undefined, 'All Dates']) {
    assert.throws(() => exactEodDateRange(value), /reporting date is required/);
  }
});
