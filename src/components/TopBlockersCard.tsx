import { AlertTriangle, Lock } from 'lucide-react';
import type { BlockerCountSummary, RadarLog } from '../types/radar';
import {
  MIN_LOGS_FOR_PATTERNS,
  REASON_MAP,
  isProblemLog,
} from '../lib/radar';
import { TONE_CLASSES } from '../lib/reasonStyles';

interface TopBlockersCardProps {
  totalProblemLogs: number;
  hasEnoughForPatterns: boolean;
  logsNeededForPatterns: number;
  topBlockers: BlockerCountSummary[];
  logs: RadarLog[];
}

export function TopBlockersCard({
  totalProblemLogs,
  hasEnoughForPatterns,
  logsNeededForPatterns,
  topBlockers,
  logs,
}: TopBlockersCardProps) {
  const recentProblemLogs = logs.filter(isProblemLog).slice(0, 4);

  return (
    <section className="rounded-2xl border border-[#26303d] bg-[#161b22] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-[#e6edf3]">
            Top Blockers
          </h2>
        </div>
        <span className="font-mono text-[11px] text-[#8b949e]">
          {totalProblemLogs} {totalProblemLogs === 1 ? 'log' : 'logs'}
        </span>
      </div>

      {!hasEnoughForPatterns ? (
        <div className="mt-3 space-y-3">
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-200">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>
                No patterns claimed yet ({totalProblemLogs}/
                {MIN_LOGS_FOR_PATTERNS} logs)
              </span>
            </div>
            <p className="mt-1 text-xs text-amber-200/80">
              Log {logsNeededForPatterns} more{' '}
              {logsNeededForPatterns === 1 ? 'stall or blocker' : 'stalls or blockers'}{' '}
              before ranking patterns. Raw counts and examples so far:
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#0d1117]">
              <div
                style={{
                  width: `${Math.min(
                    100,
                    (totalProblemLogs / MIN_LOGS_FOR_PATTERNS) * 100
                  )}%`,
                }}
                className="h-full rounded-full bg-amber-400 transition-all"
              />
            </div>
          </div>

          {recentProblemLogs.length > 0 && (
            <ul className="space-y-2">
              {recentProblemLogs.map((log) => {
                const meta = log.reason ? REASON_MAP[log.reason] : null;
                return (
                  <li
                    key={log.id}
                    className="rounded-xl border border-[#222a35] bg-[#0d1117] px-3 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {meta ? (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            TONE_CLASSES[meta.tone].pill
                          }`}
                        >
                          {meta.label}
                        </span>
                      ) : (
                        <span className="rounded-full border border-[#303b4a] px-2 py-0.5 text-[11px] text-[#8b949e]">
                          Untagged blocker
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-[#8b949e]">
                        {log.repoName ?? 'General'}
                      </span>
                    </div>
                    {log.note && (
                      <p className="mt-1 text-[#c9d1d9]">“{log.note}”</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : topBlockers.length === 0 ? (
        <p className="mt-3 rounded-xl border border-[#222a35] bg-[#0d1117] px-3 py-2.5 text-xs text-[#8b949e]">
          {totalProblemLogs} problem logs recorded, but none have a reason tag yet — pick a reason tag when logging blockers to rank them.
        </p>
      ) : (
        <div className="mt-3 space-y-2.5">
          {topBlockers.map((blocker) => {
            const meta = REASON_MAP[blocker.reason];
            const widthPct = Math.round(
              (blocker.count / Math.max(1, totalProblemLogs)) * 100
            );
            return (
              <div
                key={blocker.reason}
                className="rounded-xl border border-[#222a35] bg-[#0d1117] p-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        TONE_CLASSES[meta.tone].dot
                      }`}
                    />
                    <span className="font-medium text-[#e6edf3]">
                      {blocker.label}
                    </span>
                  </div>
                  <span className="font-mono text-[#c9d1d9]">
                    {blocker.count} of {totalProblemLogs} logs
                  </span>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#161b22]">
                  <div
                    style={{ width: `${widthPct}%` }}
                    className={`h-full rounded-full ${TONE_CLASSES[meta.tone].dot}`}
                  />
                </div>

                <div className="mt-2 space-y-1">
                  {blocker.examples.map((ex) => (
                    <p
                      key={ex.logId}
                      className="text-[11px] text-[#9da7b3]"
                    >
                      <span className="font-mono text-[#8b949e]">
                        {ex.repoName ?? 'General'}
                      </span>
                      {ex.note ? ` — “${ex.note}”` : ''}
                    </p>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
