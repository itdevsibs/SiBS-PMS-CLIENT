import { getUserAdminAccess } from "@/config/accessControl";
import { formatManilaDate, exactEodDateRange } from "./eodDate.js";
import useEodDailyReport from "./useEodDailyReport.js";
import { callRate, completeCallSum, formatCallRate } from "@/components/modules/kpi/callRate.js";
import React, { useEffect, useMemo, useState } from "react";
import AdminSidebar from "@/components/common/layout/AdminSidebar";
import AppHeader from "@/components/common/layout/AppHeader";
import ConfirmationModal from "@/components/common/ui/ConfirmationModal";
import LoadingModal from "@/components/common/ui/LoadingModal";
import TablePagination from "@/components/common/tables/TablePagination";
import DatePicker from "@/components/common/filters/DatePicker";
import MultiSelectDropdown from "@/components/common/filters/MultiSelectDropdown";
import useDashboardPage from "@/hooks/useDashboardPage";
import { getCallsReport, getCallSkills } from "@/lib/axios/kpis";
import TaskOrderVersionReportControls from "@/components/modules/taskorder-ledger/TaskOrderVersionReportControls";
import {
  SOURCE_OPTIONS,
  getTaskOrderOptions,
  getCountryOptions,
  getSkillOptions,
} from "@/config/kpiFiltersConfig";
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Loader2,
  Percent,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

function formatDisplayDate(dateStr) {
  if (!dateStr) return "—";
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  const dateObj = new Date(year, month - 1, day);
  return dateObj.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

function formatSourceAht(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(Number(seconds)) || Number(seconds) < 0) return "--";
  const rounded = Math.round(Number(seconds));
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const secondsPart = rounded % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return hours ? `${pad(hours)}:${pad(minutes)}:${pad(secondsPart)}` : `${pad(minutes)}:${pad(secondsPart)}`;
}

const ALL_EOD_SOURCES = Object.freeze([]);

