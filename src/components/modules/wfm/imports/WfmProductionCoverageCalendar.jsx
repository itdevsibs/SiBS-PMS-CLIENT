import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  Layers,
} from "lucide-react";
import { calendarMonthShift, manilaDateKey } from "./WfmImportCalendar";
import {
  buildMonthCalendarCells,
  computeCoverageSummaryMetrics,
  resolveCoverageDayStatus,
} from "@/lib/wfm-production-coverage-utils";

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

const STATUS_STYLES = {
  complete: {
    cellBg: "bg-emerald-50/45 hover:bg-emerald-50/80",
    pill: "bg-emerald-600 text-white",
    dot: "bg-emerald-500",
    label: "Complete",
  },
  partial: {
    cellBg: "bg-amber-50/45 hover:bg-amber-50/85",
    pill: "bg-amber-500 text-white",
    dot: "bg-amber-500",
    label: "Partial",
  },
  missing: {
    cellBg: "bg-rose-50/50 hover:bg-rose-50/90",
    pill: "bg-rose-600 text-white",
    dot: "bg-rose-500",
    label: "Missing",
  },
  future: {
    cellBg: "bg-slate-50/60 hover:bg-slate-100/70",
    pill: "bg-slate-200/80 text-slate-500",
    dot: "bg-slate-300",
    label: "Future",
  },
};

