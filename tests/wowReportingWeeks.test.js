import test from 'node:test';
import assert from 'node:assert/strict';
import { manilaToday,getWowWeek,getWowWeekOptions,validateWowDates } from '../src/components/common/filters/wowReportingWeeks.js';
import { PERIOD_OPTIONS } from '../src/config/kpiFiltersConfig.js';
import { getProgressiveWeeklyWindows,weeklyBucket } from '../src/pages/graphs/progressiveWeeklyKpis.js';

test('WoW has exactly Weekly and Custom Daily',()=>assert.deepEqual(PERIOD_OPTIONS,[{value:'weekly',label:'Weekly'},{value:'custom',label:'Custom Daily'}]));
test('Manila midnight selects the new Sunday even when UTC is still Saturday',()=>{
 assert.equal(manilaToday(new Date('2026-12-12T15:59:59Z')),'2026-12-12');
 assert.equal(manilaToday(new Date('2026-12-12T16:00:00Z')),'2026-12-13');
 assert.equal(getWowWeek(manilaToday(new Date('2026-12-12T16:00:00Z'))).key,'2026-W51');
});
test('Sunday week numbers and displayed ranges match the selected reporting window',()=>{
 const options=getWowWeekOptions('2026-12-17','2026-11-15');
 assert.deepEqual(options.map(w=>w.value),['2026-12-13','2026-12-06','2026-11-29','2026-11-22','2026-11-15']);
 assert.equal(options[0].label,'2026 – Week 51');
 assert.equal(options[0].range,'December 13 – December 19, 2026');
 const windows=getProgressiveWeeklyWindows(options[0].value);
 assert.deepEqual(windows[5],{weekFrom:'2026-11-08',weekTo:'2026-11-14'});
 assert.equal(weeklyBucket(windows[0]).key,options[0].key);
});
test('cross-year weeks have one identity and both years in the displayed date range',()=>{
 const w=getWowWeek('2026-12-27');
 assert.equal(w.key,'2027-W01'); assert.equal(w.range,'December 27, 2026 – January 2, 2027');
 assert.deepEqual(getWowWeek('2027-01-01'),w);
 assert.equal(getWowWeek('2027-01-03').key,'2027-W02');
 assert.equal(getWowWeek('2026-02-30'),null);
});
test('only valid weekly and custom daily selections trigger requests',()=>{
 const t='2026-12-17';
 assert.equal(validateWowDates('weekly','2026-12-13','','',t),'');
 assert.notEqual(validateWowDates('weekly','2026-12-20','','',t),'');
 assert.equal(validateWowDates('custom','','2026-12-17','2026-12-17',t),'');
 for(const [from,to] of [['2026-12-17',''],['2026-02-30','2026-03-01'],['2026-12-17','2026-12-16'],['2026-12-17','2026-12-18']]) assert.notEqual(validateWowDates('custom','',from,to,t),'');
 assert.notEqual(validateWowDates('monthly','2026-12-13','','',t),'');
});
