import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from './ui/collapsible';
import {
  formatLocalDayKey,
  formatShortDate,
  isProblemLog,
  MIN_LOGS_FOR_PATTERNS,
  REASON_MAP,
} from '../lib/radar';
import { UI_CARD, UI_CONTROL, UI_TEXT } from '../styles/tokens';
import type { BlockerCountSummary, RadarLog, StallReason } from '../types/radar';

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
  const [openReason, setOpenReason] = useState<StallReason | null>(null);
  const recentProblemLogs = logs.filter(isProblemLog).slice(0, 4);

  return (
    <section aria-labelledby="top-blockers-heading" className={UI_CARD}>
      <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-3">
        <h2
          id="top-blockers-heading"
          className={`${UI_TEXT.body} font-semibold text-ink`}
        >
          Top blockers
        </h2>
        <span className={UI_TEXT.detail}>
          {totalProblemLogs} {totalProblemLogs === 1 ? 'log' : 'logs'}
        </span>
      </div>

      {!hasEnoughForPatterns ? (
        <div className="divide-y divide-line">
          <div className="px-4 py-4">
            <p className={`${UI_TEXT.body} font-medium text-ink`}>
              <span className="text-friction-text">
                Need {logsNeededForPatterns} more{' '}
                {logsNeededForPatterns === 1 ? 'log' : 'logs'}
              </span>{' '}
              ({totalProblemLogs}/{MIN_LOGS_FOR_PATTERNS})
            </p>
            <p className={`mt-1 ${UI_TEXT.detail}`}>
              No patterns claimed under {MIN_LOGS_FOR_PATTERNS} logs. Entries recorded so far:
            </p>
            <div className="mt-3 h-2 w-full border border-ink bg-bg">
              <div
                style={{
                  width: `${Math.min(
                    100,
                    (totalProblemLogs / MIN_LOGS_FOR_PATTERNS) * 100
                  )}%`,
                }}
                className="h-full bg-friction"
              />
            </div>
          </div>

          {recentProblemLogs.map((log) => {
            const meta = log.reason ? REASON_MAP[log.reason] : null;
            const dateStr = formatShortDate(formatLocalDayKey(log.createdAtMs));
            return (
              <div
                key={log.id}
                className="flex items-start gap-3 px-4 py-3"
              >
                <span className={`w-14 shrink-0 ${UI_TEXT.detail}`}>
                  {dateStr}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={UI_CONTROL.tag}>
                      {meta ? meta.label : 'Blocker'}
                    </span>
                    <span className={`${UI_TEXT.detail} text-ink`}>
                      {log.repoName ?? 'General'}
                    </span>
                  </div>
                  {log.note && (
                    <p className={UI_TEXT.detail}>{log.note}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : topBlockers.length === 0 ? (
        <p className={`px-4 py-4 ${UI_TEXT.detail}`}>
          {totalProblemLogs} logs recorded, none with a reason tag yet. Add a
          reason tag when logging blockers to group them.
        </p>
      ) : (
        <div className="divide-y divide-line">
          {topBlockers.map((blocker) => {
            const isOpen = openReason === blocker.reason;
            const widthPct = Math.round(
              (blocker.count / Math.max(1, totalProblemLogs)) * 100
            );
            return (
              <Collapsible
                key={blocker.reason}
                open={isOpen}
                onOpenChange={(next) =>
                  setOpenReason(next ? blocker.reason : null)
                }
                className="px-4"
              >
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className={`flex min-h-[56px] w-full flex-col justify-center gap-2 py-3 text-left transition-colors hover:bg-bg/40 motion-reduce:transition-none ${UI_CONTROL.focus}`}
                  >
                    <div className="flex w-full items-center justify-between gap-3">
                      <span className={`${UI_TEXT.body} font-medium text-ink`}>
                        {blocker.label}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`${UI_TEXT.detail} text-ink`}>
                          {blocker.count} of {totalProblemLogs}
                        </span>
                        {isOpen ? (
                          <ChevronUp
                            className="h-4 w-4 text-ink"
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronDown
                            className="h-4 w-4 text-muted"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </div>

                    <div className="h-2 w-full border border-ink bg-bg">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full bg-friction"
                      />
                    </div>
                  </button>
                </CollapsibleTrigger>

                <CollapsibleContent className="pb-4 pt-1">
                  <div className="divide-y divide-line border-t border-line">
                    {blocker.examples.map((ex) => {
                      const exDate = formatShortDate(
                        formatLocalDayKey(ex.createdAtMs)
                      );
                      return (
                        <div
                          key={ex.logId}
                          className="flex items-start gap-3 py-2.5"
                        >
                          <span className={`w-14 shrink-0 ${UI_TEXT.detail}`}>
                            {exDate}
                          </span>
                          <div className="min-w-0 flex-1">
                            <span className={`${UI_TEXT.detail} font-medium text-ink`}>
                              {ex.repoName ?? 'General'}
                            </span>
                            {ex.note && (
                              <p className={UI_TEXT.detail}>{ex.note}</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            );
          })}
        </div>
      )}
    </section>
  );
}
