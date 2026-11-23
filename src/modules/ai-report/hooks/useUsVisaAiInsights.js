import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import * as defaultApi from "../services/aiReportService";

const TERMINAL_JOB_STATUSES = new Set(["COMPLETED", "FAILED", "BLOCKED", "CANCELLED"]);
const ACTIVE_JOB_STATUSES = new Set(["QUEUED", "RUNNING", "RETRY_PENDING"]);
const DEFAULT_FAST_POLL_MS = 3500;
const DEFAULT_SLOW_POLL_MS = 12000;
const DEFAULT_MAX_FAST_ATTEMPTS = 60;
const MAX_BACKOFF_POLL_MS = 30000;

export function computeNextPollDelayMs({
  attempt = 0,
  maxFastAttempts = DEFAULT_MAX_FAST_ATTEMPTS,
  fastIntervalMs = DEFAULT_FAST_POLL_MS,
  slowIntervalMs = DEFAULT_SLOW_POLL_MS,
  consecutiveNetworkErrors = 0,
  resumeFast = false,
} = {}) {
  if (consecutiveNetworkErrors > 0) {
    const exp = Math.min(consecutiveNetworkErrors - 1, 4);
    return Math.min(MAX_BACKOFF_POLL_MS, Math.max(fastIntervalMs, fastIntervalMs * Math.pow(2, exp)));
  }
  if (resumeFast || attempt < maxFastAttempts) {
    return fastIntervalMs;
  }
  return slowIntervalMs;
}

export function formatJobStatusMessage(status, jobId = null) {
  const idLabel = jobId ? ` (Job #${jobId})` : "";
  switch (String(status || "").toUpperCase()) {
    case "TRIGGERING":
      return "Submitting Hermes AI insight request...";
    case "QUEUED":
      return `AI insight queued${idLabel}`;
    case "RUNNING":
      return `Generating updated AI insight in the background…${idLabel}`;
    case "RETRY_PENDING":
      return `Generation retry pending${idLabel}`;
    default:
      return `Processing AI insight${idLabel}...`;
  }
}

const ALL_US_VISA_SOURCES = ["FUSECOM", "FUSENET", "HERODASH"];

export function normalizeUsVisaSourceSystem(rawInput) {
  const tokens = (Array.isArray(rawInput) ? rawInput : String(rawInput || "").split(","))
    .map((v) => String(v || "").trim().toUpperCase())
    .filter(Boolean);

  const unique = [...new Set(tokens)];
  if (
    unique.length === 0 ||
    unique.includes("ALL") ||
    unique.includes("US-VISA") ||
    unique.includes("US_VISA")
  ) {
    return { sourceSystem: "ALL", isPartialMultiSource: false };
  }

  if (
    unique.length === ALL_US_VISA_SOURCES.length &&
    ALL_US_VISA_SOURCES.every((src) => unique.includes(src))
  ) {
    return { sourceSystem: "ALL", isPartialMultiSource: false };
  }

  if (unique.length === 1) {
    return { sourceSystem: unique[0], isPartialMultiSource: false };
  }

  // Partial multi-source (e.g. 2 of 3): never silently expand to ALL
  return { sourceSystem: unique.join(","), isPartialMultiSource: true };
}

function normalizeFilterPayload(filters = {}) {
  const period = String(filters?.period || "weekly").trim().toLowerCase();
  const { sourceSystem, isPartialMultiSource } = normalizeUsVisaSourceSystem(filters?.sourceSystem);

  const normalizeMultiOrSingle = (val, fallback = "all") => {
    if (Array.isArray(val)) {
      const cleaned = val.map((v) => String(v || "").trim()).filter(Boolean);
      return cleaned.length > 0 ? cleaned.join(",") : fallback;
    }
    const s = String(val || "").trim();
    return s || fallback;
  };

  return {
    period,
    sourceSystem,
    ...(isPartialMultiSource ? { _isPartialMultiSource: true } : {}),
    taskOrder: normalizeMultiOrSingle(filters?.taskOrder, "all"),
    country: normalizeMultiOrSingle(filters?.country, "all"),
    skill: normalizeMultiOrSingle(filters?.skill, "all"),
    ...(filters?.dateFrom ? { dateFrom: filters.dateFrom } : {}),
    ...(filters?.dateTo ? { dateTo: filters.dateTo } : {}),
    ...(filters?.referenceDate ? { referenceDate: filters.referenceDate } : {}),
  };
}

function extractApiError(err, fallback) {
  const status = err?.response?.status || null;
  const code = err?.response?.data?.code || null;
  const message =
    err?.response?.data?.message ||
    (err?.code === "ECONNABORTED" ? "Request timed out while contacting the server." : null) ||
    err?.message ||
    fallback;
  return { status, code, message };
}

