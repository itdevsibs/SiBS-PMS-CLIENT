import { ChevronLeft, ChevronRight, Database, ShieldAlert, History } from "lucide-react";
import {
  extractMetricMap,
  formatWindowRange,
  getFreshnessBadgeMeta,
} from "../../utils/executiveReportUtils";

function formatTs(val) {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function DataQualityEvidenceSection({
  execSnapshot,
  execInsightData,
  chatSnapshot,
  chatWindowCheck,
  ledgerSnapshot,
  snapshotHistory,
  insightHistory,
  historyReportType,
  onChangeHistoryReportType,
  onHistoryPageChange,
}) {
  const execFreshness = getFreshnessBadgeMeta(execSnapshot?.freshness);
  const execMetrics = Object.values(extractMetricMap(execSnapshot));
  const missingOrUnavailable = execMetrics.filter(
    (m) => m.metricStatus === "NO_DATA" || m.metricStatus === "UNAVAILABLE"
  );
  const provenanceList = Array.isArray(execSnapshot?.targetProvenance)
    ? execSnapshot.targetProvenance
    : [];

  const insightWarnings = [
    ...(Array.isArray(execInsightData?.insight?.data_quality_warnings)
      ? execInsightData.insight.data_quality_warnings
      : []),
    ...(Array.isArray(execInsightData?.insight?.overall_limitations)
      ? execInsightData.insight.overall_limitations
      : []),
  ];

  const pagination = snapshotHistory?.pagination || {
    limit: 10,
    offset: 0,
    total: 0,
    hasMore: false,
  };

  return (
    <div className="space-y-4">
      {/* 1. Source Readiness, Snapshot Freshness & Reporting Scope */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database size={16} className="text-[#082B60]" />
            <h3 className="text-sm font-bold text-slate-900">
              Snapshot Freshness & Reporting Scope
            </h3>
          </div>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${execFreshness.classes}`}
          >
            {execFreshness.label}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
            <p className="text-[10px] font-semibold uppercase text-slate-500">Executive Snapshot</p>
            <p className="font-bold text-slate-900 mt-0.5">
              {execSnapshot ? `#${execSnapshot.id} (v${execSnapshot.version_number})` : "MISSING"}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Captured: {formatTs(execSnapshot?.calculated_at)}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
            <p className="text-[10px] font-semibold uppercase text-slate-500">Resolved Window</p>
            <p className="font-bold text-slate-900 mt-0.5">
              {execSnapshot ? formatWindowRange(execSnapshot.reportingWindow) : "—"}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Scope: {execSnapshot?.scope_filter || "—"}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
            <p className="text-[10px] font-semibold uppercase text-slate-500">Chat Compatibility</p>
            <p className="font-bold text-slate-900 mt-0.5">
              {!chatSnapshot
                ? "MISSING"
                : chatWindowCheck?.compatible
                  ? `ALIGNED (#${chatSnapshot.id})`
                  : "WINDOW_MISMATCH"}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              {chatWindowCheck?.reason || formatWindowRange(chatSnapshot?.reportingWindow)}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
            <p className="text-[10px] font-semibold uppercase text-slate-500">Hermes Evidence Gate</p>
            <p className="font-bold text-slate-900 mt-0.5">
              {execInsightData?.hasInsight ? "VALIDATED (Contract v3)" : "NO VALIDATED INSIGHT"}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {execSnapshot?.freshness?.reason || "Read-only GET (0 Hermes calls)"}
            </p>
          </div>
        </div>

        {ledgerSnapshot && (
          <p className="text-[11px] text-slate-500">
            WFM Ledger Snapshot #{ledgerSnapshot.id} (v{ledgerSnapshot.version_number}) reflects an
            As-Of-Date roster state ({ledgerSnapshot.reportingWindow?.asOfDate || "latest"}), kept
            separate from period-based metrics.
          </p>
        )}
      </div>

      {/* 2. Target Provenance (Phase 8A Policy Availability Restriction) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            KPI Target Configuration & Provenance
          </h3>
          <p className="text-[11px] text-slate-500">
            Official US Visa policy documents are not yet provided. Configured database targets from{" "}
            <code className="text-[10px] bg-slate-100 px-1 rounded">us_visa_kpi_targets</code>{" "}
            (Calls & Chat) are shown with their recorded version provenance; unconfigured metrics retain{" "}
            <code className="text-[10px] bg-slate-100 px-1 rounded">NO_TARGET</code>.
          </p>
        </div>

        {provenanceList.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-3">Metric</th>
                  <th className="py-2 px-3">Target Status</th>
                  <th className="py-2 px-3">Configured Threshold</th>
                  <th className="py-2 px-3">Recorded Provenance</th>
                  <th className="py-2 px-3">Policy Document</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {provenanceList.map((item) => (
                  <tr key={item.metricCode}>
                    <td className="py-2 px-3 font-medium text-slate-900">{item.metricLabel}</td>
                    <td className="py-2 px-3">
                      <span
                        className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                          item.targetStatus === "CONFIGURED_DB_TARGET"
                            ? "bg-sky-50 text-[#082B60] border-sky-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {item.targetStatus}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-700 tabular-nums">
                      {item.targetValue !== null
                        ? `${item.targetOperator || ""} ${item.targetValue}${
                            item.unit === "%" ? "%" : item.unit === "sec" ? "s" : ""
                          }`
                        : "—"}
                    </td>
                    <td className="py-2 px-3 text-slate-600 text-[11px]">
                      {item.targetStatus === "CONFIGURED_DB_TARGET"
                        ? `${item.source || "us_visa_kpi_targets"}${
                            item.targetVersionId ? ` (v${item.targetVersionId})` : ""
                          }${item.effectiveFrom ? ` • Eff: ${item.effectiveFrom}` : ""}`
                        : "None configured"}
                    </td>
                    <td className="py-2 px-3 text-slate-500 text-[11px]">
                      NOT_PROVIDED
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            No published Executive snapshot loaded to inspect target provenance.
          </p>
        )}
      </div>

      {/* 3. Missing-Data Status & Limitations */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
        <div className="flex items-center gap-2">
          <ShieldAlert size={16} className="text-amber-700" />
          <h3 className="text-sm font-bold text-slate-900">Missing-Data & Completeness Status</h3>
        </div>
        {execSnapshot?.incompleteness_reason && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Snapshot completeness note: {execSnapshot.incompleteness_reason}
          </p>
        )}
        {missingOrUnavailable.length > 0 ? (
          <ul className="space-y-1 text-xs text-slate-700">
            {missingOrUnavailable.map((m) => (
              <li key={m.metricCode} className="flex items-start gap-2">
                <span className="font-semibold text-amber-800 shrink-0">[{m.metricStatus}]</span>
                <span>
                  <strong>{m.metricLabel}:</strong> {m.blockingReason || "Source data unavailable for selected scope."}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-600">
            {execSnapshot
              ? "No NO_DATA or UNAVAILABLE metrics in the current Executive snapshot."
              : "No Executive snapshot loaded."}
          </p>
        )}
        {insightWarnings.length > 0 && (
          <div className="pt-2 border-t border-slate-100">
            <p className="text-[11px] font-semibold text-slate-600 mb-1">
              Validated Insight Data-Quality Notes
            </p>
            <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-600">
              {insightWarnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* 4. Snapshot & Insight Version History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Snapshot History */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History size={15} className="text-[#082B60]" />
              <h3 className="text-sm font-bold text-slate-900">Snapshot History</h3>
            </div>
            <select
              value={historyReportType}
              onChange={(e) => onChangeHistoryReportType(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-700"
              aria-label="Snapshot history report type"
            >
              <option value="US_VISA_WOW_EXECUTIVE">US_VISA_WOW_EXECUTIVE</option>
              <option value="US_VISA_OPS_CHAT">US_VISA_OPS_CHAT</option>
              <option value="US_VISA_WFM_LEDGER">US_VISA_WFM_LEDGER</option>
            </select>
          </div>

          {snapshotHistory?.error ? (
            <p className="text-xs text-rose-700">{snapshotHistory.error}</p>
          ) : snapshotHistory?.loading ? (
            <p className="text-xs text-slate-500">Loading snapshot history...</p>
          ) : (snapshotHistory?.items || []).length === 0 ? (
            <p className="text-xs text-slate-500">No historical snapshots found for this scope.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-600">
                    <th className="py-1.5 px-2">Ver</th>
                    <th className="py-1.5 px-2">TO / Scope</th>
                    <th className="py-1.5 px-2">Window</th>
                    <th className="py-1.5 px-2">Status</th>
                    <th className="py-1.5 px-2">Captured</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {snapshotHistory.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-1.5 px-2 font-semibold text-slate-900">
                        #{item.id} (v{item.versionNumber})
                        {item.isCurrentPublished && (
                          <span className="ml-1 text-[9px] px-1 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ACTIVE
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-slate-600">
                        {item.taskOrder || "all"}
                      </td>
                      <td className="py-1.5 px-2 text-slate-600">
                        {formatWindowRange(item.reportingWindow)}
                      </td>
                      <td className="py-1.5 px-2 text-slate-600">
                        {item.freshness?.status || item.status}
                      </td>
                      <td className="py-1.5 px-2 text-slate-500">{formatTs(item.calculatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
            <span>
              Total: {pagination.total ?? 0}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={pagination.offset <= 0}
                onClick={() => onHistoryPageChange(Math.max(0, pagination.offset - pagination.limit))}
                className="p-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                aria-label="Previous snapshot history page"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                disabled={!pagination.hasMore}
                onClick={() => onHistoryPageChange(pagination.offset + pagination.limit)}
                className="p-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                aria-label="Next snapshot history page"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Insight Version History */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
          <div className="flex items-center gap-2">
            <History size={15} className="text-[#082B60]" />
            <h3 className="text-sm font-bold text-slate-900">Historical Insight Versions</h3>
          </div>
          {insightHistory?.error ? (
            <p className="text-xs text-rose-700">{insightHistory.error}</p>
          ) : insightHistory?.loading ? (
            <p className="text-xs text-slate-500">Loading insight history...</p>
          ) : (insightHistory?.items || []).length === 0 ? (
            <p className="text-xs text-slate-500">No historical insight versions found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-600">
                    <th className="py-1.5 px-2">Insight</th>
                    <th className="py-1.5 px-2">Snapshot</th>
                    <th className="py-1.5 px-2">Validation</th>
                    <th className="py-1.5 px-2">Generated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {insightHistory.items.map((ins) => (
                    <tr key={ins.id}>
                      <td className="py-1.5 px-2 font-semibold text-slate-900">
                        #{ins.id} (v{ins.version_number ?? ins.versionNumber ?? 1})
                        {(ins.is_current_active === 1 || ins.isCurrentActive) && (
                          <span className="ml-1 text-[9px] px-1 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ACTIVE
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-slate-600">
                        #{ins.report_snapshot_id ?? ins.reportSnapshotId ?? "—"}
                      </td>
                      <td className="py-1.5 px-2 text-slate-600">
                        {ins.validation_status ?? ins.validationStatus ?? ins.generation_status ?? "—"}
                      </td>
                      <td className="py-1.5 px-2 text-slate-500">
                        {formatTs(ins.created_at ?? ins.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
