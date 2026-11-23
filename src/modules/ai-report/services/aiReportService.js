/**
 * AI Report Module Service (Phase 4 — US Visa Hermes AI Integration)
 *
 * Central service interface for US Visa AI Report operations.
 * Connects to isolated backend endpoints under /api/ai-report/* using the
 * authenticated Axios client.
 */

import api from "../../../lib/axios/api-template.js";

export const AI_REPORT_VERSION = "2.0.0";
export const HERMES_INTEGRATION_STATUS = {
  READY: "ready",
  STANDBY: "standby",
  CONNECTED: "connected",
};

export const AI_BACKEND_CONTRACT = Object.freeze({
  BASE_URL: "/api/ai-report",
  ENDPOINTS: {
    SNAPSHOTS_CAPTURE: "/api/ai-report/snapshots/capture",
    SNAPSHOTS: "/api/ai-report/snapshots",
    SNAPSHOTS_HISTORY: "/api/ai-report/snapshots/history",
    INSIGHTS: "/api/ai-report/insights",
    INSIGHTS_GENERATE: "/api/ai-report/insights/generate",
    INSIGHTS_HISTORY: "/api/ai-report/insights/history",
    JOBS: "/api/ai-report/jobs",
    POLICY_EVALUATION: "/api/ai-report/policies/evaluate",
    POLICY_RULES: "/api/ai-report/policies/rules",
  },
});

function buildCleanParams(params = {}) {
  const clean = {};
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      const joined = value.map((v) => String(v || "").trim()).filter(Boolean).join(",");
      if (joined) clean[key] = joined;
      continue;
    }
    const trimmed = typeof value === "string" ? value.trim() : value;
    if (trimmed === "") continue;
    clean[key] = trimmed;
  }
  return clean;
}

export async function captureUsVisaSnapshot(data = {}) {
  const res = await api.post(AI_BACKEND_CONTRACT.ENDPOINTS.SNAPSHOTS_CAPTURE, buildCleanParams(data));
  return res.data;
}

export async function fetchUsVisaSnapshot(params = {}) {
  const res = await api.get(AI_BACKEND_CONTRACT.ENDPOINTS.SNAPSHOTS, {
    params: buildCleanParams(params),
  });
  return res.data;
}

export async function fetchUsVisaSnapshotById(id) {
  const res = await api.get(`${AI_BACKEND_CONTRACT.ENDPOINTS.SNAPSHOTS}/${encodeURIComponent(id)}`);
  return res.data;
}

export async function fetchUsVisaSnapshotHistory(params = {}) {
  const res = await api.get(AI_BACKEND_CONTRACT.ENDPOINTS.SNAPSHOTS_HISTORY, {
    params: buildCleanParams(params),
  });
  return res.data;
}

export async function fetchUsVisaInsights(params = {}) {
  const res = await api.get(AI_BACKEND_CONTRACT.ENDPOINTS.INSIGHTS, {
    params: buildCleanParams(params),
  });
  return res.data;
}

export async function triggerUsVisaInsightGeneration(data = {}) {
  const res = await api.post(AI_BACKEND_CONTRACT.ENDPOINTS.INSIGHTS_GENERATE, buildCleanParams(data));
  return res.data;
}

export async function fetchUsVisaInsightHistory(params = {}) {
  const res = await api.get(AI_BACKEND_CONTRACT.ENDPOINTS.INSIGHTS_HISTORY, {
    params: buildCleanParams(params),
  });
  return res.data;
}

export async function fetchUsVisaInsightById(id) {
  const res = await api.get(`${AI_BACKEND_CONTRACT.ENDPOINTS.INSIGHTS}/${encodeURIComponent(id)}`);
  return res.data;
}

export async function fetchUsVisaJobStatus(jobId) {
  const res = await api.get(`${AI_BACKEND_CONTRACT.ENDPOINTS.JOBS}/${encodeURIComponent(jobId)}`);
  return res.data;
}

export function getAiReportMetadata(reportId, category) {
  return {
    module: "ai-report",
    reportId,
    category,
    version: AI_REPORT_VERSION,
    timestamp: new Date().toISOString(),
    hermesReady: true,
  };
}
