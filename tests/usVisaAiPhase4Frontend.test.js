import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import test from "node:test";

const root = process.cwd();

async function read(relativePath) {
  return fs.readFile(path.join(root, relativePath), "utf8");
}

test("Phase 4 aiReportService.js defines exact /api/ai-report endpoints", async () => {
  const src = await read("src/modules/ai-report/services/aiReportService.js");
  for (const endpoint of [
    "/api/ai-report/snapshots/capture",
    "/api/ai-report/snapshots",
    "/api/ai-report/insights",
    "/api/ai-report/insights/generate",
    "/api/ai-report/insights/history",
    "/api/ai-report/jobs",
  ]) {
    assert.ok(src.includes(endpoint), `Missing endpoint ${endpoint}`);
  }
  for (const fn of [
    "captureUsVisaSnapshot",
    "fetchUsVisaSnapshot",
    "fetchUsVisaSnapshotById",
    "fetchUsVisaInsights",
    "triggerUsVisaInsightGeneration",
    "fetchUsVisaInsightHistory",
    "fetchUsVisaInsightById",
    "fetchUsVisaJobStatus",
  ]) {
    assert.ok(src.includes(`export async function ${fn}`), `Missing export ${fn}`);
  }
});

test("Phase 4 useUsVisaAiInsights.js enforces read-only GETs, snapshot-before-insight, polling & filter cancellation", async () => {
  const src = await read("src/modules/ai-report/hooks/useUsVisaAiInsights.js");
  assert.ok(src.includes("requestIdRef"), "Must guard against stale responses across filter changes");
  assert.ok(src.includes("pollAbortRef"), "Must abort polling on unmount or filter change");
  assert.ok(src.includes("TERMINAL_JOB_STATUSES"), "Must stop polling on terminal job statuses");
  assert.ok(src.includes("captureUsVisaSnapshot"), "Must capture snapshot before insight generation when missing");
  assert.ok(src.includes("triggerUsVisaInsightGeneration"), "Must trigger insight generation explicitly");
  assert.ok(src.includes("fetchUsVisaJobStatus"), "Must poll /api/ai-report/jobs/:jobId");
  assert.ok(src.includes("UNSUPPORTED_REPORT_TYPE"), "Must handle unsupported report types cleanly");
  assert.ok(src.includes("DEFAULT_FAST_POLL_MS = 3500"), "Must poll every 3.5 seconds in initial window");
  assert.ok(src.includes("DEFAULT_SLOW_POLL_MS = 12000"), "Must transition to 12s slow polling after 210s window");
  assert.ok(src.includes("DEFAULT_MAX_FAST_ATTEMPTS = 60"), "Must use 60 fast attempts (210s) before slow polling");
  assert.ok(src.includes("computeNextPollDelayMs"), "Must compute fast/slow/backoff poll delays safely");
  assert.ok(src.includes("finalizeInsightJobPoll"), "Must share terminal job finalization & validated insight check");
  assert.ok(src.includes("formatJobStatusMessage"), "Must format QUEUED, RUNNING, and RETRY_PENDING statuses");
  assert.ok(src.includes("RETRY_PENDING"), "Must continue polling during RETRY_PENDING");
  assert.ok(src.includes("MAX_BACKOFF_POLL_MS"), "Must back off on transient network errors without marking FAILED");
  assert.ok(src.includes("visibilitychange"), "Must resume synchronization when browser tab becomes visible");
  assert.ok(src.includes("online"), "Must resume synchronization when browser regains connectivity");
  assert.ok(src.includes("resumeFastPollRef"), "Must resume normal polling speed when tab becomes active");
  assert.ok(src.includes("pollSessionRef"), "Must guard against overlapping or stale polling loops");
});

test("Phase 4 AiInsightCard.jsx renders Contract v3 findings, resolved_evidence, and Generate/Regenerate controls", async () => {
  const src = await read("src/modules/ai-report/components/common/AiInsightCard.jsx");
  const utilsSrc = await read("src/modules/ai-report/utils/aiInsightCardUtils.js");
  assert.ok(src.includes("Generate AI Insight"));
  assert.ok(src.includes("Regenerate AI Insight"));
  assert.ok(src.includes("resolved_evidence"));
  assert.ok(src.includes("Executive Summary"));
  assert.ok(src.includes("policy_rule_codes"));
  assert.ok(src.includes("dataQualityWarnings"));
  assert.ok(src.includes("overallLimitations"));
  assert.ok(src.includes("HERMES_DISABLED"));
  assert.ok(src.includes("REJECTED"));
  assert.ok(src.includes("formatReportingWindowRange"));
  assert.ok(src.includes("Reporting Window:"));
  assert.ok(src.includes("Reference Date:"));
  assert.ok(src.includes("Verified boundaries unavailable"));
  assert.ok(src.includes("Attainment: Not Evaluated"));
  assert.ok(utilsSrc.includes("export function deduplicateInsightNotices"));
  assert.ok(src.includes("deduplicatedNotices.dataQualityWarnings"));
  assert.ok(src.includes("deduplicatedNotices.overallLimitations"));
  assert.ok(utilsSrc.includes("export function condenseToSentences"));
  assert.ok(src.includes("View Full Analysis"));
  assert.ok(src.includes("Hide Full Analysis"));
  assert.ok(src.includes("Limitations &amp; Data Quality"));
  assert.ok(utilsSrc.includes("export function extractVerifiedCallsVolumeMetrics"));
  assert.ok(src.includes("Verified Calls Volume"));
  assert.ok(src.includes("Verified operational volumes · No approved targets"));
  assert.ok(src.includes("Verified call-volume metrics are unavailable for this snapshot."));
  assert.ok(src.includes("!isBusy && error"), "Must not show false AI Insight Unavailable error while job is processing");
  assert.ok(src.includes("Previous Validated Insight Preserved"), "Must preserve and label active insight if latest regeneration is rejected");
});

