import { getUserAdminAccess } from "@/config/accessControl";
import { formatManilaDate, exactEodDateRange } from "./eodDate.js";
import useEodDailyReport from "./useEodDailyReport.js";
import React, { useEffect, useMemo, useState } from "react";
import AdminSidebar from "@/components/common/layout/AdminSidebar";
import AppHeader from "@/components/common/layout/AppHeader";
import ConfirmationModal from "@/components/common/ui/ConfirmationModal";
import LoadingModal from "@/components/common/ui/LoadingModal";
import DatePicker from "@/components/common/filters/DatePicker";
import MultiSelectDropdown from "@/components/common/filters/MultiSelectDropdown";
import useDashboardPage from "@/hooks/useDashboardPage";
import { getChatReport, getCallSkills } from "@/lib/axios/kpis";
import TaskOrderVersionReportControls from "@/components/modules/taskorder-ledger/TaskOrderVersionReportControls";
import {
  SOURCE_OPTIONS as KPI_SOURCE_OPTIONS,
  getTaskOrderOptions,
  GENERIC_SKILL_OPTIONS,
  getSkillsForCountries,
} from "@/config/kpiFiltersConfig";
import {
  AlertCircle,
  Calendar,
  Clock,
  MessageCircle,
  MessageSquareCheck,
  MessageSquareOff,
  Percent,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

function formatDisplayDate(dateStr) {
  if (!dateStr) return "—";
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

function formatDuration(seconds) {
  if (!Number.isFinite(Number(seconds)) || Number(seconds) <= 0) return "--";
  const total = Math.round(Number(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const ALL_EOD_SOURCES = Object.freeze([]);

export default function ChatsEodPage() {
  const dashboard = useDashboardPage();
  const access = getUserAdminAccess(dashboard.authUser);
  const managementView = [5,8].includes(access);
  const teamLeaderView = access === 8;
  const userName = dashboard.authUser?.name || dashboard.authUser?.username || dashboard.userName || "User";

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => formatManilaDate());
  const [selectedSources, setSelectedSources] = useState([]); // Empty means all sources
  // Ignore any previously selected source immediately, including on role changes.
  const effectiveSources = teamLeaderView ? ALL_EOD_SOURCES : selectedSources;
  const [selectedTaskOrders, setSelectedTaskOrders] = useState([]); // Empty means all task orders
  const [selectedCountries, setSelectedCountries] = useState([]);
  const [selectedSkills, setSelectedSkills] = useState([]); // Empty means all skills
  const [skillsByCountry, setSkillsByCountry] = useState({});
  const [countryScopes, setCountryScopes] = useState({});
  const [liveTaskOrders, setLiveTaskOrders] = useState([]);
  const [selectedVersion, setSelectedVersion] = useState("current");
  const [scopeRefreshKey,setScopeRefreshKey] = useState(0);
  const [scopeOptionsError,setScopeOptionsError] = useState("");

  const reportParams = useMemo(() => ({
    ...exactEodDateRange(selectedDate),
    sourceSystem: effectiveSources.length ? effectiveSources.join(",") : "US_VISA",
    taskOrder: selectedTaskOrders.length ? selectedTaskOrders.join(",") : undefined,
    country: selectedCountries.length ? selectedCountries.join(",") : undefined,
    skill: selectedSkills.length ? selectedSkills.join(",") : undefined,
    taskOrderVersionId: selectedVersion,
  }), [selectedDate, effectiveSources, selectedTaskOrders, selectedCountries, selectedSkills, selectedVersion, dashboard.authUser?.username, managementView]);
  const { reportData, isLoading, fetchError, refresh: fetchReport } =
    useEodDailyReport(getChatReport, reportParams, "Failed to load Chat Report from server.");

  useEffect(() => {
    let isMounted = true;
    if(managementView)setScopeOptionsError("");
    getCallSkills({taskOrderVersionId:selectedVersion})
      .then((res) => {
        if (!isMounted) return;
        if (!res?.data || !Array.isArray(res.taskOrders)) throw new Error("Published Task Orders are unavailable.");
        // Chat uses source Skill names, but current country ownership comes
        // exclusively from the active Task Order Ledger.
        setSkillsByCountry(res.chatSkillsByCountry || res.data || {});
        setCountryScopes(res.chatCountryScopes || {});
        setLiveTaskOrders(Array.isArray(res.taskOrders) ? res.taskOrders : []);
        if (managementView) setSelectedSources(current => {
          const next = current.filter(source => res.taskOrders.some(order => order.sourceSystem === source));
          return next.length === current.length ? current : next;
        });
      })
      .catch((err) => {
        if(!isMounted)return;
        if(managementView){setSkillsByCountry({});setCountryScopes({});setLiveTaskOrders([]);setSelectedSources([]);setScopeOptionsError(err?.response?.data?.message||err?.message||"Could not load authorized report filters.");}
        else console.warn("Could not load dynamic source skills:", err?.message);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedVersion,scopeRefreshKey,managementView,dashboard.authUser?.username]);

  const sourceOptions = useMemo(() => managementView ? KPI_SOURCE_OPTIONS.filter(o=>liveTaskOrders.some(t=>t.sourceSystem===o.value)) : KPI_SOURCE_OPTIONS, [managementView,liveTaskOrders]);

  const taskOrderOptions = useMemo(
    () => getTaskOrderOptions(effectiveSources, liveTaskOrders),
    [effectiveSources, liveTaskOrders],
  );

  const countryOptions = useMemo(() => {
    const scopedOrders = selectedTaskOrders.length
      ? selectedTaskOrders : taskOrderOptions.map((option) => option.value);
    const scoped = scopedOrders.flatMap((to) => countryScopes[to] || []);
    const list = scoped;
    const unique = new Map();
    for (const country of list) {
      const label = String(country || '').trim();
      const key = label.toLowerCase();
      if (label && !unique.has(key)) unique.set(key, {value: label, label});
    }
    return [...unique.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [selectedTaskOrders, taskOrderOptions, countryScopes, skillsByCountry]);

  const skillOptions = useMemo(() => {
    const scopedOrders = selectedTaskOrders.length
      ? selectedTaskOrders : taskOrderOptions.map((option) => option.value);
    const scopedCountries = selectedCountries.length
      ? selectedCountries
      : scopedOrders.flatMap((to) => countryScopes[to] || []);
    const skills = scopedCountries.length
      ? getSkillsForCountries(scopedCountries, skillsByCountry)
      : [];
    return [...GENERIC_SKILL_OPTIONS, ...[...new Set(skills)].map((skill) => ({value: skill, label: skill}))];
  }, [selectedCountries, selectedTaskOrders, taskOrderOptions, countryScopes, skillsByCountry]);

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

  const filteredData = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return reportData;
    return reportData.filter((row) =>
      String(row.country || "").toLowerCase().includes(term)
      || String(row.taskOrderId || "").toLowerCase().includes(term)
    );
  }, [reportData, searchTerm]);

  const totals = useMemo(() => {
    const total = filteredData.reduce((acc, row) => {
      acc.received += Number(row.chatsReceived || 0);
      acc.answered += Number(row.chatsAnswered || 0);
      acc.noResponse += Number(row.noResponse || 0);
      acc.abandoned += Number(row.chatsAbandoned || 0);
      acc.duration += Number(row.durationSecondsNumerator || 0);
      acc.durationCount += Number(row.durationSecondsDenominator || 0);
      return acc;
    }, { received: 0, answered: 0, noResponse: 0, abandoned: 0, duration: 0, durationCount: 0 });

    total.ahtSeconds = total.durationCount > 0 ? total.duration / total.durationCount : 0;
    total.sla = total.received > 0 ? (total.answered / total.received) * 100 : 0;
    return total;
  }, [filteredData]);

  const summaryCards = [
    { label: "Date", value: formatDisplayDate(selectedDate), icon: Calendar },
    { label: "Chats Received", value: totals.received.toLocaleString(), icon: MessageCircle },
    { label: "Chats Answered", value: totals.answered.toLocaleString(), icon: MessageSquareCheck },
    { label: "No Response", value: totals.noResponse.toLocaleString(), icon: MessageSquareOff },
    { label: "Chats Abandoned", value: totals.abandoned.toLocaleString(), icon: MessageSquareOff },
    { label: "Average AHT", value: formatDuration(totals.ahtSeconds), icon: Clock },
    { label: "SLA", value: `${totals.sla.toFixed(2)}%`, icon: Percent },
  ];

  return (
    <section className="font-jakarta flex h-screen max-h-[100dvh] min-h-screen overflow-hidden bg-[#eef3f7] text-sibs-primary-1">
      <AdminSidebar
        isMobileOpen={dashboard.isMobileSidebarOpen}
        modules={dashboard.modules}
        onLogoutClick={() => dashboard.setShowLogoutModal(true)}
        onMobileClose={() => dashboard.setIsMobileSidebarOpen(false)}
        userName={userName}
        userRole={dashboard.authUser?.email || dashboard.authUser?.roleLabel || "Workforce Management"}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader
          title="Chats EOD"
          subtitle="Workforce Management System"
          userName={userName}
          onMenuClick={() => dashboard.setIsMobileSidebarOpen(true)}
          onLogoutClick={() => dashboard.setShowLogoutModal(true)}
        />

        <main className="sibs-scrollbar flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 pb-2.5 pt-2.5 sm:gap-3 sm:px-4 sm:pt-3 lg:px-5">
          {!managementView && <TaskOrderVersionReportControls value={selectedVersion}
            onChange={(version) => {setSelectedVersion(version);setSelectedTaskOrders([]);setSelectedCountries([]);setSelectedSkills([]);}}
            reportType="CHAT_WOW" sourceSystem={selectedSources.length?selectedSources.join(','):'US_VISA'}
            taskOrder={selectedTaskOrders} country={selectedCountries} skill={selectedSkills}
            reportPeriod="custom" reportFrom={selectedDate} reportTo={selectedDate}/>}
          <div className="sibs-card relative z-40 shrink-0 overflow-visible bg-white p-2 shadow-xs sm:p-2.5">
            <div className={`grid grid-cols-1 items-end gap-2 sm:grid-cols-2 sm:gap-2.5 md:grid-cols-3 lg:grid-cols-4 ${teamLeaderView ? "xl:grid-cols-6" : "xl:grid-cols-7"}`}>
              {!teamLeaderView && <MultiSelectDropdown
                label="Source System"
                value={selectedSources}
                onChange={(value) => {
                  const sources = Array.isArray(value) ? value : [];
                  const allowed = new Set(getTaskOrderOptions(sources, liveTaskOrders).map((item) => item.value));
                  setSelectedSources(sources);
                  setSelectedTaskOrders((current) => current.filter((to) => allowed.has(to)));
                  setSelectedCountries([]);
                  setSelectedSkills([]);
                }}
                options={sourceOptions}
                placeholder="All Sources"
                allOptionLabel="All Sources"
              />}

              <MultiSelectDropdown
                label="Task Order"
                value={selectedTaskOrders}
                onChange={(value) => {setSelectedTaskOrders(Array.isArray(value) ? value : []); if(managementView){setSelectedCountries([]);setSelectedSkills([]);}}}
                options={taskOrderOptions}
                placeholder={managementView?"All Assigned Task Orders":"All Task Orders"}
                allOptionLabel={managementView?"All Assigned Task Orders":"All Task Orders"}
              />

              <MultiSelectDropdown
                label="Country"
                value={selectedCountries}
                onChange={(value) => {setSelectedCountries(Array.isArray(value) ? value : []); if(managementView)setSelectedSkills([]);}}
                options={countryOptions}
                placeholder="All Countries"
                allOptionLabel="All Countries"
              />

              <MultiSelectDropdown
                label="Skill"
                value={selectedSkills}
                onChange={(value) => setSelectedSkills(Array.isArray(value) ? value : [])}
                options={skillOptions}
                placeholder="All Skills"
                allOptionLabel="All Skills"
              />

              <DatePicker
                label="Select Date"
                value={selectedDate}
                onChange={(value) => setSelectedDate(value || formatManilaDate())}
                getTodayDate={formatManilaDate}
                resetOnClear
              />

              <div className="w-full">
                <span className="mb-0.5 block text-[9.5px] font-extrabold uppercase text-sibs-tertiary-5">Search</span>
                <div className="relative flex h-8 items-center rounded-lg border border-sibs-tertiary-8 bg-white px-2.5 transition-colors hover:border-sibs-primary-1 focus-within:border-sibs-primary-1 focus-within:ring-1 focus-within:ring-sibs-primary-1/20">
                  <Search size={12} className="mr-1.5 shrink-0 text-slate-400" />
                  <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search country..." className="w-full bg-transparent text-xs font-semibold text-slate-800 outline-none placeholder:text-slate-400" />
                  {searchTerm && <button type="button" onClick={() => setSearchTerm("")} className="ml-1 cursor-pointer text-slate-400 hover:text-slate-600"><X size={12} /></button>}
                </div>
              </div>

              <div className="flex w-full items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={()=>{if(managementView)setScopeRefreshKey(k=>k+1);fetchReport();}}
                  disabled={isLoading}
                  title="Refresh data"
                  className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#042c51] bg-[#042c51] px-3 text-xs font-bold text-white shadow-2xs transition hover:bg-[#063d70] hover:border-[#063d70] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw size={12} className={`shrink-0 ${isLoading ? "animate-spin text-white" : ""}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2 md:grid-cols-4 xl:grid-cols-7">
            {summaryCards.map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 shadow-2xs transition-all hover:border-slate-300 sm:px-3 sm:py-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500" title={label}>{label}</span>
                  <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600"><Icon size={11} /></div>
                </div>
                {label === "Date" ? (
                  <div className="mt-0.5 text-xs sm:text-sm font-extrabold text-sibs-primary-1 leading-snug truncate" title={value}>
                    {value}
                  </div>
                ) : (
                  <div className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {isLoading ? <div className="my-0.5 h-6 w-16 animate-pulse rounded bg-slate-200" /> : filteredData.length === 0 ? "—" : value}
                  </div>
                )}
              </div>
            ))}
          </div>

          {scopeOptionsError && <p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{scopeOptionsError}</p>}
          {fetchError && (
            <div className="shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <div className="flex items-start gap-2"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><p className="m-0 font-medium">{fetchError}</p></div>
            </div>
          )}

          <div className="flex min-h-[360px] flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:min-h-0">
            <div className="min-h-0 flex-1 overflow-auto sibs-scrollbar">
              <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#0d3b66] bg-[#042c51] text-white shadow-2xs">
                  <tr>
                    {["Country", "Chats Received", "Chats Answered", "No Response", "Chats Abandoned", "AHT", "SLA"].map((column, index) => (
                      <th key={column} className={`whitespace-nowrap px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-white ${index ? "text-right" : ""}`}>{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {isLoading ? Array.from({ length: 7 }).map((_, index) => (
                    <tr key={`loading-${index}`} className="animate-pulse">
                      {Array.from({ length: 7 }).map((__, cell) => <td key={cell} className="px-4 py-3"><div className={`h-4 rounded bg-slate-200 ${cell ? "ml-auto w-14" : "w-28"}`} /></td>)}
                    </tr>
                  )) : filteredData.length ? (
                    <>
                      {filteredData.map((row, index) => (
                        <tr key={`${row.country}-${row.taskOrderId || ""}-${index}`} className={`${index % 2 ? "bg-slate-50/40" : "bg-white"} transition-colors hover:bg-sky-50/60`}>
                          <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-900">{row.country || "Other"}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-slate-900">{Number(row.chatsReceived || 0).toLocaleString()}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-emerald-600">{Number(row.chatsAnswered || 0).toLocaleString()}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-amber-600">{Number(row.noResponse || 0).toLocaleString()}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-rose-600">{Number(row.chatsAbandoned || 0).toLocaleString()}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-slate-800">{row.aht || "--"}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-[#0b3b68]">{row.sla || "0.00%"}</td>
                        </tr>
                      ))}
                      <tr className="sticky bottom-0 border-t-2 border-slate-300 bg-amber-50 font-extrabold text-slate-900 shadow-[0_-1px_0_rgba(148,163,184,0.35)]">
                        <td className="whitespace-nowrap px-4 py-3 uppercase">EOD Total</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">{totals.received.toLocaleString()}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">{totals.answered.toLocaleString()}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">{totals.noResponse.toLocaleString()}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">{totals.abandoned.toLocaleString()}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono">{formatDuration(totals.ahtSeconds)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">{totals.sla.toFixed(2)}%</td>
                      </tr>
                    </>
                  ) : (
                    <tr><td colSpan={7} className="py-24 text-center text-sm text-slate-400">{fetchError ? "Unable to load chats for the selected date." : `No chat records found for ${formatDisplayDate(selectedDate)} and the selected filters.`}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      <ConfirmationModal isOpen={dashboard.showLogoutModal} title="Confirm logout" message="Are you sure you want to logout?" cancelText="Cancel" confirmText="Logout" onCancel={() => dashboard.setShowLogoutModal(false)} onConfirm={dashboard.handleLogout} tone="neutral" />
      <LoadingModal isOpen={dashboard.isLoggingOut} title="Logging out" message="Please wait while we end your session." />
    </section>
  );
}
