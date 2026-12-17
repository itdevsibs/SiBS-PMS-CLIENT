// Calendar dates are Manila civil dates. UTC arithmetic below is only used on
// date-only values, never to decide what day it currently is in Manila.
const DAY = 86400000;
const iso = date => date.toISOString().slice(0, 10);
const dateFormat = new Intl.DateTimeFormat('en-US', {timeZone:'UTC',month:'long',day:'numeric'});
const manilaFormat = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'});
export function manilaToday(now = new Date()) {
  const p = Object.fromEntries(manilaFormat.formatToParts(now).map(({type,value})=>[type,value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function parseWowDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && iso(d) === value ? d : null;
}
function sunday(d) { return new Date(d.getTime()-d.getUTCDay()*DAY); }
function firstWeek(year) { return sunday(new Date(Date.UTC(year,0,1))); }
export function getWowWeek(value) {
  const date = parseWowDate(value);
  if (!date) return null;
  const start = sunday(date), end = new Date(start.getTime()+6*DAY);
  let year = start.getUTCFullYear();
  if (start >= firstWeek(year+1)) year++;
  const week = Math.round((start-firstWeek(year))/(7*DAY))+1;
  const range = start.getUTCFullYear()===end.getUTCFullYear()
    ? `${dateFormat.format(start)} – ${dateFormat.format(end)}, ${end.getUTCFullYear()}`
    : `${dateFormat.format(start)}, ${start.getUTCFullYear()} – ${dateFormat.format(end)}, ${end.getUTCFullYear()}`;
  return {value:iso(start),weekFrom:iso(start),weekTo:iso(end),year,week,key:`${year}-W${String(week).padStart(2,'0')}`,label:`${year} – Week ${week}`,range};
}
export function getWowWeekOptions(today = manilaToday(), minDate = '2010-01-01') {
  const latest = getWowWeek(today), first = getWowWeek(minDate);
  if (!latest || !first || latest.value < first.value) return [];
  const options=[];
  for(let time=Date.parse(latest.value);time>=Date.parse(first.value);time-=7*DAY) options.push(getWowWeek(iso(new Date(time))));
  return options;
}
export function validateWowDates(period, referenceDate, from, to, today = manilaToday()) {
  if (period === 'weekly') return parseWowDate(referenceDate) && referenceDate <= today ? '' : 'Select a valid current or historical reporting week.';
  if (period !== 'custom') return 'Select Weekly or Custom Daily.';
  if (!parseWowDate(from) || !parseWowDate(to)) return 'Select both From and To dates.';
  if (from > to) return 'The start date cannot be later than the end date.';
  if (to > today) return 'Future reporting dates are not allowed.';
  return '';
}
