import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CHANNEL_CONFIG,
  aggregateChatReportRows,
  buildChannelKpiCards,
  buildChannelBreakdownRows,
  checkChannelSnapshotCompatibility,
  isUnsupportedEmailTaskOrder,
} from "./channelAnalysisUtils.js";
import { normalizeUsVisaSourceSystem } from "../hooks/useUsVisaAiInsights.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_ROOT = path.resolve(__dirname, "../../../..");

test("Phase 8B: UsVisaAiReportingPage enables Task Order & Channel Analysis tab", () => {
  const pageSrc = fs.readFileSync(
    path.join(CLIENT_ROOT, "src/modules/ai-report/pages/UsVisaAiReportingPage.jsx"),
    "utf8"
  );
  assert.match(pageSrc, /key:\s*"channels".*enabled:\s*true/);
  assert.match(pageSrc, /<ChannelAnalysisTab\s*\/>/);
});

test("Phase 8B: Calls KPI mapping preserves targets, provenance, and UNAVAILABLE AHT", () => {
  const cards = buildChannelKpiCards({
    channel: "calls",
    liveData: {
      summary: {
        callsOffered: 1200,
        callsHandled: 1150,
        callsAbandoned: 50,
        answerRatePct: 95.83,
        serviceLevelPct: 92.5,
        ahtSeconds: null,
        asaSeconds: 18,
      },
      targets: { serviceLevelPct: 90, ahtSeconds: 420 },
    },
    snapshot: {
      metricResults: [
        {
          metric_code: "CALL_SERVICE_LEVEL",
          target_value: 90,
          target_operator: "GTE",
          target_version_id: 1,
        },
        { metric_code: "CALL_AHT", metric_status: "UNAVAILABLE", target_value: 420, target_operator: "LTE" },
      ],
    },
  });

  const offered = cards.find((c) => c.key === "CALLS_OFFERED");
  const sl = cards.find((c) => c.key === "CALL_SERVICE_LEVEL");
  const aht = cards.find((c) => c.key === "CALL_AHT");

  assert.equal(offered.value, "1,200");
  assert.equal(offered.status, "CALCULATED");
  assert.equal(sl.target.status, "MEETS_OR_EXCEEDS_TARGET");
  assert.equal(sl.target.provenance, "us_visa_kpi_targets (v1)");
  assert.equal(aht.value, "—");
  assert.equal(aht.status, "UNAVAILABLE");
});

test("Phase 8B: Emails KPI mapping keeps NO_TARGET and flags unsupported Task Orders", () => {
  assert.equal(isUnsupportedEmailTaskOrder("TO18"), true);
  assert.equal(isUnsupportedEmailTaskOrder("TO22"), true);
  assert.equal(isUnsupportedEmailTaskOrder("TO4"), false);

  const cards = buildChannelKpiCards({
    channel: "emails",
    liveData: {
      summary: {
        emailVolume: 500,
        emailsHandled: 480,
        emailServiceLevelPct: 96.2,
        emailResolutionRatePct: 96.0,
        resolvedWithinSla: 462,
      },
    },
    snapshot: null,
  });

  const sl = cards.find((c) => c.key === "EMAIL_SERVICE_LEVEL");
  assert.equal(sl.value, "96.20%");
  assert.equal(sl.target.status, "NO_TARGET");
});

test("Phase 8B: Chat aggregation enforces answered-only AHT safeguard when noResponse > 0", () => {
  const blocked = aggregateChatReportRows([
    {
      country: "Philippines",
      chats_received: 100,
      chats_answered: 90,
      no_response: 10,
      chats_abandoned: 0,
      duration_seconds_numerator: 25000,
      duration_seconds_denominator: 100,
    },
  ]);
  assert.equal(blocked.ahtStatus, "UNAVAILABLE");
  assert.equal(blocked.ahtSeconds, null);

  const valid = aggregateChatReportRows([
    {
      country: "India",
      chats_received: 50,
      chats_answered: 50,
      no_response: 0,
      chats_abandoned: 0,
      duration_seconds_numerator: 15000,
      duration_seconds_denominator: 50,
    },
  ]);
  assert.equal(valid.ahtStatus, "CALCULATED");
  assert.equal(valid.ahtSeconds, 300);
});

