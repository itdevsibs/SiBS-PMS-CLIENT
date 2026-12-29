import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { callCount } from "@/components/modules/kpi/callRate.js";
import { getCallAxisTicks } from "@/components/modules/kpi/callKpiDashboardUtils.js";

function formatNumber(value, digits = 0) {
  if (callCount(value) === null) return "--";
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: digits });
}

function formatDayTick(item) {
  const key = String(item?.key || "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (match) {
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    const weekday = date.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    const monthDay = date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
    return {
      weekday,
      monthDay,
      fullLabel: `${weekday}, ${monthDay}`,
      iso: key,
    };
  }
  const fallback = String(item?.label || key || "--");
  return {
    weekday: fallback,
    monthDay: "",
    fullLabel: fallback,
    iso: key,
  };
}

function buildLinePath(points) {
  let d = "";
  let inSegment = false;
  for (const pt of points) {
    if (pt.value === null) {
      inSegment = false;
      continue;
    }
    d += `${inSegment ? " L " : "M "}${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`;
    inSegment = true;
  }
  return d.trim();
}

function buildAreaPath(points, baseY) {
  const validSegments = [];
  let current = [];
  for (const pt of points) {
    if (pt.value === null) {
      if (current.length > 0) {
        validSegments.push(current);
        current = [];
      }
    } else {
      current.push(pt);
    }
  }
  if (current.length > 0) validSegments.push(current);

  return validSegments
    .filter((seg) => seg.length >= 2)
    .map((seg) => {
      const line = seg
        .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
        .join(" ");
      const last = seg[seg.length - 1];
      const first = seg[0];
      return `${line} L ${last.x.toFixed(2)} ${baseY.toFixed(2)} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`;
    })
    .join(" ");
}

/**
 * Reusable interactive multi-series per-day SVG line graph.
 *
 * Props:
 * - title: Header title string
 * - data: Array of daily items ({ key, label?, [seriesId]: number|null, tooltipRates?: [{ label, valueText, colorClass }] })
 * - seriesConfig: Array of { id, label, shortLabel, color, strokeWidth?, dashArray? }
 * - isLoading, error, emptyMessage, periodLabel, dateFrom, dateTo, filterNote
 */
