import {
  formatLocalDayKey,
  formatShortDate,
  MIN_LOGS_FOR_PATTERNS,
} from '../lib/radar';
import { UI_CARD, UI_CONTROL, UI_TEXT } from '../styles/tokens';
import type { DashboardStats, WeeklySummaryRecord } from '../types/radar';

interface WeeklySummaryCardProps {
  stats: DashboardStats;
  weekKey: string;
  isDemo: boolean;
  summary: WeeklySummaryRecord | null;
  loading: boolean;
  error: string | null;
  onGenerate: () => void;
}

function buildDemoThreeSentences(
  stats: DashboardStats
): [string, string, string] {
  const activeCount = stats.activeRepos.length;
  const stalledCount = stats.stalledRepos.length;
  const topStalledNames = stats.stalledRepos
    .slice(0, 2)
    .map((a) => a.repo.name)
    .join(' and ');

  const s1 = `Over the last 60 days you logged ${stats.totalCommitsAnalyzed} commits across ${
    activeCount + stalledCount + stats.doneRepos.length
  } projects, with ${activeCount} currently active and ${stalledCount} quiet (${
    topStalledNames || 'none'
  }).`;

  if (!stats.hasEnoughForPatterns) {
    const s2 = `You have ${stats.totalProblemLogs} of ${MIN_LOGS_FOR_PATTERNS} blocker logs recorded so far, which is too few to name a main blocker pattern reliably.`;
    const firstUnanswered = stats.stalledRepos.find((r) => r.needsCheckIn);
    const s3 = firstUnanswered
      ? `Answer "What happened?" on ${firstUnanswered.repo.name} next to reach ${MIN_LOGS_FOR_PATTERNS} logs and unlock your pattern breakdown.`
      : `Log ${stats.logsNeededForPatterns} more check-in or quick blocker when you hit friction so next week's summary has real signal.`;
    return [s1, s2, s3];
  }

  const top = stats.topBlockers[0];
  const s2 = top
    ? `${top.label} showed up most often (${top.count} of ${stats.totalProblemLogs} logs), ahead of ${
        stats.topBlockers[1]
          ? `${stats.topBlockers[1].label} (${stats.topBlockers[1].count})`
          : 'other scattered friction'
      }.`
    : `Your ${stats.totalProblemLogs} logs show scattered friction across projects without a single repeated blocker.`;

  const target =
    stats.stalledRepos[0]?.repo.name ??
    stats.activeRepos[0]?.repo.name ??
    'one quiet repo';
  const s3 = `Pick one 20-minute slice in ${target} during your usual ${
    stats.peakHoursRange ?? 'evening'
  } window and write down the exact first line or file to open.`;

  return [s1, s2, s3];
}

export function WeeklySummaryCard({
  stats,
  weekKey,
  isDemo,
  summary,
  loading,
  error,
  onGenerate,
}: WeeklySummaryCardProps) {
  const sentences = isDemo
    ? buildDemoThreeSentences(stats)
    : summary?.sentences ?? null;

  return (
    <section aria-labelledby="weekly-summary-heading" className={UI_CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-baseline gap-2">
          <h2
            id="weekly-summary-heading"
            className={`${UI_TEXT.body} font-semibold text-ink`}
          >
            Weekly summary
          </h2>
          <span className={UI_TEXT.detail}>{weekKey}</span>
        </div>

        {isDemo ? (
          <span className={UI_TEXT.detail}>Demo preview</span>
        ) : (
          <button
            type="button"
            onClick={onGenerate}
            disabled={loading}
            className={`${
              sentences ? UI_CONTROL.chipBtn : UI_CONTROL.primaryBtn
            } ${UI_CONTROL.focus}`}
          >
            {loading ? 'Writing...' : sentences ? 'Refresh' : 'Write summary'}
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="border-b border-line px-4 py-3"
        >
          <p className={`${UI_TEXT.detail} text-friction-text`}>{error}</p>
        </div>
      )}

      {loading && !sentences ? (
        <div className="space-y-2 px-4 py-4">
          <div className="h-4 w-full rounded-[2px] bg-bg" />
          <div className="h-4 w-5/6 rounded-[2px] bg-bg" />
          <div className="h-4 w-2/3 rounded-[2px] bg-bg" />
        </div>
      ) : sentences ? (
        <div className="divide-y divide-line">
          <div className="flex items-baseline gap-3 px-4 py-3">
            <span className={`w-24 shrink-0 ${UI_TEXT.detail}`}>
              What happened
            </span>
            <p className={`min-w-0 flex-1 ${UI_TEXT.body}`}>{sentences[0]}</p>
          </div>
          <div className="flex items-baseline gap-3 px-4 py-3">
            <span className={`w-24 shrink-0 ${UI_TEXT.detail}`}>
              Main blocker
            </span>
            <p className={`min-w-0 flex-1 ${UI_TEXT.body}`}>{sentences[1]}</p>
          </div>
          <div className="flex items-baseline gap-3 px-4 py-3">
            <span className={`w-24 shrink-0 ${UI_TEXT.detail} text-momentum-text`}>
              Next action
            </span>
            <p className={`min-w-0 flex-1 ${UI_TEXT.body}`}>{sentences[2]}</p>
          </div>
          {!isDemo && summary && (
            <p className={`px-4 py-2 ${UI_TEXT.detail}`}>
              Written {formatShortDate(formatLocalDayKey(summary.generatedAtMs))}
            </p>
          )}
        </div>
      ) : (
        <div className="px-4 py-4">
          <p className={UI_TEXT.detail}>
            No summary written for {weekKey} yet. Click{' '}
            <strong className="font-medium text-ink">Write summary</strong> for
            three short sentences: what happened, your main blocker, and one next
            action.
          </p>
        </div>
      )}
    </section>
  );
}
