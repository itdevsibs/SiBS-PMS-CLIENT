import { useMemo, useEffect, useRef } from "react";
import { AlertCircle, CalendarDays, ChevronLeft, ChevronRight, FileCheck2 } from "lucide-react";
import WfmCalendarUploadItem from "./WfmCalendarUploadItem";
import {
  DAY_SLOT_MAX_VISIBLE,
  formatHourLabel,
  getManilaNowParts,
  getManilaTodayKey,
  groupBatchesForHourlyGrid,
  partitionSlotOverflow,
} from "@/lib/wfm-import-calendar-time";

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export default function WfmImportDayCalendar({
  selectedDay,
  onSelectDay,
  onSelectBatch,
  days = [],
  batches = [],
  totalsByDate = null,
  truncated = false,
  loading = false,
  error = "",
  currentDay, // "YYYY-MM-DD"
  onNavigateDay,
}) {
  const hourRowRefs = useRef({});
  const todayStr = useMemo(() => getManilaTodayKey(), []);
  const activeDayStr = currentDay || selectedDay || todayStr;

  const dayInfo = useMemo(() => {
    const d = new Date(`${activeDayStr}T12:00:00Z`);
    const dayOfWeekShort = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" })
      .format(d)
      .toUpperCase();
    const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(d);
    const dayNum = d.getUTCDate();
    const year = d.getUTCFullYear();

    return {
      iso: activeDayStr,
      dayNum,
      dayOfWeekShort,
      title: `${monthName} ${dayNum}, ${year}`,
      isToday: activeDayStr === todayStr,
    };
  }, [activeDayStr, todayStr]);

  const legacyDayData = useMemo(
    () => days.find((d) => d.date === activeDayStr),
    [days, activeDayStr],
  );

  const grouped = useMemo(
    () => groupBatchesForHourlyGrid(batches, [activeDayStr]),
    [batches, activeDayStr],
  );

  const daySlots = grouped.slotsByDate[activeDayStr] || {};
  const untimedUploads = grouped.untimedByDate[activeDayStr] || [];
  const earliestHour = grouped.earliestHourByDate[activeDayStr];
  const dayTotalCount =
    totalsByDate && Object.hasOwn(totalsByDate, activeDayStr)
      ? Number(totalsByDate[activeDayStr]) || 0
      : grouped.totalsByDate[activeDayStr] ?? legacyDayData?.batchCount ?? 0;

  const manilaNow = useMemo(() => {
    const parts = getManilaNowParts();
    return {
      ...parts,
      isToday: activeDayStr === todayStr,
    };
  }, [activeDayStr, todayStr]);

  // Auto-scroll to the row before the earliest upload (or active Manila hour when today has no uploads).
  useEffect(() => {
    if (loading) return;
    const targetHour =
      earliestHour !== null && earliestHour !== undefined
        ? Math.max(0, earliestHour - 1)
        : dayInfo.isToday
        ? Math.max(0, manilaNow.hour - 1)
        : 0;
    const rowEl = hourRowRefs.current[targetHour];
    if (rowEl && typeof rowEl.scrollIntoView === "function") {
      rowEl.scrollIntoView({ block: "start" });
    }
  }, [activeDayStr, earliestHour, dayInfo.isToday, manilaNow.hour, loading]);

  const daySummaryPayload = { batchCount: dayTotalCount };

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
              {dayInfo.title}
            </h3>
            <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              {loading
                ? "Loading…"
                : `${dayTotalCount.toLocaleString()} ${
                    dayTotalCount === 1 ? "file imported" : "files imported"
                  }`}
            </span>
            {untimedUploads.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                {untimedUploads.length} without upload time
              </span>
            )}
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
            onClick={() => onNavigateDay(-1)}
            aria-label="Previous day"
            title="Previous day"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="h-7.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            onClick={() => onNavigateDay(0)}
          >
            Today
          </button>
          <button
            type="button"
            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            onClick={() => onNavigateDay(1)}
            aria-label="Next day"
            title="Next day"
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

      {/* Day Header */}
      <div className="grid grid-cols-[60px_1fr] border-b border-slate-200 bg-white shrink-0 shadow-2xs">
        <div className="flex items-center justify-center border-r border-slate-200/70 p-2 text-[10px] font-bold text-slate-400">
          GMT+8
        </div>

        <div
          onClick={() => onSelectDay(dayInfo.iso, daySummaryPayload, null)}
          className="flex items-center gap-3 py-2 px-4 cursor-pointer hover:bg-sky-50/40 transition-colors"
        >
          <div className="flex flex-col items-center">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                dayInfo.isToday ? "text-[#0556bf]" : "text-slate-500"
              }`}
            >
              {dayInfo.dayOfWeekShort}
            </span>
            <span className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold bg-[#0556bf] text-white shadow-sm ring-2 ring-[#0556bf]/20">
              {dayInfo.dayNum}
            </span>
          </div>

          {dayTotalCount > 0 && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onSelectDay(dayInfo.iso, daySummaryPayload, null);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100/70 transition cursor-pointer"
            >
              <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                {dayTotalCount.toLocaleString()} {dayTotalCount === 1 ? "file imported" : "files imported"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Flexible Hourly Time Grid */}
      <div className="relative flex-1 min-h-[300px] max-h-[calc(100vh-320px)] overflow-y-scroll bg-white">
        <div>
          {HOURS.map((hour) => {
            const slotBatches = daySlots[hour] || [];
            const { visible, overflowCount } = partitionSlotOverflow(slotBatches, DAY_SLOT_MAX_VISIBLE);
            const showNowLine = manilaNow.isToday && manilaNow.hour === hour;

            return (
              <div
                key={hour}
                ref={(el) => {
                  hourRowRefs.current[hour] = el;
                }}
                onClick={() => onSelectDay(dayInfo.iso, daySummaryPayload, null)}
                className="grid grid-cols-[60px_1fr] min-h-14 border-b border-slate-100 group hover:bg-slate-50/50 cursor-pointer transition-colors"
              >
                {/* Hour Label */}
                <div className="relative flex items-start justify-end pr-3 pt-1.5 text-[11px] font-medium text-slate-400 select-none border-r border-slate-200/70">
                  {formatHourLabel(hour)}
                </div>

                {/* Flexible Hour Slot Cell */}
                <div className="relative min-w-0 p-1.5 sm:px-2.5 hover:bg-sky-50/20 transition-colors">
                  {showNowLine && (
                    <div
                      className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                      style={{ top: `${(manilaNow.minute / 60) * 100}%` }}
                    >
                      <div className="h-2.5 w-2.5 -translate-x-1.5 rounded-full bg-rose-500 ring-2 ring-white shadow-xs" />
                      <div className="h-[2px] flex-1 bg-rose-500 shadow-2xs" />
                    </div>
                  )}

                  {visible.length > 0 && (
                    <div className="relative z-10 flex flex-col gap-1.5">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                        {visible.map((batch) => (
                          <WfmCalendarUploadItem
                            key={batch.id || batch.batchId}
                            batch={batch}
                            variant="day"
                            onSelectBatch={onSelectBatch}
                          />
                        ))}
                      </div>

                      {overflowCount > 0 && (
                        <div>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onSelectDay(dayInfo.iso, daySummaryPayload, hour);
                            }}
                            className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#0b3b68] hover:bg-sky-100 transition cursor-pointer"
                          >
                            +{overflowCount} more in {formatHourLabel(hour)}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer info */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[10.5px] text-slate-500 sm:px-4 shrink-0 border-t border-slate-100 bg-white">
        <span>Click a file card for batch details, +N more for that hour, or an empty slot for all uploads that day.</span>
        <span>Upload times and current time indicator use Philippine time (UTC+8).</span>
      </div>
    </div>
  );
}
