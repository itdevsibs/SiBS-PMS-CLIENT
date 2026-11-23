import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  fetchAiCallKpis,
  fetchAiEmailKpis,
  fetchAiQualityAuditKpis,
  getTaskOrderOptions,
  getCountryOptions,
  getSkillOptions,
} from "../adapters/wowDataAdapter";
import { fetchAiChatReport } from "../adapters/operationsDataAdapter";
import { fetchAiStaffingTaskOrders } from "../adapters/workforceDataAdapter";
import useUsVisaAiInsights, { normalizeUsVisaSourceSystem } from "./useUsVisaAiInsights";
import {
  CHANNEL_CONFIG,
  isUnsupportedEmailTaskOrder,
  checkChannelSnapshotCompatibility,
} from "../utils/channelAnalysisUtils";

const DEFAULT_CHANNEL_FILTERS = {
  period: "weekly",
  sourceSystem: "US_VISA",
  taskOrder: "all",
  country: "all",
  skill: "all",
  referenceDate: "",
  dateFrom: "",
  dateTo: "",
};

/**
 * Read-only hook for Phase 8B Task Order & Channel Analysis.
 * - Reuses authoritative PMS KPI adapters and useUsVisaAiInsights.
 * - Zero Hermes calls on GET, mount, filter change, or channel switch.
 * - Prevents stale responses with request-ID guards.
 */