export default function CallsEodPage() {
  const dashboard = useDashboardPage();
  const access = getUserAdminAccess(dashboard.authUser);
  const managementView = [5,8].includes(access);
  const teamLeaderView = access === 8;

  const userName =
    dashboard.authUser?.name || dashboard.authUser?.username || dashboard.userName || "User";

  const columns = [
    "Country",
    "Language",
    "Skills",
    "Calls Received",
    "Calls Answered",
    "Calls Abandoned",
    "Calls Abandoned after SL",
    "Calls Answered within SL",
    "AHT",
    "Abandoned Rate",
    "SL (Answered within 60 secs.)",
  ];

  // States
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => formatManilaDate()); // Default to today's date
  const [selectedSources, setSelectedSources] = useState([]); // Empty means all sources
  // Ignore any previously selected source immediately, including on role changes.
  const effectiveSources = teamLeaderView ? ALL_EOD_SOURCES : selectedSources;
  const [selectedTaskOrders, setSelectedTaskOrders] = useState([]); // Empty means all task orders
  const [selectedCountries, setSelectedCountries] = useState([]); // Empty means all countries
  const [selectedSkills, setSelectedSkills] = useState([]); // Empty means all skills
  const [skillsByCountry, setSkillsByCountry] = useState({});
  const [countryScopes, setCountryScopes] = useState({});
  const [versionTaskOrders, setVersionTaskOrders] = useState([]);
  const [selectedVersion, setSelectedVersion] = useState("current");
  const [scopeRefreshKey,setScopeRefreshKey] = useState(0);
  const [scopeOptionsError,setScopeOptionsError] = useState("");

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const reportParams = useMemo(() => ({
    ...exactEodDateRange(selectedDate),
    sourceSystem: effectiveSources.length ? effectiveSources.join(",") : "US_VISA",
    taskOrder: selectedTaskOrders.length ? selectedTaskOrders.join(",") : undefined,
    country: selectedCountries.length ? selectedCountries.join(",") : undefined,
    skill: selectedSkills.length ? selectedSkills.join(",") : undefined,
    taskOrderVersionId: selectedVersion,
  }), [selectedDate, effectiveSources, selectedTaskOrders, selectedCountries, selectedSkills, selectedVersion, dashboard.authUser?.username, managementView]);
  const { reportData, isLoading, fetchError, refresh: fetchCallsReport } =
    useEodDailyReport(getCallsReport, reportParams, "Failed to load calls report from server.");

  useEffect(() => {
    let isMounted = true;
    if(managementView)setScopeOptionsError("");
    getCallSkills({onlySkillStatistics:true,taskOrderVersionId:selectedVersion})
      .then((res) => {
        if (!isMounted) return;
        if (!res?.data || !Array.isArray(res.taskOrders)) throw new Error("Published Task Orders are unavailable.");
        // The standalone Calls Report offers only skills present in imported
        // Skill Statistics; never merge the legacy Calls EOD/static list.
        setSkillsByCountry(res.data);
        setCountryScopes(res.countryScopes || {});
        setVersionTaskOrders(res.taskOrders || []);
        if (managementView) setSelectedSources(current => {
          const next = current.filter(source => res.taskOrders.some(order => order.sourceSystem === source));
          return next.length === current.length ? current : next;
        });
      })
      .catch((err) => {
        if(!isMounted)return;
        if(managementView){setSkillsByCountry({});setCountryScopes({});setVersionTaskOrders([]);setSelectedSources([]);setScopeOptionsError(err?.response?.data?.message||err?.message||"Could not load authorized report filters.");}
        else console.warn("Could not load dynamic source skills:", err?.message);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedVersion,scopeRefreshKey,managementView,dashboard.authUser?.username]);

  const sourceOptions = useMemo(() => managementView ? SOURCE_OPTIONS.filter(o=>versionTaskOrders.some(t=>t.sourceSystem===o.value)) : SOURCE_OPTIONS, [managementView,versionTaskOrders]);

  const taskOrderOptions = useMemo(
    () => getTaskOrderOptions(effectiveSources, versionTaskOrders),
    [effectiveSources, versionTaskOrders],
  );

  const countryOptions = useMemo(
    () => {
      const scopedOrders = selectedTaskOrders.length
        ? selectedTaskOrders : taskOrderOptions.map((option) => option.value);
      const names = scopedOrders.flatMap((order) => countryScopes[order] || []);
      return [...new Set(names)].sort((a,b) => a.localeCompare(b)).map((country) => ({value:country,label:country}));
    },
    [selectedTaskOrders, taskOrderOptions, countryScopes],
  );

  const skillOptions = useMemo(
    () => getSkillOptions(
      effectiveSources,
      selectedCountries,
      selectedTaskOrders.length ? selectedTaskOrders : taskOrderOptions.map((option)=>option.value),
      skillsByCountry, countryScopes,
    ),
    [effectiveSources, selectedCountries, selectedTaskOrders, taskOrderOptions, skillsByCountry, countryScopes],
  );

  useEffect(() => {
    const valid = new Set(taskOrderOptions.map((option) => option.value));
    setSelectedTaskOrders((current) => {
      const next = current.filter((taskOrder) => valid.has(taskOrder));
      return next.length === current.length && next.every((item, index) => item === current[index])
        ? current
        : next;
    });
  }, [taskOrderOptions]);

  useEffect(() => {
    const validCountries = new Set(countryOptions.map((option) => option.value));
    setSelectedCountries((current) => {
      const next = current.filter((country) => validCountries.has(country));
      return next.length === current.length && next.every((item, index) => item === current[index])
        ? current
        : next;
    });
  }, [countryOptions]);

  useEffect(() => {
    const validSkills = new Set(skillOptions.map((option) => String(option.value).toLowerCase()));
    setSelectedSkills((current) => {
      const next = current.filter((skill) => validSkills.has(String(skill).toLowerCase()));
      return next.length === current.length && next.every((item, index) => item === current[index])
        ? current
        : next;
    });
  }, [skillOptions]);

  // Source / Task Order / Country / Skill filters are applied by the API.
  // Search only narrows the currently loaded report rows.
  const filteredData = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return reportData;

    return reportData.filter((row) => {
      const country = String(row.country || "").toLowerCase();
      const language = String(row.language || "").toLowerCase();
      const skill = String(row.skill || "").toLowerCase();
      return country.includes(term) || language.includes(term) || skill.includes(term);
    });
  }, [reportData, searchTerm]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedDate, selectedSources, selectedTaskOrders, selectedCountries, selectedSkills, selectedVersion]);

  // Paginated Rows
  const totalItems = filteredData.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedData = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredData.slice(start, start + pageSize);
  }, [filteredData, safeCurrentPage, pageSize]);

  // Source-native metrics stay unavailable when any contributing Skill
  // Statistics group lacks the column; never treat NULL as zero.
  const totals = useMemo(() => {
    const sumRequired = (key) => filteredData.reduce((sum, r) => sum + Number(r[key] || 0), 0);
    const sumNullable = (key) => completeCallSum(filteredData, key);
    const callsReceived = sumRequired("callsReceived");
    const callsAnswered = sumRequired("callsAnswered");
    const callsAbandoned = sumNullable("callsAbandoned");
    const callsAbandonedAfterSl = sumNullable("callsAbandonedAfterSl");
    const callsAnsweredWithinSl = sumNullable("callsAnsweredWithinSl");
    const abandonedRate = formatCallRate(callRate(callsAbandoned, callsReceived));
    const sl = formatCallRate(callRate(callsAnsweredWithinSl, callsAnswered));
    const ahtAvailable = filteredData.length > 0 && filteredData.every((r) =>
      Number(r.callsAnswered || 0) === 0 ||
      (r.ahtHandleSecondsNumerator !== null && r.ahtHandleSecondsNumerator !== undefined &&
       Number(r.ahtHandledCalls) === Number(r.callsAnswered)));
    const ahtCalls = ahtAvailable ? filteredData.reduce((sum,r) => sum + Number(r.ahtHandledCalls || 0), 0) : 0;
    const ahtNumerator = ahtAvailable ? filteredData.reduce((sum,r) => sum + Number(r.ahtHandleSecondsNumerator || 0), 0) : 0;
    const aht = ahtCalls > 0 ? formatSourceAht(ahtNumerator / ahtCalls) : "--";
    return { callsReceived, callsAnswered, callsAbandoned, callsAbandonedAfterSl,
      callsAnsweredWithinSl, aht, abandonedRate, sl };
  }, [filteredData]);

  return (
    <section className="font-jakarta flex h-screen max-h-[100dvh] min-h-screen overflow-hidden bg-[#eef3f7] text-sibs-primary-1">
      <AdminSidebar
        isMobileOpen={dashboard.isMobileSidebarOpen}
        modules={dashboard.modules}
        onLogoutClick={() => dashboard.setShowLogoutModal(true)}
        onMobileClose={() => dashboard.setIsMobileSidebarOpen(false)}
        userName={userName}
        userRole={
          dashboard.authUser?.email ||
          dashboard.authUser?.roleLabel ||
          "Workforce Management"
        }
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader
          title="Calls EOD"
          subtitle="Workforce Management System"
          userName={userName}
          onMenuClick={() => dashboard.setIsMobileSidebarOpen(true)}
          onLogoutClick={() => dashboard.setShowLogoutModal(true)}
        />

        <main className="sibs-scrollbar flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 pb-2.5 pt-2.5 sm:gap-3 sm:px-4 sm:pt-3 lg:px-5">
          {!managementView && <TaskOrderVersionReportControls value={selectedVersion}
            onChange={(version) => { setSelectedVersion(version);setSelectedTaskOrders([]);setSelectedCountries([]);setSelectedSkills([]); }}
            allowCompare={false} reportType="CALLS_WOW"/>}
          {/* Search & Filter Toolbar (Matching WOW Report Filter Design) */}
          <div className="sibs-card relative z-40 overflow-visible shadow-xs shrink-0 p-2 sm:p-2.5 bg-white">
            <div className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 ${teamLeaderView ? "xl:grid-cols-6" : "xl:grid-cols-7"} gap-2 sm:gap-2.5 items-end`}>
              {/* 1. Source System — OM and WFM only */}
              {!teamLeaderView && <div className="w-full">
                <MultiSelectDropdown
                  label="Source System"
                  value={selectedSources}
                  onChange={(value) => {
                    const sources = Array.isArray(value) ? value : [];
                    const allowed = new Set(getTaskOrderOptions(sources, versionTaskOrders).map((item) => item.value));
                    setSelectedSources(sources);
                    setSelectedTaskOrders((current) => current.filter((to) => allowed.has(to)));
                    setSelectedCountries([]);
                    setSelectedSkills([]);
                  }}
                  options={sourceOptions}
                  placeholder="All Sources"
                  allOptionLabel="All Sources"
                />
              </div>}

              {/* 2. Task Order */}
              <div className="w-full">
                <MultiSelectDropdown
                  label="Task Order"
                  value={selectedTaskOrders}
                  onChange={(value) => {setSelectedTaskOrders(Array.isArray(value) ? value : []); if(managementView){setSelectedCountries([]);setSelectedSkills([]);}}}
                  options={taskOrderOptions}
                  placeholder={managementView?"All Assigned Task Orders":"All Task Orders"}
                  allOptionLabel={managementView?"All Assigned Task Orders":"All Task Orders"}
                />
              </div>

              {/* 3. Country */}
              <div className="w-full">
                <MultiSelectDropdown
                  label="Country"
                  value={selectedCountries}
                  onChange={(val) => {setSelectedCountries(Array.isArray(val) ? val : []); if(managementView)setSelectedSkills([]);}}
                  options={countryOptions}
                  placeholder="All Countries"
                  allOptionLabel="All Countries"
                />
              </div>

              {/* 4. Skill */}
              <div className="w-full">
                <MultiSelectDropdown
                  label="Skill"
                  value={selectedSkills}
                  onChange={(value) => setSelectedSkills(Array.isArray(value) ? value : [])}
                  options={skillOptions}
                  placeholder="All Skills"
                  allOptionLabel="All Skills"
                />
              </div>

              {/* 5. Select Date */}
              <div className="w-full">
                <DatePicker
                  label="Select Date"
                  value={selectedDate}
                  onChange={(val) => setSelectedDate(val || formatManilaDate())}
                  getTodayDate={formatManilaDate}
                  resetOnClear
                />
              </div>

              {/* 6. Search */}
              <div className="w-full">
                <span className="mb-0.5 block text-[9.5px] font-extrabold uppercase text-sibs-tertiary-5">
                  Search
                </span>
                <div className="relative flex h-8 items-center rounded-lg border border-sibs-tertiary-8 bg-white px-2.5 hover:border-sibs-primary-1 transition-colors focus-within:border-sibs-primary-1 focus-within:ring-1 focus-within:ring-sibs-primary-1/20">
                  <Search size={12} className="text-slate-400 shrink-0 mr-1.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search country/lang..."
                    className="w-full bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 outline-none"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm("")}
                      className="ml-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              {/* 7. Refresh Action */}
              <div className="flex items-center gap-1.5 w-full justify-end">
                <button
                  type="button"
                  onClick={()=>{if(managementView)setScopeRefreshKey(k=>k+1);fetchCallsReport();}}
                  disabled={isLoading}
                  title="Refresh data"
                  className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#042c51] bg-[#042c51] px-3 text-xs font-bold text-white shadow-2xs transition hover:bg-[#063d70] hover:border-[#063d70] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    size={12}
                    className={`shrink-0 ${isLoading ? "animate-spin text-white" : ""}`}
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
          </div>

          {/* High-level KPI summary cards - Compact corporate sizing matching Occupancy */}
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-1.5 sm:gap-2">
            {/* 1. Date */}
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-2xs transition-all hover:border-slate-300">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate"
                  title="Report Date"
                >
                  Date
                </span>
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600">
                  <Calendar size={11} />
                </div>
              </div>
              <div className="mt-0.5 text-xs sm:text-sm font-extrabold text-sibs-primary-1 leading-snug truncate" title={selectedDate}>
                {formatDisplayDate(selectedDate)}
              </div>
            </div>

            {/* 2. Calls Received */}
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-2xs transition-all hover:border-slate-300">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate"
                  title="Calls Received"
                >
                  Calls Received
                </span>
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600">
                  <PhoneIncoming size={11} />
                </div>
              </div>
              <div className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {isLoading ? (
                  <div className="h-6 w-16 rounded bg-slate-200 animate-pulse my-0.5" />
                ) : (
                  filteredData.length === 0 ? "—" : totals.callsReceived.toLocaleString()
                )}
              </div>
            </div>

            {/* 3. Calls Answered */}
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-2xs transition-all hover:border-slate-300">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate"
                  title="Calls Answered"
                >
                  Calls Answered
                </span>
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600">
                  <PhoneCall size={11} />
                </div>
              </div>
              <div className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {isLoading ? (
                  <div className="h-6 w-16 rounded bg-slate-200 animate-pulse my-0.5" />
                ) : (
                  filteredData.length === 0 ? "—" : totals.callsAnswered.toLocaleString()
                )}
              </div>
            </div>

            {/* 4. Calls Abandoned */}
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-2xs transition-all hover:border-slate-300">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate"
                  title="Calls Abandoned"
                >
                  Calls Abandoned
                </span>
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600">
                  <PhoneOff size={11} />
                </div>
              </div>
              <div className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {isLoading ? (
                  <div className="h-6 w-14 rounded bg-slate-200 animate-pulse my-0.5" />
                ) : (
                  filteredData.length === 0 ? "—" : totals.callsAbandoned === null ? "—" : totals.callsAbandoned.toLocaleString()
                )}
              </div>
            </div>

            {/* 5. Average AHT */}
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-2xs transition-all hover:border-slate-300">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate"
                  title="Average AHT"
                >
                  Average AHT
                </span>
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600">
                  <Clock size={11} />
                </div>
              </div>
              <div className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {isLoading ? (
                  <div className="h-6 w-14 rounded bg-slate-200 animate-pulse my-0.5" />
                ) : (
                  filteredData.length === 0 ? "—" : totals.aht
                )}
              </div>
            </div>

            {/* 6. Abandoned Rate */}
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-2xs transition-all hover:border-slate-300">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate"
                  title="Abandoned Rate"
                >
                  Abandoned Rate
                </span>
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600">
                  <Percent size={11} />
                </div>
              </div>
              <div className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {isLoading ? (
                  <div className="h-6 w-16 rounded bg-slate-200 animate-pulse my-0.5" />
                ) : (
                  filteredData.length === 0 ? "—" : totals.abandonedRate
                )}
              </div>
            </div>

            {/* 7. Service Level (60s) */}
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-2xs transition-all hover:border-slate-300">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate"
                  title="Service Level (60s)"
                >
                  Service Level (60s)
                </span>
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600">
                  <ShieldCheck size={11} />
                </div>
              </div>
              <div className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {isLoading ? (
                  <div className="h-6 w-16 rounded bg-slate-200 animate-pulse my-0.5" />
                ) : (
                  filteredData.length === 0 ? "—" : totals.sl
                )}
              </div>
            </div>
          </div>

          
          {scopeOptionsError && <p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{scopeOptionsError}</p>}
          {fetchError && (
            <div className="shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="m-0 font-medium">{fetchError}</p>
              </div>
            </div>
          )}

          {/* Table Container */}
          <div className="flex min-h-[360px] lg:min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-auto lg:overflow-x-hidden sibs-scrollbar">
              <table className="w-full min-w-[980px] lg:min-w-0 table-auto border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#0d3b66] bg-[#042c51] text-white shadow-2xs">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Country
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Language
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Skills
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Calls Received
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Calls Answered
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Calls Abandoned
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Calls Abandoned after SL
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Calls Answered within SL
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider text-white">
                      AHT
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Abandoned Rate
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider text-white">
                      SL (Answered within 60 secs.)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {isLoading ? (
                    Array.from({ length: 10 }).map((_, i) => (
                      <tr key={`skeleton-${i}`} className="animate-pulse">
                        <td className="px-4 py-3">
                          <div className="h-4 w-28 bg-slate-200 rounded-md" />
                        </td>
                        <td className="px-4 py-3">
                          <div className="h-4 w-24 bg-slate-200 rounded-md" />
                        </td>
                        <td className="px-4 py-3">
                          <div className="h-5 w-20 bg-slate-200 rounded-md" />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="h-4 w-14 bg-slate-200 rounded-md ml-auto" />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="h-4 w-14 bg-slate-200 rounded-md ml-auto" />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="h-4 w-14 bg-slate-200 rounded-md ml-auto" />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="h-4 w-14 bg-slate-200 rounded-md ml-auto" />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="h-4 w-14 bg-slate-200 rounded-md ml-auto" />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="h-4 w-14 bg-slate-200 rounded-md ml-auto" />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="h-4 w-14 bg-slate-200 rounded-md ml-auto" />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="h-4 w-16 bg-slate-200 rounded-md ml-auto" />
                        </td>
                      </tr>
                    ))
                  ) : paginatedData.length > 0 ? (
                    paginatedData.map((row, idx) => {
                      const isAbandonedZero = row.callsAbandoned === 0;
                      const isAbandonedAfterSlZero = row.callsAbandonedAfterSl === 0;
                      const slNumber = parseFloat(row.sl);
                      const isHighSL = slNumber >= 80;

                      return (
                        <tr
                          key={`${row.country}-${row.language}-${row.skill || ""}-${idx}`}
                          className={`transition-colors hover:bg-sky-50/60 ${
                            idx % 2 === 0 ? "bg-white" : "bg-slate-50/40"
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-900">
                            {row.country || "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                            {row.language || "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className="inline-flex items-center rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#0b3b68] border border-sky-200/80 shadow-2xs">
                              {row.skill || "—"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-slate-900">
                            {(row.callsReceived ?? 0).toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-emerald-600">
                            {(row.callsAnswered ?? 0).toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <span
                              className={`font-semibold ${
                                isAbandonedZero
                                  ? "text-slate-400"
                                  : "text-rose-600 font-bold"
                              }`}
                            >
                              {row.callsAbandoned === null ? "—" : (row.callsAbandoned ?? 0).toLocaleString()}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <span
                              className={`font-semibold ${
                                isAbandonedAfterSlZero
                                  ? "text-slate-400"
                                  : "text-amber-600 font-bold"
                              }`}
                            >
                              {row.callsAbandonedAfterSl === null ? "—" : (row.callsAbandonedAfterSl ?? 0).toLocaleString()}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-[#0b3b68]">
                            {row.callsAnsweredWithinSl === null ? "—" : (row.callsAnsweredWithinSl ?? 0).toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-slate-800">
                            {row.aht || "--"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <span
                              className={`inline-block font-bold ${
                                isAbandonedZero
                                  ? "text-slate-400"
                                  : "text-rose-600"
                              }`}
                            >
                              {row.abandonedRate || "--"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <span
                              className={`inline-flex items-center justify-end font-bold ${
                                !Number.isFinite(slNumber) ? "text-slate-400" : isHighSL
                                  ? "text-emerald-700"
                                  : "text-amber-600"
                              }`}
                            >
                              {row.sl || "--"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={11} className="py-24 text-center text-sm text-slate-400">
                        {reportData.length === 0
                          ? fetchError ? "Unable to load calls for the selected date." : `No calls recorded for ${formatDisplayDate(selectedDate)} and the selected filters.`
                          : "No matching records found."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {filteredData.length > 0 && (
              <TablePagination
                currentPage={safeCurrentPage}
                totalPages={totalPages}
                totalItems={totalItems}
                pageSize={pageSize}
                onPageChange={(page) => setCurrentPage(page)}
                itemLabel="records"
                className="shrink-0"
                extraLeft={
                  <div className="flex items-center gap-1.5 ml-2">
                    <span className="text-slate-500 font-normal">Rows per page:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 shadow-2xs outline-none focus:border-[#0b3b68] cursor-pointer"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>
                }
              />
            )}
          </div>
        </main>
      </div>

      <ConfirmationModal
        isOpen={dashboard.showLogoutModal}
        title="Confirm logout"
        message="Are you sure you want to logout?"
        cancelText="Cancel"
        confirmText="Logout"
        onCancel={() => dashboard.setShowLogoutModal(false)}
        onConfirm={dashboard.handleLogout}
        tone="neutral"
      />

      <LoadingModal
        isOpen={dashboard.isLoggingOut}
        title="Logging out"
        message="Please wait while we end your session."
      />
    </section>
  );
}
