import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { getEmailKpis, getEmailsReport } from "@/lib/axios/kpis";
import DailyBreakdownLineChart from "@/components/common/charts/DailyBreakdownLineChart.jsx";
import { callCount, callRate, formatCallRate } from "./callRate.js";

const EMAILS_DAILY_SERIES_CONFIG = [
  {
    id: "emailVolume",
    label: "Email Volume",
    shortLabel: "Volume",
    color: "#0b3b68",
    strokeWidth: 2.5,
  },
  {
    id: "resolved",
    label: "Resolved",
    shortLabel: "Resolved",
    color: "#2f6f9f",
    strokeWidth: 2.25,
  },
  {
    id: "resolvedWithinSla",
    label: "Resolved Within SLA",
    shortLabel: "Within SLA",
    color: "#0ea5e9",
    strokeWidth: 2,
  },
  {
    id: "resolvedOutsideSla",
    label: "Resolved Outside SLA",
    shortLabel: "Outside SLA",
    color: "#f59e0b",
    strokeWidth: 2,
    dashArray: "5 3",
  },
  {
    id: "resolvedByNonSibs",
    label: "Resolved by Non-SiBS",
    shortLabel: "Non-SiBS",
    color: "#e11d48",
    strokeWidth: 2,
    dashArray: "3 3",
  },
];

function buildEmailsDailyChartData(rawSeries = []) {
  if (!Array.isArray(rawSeries)) return [];
  return rawSeries.map((item) => {
    const emailVolume = callCount(item?.emailVolume);
    const resolved = callCount(item?.handled ?? item?.resolved);
    const resolvedWithinSla = callCount(item?.handledWithinSla ?? item?.resolvedWithinSla);

    const rawOutsideSla = callCount(item?.resolvedOutsideSla ?? item?.handledOutsideSla);
    const resolvedOutsideSla =
      rawOutsideSla !== null
        ? rawOutsideSla
        : resolved !== null && resolvedWithinSla !== null
        ? Math.max(0, resolved - resolvedWithinSla)
        : null;

    const rawNonSibs = callCount(item?.unresolved ?? item?.resolvedByNonSibs);
    const resolvedByNonSibs =
      rawNonSibs !== null
        ? rawNonSibs
        : emailVolume !== null && resolved !== null
        ? Math.max(0, emailVolume - resolved)
        : null;

    return {
      key: item?.key,
      label: item?.label,
      emailVolume,
      resolved,
      resolvedWithinSla,
      resolvedOutsideSla,
      resolvedByNonSibs,
      tooltipRates: [
        {
          label: "ERR %",
          valueText: formatCallRate(callRate(resolved, emailVolume)),
          colorClass: "text-emerald-700",
        },
        {
          label: "SL %",
          valueText: formatCallRate(callRate(resolvedWithinSla, resolved)),
          colorClass: "text-[#0b3b68]",
        },
        {
          label: "Non-SiBS %",
          valueText: formatCallRate(callRate(resolvedByNonSibs, emailVolume)),
          colorClass: "text-rose-600",
        },
      ],
    };
  });
}