test("Phase 4 Supported pages wire exact Phase 2 reportTypes & unsupported pages pass supported={false}", async () => {
  const wow = await read("src/modules/ai-report/pages/wow/AIWowReportPage.jsx");
  for (const rt of [
    "US_VISA_WOW_EXECUTIVE",
    "US_VISA_WOW_CALLS",
    "US_VISA_WOW_EMAILS",
    "US_VISA_WOW_QA",
    "US_VISA_WOW_OCCUPANCY_HC",
  ]) {
    assert.ok(wow.includes(rt), `AIWowReportPage missing reportType ${rt}`);
  }
  assert.ok(wow.includes("useUsVisaAiInsights"), "AIWowReportPage must use useUsVisaAiInsights");

  const chat = await read("src/modules/ai-report/pages/operations/AIChatReportsPage.jsx");
  assert.ok(chat.includes("US_VISA_OPS_CHAT"), "AIChatReportsPage missing US_VISA_OPS_CHAT");
  assert.ok(chat.includes("useUsVisaAiInsights"), "AIChatReportsPage must use useUsVisaAiInsights");
  assert.equal(/period:\s*["']daily["']/.test(chat), false, "AIChatReportsPage must not submit unsupported period: daily");
  assert.ok(chat.includes('period: "custom"'), "AIChatReportsPage must use period: custom for single-day date filter");

  for (const p of [
    "src/modules/ai-report/pages/operations/AICallsReportPage.jsx",
    "src/modules/ai-report/pages/operations/AIAttendancePage.jsx",
    "src/modules/ai-report/pages/operations/AIOccupancyPage.jsx",
  ]) {
    const content = await read(p);
    assert.ok(content.includes("supported={false}"), `${p} must mark AiInsightCard supported={false}`);
  }

  const ledger = await read("src/modules/ai-report/pages/workforce/AIEmployeeLedgerPage.jsx");
  assert.ok(ledger.includes('reportType: "US_VISA_WFM_LEDGER"'), "AIEmployeeLedgerPage must wire US_VISA_WFM_LEDGER");
  assert.ok(ledger.includes("useUsVisaAiInsights"), "AIEmployeeLedgerPage must use useUsVisaAiInsights");
  assert.ok(ledger.includes("supported={isUsVisaAccount}"), "AIEmployeeLedgerPage must gate AI support to US Visa account");

  const staffing = await read("src/modules/ai-report/pages/workforce/AIStaffingRequirementsPage.jsx");
  assert.ok(staffing.includes('reportType: "US_VISA_WFM_STAFFING"'), "AIStaffingRequirementsPage must wire US_VISA_WFM_STAFFING");
  assert.ok(staffing.includes("useUsVisaAiInsights"), "AIStaffingRequirementsPage must use useUsVisaAiInsights");
  assert.ok(staffing.includes("supported={isSingleTaskOrder}"), "AIStaffingRequirementsPage must gate AI support to single Task Order");
});

test("Phase 5 useAiWowData.js uses canonical US_VISA sourceSystem and normalizes legacy us-visa", async () => {
  const src = await read("src/modules/ai-report/hooks/useAiWowData.js");
  assert.ok(src.includes('sourceSystem: "US_VISA"'), 'DEFAULT_FILTERS.sourceSystem must be "US_VISA"');
  assert.ok(src.includes("normalizeSourceSystemValue"), "Must export normalizeSourceSystemValue");
  assert.equal(/sourceSystem:\s*["']us-visa["']/.test(src), false, 'Must not default sourceSystem to "us-visa"');
});

test("Phase 5 Continuous Job Polling: >210s slow polling, transient backoff, and tab-resume fast polling", async () => {
  const src = await read("src/modules/ai-report/hooks/useUsVisaAiInsights.js");
  assert.equal(src.includes("timedOut: true"), false, "Must not permanently stop polling on initial 210s timeout");
  assert.equal(src.includes("interrupted: true"), false, "Must not permanently abandon polling on transient network errors");
  assert.ok(src.includes("extended background check"), "Must indicate extended background check after 210s");
  assert.ok(src.includes("for (let attempt = 0; ; attempt++)"), "Must continue polling until terminal status, scope change, or unmount");
});

test("Phase 6 wowDataAdapter.js unwraps { success, data } KPI payloads and useAiWowData surfaces errors", async () => {
  const adapterSrc = await read("src/modules/ai-report/adapters/wowDataAdapter.js");
  assert.ok(adapterSrc.includes("export function unwrapKpiPayload"), "Must export unwrapKpiPayload");
  assert.ok(adapterSrc.includes("unwrapKpiPayload(res)"), "Must unwrap KPI controller { success, data } envelope");

  const wowDataSrc = await read("src/modules/ai-report/hooks/useAiWowData.js");
  assert.ok(
    wowDataSrc.includes("setError((prev) => prev || res.error)"),
    "Must surface Email/QA/Occupancy API errors instead of silently rendering zeros"
  );
});

test("Stage 5B Regression: unwrapKpiPayload unwraps Axios + Express double envelope and merges Occupancy/Absenteeism", async () => {
  const { unwrapKpiPayload, mergeOccupancyMetrics } = await import(
    "../src/modules/ai-report/adapters/wowDataAdapter.js"
  );

  const axiosEmailRes = {
    status: 200,
    headers: {},
    data: {
      success: true,
      data: {
        summary: { emailVolume: 81959, handled: 41441, serviceLevelPct: 96.02 },
        series: [{ key: "2026-W38", label: "Week 38" }],
      },
    },
  };
  const unwrapped = unwrapKpiPayload(axiosEmailRes);
  assert.equal(unwrapped.summary.emailVolume, 81959);
  assert.equal(unwrapped.series.length, 1);

  assert.equal(unwrapKpiPayload({ status: 200, data: { success: false, data: null } }), null);
  assert.equal(unwrapKpiPayload(null), null);

  const merged = mergeOccupancyMetrics(
    { summary: { occupancyPct: 57.9, actualHeadcount: 31 }, series: [{ key: "2026-W38", label: "Week 38", occupancyPct: 57.9 }] },
    { summary: { utilizationPct: null }, series: [] },
    { summary: { actualHeadcount: 106, requiredHeadcount: 85, buffer: 21, absenteeismPct: null }, series: [{ key: "2026-W38", label: "Week 38", actualHeadcount: 106 }] },
  );
  assert.equal(merged.summary.occupancyPct, 57.9);
  assert.equal(merged.summary.actualHeadcount, 106);
  assert.equal(merged.summary.requiredHeadcount, 85);
  assert.equal(merged.summary.buffer, 21);
  assert.equal(merged.summary.absenteeismPct, null);
  assert.equal(merged.series[0].label, "Week 38");
  assert.equal(merged.series[0].actualHeadcount, 106);
});

test("Stage 5B Regression: sourceSystem normalization handles single, all-3, and partial multi-source without silent expansion", async () => {
  const { normalizeSourceSystemValue } = await import("../src/modules/ai-report/hooks/useAiWowData.js");
  const { normalizeUsVisaSourceSystem } = await import("../src/modules/ai-report/hooks/useUsVisaAiInsights.js");

  assert.equal(normalizeSourceSystemValue("FUSECOM"), "FUSECOM");
  assert.deepEqual(normalizeUsVisaSourceSystem("FUSECOM"), { sourceSystem: "FUSECOM", isPartialMultiSource: false });

  assert.equal(normalizeSourceSystemValue(["FUSECOM", "FUSENET", "HERODASH"]), "US_VISA");
  assert.equal(normalizeSourceSystemValue("HERODASH,FUSECOM,FUSENET"), "US_VISA");
  assert.deepEqual(normalizeUsVisaSourceSystem("FUSECOM,FUSENET,HERODASH"), { sourceSystem: "ALL", isPartialMultiSource: false });

  assert.equal(normalizeSourceSystemValue(["FUSECOM", "FUSENET"]), "FUSECOM,FUSENET");
  assert.deepEqual(normalizeUsVisaSourceSystem(["FUSECOM", "FUSENET"]), {
    sourceSystem: "FUSECOM,FUSENET",
    isPartialMultiSource: true,
  });
});

test("Stage 5B Regression: Operations Chat uses canonical US_VISA sourceSystem and maps chatsReceived/chatsAnswered/noResponse", async () => {
  const opsHook = await read("src/modules/ai-report/hooks/useAiOperationsData.js");
  const chatPage = await read("src/modules/ai-report/pages/operations/AIChatReportsPage.jsx");
  assert.ok(opsHook.includes('useState("US_VISA")'), "Must default Operations Chat source to canonical US_VISA");
  assert.ok(opsHook.includes("sourceSystem: normalizedSource"), "Must send sourceSystem param to /api/kpis/chat-report");
  assert.ok(chatPage.includes("chatsReceived"), "Must map chatsReceived from authoritative chat-report rows");
  assert.ok(chatPage.includes("chatsAnswered"), "Must map chatsAnswered from authoritative chat-report rows");
  assert.ok(chatPage.includes("noResponse"), "Must map noResponse from authoritative chat-report rows");
  assert.ok(!chatPage.includes('"240s"'), "Must not invent a fallback 240s chat duration");
});