/**
 * React hook managing read-only snapshot & Contract v3 insight retrieval,
 * explicit Generate/Regenerate orchestration, and bounded job polling for US Visa.
 */
export function useUsVisaAiInsights({
  reportType,
  filters = {},
  enabled = true,
  supported = true,
  api = defaultApi,
  pollIntervalMs = DEFAULT_FAST_POLL_MS,
  slowPollIntervalMs = DEFAULT_SLOW_POLL_MS,
  maxPollAttempts = DEFAULT_MAX_FAST_ATTEMPTS,
} = {}) {
  const [snapshot, setSnapshot] = useState(null);
  const [hasPublishedSnapshot, setHasPublishedSnapshot] = useState(false);
  const [insightData, setInsightData] = useState({
    hasInsight: false,
    insight: null,
    latestAttempt: null,
    activeJob: null,
    canGenerateInsights: false,
    unavailableCode: null,
    unavailableReason: null,
  });
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [jobState, setJobState] = useState(null);
  const [error, setError] = useState(null);

  const requestIdRef = useRef(0);
  const pollAbortRef = useRef(false);
  const pollSessionRef = useRef(0);
  const activePollJobIdRef = useRef(null);
  const pollWakeupRef = useRef(null);
  const resumeFastPollRef = useRef(false);

  const serializedFilters = JSON.stringify(normalizeFilterPayload(filters));
  const cleanFilters = useMemo(() => JSON.parse(serializedFilters), [serializedFilters]);

  const sleepWithWakeup = useCallback((ms) => {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (pollWakeupRef.current === wake) pollWakeupRef.current = null;
        resolve();
      }, ms);
      const wake = () => {
        clearTimeout(timer);
        if (pollWakeupRef.current === wake) pollWakeupRef.current = null;
        resolve();
      };
      pollWakeupRef.current = wake;
    });
  }, []);

  const pollJobUntilTerminal = useCallback(
    async (jobId, reqId, phaseLabel) => {
      const sessionId = ++pollSessionRef.current;
      activePollJobIdRef.current = jobId;
      let consecutiveNetworkErrors = 0;

      try {
        for (let attempt = 0; ; attempt++) {
          if (
            pollAbortRef.current ||
            reqId !== requestIdRef.current ||
            sessionId !== pollSessionRef.current
          ) {
            return { aborted: true };
          }

          const delayMs = computeNextPollDelayMs({
            attempt,
            maxFastAttempts: maxPollAttempts,
            fastIntervalMs: pollIntervalMs,
            slowIntervalMs: slowPollIntervalMs,
            consecutiveNetworkErrors,
            resumeFast: resumeFastPollRef.current,
          });
          resumeFastPollRef.current = false;

          await sleepWithWakeup(delayMs);

          if (
            pollAbortRef.current ||
            reqId !== requestIdRef.current ||
            sessionId !== pollSessionRef.current
          ) {
            return { aborted: true };
          }

          let jobRes;
          try {
            jobRes = await api.fetchUsVisaJobStatus(jobId);
            consecutiveNetworkErrors = 0;
          } catch (pollErr) {
            if (
              pollAbortRef.current ||
              reqId !== requestIdRef.current ||
              sessionId !== pollSessionRef.current
            ) {
              return { aborted: true };
            }
            const status = pollErr?.response?.status;
            if (status === 401 || status === 403 || status === 404) {
              return {
                failed: true,
                message:
                  pollErr?.response?.data?.message ||
                  `Unable to check background job #${jobId} (${status}).`,
              };
            }
            consecutiveNetworkErrors += 1;
            setJobState((prev) => ({
              phase: phaseLabel,
              jobId,
              status: prev?.status || "RUNNING",
              message: `Connection interrupted while checking Job #${jobId} — retrying automatically...`,
            }));
            continue;
          }

          const job = jobRes?.job;
          if (!job) {
            consecutiveNetworkErrors += 1;
            continue;
          }

          if (TERMINAL_JOB_STATUSES.has(job.status)) {
            return { aborted: false, job };
          }

          setError(null);
          const isExtendedWait = attempt >= maxPollAttempts;
          setJobState({
            phase: phaseLabel,
            jobId: job.id,
            status: job.status,
            message:
              phaseLabel === "Insight generation"
                ? `${formatJobStatusMessage(job.status, job.id)}${isExtendedWait ? " (extended background check)" : ""}`
                : `${phaseLabel} job #${job.id} is ${String(job.status || "").toLowerCase().replace(/_/g, " ")}...`,
          });
        }
      } finally {
        if (sessionId === pollSessionRef.current) {
          activePollJobIdRef.current = null;
        }
      }
    },
    [api, maxPollAttempts, pollIntervalMs, sleepWithWakeup, slowPollIntervalMs]
  );

  const finalizeInsightJobPoll = useCallback(
    async (jobId, targetSnapshotId, reqId) => {
      const insPoll = await pollJobUntilTerminal(jobId, reqId, "Insight generation");
      if (insPoll.aborted || reqId !== requestIdRef.current) return null;

      if (insPoll.interrupted || insPoll.timedOut) {
        // Keep any existing validated insight visible; do not mark backend job FAILED
        setJobState({
          phase: "Insight generation",
          jobId,
          status: "TRACKING_PAUSED",
          message: insPoll.message,
        });
        return null;
      }

      if (insPoll.failed) {
        setError({ code: "INSIGHT_JOB_POLL_ERROR", message: insPoll.message });
        setJobState(null);
        return null;
      }

      if (
        insPoll.job.status === "FAILED" ||
        insPoll.job.status === "BLOCKED" ||
        insPoll.job.status === "CANCELLED"
      ) {
        const msg =
          insPoll.job.errorDetails || `Insight generation ${insPoll.job.status.toLowerCase()}.`;
        setError({ code: insPoll.job.errorCode || insPoll.job.status, message: msg });
        setJobState(null);
        try {
          const afterFailRes = await api.fetchUsVisaInsights({
            reportType,
            snapshotId: targetSnapshotId,
            ...cleanFilters,
          });
          if (reqId === requestIdRef.current && afterFailRes) {
            setInsightData((prev) => ({
              ...prev,
              hasInsight: Boolean((afterFailRes.hasInsight && afterFailRes.insight) || prev.insight),
              insight: afterFailRes.insight || prev.insight || null,
              latestAttempt: afterFailRes.latestAttempt || prev.latestAttempt || null,
              activeJob: afterFailRes.activeJob || null,
              canGenerateInsights: afterFailRes.canGenerateInsights !== false,
            }));
          }
        } catch {
          // Best-effort refresh after job failure; retain existing job error message.
        }
        return insPoll.job;
      }

      // Job is COMPLETED — fetch authoritative persisted insight and verify VALIDATED status
      const updatedInsRes = await api.fetchUsVisaInsights({
        reportType,
        snapshotId: targetSnapshotId,
        ...cleanFilters,
      });
      if (reqId !== requestIdRef.current) return null;
      if (updatedInsRes?.snapshotId && Number(updatedInsRes.snapshotId) !== Number(targetSnapshotId)) {
        return null;
      }

      const candidateInsight = updatedInsRes?.insight || null;
      const isValidatedCandidate =
        Boolean(updatedInsRes?.hasInsight && candidateInsight) &&
        (!candidateInsight.generationStatus || candidateInsight.generationStatus === "COMPLETED") &&
        (!candidateInsight.validationStatus || candidateInsight.validationStatus === "VALIDATED");

      setInsightData((prev) => ({
        hasInsight: isValidatedCandidate ? true : Boolean(prev.hasInsight && prev.insight),
        insight: isValidatedCandidate ? candidateInsight : prev.insight || null,
        latestAttempt: updatedInsRes?.latestAttempt || null,
        activeJob: updatedInsRes?.activeJob || null,
        canGenerateInsights: updatedInsRes?.canGenerateInsights !== false,
        unavailableCode: updatedInsRes?.unavailableCode || null,
        unavailableReason: updatedInsRes?.unavailableReason || null,
      }));
      setError(null);
      setJobState(null);
      return isValidatedCandidate ? candidateInsight : updatedInsRes?.latestAttempt || null;
    },
    [api, cleanFilters, pollJobUntilTerminal, reportType]
  );

  const loadSnapshotAndInsights = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    pollAbortRef.current = true;
    pollSessionRef.current += 1;
    activePollJobIdRef.current = null;
    pollWakeupRef.current?.();
    setGenerating(false);
    setJobState(null);
    setError(null);

    if (!supported) {
      setSnapshot(null);
      setHasPublishedSnapshot(false);
      setInsightData({
        hasInsight: false,
        insight: null,
        latestAttempt: null,
        activeJob: null,
        canGenerateInsights: false,
        unavailableCode: "UNSUPPORTED_REPORT_TYPE",
        unavailableReason: "Hermes AI insights are not yet enabled for this report type.",
      });
      setLoading(false);
      return;
    }

    if (!enabled || !reportType) {
      setLoading(false);
      return;
    }

    if (cleanFilters._isPartialMultiSource) {
      setSnapshot(null);
      setHasPublishedSnapshot(false);
      setInsightData({
        hasInsight: false,
        insight: null,
        latestAttempt: null,
        activeJob: null,
        canGenerateInsights: false,
        unavailableCode: "UNSUPPORTED_PARTIAL_MULTI_SOURCE",
        unavailableReason:
          "Partial multi-source selection is not supported for Hermes AI snapshots. Select a single source or all sources.",
      });
      setLoading(false);
      return;
    }

    // Clear previous insight display state on filter change
    setSnapshot(null);
    setHasPublishedSnapshot(false);
    setInsightData({
      hasInsight: false,
      insight: null,
      latestAttempt: null,
      activeJob: null,
      canGenerateInsights: false,
      unavailableCode: null,
      unavailableReason: null,
    });
    setLoading(true);

    try {
      const snapRes = await api.fetchUsVisaSnapshot({
        reportType,
        ...cleanFilters,
      });
      if (reqId !== requestIdRef.current) return;

      const hasSnap = Boolean(snapRes?.hasPublishedSnapshot && snapRes?.snapshot);
      setHasPublishedSnapshot(hasSnap);
      setSnapshot(hasSnap ? snapRes.snapshot : null);

      if (!hasSnap) {
        setInsightData({
          hasInsight: false,
          insight: null,
          latestAttempt: null,
          activeJob: null,
          canGenerateInsights: true,
          unavailableCode: "NO_PUBLISHED_SNAPSHOT",
          unavailableReason: "No published authoritative snapshot exists for these filters yet.",
        });
        return;
      }

      const insRes = await api.fetchUsVisaInsights({
        reportType,
        snapshotId: snapRes.snapshot.id,
        ...cleanFilters,
      });
      if (reqId !== requestIdRef.current) return;

      // Guard against cross-snapshot mismatch
      if (insRes?.snapshotId && Number(insRes.snapshotId) !== Number(snapRes.snapshot.id)) {
        return;
      }

      setInsightData({
        hasInsight: Boolean(insRes?.hasInsight && insRes?.insight),
        insight: insRes?.insight || null,
        latestAttempt: insRes?.latestAttempt || null,
        activeJob: insRes?.activeJob || null,
        canGenerateInsights: insRes?.canGenerateInsights !== false,
        unavailableCode: insRes?.unavailableCode || null,
        unavailableReason: insRes?.unavailableReason || null,
      });

      if (insRes?.activeJob && ACTIVE_JOB_STATUSES.has(insRes.activeJob.status)) {
        const activeJobId = insRes.activeJob.id;
        pollAbortRef.current = false;
        setError(null);
        setGenerating(true);
        setJobState({
          phase: "Insight generation",
          jobId: activeJobId,
          status: insRes.activeJob.status,
          message: formatJobStatusMessage(insRes.activeJob.status, activeJobId),
        });
        Promise.resolve()
          .then(() => finalizeInsightJobPoll(activeJobId, snapRes.snapshot.id, reqId))
          .catch((pollErr) => {
            if (reqId !== requestIdRef.current) return;
            setError(extractApiError(pollErr, "Failed to synchronize active AI insight job."));
            setJobState(null);
          })
          .finally(() => {
            if (reqId === requestIdRef.current) {
              setGenerating(false);
            }
          });
      }
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      const parsedErr = extractApiError(err, "Failed to load US Visa AI snapshot and insights.");
      if (parsedErr.status === 403) {
        setInsightData({
          hasInsight: false,
          insight: null,
          latestAttempt: null,
          activeJob: null,
          canGenerateInsights: false,
          unavailableCode: parsedErr.code || "FORBIDDEN_INSIGHT_SCOPE",
          unavailableReason: parsedErr.message,
        });
        setError(null);
      } else {
        setError(parsedErr);
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [api, cleanFilters, enabled, finalizeInsightJobPoll, supported, reportType]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadSnapshotAndInsights();
    });

    const handleVisibilityChange = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible" &&
        activePollJobIdRef.current !== null
      ) {
        resumeFastPollRef.current = true;
        pollWakeupRef.current?.();
      }
    };
    const handleOnline = () => {
      if (activePollJobIdRef.current !== null) {
        resumeFastPollRef.current = true;
        pollWakeupRef.current?.();
      }
    };
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("online", handleOnline);
    }

    return () => {
      active = false;
      pollAbortRef.current = true;
      pollSessionRef.current += 1;
      activePollJobIdRef.current = null;
      pollWakeupRef.current?.();
      if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("online", handleOnline);
      }
    };
  }, [loadSnapshotAndInsights]);

  const generateInsights = useCallback(
    async ({ force = false } = {}) => {
      if (!supported || !enabled || !reportType || generating || activePollJobIdRef.current) {
        return null;
      }

      const reqId = requestIdRef.current;
      pollAbortRef.current = false;
      setGenerating(true);
      setError(null);

      try {
        let targetSnapshotId = snapshot?.id || null;

        // Step 1: Capture authoritative snapshot first if none exists
        if (!targetSnapshotId) {
          setJobState({
            phase: "Snapshot capture",
            status: "TRIGGERING",
            message: "Capturing authoritative US Visa KPI snapshot...",
          });

          const capRes = await api.captureUsVisaSnapshot({
            reportType,
            ...cleanFilters,
          });
          if (reqId !== requestIdRef.current) return null;

          if (capRes?.jobId) {
            setJobState({
              phase: "Snapshot capture",
              jobId: capRes.jobId,
              status: capRes.status || "QUEUED",
              message: `Snapshot capture job #${capRes.jobId} queued...`,
            });

            const capPoll = await pollJobUntilTerminal(capRes.jobId, reqId, "Snapshot capture");
            if (capPoll.aborted) return null;
            if (capPoll.timedOut || capPoll.failed) {
              setError({ code: "SNAPSHOT_POLL_TIMEOUT", message: capPoll.message });
              setJobState(null);
              return null;
            }
            if (capPoll.job.status === "FAILED" || capPoll.job.status === "BLOCKED") {
              const msg = capPoll.job.errorDetails || `Snapshot capture ${capPoll.job.status.toLowerCase()}.`;
              setError({ code: capPoll.job.errorCode || capPoll.job.status, message: msg });
              setJobState({
                phase: "Snapshot capture",
                jobId: capPoll.job.id,
                status: capPoll.job.status,
                message: msg,
              });
              return null;
            }
          }

          const freshSnapRes = await api.fetchUsVisaSnapshot({
            reportType,
            ...cleanFilters,
          });
          if (reqId !== requestIdRef.current) return null;
          if (!freshSnapRes?.hasPublishedSnapshot || !freshSnapRes?.snapshot?.id) {
            setError({
              code: "NO_PUBLISHED_SNAPSHOT",
              message: "Snapshot capture completed, but no published snapshot was found.",
            });
            setJobState(null);
            return null;
          }
          targetSnapshotId = freshSnapRes.snapshot.id;
          setHasPublishedSnapshot(true);
          setSnapshot(freshSnapRes.snapshot);
        }

        // Step 2: Enqueue or reuse Hermes Contract v3 insight generation
        setJobState({
          phase: "Insight generation",
          status: "TRIGGERING",
          message: "Submitting Hermes AI insight request for verified snapshot...",
        });

        const genRes = await api.triggerUsVisaInsightGeneration({
          reportType,
          snapshotId: targetSnapshotId,
          ...cleanFilters,
          force,
        });
        if (reqId !== requestIdRef.current) return null;

        if (genRes?.status === "CACHED" && genRes?.insight) {
          setInsightData((prev) => ({
            ...prev,
            hasInsight: true,
            insight: genRes.insight,
            latestAttempt: null,
            activeJob: null,
          }));
          setJobState(null);
          return genRes.insight;
        }

        const jobId = genRes?.jobId;
        if (!jobId) {
          await loadSnapshotAndInsights();
          return genRes;
        }

        setJobState({
          phase: "Insight generation",
          jobId,
          status: genRes.status || "QUEUED",
          message: formatJobStatusMessage(genRes.status || "QUEUED", jobId),
        });

        return await finalizeInsightJobPoll(jobId, targetSnapshotId, reqId);
      } catch (err) {
        if (reqId !== requestIdRef.current) return null;
        const parsedErr = extractApiError(err, "Failed to generate Hermes AI insight.");
        setError(parsedErr);
        setJobState(null);
        return null;
      } finally {
        if (reqId === requestIdRef.current) {
          setGenerating(false);
        }
      }
    },
    [
      api,
      cleanFilters,
      enabled,
      finalizeInsightJobPoll,
      generating,
      loadSnapshotAndInsights,
      pollJobUntilTerminal,
      reportType,
      snapshot,
      supported,
    ]
  );

  return {
    snapshot,
    hasPublishedSnapshot,
    insightData,
    loading,
    generating,
    jobState,
    error,
    reload: loadSnapshotAndInsights,
    generateInsights,
  };
}

export default useUsVisaAiInsights;