function formatNumber(value, digits = 0) {
  const num = Number(value || 0);
  return num.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function formatPercent(value) {
  const num = Number(value || 0);
  if (num >= 100 || num.toFixed(2) === "100.00") return "100%";
  return `${formatNumber(num, 2)}%`;
}

function formatUtcDate(date) {
  return date.toISOString().slice(0, 10);
}

function toDateOnly(value) {
  if (!value) return undefined;
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return formatUtcDate(parsed);
}

// Mirrors server WoW rule in callKpiService.js: weeks start Sunday and end Saturday,
// where Week 1 is the Sunday-Saturday week containing January 1.
function resolvePeriodDateRange(item) {
  if (!item) return { dateFrom: undefined, dateTo: undefined };

  const explicitFrom = toDateOnly(item.startDate || item.dateFrom);
  const explicitTo = toDateOnly(item.endDate || item.dateTo);
  if (explicitFrom) {
    return { dateFrom: explicitFrom, dateTo: explicitTo || explicitFrom };
  }

  const key = String(item.key || "").trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return { dateFrom: key, dateTo: key };
  }

  const weekMatch = /^(\d{4})-W(\d{1,2})$/i.exec(key);
  if (weekMatch) {
    const year = Number(weekMatch[1]);
    const week = Number(weekMatch[2]);
    const jan1 = new Date(Date.UTC(year, 0, 1));
    const firstSunday = new Date(Date.UTC(year, 0, 1 - jan1.getUTCDay()));
    const start = new Date(firstSunday.getTime());
    start.setUTCDate(start.getUTCDate() + (week - 1) * 7);
    const end = new Date(start.getTime());
    end.setUTCDate(end.getUTCDate() + 6);
    return { dateFrom: formatUtcDate(start), dateTo: formatUtcDate(end) };
  }

  const monthMatch = /^(\d{4})-(\d{2})$/.exec(key);
  if (monthMatch) {
    const year = Number(monthMatch[1]);
    const month = Number(monthMatch[2]);
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 0));
    return { dateFrom: formatUtcDate(start), dateTo: formatUtcDate(end) };
  }

  const quarterMatch = /^(\d{4})-Q([1-4])$/i.exec(key);
  if (quarterMatch) {
    const year = Number(quarterMatch[1]);
    const quarter = Number(quarterMatch[2]);
    const startMonth = (quarter - 1) * 3;
    const start = new Date(Date.UTC(year, startMonth, 1));
    const end = new Date(Date.UTC(year, startMonth + 3, 0));
    return { dateFrom: formatUtcDate(start), dateTo: formatUtcDate(end) };
  }

  if (/^\d{4}$/.test(key)) {
    return { dateFrom: `${key}-01-01`, dateTo: `${key}-12-31` };
  }

  return { dateFrom: undefined, dateTo: undefined };
}

