import { PhoneCall, Mail, MessageSquare, ClipboardCheck, Users, AlertTriangle } from "lucide-react";
import {
  extractMetricMap,
  formatMetricValue,
  formatTargetBadge,
  formatWindowRange,
} from "../../utils/executiveReportUtils";

function MetricRow({ label, metric, showTarget = true }) {
  const valueText = formatMetricValue(metric);
  const targetBadge = showTarget ? formatTargetBadge(metric) : null;
  const isUnavailable = metric?.metricStatus === "UNAVAILABLE";
  const isNoData = !metric || metric.metricStatus === "NO_DATA";

  return (
    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-b-0">
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-slate-600 truncate">{label}</p>
        {metric?.blockingReason && (
          <p className="text-[10px] text-amber-700 truncate" title={metric.blockingReason}>
            {metric.blockingReason}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span
          className={`text-xs font-bold tabular-nums ${
            isUnavailable
              ? "text-amber-700"
              : isNoData
                ? "text-slate-400"
                : "text-slate-900"
          }`}
        >
          {valueText}
        </span>
        {targetBadge && (
          <span
            className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border ${
              targetBadge.tone === "emerald"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : targetBadge.tone === "rose"
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : targetBadge.tone === "sky"
                    ? "bg-sky-50 text-[#082B60] border-sky-200"
                    : "bg-slate-50 text-slate-500 border-slate-200"
            }`}
          >
            {targetBadge.label}
          </span>
        )}
      </div>
    </div>
  );
}

function DomainCard({ title, icon: Icon, windowLabel, statusLabel, children }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#082B60]/5 text-[#082B60] flex items-center justify-center shrink-0">
              <Icon size={15} />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-slate-900 truncate">{title}</h3>
              <p className="text-[10px] text-slate-500 truncate">{windowLabel}</p>
            </div>
          </div>
          {statusLabel && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
              {statusLabel}
            </span>
          )}
        </div>
        <div className="space-y-0.5">{children}</div>
      </div>
    </div>
  );
}

export default function ExecutiveKpiGrid({
  execSnapshot,
  chatSnapshot,
  chatWindowCheck,
  ledgerSnapshot,
  loading,
}) {
  if (loading && !execSnapshot) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((idx) => (
          <div
            key={idx}
            className="h-44 rounded-xl border border-slate-200 bg-white p-3.5 animate-pulse"
          >
            <div className="h-4 w-28 bg-slate-200 rounded mb-3" />
            <div className="space-y-2">
              <div className="h-3 bg-slate-100 rounded" />
              <div className="h-3 bg-slate-100 rounded" />
              <div className="h-3 bg-slate-100 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const execMetrics = extractMetricMap(execSnapshot);
  const execWindow = execSnapshot
    ? formatWindowRange(execSnapshot.reportingWindow)
    : "No published snapshot";

  const chatCompatible = Boolean(chatSnapshot && chatWindowCheck?.compatible);
  const chatMetrics = chatCompatible ? extractMetricMap(chatSnapshot) : {};
  const chatWindow = chatSnapshot
    ? formatWindowRange(chatSnapshot.reportingWindow)
    : "No Chat snapshot";

  const ledgerMetrics = ledgerSnapshot ? extractMetricMap(ledgerSnapshot) : null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5 gap-3">
        {/* 1. Voice Calls */}
        <DomainCard
          title="Voice Calls"
          icon={PhoneCall}
          windowLabel={execWindow}
          statusLabel={execSnapshot ? `v${execSnapshot.version_number}` : "MISSING"}
        >
          <MetricRow label="Calls Offered" metric={execMetrics.CALLS_OFFERED} showTarget={false} />
          <MetricRow label="Calls Answered" metric={execMetrics.CALLS_ANSWERED} showTarget={false} />
          <MetricRow label="Calls Abandoned" metric={execMetrics.CALLS_ABANDONED} showTarget={false} />
          <MetricRow label="Service Level" metric={execMetrics.CALL_SERVICE_LEVEL} />
          <MetricRow label="Average Handle Time" metric={execMetrics.CALL_AHT} />
        </DomainCard>

        {/* 2. Emails */}
        <DomainCard
          title="Emails"
          icon={Mail}
          windowLabel={execWindow}
          statusLabel={execSnapshot ? `v${execSnapshot.version_number}` : "MISSING"}
        >
          <MetricRow label="Email Volume" metric={execMetrics.EMAIL_VOLUME} showTarget={false} />
          <MetricRow label="Emails Handled" metric={execMetrics.EMAIL_HANDLED} showTarget={false} />
          <MetricRow label="Email Service Level" metric={execMetrics.EMAIL_SERVICE_LEVEL} />
        </DomainCard>

        {/* 3. Chat (Strict Window Compatibility Gate) */}
        <DomainCard
          title="Chat"
          icon={MessageSquare}
          windowLabel={chatWindow}
          statusLabel={
            !chatSnapshot
              ? "MISSING"
              : chatCompatible
                ? `v${chatSnapshot.version_number}`
                : "MISMATCH"
          }
        >
          {chatCompatible ? (
            <>
              <MetricRow label="Chats Received" metric={chatMetrics.CHATS_RECEIVED} showTarget={false} />
              <MetricRow label="Chats Answered" metric={chatMetrics.CHATS_ANSWERED} showTarget={false} />
              <MetricRow label="Service Level" metric={chatMetrics.CHAT_SERVICE_LEVEL} />
              <MetricRow label="Chat AHT" metric={chatMetrics.CHAT_AHT} />
            </>
          ) : (
            <div className="py-3 text-xs text-slate-600 space-y-1.5">
              <div className="flex items-start gap-1.5 text-amber-700 font-medium">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>
                  {!chatSnapshot
                    ? "No published Chat snapshot for this scope."
                    : chatWindowCheck?.reason || "Chat snapshot window does not match Executive period."}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Single-day or mismatched Chat snapshots are withheld to preserve reporting-window integrity.
              </p>
            </div>
          )}
        </DomainCard>

        {/* 4. Quality Assurance */}
        <DomainCard
          title="Quality Assurance"
          icon={ClipboardCheck}
          windowLabel={execWindow}
          statusLabel={execSnapshot ? `v${execSnapshot.version_number}` : "MISSING"}
        >
          <MetricRow label="QA Transactions" metric={execMetrics.QA_TRANSACTIONS} showTarget={false} />
          <MetricRow label="QA Score" metric={execMetrics.QA_SCORE_PCT} />
        </DomainCard>

        {/* 5. Workforce & Headcount */}
        <DomainCard
          title="Workforce & Headcount"
          icon={Users}
          windowLabel={execWindow}
          statusLabel={execSnapshot ? `v${execSnapshot.version_number}` : "MISSING"}
        >
          <MetricRow label="Occupancy" metric={execMetrics.OCCUPANCY_PCT} />
          <MetricRow label="Actual Headcount" metric={execMetrics.ACTUAL_HEADCOUNT} showTarget={false} />
          <MetricRow label="Required Headcount" metric={execMetrics.REQUIRED_HEADCOUNT} showTarget={false} />
          <MetricRow label="Staffing Buffer" metric={execMetrics.STAFFING_BUFFER} showTarget={false} />
          <MetricRow label="Absenteeism" metric={execMetrics.ABSENTEEISM_PCT} />
        </DomainCard>
      </div>

      {/* Optional As-Of-Date Employee Ledger Context (Never mixed with period KPIs) */}
      {ledgerMetrics && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white border border-slate-200 text-[#082B60]">
              As-Of-Date Roster Snapshot
            </span>
            <span className="text-xs text-slate-600">
              Captured {ledgerSnapshot.reportingWindow?.asOfDate || "latest"} (distinct from period-based KPIs)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span>
              <strong className="text-slate-900 tabular-nums">
                {formatMetricValue(ledgerMetrics.UNIQUE_EMPLOYEE_COUNT)}
              </strong>{" "}
              <span className="text-slate-500">Unique</span>
            </span>
            <span>
              <strong className="text-slate-900 tabular-nums">
                {formatMetricValue(ledgerMetrics.ACTIVE_EMPLOYEE_COUNT)}
              </strong>{" "}
              <span className="text-slate-500">Active</span>
            </span>
            <span>
              <strong className="text-slate-900 tabular-nums">
                {formatMetricValue(ledgerMetrics.MISSING_JOIN_DATE_COUNT)}
              </strong>{" "}
              <span className="text-slate-500">Missing Join Date</span>
            </span>
            <span>
              <strong className="text-slate-900 tabular-nums">
                {formatMetricValue(ledgerMetrics.INVALID_TASK_ORDER_COUNT)}
              </strong>{" "}
              <span className="text-slate-500">Invalid TO</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
