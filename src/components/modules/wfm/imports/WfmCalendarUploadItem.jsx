import { FileSpreadsheet } from "lucide-react";
import WfmImportStatusBadge from "./WfmImportStatusBadge";
import WfmRepositoryReportTypeBadge from "./WfmRepositoryReportTypeBadge";
import { getImportDisplayStatus } from "@/lib/wfm-import-utils";
import { getRepositoryReportTypeForUpload } from "@/lib/wfm-import-repository-tools";
import { toManilaUploadParts } from "@/lib/wfm-import-calendar-time";

const STATUS_DOT_CLASS = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
};

const WEEK_CHIP_STYLE = {
  success: "border-emerald-200/90 bg-emerald-50/80 hover:bg-emerald-100/80 text-slate-800",
  warning: "border-amber-200/90 bg-amber-50/80 hover:bg-amber-100/80 text-slate-800",
  danger: "border-rose-200/90 bg-rose-50/80 hover:bg-rose-100/80 text-slate-800",
};

export default function WfmCalendarUploadItem({
  batch,
  variant = "day",
  onSelectBatch,
}) {
  const uploadParts = batch?._uploadParts || toManilaUploadParts(batch);
  const display = getImportDisplayStatus(batch);
  const reportTypeLabel = getRepositoryReportTypeForUpload(batch);
  const fileName = batch?.fileName || batch?.sourceFilename || "Unnamed import";
  const timeLabel = uploadParts?.timeLabel || "";
  const uploader = batch?.uploaderName || batch?.uploaderEmpId || batch?.uploadedBy || "";
  const rowCount =
    batch?.totalRows != null && !Number.isNaN(Number(batch.totalRows))
      ? Number(batch.totalRows).toLocaleString()
      : null;

  // Strictly upload metadata in tooltip — no coverage/production dates.
  const tooltipLines = [
    fileName,
    uploadParts?.dateTimeLabel ? `Uploaded: ${uploadParts.dateTimeLabel} (GMT+8)` : null,
    `Type: ${reportTypeLabel}`,
    `Status: ${display.label}`,
    uploader ? `Uploader: ${uploader}` : null,
    rowCount != null ? `Rows: ${rowCount}` : null,
  ].filter(Boolean);
  const tooltip = tooltipLines.join("\n");

  const handleClick = (event) => {
    event.stopPropagation();
    onSelectBatch?.(batch);
  };

  if (variant === "week") {
    const chipTone = WEEK_CHIP_STYLE[display.tone] || WEEK_CHIP_STYLE.warning;
    const dotTone = STATUS_DOT_CLASS[display.tone] || STATUS_DOT_CLASS.warning;

    return (
      <button
        type="button"
        onClick={handleClick}
        title={tooltip}
        aria-label={`${fileName}, uploaded ${uploadParts?.dateTimeLabel || timeLabel}, ${display.label}`}
        className={`flex w-full min-w-0 items-center gap-1 rounded-md border px-1.5 py-1 text-left text-[10px] leading-tight shadow-2xs transition cursor-pointer ${chipTone}`}
      >
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotTone}`} aria-hidden="true" />
        {timeLabel ? (
          <span className="shrink-0 font-bold text-slate-700 tabular-nums">{timeLabel}</span>
        ) : null}
        <span className="min-w-0 flex-1 truncate font-semibold text-[#0b3b68]">
          {reportTypeLabel}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      title={tooltip}
      aria-label={`${fileName}, uploaded ${uploadParts?.dateTimeLabel || timeLabel}, ${display.label}`}
      className="flex w-full min-w-0 flex-col gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-2 text-left shadow-2xs transition hover:border-[#0b3b68]/50 hover:bg-sky-50/40 cursor-pointer"
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700 tabular-nums">
            {timeLabel || "—"}
          </span>
          <WfmRepositoryReportTypeBadge upload={batch} />
        </div>
        <WfmImportStatusBadge upload={batch} className="shrink-0 !px-2 !py-0 !text-[10px]" />
      </div>

      <div className="flex items-center gap-1.5 min-w-0">
        <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#0b3b68]" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-800">
          {fileName}
        </span>
      </div>
    </button>
  );
}
