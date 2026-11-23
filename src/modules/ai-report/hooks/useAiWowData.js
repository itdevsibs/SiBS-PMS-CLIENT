import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  fetchAiCallKpis,
  fetchAiEmailKpis,
  fetchAiQualityAuditKpis,
  fetchAiOccupancyKpis,
  fetchAiCallSkills,
  getTaskOrderOptions,
  getCountryOptions,
  getSkillOptions,
} from "../adapters/wowDataAdapter";

const ALL_US_VISA_SOURCES = ["FUSECOM", "FUSENET", "HERODASH"];

export function normalizeSourceSystemValue(value) {
  const tokens = (Array.isArray(value) ? value : String(value || "").split(","))
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .map((v) => {
      const upper = v.toUpperCase();
      if (upper === "US-VISA" || upper === "US_VISA" || upper === "ALL") return "US_VISA";
      return upper;
    });

  const unique = [...new Set(tokens)];
  if (unique.length === 0 || unique.includes("US_VISA")) {
    return "US_VISA";
  }
  if (
    unique.length === ALL_US_VISA_SOURCES.length &&
    ALL_US_VISA_SOURCES.every((src) => unique.includes(src))
  ) {
    return "US_VISA";
  }
  return unique.join(",");
}

const DEFAULT_FILTERS = {
  sourceSystem: "US_VISA",
  period: "weekly",
  taskOrder: "all",
  country: "all",
  skill: "all",
  referenceDate: "",
  dateFrom: "",
  dateTo: "",
};

export function useAiWowData(initialSection = "") {
  const [filters, setFiltersState] = useState(DEFAULT_FILTERS);
  const setFilters = useCallback((updater) => {
    setFiltersState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return {
        ...next,
        sourceSystem: normalizeSourceSystemValue(next?.sourceSystem),
      };
    });
  }, []);
  const [activeSection, setActiveSection] = useState(initialSection);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [callKpiData, setCallKpiData] = useState(null);
  const [emailKpiData, setEmailKpiData] = useState(null);
  const [qaKpiData, setQaKpiData] = useState(null);
  const [occupancyKpiData, setOccupancyKpiData] = useState(null);
  const [skillsList, setSkillsList] = useState([]);
  const requestIdRef = useRef(0);

  // Load skills list on mount
  useEffect(() => {
    let ignore = false;
    fetchAiCallSkills().then((res) => {
      if (!ignore && Array.isArray(res)) {
        setSkillsList(res);
      }
    });
    return () => {
      ignore = true;
    };
  }, []);

  // Build query params
  const buildParams = useCallback((f) => {
    const p = {
      sourceSystem: normalizeSourceSystemValue(f.sourceSystem),
      period: f.period || "weekly",
    };
    if (f.taskOrder && f.taskOrder !== "all") p.taskOrder = f.taskOrder;
    if (f.country && f.country !== "all") p.country = f.country;
    if (f.skill && f.skill !== "all") p.skill = f.skill;

    if (f.period === "custom") {
      if (f.dateFrom) p.dateFrom = f.dateFrom;
      if (f.dateTo) p.dateTo = f.dateTo;
    } else if (f.referenceDate) {
      p.referenceDate = f.referenceDate;
    }
    return p;
  }, []);

  const refreshData = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    const params = buildParams(filters);

    try {
      const promises = [];
      const section = activeSection.toLowerCase();

      // Fetch calls if all or calls
      if (!section || section === "calls") {
        promises.push(
          fetchAiCallKpis(params).then((res) => {
            if (currentRequestId !== requestIdRef.current) return;
            if (res.success) setCallKpiData(res.data);
            else {
              setCallKpiData(null);
              setError(res.error);
            }
          }),
        );
      }

      // Fetch emails if all or emails
      if (!section || section === "emails") {
        promises.push(
          fetchAiEmailKpis(params).then((res) => {
            if (currentRequestId !== requestIdRef.current) return;
            if (res.success) setEmailKpiData(res.data);
            else {
              setEmailKpiData(null);
              setError((prev) => prev || res.error);
            }
          }),
        );
      }

      // Fetch QA if all or qa
      if (!section || section === "qa") {
        promises.push(
          fetchAiQualityAuditKpis(params).then((res) => {
            if (currentRequestId !== requestIdRef.current) return;
            if (res.success) setQaKpiData(res.data);
            else {
              setQaKpiData(null);
              setError((prev) => prev || res.error);
            }
          }),
        );
      }

      // Fetch occupancy if all or occupancy
      if (!section || section === "occupancy") {
        promises.push(
          fetchAiOccupancyKpis(params).then((res) => {
            if (currentRequestId !== requestIdRef.current) return;
            if (res.success) setOccupancyKpiData(res.data);
            else {
              setOccupancyKpiData(null);
              setError((prev) => prev || res.error);
            }
          }),
        );
      }

      await Promise.all(promises);
    } catch (err) {
      if (currentRequestId === requestIdRef.current) {
        setError(err?.message || "Failed to load AI WoW report data");
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [activeSection, filters, buildParams]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Auto-sync backend-resolved referenceDate when empty so dashboard and Hermes align immediately
  useEffect(() => {
    if (filters.period === "custom" || filters.referenceDate) return;
    const resolvedRef =
      callKpiData?.filters?.referenceDate ||
      emailKpiData?.filters?.referenceDate ||
      qaKpiData?.filters?.referenceDate ||
      occupancyKpiData?.occupancy?.filters?.referenceDate ||
      occupancyKpiData?.merged?.filters?.referenceDate ||
      "";
    if (resolvedRef) {
      setFiltersState((prev) =>
        prev.referenceDate || prev.period === "custom"
          ? prev
          : { ...prev, referenceDate: resolvedRef },
      );
    }
  }, [filters.period, filters.referenceDate, callKpiData, emailKpiData, qaKpiData, occupancyKpiData]);

  // Dynamic filter options based on selection
  const taskOrderOptions = useMemo(
    () => getTaskOrderOptions(filters.sourceSystem),
    [filters.sourceSystem],
  );

  const countryOptions = useMemo(
    () => getCountryOptions(filters.sourceSystem, filters.taskOrder),
    [filters.sourceSystem, filters.taskOrder],
  );

  const skillOptions = useMemo(
    () => getSkillOptions(filters.sourceSystem, filters.taskOrder, filters.country),
    [filters.sourceSystem, filters.taskOrder, filters.country],
  );

  return {
    filters,
    setFilters,
    activeSection,
    setActiveSection,
    loading,
    error,
    callKpiData,
    emailKpiData,
    qaKpiData,
    occupancyKpiData,
    skillsList,
    taskOrderOptions,
    countryOptions,
    skillOptions,
    refreshData,
  };
}

export default useAiWowData;
