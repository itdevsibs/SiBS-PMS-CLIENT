import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { fetchAiOccupancyKpis } from "../adapters/wowDataAdapter";
import {
  fetchAiStaffingRequirements,
  fetchAiStaffingDailyCoverage,
  fetchAiStaffingTaskOrders,
  getMonthDateRange,
} from "../adapters/workforceDataAdapter";
import useUsVisaAiInsights from "./useUsVisaAiInsights";
import { checkWorkforceSnapshotCompatibility } from "../utils/workforceTabUtils";

const DEFAULT_FILTERS = {
  period: "weekly",
  taskOrder: "all",
  referenceDate: "",
  dateFrom: "",
  dateTo: "",
  staffingMonth: "2026-11",
};

/**
 * Read-only hook for Phase 8C Workforce & Staffing Intelligence.
 * - Zero Hermes calls on GET, mount, filter change, or refresh.
 * - Enforces single-Task-Order rule for US_VISA_WFM_STAFFING.
 * - Keeps Occupancy (period), Staffing (date range), and Ledger (as-of-date) semantically distinct.
 */
export default function useUsVisaWorkforceTab() {
  const [filters, setFiltersState] = useState(DEFAULT_FILTERS);
  const [occupancyData, setOccupancyData] = useState(null);
  const [staffingCoverage, setStaffingCoverage] = useState(null);
  const [staffingRequirements, setStaffingRequirements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [coverageError, setCoverageError] = useState(null);
  const requestIdRef = useRef(0);

  const isSingleTaskOrder = Boolean(
    filters.taskOrder && String(filters.taskOrder).toLowerCase() !== "all"
  );
  const monthRange = useMemo(
    () => getMonthDateRange(filters.staffingMonth),
    [filters.staffingMonth]
  );
  const isCustomIncomplete =
    String(filters.period || "weekly").trim().toLowerCase() === "custom" &&
    (!filters.dateFrom || !filters.dateTo);

  const updateFilters = useCallback((patch) => {
    setFiltersState((prev) => ({ ...prev, ...patch }));
  }, []);

  const [taskOrderOptions, setTaskOrderOptions] = useState([
    { value: "all", label: "All Task Orders" },
  ]);

  useEffect(() => {
    let cancelled = false;
    fetchAiStaffingTaskOrders().then((list) => {
      if (cancelled || !Array.isArray(list)) return;
      const mapped = list
        .map((item) => {
          const code = typeof item === "string" ? item : item?.taskOrderId || item?.code || "";
          const cleanCode = String(code || "").trim().toUpperCase();
          if (!/^TO\d+$/i.test(cleanCode)) return null;
          const name = typeof item === "object" && item?.name ? ` — ${item.name}` : "";
          return { value: cleanCode, label: `${cleanCode}${name}` };
        })
        .filter(Boolean);
      setTaskOrderOptions([{ value: "all", label: "All Task Orders" }, ...mapped]);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadLiveWorkforceData = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setCoverageError(null);

    const occParams = {
      sourceSystem: "US_VISA",
      period: filters.period || "weekly",
      ...(isSingleTaskOrder ? { taskOrder: filters.taskOrder } : {}),
      ...(filters.period === "custom"
        ? { dateFrom: filters.dateFrom, dateTo: filters.dateTo }
        : filters.referenceDate
          ? { referenceDate: filters.referenceDate }
          : {}),
    };

    try {
      const promises = [];

      if (!isCustomIncomplete) {
        promises.push(
          fetchAiOccupancyKpis(occParams).then((res) => {
            if (reqId !== requestIdRef.current) return;
            if (res.success) setOccupancyData(res.data);
            else {
              setOccupancyData(null);
              setError(res.error || "Failed to load Occupancy & Headcount KPIs.");
            }
          })
        );
      } else {
        setOccupancyData(null);
      }

      if (isSingleTaskOrder && monthRange) {
        promises.push(
          Promise.all([
            fetchAiStaffingDailyCoverage({
              dateFrom: monthRange.dateFrom,
              dateTo: monthRange.dateTo,
              taskOrderId: filters.taskOrder,
            }),
            fetchAiStaffingRequirements({
              dateFrom: monthRange.dateFrom,
              dateTo: monthRange.dateTo,
              taskOrderId: filters.taskOrder,
            }),
          ]).then(([covRes, reqRes]) => {
            if (reqId !== requestIdRef.current) return;
            if (covRes.success) {
              setStaffingCoverage(covRes.data);
            } else {
              setStaffingCoverage(null);
              setCoverageError(covRes.error || "Failed to load daily staffing coverage.");
            }
            if (reqRes.success) {
              setStaffingRequirements(reqRes.data || []);
            } else {
              setStaffingRequirements([]);
            }
          })
        );
      } else {
        setStaffingCoverage(null);
        setStaffingRequirements([]);
      }

      await Promise.all(promises);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(err?.message || "Failed to load workforce data.");
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [filters, isCustomIncomplete, isSingleTaskOrder, monthRange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLiveWorkforceData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLiveWorkforceData]);

  // 1. Staffing Requirements Hermes AI (single Task Order + month range)
  const staffingAiFilters = useMemo(
    () => ({
      period: "custom",
      sourceSystem: "US_VISA",
      taskOrder: isSingleTaskOrder ? filters.taskOrder : "all",
      dateFrom: monthRange?.dateFrom || "",
      dateTo: monthRange?.dateTo || "",
    }),
    [filters.taskOrder, isSingleTaskOrder, monthRange]
  );

  const staffingAi = useUsVisaAiInsights({
    reportType: "US_VISA_WFM_STAFFING",
    filters: staffingAiFilters,
    supported: isSingleTaskOrder && Boolean(monthRange),
  });

  // 2. Employee Ledger Hermes AI (As-Of-Date snapshot)
  const ledgerAiFilters = useMemo(
    () => ({
      period: "weekly",
      sourceSystem: "US_VISA",
      taskOrder: isSingleTaskOrder ? filters.taskOrder : "all",
    }),
    [filters.taskOrder, isSingleTaskOrder]
  );

  const ledgerAi = useUsVisaAiInsights({
    reportType: "US_VISA_WFM_LEDGER",
    filters: ledgerAiFilters,
    supported: true,
  });

  // 3. Occupancy & HC Hermes AI (Reporting-period snapshot)
  const occupancyAiFilters = useMemo(
    () => ({
      period: filters.period || "weekly",
      sourceSystem: "ALL",
      taskOrder: isSingleTaskOrder ? filters.taskOrder : "all",
      ...(filters.period === "custom"
        ? { dateFrom: filters.dateFrom, dateTo: filters.dateTo }
        : filters.referenceDate
          ? { referenceDate: filters.referenceDate }
          : {}),
    }),
    [filters, isSingleTaskOrder]
  );

  const occupancyAi = useUsVisaAiInsights({
    reportType: "US_VISA_WOW_OCCUPANCY_HC",
    filters: occupancyAiFilters,
    supported: !isCustomIncomplete,
  });

  const staffingCompatibility = useMemo(
    () =>
      checkWorkforceSnapshotCompatibility({
        snapshot: staffingAi.snapshot,
        expectedPeriod: "custom",
        expectedDateFrom: monthRange?.dateFrom,
        expectedDateTo: monthRange?.dateTo,
        expectedTaskOrder: filters.taskOrder,
      }),
    [filters.taskOrder, monthRange, staffingAi.snapshot]
  );

  const occupancyCompatibility = useMemo(
    () =>
      checkWorkforceSnapshotCompatibility({
        snapshot: occupancyAi.snapshot,
        expectedPeriod: filters.period,
        expectedDateFrom:
          filters.period === "custom"
            ? filters.dateFrom
            : occupancyData?.occupancy?.filters?.dateFrom,
        expectedDateTo:
          filters.period === "custom"
            ? filters.dateTo
            : occupancyData?.occupancy?.filters?.dateTo,
        expectedTaskOrder: filters.taskOrder,
      }),
    [filters, occupancyAi.snapshot, occupancyData]
  );

  const refreshAll = useCallback(async () => {
    await Promise.all([
      loadLiveWorkforceData(),
      staffingAi.reload(),
      ledgerAi.reload(),
      occupancyAi.reload(),
    ]);
  }, [ledgerAi, loadLiveWorkforceData, occupancyAi, staffingAi]);

  return {
    filters,
    updateFilters,
    taskOrderOptions,
    isSingleTaskOrder,
    monthRange,
    isCustomIncomplete,
    occupancyData,
    staffingCoverage,
    staffingRequirements,
    loading,
    error,
    coverageError,
    staffingCompatibility,
    occupancyCompatibility,
    staffingAi,
    ledgerAi,
    occupancyAi,
    refreshAll,
  };
}
