// Attendance Sheet display only. Kronos SQL timestamps are Manila wall-clock
// values; explicit ISO offsets are converted to Manila, never browser local time.
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000; // UTC+08:00 for current reporting dates.
const DAY_MS = 86400000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TIME_PATTERN = '(\\d{1,2}):(\\d{2})(?::(\\d{2}))?';
const TIME_ONLY = new RegExp(`^${TIME_PATTERN}$`);
const DATE_TIME = new RegExp(`^(\\d{4})-(\\d{2})-(\\d{2})[ T]${TIME_PATTERN}(?:\\.\\d{1,9})?([Zz]|[+-]\\d{2}:?\\d{2})?$`);

function dateEpoch(year, month, day) {
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const epoch = Date.UTC(year, month - 1, day);
  const date = new Date(epoch);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? epoch : null;
}

function clockSeconds(hour, minute, second = 0) {
  const h = Number(hour), m = Number(minute), s = Number(second);
  return h >= 0 && h < 24 && m >= 0 && m < 60 && s >= 0 && s < 60 ? h * 3600 + m * 60 + s : null;
}

function parse(value) {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  const time = raw.match(TIME_ONLY);
  if (time) {
    const seconds = clockSeconds(...time.slice(1));
    return seconds == null ? null : { seconds, day: null };
  }
  const match = raw.match(DATE_TIME);
  if (!match) return null;
  const [, y, m, d, h, min, sec, zone] = match;
  const day = dateEpoch(Number(y), Number(m), Number(d));
  const seconds = clockSeconds(h, min, sec);
  if (day == null || seconds == null || (y === '1970' && m === '01' && d === '01' && seconds === 0)) return null;
  let wall = day + seconds * 1000;
  if (zone) {
    let offset = 0;
    if (zone.toUpperCase() !== 'Z') {
      const digits = zone.slice(1).replace(':', '');
      const hours = Number(digits.slice(0, 2)), minutes = Number(digits.slice(2));
      if (hours > 23 || minutes > 59) return null;
      offset = (zone[0] === '-' ? -1 : 1) * (hours * 60 + minutes) * 60000;
    }
    wall += MANILA_OFFSET_MS - offset;
    if (wall === MANILA_OFFSET_MS) return null; // Unix epoch placeholder.
  }
  const wallDay = Math.floor(wall / DAY_MS) * DAY_MS;
  return { day: wallDay, seconds: (wall - wallDay) / 1000 };
}

function formatClock(seconds, includeSeconds) {
  const h = Math.floor(seconds / 3600);
  const m = String(Math.floor(seconds % 3600 / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  return `${h % 12 || 12}:${m}${includeSeconds ? `:${s}` : ''} ${h >= 12 ? 'PM' : 'AM'}`;
}

// Schedule cells keep minute precision; punch cells retain the actual date and seconds.
export function formatAttendanceTime(value, { punch = false } = {}) {
  if (typeof value === 'string' && value.trim() === 'Rest Day') return 'Rest Day';
  const parsed = parse(value);
  if (!parsed) return '—';
  const time = formatClock(parsed.seconds, punch);
  if (parsed.day == null) return time;
  const date = new Date(parsed.day);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()} · ${time}`;
}

export function formatAttendanceDuration(seconds) {
  if (!Number.isSafeInteger(seconds) || seconds < 0) return '—';
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
  return [h && `${h}h`, m && `${m}m`, s && `${s}s`].filter(Boolean).join(' ') || '0s';
}

function scheduleBounds(row) {
  const match = typeof row.workDate === 'string' && row.workDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const day = dateEpoch(...match.slice(1).map(Number));
  const start = parse(row.scheduleIn), end = parse(row.scheduleOut);
  if (day == null || !start || !end || (start.day != null && start.day !== day)) return null;
  const startMs = day + start.seconds * 1000;
  // Only infer overnight rollover for an undated schedule end, not for a dated punch.
  const endDay = end.day ?? (end.seconds < start.seconds ? day + DAY_MS : day);
  const endMs = endDay + end.seconds * 1000;
  if (endMs <= startMs || endMs - startMs >= DAY_MS) return null;
  return { startMs, endMs };
}

function punchWall(value) {
  const parsed = parse(value);
  return parsed?.day == null ? null : parsed.day + parsed.seconds * 1000;
}

// Observed schedule deviations, NOT payroll or KPI violations. Never calculate
// against raw field guesses: normalized sheet rows carry the authoritative flags.
export function getAttendancePunctuality(row, now = new Date()) {
  const result = { login: null, logout: null };
  if (!row || row.attendanceState !== 'PRESENT' || row.scheduleState !== 'WORKING' ||
      row.scheduleMode === 0 || row.scheduleMode === '0' || row.scheduleUnavailable !== false ||
      row.attendanceUnavailable !== false || row.leaveUnavailable === true) return result;
  const bounds = scheduleBounds(row);
  const nowWall = now instanceof Date ? now.getTime() + MANILA_OFFSET_MS : NaN;
  if (!bounds || !Number.isFinite(nowWall)) return result;
  const login = punchWall(row.firstLoginAt), logout = punchWall(row.lastLogoffAt);
  if (login == null || login > nowWall || row.shiftStatus === 'INVALID_SHIFT_RANGE' ||
      (logout != null && (logout <= login || logout > nowWall))) return result;
  if (!['COMPLETE', 'MISSING_LAST_LOGOFF'].includes(row.shiftStatus)) return result;
  if (row.shiftStatus === 'COMPLETE' && logout == null) return result;
  if (row.shiftStatus === 'MISSING_LAST_LOGOFF' && row.lastLogoffAt != null) return result;
  const late = Math.max(0, Math.floor((login - bounds.startMs) / 1000));
  result.login = { kind: late ? 'late' : 'onTime', seconds: late,
    label: late ? `Late by ${formatAttendanceDuration(late)}` : 'On Time' };
  // COMPLETE only means both boundaries exist. A mid-shift logout may not be final.
  if (row.shiftStatus === 'COMPLETE' && logout != null && nowWall >= bounds.endMs) {
    const undertime = Math.max(0, Math.floor((bounds.endMs - logout) / 1000));
    result.logout = { kind: undertime ? 'undertime' : 'completed', seconds: undertime,
      label: undertime ? `Undertime by ${formatAttendanceDuration(undertime)}` : 'Completed Shift' };
  }
  return result;
}
