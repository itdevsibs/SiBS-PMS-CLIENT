import { callRate, callCount } from "./callRate.js";
import { useState } from "react";
import { CheckCircle2, Clock3, Gauge, Loader2, PhoneCall } from "lucide-react";
import { Skeleton } from "@/components/common/ui/Skeleton.jsx";
import KpiChartModal from "./KpiChartModal.jsx";
import AhtDrillDownModalContent from "./AhtDrillDownModalContent.jsx";
import CallsDrillDownModalContent from "./CallsDrillDownModalContent.jsx";
import {
  buildVolumeBarItems,
  convertDurationToSeconds,
  getCallAxisTicks,
  useSyncedHorizontalScroll,
} from "./callKpiDashboardUtils.js";

function formatNumber(value, digits = 0) {
  const number = Number(value || 0);
  return number.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function formatGraphNumber(value, digits = 0) {
  const number = Number(value || 0);
  return digits > 0 ? number.toFixed(digits) : String(Math.round(number));
}

function formatPercent(value) {
  if (callCount(value) === null) return "--";
  const number = Number(value || 0);
  if (number >= 100 || number.toFixed(2) === "100.00") return "100%";
  return `${formatNumber(value, 2)}%`;
}

function formatDuration(seconds) {
  const value = Number(seconds || 0);
  const minutes = Math.floor(value / 60);
  const remainingSeconds = Math.round(value % 60);

  return minutes > 0
    ? `${minutes}m ${String(remainingSeconds).padStart(2, "0")}s`
    : `${remainingSeconds}s`;
}

function getTooltipPositionClass(periodIndex, seriesLength) {
  if (periodIndex <= 1) return "left-0";
  if (periodIndex >= seriesLength - 2) return "right-0";
  return "left-1/2 -translate-x-1/2";
}

function KpiCard({ icon: Icon, label, value, hint, status, title, onClick = null }) {
  return (
    <article
      onClick={onClick || undefined}
      className={`sibs-card rounded-none min-w-0 px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-2xs flex flex-col justify-between gap-1 transition-all duration-150 hover:border-sibs-primary-1/30 ${
        onClick ? "cursor-pointer" : ""
      }`}
    >
      {/* 1. Header: Label + Icon */}
      <div className="flex items-center justify-between gap-1 min-w-0">
        <span
          className="m-0 text-[9px] xl:text-[9.5px] font-extrabold uppercase tracking-wider text-sibs-tertiary-5 leading-none truncate"
          title={title || label}
        >
          {label}
        </span>
        <div className="rounded p-0.5 text-sibs-tertiary-5/80 shrink-0">
          <Icon size={12} />
        </div>
      </div>

      {/* 2. Value + Badge & Hint */}
      <div className="flex flex-col gap-0.5 min-w-0">
        <div className="flex items-baseline justify-between gap-1 min-w-0">
          <span className="text-base sm:text-lg xl:text-[19px] font-black text-sibs-primary-1 leading-none tracking-tight shrink-0">
            {value}
          </span>

          {status ? (
            <span
              className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[8.5px] font-bold leading-none ${status.className}`}
            >
              {status.label}
            </span>
          ) : null}
        </div>

        {hint ? (
          <p
            className="m-0 text-[9px] xl:text-[9.5px] font-bold text-sibs-tertiary-5 leading-tight truncate"
            title={typeof hint === "string" ? hint : undefined}
          >
            {hint}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export function ChartSkeleton({
  isSubmodule = false,
  showFilters = true,
  series = null,
  barCount = null,
  barsPerPeriod = 1,
  isHorizontal = false,
  customChartHeightStyle = null,
  darkHeader = false,
}) {
  const computedHeight = customChartHeightStyle?.height
    ? customChartHeightStyle.height
    : isSubmodule
    ? showFilters
      ? "clamp(180px, calc((100vh - 350px) / 2), 340px)"
      : "clamp(240px, calc((100vh - 200px) / 2), 440px)"
    : !showFilters
    ? undefined
    : "clamp(55px, calc((100vh - 270px) / 5.2), 85px)";

  const chartHeightStyle = computedHeight
    ? {
        height: computedHeight,
        minHeight: computedHeight,
      }
    : undefined;

  const count =
    Array.isArray(series) && series.length > 0
      ? series.length
      : typeof barCount === "number" && barCount > 0
      ? barCount
      : 6;

  // Predictable organic patterns for varying bar counts
  const heightsPattern = [45, 72, 86, 50, 78, 92, 60, 84, 48, 68, 88, 70];
  const barItems = Array.from({ length: count }, (_, i) => {
    const baseHeight = heightsPattern[i % heightsPattern.length];
    const subBars = Array.from({ length: Math.max(1, barsPerPeriod) }, (_, bIdx) => {
      // Create organic tiered heights for clustered bars like Volume / Resolved / Resolved w/SLA
      const factor = bIdx === 0 ? 1 : bIdx === 1 ? 0.65 : 0.45;
      return Math.max(12, Math.round(baseHeight * factor));
    });
    return {
      height: baseHeight,
      subHeights: subBars,
      label: Array.isArray(series) && series[i]?.label ? series[i].label : null,
    };
  });

  if (isHorizontal) {
    return (
      <div
        className="relative flex flex-col h-full flex-1 min-h-0 justify-between select-none py-1"
        style={customChartHeightStyle || (isSubmodule ? chartHeightStyle : undefined)}
      >
        <div className="flex-1 flex flex-col justify-around gap-1.5 w-full">
          {barItems.map((bar, i) => (
            <div key={i} className="flex items-center gap-2 w-full">
              <Skeleton className="h-2.5 w-12 sm:w-16 shrink-0" />
              <div className="flex-1 flex items-center">
                <Skeleton
                  className="h-3 sm:h-4 rounded-r-sm"
                  style={{ width: `${bar.height}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="shrink-0 flex justify-between pl-14 sm:pl-18 pr-2 pt-1 border-t border-sibs-tertiary-8">
          {[0, 25, 50, 75, 100].map((v) => (
            <Skeleton key={v} className="h-1.5 w-5 sm:w-7" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full min-w-0 flex-1 min-h-0 flex flex-col justify-between select-none h-full"
      style={chartHeightStyle ? { minHeight: chartHeightStyle.minHeight } : undefined}
    >
      <div className="flex w-full min-w-0 flex-1 min-h-0">
        {/* Skeleton Y-Axis */}
        <div className="flex flex-col shrink-0 h-full">
          <div
            className="relative w-8 sm:w-10 shrink-0 border-r border-sibs-tertiary-8 pr-1 flex flex-col justify-between py-0.5 flex-1 min-h-0"
            style={chartHeightStyle}
          >
            <Skeleton className="h-2 w-5 self-end" />
            <Skeleton className="h-2 w-4 self-end" />
            <Skeleton className="h-2 w-5 self-end" />
            <Skeleton className="h-2 w-3 self-end" />
          </div>
          <div className="shrink-0 h-4 border-r border-sibs-tertiary-8" />
        </div>

        {/* Skeleton Bars Grid */}
        <div className="relative min-w-0 flex-1 overflow-hidden h-full flex flex-col">
          <div
            className="relative flex min-w-0 items-end justify-between px-2 sm:px-4 gap-1.5 sm:gap-3 border-b border-sibs-tertiary-8 flex-1 min-h-0"
            style={chartHeightStyle}
          >
            {/* Subtle grid lines */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-40">
              <div className="border-b border-dashed border-slate-200 w-full" />
              <div className="border-b border-dashed border-slate-200 w-full" />
              <div className="border-b border-dashed border-slate-200 w-full" />
            </div>

            {barItems.map((bar, i) => (
              <div
                key={i}
                className="flex-1 flex items-end justify-center px-0.5 sm:px-1 h-full z-10"
              >
                {barsPerPeriod > 1 ? (
                  <div className={`flex h-full w-full ${isSubmodule ? "max-w-[150px]" : "max-w-[120px]"} items-end justify-center gap-0.5 sm:gap-1`}>
                    {bar.subHeights.map((h, bIdx) => (
                      <div
                        key={bIdx}
                        className="flex-1 flex h-full items-end justify-center"
                      >
                        <Skeleton
                          className={`w-full ${isSubmodule ? "max-w-[46px]" : "max-w-[42px]"} rounded-none`}
                          style={{ height: `${h}%` }}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <Skeleton
                    className="w-full max-w-[34px] rounded-none"
                    style={{ height: `${bar.height}%` }}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Skeleton X-Axis labels */}
      <div className="shrink-0 flex w-full min-w-full pl-8 sm:pl-10 pr-2 pt-1 gap-1 select-none">
        {barItems.map((bar, idx) => (
          <div key={idx} className="flex-1 flex justify-center">
            {bar.label ? (
              <span className="text-[9px] font-bold text-sibs-tertiary-7/50 truncate max-w-full">
                {bar.label}
              </span>
            ) : (
              <Skeleton className="h-1.5 w-5 sm:w-8" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ChartShell({
  title,
  subtitle,
  legend,
  children,
  legendAlign = "between",
  tightLeft = false,
  onClick = null,
  className = "",
  isLoading = false,
  isActivelyFetching = false,
  loadingText = "Loading live data...",
  isSubmodule = false,
  showFilters = true,
  series = null,
  barCount = null,
  barsPerPeriod = 1,
  isHorizontal = false,
  customChartHeightStyle = null,
  darkHeader = false,
  renderModalContent = null,
  preserveSelectedKey = false,
}) {
  const [modalInfo, setModalInfo] = useState(null);
  const canOpenModal = isSubmodule && !onClick;
  const liveIndex = modalInfo && preserveSelectedKey && modalInfo.bucketKey
    ? series?.findIndex(item => item.key === modalInfo.bucketKey) ?? -1
    : modalInfo?.selectedIndex ?? 0;
  const modalSeries = preserveSelectedKey && modalInfo?.bucketKey && liveIndex < 0 && modalInfo.selectedBucket
    ? [modalInfo.selectedBucket] : series;
  const selectedIndex = modalSeries !== series ? 0 : liveIndex;
  const handleChartClick = onClick
    ? onClick
    : canOpenModal
    ? (event) => {
        const barEl = event.target?.closest?.(".sibs-graph-bar-rise, .sibs-graph-bar-grow-x");
        if (!barEl) return;
        const rect = barEl.getBoundingClientRect();
        if (rect.height <= 0 || rect.width <= 0) return;
        const barLabel = barEl.closest("[aria-label]")?.getAttribute("aria-label") || null;
        const matchedIndex = Array.isArray(series)
          ? series.findIndex((item) => item?.label && (barLabel === item.label || barLabel?.startsWith(`${item.label} `)))
          : -1;
        const explicitKey = barEl.getAttribute('data-kpi-bucket');
        const clickedMetric = barEl.getAttribute('data-kpi-metric');
        const index = explicitKey ? series?.findIndex(item => String(item.key) === explicitKey) ?? -1 : matchedIndex;
        if ((explicitKey || preserveSelectedKey) && index < 0) return;
        if (preserveSelectedKey && !series?.[index >= 0 ? index : 0]?.key) return;
        setModalInfo({
          clickedMetric, selectedBucket: series?.[index >= 0 ? index : 0],
          subtitle: barLabel,
          selectedIndex: index >= 0 ? index : 0,
          bucketKey: preserveSelectedKey ? series?.[index >= 0 ? index : 0]?.key : undefined,
        });
      }
    : undefined;

  const activeChartHeight = customChartHeightStyle?.height
    ? customChartHeightStyle.height
    : isSubmodule
    ? showFilters
      ? "clamp(180px, calc((100vh - 350px) / 2), 340px)"
      : "clamp(240px, calc((100vh - 200px) / 2), 440px)"
    : null;

  return (
    <>
    <article
      onClick={handleChartClick}
      className={`sibs-card relative z-10 hover:z-30 focus-within:z-30 flex flex-col h-full min-h-0 shadow-xs ${
        onClick ? "cursor-pointer" : canOpenModal ? "[&_.sibs-graph-bar-rise]:cursor-pointer [&_.sibs-graph-bar-grow-x]:cursor-pointer" : ""
      } ${className}`}
    >
      <div className={darkHeader ? "shrink-0 border-b-2 border-[#F28C28] bg-[#103B63] px-3 py-1 rounded-none" : "shrink-0 border-b border-sibs-tertiary-10 bg-sibs-primary-3/30 px-2 py-0.5 rounded-t-xl"}>
        <div
          className={`flex flex-wrap items-center ${
            legendAlign === "left"
              ? "justify-start gap-x-2.5 sm:gap-x-3"
              : "justify-between gap-x-1.5"
          } gap-y-0.5`}
        >
          <div className="flex items-center gap-1.5 truncate shrink-0">
            <h3 className={`m-0 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider truncate shrink-0 ${darkHeader ? "text-white" : "text-sibs-primary-1 font-extrabold tracking-[0.08em]"}`}>
              {title}
            </h3>
          </div>

          {legend ? (
            <div className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[8.5px] ${darkHeader ? "[&>span]:!text-white/95" : ""} ${isLoading ? "opacity-40" : ""}`}>
              {legend}
            </div>
          ) : null}
        </div>

        {subtitle ? (
          <div className="text-[9px] text-sibs-tertiary-5 leading-tight">
            <span>{subtitle}</span>
          </div>
        ) : null}
      </div>

      <div
        className={`${
          tightLeft ? "pl-1.5 pr-1 py-1 pb-0.5" : "p-1 pb-0.5"
        } flex-1 min-h-0 flex flex-col min-w-0 relative z-20`}
        style={isLoading && activeChartHeight ? { minHeight: activeChartHeight } : undefined}
      >
        {isLoading ? (
          <ChartSkeleton
            isSubmodule={isSubmodule}
            showFilters={showFilters}
            series={series}
            barCount={barCount}
            barsPerPeriod={barsPerPeriod}
            isHorizontal={isHorizontal}
            customChartHeightStyle={customChartHeightStyle}
          />
        ) : (
          children
        )}
      </div>
    </article>
    {canOpenModal ? (
      <KpiChartModal
        isOpen={Boolean(modalInfo)}
        onClose={() => setModalInfo(null)}
        title={title}
        periodLabel={modalInfo ? modalSeries?.[selectedIndex]?.label || null : null}
        subtitle={modalInfo?.subtitle || subtitle}
        legend={legend}
      >
        {modalInfo && renderModalContent && selectedIndex >= 0
          ? renderModalContent({
              selectedIndex,
              setSelectedIndex: (nextIndex) =>
                setModalInfo((prev) =>
                  prev
                    ? {
                        ...prev,
                        selectedIndex: nextIndex,
                        bucketKey: preserveSelectedKey ? modalSeries?.[nextIndex]?.key : undefined,
                        selectedBucket: modalSeries?.[nextIndex],
                        subtitle: series?.[nextIndex]?.label || prev.subtitle,
                      }
                    : prev,
                ),
              clickedLabel: modalInfo.subtitle,
              clickedMetric: modalInfo.clickedMetric,
              series: Array.isArray(modalSeries) ? modalSeries : [],
            })
          : null}
      </KpiChartModal>
    ) : null}
    </>
  );
}

function EmptyChart({ message = "No KPI data is available for this reporting range.", isSubmodule = false, showFilters = true }) {
  const emptyHeightStyle = isSubmodule
    ? {
        minHeight: showFilters
          ? "clamp(140px, calc(50vh - 225px), 220px)"
          : "clamp(220px, calc(50vh - 150px), 320px)",
      }
    : {
        height: "clamp(55px, calc((100vh - 270px) / 5.2), 85px)",
        maxHeight: "88px",
      };

  return (
    <div
      className="flex items-center justify-center rounded-xl border border-dashed border-sibs-tertiary-8 bg-sibs-tertiary-10/30 px-3 text-center text-xs font-semibold text-sibs-tertiary-5 transition-all duration-300 ease-in-out"
      style={emptyHeightStyle}
    >
      {message}
    </div>
  );
}

function VolumeChart({
  series,
  period,
  hideLegend = false,
  isSubmodule = false,
  showFilters = true,
  scrollContainerRef,
}) {
  if (!series.length) return <EmptyChart message="No call volume recorded for this reporting range." isSubmodule={isSubmodule} showFilters={showFilters} />;

  const maxValue = Math.max(
    1,
    ...series.flatMap((item) => [
      item.callsOffered,
      item.callsHandled,
      item.handledWithinSla,
    ]),
  );

  const axisTicks = getCallAxisTicks(maxValue, 4);
  const axisMax = Math.max(1, axisTicks[0] || maxValue);
  const maxTickCharLength = Math.max(
    ...axisTicks.map((t) => formatGraphNumber(t).length),
    1,
  );
  const minPeriodWidth = 84;
  const isScrollable = isSubmodule || series.length > 6 || period === "custom";

  const chartHeightStyle = isSubmodule
    ? {
        height: showFilters
          ? "clamp(180px, calc((100vh - 350px) / 2), 340px)"
          : "clamp(240px, calc((100vh - 200px) / 2), 440px)",
      }
    : undefined;

  return (
    <div className={`w-full min-w-0 select-none ${!isSubmodule ? "flex-1 min-h-0 flex flex-col justify-between" : ""}`}>
      {!hideLegend ? (
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs font-bold text-sibs-tertiary-5 shrink-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-full bg-[#0b3b68]" />
              Volume
            </span>

            <span className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-full bg-[#2f6f9f]" />
              Handled
            </span>

            <span className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-full bg-[#4c9aca]" />
              Handled w/SLA
            </span>
          </div>
        </div>
      ) : null}

      <div className={`flex w-full min-w-0 ${!isSubmodule ? "flex-1 min-h-0" : ""}`}>
        <div className={`flex flex-col shrink-0 ${!isSubmodule ? "h-full" : ""}`}>
          <div
            className={`relative ${!isSubmodule ? "" : "w-10 sm:w-11"} shrink-0 border-r border-sibs-tertiary-8 pr-1 bg-white z-10 overflow-visible transition-all duration-300 ease-in-out ${!isSubmodule ? "flex-1 min-h-0" : ""}`}
            style={{
              ...chartHeightStyle,
              width: !isSubmodule
                ? `${Math.max(18, Math.ceil(maxTickCharLength * 6 + 4))}px`
                : undefined,
            }}
          >
            {axisTicks.map((tick, index) => (
              <span
                key={`${tick}-${index}`}
                className={`absolute right-1 ${
                  index === 0
                    ? "translate-y-0"
                    : index === axisTicks.length - 1
                    ? "-translate-y-full"
                    : "-translate-y-1/2"
                } whitespace-nowrap ${isSubmodule ? "text-[10px] sm:text-[11px] font-bold" : "text-[8.5px] font-bold"} text-sibs-tertiary-5 leading-none`}
                style={{
                  top: `${(index / (axisTicks.length - 1)) * 100}%`,
                }}
              >
                {formatGraphNumber(tick)}
              </span>
            ))}
          </div>
          {!isSubmodule && <div className="shrink-0 h-5 border-r border-sibs-tertiary-8" />}
        </div>

        <div
          ref={scrollContainerRef}
          className={`relative min-w-0 flex-1 ${isScrollable ? "overflow-x-auto pb-1 sibs-chart-scrollbar" : "overflow-hidden"} overflow-y-hidden ${!isSubmodule ? "h-full flex flex-col" : ""}`}
        >
          <div className={`relative min-w-full ${isScrollable ? "w-max" : "w-full"} ${!isSubmodule ? "flex-1 min-h-0 flex flex-col" : ""}`}>
            <div
              className={`relative flex min-w-0 items-end gap-1 border-b border-sibs-tertiary-8 ${!isSubmodule ? "px-0.5" : "px-1"} transition-all duration-300 ease-in-out ${!isSubmodule ? "flex-1 min-h-0" : ""}`}
              style={chartHeightStyle}
            >
              {/* Horizontal Gridlines spanning 100% of the bars container */}
              <div className="pointer-events-none absolute inset-0">
                {axisTicks.map((tick, index) => (
                  <div
                    key={`${tick}-${index}`}
                    className="absolute left-0 right-0 border-t border-sibs-tertiary-9"
                    style={{
                      top: `${(index / (axisTicks.length - 1)) * 100}%`,
                    }}
                  />
                ))}
              </div>

              {series.map((item, periodIndex) => {
                return (
                  <div
                    key={item.key || periodIndex}
                    className="group/period relative z-10 hover:z-50 flex h-full min-w-0 flex-1 items-end justify-center px-0.5"
                    style={isScrollable ? { minWidth: `${minPeriodWidth}px` } : undefined}
                  >
                  {/* Clustered 3-bar group with chunky width matching the 5-day daily view */}
                  <div className={`flex h-full w-full ${isSubmodule ? "max-w-[170px]" : "max-w-[120px]"} items-end justify-center gap-0`}>
                    {buildVolumeBarItems(item).map(
                      ({ metric, value, className }, barIndex) => {
                        const numericValue = Number(value || 0);

                        const heightPercent =
                          numericValue > 0
                            ? Math.max(2, (numericValue / axisMax) * 100)
                            : 0;

                        // Middle bar (Handled) is elevated cleanly above the Volume bar so it never touches adjacent labels
                        // Side bars (Volume & Handled w/SLA) rest neatly above their bar caps
                        const isInsideBar = heightPercent > (isSubmodule ? 7 : 10);
                        const labelBottom = isInsideBar
                          ? `calc(${heightPercent}% - ${isSubmodule ? 16 : 14}px)`
                          : `calc(${heightPercent}% + 3px)`;

                        return (
                          <div
                            key={metric}
                            className="group/bar relative hover:z-50 flex h-full min-w-0 flex-1 items-end justify-center"
                            aria-label={`${item.label} ${metric}: ${formatGraphNumber(
                              numericValue,
                            )}`}
                          >
                            {numericValue > 0 ? (
                              <span
                                className={`pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap ${isSubmodule ? "text-[8.5px] sm:text-[9px] font-semibold" : "text-[8px] sm:text-[8.5px] 2xl:text-[9px] font-medium"} tracking-tight transition-all duration-200 group-hover/bar:-translate-y-0.5 sibs-graph-number-in ${
                                  isInsideBar
                                    ? "text-white drop-shadow-xs"
                                    : "text-sibs-primary-1"
                                }`} 
                                style={{
                                  bottom: labelBottom,
                                  animationDelay: `${Math.min(periodIndex * 80 + barIndex * 40, 650)}ms`,
                                }}
                              >
                                {formatGraphNumber(numericValue)}
                              </span>
                            ) : null}

                          {/* Tooltip Modal */}
                          <div
                            className={`pointer-events-none absolute top-3 z-50 hidden w-44 max-w-[calc(100vw-2rem)] rounded-xl border border-sibs-tertiary-10/80 bg-white/95 p-2.5 shadow-xl backdrop-blur-md group-hover/bar:block ${getTooltipPositionClass(
                              periodIndex,
                              series.length,
                            )}`}
                          >
                            <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                              <span className="text-xs font-black text-sibs-primary-1">
                                {item.label}
                              </span>
                              <span className="text-[10px] font-bold text-sibs-tertiary-5">
                                {metric}
                              </span>
                            </div>

                            <div className="mt-1.5 flex items-center justify-between text-xs">
                              <span className="flex items-center gap-1.5 font-bold text-slate-600">
                                <span
                                  className={`h-2.5 w-2.5 rounded-full ${
                                    metric === "Volume"
                                      ? "bg-[#0b3b68]"
                                      : metric === "Handled"
                                      ? "bg-[#2f6f9f]"
                                      : "bg-[#4c9aca]"
                                  }`}
                                />
                                Calls:
                              </span>
                              <span className="font-extrabold text-sibs-primary-1">
                                {callCount(metric === "Volume" ? item.callsOffered : metric === "Handled" ? item.callsHandled : item.handledWithinSla) === null ? "--" : formatGraphNumber(numericValue)}
                              </span>
                            </div>

                            {metric !== "Volume" && (
                                <div className="mt-1 flex items-center justify-between border-t border-slate-100 pt-1 text-[11px]">
                                  <span className="font-semibold text-slate-500">
                                    Rate:
                                  </span>
                                  <span className="font-extrabold text-sibs-primary-1">
                                    {formatPercent(metric === "Handled" ? callRate(item.callsHandled, item.callsOffered) : callRate(item.handledWithinSla, item.callsHandled))}
                                  </span>
                                </div>
                              )}
                          </div>

                          <div
                            className={`w-full ${isSubmodule ? "max-w-[46px]" : "max-w-[42px]"} rounded-none ${className} transition-all duration-200 ease-out group-hover/bar:-translate-y-0.5 group-hover/bar:brightness-110 shadow-xs sibs-graph-bar-rise`}
                            style={{
                              height: `${heightPercent}%`,
                              animationDelay: `${Math.min(periodIndex * 80 + barIndex * 40, 650)}ms`,
                            }}
                          />
                        </div>
                      );
                    },
                  )}
                </div>
              </div>
            );
          })}
          </div>

          <div className={`shrink-0 flex w-full min-w-full gap-1 ${!isSubmodule ? "px-0.5" : "px-1"}`}>
            {series.map((item, periodIndex) => (
              <div
                key={item.key || periodIndex}
                className="mt-1 min-w-0 flex-1 px-0.5 text-center"
                style={isScrollable ? { minWidth: `${minPeriodWidth}px` } : undefined}
              >
                <p
                  className={`m-0 truncate ${isSubmodule ? "text-xs sm:text-[13px] font-extrabold" : "text-[10.5px] font-extrabold"} text-sibs-primary-1 leading-tight`}
                  title={item.label}
                >
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
  );
}

function LineChart({
  series,
  target = 90,
  period,
  hideLegend = false,
  isSubmodule = false,
  showFilters = true,
  chartHeight = null,
  showPeriodSubtitle = false,
  scrollContainerRef,
}) {
  if (!series.length) return <EmptyChart message="No answer rate or service level data available for this reporting range." isSubmodule={isSubmodule} showFilters={showFilters} />;

  const numericTarget = Number(target || 90);
  const axisTicks = [100, 75, 50, 25, 0];

  const rateBarItems = (item) => [
    {
      metric: "Answer",
      value: callCount(item.answerRatePct),
      className: "bg-[#0b3b68]",
      color: "#0b3b68",
    },
    {
      metric: "Service Level",
      value: callCount(item.serviceLevelPct),
      className: "bg-[#0284c7]",
      color: "#0284c7",
    },
  ];

  const minPeriodWidth = 84;
  const isScrollable = isSubmodule || series.length > 6 || period === "custom";

  const customHeightStyle = chartHeight
    ? { height: typeof chartHeight === "number" ? `${chartHeight}px` : chartHeight }
    : undefined;

  const chartHeightStyle = customHeightStyle || (isSubmodule
    ? {
        height: showFilters
          ? "clamp(180px, calc((100vh - 350px) / 2), 340px)"
          : "clamp(240px, calc((100vh - 200px) / 2), 440px)",
      }
    : undefined);

  const maxTickCharLength = Math.max(
    ...axisTicks.map((t) => `${t}%`.length),
    1,
  );

  return (
    <div className={`w-full min-w-0 select-none ${!isSubmodule ? "flex-1 min-h-0 flex flex-col justify-between" : ""}`}>
      {/* 1. Header Legend */}
      {!hideLegend ? (
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs font-bold text-sibs-tertiary-5 shrink-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-[#0b3b68]">
              <i className="h-2 w-2 rounded-full bg-[#0b3b68]" />
              Answer
            </span>

            <span className="inline-flex items-center gap-1.5 text-[#0284c7]">
              <i className="h-2 w-2 rounded-full bg-[#0284c7]" />
              Service Level
            </span>

            <span className="inline-flex items-center gap-1 text-red-500">
              <i className="inline-block h-0.5 w-3 bg-red-500 border-t border-dashed border-red-500" />
              Target: {numericTarget}%
            </span>
          </div>
        </div>
      ) : null}

      <div className={`flex w-full min-w-0 ${!isSubmodule ? "flex-1 min-h-0" : ""}`}>
        {/* 2. Y-Axis Ticks */}
        <div className={`flex flex-col shrink-0 ${!isSubmodule ? "h-full" : ""}`}>
          <div
            className={`relative ${!isSubmodule ? "" : "w-10 sm:w-11"} shrink-0 border-r border-sibs-tertiary-8 pr-1 bg-white z-10 overflow-visible transition-all duration-300 ease-in-out ${!isSubmodule ? "flex-1 min-h-0" : ""}`}
            style={{
              ...chartHeightStyle,
              width: !isSubmodule
                ? `${Math.max(18, Math.ceil(maxTickCharLength * 6 + 4))}px`
                : undefined,
            }}
          >
            {axisTicks.map((tick, index) => (
              <span
                key={`${tick}-${index}`}
                className={`absolute right-1 ${
                  index === 0
                    ? "translate-y-0"
                    : index === axisTicks.length - 1
                    ? "-translate-y-full"
                    : "-translate-y-1/2"
                } whitespace-nowrap ${isSubmodule ? "text-[10px] sm:text-[11px] font-bold" : "text-[8.5px] font-bold"} text-sibs-tertiary-5 leading-none`}
                style={{
                  top: `${(index / (axisTicks.length - 1)) * 100}%`,
                }}
              >
                {tick}%
              </span>
            ))}
          </div>
          {!isSubmodule && <div className="shrink-0 h-5 border-r border-sibs-tertiary-8" />}
        </div>

        {/* 3. Main Chart Canvas */}
        <div
          ref={scrollContainerRef}
          className={`relative min-w-0 flex-1 ${isScrollable ? "overflow-x-auto pb-1 sibs-chart-scrollbar" : "overflow-hidden"} overflow-y-hidden ${!isSubmodule ? "h-full flex flex-col" : ""}`}
        >
          <div className={`relative min-w-full ${isScrollable ? "w-max" : "w-full"} ${!isSubmodule ? "flex-1 min-h-0 flex flex-col" : ""}`}>
            {/* Clustered Bars Container */}
            <div
              className={`relative flex min-w-0 items-end ${isScrollable ? "gap-2.5 sm:gap-3.5" : "gap-1 sm:gap-1.5"} border-b border-sibs-tertiary-8 ${!isSubmodule ? "px-0.5" : "px-1 sm:px-1.5"} transition-all duration-300 ease-in-out ${!isSubmodule ? "flex-1 min-h-0" : ""}`}
              style={chartHeightStyle}
            >
              {/* Horizontal Grid Lines */}
              <div className="pointer-events-none absolute inset-0">
                {axisTicks.map((tick, index) => (
                  <div
                    key={`${tick}-${index}`}
                    className="absolute left-0 right-0 border-t border-sibs-tertiary-9"
                    style={{
                      top: `${(index / (axisTicks.length - 1)) * 100}%`,
                    }}
                  />
                ))}
              </div>

              {/* Target Reference Line */}
              <div
                className="pointer-events-none absolute right-0 left-0 z-10 flex items-center"
                style={{
                  bottom: `${Math.min(100, Math.max(0, numericTarget))}%`,
                }}
              >
                <div className="w-full border-t border-dashed border-red-500" />
              </div>

              {series.map((item, periodIndex) => {
                const hasData =
                  Number(item.callsOffered || item.callsHandled || item.interactionCount || 0) > 0 ||
                  Number(item.answerRatePct || 0) > 0 ||
                  Number(item.serviceLevelPct || 0) > 0;
                const bars = rateBarItems(item);

                return (
                  <div
                    key={item.key || periodIndex}
                    className="group/period relative z-10 hover:z-50 flex h-full min-w-0 flex-1 items-end justify-center px-0.5"
                    style={isScrollable ? { minWidth: `${minPeriodWidth}px` } : undefined}
                  >
                  <div className="flex h-full w-full max-w-[82px] items-end justify-center gap-0">
                    {bars.map(({ metric, value, className, color }, barIndex) => {
                      const numericValue = value === null ? null : Math.max(0, Math.min(100, value));
                      const heightPercent = hasData && numericValue > 0 ? numericValue : 0;

                      return (
                        <div
                          key={metric}
                          className="group/bar relative hover:z-50 flex h-full min-w-0 flex-1 items-end justify-center"
                          aria-label={`${item.label} ${metric}: ${formatPercent(numericValue)}`}
                        >
                          {/* Value inside bar */}
                          {hasData && numericValue !== null ? (
                            <span
                              className={`pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap ${isSubmodule ? "text-[8.5px] sm:text-[9px] font-semibold" : "text-[8px] sm:text-[8.5px] 2xl:text-[9px] font-medium"} tracking-tight transition-all duration-200 group-hover/bar:-translate-y-0.5 sibs-graph-number-in ${
                                heightPercent > 10
                                  ? "text-white drop-shadow-xs"
                                  : "text-sibs-primary-1"
                              }`}
                              style={{
                                bottom:
                                  heightPercent > 10
                                    ? `calc(${heightPercent}% - ${isSubmodule ? 15 : 14}px)`
                                    : `calc(${heightPercent}% + 3px)`,
                                animationDelay: `${Math.min(periodIndex * 80 + barIndex * 40, 650)}ms`,
                              }}
                            >
                              {numericValue >= 100 || numericValue.toFixed(1) === "100.0"
                                ? "100%"
                                : `${numericValue.toFixed(1)}%`}
                            </span>
                          ) : null}

                          {/* Hover Tooltip Modal */}
                          <div
                            className={`pointer-events-none absolute top-3 z-50 hidden w-44 max-w-[calc(100vw-2rem)] rounded-xl border border-sibs-tertiary-10/80 bg-white/95 p-2.5 shadow-xl backdrop-blur-md group-hover/bar:block ${getTooltipPositionClass(
                              periodIndex,
                              series.length,
                            )}`}
                          >
                            <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                              <span className="text-xs font-black text-sibs-primary-1">
                                {item.label}
                              </span>
                              <span className="text-[10px] font-bold text-sibs-tertiary-5">
                                {metric}
                              </span>
                            </div>

                            <div className="mt-1.5 flex items-center justify-between text-xs">
                              <span className="flex items-center gap-1.5 font-bold text-slate-600">
                                <span
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{ backgroundColor: color }}
                                />
                                {metric}:
                              </span>
                              <span className="font-extrabold text-sibs-primary-1">
                                {formatPercent(numericValue)}
                              </span>
                            </div>

                            {metric === "Service Level" && (
                              <div className="mt-1 flex items-center justify-between border-t border-slate-100 pt-1 text-[11px]">
                                <span className="font-semibold text-slate-500">
                                  Target ({numericTarget}%):
                                </span>
                                <span
                                  className={`font-extrabold ${
                                    numericValue === null ? "text-slate-400" : numericValue >= numericTarget
                                      ? "text-green-600"
                                      : "text-amber-600"
                                  }`}
                                >
                                  {numericValue === null ? "--" : numericValue >= numericTarget ? "Target met" : "Below target"}
                                </span>
                              </div>
                            )}

                            <div className="mt-1 flex items-center justify-between border-t border-slate-100 pt-1 text-[10.5px] text-slate-500">
                              <span>Calls Handled:</span>
                              <span className="font-bold text-slate-700">
                                {formatGraphNumber(item.callsHandled || 0)}
                              </span>
                            </div>
                          </div>

                          {/* Bar Element */}
                          {hasData && heightPercent > 0 ? (
                            <div
                              className={`w-full ${isSubmodule ? "max-w-[46px]" : "max-w-[42px]"} rounded-none ${className} transition-all duration-200 ease-out group-hover/bar:-translate-y-0.5 group-hover/bar:brightness-110 shadow-xs sibs-graph-bar-rise`}
                              style={{
                                height: `${heightPercent}%`,
                                animationDelay: `${Math.min(periodIndex * 80 + barIndex * 40, 650)}ms`,
                              }}
                            />
                          ) : (
                            <div className="h-0 w-full" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4. X-Axis Labels */}
          <div className={`shrink-0 flex w-full min-w-full ${isScrollable ? "gap-2.5 sm:gap-3.5" : "gap-1 sm:gap-1.5"} px-1 sm:px-1.5`}>
            {series.map((item, periodIndex) => (
              <div
                key={item.key || periodIndex}
                className="mt-1 min-w-0 flex-1 px-0.5 text-center"
                style={isScrollable ? { minWidth: `${minPeriodWidth}px` } : undefined}
              >
                <p
                  className={`m-0 truncate ${isSubmodule ? "text-xs sm:text-[13px] font-extrabold" : "text-[10.5px] font-extrabold"} text-sibs-primary-1 leading-tight`}
                  title={item.label}
                >
                  {item.label}
                </p>
                {showPeriodSubtitle ? (
                  <p className="m-0 text-[9px] font-semibold uppercase text-sibs-tertiary-5">
                    Period {periodIndex + 1}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
  );
}

function AhtChart({
  series,
  target,
  period,
  hideLegend = false,
  isSubmodule = false,
  showFilters = true,
  chartHeight = null,
  showPeriodSubtitle = false,
  scrollContainerRef,
}) {
  if (!series.length) return <EmptyChart message="No average handling time data available for this reporting range." isSubmodule={isSubmodule} showFilters={showFilters} />;

  const normalizedTarget = convertDurationToSeconds(target);

  const maxValue = Math.max(
    normalizedTarget || 420,
    ...series.map((item) =>
      convertDurationToSeconds(item.ahtSeconds),
    ),
    1,
  );

  const axisTicks = getCallAxisTicks(maxValue, 4);
  const axisMax = Math.max(1, axisTicks[0] || maxValue);

  const targetPosition = Math.min(
    100,
    (normalizedTarget / axisMax) * 100,
  );

  const minPeriodWidth = 76;
  const isScrollable = isSubmodule || series.length > 6 || period === "custom";

  const customHeightStyle = chartHeight
    ? { height: typeof chartHeight === "number" ? `${chartHeight}px` : chartHeight }
    : undefined;

  const chartHeightStyle = customHeightStyle || (isSubmodule
    ? {
        height: showFilters
          ? "clamp(180px, calc((100vh - 350px) / 2), 340px)"
          : "clamp(240px, calc((100vh - 200px) / 2), 440px)",
      }
    : undefined);

  const maxTickCharLength = Math.max(
    ...axisTicks.map((t) => `${formatNumber(t)}s`.length),
    1,
  );

  return (
    <div className={`w-full min-w-0 select-none ${!isSubmodule ? "flex-1 min-h-0 flex flex-col justify-between" : ""}`}>
      {!hideLegend ? (
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs font-bold text-sibs-tertiary-5 shrink-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-full bg-[#0b3b68]" />
              Call AHT
            </span>

            <span className="inline-flex items-center gap-1 text-red-500">
              <i className="inline-block h-0.5 w-3 bg-red-500" />
              Target: {formatNumber(normalizedTarget)}s
            </span>
          </div>
        </div>
      ) : null}

      <div className={`flex w-full min-w-0 ${!isSubmodule ? "flex-1 min-h-0" : ""}`}>
        <div className={`flex flex-col shrink-0 ${!isSubmodule ? "h-full" : ""}`}>
          <div
            className={`relative ${!isSubmodule ? "" : "w-10 sm:w-11"} shrink-0 border-r border-sibs-tertiary-8 pr-1 bg-white z-10 overflow-visible transition-all duration-300 ease-in-out ${!isSubmodule ? "flex-1 min-h-0" : ""}`}
            style={{
              ...chartHeightStyle,
              width: !isSubmodule
                ? `${Math.max(18, Math.ceil(maxTickCharLength * 6 + 4))}px`
                : undefined,
            }}
          >
            {axisTicks.map((tick, index) => (
              <span
                key={`${tick}-${index}`}
                className={`absolute right-1 ${
                  index === 0
                    ? "translate-y-0"
                    : index === axisTicks.length - 1
                    ? "-translate-y-full"
                    : "-translate-y-1/2"
                } whitespace-nowrap ${isSubmodule ? "text-[10px] sm:text-[11px] font-bold" : "text-[8.5px] font-bold"} text-sibs-tertiary-5 leading-none`}
                style={{
                  top: `${(index / (axisTicks.length - 1)) * 100}%`,
                }}
              >
                {formatNumber(tick)}s
              </span>
            ))}
          </div>
          {!isSubmodule && <div className="shrink-0 h-5 border-r border-sibs-tertiary-8" />}
        </div>

        <div
          ref={scrollContainerRef}
          className={`relative min-w-0 flex-1 ${isScrollable ? "overflow-x-auto pb-1 sibs-chart-scrollbar" : "overflow-hidden"} overflow-y-hidden ${!isSubmodule ? "h-full flex flex-col" : ""}`}
        >
          <div className={`relative min-w-full ${isScrollable ? "w-max" : "w-full"} ${!isSubmodule ? "flex-1 min-h-0 flex flex-col" : ""}`}>
            <div
              className={`relative flex min-w-0 items-end gap-1 border-b border-sibs-tertiary-8 ${!isSubmodule ? "px-0.5" : "px-1"} transition-all duration-300 ease-in-out ${!isSubmodule ? "flex-1 min-h-0" : ""}`}
              style={chartHeightStyle}
            >
              {/* Horizontal Gridlines spanning 100% of bars container */}
              <div className="pointer-events-none absolute inset-0">
                {axisTicks.map((tick, index) => (
                  <div
                    key={`${tick}-${index}`}
                    className="absolute left-0 right-0 border-t border-sibs-tertiary-9"
                    style={{
                      top: `${(index / (axisTicks.length - 1)) * 100}%`,
                    }}
                  />
                ))}
              </div>

              <div
                className="pointer-events-none absolute right-0 left-0 z-10 flex items-center"
                style={{
                  bottom: `${targetPosition}%`,
                }}
              >
                <div className="w-full border-t border-red-500" />
              </div>

              {series.map((item, itemIndex) => {
                const ahtSec = convertDurationToSeconds(item.ahtSeconds);
                const hasAht = ahtSec > 0;
                const heightPct = Math.max(2, (ahtSec / axisMax) * 100);

                return (
                  <div
                    key={item.key || itemIndex}
                    className="group/aht relative z-10 hover:z-50 flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                    style={isScrollable ? { minWidth: `${minPeriodWidth}px` } : undefined}
                  >
                  {hasAht ? (
                    <p
                      className={`pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap ${isSubmodule ? "text-[8.5px] sm:text-[9px] font-semibold" : "text-[8px] sm:text-[8.5px] 2xl:text-[9px] font-medium"} tracking-tight transition-all duration-200 group-hover/aht:-translate-y-0.5 sibs-graph-number-in ${
                        heightPct > 10
                          ? "text-white drop-shadow-xs"
                          : "text-sibs-primary-1"
                      }`}
                      style={{
                        bottom:
                          heightPct > 10
                            ? `calc(${heightPct}% - ${isSubmodule ? 15 : 14}px)`
                            : `calc(${heightPct}% + 3px)`,
                        animationDelay: `${Math.min(itemIndex * 60, 500)}ms`,
                      }}
                    >
                      {Math.round(ahtSec)}s
                    </p>
                  ) : null}

                  {/* Tooltip Modal */}
                  <div
                    className={`pointer-events-none absolute top-3 z-50 hidden w-44 max-w-[calc(100vw-2rem)] rounded-xl border border-sibs-tertiary-10 bg-white/95 p-2.5 shadow-xl backdrop-blur-md group-hover/aht:block ${getTooltipPositionClass(
                      itemIndex,
                      series.length,
                    )}`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                      <span className="text-xs font-black text-sibs-primary-1">
                        {item.label}
                      </span>
                      <span className="text-[10px] font-bold text-sibs-tertiary-5">
                        AHT
                      </span>
                    </div>

                    <div className="mt-1.5 space-y-1 text-[11px]">
                      <div className="flex items-center justify-between font-bold text-[#0b3b68]">
                        <span>Average:</span>
                        <span>{formatDuration(ahtSec)}</span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-500">Seconds:</span>
                        <span className="font-bold text-slate-700">
                          {formatNumber(ahtSec, 1)}s
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10.5px]">
                        <span className="whitespace-nowrap font-semibold text-slate-500">Target ({formatNumber(normalizedTarget)}s):</span>
                        <span
                          className={`whitespace-nowrap font-extrabold ${
                            ahtSec <= normalizedTarget
                              ? "text-emerald-600"
                              : "text-amber-600"
                          }`}
                        >
                          {ahtSec <= normalizedTarget ? "✓ On Target" : "✗ Over Target"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {hasAht && heightPct > 0 ? (
                    <div
                      aria-label={`${item.label} Call AHT: ${formatNumber(ahtSec)}s`}
                      className={`w-full ${isSubmodule ? "max-w-[64px]" : "max-w-[54px]"} rounded-none bg-[#0b3b68] transition-all duration-200 group-hover/aht:brightness-110 group-hover/aht:-translate-y-0.5 shadow-xs sibs-graph-bar-rise`}
                      style={{
                        height: `${heightPct}%`,
                        animationDelay: `${Math.min(itemIndex * 60, 500)}ms`,
                      }}
                    />
                  ) : (
                    <div className="h-0 w-full" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="shrink-0 flex w-full min-w-full gap-1 px-1">
            {series.map((item, periodIndex) => (
              <div
                key={item.key || periodIndex}
                className="mt-1 min-w-0 flex-1 px-0.5 text-center"
                style={isScrollable ? { minWidth: `${minPeriodWidth}px` } : undefined}
              >
                <p
                  className={`m-0 truncate ${isSubmodule ? "text-xs sm:text-[13px] font-extrabold" : "text-[10.5px] font-extrabold"} text-sibs-primary-1 leading-tight`}
                  title={item.label}
                >
                  {item.label}
                </p>
                {showPeriodSubtitle ? (
                  <p className="m-0 text-[9px] font-semibold uppercase text-sibs-tertiary-5">
                    Period {periodIndex + 1}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
  );
}

export default function CallKpiDashboard({
  data,
  period,
  showSummaryCards = true,
  afterCards = null,
  isSubmodule = false,
  showFilters = true,
  onSectionClick = null,
  isLoading = false,
}) {
  const isFiltersVisible = showFilters !== undefined ? showFilters : showSummaryCards;
  const summary = data?.summary || {};
  const queueUnavailable = data?.queueCoverage && data.queueCoverage.status !== "COMPLETE";
  const series = Array.isArray(data?.series)
    ? data.series
    : [];
  const resolvedSeries = series.length ? series : data?.data?.series || [];
  const queueSeries = queueUnavailable
    ? resolvedSeries.map((item) => ({
        ...item,
        callsOffered: null,
        callsHandled: null,
        handledWithinSla: null,
        answerRatePct: null,
        serviceLevelPct: null,
        interactionCount: 0,
      }))
    : resolvedSeries;

  const targets = data?.targets || {
    serviceLevelPct: 90,
    ahtSeconds: 420,
  };

  const serviceLevelMet =
    summary.serviceLevelPct != null && Number(summary.serviceLevelPct) >=
    Number(targets.serviceLevelPct || 0);

  const summaryAhtSeconds = convertDurationToSeconds(
    summary.ahtSeconds,
  );

  const targetAhtSeconds = convertDurationToSeconds(
    targets.ahtSeconds,
  );

  const ahtMet =
    summaryAhtSeconds <= targetAhtSeconds &&
    summaryAhtSeconds > 0;

  const summaryAsaSeconds = convertDurationToSeconds(
    summary.asaSeconds,
  );

  const targetAsaSeconds = targets.asaSeconds
    ? convertDurationToSeconds(targets.asaSeconds)
    : null;

  const asaMet =
    targetAsaSeconds !== null
      ? summaryAsaSeconds <= targetAsaSeconds && summaryAsaSeconds > 0
      : null;

  const currentPeriod = period || data?.filters?.period || data?.data?.filters?.period;
  const isCustomPeriod = currentPeriod === "custom";
  const registerScroll = useSyncedHorizontalScroll(isCustomPeriod);

  const cardClickProps = !isSubmodule && onSectionClick ? {
    onClick: onSectionClick,
  } : {};

  return (
    <div className={isSubmodule ? (isFiltersVisible ? "space-y-1.5 sm:space-y-2" : "space-y-2.5") : "flex-1 min-h-0 flex flex-col"}>
      {/* 7 Compact KPI Stat Cards */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
          showSummaryCards ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none"
        }`}
      >
        <div className="overflow-hidden min-h-0">
          <div className={isSubmodule ? "space-y-1 pb-1" : "space-y-1.5 sm:space-y-2 pb-1"}>
            <div>
              <div className="flex items-center gap-1.5 mb-1 px-0.5">
                <span className="flex items-center gap-1 text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider text-sibs-primary-1">
                  <PhoneCall size={11} className="text-sibs-primary-1" />
                  Calls
                </span>
                <div className="h-px flex-1 bg-slate-200/70" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 2xl:grid-cols-7 gap-1 sm:gap-1.5">
                <KpiCard
                  icon={PhoneCall}
                  label="Call Volume"
                  value={summary.callsOffered == null ? "--" : formatNumber(summary.callsOffered)}
                  hint="Total calls offered"
                  {...cardClickProps}
                />

                <KpiCard
                  icon={PhoneCall}
                  label="Handled"
                  value={summary.callsHandled == null ? "--" : formatNumber(summary.callsHandled)}
                  hint="Total handled calls"
                  {...cardClickProps}
                />

                <KpiCard
                  icon={CheckCircle2}
                  label="Handled w/SLA"
                  value={summary.handledWithinSla == null ? "--" : formatNumber(summary.handledWithinSla)}
                  hint="Handled within SLT"
                  {...cardClickProps}
                />

                <KpiCard
                  icon={Gauge}
                  label="Answer %"
                  value={summary.answerRatePct == null ? "--" : formatPercent(summary.answerRatePct)}
                  hint="Handled ÷ offered"
                  {...cardClickProps}
                />

                <KpiCard
                  icon={Gauge}
                  label="Service Level"
                  value={summary.serviceLevelPct == null ? "--" : formatPercent(summary.serviceLevelPct)}
                  hint={`Target ${formatPercent(
                    targets.serviceLevelPct,
                  )}`}
                  status={summary.serviceLevelPct == null ? null : {
                    label: serviceLevelMet
                      ? "Target met"
                      : "Below target",
                    className: serviceLevelMet
                      ? "bg-green-100 text-green-700"
                      : "bg-amber-100 text-amber-700",
                  }}
                  {...cardClickProps}
                />

                <KpiCard
                  icon={Clock3}
                  label="Call AHT"
                  value={summaryAhtSeconds > 0 ? `${formatNumber(summaryAhtSeconds)}s` : "--"}
                  hint={
                    summaryAhtSeconds > 0
                      ? `Target ${formatNumber(targetAhtSeconds)}s`
                      : "Pending Documented Calls (AHT) source"
                  }
                  status={
                    summaryAhtSeconds > 0
                      ? {
                          label: ahtMet ? "Target met" : "Above target",
                          className: ahtMet
                            ? "bg-green-100 text-green-700"
                            : "bg-amber-100 text-amber-700",
                        }
                      : null
                  }
                  {...cardClickProps}
                />

                <div className="col-span-2 sm:col-span-1">
                  <KpiCard
                    icon={Clock3}
                    label="ASA"
                    title="Average Speed of Answer (ASA)"
                    value={summaryAsaSeconds > 0 ? `${formatNumber(summaryAsaSeconds)}s` : "--"}
                    hint={
                      targetAsaSeconds !== null
                        ? `Target ${formatNumber(targetAsaSeconds)}s`
                        : "Speed to answer"
                    }
                    status={
                      targetAsaSeconds !== null
                        ? {
                            label: asaMet ? "Target met" : "Above target",
                            className: asaMet
                              ? "bg-green-100 text-green-700"
                              : "bg-amber-100 text-amber-700",
                          }
                        : null
                    }
                    {...cardClickProps}
                  />
                </div>
              </div>
            </div>

            {afterCards}
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col border border-[#103B63] bg-white rounded-none overflow-hidden">
      {!isSubmodule && (
        <>
          <div
            onClick={onSectionClick || undefined}
            className={`shrink-0 flex items-center justify-between bg-[#103B63] px-3 py-1 text-white rounded-none ${
              onSectionClick ? "cursor-pointer" : ""
            }`}
          >
            <div className="flex items-center gap-2">
              <PhoneCall size={13} className="text-white shrink-0" />
              <span className="text-[11px] font-black uppercase tracking-wider text-white">
                1. Calls Performance
              </span>
            </div>
            <span className="text-[10px] font-semibold text-white/90 hidden sm:inline">
              Volume &bull; Answer Rate &bull; Service Level &bull; AHT &bull; ASA
            </span>
          </div>
          <div className="h-[2px] w-full shrink-0 bg-[#F28C28]" />
        </>
      )}

      {/* 3 Prominent Graphs:
          In submodule view:
          - Top row alone (full width): Calls
          - Bottom row (side-by-side): Answer Rate & Service Level (col 1) + Average Handling Time (col 2)
      */}
      <div
        id="kpi-graphs-container"
        data-pdf-charts="true"
        key={`kpi-charts-${series.map((s) => s.key || s.label).join("-")}`}
        className={`grid grid-cols-1 ${
          isSubmodule
            ? "lg:grid-cols-2 gap-0 divide-y lg:divide-y-0 lg:divide-x divide-[#D7E0E8] [&_.sibs-card]:border-0 [&_.sibs-card]:shadow-none [&_.sibs-card]:rounded-none"
            : "md:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] xl:grid-rows-1 gap-0 divide-y md:divide-y-0 md:divide-x divide-[#D7E0E8] [&_.sibs-card]:border-0 [&_.sibs-card]:shadow-none [&_.sibs-card]:rounded-none"
        } w-full min-w-0 flex-1 min-h-0 transition-all duration-300 ease-in-out ${
          !isSubmodule && showFilters
            ? "min-h-[200px]"
            : !isSubmodule
            ? "min-h-[170px]"
            : ""
        }`}
      >
        <div className={isSubmodule ? "col-span-1 lg:col-span-2" : "col-span-1 md:col-span-2 lg:col-span-1 min-h-[160px] md:min-h-0 md:h-full flex flex-col"}>
          <ChartShell
            title="Calls"
            darkHeader={isSubmodule}
            tightLeft={!isSubmodule}
            isLoading={isLoading}
            isSubmodule={isSubmodule}
            showFilters={isFiltersVisible}
            barsPerPeriod={3}
            series={series.length ? series : data?.data?.series}
            renderModalContent={({ selectedIndex, series: modalSeries }) => (
              <CallsDrillDownModalContent
                series={modalSeries}
                selectedIndex={selectedIndex}
                filters={data?.filters || data?.data?.filters}
                targets={targets}
              />
            )}
            {...cardClickProps}
            legend={
              <>
                <span className="inline-flex items-center gap-1 font-bold text-[#0b3b68]">
                  <i className="h-2 w-2 rounded-full bg-[#0b3b68]" />
                  Volume
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-[#2f6f9f]">
                  <i className="h-2 w-2 rounded-full bg-[#2f6f9f]" />
                  Handled
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-[#4c9aca]">
                  <i className="h-2 w-2 rounded-full bg-[#4c9aca]" />
                  Handled w/ SLA
                </span>
              </>
            }
          >
            <VolumeChart
              series={queueSeries}
              period={currentPeriod}
              hideLegend={true}
              isSubmodule={isSubmodule}
              showFilters={isFiltersVisible}
              scrollContainerRef={registerScroll}
            />
          </ChartShell>
        </div>

        <div className={isSubmodule ? "col-span-1" : "col-span-1 min-h-[160px] md:min-h-0 md:h-full flex flex-col"}>
          <ChartShell
            title="Answer Rate & Service Level"
            darkHeader={isSubmodule}
            tightLeft={!isSubmodule}
            isLoading={isLoading}
            isSubmodule={isSubmodule}
            showFilters={isFiltersVisible}
            series={series.length ? series : data?.data?.series}
            renderModalContent={({ selectedIndex, series: modalSeries }) => (
              <CallsDrillDownModalContent
                series={modalSeries}
                selectedIndex={selectedIndex}
                filters={data?.filters || data?.data?.filters}
                targets={targets}
              />
            )}
            {...cardClickProps}
            legend={
              <>
                <span className="inline-flex items-center gap-1 font-bold text-[#0b3b68]">
                  <i className="h-2 w-2 rounded-full bg-[#0b3b68]" />
                  Answer
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-[#0284c7]">
                  <i className="h-2 w-2 rounded-full bg-[#0284c7]" />
                  Service Level
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-red-500">
                  <i className="inline-block h-0.5 w-3 bg-red-500 border-t border-dashed border-red-500" />
                  Target: {Number(targets.serviceLevelPct ?? data?.data?.targets?.serviceLevelPct ?? 90)}%
                </span>
              </>
            }
          >
            <LineChart
              series={queueSeries}
              target={
                targets.serviceLevelPct ??
                data?.data?.targets?.serviceLevelPct
              }
              period={currentPeriod}
              hideLegend={true}
              isSubmodule={isSubmodule}
              showFilters={isFiltersVisible}
              scrollContainerRef={registerScroll}
            />
          </ChartShell>
        </div>

        <div className={isSubmodule ? "col-span-1" : "col-span-1 min-h-[160px] md:min-h-0 md:h-full flex flex-col"}>
          <ChartShell
            title="Average Handling Time"
            darkHeader={isSubmodule}
            tightLeft={!isSubmodule}
            isLoading={isLoading}
            isSubmodule={isSubmodule}
            showFilters={isFiltersVisible}
            series={series.length ? series : data?.data?.series}
            renderModalContent={({ selectedIndex, series: modalSeries }) => (
              <AhtDrillDownModalContent
                series={modalSeries}
                selectedIndex={selectedIndex}
                filters={data?.filters || data?.data?.filters}
                targets={targets}
              />
            )}
            {...cardClickProps}
            legend={
              <>
                <span className="inline-flex items-center gap-1 font-bold text-[#0b3b68]">
                  <i className="h-2 w-2 rounded-full bg-[#0b3b68]" />
                  Call AHT
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-red-500">
                  <i className="inline-block h-0.5 w-3 bg-red-500" />
                  Target: {formatNumber(convertDurationToSeconds(targets.ahtSeconds ?? data?.data?.targets?.ahtSeconds ?? 420))}s
                </span>
              </>
            }
          >
            <AhtChart
              series={
                series.length
                  ? series
                  : data?.data?.series || []
              }
              target={
                targets.ahtSeconds ??
                data?.data?.targets?.ahtSeconds
              }
              period={currentPeriod}
              hideLegend={true}
              isSubmodule={isSubmodule}
              showFilters={isFiltersVisible}
              scrollContainerRef={registerScroll}
            />
          </ChartShell>
        </div>
      </div>
      </div>
    </div>
  );
}

export { ChartShell, VolumeChart, LineChart, AhtChart, CallKpiDashboard, CallKpiDashboard as WfmCallKpiDashboard };
