import { MessageSquare } from "lucide-react";
import { formatCount } from "../../utils/channelAnalysisUtils";

/**
 * AI-owned Chat visualization for Phase 8B (since shared ChatKpiDashboard.jsx
 * is an unmounted Call-template copy). Renders country-level volume bars
 * without fabricating missing data or unverified AHT.
 */
export default function ChatChannelVisualization({ rows = [], resolvedDate = null, loading = false }) {
  if (loading && (!rows || rows.length === 0)) {
    return (
      <div className="h-44 rounded-xl border border-slate-200 bg-white p-4 animate-pulse">
        <div className="h-4 w-40 bg-slate-200 rounded mb-3" />
        <div className="h-28 bg-slate-100 rounded" />
      </div>
    );
  }

  const list = Array.isArray(rows) ? rows : [];
  const maxReceived = Math.max(
    1,
    ...list.map((r) => Number(r.chatsReceived ?? r.chats_received ?? 0))
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare size={16} className="text-[#082B60]" />
          <h3 className="text-sm font-bold text-slate-900">
            Chat Volume & Response by Country
          </h3>
        </div>
        <span className="text-[11px] text-slate-500">
          {resolvedDate ? `Source Date: ${resolvedDate}` : "Authoritative /api/kpis/chat-report"}
        </span>
      </div>

      {list.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center">
          No chat records found for the selected Task Order, source, and date window.
        </p>
      ) : (
        <div className="space-y-2.5">
          {list.slice(0, 12).map((row, idx) => {
            const country = row.country || "Other";
            const received = Number(row.chatsReceived ?? row.chats_received ?? 0);
            const answered = Number(row.chatsAnswered ?? row.chats_answered ?? 0);
            const noResp = Number(row.noResponse ?? row.no_response ?? 0);
            const answeredPct = Math.min(100, (answered / maxReceived) * 100);
            const noRespPct = Math.min(100 - answeredPct, (noResp / maxReceived) * 100);

            return (
              <div key={`${country}-${idx}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">{country}</span>
                  <span className="text-[11px] text-slate-600 tabular-nums">
                    Received {formatCount(received)} · Answered {formatCount(answered)} · No-Resp{" "}
                    {formatCount(noResp)}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                  <div
                    className="h-full bg-[#082B60]"
                    style={{ width: `${answeredPct}%` }}
                    title={`Answered: ${answered}`}
                  />
                  {noResp > 0 && (
                    <div
                      className="h-full bg-amber-500"
                      style={{ width: `${noRespPct}%` }}
                      title={`No Response: ${noResp}`}
                    />
                  )}
                </div>
              </div>
            );
          })}
          <div className="flex items-center gap-4 pt-1 text-[10px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#082B60]" /> Answered
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> No Response / Missed
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