export default function WfmProductionCoverageCalendar({
  month,
  onMonthChange,
  selectedDay,
  onSelectDay,
  coverageData = null,
  loading = false,
  error = "",
}) {
  const [highlightGapsOnly, setHighlightGapsOnly] = useState(false);

  const { cells, title } = useMemo(() => buildMonthCalendarCells(month), [month]);

  const today = coverageData?.range?.today || manilaDateKey();
  const daysMap = coverageData?.days || {};
  const expectedTypes = useMemo(
    () => coverageData?.expectedReportTypes || [],
    [coverageData?.expectedReportTypes],
  );
  const labelByKey = useMemo(
    () => new Map(expectedTypes.map((type) => [type.key, type.label])),
    [expectedTypes],
  );
  const metrics = useMemo(() => computeCoverageSummaryMetrics(coverageData), [coverageData]);
  const summary = metrics;

  const singleTypeMode = expectedTypes.length === 1;
  const { daysWithGaps, totalMissingSlots } = metrics;

  const handleMonthPickerChange = (event) => {
    const nextMonth = event.target.value;
    if (/^\d{4}-\d{2}$/.test(nextMonth)) {
      onMonthChange(nextMonth);
    }
  };

  return (
    <div className="mt-3 flex-1 flex flex-col min-h-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_8px_28px_rgba(15,47,77,0.06)]">
      {/* Header: Month title, Month/Year switcher, Highlight Gaps toggle */}
      <div className="flex flex-col gap-2.5 border-b border-slate-100 p-4 sm:p-5 pb-3 shrink-0">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="m-0 text-base font-black text-sibs-primary-1 leading-tight">
                {title}
              </h3>
              <span className="inline-flex items-center rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-[#0b3b68]">
                Production Date Coverage
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 font-medium">
              {loading
                ? "Checking raw data coverage by production date…"
                : singleTypeMode
                ? `Tracking ${expectedTypes[0].label} (${expectedTypes[0].cadence}) across ${summary.elapsedDays} elapsed days`
                : `Tracking ${expectedTypes.length} raw data types across ${summary.elapsedDays} elapsed days`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Highlight Gaps Only toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={highlightGapsOnly}
              onClick={() => setHighlightGapsOnly((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold shadow-2xs transition cursor-pointer ${
                highlightGapsOnly
                  ? "border-rose-300 bg-rose-50 text-rose-800"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
              }`}
              title="Dim complete days to isolate missing or partial dates"
            >
              <Filter className={`h-3.5 w-3.5 ${highlightGapsOnly ? "text-rose-600" : "text-slate-400"}`} />
              <span>Highlight Gaps Only</span>
            </button>

            {/* Month switcher: < Prev, Month/Year picker, Next >, Today */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-xs hover:border-[#0b3b68] hover:bg-slate-50 hover:text-[#0b3b68] transition active:scale-95 cursor-pointer"
                onClick={() => onMonthChange(calendarMonthShift(month, -1))}
                aria-label="Previous month"
              >
                <ChevronLeft size={18} strokeWidth={2.5} />
              </button>
              <input
                type="month"
                value={month}
                onChange={handleMonthPickerChange}
                aria-label="Select month and year"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-700 shadow-xs outline-none focus:border-[#0b3b68] cursor-pointer"
              />
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-xs hover:border-[#0b3b68] hover:bg-slate-50 hover:text-[#0b3b68] transition active:scale-95 cursor-pointer"
                onClick={() => onMonthChange(calendarMonthShift(month, 1))}
                aria-label="Next month"
              >
                <ChevronRight size={18} strokeWidth={2.5} />
              </button>
              <button
                type="button"
                className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 shadow-xs hover:border-[#0b3b68] hover:bg-slate-50 hover:text-[#0b3b68] transition active:scale-95 cursor-pointer"
                onClick={() => onMonthChange(today.slice(0, 7))}
              >
                Today
              </button>
            </div>
          </div>
        </div>

        {/* Coverage KPI Strip: Complete Days, Days with Gaps, Total Missing Slots */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-800">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              <span>{summary.completeDays} Complete Days</span>
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-bold text-amber-800">
              <AlertTriangle className="h-3 w-3 text-amber-600" />
              <span>{daysWithGaps} Days with Gaps</span>
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-bold text-rose-800">
              <Layers className="h-3 w-3 text-rose-600" />
              <span>{totalMissingSlots} Total Missing Slots</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[10.5px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <i className="h-2 w-2 rounded-full bg-emerald-500" />
              Complete
            </span>
            {!singleTypeMode && (
              <span className="inline-flex items-center gap-1">
                <i className="h-2 w-2 rounded-full bg-amber-500" />
                Partial
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <i className="h-2 w-2 rounded-full bg-rose-500" />
              Missing
            </span>
            <span className="inline-flex items-center gap-1">
              <i className="h-2 w-2 rounded-full bg-slate-300" />
              Future
            </span>
          </div>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mx-4 mt-2 text-xs text-rose-700 shrink-0">
          {error}
        </p>
      ) : null}

      {/* Mobile Vertical Agenda View */}
      <div className="flex-1 min-h-[300px] overflow-y-auto sibs-scrollbar divide-y divide-slate-100 sm:hidden">
        {cells.filter(Boolean).map((day) => {
          const data = daysMap[day];
          const status = resolveCoverageDayStatus(day, data, today);
          const style = STATUS_STYLES[status] || STATUS_STYLES.missing;
          const active = day === selectedDay;
          const dimmed = highlightGapsOnly && (status === "complete" || status === "future");
          const dayNum = Number(day.slice(-2));
          const weekdayName = WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()];
          const coveredCount = data?.coveredCount ?? 0;
          const expectedCount = data?.expectedCount ?? expectedTypes.length;
          const missingLabels = (data?.missingTypes || []).map((k) => labelByKey.get(k) || k);

          return (
            <button
              type="button"
              key={`cov-mobile-${day}`}
              onClick={() => onSelectDay(day, data)}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition cursor-pointer ${
                active ? "bg-blue-50/90 ring-1 ring-inset ring-blue-500" : style.cellBg
              } ${dimmed ? "opacity-35" : ""}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-lg font-bold ${
                    day === today
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-white border border-slate-200 text-slate-700"
                  }`}
                >
                  <span className="text-[9px] uppercase leading-none font-semibold opacity-70">
                    {weekdayName}
                  </span>
                  <span className="text-xs leading-none mt-0.5">{dayNum}</span>
                </div>
                <div className="min-w-0">
                  <p className="m-0 text-xs font-bold text-slate-800">
                    {weekdayName}, {day}
                  </p>
                  <p className="m-0 text-[11px] text-slate-500 truncate">
                    {status === "future"
                      ? "Upcoming production date"
                      : singleTypeMode
                      ? status === "complete"
                        ? `Covered (${(data?.coveredTypes?.[0]?.rowCount || 0).toLocaleString()} rows)`
                        : "No Data"
                      : missingLabels.length > 0
                      ? `Missing: ${missingLabels.slice(0, 2).join(", ")}${missingLabels.length > 2 ? ` +${missingLabels.length - 2}` : ""}`
                      : `All ${expectedCount} types covered`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {data?.failedAttempts?.length > 0 && (
                  <span
                    className="inline-flex items-center gap-0.5 rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[9px] font-bold text-amber-800"
                    title="Failed upload attempted"
                  >
                    <AlertCircle className="h-2.5 w-2.5" />
                    <span>Failed</span>
                  </span>
                )}
                <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${style.pill}`}>
                  {status === "future"
                    ? "Future"
                    : singleTypeMode
                    ? status === "complete"
                      ? "Covered"
                      : "No Data"
                    : `${coveredCount}/${expectedCount}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Desktop/Tablet 7-Day Grid View */}
      <div className="hidden sm:flex flex-1 min-h-0 flex-col bg-slate-200 overflow-hidden">
        <div className="grid grid-cols-7 bg-[#042c51] text-white shrink-0 border-b border-[#032240] divide-x divide-blue-900/60">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-2.5 text-center text-[10px] sm:text-[11px] font-extrabold tracking-[0.14em] text-white/95"
            >
              {day}
            </div>
          ))}
        </div>

        <div
          className="flex-1 grid grid-cols-7 auto-rows-fr gap-px bg-slate-200 min-h-0 h-full"
          aria-label={`${title} production coverage calendar`}
        >
          {cells.map((day, index) => {
            if (!day) {
              return <div key={`cov-empty-${index}`} className="h-full bg-slate-50/80" aria-hidden="true" />;
            }

            const data = daysMap[day];
            const status = resolveCoverageDayStatus(day, data, today);
            const style = STATUS_STYLES[status] || STATUS_STYLES.missing;
            const active = day === selectedDay;
            const isToday = day === today;
            const dimmed = highlightGapsOnly && (status === "complete" || status === "future");
            const coveredCount = data?.coveredCount ?? 0;
            const expectedCount = data?.expectedCount ?? expectedTypes.length;
            const missingLabels = (data?.missingTypes || []).map((k) => labelByKey.get(k) || k);
            const failedCount = data?.failedAttempts?.length ?? 0;
            const singleRowCount = singleTypeMode ? data?.coveredTypes?.[0]?.rowCount || 0 : 0;

            const hoverTooltip =
              status === "future"
                ? `${day}: Upcoming production date`
                : missingLabels.length > 0
                ? `${day} — Missing: ${missingLabels.join(", ")}`
                : `${day} — All ${expectedCount} expected types covered`;

            return (
              <button
                type="button"
                key={day}
                onClick={() => onSelectDay(day, data)}
                title={hoverTooltip}
                aria-pressed={active}
                aria-label={hoverTooltip}
                className={`group relative flex h-full min-h-[96px] flex-col p-2 text-left transition duration-150 sm:p-2.5 cursor-pointer ${
                  active
                    ? "bg-blue-50/90 ring-2 ring-inset ring-blue-500 z-10"
                    : style.cellBg
                } ${dimmed ? "opacity-35 hover:opacity-80" : ""}`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span
                    className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold ${
                      active
                        ? "bg-blue-600 text-white"
                        : status === "future"
                        ? "text-slate-400"
                        : "text-slate-800"
                    }`}
                  >
                    {Number(day.slice(-2))}
                  </span>

                  <div className="flex items-center gap-1">
                    {isToday && (
                      <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-blue-700">
                        Today
                      </span>
                    )}
                    <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                  </div>
                </div>

                <div className="mt-auto w-full pt-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    {status === "future" ? (
                      <span className="text-[9.5px] font-semibold text-slate-400">—</span>
                    ) : singleTypeMode ? (
                      <span className={`inline-flex rounded-md px-1.5 py-0.5 text-[9px] leading-none font-bold shadow-2xs ${style.pill}`}>
                        {status === "complete"
                          ? `Covered (${singleRowCount.toLocaleString()})`
                          : "No Data"}
                      </span>
                    ) : (
                      <span className={`inline-flex rounded-md px-1.5 py-0.5 text-[9px] leading-none font-bold shadow-2xs ${style.pill}`}>
                        {status === "missing"
                          ? "No Data"
                          : `${coveredCount}/${expectedCount}`}
                      </span>
                    )}

                    {failedCount > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded bg-amber-100 border border-amber-300/80 px-1 py-0.5 text-[8.5px] font-bold text-amber-800"
                        title={`${failedCount} failed upload attempt(s) for this date`}
                      >
                        <AlertCircle className="h-2.5 w-2.5 shrink-0 text-amber-700" />
                        <span>{failedCount}</span>
                      </span>
                    )}
                  </div>

                  {/* Up to 2 compact missing-type chips */}
                  {!singleTypeMode && status !== "future" && missingLabels.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 overflow-hidden">
                      {missingLabels.slice(0, 2).map((label) => (
                        <span
                          key={label}
                          className="max-w-full truncate rounded border border-rose-200/80 bg-white/85 px-1 py-0.2 text-[8.5px] font-semibold text-rose-800 leading-tight"
                        >
                          {label}
                        </span>
                      ))}
                      {missingLabels.length > 2 && (
                        <span className="text-[8.5px] font-bold text-rose-700">
                          +{missingLabels.length - 2}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
