import { useState } from 'react';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { CommitHoursChart } from '../components/CommitHoursChart';
import { TopBlockersCard } from '../components/TopBlockersCard';
import { WeeklySummaryCard } from '../components/WeeklySummaryCard';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../components/ui/collapsible';
import {
  formatLocalDayKey,
  formatShortDate,
  REASON_MAP,
} from '../lib/radar';
import { UI_CARD, UI_CONTROL, UI_TEXT } from '../styles/tokens';
import type {
  DashboardStats,
  LogKind,
  RadarLog,
  WeeklySummaryRecord,
} from '../types/radar';

export type LogFilter = 'all' | LogKind;

export interface DashboardScreenProps {
  logs: RadarLog[];
  filteredLogs: RadarLog[];
  logFilter: LogFilter;
  dashboardStats: DashboardStats;
  weekKey: string;
  inDemo: boolean;
  weeklySummary: WeeklySummaryRecord | null;
  summaryLoading: boolean;
  summaryError: string | null;
  onGenerateSummary: () => void;
  onChangeLogFilter: (next: LogFilter) => void;
  onDeleteLog: (logId: string) => void;
}

export function DashboardScreen({
  logs,
  filteredLogs,
  logFilter,
  dashboardStats,
  weekKey,
  inDemo,
  weeklySummary,
  summaryLoading,
  summaryError,
  onGenerateSummary,
  onChangeLogFilter,
  onDeleteLog,
}: DashboardScreenProps) {
  const [logsExpanded, setLogsExpanded] = useState(false);

  const activeCount = dashboardStats.activeRepos.length;
  const quietCount = dashboardStats.stalledRepos.length;
  const doneCount = dashboardStats.doneRepos.length;
  const winsCount = dashboardStats.totalWins;

  return (
    <section aria-labelledby="dashboard-heading" className="space-y-8">
      <header className="space-y-1">
        <h1 id="dashboard-heading" className={UI_TEXT.title}>
          What keeps stopping me?
        </h1>
        <p className={UI_TEXT.body}>
          <span className="font-semibold text-momentum-text">
            {activeCount} active
          </span>
          ,{' '}
          <span className="font-semibold text-friction-text">
            {quietCount} quiet
          </span>
          , {doneCount} done, and{' '}
          <span className="font-semibold text-momentum-text">
            {winsCount} {winsCount === 1 ? 'win' : 'wins'}
          </span>{' '}
          in the last 60 days.
        </p>
      </header>

      <WeeklySummaryCard
        stats={dashboardStats}
        weekKey={weekKey}
        isDemo={inDemo}
        summary={weeklySummary}
        loading={summaryLoading}
        error={summaryError}
        onGenerate={onGenerateSummary}
      />

      <TopBlockersCard
        totalProblemLogs={dashboardStats.totalProblemLogs}
        hasEnoughForPatterns={dashboardStats.hasEnoughForPatterns}
        logsNeededForPatterns={dashboardStats.logsNeededForPatterns}
        topBlockers={dashboardStats.topBlockers}
        logs={logs}
      />

      <CommitHoursChart
        buckets={dashboardStats.commitHours}
        totalCommits={dashboardStats.totalCommitsAnalyzed}
        hasEnoughCommits={dashboardStats.hasEnoughCommitsForHours}
        peakHoursRange={dashboardStats.peakHoursRange}
      />

      {/* Recent Logs behind "View all logs" */}
      <Collapsible
        open={logsExpanded}
        onOpenChange={setLogsExpanded}
        className={UI_CARD}
      >
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-bg/40 motion-reduce:transition-none ${UI_CONTROL.focus}`}
          >
            <span className={`${UI_TEXT.body} font-semibold text-ink`}>
              View all logs ({logs.length})
            </span>
            {logsExpanded ? (
              <ChevronUp className="h-4 w-4 text-ink" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted" aria-hidden="true" />
            )}
          </button>
        </CollapsibleTrigger>

        <CollapsibleContent className="border-t border-line">
          <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3">
            {(
              [
                ['all', `All (${logs.length})`],
                ['stall', `Stalls (${logs.filter((l) => l.kind === 'stall').length})`],
                ['blocker', `Blockers (${logs.filter((l) => l.kind === 'blocker').length})`],
                ['win', `Wins (${logs.filter((l) => l.kind === 'win').length})`],
              ] as const
            ).map(([value, label]) => {
              const active = logFilter === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeLogFilter(value)}
                  className={`min-h-[44px] rounded-[2px] border border-ink px-3 text-[13px] font-medium transition-colors motion-reduce:transition-none ${
                    UI_CONTROL.focus
                  } ${
                    active
                      ? 'bg-ink text-surface'
                      : 'bg-surface text-ink hover:bg-bg'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {filteredLogs.length > 0 ? (
            <ul className="divide-y divide-line">
              {filteredLogs.map((log) => {
                const meta = log.reason ? REASON_MAP[log.reason] : null;
                const dateLabel = formatShortDate(
                  formatLocalDayKey(log.createdAtMs)
                );
                return (
                  <li
                    key={log.id}
                    className="flex items-start gap-3 px-4 py-3"
                  >
                    <span className={`w-14 shrink-0 pt-0.5 ${UI_TEXT.detail}`}>
                      {dateLabel}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {log.kind === 'win' ? (
                          <span className={`${UI_CONTROL.tag} text-momentum-text`}>
                            Win
                          </span>
                        ) : meta ? (
                          <span className={UI_CONTROL.tag}>{meta.label}</span>
                        ) : (
                          <span className={UI_CONTROL.tag}>Blocker</span>
                        )}
                        <span className={`${UI_TEXT.detail} font-medium text-ink`}>
                          {log.repoName ?? 'General'}
                        </span>
                        {log.gapDays ? (
                          <span className={UI_TEXT.detail}>
                            · {log.gapDays}d gap
                          </span>
                        ) : null}
                      </div>
                      {log.note && (
                        <p className={UI_TEXT.detail}>{log.note}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteLog(log.id)}
                      aria-label={`Delete ${log.repoName ?? 'general'} log`}
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-transparent text-muted transition-colors hover:border-ink hover:text-ink ${UI_CONTROL.focus}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={`px-4 py-4 ${UI_TEXT.detail}`}>
              No logs match this filter yet.
            </p>
          )}
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}
