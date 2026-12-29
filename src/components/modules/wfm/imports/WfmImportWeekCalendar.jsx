import { useMemo, useEffect, useRef } from "react";
import { AlertCircle, CalendarDays, ChevronLeft, ChevronRight, FileCheck2 } from "lucide-react";
import WfmCalendarUploadItem from "./WfmCalendarUploadItem";
import {
  WEEK_SLOT_MAX_VISIBLE,
  formatHourLabel,
  getManilaNowParts,
  getManilaTodayKey,
  getWeekDateKeys,
  groupBatchesForHourlyGrid,
  partitionSlotOverflow,
} from "@/lib/wfm-import-calendar-time";

const WEEKDAYS = [
  { short: "SUN", full: "Sunday" },
  { short: "MON", full: "Monday" },
  { short: "TUE", full: "Tuesday" },
  { short: "WED", full: "Wednesday" },
  { short: "THU", full: "Thursday" },
  { short: "FRI", full: "Friday" },
  { short: "SAT", full: "Saturday" },
];

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export default function WfmImportWeekCalendar({
  selectedDay,
  onSelectDay,
  onSelectBatch,
  days = [],
  batches = [],
  totalsByDate = null,
  truncated = false,
  loading = false,
  error = "",
  onNavigateWeek,
  currentWeekStart, // "YYYY-MM-DD"
}) {
  const hourRowRefs = useRef({});
  const todayStr = useMemo(() => getManilaTodayKey(), []);

  // Pure UTC Sun–Sat week dates (supports cross-month boundaries without local TZ shifts)
  const weekDateKeys = useMemo(
    () => getWeekDateKeys(currentWeekStart || todayStr),
    [currentWeekStart, todayStr],
  );

  const weekDates = useMemo(
    () =>
      weekDateKeys.map((iso, i) => {
        const [year, monthNum, dayNum] = iso.split("-").map(Number);
        return {
          iso,
          dayNum,
          monthNum,
          year,
          dayOfWeek: WEEKDAYS[i],
          isToday: iso === todayStr,
        };
      }),
    [weekDateKeys, todayStr],
  );

  const legacyCounts = useMemo(() => new Map(days.map((day) => [day.date, day])), [days]);

  const grouped = useMemo(
    () => groupBatchesForHourlyGrid(batches, weekDateKeys),
    [batches, weekDateKeys],
  );

  const getDayTotal = (iso) => {
    if (totalsByDate && Object.hasOwn(totalsByDate, iso)) {
      return Number(totalsByDate[iso]) || 0;
    }
    return grouped.totalsByDate[iso] ?? legacyCounts.get(iso)?.batchCount ?? 0;
  };

  const manilaNow = useMemo(() => {
    const parts = getManilaNowParts();
    return {
      ...parts,
      isCurrentWeek: weekDateKeys.includes(todayStr),
    };
  }, [weekDateKeys, todayStr]);

  // Auto-scroll via row ref to the hour before the earliest upload across the week
  useEffect(() => {
    if (loading) return;
    const targetHour =
      grouped.earliestHourOverall !== null && grouped.earliestHourOverall !== undefined
        ? Math.max(0, grouped.earliestHourOverall - 1)
        : manilaNow.isCurrentWeek
        ? Math.max(0, manilaNow.hour - 1)
        : 0;
    const rowEl = hourRowRefs.current[targetHour];
    if (rowEl && typeof rowEl.scrollIntoView === "function") {
      rowEl.scrollIntoView({ block: "start" });
    }
  }, [weekDateKeys, grouped.earliestHourOverall, manilaNow.isCurrentWeek, manilaNow.hour, loading]);

  const weekTitle = useMemo(() => {
    if (weekDates.length === 0) return "";
    const first = weekDates[0];
    const last = weekDates[6];
    const firstMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(
      new Date(`${first.iso}T12:00:00Z`),
    );
    const lastMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(
      new Date(`${last.iso}T12:00:00Z`),
    );

    if (first.year !== last.year) {
      return `${firstMonth} ${first.dayNum}, ${first.year} – ${lastMonth} ${last.dayNum}, ${last.year}`;
    }
    if (firstMonth === lastMonth) {
      return `${firstMonth} ${first.dayNum} – ${last.dayNum}, ${first.year}`;
    }
    return `${firstMonth} ${first.dayNum} – ${lastMonth} ${last.dayNum}, ${last.year}`;
  }, [weekDates]);

  const weekBatchCount = weekDateKeys.reduce((sum, iso) => sum + getDayTotal(iso), 0);

  return (
    <div className="mt-3 flex-1 flex flex-col min-h-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Top Header Controls */}
      <div className="flex flex-col gap-2 border-b border-slate-100 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4 shrink-0 bg-white">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sibs-primary-1/10 text-sibs-primary-1">
            <CalendarDays className="h-4.5 w-4.5" />
          </span>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="m-0 text-sm sm:text-base font-bold text-sibs-primary-1 leading-tight">
              {weekTitle}
            </h3>
            <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              {loading
                ? "Loading…"
                : `${weekBatchCount.toLocaleString()} ${
                    weekBatchCount === 1 ? "file imported this week" : "files imported this week"
                  }`}
            </span>
            {truncated && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                <AlertCircle className="h-3 w-3" />
                Showing first 1,000 uploads
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            onClick={() => onNavigateWeek(-1)}
            aria-label="Previous week"
            title="Previous week"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="h-7.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            onClick={() => onNavigateWeek(0)}
          >
            Today
          </button>
          <button
            type="button"
            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            onClick={() => onNavigateWeek(1)}
            aria-label="Next week"
            title="Next week"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mx-3.5 mt-2 text-xs text-rose-700 shrink-0">
          {error}
        </p>
      ) : null}

      {/* Scrollable Container keeping Header & 24 Flexible Hour Rows aligned */}
      <div className="relative flex-1 min-h-[300px] max-h-[calc(100vh-300px)] overflow-auto bg-white">
        <div className="min-w-[780px]">
          {/* Sticky Week Header */}
          <div className="sticky top-0 z-30 grid grid-cols-[60px_repeat(7,minmax(0,1fr))] border-b border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center justify-center border-r border-slate-200/70 p-2 text-[10px] font-bold text-slate-400">
              GMT+8
            </div>

            {weekDates.map((day) => {
              const isSelected = day.iso === selectedDay;
              const dayTotal = getDayTotal(day.iso);
              const untimedCount = (grouped.untimedByDate[day.iso] || []).length;
              return (
                <div
                  key={day.iso}
                  onClick={() => onSelectDay(day.iso, { batchCount: dayTotal }, null)}
                  className={`flex min-w-0 flex-col items-center justify-center py-2 px-1 text-center cursor-pointer transition-colors border-r border-slate-200/70 last:border-r-0 hover:bg-sky-50/40 ${
                    isSelected ? "bg-sky-50/50" : ""
                  }`}
                >
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      day.isToday ? "text-[#0556bf]" : "text-slate-500"
                    }`}
                  >
                    {day.dayOfWeek.short}
                  </span>
                  <span
                    className={`mt-1 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-all ${
                      day.isToday
                        ? "bg-[#0556bf] text-white shadow-sm ring-2 ring-[#0556bf]/20"
                        : isSelected
                        ? "bg-slate-200 text-slate-800"
                        : "text-slate-800"
                    }`}
                  >
                    {day.dayNum}
                  </span>

                  {dayTotal > 0 && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectDay(day.iso, { batchCount: dayTotal }, null);
                      }}
                      className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700 leading-none hover:bg-emerald-100/80 transition cursor-pointer"
                    >
                      <FileCheck2 className="h-2.5 w-2.5 shrink-0 text-emerald-600" />
                      <span>{dayTotal.toLocaleString()}</span>
                    </button>
                  )}

                  {untimedCount > 0 && (
                    <span className="mt-0.5 text-[9px] font-medium text-slate-400">
                      {untimedCount} untimed
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* 24 Flexible Shared-Grid Hour Rows */}
          {HOURS.map((hour) => (
            <div
              key={hour}
              ref={(el) => {
                hourRowRefs.current[hour] = el;
              }}
              className="grid grid-cols-[60px_repeat(7,minmax(0,1fr))] min-h-14 border-b border-slate-100 group hover:bg-slate-50/30 transition-colors"
            >
              {/* Hour Label */}
              <div className="relative flex items-start justify-end pr-3 pt-1.5 text-[11px] font-medium text-slate-400 select-none border-r border-slate-200/70">
                {formatHourLabel(hour)}
              </div>

              {/* 7 Columns for this hour */}
              {weekDates.map((day) => {
                const isSelected = day.iso === selectedDay;
                const dayTotal = getDayTotal(day.iso);
                const slotBatches = grouped.slotsByDate[day.iso]?.[hour] || [];
                const { visible, overflowCount } = partitionSlotOverflow(
                  slotBatches,
                  WEEK_SLOT_MAX_VISIBLE,
                );
                const showNowLine = day.isToday && manilaNow.hour === hour;

                return (
                  <div
                    key={`${day.iso}-${hour}`}
                    onClick={() => onSelectDay(day.iso, { batchCount: dayTotal }, null)}
                    className={`relative min-w-0 p-1 border-r border-slate-200/50 last:border-r-0 cursor-pointer transition-colors ${
                      isSelected ? "bg-sky-50/20" : ""
                    } hover:bg-sky-50/50`}
                  >
                    {showNowLine && (
                      <div
                        className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                        style={{ top: `${(manilaNow.minute / 60) * 100}%` }}
                      >
                        <div className="h-2 w-2 -translate-x-1 rounded-full bg-rose-500 ring-2 ring-white shadow-xs" />
                        <div className="h-[2px] flex-1 bg-rose-500 shadow-2xs" />
                      </div>
                    )}

                    {visible.length > 0 && (
                      <div className="relative z-10 flex flex-col gap-1 min-w-0">
                        {visible.map((batch) => (
                          <WfmCalendarUploadItem
                            key={batch.id || batch.batchId}
                            batch={batch}
                            variant="week"
                            onSelectBatch={onSelectBatch}
                          />
                        ))}

                        {overflowCount > 0 && (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onSelectDay(day.iso, { batchCount: dayTotal }, hour);
                            }}
                            className="w-full truncate rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-left text-[9.5px] font-bold text-[#0b3b68] hover:bg-sky-100 transition cursor-pointer"
                          >
                            +{overflowCount} more
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Footer info */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[10.5px] text-slate-500 sm:px-4 shrink-0 border-t border-slate-100 bg-white">
        <span>Click a file chip for batch details, +N more for that hour, or an empty slot for all uploads that day.</span>
        <span>Upload times and current time indicator use Philippine time (UTC+8).</span>
      </div>
    </div>
  );
}