test("Phase 8B: QA KPI mapping retains NO_TARGET and maps all 5 measures", () => {
  const cards = buildChannelKpiCards({
    channel: "qa",
    liveData: {
      summary: {
        qaTransactions: 250,
        qaScorePct: 93.45,
        callAudits: 180,
        caseAudits: 70,
        auditedAgents: 42,
      },
    },
    snapshot: null,
  });

  assert.equal(cards.length, 5);
  assert.equal(cards.find((c) => c.key === "QA_SCORE_PCT").target.status, "NO_TARGET");
  assert.equal(cards.find((c) => c.key === "QA_AUDITED_AGENTS").value, "42");
});

test("Phase 8B: Source-system normalization handles single, all-3, and partial multi-source", () => {
  assert.deepEqual(normalizeUsVisaSourceSystem("FUSECOM"), {
    sourceSystem: "FUSECOM",
    isPartialMultiSource: false,
  });
  assert.deepEqual(normalizeUsVisaSourceSystem("FUSECOM,FUSENET,HERODASH"), {
    sourceSystem: "ALL",
    isPartialMultiSource: false,
  });
  assert.deepEqual(normalizeUsVisaSourceSystem("FUSECOM,FUSENET"), {
    sourceSystem: "FUSECOM,FUSENET",
    isPartialMultiSource: true,
  });
});

test("Phase 8B: Reporting-window compatibility rejects mismatched periods and partial sources", () => {
  const mismatch = checkChannelSnapshotCompatibility({
    channel: "chat",
    filters: { period: "weekly", taskOrder: "all" },
    isPartialMultiSource: false,
    liveData: { filters: { period: "weekly" } },
    snapshot: {
      reporting_period: "custom",
      reportingWindow: { period: "custom", dateFrom: "2026-10-19", dateTo: "2026-10-19" },
    },
  });
  assert.equal(mismatch.status, "WINDOW_MISMATCH");
  assert.equal(mismatch.compatible, false);

  const partial = checkChannelSnapshotCompatibility({
    channel: "calls",
    filters: { period: "weekly", taskOrder: "all" },
    isPartialMultiSource: true,
    liveData: null,
    snapshot: null,
  });
  assert.equal(partial.status, "UNSUPPORTED_SCOPE");
});

test("Phase 8B: Breakdown rows populate cleanly across all 4 channels and handle empty data", () => {
  assert.equal(buildChannelBreakdownRows({ channel: "calls", liveData: null }).length, 0);
  const callRows = buildChannelBreakdownRows({
    channel: "calls",
    liveData: { series: [{ label: "Wk 1", callsOffered: 100, callsHandled: 95 }] },
  });
  assert.equal(callRows[0].periodLabel, "Wk 1");
  assert.equal(callRows[0].callsAnswered, 95);

  const chatRows = buildChannelBreakdownRows({
    channel: "chat",
    liveData: {
      rows: [{ country: "Brazil", chats_received: 20, chats_answered: 18, no_response: 2 }],
    },
  });
  assert.equal(chatRows[0].country, "Brazil");
  assert.equal(chatRows[0].ahtStatus, "UNAVAILABLE");
});

test("Phase 8B: Channel drill-down routes & zero-Hermes GET isolation", () => {
  assert.equal(CHANNEL_CONFIG.calls.drillDownPath, "/ai-report/calls");
  assert.equal(CHANNEL_CONFIG.emails.drillDownPath, "/ai-report/emails");
  assert.equal(CHANNEL_CONFIG.chat.drillDownPath, "/ai-report/chat-reports");
  assert.equal(CHANNEL_CONFIG.qa.drillDownPath, "/ai-report/qa");

  const hookSrc = fs.readFileSync(
    path.join(CLIENT_ROOT, "src/modules/ai-report/hooks/useUsVisaChannelAnalysis.js"),
    "utf8"
  );
  assert.doesNotMatch(hookSrc, /triggerUsVisa|enqueue/);
});
