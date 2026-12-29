import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Database,
  Eye,
  FileSpreadsheet,
  Filter,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import WfmRepositoryReportTypeBadge from "./WfmRepositoryReportTypeBadge";

const STATUS_BADGES = {
  complete: {
    label: "Complete Coverage",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Icon: CheckCircle2,
  },
  partial: {
    label: "Partial Coverage (Gaps Detected)",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    Icon: AlertTriangle,
  },
  missing: {
    label: "No Raw Data Coverage",
    className: "bg-rose-50 text-rose-700 border-rose-200",
    Icon: XCircle,
  },
  future: {
    label: "Upcoming Production Date",
    className: "bg-slate-100 text-slate-600 border-slate-200",
    Icon: CalendarDays,
  },
};

function formatUploadedTimestamp(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export default function WfmProductionCoverageDayDrawer({
  date,
  dayData = null,
  expectedReportTypes = [],
  onInspectBatch,
  onOpenRaw,
  onImportMissing,
  onFilterRepositoryTable,
  onClose,
}) {
  const formattedDate = date
    ? new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${date}T12:00:00Z`))
    : "";

  const status = dayData?.status || "missing";
  const badge = STATUS_BADGES[status] || STATUS_BADGES.missing;
  const BadgeIcon = badge.Icon;
  const coveredTypes = dayData?.coveredTypes || [];
  const missingKeys = dayData?.missingTypes || [];
  const failedAttempts = dayData?.failedAttempts || [];
  const typeMetaByKey = new Map(expectedReportTypes.map((item) => [item.key, item]));

  const buildBatchPayload = (batch, reportTypeMeta) => ({
    id: `batch-${batch.batchId}`,
    batchId: batch.batchId,
    batchCode: batch.batchCode,
    fileName: batch.fileName,
    sourceSystem: batch.sourceSystem,
    batchStatus: String(batch.status || "COMPLETED").toUpperCase(),
    groupLabel: reportTypeMeta?.level || "",
    rawDataTitle: reportTypeMeta?.label || "",
    totalRows: batch.rowCount,
  });

  return (
    <section
      className="flex flex-col h-full overflow-hidden bg-white"
      aria-label="Production date raw data coverage details"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-sky-100/80 px-5 py-4 bg-gradient-to-r from-sky-50/90 via-sky-50/50 to-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#0b3b68] border border-sky-200 shadow-2xs">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="m-0 text-base font-bold text-sibs-primary-1 truncate leading-tight">
                Production Date · {formattedDate || date}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${badge.className}`}>
                  <BadgeIcon className="h-3 w-3 shrink-0" />
                  <span>{badge.label}</span>
                </span>
                {status !== "future" && (
                  <span className="text-xs text-slate-500 font-semibold">
                    {dayData?.coveredCount ?? 0} of {dayData?.expectedCount ?? expectedReportTypes.length} types covered
                  </span>
                )}
              </div>
            </div>
          </div>

          {onFilterRepositoryTable && date && (
            <div className="mt-2.5">
              <button
                type="button"
                onClick={() => onFilterRepositoryTable(date)}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 text-[11px] font-bold text-[#0b3b68] shadow-2xs hover:bg-sky-50 hover:border-sky-300 transition cursor-pointer"
              >
                <Filter className="h-3 w-3 text-[#0b3b68]" />
                <span>Filter Repository Table to This Production Date</span>
              </button>
            </div>
          )}
        </div>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-200/80 bg-white/80 text-slate-500 hover:bg-white hover:text-slate-800 hover:border-sky-300 shadow-2xs transition cursor-pointer"
            aria-label="Close coverage details panel"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto sibs-scrollbar p-4 space-y-4 bg-slate-50/50">
        {/* 1. Missing Report Types listed first with direct remediation */}
        {status !== "future" && missingKeys.length > 0 && (
          <div className="rounded-2xl border border-rose-200/90 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-rose-100">
              <div className="flex items-center gap-2">
                <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                <h4 className="m-0 text-xs font-extrabold uppercase tracking-wider text-rose-800">
                  Missing Raw Data Coverage ({missingKeys.length})
                </h4>
              </div>
            </div>

            <div className="mt-2.5 space-y-2">
              {missingKeys.map((key) => {
                const meta = typeMetaByKey.get(key);
                const label = meta?.label || key;
                const cadence = meta?.cadence || "daily";
                return (
                  <div
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-100 bg-rose-50/50 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="m-0 font-bold text-rose-900 truncate">{label}</p>
                        <span className="shrink-0 rounded-full border border-rose-200 bg-white px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-rose-700">
                          {cadence}
                        </span>
                      </div>
                      <p className="m-0 mt-0.5 text-[11px] text-rose-700/90">
                        No raw data coverage for {label} on {date}.
                      </p>
                    </div>

                    {onImportMissing && (
                      <button
                        type="button"
                        onClick={() =>
                          onImportMissing({
                            reportType: key,
                            label,
                            level: meta?.level || "",
                            date,
                          })
                        }
                        className="inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-lg bg-[#042c51] px-2.5 text-[11px] font-bold text-white shadow-2xs hover:bg-[#063d70] transition active:scale-95 cursor-pointer"
                      >
                        <Upload className="h-3 w-3" />
                        <span>Import Missing File</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. Failed Upload Attempts Warning */}
        {failedAttempts.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-2xs">
            <div className="flex items-center gap-2 pb-2 border-b border-amber-200/70">
              <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
              <h4 className="m-0 text-xs font-extrabold uppercase tracking-wider text-amber-900">
                Failed Upload Attempted ({failedAttempts.length})
              </h4>
            </div>
            <p className="mt-2 mb-2 text-[11px] text-amber-800">
              Failed batches do not mark a production date as covered.
            </p>
            <div className="space-y-1.5">
              {failedAttempts.map((attempt) => (
                <div
                  key={`${attempt.batchId}-${attempt.reportType}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="m-0 font-bold text-slate-800 truncate">{attempt.fileName}</p>
                    <p className="m-0 text-[11px] text-slate-500">
                      {attempt.label} {attempt.batchCode ? `· ${attempt.batchCode}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                    FAILED
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. Covered Report Types */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <h4 className="m-0 text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Covered Raw Data Types ({coveredTypes.length})
              </h4>
            </div>
          </div>

          {!coveredTypes.length ? (
            <p className="mt-3 mb-1 text-xs text-slate-500 text-center py-4">
              {status === "future"
                ? "This production date has not occurred yet."
                : "No committed raw data rows found for this production date."}
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {coveredTypes.map((item) => {
                const meta = typeMetaByKey.get(item.reportType);
                return (
                  <article
                    key={item.reportType}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <WfmRepositoryReportTypeBadge
                          upload={{
                            groupLabel: meta?.level || "",
                            rawDataTitle: item.label || meta?.label || item.reportType,
                          }}
                        />
                        {meta?.cadence && (
                          <span className="text-[10px] font-semibold uppercase text-slate-400">
                            {meta.cadence}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1 font-bold text-[#0b3b68]">
                          <Database className="h-3 w-3" />
                          {Number(item.rowCount || 0).toLocaleString()} rows
                        </span>
                        {item.latestImportedAt && (
                          <span
                            className="inline-flex items-center gap-1 text-slate-500"
                            title="File upload timestamp (distinct from production date)"
                          >
                            <Clock className="h-3 w-3 text-slate-400" />
                            <span>Uploaded {formatUploadedTimestamp(item.latestImportedAt)}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Contributing batches */}
                    <div className="space-y-1.5">
                      {(item.batches || []).map((batch) => {
                        const batchPayload = buildBatchPayload(batch, meta);
                        return (
                          <div
                            key={batch.batchId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <FileSpreadsheet className="h-4 w-4 text-[#0b3b68] shrink-0" />
                              <div className="min-w-0">
                                <p className="m-0 font-bold text-slate-800 truncate" title={batch.fileName}>
                                  {batch.fileName}
                                </p>
                                <p className="m-0 text-[10.5px] text-slate-500">
                                  {Number(batch.rowCount || 0).toLocaleString()} rows on {date}
                                  {batch.sourceSystem ? ` · ${batch.sourceSystem}` : ""}
                                  {batch.batchCode ? ` · ${batch.batchCode}` : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {onInspectBatch && (
                                <button
                                  type="button"
                                  onClick={() => onInspectBatch(batchPayload)}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 hover:border-[#0b3b68] hover:text-[#0b3b68] transition cursor-pointer"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>View</span>
                                </button>
                              )}
                              {onOpenRaw && (
                                <button
                                  type="button"
                                  onClick={() => onOpenRaw(batchPayload)}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:border-emerald-600 hover:text-emerald-700 transition cursor-pointer"
                                >
                                  <FileSpreadsheet className="h-3 w-3 text-emerald-600" />
                                  <span>Raw</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