export default function useUsVisaChannelAnalysis() {
  const [channel, setChannelState] = useState("calls");
  const [filters, setFiltersState] = useState(DEFAULT_CHANNEL_FILTERS);
  const [liveData, setLiveData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const requestIdRef = useRef(0);

  const channelMeta = CHANNEL_CONFIG[channel] || CHANNEL_CONFIG.calls;

  const normalizedSource = useMemo(
    () => normalizeUsVisaSourceSystem(filters.sourceSystem),
    [filters.sourceSystem]
  );

  const isCustomIncomplete =
    String(filters.period || "weekly").trim().toLowerCase() === "custom" &&
    (!filters.dateFrom || !filters.dateTo);

  const unsupportedEmailTo =
    channel === "emails" && isUnsupportedEmailTaskOrder(filters.taskOrder);

  const setChannel = useCallback((nextChannel) => {
    const clean = CHANNEL_CONFIG[nextChannel] ? nextChannel : "calls";
    const nextMeta = CHANNEL_CONFIG[clean];
    requestIdRef.current += 1;
    setChannelState(clean);
    setLiveData(null);
    setError(null);
    setFiltersState((prev) => ({
      ...prev,
      sourceSystem: nextMeta.supportsSourceSystem ? prev.sourceSystem : "US_VISA",
      skill: nextMeta.supportsSkill ? prev.skill : "all",
    }));
  }, []);

  const updateFilters = useCallback((patch) => {
    setFiltersState((prev) => ({ ...prev, ...patch }));
  }, []);

  const [staffingTaskOrders, setStaffingTaskOrders] = useState([]);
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
      setStaffingTaskOrders(mapped);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const taskOrderOptions = useMemo(() => {
    if (staffingTaskOrders.length > 0) {
      return [{ value: "all", label: "All Task Orders" }, ...staffingTaskOrders];
    }
    return getTaskOrderOptions(normalizedSource.sourceSystem);
  }, [staffingTaskOrders, normalizedSource.sourceSystem]);

  const countryOptions = useMemo(
    () => getCountryOptions(normalizedSource.sourceSystem, filters.taskOrder),
    [normalizedSource.sourceSystem, filters.taskOrder]
  );

  const skillOptions = useMemo(
    () => getSkillOptions(normalizedSource.sourceSystem, filters.taskOrder, filters.country),
    [normalizedSource.sourceSystem, filters.taskOrder, filters.country]
  );

  const loadLiveChannelData = useCallback(async () => {
    if (isCustomIncomplete || unsupportedEmailTo) {
      setLiveData(null);
      setError(null);
      setLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    const wowParams = {
      sourceSystem: channelMeta.supportsSourceSystem ? normalizedSource.sourceSystem : "US_VISA",
      period: filters.period || "weekly",
      ...(filters.taskOrder && filters.taskOrder !== "all" ? { taskOrder: filters.taskOrder } : {}),
      ...(filters.country && filters.country !== "all" ? { country: filters.country } : {}),
      ...(channelMeta.supportsSkill && filters.skill && filters.skill !== "all"
        ? { skill: filters.skill }
        : {}),
      ...(filters.period === "custom"
        ? { dateFrom: filters.dateFrom, dateTo: filters.dateTo }
        : filters.referenceDate
          ? { referenceDate: filters.referenceDate }
          : {}),
    };

    try {
      if (channel === "calls") {
        const res = await fetchAiCallKpis(wowParams);
        if (reqId !== requestIdRef.current) return;
        if (res.success) setLiveData(res.data);
        else {
          setLiveData(null);
          setError(res.error || "Failed to load Call KPIs.");
        }
      } else if (channel === "emails") {
        const res = await fetchAiEmailKpis(wowParams);
        if (reqId !== requestIdRef.current) return;
        if (res.success) setLiveData(res.data);
        else {
          setLiveData(null);
          setError(res.error || "Failed to load Email KPIs.");
        }
      } else if (channel === "qa") {
        const res = await fetchAiQualityAuditKpis(wowParams);
        if (reqId !== requestIdRef.current) return;
        if (res.success) setLiveData(res.data);
        else {
          setLiveData(null);
          setError(res.error || "Failed to load Quality Audit KPIs.");
        }
      } else if (channel === "chat") {
        const chatParams = {
          sourceSystem:
            normalizedSource.sourceSystem === "ALL" ? "US_VISA" : normalizedSource.sourceSystem,
          ...(filters.taskOrder && filters.taskOrder !== "all" ? { taskOrder: filters.taskOrder } : {}),
          ...(filters.country && filters.country !== "all" ? { country: filters.country } : {}),
          ...(filters.skill && filters.skill !== "all" ? { skill: filters.skill } : {}),
          ...(filters.period === "custom"
            ? { dateFrom: filters.dateFrom, dateTo: filters.dateTo }
            : filters.referenceDate
              ? { date: filters.referenceDate }
              : {}),
        };
        const res = await fetchAiChatReport(chatParams);
        if (reqId !== requestIdRef.current) return;
        if (res.success) {
          setLiveData({
            rows: Array.isArray(res.data) ? res.data : [],
            resolvedDate: res.resolvedDate || null,
            availableTaskOrders: res.availableTaskOrders || [],
          });
        } else {
          setLiveData(null);
          setError(res.error || "Failed to load Chat Report data.");
        }
      }
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setLiveData(null);
      setError(err?.message || "Failed to load channel data.");
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [
    channel,
    channelMeta.supportsSkill,
    channelMeta.supportsSourceSystem,
    filters,
    isCustomIncomplete,
    normalizedSource.sourceSystem,
    unsupportedEmailTo,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLiveChannelData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLiveChannelData]);

  const insightFilters = useMemo(
    () => ({
      period: filters.period || "weekly",
      sourceSystem: channelMeta.supportsSourceSystem ? normalizedSource.sourceSystem : "ALL",
      taskOrder: filters.taskOrder || "all",
      country: filters.country || "all",
      skill: channelMeta.supportsSkill ? filters.skill || "all" : "all",
      ...(filters.period === "custom"
        ? { dateFrom: filters.dateFrom, dateTo: filters.dateTo }
        : filters.referenceDate
          ? { referenceDate: filters.referenceDate }
          : {}),
    }),
    [channelMeta.supportsSkill, channelMeta.supportsSourceSystem, filters, normalizedSource.sourceSystem]
  );

  const snapshotSupported =
    !normalizedSource.isPartialMultiSource && !isCustomIncomplete && !unsupportedEmailTo;

  const ai = useUsVisaAiInsights({
    reportType: channelMeta.reportType,
    filters: insightFilters,
    supported: snapshotSupported,
  });

  const compatibility = useMemo(
    () =>
      checkChannelSnapshotCompatibility({
        channel,
        filters,
        isPartialMultiSource: channelMeta.supportsSourceSystem && normalizedSource.isPartialMultiSource,
        liveData,
        snapshot: ai.snapshot,
      }),
    [ai.snapshot, channel, channelMeta.supportsSourceSystem, filters, liveData, normalizedSource.isPartialMultiSource]
  );

  const refreshChannel = useCallback(async () => {
    await Promise.all([loadLiveChannelData(), ai.reload()]);
  }, [ai, loadLiveChannelData]);

  return {
    channel,
    setChannel,
    channelMeta,
    filters,
    updateFilters,
    normalizedSource,
    isCustomIncomplete,
    unsupportedEmailTo,
    liveData,
    loading,
    error,
    taskOrderOptions,
    countryOptions,
    skillOptions,
    compatibility,
    aiSnapshot: ai.snapshot,
    hasPublishedAiSnapshot: ai.hasPublishedSnapshot,
    aiInsightData: ai.insightData,
    aiLoading: ai.loading,
    aiGenerating: ai.generating,
    aiJobState: ai.jobState,
    aiError: ai.error,
    generateAiInsights: ai.generateInsights,
    refreshChannel,
  };
}
