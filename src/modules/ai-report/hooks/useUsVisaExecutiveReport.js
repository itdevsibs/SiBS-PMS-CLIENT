import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  fetchUsVisaSnapshot,
  fetchUsVisaSnapshotHistory,
  fetchUsVisaInsightHistory,
} from "../services/aiReportService";
import { fetchAiStaffingTaskOrders } from "../adapters/workforceDataAdapter";
import useUsVisaAiInsights, { normalizeUsVisaSourceSystem } from "./useUsVisaAiInsights";
import { checkReportingWindowCompatibility } from "../utils/executiveReportUtils";

/**
 * Consolidated read-only hook for Phase 8A US Visa AI Reporting (Executive Summary).
 * - Zero Hermes calls on GET, mount, filter change, or refresh.
 * - Enforces reporting-window compatibility before surfacing secondary domains.
 * - Uses request-ID guards to prevent stale filter responses.
 */
export default function useUsVisaExecutiveReport({
  filters = {},
  historyReportType = "US_VISA_WOW_EXECUTIVE",
  historyLimit = 10,
  historyOffset = 0,
} = {}) {
  const normalizedSource = useMemo(
    () => normalizeUsVisaSourceSystem(filters?.sourceSystem),
    [filters?.sourceSystem]
  );

  // Executive foundation: US_VISA_WOW_EXECUTIVE
  const execFilters = useMemo(
    () => ({
      period: filters.period || "weekly",
      sourceSystem: filters.sourceSystem || "ALL",
      taskOrder: filters.taskOrder || "all",
      country: filters.country || "all",
      skill: "all",
      ...(filters.dateFrom ? { dateFrom: filters.dateFrom } : {}),
      ...(filters.dateTo ? { dateTo: filters.dateTo } : {}),
      ...(filters.referenceDate ? { referenceDate: filters.referenceDate } : {}),
    }),
    [
      filters.period,
      filters.sourceSystem,
      filters.taskOrder,
      filters.country,
      filters.dateFrom,
      filters.dateTo,
      filters.referenceDate,
    ]
  );

  const isCustomIncomplete =
    String(filters.period || "weekly").trim().toLowerCase() === "custom" &&
    (!filters.dateFrom || !filters.dateTo);

  const execAi = useUsVisaAiInsights({
    reportType: "US_VISA_WOW_EXECUTIVE",
    filters: execFilters,
    supported: !isCustomIncomplete,
  });

  // Secondary Chat snapshot: read-only GET, only when sourceSystem is not partial multi-source
  const chatAi = useUsVisaAiInsights({
    reportType: "US_VISA_OPS_CHAT",
    filters: execFilters,
    supported: !normalizedSource.isPartialMultiSource && !isCustomIncomplete,
  });

  const chatWindowCheck = useMemo(
    () => checkReportingWindowCompatibility(execAi.snapshot, chatAi.snapshot),
    [execAi.snapshot, chatAi.snapshot]
  );

  // As-of-date WFM Ledger snapshot (strictly read-only GET, never mixed into period totals)
  const [ledgerSnapshot, setLedgerSnapshot] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState(null);
  const ledgerReqRef = useRef(0);

  const loadLedgerSnapshot = useCallback(async () => {
    const reqId = ++ledgerReqRef.current;
    setLedgerLoading(true);
    setLedgerError(null);
    try {
      const taskOrderToken = Array.isArray(filters.taskOrder)
        ? filters.taskOrder[0] || "all"
        : String(filters.taskOrder || "all").split(",")[0]?.trim() || "all";

      const res = await fetchUsVisaSnapshot({
        reportType: "US_VISA_WFM_LEDGER",
        period: "weekly",
        sourceSystem: "US_VISA",
        taskOrder: taskOrderToken,
      });
      if (reqId !== ledgerReqRef.current) return;
      setLedgerSnapshot(res?.hasPublishedSnapshot ? res.snapshot : null);
    } catch (err) {
      if (reqId !== ledgerReqRef.current) return;
      setLedgerSnapshot(null);
      setLedgerError(err?.response?.data?.message || err?.message || "Unable to load roster snapshot.");
    } finally {
      if (reqId === ledgerReqRef.current) {
        setLedgerLoading(false);
      }
    }
  }, [filters.taskOrder]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLedgerSnapshot();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLedgerSnapshot]);

  // Snapshot & Insight History (read-only GET with bounded pagination)
  const [snapshotHistory, setSnapshotHistory] = useState({
    items: [],
    pagination: { limit: historyLimit, offset: historyOffset, total: 0, hasMore: false },
    loading: false,
    error: null,
  });
  const [insightHistory, setInsightHistory] = useState({
    items: [],
    loading: false,
    error: null,
  });
  const historyReqRef = useRef(0);

  const loadHistories = useCallback(async () => {
    if (isCustomIncomplete) {
      return;
    }
    const reqId = ++historyReqRef.current;
    setSnapshotHistory((prev) => ({ ...prev, loading: true, error: null }));
    setInsightHistory((prev) => ({ ...prev, loading: true, error: null }));

    const taskOrderToken = Array.isArray(filters.taskOrder)
      ? filters.taskOrder[0] || "all"
      : String(filters.taskOrder || "all").split(",")[0]?.trim() || "all";

    const [snapRes, insRes] = await Promise.allSettled([
      fetchUsVisaSnapshotHistory({
        reportType: historyReportType,
        period: filters.period || "weekly",
        taskOrder: taskOrderToken,
        limit: historyLimit,
        offset: historyOffset,
      }),
      normalizedSource.isPartialMultiSource
        ? Promise.resolve({ history: [] })
        : fetchUsVisaInsightHistory({
            reportType: historyReportType,
            period: filters.period || "weekly",
            taskOrder: taskOrderToken,
            sourceSystem: normalizedSource.sourceSystem,
            country: execFilters.country,
            limit: 10,
          }),
    ]);

    if (reqId !== historyReqRef.current) return;

    if (snapRes.status === "fulfilled") {
      setSnapshotHistory({
        items: Array.isArray(snapRes.value?.items) ? snapRes.value.items : [],
        pagination: snapRes.value?.pagination || {
          limit: historyLimit,
          offset: historyOffset,
          total: 0,
          hasMore: false,
        },
        loading: false,
        error: null,
      });
    } else {
      const err = snapRes.reason;
      setSnapshotHistory((prev) => ({
        ...prev,
        items: [],
        loading: false,
        error: err?.response?.data?.message || err?.message || "Failed to load snapshot history.",
      }));
    }

    if (insRes.status === "fulfilled") {
      const rows = Array.isArray(insRes.value?.history)
        ? insRes.value.history
        : Array.isArray(insRes.value?.insights)
          ? insRes.value.insights
          : Array.isArray(insRes.value?.items)
            ? insRes.value.items
            : [];
      setInsightHistory({
        items: rows,
        loading: false,
        error: null,
      });
    } else {
      const err = insRes.reason;
      setInsightHistory({
        items: [],
        loading: false,
        error: err?.response?.data?.message || err?.message || "Failed to load insight history.",
      });
    }
  }, [
    isCustomIncomplete,
    historyReportType,
    filters.period,
    filters.taskOrder,
    historyLimit,
    historyOffset,
    normalizedSource.isPartialMultiSource,
    normalizedSource.sourceSystem,
    execFilters.country,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadHistories();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadHistories]);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      execAi.reload(),
      chatAi.reload(),
      loadLedgerSnapshot(),
      loadHistories(),
    ]);
  }, [execAi, chatAi, loadLedgerSnapshot, loadHistories]);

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

  const latestPublishedExecSnapshot = useMemo(() => {
    if (historyReportType !== "US_VISA_WOW_EXECUTIVE" || historyOffset !== 0) {
      return null;
    }
    const items = Array.isArray(snapshotHistory?.items) ? snapshotHistory.items : [];
    return (
      items.find(
        (s) =>
          s.reportType === "US_VISA_WOW_EXECUTIVE" &&
          s.status === "READY" &&
          s.isCurrentPublished
      ) ||
      items.find((s) => s.reportType === "US_VISA_WOW_EXECUTIVE" && s.status === "READY") ||
      null
    );
  }, [historyOffset, historyReportType, snapshotHistory]);

  return {
    taskOrderOptions,
    execSnapshot: execAi.snapshot,
    hasPublishedExecSnapshot: execAi.hasPublishedSnapshot,
    execInsightData: execAi.insightData,
    execLoading: execAi.loading,
    execGenerating: execAi.generating,
    execJobState: execAi.jobState,
    execError: execAi.error,
    generateExecInsights: execAi.generateInsights,
    chatSnapshot: chatAi.snapshot,
    hasPublishedChatSnapshot: chatAi.hasPublishedSnapshot,
    chatLoading: chatAi.loading,
    chatError: chatAi.error,
    chatWindowCheck,
    ledgerSnapshot,
    ledgerLoading,
    ledgerError,
    snapshotHistory,
    latestPublishedExecSnapshot,
    insightHistory,
    isPartialMultiSource: normalizedSource.isPartialMultiSource,
    isCustomIncomplete,
    refreshAll,
  };
}
