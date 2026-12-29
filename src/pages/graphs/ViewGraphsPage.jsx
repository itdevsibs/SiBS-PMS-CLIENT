import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Database,
  Download,
  Filter,
  Loader2,
  Mail,
  Menu,
  PhoneCall,
  RefreshCw,
  Users,
} from "lucide-react";

import AdminSidebar from "@/components/common/layout/AdminSidebar";
import AppHeader from "@/components/common/layout/AppHeader";
import ConfirmationModal from "@/components/common/ui/ConfirmationModal";
import LoadingModal from "@/components/common/ui/LoadingModal";
import CallKpiDashboard from "@/components/modules/kpi/CallKpiDashboard";
import TaskOrderVersionReportControls from "@/components/modules/taskorder-ledger/TaskOrderVersionReportControls";
import EmailKpiDashboard, {
  EmailSummaryCards,
} from "@/components/modules/kpi/EmailKpiDashboard";
import QualityAuditKpiDashboard, {
  QualityAuditSummaryCards,
} from "@/components/modules/kpi/QualityAuditKpiDashboard";
import OccupancyKpiDashboard, {
  OccupancySummaryCards,
} from "@/components/modules/kpi/OccupancyKpiDashboard";
import DownloadPdfModal from "@/components/modules/kpi/DownloadPdfModal";
import AllReportsExecutivePdfView from "@/components/modules/kpi/AllReportsExecutivePdfView";
import {
  downloadKpiGraphsAsPdf,
  downloadSelectedKpiReportsAsPdf,
} from "@/components/modules/kpi/callKpiDashboardUtils";
import WeekPicker from "@/components/common/filters/WeekPicker";
import { getWowWeek, manilaToday, validateWowDates } from "@/components/common/filters/wowReportingWeeks.js";
import DatePicker from "@/components/common/filters/DatePicker";
import MultiSelectDropdown from "@/components/common/filters/MultiSelectDropdown";
import SingleSelectDropdown from "@/components/common/filters/SingleSelectDropdown";
import { PERMISSIONS, isBodSession } from "@/config/accessControl";
import useDashboardPage from "@/hooks/useDashboardPage";
import {
  getCallKpis,
  getCallSkills,
  getEmailKpis,
  getQualityAuditKpis,
  getOccupancyKpis,
  getUtilizationKpis,
  getAbsenteeismKpis,
} from "@/lib/axios/kpis";
import { getProgressiveWeeklyWindows, buildPartialWeeklyResponse, isWeeklyKpiUsable, weeklyBucket, pickHeadcount, selectHeadcount, isSourceUnavailable, mergeFinalWeeklyResponse, mergeRecoveredWeeklyBucket, appendProgressiveWeeklyResponse } from "./progressiveWeeklyKpis";
import {
  PERIOD_OPTIONS,
  SOURCE_OPTIONS,
  LOB_OPTIONS,
  DEFAULT_FILTERS,
  getTaskOrderOptions,
  getTaskOrderLabel,
  getSkillOptions,
  shouldShowPhilippinesQuickCategory,
  getSkillLabel,
  getCountryOptions,
  getCountryLabel,
} from "@/config/kpiFiltersConfig";

function getErrorMessage(error) {
  const raw =
    error?.response?.data?.message ||
    error?.message ||
    "";

  if (!raw) {
    return {
      title: "No KPI Data Available",
      message: "No call records were found for the selected filter criteria.",
    };
  }

  const match = raw.match(
    /Reference date must be between (\d{4}-\d{2}-\d{2}) and (\d{4}-\d{2}-\d{2})/i,
  );

  if (match) {
    const [, minDate, maxDate] = match;
    return {
      title: "No Call Records for This Date",
      message: `There is no imported call data for the selected date. Call records are available from ${minDate} to ${maxDate}. Please choose a date within this range or click "Latest".`,
      isDateRangeError: true,
    };
  }

  if (/Reference date must be between/i.test(raw)) {
    return {
      title: "Date Outside Available Range",
      message: "There is no imported call data for the selected date. Please choose an available date or click 'Latest'.",
      isDateRangeError: true,
    };
  }

  if (/Custom reporting requires both/i.test(raw)) {
    return {
      title: "Missing Date Range",
      message: "Custom reporting requires both a 'From' and 'To' date.",
    };
  }

  if (/start date cannot be later/i.test(raw)) {
    return {
      title: "Invalid Date Range",
      message: "The start date cannot be later than the end date.",
    };
  }

  return {
    title: "Unable to Load KPI Data",
    message: raw,
  };
}

function formatGrain(value) {
  const labels = {
    CALL_DETAIL: "Call Details detail source",
    SKILL_DAY: "Daily source",
    SKILL_15_MINUTE: "15-minute source",
    SKILL_30_MINUTE: "30-minute source",
    SKILL_REPORT_SUMMARY: "Report summary source",
  };

  return (
    labels[value] ||
    value ||
    "No available data grain returned by backend"
  );
}

function buildRequestParams(filters) {
  const params = {
    period: filters.period,
  };

  // 1. Source System
  if (Array.isArray(filters.sourceSystem) && filters.sourceSystem.length > 0) {
    if (!filters.sourceSystem.includes("__NONE__")) {
      params.sourceSystem = filters.sourceSystem.join(",");
    }
  } else if (typeof filters.sourceSystem === "string" && filters.sourceSystem) {
    params.sourceSystem = filters.sourceSystem;
  } else {
    params.sourceSystem = "US_VISA";
  }

  // 2. Task Order
  if (Array.isArray(filters.taskOrder) && filters.taskOrder.length > 0) {
    if (!filters.taskOrder.includes("__NONE__")) {
      params.taskOrder = filters.taskOrder.join(",");
    }
  } else if (typeof filters.taskOrder === "string" && filters.taskOrder) {
    params.taskOrder = filters.taskOrder;
  }

  // 3. Skill
  if (Array.isArray(filters.skill) && filters.skill.length > 0) {
    if (!filters.skill.includes("__NONE__")) {
      params.skill = filters.skill.join(",");
    }
  } else if (typeof filters.skill === "string" && filters.skill) {
    params.skill = filters.skill;
  }

  // 4. Country
  if (Array.isArray(filters.country) && filters.country.length > 0) {
    if (!filters.country.includes("__NONE__")) {
      params.country = filters.country.join(",");
    }
  } else if (typeof filters.country === "string" && filters.country) {
    params.country = filters.country;
  }

  // 5. Period / Date
  if (filters.period === "custom") {
    if (filters.from) {
      params.from = filters.from;
    }

    if (filters.to) {
      params.to = filters.to;
    }

    return params;
  }

  if (filters.referenceDate) {
    params.referenceDate = filters.referenceDate;
  }

  return params;
}

function buildEmailRequestParams(filters) {
  const params = {
    period: filters.period,
  };

  if (Array.isArray(filters.taskOrder) && filters.taskOrder.length > 0) {
    const taskOrders = filters.taskOrder.filter((value) => value && value !== "__NONE__");
    if (taskOrders.length) params.taskOrder = taskOrders.join(",");
  } else if (typeof filters.taskOrder === "string" && filters.taskOrder) {
    params.taskOrder = filters.taskOrder;
  }

  if (Array.isArray(filters.country) && filters.country.length > 0) {
    const countries = filters.country.filter((value) => value && value !== "__NONE__");
    if (countries.length) params.country = countries.join(",");
  } else if (typeof filters.country === "string" && filters.country) {
    params.country = filters.country;
  }

  if (filters.period === "custom") {
    if (filters.from) params.from = filters.from;
    if (filters.to) params.to = filters.to;
  } else if (filters.referenceDate) {
    params.referenceDate = filters.referenceDate;
  }

  return params;
}

function buildAbsenteeismRequestParams(filters, taskOrderVersionId = "current") {
  const params = buildEmailRequestParams(filters);
  const sources = Array.isArray(filters.sourceSystem)
    ? filters.sourceSystem.filter((value) => value && value !== "__NONE__")
    : String(filters.sourceSystem || "").split(",").filter(Boolean);
  if (sources.length) params.sourceSystem = sources.join(",");
  params.taskOrderVersionId = taskOrderVersionId;
  return params;
}

function mergeOccupancyMetrics(
  occupancyData = {},
  utilizationData = {},
  absenteeismData = {},
  headcountData = {},
  weekStates = null,
) {
  const families = {occupancy:occupancyData, utilization:utilizationData, absenteeism:absenteeismData, headcount:headcountData};
  const maps = Object.fromEntries(Object.entries(families).map(([kind,data])=>[kind,new Map((data?.series || []).map(row=>[row.key,row]))]));
  const keys = new Set(Object.values(maps).flatMap(map=>[...map.keys()]));
  for(const key of Object.keys(weekStates || {})) keys.add(key);
  const series = [...keys].sort().map(key=>{
    const o=maps.occupancy.get(key), u=maps.utilization.get(key), a=maps.absenteeism.get(key), h=maps.headcount.get(key);
    const row={...o,...u,...a,...pickHeadcount(a,h),key,label:o?.label||u?.label||a?.label||h?.label||weekStates?.[key]?.label};
    const state=weekStates?.[key];
    row.weekStates=state ? {occupancy:o?'AVAILABLE':state.occupancy,utilization:state.utilization,absenteeism:state.absenteeism,headcount:row.actualHeadcount!=null||row.requiredHeadcount!=null?'AVAILABLE':state.headcount,attrition:a?.attritionPct!=null?'AVAILABLE':state.absenteeism} : null;
    return row;
  });
  return {...occupancyData, summary:{...occupancyData?.summary,...utilizationData?.summary,...absenteeismData?.summary,...pickHeadcount(absenteeismData?.summary,headcountData?.summary)},series,
    utilization:utilizationData?.utilization || null,absenteeism:absenteeismData?.absenteeism || null};
}

