import { useNavigate } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { buildExecutiveDomainHealthRows, getFreshnessBadgeMeta } from "../../utils/executiveReportUtils";

function AvailabilityBadge({ status }) {
  const styles = {
    COMPLETE: "bg-emerald-50 text-emerald-700 border-emerald-200",
    PARTIAL: "bg-amber-50 text-amber-800 border-amber-200",
    AS_OF_SNAPSHOT: "bg-sky-50 text-[#082B60] border-sky-200",
    WINDOW_MISMATCH: "bg-amber-50 text-amber-800 border-amber-200",
    NO_DATA: "bg-slate-100 text-slate-600 border-slate-200",
    NO_SNAPSHOT: "bg-slate-100 text-slate-500 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border ${
        styles[status] || "bg-slate-100 text-slate-600 border-slate-200"
      }`}
    >
      {status}
    </span>
  );
}

export default function ExecutiveDomainHealthTable({
  execSnapshot,
  chatSnapshot,
  chatWindowCheck,
  ledgerSnapshot,
  filters,
}) {
  const navigate = useNavigate();
  const rows = buildExecutiveDomainHealthRows({
    execSnapshot,
    chatSnapshot,
    chatWindowCheck,
    ledgerSnapshot,
    filters,
  });

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Operational Domain Health</h3>
          <p className="text-[11px] text-slate-500">
            Channel availability, configured target provenance, reporting-window alignment, and drill-down links.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4">Channel / Domain</th>
              <th className="py-2.5 px-3">KPI Availability</th>
              <th className="py-2.5 px-3">Target Configuration</th>
              <th className="py-2.5 px-3">Reporting-Period Alignment</th>
              <th className="py-2.5 px-3">Snapshot Status</th>
              <th className="py-2.5 px-4 text-right">Drill-Down</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const freshnessBadge = getFreshnessBadgeMeta({ status: row.snapshotStatus });
              return (
                <tr key={row.key} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{row.channel}</td>
                  <td className="py-2.5 px-3">
                    <AvailabilityBadge status={row.availability} />
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{row.targetConfiguration}</td>
                  <td className="py-2.5 px-3 text-slate-600">{row.periodAlignment}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border ${freshnessBadge.classes}`}
                    >
                      {freshnessBadge.label}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => navigate(row.drillDownPath)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#082B60] hover:underline cursor-pointer"
                    >
                      <span>{row.drillDownLabel}</span>
                      <ArrowUpRight size={13} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
