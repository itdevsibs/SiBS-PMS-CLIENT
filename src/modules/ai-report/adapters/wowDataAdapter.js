/**
 * AI Report Adapter: WoW Report Data Access
 * 
 * Strict Isolation: Authorized Read-Only access to existing PMS WoW KPI APIs.
 * Does not mutate database records or alter KPI formulas.
 */

import {
  getCallKpis,
  getCallSkills,
  getEmailKpis,
  getQualityAuditKpis,
  getOccupancyKpis,
  getUtilizationKpis,
  getAbsenteeismKpis,
} from "@/lib/axios/kpis";

export {
  SOURCE_OPTIONS,
  PERIOD_OPTIONS,
  getTaskOrderOptions,
  getTaskOrderLabel,
  getSkillOptions,
  getSkillLabel,
  getCountryOptions,
  getCountryLabel,
} from "@/config/kpiFiltersConfig";

export function unwrapKpiPayload(res) {
  if (!res || typeof res !== "object") return null;

  // Step 1: Unwrap Axios response envelope ({ status, headers, config, data })
  const body =
    "data" in res && ("status" in res || "headers" in res || "config" in res)
      ? res.data
      : res;

  if (!body || typeof body !== "object") return null;

  // Step 2: Unwrap Express { success, data } envelope
  if ("success" in body && "data" in body) {
    if (body.success === false) return null;
    return body.data && typeof body.data === "object" ? body.data : null;
  }

  // Step 3: Single-wrapped { data: { summary/series/... } } without success flag
  if ("data" in body && !("summary" in body) && !("series" in body)) {
    return body.data && typeof body.data === "object" ? body.data : null;
  }

  return body;
}

export function mergeOccupancyMetrics(
  occupancyData = {},
  utilizationData = {},
  absenteeismData = {},
) {
  const occupancySeries = Array.isArray(occupancyData?.series)
    ? occupancyData.series
    : [];
  const utilizationSeries = Array.isArray(utilizationData?.series)
    ? utilizationData.series
    : [];
  const absenteeismSeries = Array.isArray(absenteeismData?.series)
    ? absenteeismData.series
    : [];

  const utilizationByKey = new Map(
    utilizationSeries.map((item) => [item?.key, item]),
  );
  const absenteeismByKey = new Map(
    absenteeismSeries.map((item) => [item?.key, item]),
  );
  const mergedKeys = new Set();

  const mergedSeries = occupancySeries.map((item) => {
    mergedKeys.add(item?.key);
    const absenteeismItem = absenteeismByKey.get(item?.key) || null;
    return {
      ...item,
      ...(utilizationByKey.get(item?.key) || {}),
      ...(absenteeismItem || {}),
      actualHeadcount: absenteeismItem?.actualHeadcount ?? null,
    };
  });

  for (const item of utilizationSeries) {
    if (!mergedKeys.has(item?.key)) {
      mergedKeys.add(item?.key);
      const absenteeismItem = absenteeismByKey.get(item?.key) || null;
      mergedSeries.push({
        ...item,
        ...(absenteeismItem || {}),
        actualHeadcount: absenteeismItem?.actualHeadcount ?? null,
      });
    }
  }

  for (const item of absenteeismSeries) {
    if (!mergedKeys.has(item?.key)) {
      mergedKeys.add(item?.key);
      mergedSeries.push(item);
    }
  }

  return {
    ...(occupancyData || {}),
    summary: {
      ...(occupancyData?.summary || {}),
      ...(utilizationData?.summary || {}),
      ...(absenteeismData?.summary || {}),
      // Headcount is an HR/attendance metric, never an Occupancy activity count.
      actualHeadcount: absenteeismData?.summary?.actualHeadcount ?? null,
    },
    series: mergedSeries,
    utilization: utilizationData?.utilization || occupancyData?.utilization || null,
    absenteeism: absenteeismData?.absenteeism || occupancyData?.absenteeism || null,
  };
}

/**
 * Fetch Call KPIs in read-only mode for AI Report analysis.
 */
export async function fetchAiCallKpis(params) {
  try {
    const res = await getCallKpis(params);
    const data = unwrapKpiPayload(res);
    if (!data) {
      return { success: false, error: "Malformed call KPI response payload", data: null };
    }
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err?.response?.data?.message || err?.message || "Failed to load call KPIs",
      data: null,
    };
  }
}

/**
 * Fetch Email KPIs in read-only mode for AI Report analysis.
 */
export async function fetchAiEmailKpis(params) {
  try {
    const res = await getEmailKpis(params);
    const data = unwrapKpiPayload(res);
    if (!data) {
      return { success: false, error: "Malformed email KPI response payload", data: null };
    }
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err?.response?.data?.message || err?.message || "Failed to load email KPIs",
      data: null,
    };
  }
}

/**
 * Fetch Quality Audit KPIs in read-only mode for AI Report analysis.
 */
export async function fetchAiQualityAuditKpis(params) {
  try {
    const res = await getQualityAuditKpis(params);
    const data = unwrapKpiPayload(res);
    if (!data) {
      return { success: false, error: "Malformed QA KPI response payload", data: null };
    }
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err?.response?.data?.message || err?.message || "Failed to load QA KPIs",
      data: null,
    };
  }
}

/**
 * Fetch Occupancy & HC KPIs in read-only mode for AI Report analysis.
 */
export async function fetchAiOccupancyKpis(params) {
  try {
    const [occupancyRes, utilizationRes, absenteeismRes] = await Promise.all([
      getOccupancyKpis(params).catch(() => null),
      getUtilizationKpis(params).catch(() => null),
      getAbsenteeismKpis(params).catch(() => null),
    ]);

    const occupancy = unwrapKpiPayload(occupancyRes);
    const utilization = unwrapKpiPayload(utilizationRes);
    const absenteeism = unwrapKpiPayload(absenteeismRes);

    if (!occupancy && !utilization && !absenteeism) {
      return {
        success: false,
        error: "Failed to load occupancy, utilization, and absenteeism KPIs",
        data: null,
      };
    }

    return {
      success: true,
      data: {
        occupancy,
        utilization,
        absenteeism,
        merged: mergeOccupancyMetrics(occupancy || {}, utilization || {}, absenteeism || {}),
      },
    };
  } catch (err) {
    return {
      success: false,
      error: err?.response?.data?.message || err?.message || "Failed to load occupancy KPIs",
      data: null,
    };
  }
}

/**
 * Fetch available Call Skills list for filters.
 */
export async function fetchAiCallSkills(params = { onlySkillStatistics: true }) {
  try {
    const res = await getCallSkills(params);
    return Array.isArray(res) ? res : [];
  } catch (err) {
    console.error("Failed to fetch AI call skills list:", err);
    return [];
  }
}
