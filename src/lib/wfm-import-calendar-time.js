// Pure Asia/Manila (UTC+8) upload-time utilities for the Day and Week Import Calendars.
// Strictly uses file upload timestamps (createdAt / uploadedAtIso) — never coverage/production dates.

export const MANILA_TIME_ZONE = "Asia/Manila";
export const DAY_SLOT_MAX_VISIBLE = 4;
export const WEEK_SLOT_MAX_VISIBLE = 2;

const manilaPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MANILA_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const manilaTimeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MANILA_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const manilaDateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MANILA_TIME_ZONE,
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function readPart(parts, type) {
  return parts.find((part) => part.type === type)?.value || "";
}

export function formatDateISO(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getManilaTodayKey(now = new Date()) {
  const parts = manilaPartsFormatter.formatToParts(now);
  return `${readPart(parts, "year")}-${readPart(parts, "month")}-${readPart(parts, "day")}`;
}

export function getManilaNowParts(now = new Date()) {
  const parts = manilaPartsFormatter.formatToParts(now);
  const dateKey = `${readPart(parts, "year")}-${readPart(parts, "month")}-${readPart(parts, "day")}`;
  const rawHour = Number(readPart(parts, "hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(readPart(parts, "minute"));
  return { dateKey, hour, minute };
}

function parseDateKeyUtc(dateKeyOrDate) {
  if (typeof dateKeyOrDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateKeyOrDate.trim())) {
    return new Date(`${dateKeyOrDate.trim()}T12:00:00Z`);
  }
  const fallbackKey = dateKeyOrDate instanceof Date ? getManilaTodayKey(dateKeyOrDate) : getManilaTodayKey();
  return new Date(`${fallbackKey}T12:00:00Z`);
}

export function shiftDateKey(dateKey, deltaDays) {
  const d = parseDateKeyUtc(dateKey);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatDateISO(d);
}

/**
 * Returns the Sunday (YYYY-MM-DD) of the Sun–Sat week containing dateKeyOrDate.
 * Uses pure UTC calendar arithmetic so browser timezone never shifts the week.
 */
export function getSundayOfWeek(dateKeyOrDate) {
  const d = parseDateKeyUtc(dateKeyOrDate);
  const dow = d.getUTCDay(); // 0 = Sunday .. 6 = Saturday
  d.setUTCDate(d.getUTCDate() - dow);
  return formatDateISO(d);
}

/**
 * Returns all 7 YYYY-MM-DD keys (Sun–Sat) for the week containing weekStartOrAnyDate.
 */
export function getWeekDateKeys(weekStartOrAnyDate) {
  const sundayKey = getSundayOfWeek(weekStartOrAnyDate);
  return Array.from({ length: 7 }, (_, i) => shiftDateKey(sundayKey, i));
}

export function formatHourLabel(hour) {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

export function formatHourRangeLabel(hour) {
  const h = Number(hour);
  if (!Number.isInteger(h) || h < 0 || h > 23) return "";
  const suffix = h < 12 ? "AM" : "PM";
  const displayHour = h % 12 === 0 ? 12 : h % 12;
  return `${displayHour}:00 ${suffix} – ${displayHour}:59 ${suffix} (GMT+8)`;
}

function extractRawUploadTimestamp(batchOrIso) {
  if (typeof batchOrIso === "string" || batchOrIso instanceof Date) return batchOrIso;
  if (!batchOrIso || typeof batchOrIso !== "object") return null;
  // Strictly read upload timestamp fields — never reportDateFrom / reportDateTo / updatedAt.
  return batchOrIso.createdAt || batchOrIso.uploadedAtIso || batchOrIso.created_at || null;
}

export function toManilaUploadParts(isoTimestamp) {
  const raw = extractRawUploadTimestamp(isoTimestamp);
  if (!raw) return null;

  let parsed;
  if (raw instanceof Date) {
    parsed = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const normalized =
      trimmed.includes("Z") || /[+-]\d{2}:?\d{2}$/.test(trimmed)
        ? trimmed
        : `${trimmed.replace(" ", "T")}+08:00`;
    parsed = new Date(normalized);
  } else {
    return null;
  }

  if (Number.isNaN(parsed.getTime())) return null;

  const parts = manilaPartsFormatter.formatToParts(parsed);
  const dateKey = `${readPart(parts, "year")}-${readPart(parts, "month")}-${readPart(parts, "day")}`;
  const rawHour = Number(readPart(parts, "hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(readPart(parts, "minute"));

  return {
    dateKey,
    hour,
    minute,
    timeLabel: manilaTimeFormatter.format(parsed),
    dateTimeLabel: manilaDateTimeFormatter.format(parsed),
    timestampMs: parsed.getTime(),
  };
}

function getNumericBatchId(batch) {
  const raw = batch?.batchId ?? batch?.id ?? 0;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  const digits = String(raw).replace(/^batch-/, "");
  const num = Number(digits);
  return Number.isFinite(num) ? num : 0;
}

export function sortBatchesByUploadTime(batches = []) {
  return [...batches].sort((a, b) => {
    const aParts = toManilaUploadParts(a);
    const bParts = toManilaUploadParts(b);
    const aMs = aParts ? aParts.timestampMs : Number.POSITIVE_INFINITY;
    const bMs = bParts ? bParts.timestampMs : Number.POSITIVE_INFINITY;
    if (aMs !== bMs) return aMs - bMs;
    return getNumericBatchId(a) - getNumericBatchId(b);
  });
}

export function groupBatchesForHourlyGrid(batches = [], dateKeys = []) {
  const allowedDates = new Set(dateKeys);
  const slotsByDate = {};
  const untimedByDate = {};
  const earliestHourByDate = {};
  const totalsByDate = {};

  for (const key of dateKeys) {
    slotsByDate[key] = {};
    untimedByDate[key] = [];
    earliestHourByDate[key] = null;
    totalsByDate[key] = 0;
  }

  let earliestHourOverall = null;
  const sorted = sortBatchesByUploadTime(batches);

  for (const batch of sorted) {
    const uploadParts = toManilaUploadParts(batch);
    if (!uploadParts) {
      // Defensive bucket: if a batch lacks a valid upload timestamp, place under the
      // first requested date (if any) without inventing an hour.
      const fallbackDate = dateKeys[0];
      if (fallbackDate) {
        untimedByDate[fallbackDate].push(batch);
        totalsByDate[fallbackDate] += 1;
      }
      continue;
    }

    const { dateKey, hour } = uploadParts;
    if (allowedDates.size > 0 && !allowedDates.has(dateKey)) continue;

    if (!slotsByDate[dateKey]) {
      slotsByDate[dateKey] = {};
      untimedByDate[dateKey] = [];
      earliestHourByDate[dateKey] = null;
      totalsByDate[dateKey] = 0;
    }

    if (!slotsByDate[dateKey][hour]) {
      slotsByDate[dateKey][hour] = [];
    }
    slotsByDate[dateKey][hour].push({
      ...batch,
      _uploadParts: uploadParts,
    });
    totalsByDate[dateKey] += 1;

    if (earliestHourByDate[dateKey] === null || hour < earliestHourByDate[dateKey]) {
      earliestHourByDate[dateKey] = hour;
    }
    if (earliestHourOverall === null || hour < earliestHourOverall) {
      earliestHourOverall = hour;
    }
  }

  return {
    slotsByDate,
    untimedByDate,
    earliestHourByDate,
    earliestHourOverall,
    totalsByDate,
  };
}

export function partitionSlotOverflow(slotBatches = [], maxVisible = DAY_SLOT_MAX_VISIBLE) {
  const limit = Math.max(1, Number(maxVisible) || 1);
  if (slotBatches.length <= limit) {
    return { visible: slotBatches, overflowCount: 0 };
  }
  return {
    visible: slotBatches.slice(0, limit),
    overflowCount: slotBatches.length - limit,
  };
}