export default function DailyBreakdownLineChart({
  title = "Daily Breakdown",
  data = [],
  seriesConfig = [],
  isLoading = false,
  error = null,
  emptyMessage = "No per-day breakdown records available for this period.",
  periodLabel = "",
  dateFrom = "",
  dateTo = "",
  filterNote = null,
}) {
  const [hiddenSeries, setHiddenSeries] = useState({});
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const chartContainerRef = useRef(null);
  const [containerSize, setContainerSize] = useState({ width: 860, height: 280 });

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return undefined;

    const updateSize = () => {
      const width = Math.max(320, Math.floor(el.clientWidth));
      const height = Math.max(200, Math.floor(el.clientHeight));
      setContainerSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isLoading, error, data.length]);

  const normalized = useMemo(() => {
    if (!Array.isArray(data)) return [];
    return data.map((item, idx) => ({
      ...item,
      key: item?.key || `day-${idx}`,
      ...formatDayTick(item),
    }));
  }, [data]);

  const activeConfigs = useMemo(
    () => seriesConfig.filter((s) => !hiddenSeries[s.id]),
    [seriesConfig, hiddenSeries],
  );

  const toggleSeries = (id) => {
    setHiddenSeries((prev) => {
      const currentlyHidden = Boolean(prev[id]);
      const currentlyVisibleCount = seriesConfig.filter((s) => !prev[s.id]).length;
      if (!currentlyHidden && currentlyVisibleCount <= 1) return prev;
      return { ...prev, [id]: !currentlyHidden };
    });
  };

  const maxValue = useMemo(() => {
    const vals = [];
    for (const day of normalized) {
      for (const cfg of activeConfigs) {
        const v = callCount(day[cfg.id]);
        if (v !== null) vals.push(v);
      }
    }
    return vals.length ? Math.max(1, ...vals) : 10;
  }, [normalized, activeConfigs]);

  const axisTicks = useMemo(() => getCallAxisTicks(maxValue, 5), [maxValue]);
  const axisMax = Math.max(1, axisTicks[0] || maxValue);

  // SVG coordinate system matched to actual pixel dimensions (no text/circle distortion)
  const marginTop = 18;
  const marginBottom = 42;
  const marginLeft = 56;
  const marginRight = 24;
  const viewHeight = containerSize.height;
  const plotHeight = Math.max(120, viewHeight - marginTop - marginBottom);

  const pointCount = normalized.length;
  const minStepWidth = pointCount > 14 ? 58 : 76;
  const minRequiredWidth =
    marginLeft + marginRight + Math.max(1, pointCount - 1) * minStepWidth + 24;
  const viewWidth = Math.max(containerSize.width, minRequiredWidth);
  const plotWidth = Math.max(120, viewWidth - marginLeft - marginRight);

  const getX = (index) => {
    if (pointCount <= 1) return marginLeft + plotWidth / 2;
    return marginLeft + (index / (pointCount - 1)) * plotWidth;
  };

  const seriesPaths = useMemo(() => {
    const computeX = (index) => {
      if (pointCount <= 1) return marginLeft + plotWidth / 2;
      return marginLeft + (index / (pointCount - 1)) * plotWidth;
    };
    const computeY = (value) => {
      const clamped = Math.max(0, Number(value || 0));
      return marginTop + plotHeight - (clamped / axisMax) * plotHeight;
    };

    return activeConfigs.map((cfg) => {
      const points = normalized.map((day, idx) => {
        const val = callCount(day[cfg.id]);
        return {
          index: idx,
          value: val,
          x: computeX(idx),
          y: val === null ? null : computeY(val),
        };
      });
      return {
        ...cfg,
        points,
        linePath: buildLinePath(points),
        areaPath: buildAreaPath(points, marginTop + plotHeight),
      };
    });
  }, [activeConfigs, normalized, pointCount, axisMax, plotWidth, plotHeight]);

  const hoveredDay = hoveredIndex !== null ? normalized[hoveredIndex] : null;
  const hoveredXPercent =
    hoveredIndex !== null && pointCount > 0
      ? (getX(hoveredIndex) / viewWidth) * 100
      : 50;

  return (
    <div className="flex-1 min-h-0 flex flex-col rounded border border-slate-200 bg-white shadow-2xs overflow-hidden">
      {/* Header + Interactive Series Legend */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h3 className="m-0 text-[11px] font-black uppercase tracking-wider text-[#103B63]">
            {title}
          </h3>
          {periodLabel ? (
            <span className="rounded bg-[#103B63]/10 px-2 py-0.5 text-[10px] font-bold text-[#103B63]">
              {periodLabel}
            </span>
          ) : null}
          {dateFrom && dateTo ? (
            <span className="text-[10.5px] font-semibold text-slate-400">
              {dateFrom === dateTo ? dateFrom : `${dateFrom} to ${dateTo}`}
            </span>
          ) : null}
          {filterNote ? (
            <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200/80 rounded px-1.5 py-0.5">
              {filterNote}
            </span>
          ) : null}
        </div>

        {/* Clickable Legend Toggles */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Toggle chart series">
          {seriesConfig.map((cfg) => {
            const isActive = !hiddenSeries[cfg.id];
            return (
              <button
                key={cfg.id}
                type="button"
                onClick={() => toggleSeries(cfg.id)}
                title={isActive ? `Hide ${cfg.label}` : `Show ${cfg.label}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold transition-all cursor-pointer ${
                  isActive
                    ? "border-slate-300 bg-white text-slate-800 shadow-2xs"
                    : "border-slate-200 bg-slate-100/80 text-slate-400 line-through opacity-70 hover:opacity-100"
                }`}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: isActive ? cfg.color : "#94a3b8" }}
                />
                <span>{cfg.shortLabel || cfg.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart Body */}
      <div
        ref={chartContainerRef}
        className="relative flex-1 min-h-[220px] flex flex-col justify-center overflow-x-auto overflow-y-hidden px-2 py-2"
      >
        {isLoading ? (
          <div className="flex h-full w-full flex-col justify-between px-4 py-3 animate-pulse">
            <div className="flex-1 flex flex-col justify-between">
              {[0, 1, 2, 3, 4].map((row) => (
                <div key={row} className="flex items-center gap-3">
                  <div className="h-2.5 w-9 rounded bg-slate-200" />
                  <div className="h-px flex-1 bg-slate-200" />
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-around pl-12">
              {[0, 1, 2, 3, 4, 5, 6].map((col) => (
                <div key={col} className="h-2.5 w-10 rounded bg-slate-200" />
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="flex items-center gap-2 rounded border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          </div>
        ) : normalized.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-xs font-semibold text-slate-500">
            {emptyMessage}
          </div>
        ) : (
          <div
            className="relative h-full min-h-[200px]"
            style={{ width: `${viewWidth}px`, height: `${viewHeight}px` }}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <svg
              width={viewWidth}
              height={viewHeight}
              viewBox={`0 0 ${viewWidth} ${viewHeight}`}
              className="block overflow-visible select-none"
              role="img"
              aria-label={title}
            >
              <defs>
                {seriesPaths.slice(0, 1).map((sp) => (
                  <linearGradient key={`grad-${sp.id}`} id={`daily-area-${sp.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={sp.color} stopOpacity="0.14" />
                    <stop offset="100%" stopColor={sp.color} stopOpacity="0.01" />
                  </linearGradient>
                ))}
              </defs>

              {/* Horizontal Gridlines + Y-Axis Labels */}
              {axisTicks.map((tick, idx) => {
                const y = marginTop + (idx / Math.max(1, axisTicks.length - 1)) * plotHeight;
                const isBaseline = idx === axisTicks.length - 1;
                return (
                  <g key={`y-${tick}-${idx}`}>
                    <line
                      x1={marginLeft}
                      x2={viewWidth - marginRight}
                      y1={y}
                      y2={y}
                      stroke={isBaseline ? "#cbd5e1" : "#e2e8f0"}
                      strokeWidth={isBaseline ? 1.2 : 1}
                      strokeDasharray={isBaseline ? undefined : "3 3"}
                    />
                    <text
                      x={marginLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 text-[10.5px] font-bold"
                    >
                      {formatNumber(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Y-Axis Vertical Line */}
              <line
                x1={marginLeft}
                x2={marginLeft}
                y1={marginTop}
                y2={marginTop + plotHeight}
                stroke="#cbd5e1"
                strokeWidth="1.2"
              />

              {/* Subtle Area Fill under the top-most active series */}
              {seriesPaths[0]?.areaPath ? (
                <path
                  d={seriesPaths[0].areaPath}
                  fill={`url(#daily-area-${seriesPaths[0].id})`}
                />
              ) : null}

              {/* Vertical Hover Guide Line */}
              {hoveredIndex !== null ? (
                <line
                  x1={getX(hoveredIndex)}
                  x2={getX(hoveredIndex)}
                  y1={marginTop}
                  y2={marginTop + plotHeight}
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                />
              ) : null}

              {/* Series Lines */}
              {seriesPaths.map((sp) => (
                <g key={sp.id}>
                  {sp.linePath ? (
                    <path
                      d={sp.linePath}
                      fill="none"
                      stroke={sp.color}
                      strokeWidth={sp.strokeWidth || 2.25}
                      strokeDasharray={sp.dashArray}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : null}

                  {/* Data Point Nodes */}
                  {sp.points.map((pt) => {
                    if (pt.value === null || pt.y === null) return null;
                    const isHovered = hoveredIndex === pt.index;
                    return (
                      <circle
                        key={`${sp.id}-${pt.index}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 5.2 : 3.4}
                        fill="#ffffff"
                        stroke={sp.color}
                        strokeWidth={isHovered ? 2.6 : 2}
                        className="transition-all duration-150"
                      />
                    );
                  })}
                </g>
              ))}

              {/* X-Axis Day Labels */}
              {normalized.map((day, idx) => {
                const x = getX(idx);
                const isHovered = hoveredIndex === idx;
                return (
                  <g key={`x-${day.key}`}>
                    <text
                      x={x}
                      y={marginTop + plotHeight + 16}
                      textAnchor="middle"
                      className={`text-[10.5px] font-extrabold ${
                        isHovered ? "fill-[#103B63]" : "fill-slate-700"
                      }`}
                    >
                      {day.weekday}
                    </text>
                    {day.monthDay ? (
                      <text
                        x={x}
                        y={marginTop + plotHeight + 29}
                        textAnchor="middle"
                        className={`text-[9.5px] font-semibold ${
                          isHovered ? "fill-[#103B63]" : "fill-slate-400"
                        }`}
                      >
                        {day.monthDay}
                      </text>
                    ) : null}
                  </g>
                );
              })}

              {/* Interactive Hover Hit Bands per Day */}
              {normalized.map((day, idx) => {
                const x = getX(idx);
                const bandWidth =
                  pointCount <= 1 ? plotWidth : plotWidth / Math.max(1, pointCount - 1);
                const rectX = Math.max(marginLeft - 10, x - bandWidth / 2);
                const rectWidth = Math.min(viewWidth - marginRight + 10 - rectX, bandWidth);
                return (
                  <rect
                    key={`hit-${day.key}`}
                    x={rectX}
                    y={marginTop}
                    width={Math.max(16, rectWidth)}
                    height={plotHeight + marginBottom}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoveredIndex(idx)}
                  />
                );
              })}
            </svg>

            {/* Floating Hover Tooltip */}
            {hoveredDay ? (
              <div
                className={`pointer-events-none absolute top-2 z-30 w-60 rounded-lg border border-slate-200 bg-white/95 p-2.5 shadow-lg backdrop-blur-xs transition-all duration-100 ${
                  hoveredXPercent > 62 ? "-translate-x-full -ml-3" : "ml-3"
                }`}
                style={{
                  left: `${Math.min(94, Math.max(6, hoveredXPercent))}%`,
                }}
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-xs font-black text-[#103B63]">
                    {hoveredDay.fullLabel}
                  </span>
                  {hoveredDay.iso && hoveredDay.iso !== hoveredDay.fullLabel ? (
                    <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                      {hoveredDay.iso}
                    </span>
                  ) : null}
                </div>

                <div className="mt-1.5 space-y-1 text-[11px]">
                  {seriesConfig.map((cfg) => {
                    const isVisible = !hiddenSeries[cfg.id];
                    return (
                      <div
                        key={cfg.id}
                        className={`flex items-center justify-between gap-2 ${
                          isVisible ? "" : "opacity-45"
                        }`}
                      >
                        <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                          <span
                            className="inline-block h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: cfg.color }}
                          />
                          {cfg.label}
                        </span>
                        <span className="font-extrabold text-[#103B63] tabular-nums">
                          {formatNumber(hoveredDay[cfg.id])}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {Array.isArray(hoveredDay.tooltipRates) && hoveredDay.tooltipRates.length > 0 ? (
                  <div
                    className="mt-2 grid gap-1 border-t border-slate-100 pt-1.5 text-center"
                    style={{
                      gridTemplateColumns: `repeat(${hoveredDay.tooltipRates.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {hoveredDay.tooltipRates.map((rateItem) => (
                      <div key={rateItem.label} className="rounded bg-slate-50 px-1 py-0.5">
                        <div className="text-[8.5px] font-bold uppercase text-slate-400 truncate">
                          {rateItem.label}
                        </div>
                        <div
                          className={`text-[10.5px] font-extrabold tabular-nums ${
                            rateItem.colorClass || "text-[#103B63]"
                          }`}
                        >
                          {rateItem.valueText}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Subtle Footer Hint */}
      {!isLoading && !error && normalized.length > 0 ? (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-1 text-[10px] font-medium text-slate-400">
          <span>Hover over any day to inspect exact counts and rates</span>
          <span>Click legend pills above to isolate metrics &amp; auto-scale the Y-axis</span>
        </div>
      ) : null}
    </div>
  );
}
