import { periodParams } from './employeeSummaryModel.js';

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export const REPORT_SEARCH_DELAY = 350;
export const REPORT_MIN_DATE = '2000-01-01';
export const normalizeReportSearch = value => value.trim();

// Use the same reporting bounds as the existing API contract, not browser-local time.
export function reportMonthOptions(value, max) {
  const {year,month} = periodParams(value,max);
  const limit = periodParams(max,max);
  return {
    year: String(year), month: String(month).padStart(2,'0'),
    years: Array.from({length:limit.year-1999},(_,i)=>[String(limit.year-i),String(limit.year-i)]),
    months: MONTH_NAMES.slice(0,year===limit.year?limit.month:12).map((label,i)=>[String(i+1).padStart(2,'0'),label]),
  };
}
export function changeReportYear(value, year, max) {
  const {month} = periodParams(value,max);
  const limit = periodParams(max,max);
  if (!/^20\d{2}$/.test(year)||Number(year)>limit.year) return value;
  return `${year}-${String(Math.min(month,Number(year)===limit.year?limit.month:12)).padStart(2,'0')}`;
}
export function changeReportMonth(value, month, max) {
  const candidate = `${value.slice(0,4)}-${month}`;
  try { periodParams(candidate,max); return candidate; } catch { return value; }
}

// Cancel previous pending commits on typing, clearing, entering or unmounting.
export function scheduleReportSearch(draft, applied, disabled, commit, schedule = setTimeout, cancel = clearTimeout) {
  const next = normalizeReportSearch(draft);
  if (disabled || next === applied) return () => {};
  const timer = schedule(() => commit(next), REPORT_SEARCH_DELAY);
  return () => cancel(timer);
}
