// Attendance Sheet only: report actual verification failures, not leave workflows.
export function getAttendanceVerificationWarning(performance) {
  if (!performance?.incomplete) return null;
  const counts = [
    ['attendance', performance.roleAttendanceFailures ?? performance.attendanceFailures],
    ['schedule', performance.roleScheduleFailures ?? performance.scheduleFailures],
    ['leave', performance.roleLeaveFailures ?? performance.leaveFailures],
  ];
  const failures = counts.filter(([, count]) => Number(count) > 0)
    .map(([source, count]) => `${source} records for ${count} ${Number(count) === 1 ? 'employee' : 'employees'}`);
  if (!failures.length) return null;
  return `Unable to verify ${failures.join('; ')}. Refresh to retry. Unverified records are excluded from confirmed absences.`;
}
