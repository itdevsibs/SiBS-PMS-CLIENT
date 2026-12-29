import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAttendanceTime, formatAttendanceDuration, getAttendancePunctuality } from '../src/pages/attendanceSheet/attendanceSheetTime.js';

const ended = new Date('2026-12-08T11:00:00Z'); // 7 PM Manila
const row = (overrides = {}) => ({
  workDate: '2026-12-08', scheduleIn: '09:00:00', scheduleOut: '18:00:00',
  firstLoginAt: '2026-12-08 09:00:00', lastLogoffAt: '2026-12-08 18:00:00',
  scheduleMode: 1, scheduleState: 'WORKING', attendanceState: 'PRESENT',
  scheduleUnavailable: false, attendanceUnavailable: false, shiftStatus: 'COMPLETE', ...overrides,
});
const indicators = (overrides, now = ended) => getAttendancePunctuality(row(overrides), now);
const none = { login: null, logout: null };

test('schedule clocks convert midnight, noon and afternoon to AM/PM', () => {
  for (const [raw, expected] of [['00:00:00','12:00 AM'],['08:00:00','8:00 AM'],['12:00:00','12:00 PM'],['17:00:00','5:00 PM'],['23:59:59','11:59 PM']]) assert.equal(formatAttendanceTime(raw), expected);
});
test('SQL punch timestamps retain actual date and seconds in AM/PM', () => {
  assert.equal(formatAttendanceTime('2026-12-08 13:54:05', {punch:true}), 'Dec 8, 2026 · 1:54:05 PM');
  assert.equal(formatAttendanceTime('2026-12-08 18:00:05', {punch:true}), 'Dec 8, 2026 · 6:00:05 PM');
  assert.equal(formatAttendanceTime('08:51:40', {punch:true}), '8:51:40 AM');
  assert.equal(formatAttendanceTime('2026-12-09 00:00:00', {punch:true}), 'Dec 9, 2026 · 12:00:00 AM');
});
test('explicit offsets and UTC are displayed in Manila with date rollover', () => {
  for (const raw of ['2026-12-08T18:00:05Z','2026-12-08T13:00:05-05:00','2026-12-09T02:00:05+0800']) assert.equal(formatAttendanceTime(raw,{punch:true}), 'Dec 9, 2026 · 2:00:05 AM');
});
test('invalid timestamps and placeholders are not rendered', () => {
  for (const value of [null,undefined,'','—','0000-00-00 00:00:00','1970-01-01 00:00:00','1970-01-01T00:00:00Z','2026-02-30 09:00:00','2026-13-08 09:00:00','25:00:00','12:60:00','12:00:60','2026-12-08 18:00:00garbage','2026-12-08T18:00:00+99:00','2026-12-08','invalid']) assert.equal(formatAttendanceTime(value,{punch:true}), '—',String(value));
  assert.equal(formatAttendanceTime('Rest Day'), 'Rest Day');
});
test('duration formatting preserves seconds without rounding away violations', () => {
  for (const [n,label] of [[0,'0s'],[1,'1s'],[60,'1m'],[95,'1m 35s'],[3600,'1h'],[5430,'1h 30m 30s']]) assert.equal(formatAttendanceDuration(n), label);
});
test('early login and exact login are on time', () => {
  for (const firstLoginAt of ['2026-12-08 08:45:00','2026-12-08 09:00:00']) assert.deepEqual(indicators({firstLoginAt}).login, {kind:'onTime',seconds:0,label:'On Time'});
});
test('one second late is displayed exactly', () => assert.equal(indicators({firstLoginAt:'2026-12-08 09:00:01'}).login.label, 'Late by 1s'));
test('late durations can exceed one hour', () => assert.equal(indicators({firstLoginAt:'2026-12-08 10:30:05'}).login.label, 'Late by 1h 30m 5s'));
test('early logout is undertime with second precision', () => assert.deepEqual(indicators({lastLogoffAt:'2026-12-08 17:42:15'}).logout,{kind:'undertime',seconds:1065,label:'Undertime by 17m 45s'}));
test('exact or later logout reaches the scheduled end', () => {
  for (const lastLogoffAt of ['2026-12-08 18:00:00','2026-12-08 18:15:00']) assert.deepEqual(indicators({lastLogoffAt}).logout,{kind:'completed',seconds:0,label:'Completed Shift'});
});
test('overnight shift compares full dates for login and logout', () => {
  const result = indicators({scheduleIn:'21:00:00',scheduleOut:'06:00:00',firstLoginAt:'2026-12-08 21:15:00',lastLogoffAt:'2026-12-09 05:25:00'}, new Date('2026-12-08T22:00:00Z'));
  assert.equal(result.login.label,'Late by 15m'); assert.equal(result.logout.label,'Undertime by 35m');
});
test('overnight punch after midnight remains attached to original production date', () => {
  const result = indicators({scheduleIn:'21:00:00',scheduleOut:'06:00:00',firstLoginAt:'2026-12-09 00:10:00',lastLogoffAt:'2026-12-09 06:00:00'},new Date('2026-12-08T22:00:00Z'));
  assert.equal(result.login.label,'Late by 3h 10m'); assert.equal(result.logout.kind,'completed');
});
test('explicit schedule dates and offsets are honored', () => {
  const result = indicators({scheduleIn:'2026-12-08T01:00:00Z',scheduleOut:'2026-12-08T10:00:00Z',firstLoginAt:'2026-12-08T01:00:01Z',lastLogoffAt:'2026-12-08T09:59:59Z'});
  assert.equal(result.login.seconds,1); assert.equal(result.logout.seconds,1);
});
test('overnight explicit dates and year rollover are honored', () => {
  const result = indicators({workDate:'2026-12-31',scheduleIn:'2026-12-31 21:00:00',scheduleOut:'2027-01-01 06:00:00',firstLoginAt:'2026-12-31 20:55:00',lastLogoffAt:'2027-01-01 05:59:59'}, new Date('2026-12-31T22:00:00Z'));
  assert.equal(result.login.kind,'onTime'); assert.equal(result.logout.seconds,1);
});
test('missing logout still permits login indicator but no undertime', () => {
  const result = indicators({firstLoginAt:'2026-12-08 09:00:01',lastLogoffAt:null,shiftStatus:'MISSING_LAST_LOGOFF'});
  assert.equal(result.login.seconds,1); assert.equal(result.logout,null);
});
test('missing login or date-less punches do not generate unsupported indicators', () => {
  assert.deepEqual(indicators({firstLoginAt:null,shiftStatus:'MISSING_FIRST_LOGIN'}),none);
  assert.deepEqual(indicators({firstLoginAt:'09:00:00'}),none);
  assert.deepEqual(indicators({lastLogoffAt:'18:00:00'}),none);
});
test('rest days, leave, absent and incomplete attendance are excluded', () => {
  for (const attendanceState of ['REST_DAY','ABSENT','PLANNED_LEAVE','UNPLANNED_LEAVE','PENDING_LEAVE_APPROVAL','LEAVE_COVERAGE_REVIEW','LEAVE_UNAVAILABLE','PENDING','INCOMPLETE','ATTENDANCE_UNAVAILABLE']) assert.deepEqual(indicators({attendanceState}),none);
  assert.deepEqual(indicators({scheduleMode:0}),none);
  assert.deepEqual(indicators({scheduleState:'REST_DAY'}),none);
});
test('missing or unavailable schedule/attendance evidence suppresses both marks', () => {
  for (const overrides of [{scheduleUnavailable:true},{attendanceUnavailable:true},{scheduleUnavailable:undefined},{attendanceUnavailable:undefined},{scheduleState:'NO_SCHEDULE'},{scheduleIn:null},{scheduleOut:'Rest Day'},{workDate:null},{leaveUnavailable:true}]) assert.deepEqual(indicators(overrides),none);
});
test('ongoing shift does not classify temporary logout as undertime', () => {
  const values = {firstLoginAt:'2026-12-08 09:01:00',lastLogoffAt:'2026-12-08 15:00:00'};
  const result = indicators(values,new Date('2026-12-08T08:00:00Z')); // 4 PM
  assert.equal(result.login.seconds,60); assert.equal(result.logout,null);
  assert.equal(indicators(values,new Date('2026-12-08T10:00:00Z')).logout.seconds,10800);
});
test('ongoing overnight shift does not show undertime before next morning', () => {
  const result = indicators({scheduleIn:'21:00:00',scheduleOut:'06:00:00',firstLoginAt:'2026-12-08 21:01:00',lastLogoffAt:'2026-12-09 02:00:00'}, new Date('2026-12-08T19:00:00Z'));
  assert.equal(result.login.seconds,60); assert.equal(result.logout,null);
});
test('invalid ranges, future punches and contradictory boundary status are suppressed', () => {
  for (const overrides of [{lastLogoffAt:'2026-12-08 08:00:00'},{lastLogoffAt:'2026-12-08 09:00:00'},{shiftStatus:'INVALID_SHIFT_RANGE'},{lastLogoffAt:'2026-12-08 20:00:00'},{shiftStatus:'MISSING_LAST_LOGOFF'},{scheduleOut:'09:00:00'},{scheduleOut:'2026-12-07 18:00:00'},{scheduleIn:'2026-12-07 09:00:00'},{workDate:'2026-02-30'}]) assert.deepEqual(indicators(overrides),none);
});
test('Manila results are independent of host timezone', () => {
  const old = process.env.TZ;
  try {
    for (const tz of ['UTC','America/Los_Angeles','Asia/Manila']) {
      process.env.TZ = tz;
      assert.equal(indicators({firstLoginAt:'2026-12-08 09:01:00'}).login.seconds,60);
      assert.equal(formatAttendanceTime('2026-12-08T10:00:05Z',{punch:true}),'Dec 8, 2026 · 6:00:05 PM');
    }
  } finally { if(old===undefined) delete process.env.TZ; else process.env.TZ=old; }
});