export default function EmailsDrillDownModalContent({
  series = [],
  selectedIndex = 0,
  filters = {},
  targets = {},
  standalone = false,
}) {
  const activeItem = series[selectedIndex] || null;
  const [rows, setRows] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCountry, setSelectedCountry] = useState("");
  const [reportView, setReportView] = useState("report1");
  const [dailySeries, setDailySeries] = useState([]);
  const [isDailyLoading, setIsDailyLoading] = useState(false);
  const [dailyError, setDailyError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const tableContainerRef = useRef(null);

  const { dateFrom, dateTo } = useMemo(
    () => resolvePeriodDateRange(activeItem),
    [activeItem],
  );

  useEffect(() => {
    let isCancelled = false;

    async function fetchDrillDown() {
      setIsLoading(true);
      setError(null);
      setCurrentPage(1);
      setSelectedCountry("");
      setSearchQuery("");
      try {
        const params = {
          taskOrder: filters?.taskOrder || undefined,
          country: filters?.country || undefined,
          taskOrderVersionId: filters?.taskOrderVersionId || "current",
          dateFrom,
          dateTo,
        };
        const res = await getEmailsReport(params);
        if (isCancelled) return;
        const nextRows = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setRows(nextRows);
      } catch (err) {
        if (isCancelled) return;
        setRows([]);
        setError(
          err?.response?.data?.message || err?.message || "Failed to load emails drill-down data.",
        );
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }

    if (activeItem) {
      void fetchDrillDown();
    } else {
      setRows([]);
      setIsLoading(false);
    }

    return () => {
      isCancelled = true;
    };
  }, [
    activeItem?.key,
    dateFrom,
    dateTo,
    filters?.taskOrder,
    filters?.country,
    filters?.taskOrderVersionId,
  ]);

  useEffect(() => {
    const el = tableContainerRef.current;
    if (standalone || !el || reportView !== "report1") return undefined;

    const updatePageSize = () => {
      const headerHeight = el.querySelector("thead")?.getBoundingClientRect().height || 34;
      const sampleRowHeight = el.querySelector("tbody tr")?.getBoundingClientRect().height || 33;
      const available = el.clientHeight - headerHeight - 1;
      const fitCount = Math.max(8, Math.floor(available / Math.max(28, sampleRowHeight)));
      setPageSize((prev) => (prev === fitCount ? prev : fitCount));
    };

    updatePageSize();
    const observer = new ResizeObserver(updatePageSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isLoading, rows.length, reportView, standalone]);

  const countryOptions = useMemo(() => {
    const set = new Set();
    rows.forEach((row) => {
      if (row?.country) set.add(String(row.country));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (selectedCountry && String(row?.country || "") !== selectedCountry) return false;
      if (!q) return true;
      return [row.country, row.owner]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q));
    });
  }, [rows, searchQuery, selectedCountry]);

  const summary = useMemo(() => {
    let emailVolume = 0;
    let resolved = 0;
    let unresolved = 0;
    let resolvedWithinSla = 0;
    let resolvedOutsideSla = 0;

    filteredRows.forEach((row) => {
      emailVolume += Number(row?.emailVolume || 0);
      resolved += Number(row?.resolved || 0);
      unresolved += Number(row?.unresolved || 0);
      resolvedWithinSla += Number(row?.resolvedWithinSla || 0);
      resolvedOutsideSla += Number(row?.resolvedOutsideSla || 0);
    });

    const errPct = emailVolume > 0 ? (resolved / emailVolume) * 100 : 0;
    const unresolvedPct = emailVolume > 0 ? (unresolved / emailVolume) * 100 : 0;
    const serviceLevelPct = resolved > 0 ? (resolvedWithinSla / resolved) * 100 : 0;
    const outsideSlaPct = resolved > 0 ? (resolvedOutsideSla / resolved) * 100 : 0;

    return {
      emailVolume,
      resolved,
      unresolved,
      resolvedWithinSla,
      resolvedOutsideSla,
      errPct,
      unresolvedPct,
      serviceLevelPct,
      outsideSlaPct,
    };
  }, [filteredRows]);

  const hasActiveItem = Boolean(activeItem);
  const hasSearchFilter = Boolean(searchQuery.trim());
  const canFetchDaily = !standalone && reportView === "report2" && hasActiveItem && Boolean(dateFrom && dateTo);
  const isDailyEmptyByFilter = hasSearchFilter && !isLoading && filteredRows.length === 0;
  const dailyFilterNote = hasSearchFilter ? "Trend scoped to country/period" : null;

  useEffect(() => {
    if (!canFetchDaily || isDailyEmptyByFilter) return undefined;

    let isCancelled = false;

    async function fetchDailyBreakdown() {
      setIsDailyLoading(true);
      setDailyError(null);

      try {
        const params = {
          period: "custom",
          from: dateFrom,
          to: dateTo,
          taskOrder: filters?.taskOrder || undefined,
          country: selectedCountry || filters?.country || undefined,
          taskOrderVersionId: filters?.taskOrderVersionId || "current",
        };
        const res = await getEmailKpis(params);
        if (isCancelled) return;
        const payload = res?.data?.data || res?.data || res;
        const nextSeries = Array.isArray(payload?.series) ? payload.series : [];
        setDailySeries(nextSeries);
      } catch (err) {
        if (isCancelled) return;
        setDailySeries([]);
        setDailyError(
          err?.response?.data?.message || err?.message || "Failed to load daily email breakdown.",
        );
      } finally {
        if (!isCancelled) setIsDailyLoading(false);
      }
    }

    void fetchDailyBreakdown();

    return () => {
      isCancelled = true;
    };
  }, [
    canFetchDaily,
    isDailyEmptyByFilter,
    activeItem?.key,
    dateFrom,
    dateTo,
    selectedCountry,
    filters?.taskOrder,
    filters?.country,
    filters?.taskOrderVersionId,
  ]);

  const eodNoData = standalone && filteredRows.length === 0;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedData = filteredRows.slice(startIdx, startIdx + pageSize);

  useEffect(() => {
    const el = tableContainerRef.current;
    if (standalone || !el || isLoading || reportView !== "report1") return;
    if (el.scrollHeight > el.clientHeight + 1 && pageSize > 5) {
      setPageSize((prev) => prev - 1);
    }
  }, [pageSize, safePage, isLoading, filteredRows.length, reportView, standalone]);

  const pageNumbers = useMemo(() => {
    const pages = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (safePage > 3) pages.push("...");
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i += 1) pages.push(i);
    if (safePage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
    return pages;
  }, [safePage, totalPages]);

  const targetSlPct = Number(targets?.serviceLevelPct ?? 90);
  const targetErrPct = Number(targets?.errPct ?? 95);

  return (
    <div className={standalone ? "flex min-h-[360px] flex-1 flex-col gap-2.5" : "flex h-full min-h-0 flex-col gap-2.5"}>
      {/* Top Toolbar: Search + Country Filter + Report 1/2 Toggle + Date Range */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3.5 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search
              size={13}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search country, owner/queue..."
              className="w-full rounded border border-slate-300 bg-white py-1 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#103B63] focus:outline-none"
            />
          </div>

          <select
            value={selectedCountry}
            onChange={(e) => {
              setSelectedCountry(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by country"
            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 focus:border-[#103B63] focus:outline-none cursor-pointer"
          >
            <option value="">All Countries ({countryOptions.length})</option>
            {countryOptions.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>

          {!standalone && <div
            className="inline-flex items-center rounded border border-slate-300 bg-slate-100 p-0.5"
            role="group"
            aria-label="Report view toggle"
          >
            <button
              type="button"
              onClick={() => {
                setReportView("report1");
                setCurrentPage(1);
              }}
              className={`rounded px-2.5 py-0.5 text-xs font-bold transition-colors cursor-pointer ${
                reportView === "report1"
                  ? "bg-[#103B63] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Report 1
            </button>
            <button
              type="button"
              onClick={() => {
                setReportView("report2");
                setCurrentPage(1);
              }}
              className={`rounded px-2.5 py-0.5 text-xs font-bold transition-colors cursor-pointer ${
                reportView === "report2"
                  ? "bg-[#103B63] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Report 2
            </button>
          </div>}

          {(selectedCountry || searchQuery) ? (
            <button
              type="button"
              onClick={() => {
                setSelectedCountry("");
                setSearchQuery("");
                setCurrentPage(1);
              }}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Reset
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          {dateFrom && dateTo ? (
            <span>
              {standalone ? "Report Date: " : "Date Range: "}<strong className="text-[#103B63]">{dateFrom}</strong>{!standalone && <> to{" "}
              <strong className="text-[#103B63]">{dateTo}</strong></>}
            </span>
          ) : null}
        </div>
      </div>

      {/* 5 Live Summary Cards */}
      {!(standalone && error) && <div className="shrink-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <div className="rounded border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            Email Volume
          </div>
          <div className="mt-0.5 text-lg font-black text-[#103B63] tabular-nums">
            {isLoading ? "--" : eodNoData ? "—" : summary.emailVolume.toLocaleString()}
          </div>
        </div>

        <div className="rounded border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            <span>Resolved</span>
            {!isLoading && !eodNoData ? (
              <span className="text-[10px] font-bold text-emerald-700">
                {summary.errPct.toFixed(2)}%
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 text-lg font-black text-emerald-600 tabular-nums">
            {isLoading ? "--" : eodNoData ? "—" : summary.resolved.toLocaleString()}
          </div>
        </div>

        <div className="rounded border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            <span>Resolved by Non-SiBS</span>
            {!isLoading && !eodNoData ? (
              <span className="text-[10px] font-bold text-rose-600">
                {summary.unresolvedPct.toFixed(2)}%
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 text-lg font-black text-rose-600 tabular-nums">
            {isLoading ? "--" : eodNoData ? "—" : summary.unresolved.toLocaleString()}
          </div>
        </div>

        <div className="rounded border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            Resolved Within SL
          </div>
          <div className="mt-0.5 text-lg font-black text-[#0b3b68] tabular-nums">
            {isLoading ? "--" : eodNoData ? "—" : summary.resolvedWithinSla.toLocaleString()}
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            Service Level %
          </div>
          <div
            className={`mt-0.5 text-lg font-black tabular-nums ${
              isLoading || eodNoData
                ? "text-slate-400"
                : summary.serviceLevelPct >= targetSlPct
                ? "text-emerald-600"
                : "text-amber-600"
            }`}
          >
            {isLoading ? "--" : eodNoData ? "—" : `${summary.serviceLevelPct.toFixed(2)}%`}
          </div>
        </div>
      </div>}

      {reportView === "report2" ? (
        (() => {
          const slMet = summary.serviceLevelPct >= targetSlPct;
          const errMet = summary.errPct >= targetErrPct;
          const slVariance = summary.serviceLevelPct - targetSlPct;
          const errVariance = summary.errPct - targetErrPct;

          return (
            <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
              <DailyBreakdownLineChart
                title="Daily Email Volume Breakdown"
                data={canFetchDaily && !isDailyEmptyByFilter ? buildEmailsDailyChartData(dailySeries) : []}
                seriesConfig={EMAILS_DAILY_SERIES_CONFIG}
                isLoading={canFetchDaily && !isDailyEmptyByFilter ? isDailyLoading : false}
                error={canFetchDaily && !isDailyEmptyByFilter ? dailyError : null}
                emptyMessage="No per-day email breakdown records available for this period."
                periodLabel={activeItem?.label || ""}
                dateFrom={dateFrom}
                dateTo={dateTo}
                filterNote={canFetchDaily && !isDailyEmptyByFilter ? dailyFilterNote : null}
              />

              {/* Compact Target & SLA Performance Strip */}
              <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2">
                <div className="rounded border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                    SL Variance vs Target
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className={`text-sm font-black tabular-nums ${slMet ? "text-emerald-700" : "text-amber-700"}`}>
                      {slVariance >= 0 ? `+${slVariance.toFixed(2)}%` : `${slVariance.toFixed(2)}%`}
                    </span>
                    <span className="text-[10px] text-slate-400 truncate">
                      {formatPercent(summary.serviceLevelPct)} vs {targetSlPct}%
                    </span>
                  </div>
                </div>

                <div className="rounded border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                    ERR Variance vs Target
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className={`text-sm font-black tabular-nums ${errMet ? "text-emerald-700" : "text-amber-700"}`}>
                      {errVariance >= 0 ? `+${errVariance.toFixed(2)}%` : `${errVariance.toFixed(2)}%`}
                    </span>
                    <span className="text-[10px] text-slate-400 truncate">
                      {formatPercent(summary.errPct)} vs {targetErrPct}%
                    </span>
                  </div>
                </div>

                <div className="rounded border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                    SLA Miss Rate
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className="text-sm font-black text-[#103B63] tabular-nums">
                      {formatPercent(summary.outsideSlaPct)}
                    </span>
                    <span className="text-[10px] text-slate-400 truncate">
                      {formatNumber(summary.resolvedOutsideSla)} outside SLA
                    </span>
                  </div>
                </div>

                <div className="rounded border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                    Resolved by Non-SiBS Rate
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className="text-sm font-black text-[#103B63] tabular-nums">
                      {formatPercent(summary.unresolvedPct)}
                    </span>
                    <span className="text-[10px] text-slate-400 truncate">
                      {formatNumber(summary.unresolved)} resolved by Non-SiBS
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden rounded border border-slate-200 bg-white shadow-2xs">
          {/* Table Area */}
          <div ref={tableContainerRef} className={standalone ? "flex-1 min-h-[240px] overflow-auto" : "flex-1 min-h-0 overflow-hidden"}>
            {error ? (
              <div className="flex h-full items-center justify-center p-6">
                <div className="flex items-center gap-2 rounded border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{error}</span>
                </div>
              </div>
            ) : (
              <table className="w-full table-auto border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-[#103B63]">
                  <tr>
                    <th className="px-2.5 py-2 text-[10px] font-extrabold uppercase tracking-wider leading-tight text-white">
                      Country
                    </th>
                    <th className="px-2.5 py-2 text-[10px] font-extrabold uppercase tracking-wider leading-tight text-white">
                      Owner / Queue
                    </th>
                    <th className="px-2.5 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider leading-tight text-white">
                      Email Volume
                    </th>
                    <th className="px-2.5 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider leading-tight text-white">
                      Resolved
                    </th>
                    <th className="px-2.5 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider leading-tight text-white">
                      Resolved by Non-SiBS
                    </th>
                    <th className="px-2.5 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider leading-tight text-white">
                      Resolved w/ SLA
                    </th>
                    <th className="px-2.5 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider leading-tight text-white">
                      Outside SLA
                    </th>
                    <th className="px-2.5 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider leading-tight text-white">
                      ERR %
                    </th>
                    <th className="px-2.5 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider leading-tight text-white">
                      Service Level %
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {isLoading ? (
                    Array.from({ length: 15 }).map((_, i) => (
                      <tr key={`skeleton-${i}`} className="animate-pulse">
                        {Array.from({ length: 9 }).map((__, colIdx) => (
                          <td key={colIdx} className="px-2.5 py-1.5">
                            <div
                              className={`h-3.5 rounded bg-slate-200 ${
                                colIdx < 2 ? "w-24" : "ml-auto w-12"
                              }`}
                            />
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : paginatedData.length > 0 ? (
                    paginatedData.map((row, idx) => {
                      const isUnresolvedZero = (row.unresolved ?? 0) === 0;
                      const isOutsideSlaZero = (row.resolvedOutsideSla ?? 0) === 0;
                      const isHighSl = Number(row.serviceLevelPct || 0) >= targetSlPct;

                      return (
                        <tr
                          key={`${row.country}-${row.owner}-${idx}`}
                          className={`transition-colors hover:bg-sky-50/60 ${
                            idx % 2 === 0 ? "bg-white" : "bg-slate-50/40"
                          }`}
                        >
                          <td className="whitespace-nowrap px-2.5 py-1.5 font-bold text-slate-900">
                            {row.country || "—"}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 font-semibold text-slate-700 max-w-[260px] truncate" title={row.owner || ""}>
                            {row.owner || "—"}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-bold text-slate-900 tabular-nums">
                            {(row.emailVolume ?? 0).toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-bold text-emerald-600 tabular-nums">
                            {(row.resolved ?? 0).toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                            <span
                              className={`font-semibold ${
                                isUnresolvedZero ? "text-slate-400" : "text-rose-600 font-bold"
                              }`}
                            >
                              {(row.unresolved ?? 0).toLocaleString()}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-semibold text-[#0b3b68] tabular-nums">
                            {(row.resolvedWithinSla ?? 0).toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                            <span
                              className={`font-semibold ${
                                isOutsideSlaZero ? "text-slate-400" : "text-amber-600 font-bold"
                              }`}
                            >
                              {(row.resolvedOutsideSla ?? 0).toLocaleString()}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-bold text-[#245d8f] tabular-nums">
                            {formatPercent(row.errPct)}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                            <span
                              className={`inline-block font-extrabold ${
                                isHighSl ? "text-emerald-600" : "text-amber-600"
                              }`}
                            >
                              {formatPercent(row.serviceLevelPct)}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-xs font-semibold text-slate-500">
                        No email records found for {activeItem?.label || "this period"}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination Footer */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/80 px-4 py-2 text-xs text-slate-600">
            <span>
              Showing{" "}
              <strong className="text-slate-900">
                {filteredRows.length === 0 ? 0 : startIdx + 1}
              </strong>{" "}
              to{" "}
              <strong className="text-slate-900">
                {Math.min(startIdx + pageSize, filteredRows.length)}
              </strong>{" "}
              of <strong className="text-slate-900">{filteredRows.length}</strong> records
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft size={13} />
                Previous
              </button>

              {pageNumbers.map((page, i) =>
                page === "..." ? (
                  <span key={`ellipsis-${i}`} className="px-1.5 text-slate-400">
                    ...
                  </span>
                ) : (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    className={`min-w-[28px] rounded px-2 py-1 text-xs font-bold transition-colors cursor-pointer ${
                      page === safePage
                        ? "bg-[#103B63] text-white"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {page}
                  </button>
                ),
              )}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
                <ChevronRight size={13} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