function buildQualityAuditRequestParams(filters) {
  // Quality Audit uses the shared reporting range, Task Order, Country, and LOB.
  // Account/Source and Skill are Calls-only filters and must not affect QA.
  const params = buildEmailRequestParams(filters);

  if (filters.lob && typeof filters.lob === "string") {
    params.lob = filters.lob;
  } else if (Array.isArray(filters.lob) && filters.lob.length > 0) {
    const lobs = filters.lob.filter((value) => value && value !== "__NONE__");
    if (lobs.length) params.lob = lobs.join(",");
  }

  return params;
}

export default function ViewGraphsPage() {
  const dashboard = useDashboardPage();
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = new URLSearchParams(location.search);
  const requestedSection = (searchParams.get("section") || "").toLowerCase();
  const currentSection = ["calls", "emails", "qa", "occupancy"].includes(requestedSection)
    ? requestedSection
    : (location.pathname === "/bod" && isBodSession(dashboard.authUser) ? "calls" : "");
  const isCallsOnly = currentSection === "calls";
  const isEmailsOnly = currentSection === "emails";
  const isQaOnly = currentSection === "qa";
  const isOccupancyOnly = currentSection === "occupancy";

  const showCalls = !currentSection || isCallsOnly;
  const showEmails = !currentSection || isEmailsOnly;
  const showQa = !currentSection || isQaOnly;
  const showOccupancy = !currentSection || isOccupancyOnly;

  const handleNavigateToSection = useCallback((sectionKey) => {
    const params = new URLSearchParams(location.search);
    params.set("section", sectionKey);
    navigate(`/view-graphs?${params.toString()}`);
  }, [location.search, navigate]);

  useEffect(() => {
    const mainContainer = document.querySelector(".sibs-scrollbar");
    if (mainContainer) {
      mainContainer.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [location.search]);

  const userName =
    dashboard.authUser?.name ||
    dashboard.authUser?.username ||
    "User";

  const canViewGraphs = dashboard.hasPermission(
    PERMISSIONS.VIEW_WOW_REPORT,
  );

  const [filters, setFilters] = useState(() => ({...DEFAULT_FILTERS, referenceDate: getWowWeek(manilaToday()).value}));
  const [selectedVersion, setSelectedVersion] = useState("current");
  const [kpiResponse, setKpiResponse] = useState(null);
  const [emailKpiResponse, setEmailKpiResponse] = useState(null);
  const [qualityAuditKpiResponse, setQualityAuditKpiResponse] = useState(null);
  const [occupancyKpiResponse, setOccupancyKpiResponse] = useState(null);
  const [utilizationKpiResponse, setUtilizationKpiResponse] = useState(null);
  const [absenteeismKpiResponse, setAbsenteeismKpiResponse] = useState(null);
  const [headcountKpiResponse,setHeadcountKpiResponse]=useState(null);
  const [isHeadcountLoading,setIsHeadcountLoading]=useState(false);
  const [headcountError,setHeadcountError]=useState("");
  const [weekStates,setWeekStates]=useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCallsLoading, setIsCallsLoading] = useState(false);
  const [isEmailsLoading, setIsEmailsLoading] = useState(false);
  const [isQaLoading, setIsQaLoading] = useState(false);
  const [isOccupancyLoading, setIsOccupancyLoading] = useState(false);
  const [isUtilizationLoading, setIsUtilizationLoading] = useState(false);
  const [isAbsenteeismLoading, setIsAbsenteeismLoading] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [qualityAuditError, setQualityAuditError] = useState("");
  const [occupancyError, setOccupancyError] = useState("");
  const [utilizationError, setUtilizationError] = useState("");
  const [absenteeismError, setAbsenteeismError] = useState("");
  const [weeklyProgress, setWeeklyProgress] = useState(null);
  const [skillsByCountryState, setSkillsByCountryState] = useState({});
  const [skillCountryScopes, setSkillCountryScopes] = useState({});
  const [liveTaskOrderOptions, setLiveTaskOrderOptions] = useState([]);
  const [showFilters, setShowFilters] = useState(true);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [showDownloadPdfModal, setShowDownloadPdfModal] = useState(false);
  const [exportingSections, setExportingSections] = useState([]);
  const utilizationRequestRef = useRef(0);
  const absenteeismRequestRef = useRef(0);
  const weeklyAbortRef = useRef(null);
  const workforceRetryRef = useRef(new Map());

  // Recovery refreshes only the affected KPI family, with the same reporting
  // scope. Replace its entire response atomically so period totals and bars agree.
  const evidenceRecoveryRef = useRef(new Map());
  const evidenceScopeKey = JSON.stringify([filters, selectedVersion, showOccupancy, canViewGraphs]);
  const evidenceScopeRef = useRef(evidenceScopeKey);
  evidenceScopeRef.current = evidenceScopeKey;
  useEffect(() => () => {
    for (const entry of evidenceRecoveryRef.current.values()) entry.controller.abort();
    evidenceRecoveryRef.current.clear();
  }, [evidenceScopeKey]);
  const recoverWorkforceEvidence = useCallback(async (metric, bucketKey, signal) => {
    if (!canViewGraphs || !showOccupancy || signal?.aborted) throw new Error('Report is no longer active.');
    const occupancy = metric === 'occupancy';
    const utilization = metric === 'utilization';
    const headcount = metric === 'headcount';
    const combinedBucket = absenteeismKpiResponse?.data?.data?.series?.find(row=>row.key===bucketKey);
    const earlyBucket = headcountKpiResponse?.data?.data?.series?.find(row=>row.key===bucketKey);
    const headcountOnly = headcount && selectHeadcount(combinedBucket,earlyBucket) === earlyBucket;
    if (!bucketKey) throw new Error("No reporting period was selected.");
    const family = occupancy?'occupancy':utilization?'utilization':headcountOnly?'headcount':'absenteeism';
    const backgroundLoading = family!=='occupancy' && weeklyProgress?.active && !weeklyProgress[`${family}Done`];
    const familyLoading = occupancy?isOccupancyLoading:utilization?isUtilizationLoading:headcountOnly?isHeadcountLoading:isAbsenteeismLoading;
    // A completed week can recover independently of other weeks. Never start a
    // competing full-range recovery while the initial progressive job is active.
    const selectedWindow=filters.period==='weekly' && !occupancy && !headcountOnly && backgroundLoading
      ? getProgressiveWeeklyWindows(filters.referenceDate).find(w=>weeklyBucket(w).key===bucketKey) : null;
    if ((familyLoading || backgroundLoading) && (!selectedWindow || weekStates?.[bucketKey]?.[family]!=='AVAILABLE')) {
      throw new Error('The selected reporting period is still loading.');
    }
    const requestEpoch = weeklyAbortRef.current;
    const oldResponse = occupancy ? occupancyKpiResponse : utilization ? utilizationKpiResponse : headcountOnly ? headcountKpiResponse : absenteeismKpiResponse;
    const anchor = oldResponse?.data?.data?.filters?.referenceDate;
    const scope = {...filters, referenceDate: filters.referenceDate || anchor};
    const params = occupancy || utilization ? buildEmailRequestParams(scope) : buildAbsenteeismRequestParams(scope, selectedVersion);
    if(headcountOnly) params.headcountOnly=true;
    if(selectedWindow) Object.assign(params,selectedWindow);
    const key = JSON.stringify([evidenceScopeKey,occupancy?'occupancy':utilization?'utilization':'staffing',params]);
    let entry = evidenceRecoveryRef.current.get(key);
    if (!entry) {
      const controller = new AbortController();
      entry = {controller,subscribers:0};
      const fetchKpi = occupancy ? getOccupancyKpis : utilization ? getUtilizationKpis : getAbsenteeismKpis;
      entry.promise = fetchKpi(params,{signal:controller.signal}).finally(() => {
        if (evidenceRecoveryRef.current.get(key) === entry) evidenceRecoveryRef.current.delete(key);
      });
      evidenceRecoveryRef.current.set(key,entry);
    }
    entry.subscribers++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (--entry.subscribers === 0 && evidenceRecoveryRef.current.get(key) === entry) {
        evidenceRecoveryRef.current.delete(key);
        entry.controller.abort();
      }
    };
    signal?.addEventListener('abort',release,{once:true});
    try {
      const res = await entry.promise;
      if (signal?.aborted || evidenceScopeRef.current !== evidenceScopeKey || weeklyAbortRef.current !== requestEpoch) throw new Error('Report scope changed.');
      const body = res?.data?.data;
      const bucket = body?.series?.find(row => row.key === bucketKey);
      const evidenceId = bucket?.[`${metric}EvidenceId`];
      if (!bucket) throw new Error('The selected reporting period is missing from the KPI response.');
      if (!evidenceId || (metric==='headcount' && selectHeadcount(bucket,headcountOnly?earlyBucket:combinedBucket)!==bucket) || (metric==='absenteeism' && body.absenteeism?.status==='UNAVAILABLE')) throw new Error('The selected period has no published calculation evidence.');
      // A scoped recovery updates only the selected week and never substitutes
      // a one-week total for the six-week summary.
      const mergeRecovery=(previous,kind)=>selectedWindow
        ? mergeRecoveredWeeklyBucket(previous,res,kind)
        : mergeFinalWeeklyResponse(previous,res,kind,{recover:true});
      // Do not replace the graph if the selected period could not be recovered.
      if (occupancy) setOccupancyKpiResponse(res);
      else if (utilization) setUtilizationKpiResponse(previous=>mergeRecovery(previous,'utilization'));
      else if(headcountOnly) setHeadcountKpiResponse(previous=>mergeRecovery(previous,'headcount'));
      else setAbsenteeismKpiResponse(previous=>mergeRecovery(previous,'absenteeism'));
      return evidenceId;
    } finally {
      signal?.removeEventListener('abort',release);
      release();
    }
  }, [canViewGraphs,showOccupancy,evidenceScopeKey,filters,selectedVersion,isOccupancyLoading,isUtilizationLoading,isAbsenteeismLoading,weeklyProgress?.active,weeklyProgress?.utilizationDone,weeklyProgress?.absenteeismDone,occupancyKpiResponse,utilizationKpiResponse,absenteeismKpiResponse,headcountKpiResponse,isHeadcountLoading,weeklyProgress?.headcountDone,weekStates]);

  const handleExecutePdfDownload = async (selectedReportIds = []) => {
    if (isDownloadingPdf || !selectedReportIds.length || validateWowDates(filters.period, filters.referenceDate, filters.from, filters.to)) return;
    const exportEpoch = weeklyAbortRef.current;
    const exportIsCurrent = () => exportEpoch && !exportEpoch.signal.aborted && weeklyAbortRef.current === exportEpoch;
    try {
      setIsDownloadingPdf(true);
      setExportingSections(selectedReportIds);

      const isAllReports =
        selectedReportIds.length >= 4 ||
        (selectedReportIds.includes("calls") &&
          selectedReportIds.includes("emails") &&
          selectedReportIds.includes("qa") &&
          selectedReportIds.includes("occupancy"));

      // Ensure data is loaded for any selected report that isn't currently loaded
      const fetches = [];
      if ((isAllReports || selectedReportIds.includes("calls")) && !kpiResponse) {
        fetches.push(
          getCallKpis({...buildRequestParams(filters),taskOrderVersionId:selectedVersion}).then((res) => { if (exportIsCurrent()) setKpiResponse(res); }),
        );
      }
      if ((isAllReports || selectedReportIds.includes("emails")) && !emailKpiResponse) {
        fetches.push(
          getEmailKpis({...buildEmailRequestParams(filters),taskOrderVersionId:selectedVersion}).then((res) => { if (exportIsCurrent()) setEmailKpiResponse(res); }),
        );
      }
      if ((isAllReports || selectedReportIds.includes("qa")) && !qualityAuditKpiResponse) {
        fetches.push(
          getQualityAuditKpis(buildQualityAuditRequestParams(filters)).then((res) => { if (exportIsCurrent()) setQualityAuditKpiResponse(res); }),
        );
      }
      if ((isAllReports || selectedReportIds.includes("occupancy")) && !occupancyKpiResponse) {
        fetches.push(
          getOccupancyKpis(buildEmailRequestParams(filters)).then((res) => { if (exportIsCurrent()) setOccupancyKpiResponse(res); }),
        );
      }
      if ((isAllReports || selectedReportIds.includes("occupancy")) && !utilizationKpiResponse) {
        fetches.push(
          getUtilizationKpis(buildEmailRequestParams(filters)).then((res) => { if (exportIsCurrent()) setUtilizationKpiResponse(res); }),
        );
      }
      if ((isAllReports || selectedReportIds.includes("occupancy")) && !absenteeismKpiResponse) {
        fetches.push(
          getAbsenteeismKpis(buildAbsenteeismRequestParams(filters, selectedVersion)).then((res) => { if (exportIsCurrent()) setAbsenteeismKpiResponse(res); }),
        );
      }

      if (fetches.length > 0) {
        await Promise.allSettled(fetches);
      }

      if (!exportIsCurrent()) return;

      // Allow DOM to settle and render charts
      await new Promise((resolve) => setTimeout(resolve, 450));

      if (!exportIsCurrent()) return;

      const MONTH_NAMES = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
      ];

      // Format date for filename (e.g. July 26, 2026)
      const formatFileDate = (dateStr) => {
        if (!dateStr) return "";
        const parts = String(dateStr).split("-");
        if (parts.length === 3 && parts[0].length === 4) {
          const year = parts[0];
          const monthIndex = parseInt(parts[1], 10) - 1;
          const day = parseInt(parts[2], 10);
          const monthName = MONTH_NAMES[monthIndex] || parts[1];
          return `${monthName} ${day}, ${year}`;
        }
        return String(dateStr).replace(/[/\\:*?"<>|]/g, "-");
      };

      const isCustomPeriod = filters.period === "custom";
      let datePart = "";
      if (isCustomPeriod && filters.from && filters.to) {
        datePart = `${formatFileDate(filters.from)}_to_${formatFileDate(filters.to)}`;
      } else {
        const refDate = filters.referenceDate || getWowWeek(manilaToday()).value;
        const referenceWeek = getWowWeek(refDate);
        datePart = `${referenceWeek.year} - Week ${referenceWeek.week}`;
      }

      const rawTaskOrder = getTaskOrderLabel(filters.sourceSystem, filters.taskOrder);
      const isAllTaskOrders =
        !rawTaskOrder ||
        rawTaskOrder === "All Task Orders" ||
        rawTaskOrder === "All Task Order" ||
        (Array.isArray(filters.taskOrder) &&
          taskOrderOptions.length > 0 &&
          filters.taskOrder.filter((v) => v && v !== "__NONE__").length ===
            taskOrderOptions.filter((o) => o.value !== "").length);

      const taskOrderPart = (isAllTaskOrders ? "All Task Order" : rawTaskOrder)
        .replace(/[/\\:*?"<>|]/g, "-")
        .trim();

      const nameMap = {
        calls: "Calls",
        emails: "Email",
        qa: "QA",
        occupancy: "Occupancy",
      };

      const reportPrefix = isAllReports
        ? "All Reports"
        : selectedReportIds.map((id) => nameMap[id] || id).join(" & ");

      const mappingVersion = selectedReportIds.includes('calls')
        ? ` - Mapping ${String(kpiResponse?.data?.data?.taskOrderVersion?.label || selectedVersion).replace(/[^a-zA-Z0-9 -]/g,'')}`
        : '';
      const rawFilename = `${reportPrefix} - ${taskOrderPart} - ${datePart}${mappingVersion}.pdf`;
      const filename = rawFilename.replace(/[<>:"/\\|?*]/g, "-");

      await downloadSelectedKpiReportsAsPdf({
        isAllReportsDashboard: true,
        allReportsElementId: "export-all-reports-dashboard",
        filename,
      });

      setShowDownloadPdfModal(false);
    } catch (err) {
      console.error("Failed to download PDF report:", err);
    } finally {
      setIsDownloadingPdf(false);
      setExportingSections([]);
    }
  };

  useEffect(() => {
    let isMounted = true;
    getCallSkills({ onlySkillStatistics: true, taskOrderVersionId:selectedVersion })
      .then((res) => {
        if (!isMounted || !res?.data) return;
        // Use the canonical Skill Statistics list only; mixing static/Chat
        // skills can show selectable options that have no Calls data.
        setSkillsByCountryState(res.data);
        if (res.countryScopes && typeof res.countryScopes === 'object') {
          setSkillCountryScopes(res.countryScopes);
        }
        if (Array.isArray(res.taskOrders)) setLiveTaskOrderOptions(res.taskOrders);
      })
      .catch((err) => {
        console.warn("Could not load dynamic source skills:", err?.message);
      });
    return () => {
      isMounted = false;
    };
  }, [selectedVersion]);

  const loadKpis = useCallback(async () => {
    if (!canViewGraphs) {
      return;
    }

    // A filter change must prevent stale weekly responses from overwriting
    // the newly selected reporting period, even after the user navigates away.
    for (const entry of evidenceRecoveryRef.current.values()) entry.controller.abort();
    evidenceRecoveryRef.current.clear();
    weeklyAbortRef.current?.abort();
    const weekAbort = new AbortController();
    weeklyAbortRef.current = weekAbort;
    setWeeklyProgress(null);
    setWeekStates(null);
    setHeadcountError("");
    setIsLoading(true);
    setIsCallsLoading(showCalls);
    setIsEmailsLoading(showEmails);
    setIsQaLoading(showQa);
    setIsOccupancyLoading(showOccupancy);
    setError("");
    setEmailError("");
    setQualityAuditError("");
    setOccupancyError("");
    setUtilizationError("");
    setAbsenteeismError("");
    setKpiResponse(null); setEmailKpiResponse(null); setQualityAuditKpiResponse(null);
    setOccupancyKpiResponse(null); setHeadcountKpiResponse(null);
    setUtilizationKpiResponse(null); setAbsenteeismKpiResponse(null);
    const dateError = validateWowDates(filters.period, filters.referenceDate, filters.from, filters.to);
    if (dateError) {
      setError({title:'Select reporting dates',message:dateError});
      setIsLoading(false); setIsCallsLoading(false); setIsEmailsLoading(false); setIsQaLoading(false);
      setIsOccupancyLoading(false); setIsHeadcountLoading(false); setIsUtilizationLoading(false); setIsAbsenteeismLoading(false);
      return;
    }

    try {
      const promises = [];

      if (showCalls) {
        const callParams = {...buildRequestParams(filters),taskOrderVersionId:selectedVersion};
        promises.push(
          getCallKpis(callParams,{signal:weekAbort.signal})
            .then((res) => {
              if (weekAbort.signal.aborted) return;
              setKpiResponse(res);
            })
            .catch((err) => {
              if (weekAbort.signal.aborted) return;
              setError(getErrorMessage(err));
              setKpiResponse(null);
            })
            .finally(() => {
              if (!weekAbort.signal.aborted) setIsCallsLoading(false);
            }),
        );
      } else {
        setKpiResponse(null);
        setIsCallsLoading(false);
      }

      if (showEmails) {
        const emailParams = {...buildEmailRequestParams(filters),taskOrderVersionId:selectedVersion};
        promises.push(
          getEmailKpis(emailParams,{signal:weekAbort.signal})
            .then((res) => {
              if (weekAbort.signal.aborted) return;
              setEmailKpiResponse(res);
            })
            .catch((err) => {
              if (weekAbort.signal.aborted) return;
              const emailMessage =
                err?.response?.data?.message ||
                err?.message ||
                "Unable to load Email KPI data.";
              setEmailError(emailMessage);
              setEmailKpiResponse(null);
            })
            .finally(() => {
              if (!weekAbort.signal.aborted) setIsEmailsLoading(false);
            }),
        );
      } else {
        setEmailKpiResponse(null);
        setIsEmailsLoading(false);
      }

      if (showQa) {
        const qualityAuditParams = buildQualityAuditRequestParams(filters);
        promises.push(
          getQualityAuditKpis(qualityAuditParams,{signal:weekAbort.signal})
            .then((res) => {
              if (weekAbort.signal.aborted) return;
              setQualityAuditKpiResponse(res);
            })
            .catch((err) => {
              if (weekAbort.signal.aborted) return;
              const qualityMessage =
                err?.response?.data?.message ||
                err?.message ||
                "Unable to load Quality Audit KPI data.";
              setQualityAuditError(qualityMessage);
              setQualityAuditKpiResponse(null);
            })
            .finally(() => {
              if (!weekAbort.signal.aborted) setIsQaLoading(false);
            }),
        );
      } else {
        setQualityAuditKpiResponse(null);
        setIsQaLoading(false);
      }

      if (showOccupancy) {
        const occupancyParams = buildEmailRequestParams(filters);
        setOccupancyKpiResponse(null);
        setHeadcountKpiResponse(null);
        setIsHeadcountLoading(true);
        const utilizationRequestId = ++utilizationRequestRef.current;
        const absenteeismRequestId = ++absenteeismRequestRef.current;

        // Occupancy remains a fast PMS-only request and controls the main page loader.
        promises.push(
          getOccupancyKpis(occupancyParams, {signal:weekAbort.signal})
            .then((res) => {
              if (!weekAbort.signal.aborted) setOccupancyKpiResponse(res);
            })
            .catch((err) => {
              const occMessage =
                err?.response?.data?.message ||
                err?.message ||
                "Unable to load Occupancy & Headcount KPI data.";
              if (!weekAbort.signal.aborted) {
                setOccupancyError(occMessage); setOccupancyKpiResponse(null);
                if(filters.period==='weekly'&&!filters.referenceDate) {
                  setHeadcountError('Headcount is waiting for the reporting reference date.');
                  setAbsenteeismError('People Metrics are waiting for the reporting reference date.');
                  setUtilizationError('Utilization is waiting for the reporting reference date.');
                }
              }
            })
            .finally(() => {
              if (!weekAbort.signal.aborted) setIsOccupancyLoading(false);
            }),
        );

        const utilizationParams = occupancyParams;
        const absenteeismParams = buildAbsenteeismRequestParams(filters, selectedVersion);
        const weeklyWindows = filters.period === "weekly"
          ? getProgressiveWeeklyWindows(filters.referenceDate)
          : [];
        setIsUtilizationLoading(true);
        setIsAbsenteeismLoading(true);
        setUtilizationKpiResponse(null);
        setAbsenteeismKpiResponse(null);

        if (filters.period === 'weekly' && !filters.referenceDate) {
          // Wait for the existing graph response to resolve the latest reference
          // date; its effect restarts all three pipelines with an explicit anchor.
          setIsHeadcountLoading(false);
          setIsUtilizationLoading(false);
          setIsAbsenteeismLoading(false);
        } else if (weeklyWindows.length === 6) {
          const initial=Object.fromEntries(weeklyWindows.map(window=>{const bucket=weeklyBucket(window);return [bucket.key,{label:bucket.label,occupancy:'PENDING',utilization:'PENDING',absenteeism:'PENDING',headcount:'PENDING'}];}));
          setWeekStates(initial);
          // Separate week pipelines prevent one KPI from blocking the other.
          // Physical Kronos requests still use the shared bounded server pool.
          void (async () => {
            const state = {
              utilization: { loaded: 0, failed: 0, done: false },
              absenteeism: { loaded: 0, failed: 0, done: false },
              headcount: { loaded: 0, failed: 0, done: false },
            };
            const isCurrent = () => !weekAbort.signal.aborted &&
              utilizationRequestId === utilizationRequestRef.current &&
              absenteeismRequestId === absenteeismRequestRef.current;
            const publishProgress = () => {
              if (!isCurrent()) return;
              const loaded = Math.min(state.utilization.loaded, state.absenteeism.loaded, state.headcount.loaded);
              setWeeklyProgress({ loaded, total: 6,
                current: weeklyWindows[Math.min(loaded, 5)]?.weekFrom,
                failed: state.utilization.failed + state.absenteeism.failed + state.headcount.failed,
                active: !(state.utilization.done && state.absenteeism.done && state.headcount.done),
                utilizationDone: state.utilization.done, absenteeismDone: state.absenteeism.done, headcountDone:state.headcount.done,
                finalizing: loaded === 6 && !(state.utilization.done && state.absenteeism.done && state.headcount.done),
              });
            };
            const loadKpi = async ({ kind, fetchKpi, params, publish, setLoading, setError }) => {
              const progress = state[kind];
              const weeks = [];
              const name = kind === 'utilization' ? 'Utilization' : kind === 'headcount' ? 'Headcount' : 'Absenteeism / Attrition';
              const mark=(window,value)=>{const {key}=weeklyBucket(window);if(isCurrent())setWeekStates(prev=>prev&&({...prev,[key]:{...prev[key],[kind]:value}}));};
              const config = { signal: weekAbort.signal };
              try {
                for (const window of weeklyWindows) {
                  if (!isCurrent()) return;
                  mark(window,'LOADING');
                  try {
                    const res = await fetchKpi({ ...params, ...window }, config);
                    if (!isCurrent()) return;
                    if (!isWeeklyKpiUsable(res, kind)) throw new Error(`Incomplete ${name} week`);
                    const responseRow=res.data.data.series[0];
                    if(responseRow.key!==weeklyBucket(window).key) throw new Error('Unexpected reporting week');
                    weeks.push(res);
                    publish(previous=>appendProgressiveWeeklyResponse(previous,buildPartialWeeklyResponse(weeks, kind),responseRow.key));
                    mark(window,'AVAILABLE');
                    setLoading(false); // initial result is ready; weekStates tracks remaining work
                    if(isSourceUnavailable(res.data.data,kind)) setError(`Some ${name} source data is unavailable. Verified metrics remain visible.`);
                  } catch (error) {
                    if (!isCurrent()) return;
                    progress.failed += 1;
                    mark(window,'UNAVAILABLE');
                    setError(`One or more ${name} weeks could not be verified.`);
                  }
                  progress.loaded += 1;
                  publishProgress();
                }
                if (kind !== 'headcount' && !progress.failed && isCurrent()) {
                  try {
                    const res = await fetchKpi(params, config);
                    if (!isCurrent()) return;
                    if (!Array.isArray(res?.data?.data?.series)) throw new Error('Incomplete total');
                    // Do not replace published week snapshots. If any weekly request
                    // failed, keep it unavailable rather than mixing a newer range snapshot.
                    const merged=mergeFinalWeeklyResponse(buildPartialWeeklyResponse(weeks,kind),res,kind);
                    publish(previous=>mergeFinalWeeklyResponse(previous||buildPartialWeeklyResponse(weeks,kind),res,kind));
                    if(isSourceUnavailable(res.data.data,kind)||merged.data.data.retainedWeeklyMetrics.length) setError(`Full-period ${name} is partly unavailable. Verified weeks remain visible.`);
                  } catch (error) {
                    if (!isCurrent()) return;
                    progress.failed += 1;
                    setError(`Full-period ${name} summary is unavailable. Weekly results remain visible.`);
                  }
                }
              } finally {
                progress.done = true;
                if (isCurrent()) {
                  setLoading(false);
                  publishProgress();
                }
              }
            };
            const loadHeadcountRange = async () => {
              const progress = state.headcount;
              try {
                const res=await getAbsenteeismKpis({...absenteeismParams,headcountOnly:true},{signal:weekAbort.signal});
                if(!isCurrent()) return;
                const body=res?.data?.data;
                if(!Array.isArray(body?.series)) throw new Error('No Headcount reporting buckets returned.');
                setHeadcountKpiResponse(res);
                const byKey=new Map(body.series.map(row=>[row.key,row]));
                setWeekStates(prev=>prev&&Object.fromEntries(Object.entries(prev).map(([key,value])=>[key,{...value,headcount:byKey.get(key)&&isWeeklyKpiUsable({data:{data:{...body,series:[byKey.get(key)]}}},'headcount')?'AVAILABLE':'UNAVAILABLE'}])));
                progress.failed=weeklyWindows.filter(window=>!isWeeklyKpiUsable({data:{data:{...body,series:[byKey.get(weeklyBucket(window).key)]}}},'headcount')).length;
                if(progress.failed||isSourceUnavailable(body,'headcount')) setHeadcountError('Some Headcount source data is unavailable. Verified metrics remain visible.');
              } catch(error) {
                if(!isCurrent()) return;
                progress.failed=6;
                setWeekStates(prev=>prev&&Object.fromEntries(Object.entries(prev).map(([key,value])=>[key,{...value,headcount:'UNAVAILABLE'}])));
                setHeadcountError('Unable to load Headcount.');
              } finally {
                progress.loaded=6; progress.done=true;
                if(isCurrent()){setIsHeadcountLoading(false);publishProgress();}
              }
            };
            publishProgress();
            await Promise.allSettled([
              loadKpi({ kind: 'utilization', fetchKpi: getUtilizationKpis, params: utilizationParams,
                publish: setUtilizationKpiResponse, setLoading: setIsUtilizationLoading, setError: setUtilizationError }),
              loadKpi({ kind: 'absenteeism', fetchKpi: getAbsenteeismKpis, params: absenteeismParams,
                publish: setAbsenteeismKpiResponse, setLoading: setIsAbsenteeismLoading, setError: setAbsenteeismError }),
              loadHeadcountRange(),
            ]);
          })().catch((error) => {
            if (weekAbort.signal.aborted || utilizationRequestId !== utilizationRequestRef.current ||
                absenteeismRequestId !== absenteeismRequestRef.current) return;
            console.error('Progressive weekly KPI fetch failed:', error);
            setWeeklyProgress({ loaded: 0, total: 6, failed: 1, active: false });
            setIsUtilizationLoading(false);
            setIsAbsenteeismLoading(false);
            setIsHeadcountLoading(false);
          });
        } else {
          // Custom/monthly/quarterly/annual reports remain backward compatible.
          promises.push(
            getAbsenteeismKpis({...absenteeismParams,headcountOnly:true}, { signal:weekAbort.signal })
              .then(res=>{if(!weekAbort.signal.aborted){setHeadcountKpiResponse(res);if(isSourceUnavailable(res.data.data,'headcount'))setHeadcountError('Some Headcount source data is unavailable.');}})
              .catch(err=>{if(!weekAbort.signal.aborted)setHeadcountError(err?.response?.data?.message||'Unable to load Headcount.');})
              .finally(()=>{if(!weekAbort.signal.aborted)setIsHeadcountLoading(false);}),
            getUtilizationKpis(utilizationParams, { signal: weekAbort.signal })
              .then((res) => { if (!weekAbort.signal.aborted && utilizationRequestId === utilizationRequestRef.current) {setUtilizationKpiResponse(res);if(isSourceUnavailable(res.data.data,'utilization'))setUtilizationError('Utilization source unavailable.');} })
              .catch((err) => {
                if (weekAbort.signal.aborted || utilizationRequestId !== utilizationRequestRef.current) return;
                setUtilizationError(err?.response?.data?.message || err?.message || 'Unable to load Utilization KPI data.');
              })
              .finally(() => { if (!weekAbort.signal.aborted && utilizationRequestId === utilizationRequestRef.current) setIsUtilizationLoading(false); }),
            getAbsenteeismKpis(absenteeismParams, { signal: weekAbort.signal })
              .then((res) => { if (!weekAbort.signal.aborted && absenteeismRequestId === absenteeismRequestRef.current) {setAbsenteeismKpiResponse(res);if(isSourceUnavailable(res.data.data,'absenteeism'))setAbsenteeismError('Some People Metrics source data is unavailable.');} })
              .catch((err) => {
                if (weekAbort.signal.aborted || absenteeismRequestId !== absenteeismRequestRef.current) return;
                setAbsenteeismError(err?.response?.data?.message || err?.message || 'Unable to load Absenteeism KPI data.');
              })
              .finally(() => { if (!weekAbort.signal.aborted && absenteeismRequestId === absenteeismRequestRef.current) setIsAbsenteeismLoading(false); }),
          );
        }
      } else {
        utilizationRequestRef.current += 1;
        absenteeismRequestRef.current += 1;
        setOccupancyKpiResponse(null);
        setUtilizationKpiResponse(null);
        setAbsenteeismKpiResponse(null);
        setWeeklyProgress(null);
        setHeadcountKpiResponse(null);
        setIsHeadcountLoading(false);
        setWeekStates(null);
        setIsOccupancyLoading(false);
        setIsUtilizationLoading(false);
        setIsAbsenteeismLoading(false);
      }

      await Promise.allSettled(promises);
    } finally {
      if (!weekAbort.signal.aborted) setIsLoading(false);
    }
  }, [canViewGraphs, filters, showCalls, showEmails, showQa, showOccupancy,selectedVersion]);

  const retryWorkforceFamily = async (kind) => {
    const families = {
      occupancy: { fetch:getOccupancyKpis, publish:setOccupancyKpiResponse, loading:isOccupancyLoading, setLoading:setIsOccupancyLoading, setError:setOccupancyError },
      utilization: { fetch:getUtilizationKpis, publish:setUtilizationKpiResponse, loading:isUtilizationLoading, setLoading:setIsUtilizationLoading, setError:setUtilizationError },
      absenteeism: { fetch:getAbsenteeismKpis, publish:setAbsenteeismKpiResponse, loading:isAbsenteeismLoading, setLoading:setIsAbsenteeismLoading, setError:setAbsenteeismError },
      headcount: { fetch:getAbsenteeismKpis, publish:setHeadcountKpiResponse, loading:isHeadcountLoading, setLoading:setIsHeadcountLoading, setError:setHeadcountError },
    };
    const config=families[kind];
    const epoch=weeklyAbortRef.current;
    if(!config || !canViewGraphs || !showOccupancy || config.loading || (weeklyProgress?.active && kind!=='occupancy' && !weeklyProgress[`${kind}Done`]) || !epoch || epoch.signal.aborted || workforceRetryRef.current.get(kind)===epoch) return;
    // Keep the existing server-side cache and retry only this KPI family.
    // A failed metric cannot erase another family's published weekly values.
    workforceRetryRef.current.set(kind,epoch);
    config.setLoading(true);
    const params=kind==='occupancy'||kind==='utilization'?buildEmailRequestParams(filters):buildAbsenteeismRequestParams(filters,selectedVersion);
    if(kind==='headcount') params.headcountOnly=true;
    const stillCurrent=()=>!epoch.signal.aborted&&weeklyAbortRef.current===epoch;
    try {
      const response=await config.fetch(params,{signal:epoch.signal});
      if(!stillCurrent()) return;
      const body=response?.data?.data;
      if(!Array.isArray(body?.series)) throw new Error('No reporting buckets returned.');
      if(kind==='occupancy') config.publish(response);
      else config.publish(previous=>mergeFinalWeeklyResponse(previous,response,kind,{recover:true}));
      if(isSourceUnavailable(body,kind)) config.setError(`Some ${kind} data is still unavailable. Previously verified values are retained where possible.`);
      else config.setError('');
      setWeekStates(previous=>previous&&Object.fromEntries(Object.entries(previous).map(([key,value])=>{
        const row=body.series.find(item=>item.key===key);
        const usable=kind==='occupancy'?row?.occupancyPct!=null:row&&isWeeklyKpiUsable({data:{data:{...body,series:[row]}}},kind);
        return [key,{...value,[kind]:usable?'AVAILABLE':'UNAVAILABLE'}];
      })));
    } catch(error) {
      if(stillCurrent()) config.setError(error?.response?.data?.message||error?.message||`Unable to retry ${kind}.`);
    } finally {
      if(workforceRetryRef.current.get(kind)===epoch) workforceRetryRef.current.delete(kind);
      if(stillCurrent()) config.setLoading(false);
    }
  };

  useEffect(() => {
    loadKpis();
    return () => { weeklyAbortRef.current?.abort(); };
  }, [loadKpis]);

  const handleSourceChange = (newSources) => {
    setFilters((current) => {
      const nextSource = Array.isArray(newSources) ? newSources : [newSources];
      const allowedTaskOrders = getTaskOrderOptions(nextSource, liveTaskOrderOptions);
      const validTaskOrders = new Set(allowedTaskOrders.map((to) => to.value));
      const nextTaskOrder = Array.isArray(current.taskOrder)
        ? current.taskOrder.filter((to) => validTaskOrders.has(to))
        : [];
      const scopedOrders = nextTaskOrder.length
        ? nextTaskOrder : allowedTaskOrders.map((to) => to.value);
      const validCountries = new Set(scopedOrders.flatMap((to) => skillCountryScopes[to] || []).map((value) => String(value).toLowerCase()));
      const nextCountry = Array.isArray(current.country)
        ? current.country.filter((c) => validCountries.has(String(c).toLowerCase()))
        : [];

      const newSkillOptions = getSkillOptions(
        nextSource,
        nextCountry,
        scopedOrders,
        skillsByCountryState,
        skillCountryScopes,
        shouldShowPhilippinesQuickCategory(nextTaskOrder),
      );
      const validSkills = new Set(
        newSkillOptions.map((s) => s.value.toLowerCase()),
      );
      const nextSkill = Array.isArray(current.skill)
        ? current.skill.filter((s) => validSkills.has(s.toLowerCase()))
        : [];

      return {
        ...current,
        sourceSystem: newSources,
        taskOrder: nextTaskOrder,
        country: nextCountry,
        skill: nextSkill,
      };
    });
  };

  const handleTaskOrderChange = (newTaskOrders) => {
    setFilters((current) => {
      const nextTaskOrders = Array.isArray(newTaskOrders)
        ? newTaskOrders
        : [newTaskOrders];
      const scopedOrders = nextTaskOrders.length
        ? nextTaskOrders
        : getTaskOrderOptions(current.sourceSystem, liveTaskOrderOptions).map((to) => to.value);
      const validCountryValues = new Set(scopedOrders.flatMap((to) => skillCountryScopes[to] || []).map((value) => String(value).toLowerCase()));
      const nextCountry = Array.isArray(current.country)
        ? current.country.filter((c) => validCountryValues.has(String(c).toLowerCase()))
        : [];

      const newSkillOptions = getSkillOptions(
        current.sourceSystem,
        nextCountry,
        scopedOrders,
        skillsByCountryState,
        skillCountryScopes,
        shouldShowPhilippinesQuickCategory(nextTaskOrders),
      );
      const validSkills = new Set(
        newSkillOptions.map((s) => s.value.toLowerCase()),
      );
      const nextSkill = Array.isArray(current.skill)
        ? current.skill.filter((s) => validSkills.has(s.toLowerCase()))
        : [];

      return {
        ...current,
        taskOrder: newTaskOrders,
        country: nextCountry,
        skill: nextSkill,
      };
    });
  };

  const handleCountryChange = (newCountries) => {
    setFilters((current) => {
      const nextCountries = Array.isArray(newCountries)
        ? newCountries
        : [newCountries];
      const scopedOrders = current.taskOrder?.length
        ? current.taskOrder
        : getTaskOrderOptions(current.sourceSystem, liveTaskOrderOptions).map((to)=>to.value);
      const newSkillOptions = getSkillOptions(
        current.sourceSystem,
        nextCountries,
        scopedOrders,
        skillsByCountryState,
        skillCountryScopes,
        shouldShowPhilippinesQuickCategory(current.taskOrder),
      );
      const validSkills = new Set(
        newSkillOptions.map((s) => s.value.toLowerCase()),
      );
      const nextSkill = Array.isArray(current.skill)
        ? current.skill.filter((s) => validSkills.has(s.toLowerCase()))
        : [];

      return {
        ...current,
        country: newCountries,
        skill: nextSkill,
      };
    });
  };

  const handleSkillChange = (newSkills) => {
    setFilters((current) => ({
      ...current,
      skill: newSkills,
    }));
  };

  const handleLobChange = (eventOrValue) => {
    const nextLob =
      typeof eventOrValue === "object" && eventOrValue?.target
        ? eventOrValue.target.value
        : eventOrValue;

    setFilters((current) => ({
      ...current,
      lob: nextLob || "",
    }));
  };

  const handlePeriodChange = (eventOrValue) => {
    const nextPeriod =
      typeof eventOrValue === "object" && eventOrValue?.target
        ? eventOrValue.target.value
        : eventOrValue;

    setFilters((current) => ({
      ...current,
      period: nextPeriod,
      referenceDate: current.referenceDate || getWowWeek(manilaToday()).value,
      from: "",
      to: "",
    }));
  };

  const handleReferenceDateChange = (referenceDate) => {
    setFilters((current) => ({
      ...current,
      referenceDate: getWowWeek(referenceDate)?.value || getWowWeek(manilaToday()).value,
    }));
  };

  const handleLatestRange = () => {
    if (filters.period === "custom") {
      return;
    }

    setFilters((current) => ({
      ...current,
      referenceDate: getWowWeek(manilaToday()).value,
      from: "",
      to: "",
    }));
  };

  const dashboardData =
    kpiResponse?.data?.data || {};

  const emailDashboardData =
    emailKpiResponse?.data?.data || {};

  const qualityAuditDashboardData =
    qualityAuditKpiResponse?.data?.data || {};

  const utilizationDashboardData =
    utilizationKpiResponse?.data?.data || {};

  const absenteeismDashboardData =
    absenteeismKpiResponse?.data?.data || {};

  const occupancyDashboardData = mergeOccupancyMetrics(
    occupancyKpiResponse?.data?.data || {},
    utilizationDashboardData,
    absenteeismDashboardData,
    headcountKpiResponse?.data?.data || {},
    weekStates && Object.fromEntries(Object.entries(weekStates).map(([key,state])=>[key,{...state,occupancy:isOccupancyLoading?'LOADING':'UNAVAILABLE'}])),
  );

  const availableGrains =
    Array.isArray(dashboardData.availableGrains)
      ? dashboardData.availableGrains
      : [];

  const series =
    Array.isArray(dashboardData.series)
      ? dashboardData.series
      : [];

  const taskOrderOptions = getTaskOrderOptions(filters.sourceSystem, liveTaskOrderOptions);
  // Country options must follow the source-restricted Task Orders as well.
  // Resolve against the published ledger so archived versions remain accurate.
  const selectedTaskOrders = Array.isArray(filters.taskOrder)
    ? filters.taskOrder.filter((to) => to && to !== '__NONE__')
    : String(filters.taskOrder || '').split(',').filter(Boolean);
  const selectedScopes = selectedTaskOrders.length
    ? selectedTaskOrders : taskOrderOptions.map((option) => option.value);
  const liveCountryOptions = selectedScopes.flatMap((to) =>
    (skillCountryScopes[to] || []).map((name) => ({
      value: name.toLowerCase(),
      label: name.replace(/\b\w/g, (letter) => letter.toUpperCase()),
    })),
  );
  const emailCountryOptions = Array.isArray(emailDashboardData.availableCountries)
    ? emailDashboardData.availableCountries
    : [];
  const qualityAuditCountryOptions = Array.isArray(qualityAuditDashboardData.availableCountries)
    ? qualityAuditDashboardData.availableCountries
    : [];
  const countryOptions = Array.from(
    [...liveCountryOptions].reduce((map, option) => {
      const key = String(option?.value || "").trim().toLowerCase();
      if (key && !map.has(key)) map.set(key, option);
      return map;
    }, new Map()).values(),
  ).sort((left, right) => String(left.label || "").localeCompare(String(right.label || "")));

  const skillOptions = getSkillOptions(
    filters.sourceSystem,
    filters.country,
    selectedScopes,
    skillsByCountryState,
    skillCountryScopes,
    shouldShowPhilippinesQuickCategory(selectedTaskOrders),
  );

  const activeTaskOrder =
    dashboardData.filters?.taskOrder ||
    filters.taskOrder;

  const emailSeries = Array.isArray(emailDashboardData.series)
    ? emailDashboardData.series
    : [];
  const qualityAuditSeries = Array.isArray(qualityAuditDashboardData.series)
    ? qualityAuditDashboardData.series
    : [];
  const hasAnyKpiSeries =
    (showCalls && series.length > 0) ||
    (showEmails && emailSeries.length > 0) ||
    (showQa && qualityAuditSeries.length > 0) ||
    showOccupancy;

  const emptyDataMessage =
    !hasAnyKpiSeries && !availableGrains.length
      ? isCallsOnly
        ? "No validated Calls KPI data is available."
        : isEmailsOnly
        ? "No validated Email KPI data is available."
        : isQaOnly
        ? "No validated Quality Audit KPI data is available."
        : "No validated Calls, Email, or Quality Audit KPI data is available."
      : !hasAnyKpiSeries
        ? "No KPI data is available for the selected reporting range."
        : "";

  const isPdfDisabled = isDownloadingPdf || Boolean(validateWowDates(filters.period, filters.referenceDate, filters.from, filters.to));

  const isCustomPeriod =
    filters.period === "custom";

  return (
    <section className="font-jakarta flex h-screen max-h-[100dvh] min-h-screen bg-[#eef3f7] text-sibs-primary-1 overflow-hidden">
      <AdminSidebar
        isMobileOpen={dashboard.isMobileSidebarOpen}
        modules={dashboard.modules}
        onLogoutClick={() =>
          dashboard.setShowLogoutModal(true)
        }
        onMobileClose={() =>
          dashboard.setIsMobileSidebarOpen(false)
        }
        userName={userName}
        userRole={
          dashboard.authUser?.email ||
          dashboard.authUser?.roleLabel ||
          "User"
        }
      />

      <main className="min-w-0 flex-1 flex flex-col h-full overflow-hidden">
        <div
          className={`sibs-scrollbar flex-1 ${
            showFilters
              ? "overflow-y-auto overflow-x-hidden p-1.5 sm:p-2 pb-8"
              : "overflow-y-auto xl:overflow-hidden p-1 sm:p-1.5 pb-8 xl:pb-1 flex flex-col h-full"
          }`}
        >
          {!canViewGraphs ? (
            <div className="sibs-card p-6 text-center">
              <AlertCircle
                className="mx-auto mb-3 text-amber-500"
                size={34}
              />

              <h2 className="m-0 text-lg font-bold text-sibs-primary-1">
                Graph access required
              </h2>

              <p className="mt-2 mb-0 text-sm text-sibs-tertiary-5">
                KPI reporting is available for OM, TL, BOD,
                WFM, Admin, and SOM dashboards.
              </p>
            </div>
          ) : (
            <div className={!showFilters ? "flex flex-col gap-1.5 xl:h-full xl:min-h-0 xl:overflow-hidden" : (!currentSection ? "space-y-3" : "space-y-1.5")}>
              <section className="sibs-card relative z-40 overflow-visible shadow-xs shrink-0">
                <div
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 bg-sibs-primary-3/30 px-2.5 sm:px-3 ${
                    !currentSection ? "py-1" : "py-2 sm:py-1.5"
                  } select-none ${
                    showFilters ? "border-b border-sibs-tertiary-10" : ""
                  }`}
                >
                  {/* Left: Sidebar Toggle, Mobile menu trigger, Icon, and Title */}
                  <div className="flex items-center gap-2 min-w-0">
                    {dashboard.isSidebarHidden && (
                      <button
                        type="button"
                        aria-label="Expand sidebar"
                        title="Expand sidebar"
                        onClick={() => dashboard.setIsSidebarHidden(false)}
                        className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#042c51] hover:border-[#ff5c28] hover:bg-[#ff5c28] hover:text-white transition-all duration-150 cursor-pointer shadow-2xs active:scale-95 shrink-0"
                      >
                        <Menu size={16} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dashboard.setIsMobileSidebarOpen(true)}
                      className="lg:hidden p-1 -ml-1 text-sibs-primary-1 hover:bg-sibs-primary-1/10 rounded-md shrink-0 cursor-pointer"
                      title="Open navigation menu"
                    >
                      <Menu size={18} />
                    </button>

                    <BarChart3
                      size={17}
                      className="text-sibs-primary-1 shrink-0"
                    />

                    <h1 className="m-0 text-sm font-extrabold text-sibs-primary-1 leading-tight truncate">
                      {isCallsOnly
                        ? "Calls Performance"
                        : isEmailsOnly
                        ? "Emails Performance"
                        : isQaOnly
                        ? "Quality Audit Performance"
                        : isOccupancyOnly
                        ? "Occupancy & Headcount Performance"
                        : "Calls, Emails, QA & Occupancy Performance"}
                    </h1>
                  </div>

                  {/* Right: PDF and Filter Toggles */}
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 justify-between sm:justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowDownloadPdfModal(true);
                      }}
                      disabled={isPdfDisabled}
                      className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-md border border-sibs-tertiary-9 bg-white px-2.5 py-1 text-xs font-semibold text-sibs-primary-1 shadow-xs transition-colors hover:border-sibs-primary-1 hover:bg-sibs-primary-1 hover:text-white disabled:pointer-events-none disabled:opacity-50"
                      title="Download performance graphs as a PDF file"
                    >
                      {isDownloadingPdf ? (
                        <Loader2 size={12} className="animate-spin text-inherit shrink-0" />
                      ) : (
                        <Download size={12} className="text-inherit shrink-0" />
                      )}
                      <span>{isDownloadingPdf ? "Downloading..." : "Download as PDF"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowFilters((prev) => !prev);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-sibs-primary-1 hover:bg-sibs-primary-1/10 transition-colors"
                      title={showFilters ? "Hide filters" : "Show filters"}
                    >
                      <Filter size={12} className="shrink-0" />
                      <span>{showFilters ? "Hide Filters" : "Show Filters"}</span>
                      <ChevronDown
                        size={14}
                        className={`shrink-0 transition-transform duration-200 ${showFilters ? "rotate-180" : ""
                          }`}
                      />
                    </button>
                  </div>
                </div>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
                    showFilters ? "grid-rows-[1fr] opacity-100 overflow-visible" : "grid-rows-[0fr] opacity-0 pointer-events-none overflow-hidden"
                  }`}
                >
                  <div className={`min-h-0 ${showFilters ? "overflow-visible" : "overflow-hidden"}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 2xl:grid-cols-8 gap-2 p-2 sm:p-2.5 items-end">
                      {/* 1. Account / Source (Hidden in QA) */}
                      {!isQaOnly && (
                        <MultiSelectDropdown
                          label="Account / Source"
                          value={filters.sourceSystem}
                          onChange={handleSourceChange}
                          options={SOURCE_OPTIONS}
                          placeholder="All Sources"
                          allOptionLabel="US Visa (All Sources)"
                        />
                      )}

                      {/* 2. Task Order */}
                      <MultiSelectDropdown
                        label="Task Order"
                        value={filters.taskOrder}
                        onChange={handleTaskOrderChange}
                        options={taskOrderOptions}
                        placeholder="All Task Orders"
                        allOptionLabel="All Task Orders"
                      />

                      {/* 3. Country */}
                      <MultiSelectDropdown
                        label="Country"
                        value={filters.country}
                        onChange={handleCountryChange}
                        options={countryOptions}
                        placeholder="All Countries"
                        allOptionLabel="All Countries"
                      />

                      {/* 4. Skill */}
                      <MultiSelectDropdown
                        label="Skill"
                        value={filters.skill}
                        onChange={handleSkillChange}
                        options={skillOptions}
                        composableCategories={showCalls}
                        placeholder="All Skills"
                        allOptionLabel="All Skills"
                      />

                      {/* 5. LOB (Only in QA Module) */}
                      {isQaOnly && (
                        <SingleSelectDropdown
                          label="LOB"
                          value={filters.lob}
                          onChange={handleLobChange}
                          options={LOB_OPTIONS}
                          placeholder="All LOBs"
                        />
                      )}

                      {/* 6. Reporting Period */}
                      <SingleSelectDropdown
                        label="Reporting Period"
                        value={filters.period}
                        onChange={handlePeriodChange}
                        options={PERIOD_OPTIONS}
                        placeholder="Weekly"
                      />

                      {/* 6. Reference Date (or From + To) */}
                      {isCustomPeriod ? (
                        <>
                          <DatePicker
                            label="From"
                            getTodayDate={manilaToday} maxDate={filters.to || manilaToday()}
                            value={filters.from}
                            onChange={(from) =>
                              setFilters((current) => ({
                                ...current,
                                from: from || "",
                              }))
                            }
                          />

                          <DatePicker
                            label="To"
                            getTodayDate={manilaToday} minDate={filters.from || undefined} maxDate={manilaToday()}
                            value={filters.to}
                            onChange={(to) =>
                              setFilters((current) => ({
                                ...current,
                                to: to || "",
                              }))
                            }
                          />
                        </>
                      ) : (
                        <>
                          <WeekPicker
                            label="Reference Week"
                            value={filters.referenceDate}
                            onChange={handleReferenceDateChange}
                          />

                          {/* 7. Latest button */}
                          <div className="flex flex-col justify-end">
                            <span
                              className="mb-0.5 block text-[9.5px] font-extrabold uppercase select-none text-transparent hidden sm:block"
                              aria-hidden="true"
                            >
                              &nbsp;
                            </span>
                            <button
                              type="button"
                              onClick={handleLatestRange}
                              disabled={isLoading}
                              title="Use the current Philippine reporting week."
                              className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-sibs-primary-1 shadow-xs transition hover:border-sibs-primary-1 hover:bg-sibs-primary-1 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Clock size={12} className="shrink-0" />
                              <span>Latest</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    {/* Keep reporting version and comparison controls inside Hide/Show Filters. */}
                    {showCalls && (
                      <div className="border-t border-sibs-tertiary-10 px-2 pb-2.5 pt-2 sm:px-2.5">
                        <TaskOrderVersionReportControls
                          value={selectedVersion}
                          onChange={(version) => {
                            setSelectedVersion(version);
                            setFilters((old) => ({ ...old, taskOrder: [], country: [], skill: [] }));
                          }}
                          reportType="CALLS_WOW"
                          sourceSystem={Array.isArray(filters.sourceSystem) && filters.sourceSystem.length
                            ? (['FUSECOM', 'FUSENET', 'HERODASH'].every((source) => filters.sourceSystem.includes(source))
                              && filters.sourceSystem.every((source) => ['FUSECOM', 'FUSENET', 'HERODASH'].includes(source))
                              ? 'US_VISA' : filters.sourceSystem.join(','))
                            : (typeof filters.sourceSystem === 'string' && filters.sourceSystem ? filters.sourceSystem : 'US_VISA')}
                          taskOrder={filters.taskOrder || []}
                          country={filters.country || []}
                          skill={filters.skill || []}
                          reportPeriod={filters.period}
                          reportReferenceDate={filters.referenceDate || ''}
                          reportFrom={filters.from || ''}
                          reportTo={filters.to || ''}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {(showCalls || validateWowDates(filters.period, filters.referenceDate, filters.from, filters.to)) && error ? (
                <div className="sibs-card relative z-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border border-red-200 bg-red-50/60 p-3 text-xs text-red-800 shadow-xs">
                  <div className="flex items-start gap-3">
                    <AlertCircle
                      size={20}
                      className="mt-0.5 shrink-0 text-red-600"
                    />

                    <div>
                      <p className="m-0 font-bold text-red-900">
                        {typeof error === "object" ? error.title : "No Call Records for This Date"}
                      </p>

                      <p className="mt-1 mb-0 text-xs sm:text-sm text-red-700">
                        {typeof error === "object" ? error.message : error}
                      </p>
                    </div>
                  </div>

                  {filters.period === "weekly" && typeof error === "object" && error.isDateRangeError ? (
                    <button
                      type="button"
                      onClick={handleLatestRange}
                      className="inline-flex shrink-0 items-center justify-center rounded-lg border border-red-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-red-700 shadow-sm transition hover:bg-red-50"
                    >
                      Use Current Week
                    </button>
                  ) : null}
                </div>
              ) : null}

              {(() => {
                const isUnifiedLoading = Boolean(
                  isCallsLoading ||
                  isEmailsLoading ||
                  isQaLoading ||
                  isOccupancyLoading ||
                  isLoading
                );

                return (
                  <div className={`relative z-0 min-w-0 w-full ${!showFilters ? (!currentSection ? "flex-1 min-h-0 flex flex-col xl:grid xl:grid-rows-3 gap-3 xl:gap-1.5 xl:overflow-hidden" : "flex-1 min-h-0 flex flex-col gap-3 xl:gap-1 xl:overflow-hidden") : (!currentSection ? "space-y-2.5 pb-6" : "")}`}>
                    {emptyDataMessage && !error && !isUnifiedLoading ? (
                      <div className="sibs-card mb-4 p-4 text-sm font-semibold text-sibs-tertiary-5">
                        {emptyDataMessage}
                      </div>
                    ) : null}

                    {showCalls && (
                      <div id="calls-section" className={!showFilters ? "min-h-[240px] xl:min-h-0 xl:h-full xl:flex-1 flex flex-col gap-0.5" : "space-y-1 sm:space-y-1.5"}>
                        <CallKpiDashboard
                          data={dashboardData || {}}
                          period={filters.period}
                          showSummaryCards={isCallsOnly ? showFilters : false}
                          isSubmodule={isCallsOnly}
                          showFilters={showFilters}
                          isLoading={isCallsOnly ? isCallsLoading : isUnifiedLoading}
                          onSectionClick={!currentSection ? () => handleNavigateToSection("calls") : null}
                          afterCards={null}
                        />
                      </div>
                    )}

                    <div className={!currentSection ? "grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-1.5 sm:gap-2 min-h-0 h-full" : "contents"}>
                    {showEmails && (
                      <div
                        id="emails-section"
                        className={`${!showFilters ? "min-h-[240px] xl:min-h-0 xl:h-full xl:flex-1 flex flex-col" : "flex flex-col"} ${!currentSection ? "border border-[#103B63] bg-white rounded-none overflow-hidden" : ""}`}
                      >
                        {!currentSection && (
                          <>
                            <div
                              onClick={() => handleNavigateToSection("emails")}
                              className="shrink-0 flex items-center justify-between bg-[#103B63] px-3 py-1 text-white rounded-none cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5">
                                <Mail size={13} className="text-white shrink-0" />
                                <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                                  2. Emails Performance
                                </span>
                              </div>
                              <span className="text-[10px] font-semibold text-white/85 hidden sm:inline">
                                Volume &bull; Resolved &bull; Resolved w/ SLA &bull; ERR % &bull; Service Level %
                              </span>
                            </div>
                            <div className="h-[2px] w-full bg-[#F28C28] shrink-0" />
                          </>
                        )}
                        <EmailKpiDashboard
                          data={emailDashboardData || {}}
                          period={filters.period}
                          showSummaryCards={isEmailsOnly ? showFilters : false}
                          isSubmodule={isEmailsOnly}
                          showFilters={showFilters}
                          isLoading={isEmailsOnly ? isEmailsLoading : isUnifiedLoading}
                          onSectionClick={!currentSection ? () => handleNavigateToSection("emails") : null}
                        />
                      </div>
                    )}
                    {!currentSection && showOccupancy && (
                      <div
                        id="occupancy-utilization-section"
                        className={!showFilters ? "min-h-[240px] xl:min-h-0 xl:h-full xl:flex-1 flex flex-col border border-[#103B63] bg-white rounded-none overflow-hidden" : "flex flex-col border border-[#103B63] bg-white rounded-none overflow-hidden"}
                      >
                        <div
                          onClick={() => handleNavigateToSection("occupancy")}
                          className="shrink-0 flex items-center justify-between bg-[#103B63] px-3 py-1 text-white rounded-none cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <Users size={13} className="text-white shrink-0" />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                              Occupancy & Utilization
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold text-white/85 hidden sm:inline">
                            Occupancy % &bull; Utilization %
                          </span>
                        </div>
                        <div className="h-[2px] w-full bg-[#F28C28] shrink-0" />
                        <OccupancyKpiDashboard
                          data={occupancyDashboardData || {}}
                          recoverEvidence={recoverWorkforceEvidence}
                          showSummaryCards={false}
                          period={filters.period}
                          isSubmodule={false}
                          showFilters={showFilters}
                          isLoading={isOccupancyLoading}
                          isUtilizationLoading={isUtilizationLoading}
                          isAbsenteeismLoading={isAbsenteeismLoading}
                          isHeadcountLoading={isHeadcountLoading}
                          onSectionClick={() => handleNavigateToSection("occupancy")}
                          wowSectionPart="occupancy"
                        />
                      </div>
                    )}
                    </div>

                    <div className={!currentSection ? "grid grid-cols-1 xl:grid-cols-2 gap-1.5 sm:gap-2 min-h-0 h-full" : "contents"}>
                    {showQa && (
                      <div
                        id="qa-section"
                        className={`${!showFilters ? "min-h-[220px] xl:min-h-0 xl:h-full xl:flex-1 flex flex-col" : "flex flex-col"} ${!currentSection ? "border border-[#103B63] bg-white rounded-none overflow-hidden" : "gap-0.5"}`}
                      >
                        {!currentSection && (
                          <>
                            <div
                              onClick={() => handleNavigateToSection("qa")}
                              className="shrink-0 flex items-center justify-between bg-[#103B63] px-3 py-1 text-white rounded-none cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5">
                                <ClipboardCheck size={13} className="text-white shrink-0" />
                                <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                                  3. Quality Audit Performance
                                </span>
                              </div>
                              <span className="text-[10px] font-semibold text-white/85 hidden sm:inline">
                                Total Audits &bull; Call Audits &bull; Case Audits &bull; QA Score %
                              </span>
                            </div>
                            <div className="h-[2px] w-full bg-[#F28C28] shrink-0" />
                          </>
                        )}
                        {qualityAuditError ? (
                          <div className="sibs-card mb-1 flex items-start gap-2 border border-amber-200 bg-amber-50/70 p-2 text-xs font-semibold text-amber-800">
                            <AlertCircle size={14} className="mt-0.5 shrink-0" />
                            <span>{qualityAuditError}</span>
                          </div>
                        ) : null}
                        <QualityAuditKpiDashboard
                          data={qualityAuditDashboardData || {}}
                          showSummaryCards={isQaOnly ? showFilters : false}
                          period={filters.period}
                          isSubmodule={isQaOnly}
                          showFilters={showFilters}
                          isLoading={isQaOnly ? isQaLoading : isUnifiedLoading}
                          onSectionClick={!currentSection ? () => handleNavigateToSection("qa") : null}
                        />
                      </div>
                    )}

                    {showOccupancy && (
                      <div
                        id="occupancy-section"
                        className={`${!showFilters ? "min-h-[240px] xl:min-h-0 xl:h-full xl:flex-1 flex flex-col" : "flex flex-col"} ${!currentSection ? "border border-[#103B63] bg-white rounded-none overflow-hidden" : "gap-0.5"}`}
                      >
                        {!currentSection && (
                          <>
                            <div
                              onClick={() => handleNavigateToSection("occupancy")}
                              className="shrink-0 flex items-center justify-between bg-[#103B63] px-3 py-1 text-white rounded-none cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5">
                                <Users size={13} className="text-white shrink-0" />
                                <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                                  4. Occupancy & Headcount Performance
                                </span>
                              </div>
                              <span className="text-[10px] font-semibold text-white/85 hidden sm:inline">
                                Occupancy % &bull; Utilization % &bull; Headcount &bull; People Metrics
                              </span>
                            </div>
                            <div className="h-[2px] w-full bg-[#F28C28] shrink-0" />
                          </>
                        )}
                        {[
                          {kind:'occupancy',message:occupancyError,loading:isOccupancyLoading},
                          {kind:'utilization',message:utilizationError,loading:isUtilizationLoading},
                          {kind:'absenteeism',message:absenteeismError,loading:isAbsenteeismLoading},
                          {kind:'headcount',message:headcountError,loading:isHeadcountLoading},
                        ].filter(item=>item.message).map(({kind,message,loading})=>(
                          <div key={kind} className="sibs-card mb-1 flex items-start gap-2 border border-amber-200 bg-amber-50/70 p-2 text-xs font-semibold text-amber-800">
                            <AlertCircle size={14} className="mt-0.5 shrink-0" />
                            <span className="flex-1">{message}</span>
                            <button type="button" disabled={loading || (kind!=="occupancy" && weeklyProgress?.active && !weeklyProgress[`${kind}Done`])} onClick={()=>retryWorkforceFamily(kind)} className="underline disabled:opacity-50">Retry</button>
                          </div>
                        ))}
                        <OccupancyKpiDashboard
                          data={occupancyDashboardData || {}}
                          recoverEvidence={recoverWorkforceEvidence}
                          showSummaryCards={isOccupancyOnly ? showFilters : false}
                          period={filters.period}
                          isSubmodule={isOccupancyOnly}
                          showFilters={showFilters}
                          isLoading={isOccupancyLoading}
                          isUtilizationLoading={isUtilizationLoading}
                          isAbsenteeismLoading={isAbsenteeismLoading}
                          isHeadcountLoading={isHeadcountLoading}
                          onSectionClick={!currentSection ? () => handleNavigateToSection("occupancy") : null}
                          wowSectionPart={!currentSection ? "headcount" : null}
                        />
                      </div>
                    )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </main>

      <ConfirmationModal
        isOpen={dashboard.showLogoutModal}
        title="Confirm logout"
        message="Are you sure you want to logout?"
        cancelText="Cancel"
        confirmText="Logout"
        onCancel={() =>
          dashboard.setShowLogoutModal(false)
        }
        onConfirm={dashboard.handleLogout}
        tone="neutral"
      />

      <LoadingModal
        isOpen={dashboard.isLoggingOut}
        title="Logging out"
        message="Please wait while we end your session."
      />

      <DownloadPdfModal
        isOpen={showDownloadPdfModal}
        onClose={() => !isDownloadingPdf && setShowDownloadPdfModal(false)}
        onDownload={handleExecutePdfDownload}
        isDownloading={isDownloadingPdf}
        activeSection={currentSection}
      />

      {/* Off-screen render container for PDF export */}
      {exportingSections.length > 0 && (
        <div
          id="pdf-offscreen-export-container"
          style={{
            position: "fixed",
            left: "-10000px",
            top: 0,
            width: "1500px",
            opacity: 1,
            pointerEvents: "none",
            zIndex: -9999,
          }}
          aria-hidden="true"
        >
          {/* Executive Dashboard for All Reports & Filtered Reports */}
          <div id="export-all-reports-dashboard" style={{ width: "1500px", background: "#ffffff" }}>
            <AllReportsExecutivePdfView
              callData={kpiResponse?.data?.data || dashboardData || {}}
              callMappingVersion={kpiResponse?.data?.data?.taskOrderVersion?.label || selectedVersion}
              emailData={emailKpiResponse?.data?.data || emailDashboardData || {}}
              qualityAuditData={qualityAuditKpiResponse?.data?.data || qualityAuditDashboardData || {}}
              occupancyData={occupancyDashboardData || {}}
              selectedSections={exportingSections}
            />
          </div>
        </div>
      )}
    </section>
  );
}
