import test from 'node:test';
import assert from 'node:assert/strict';
import { getAttendanceVerificationWarning } from '../src/pages/attendanceSheet/attendanceSheetStatus.js';

test('pending approvals and coverage review alone never trigger verification warnings',()=>{
  assert.equal(getAttendanceVerificationWarning({incomplete:false,pendingLeaveApproval:3,leaveCoverageReview:2}),null);
  assert.equal(getAttendanceVerificationWarning(undefined),null);
  assert.equal(getAttendanceVerificationWarning({incomplete:true,roleAttendanceFailures:0,roleScheduleFailures:0,roleLeaveFailures:0}),null);
});
test('only nonzero failure counts are presented, with appropriate singular and plural labels',()=>{
  assert.equal(getAttendanceVerificationWarning({incomplete:true,attendanceFailures:0,scheduleFailures:0,leaveFailures:1}),'Unable to verify leave records for 1 employee. Refresh to retry. Unverified records are excluded from confirmed absences.');
  assert.match(getAttendanceVerificationWarning({incomplete:true,attendanceFailures:2,scheduleFailures:1,leaveFailures:0}),/attendance records for 2 employees; schedule records for 1 employee/);
});
test('role-specific counts override global failures, even when the scoped count is zero',()=>{
  const warning=getAttendanceVerificationWarning({incomplete:true,attendanceFailures:3,roleAttendanceFailures:0,scheduleFailures:2,roleScheduleFailures:0,leaveFailures:5,roleLeaveFailures:1});
  assert.match(warning,/leave records for 1 employee/);
  assert.doesNotMatch(warning,/attendance records|schedule records|5 employees/);
});

import { readFileSync } from 'node:fs';
test('pending and unapproved leave have distinct clickable cards, filters and badge colors',()=>{
  const page=readFileSync(new URL('./AttendanceSheetPage.jsx',import.meta.url),'utf8');
  const cards=readFileSync(new URL('./AttendanceSummaryCards.jsx',import.meta.url),'utf8');
  for(const [key,label] of [['pendingLeaveApproval','Pending Leave Approval'],['unapprovedLeave','Unapproved Leave']]){
    assert.ok(page.includes(`value: "${key}", label: "${label}"`));
    assert.ok(cards.includes(`key: "${key}", field: "${key}", label: "${label}"`));
  }
  assert.match(page,/attendanceStatus === "Absent" \|\| attendanceStatus === "Unapproved Leave"\s*\? "bg-rose-100/);
  assert.match(page,/attendanceStatus === "Pending Leave Approval"\s*\? "bg-blue-100/);
  assert.match(cards,/onClick=\{\(\) => toggle\(key\)\}/);
  assert.equal(getAttendanceVerificationWarning({incomplete:false,unapprovedLeave:1}),null);
});
