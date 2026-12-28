import { AlertCircle, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import type { DashboardStats, WeeklySummaryRecord } from '../types/radar';
import {
  formatLocalDayKey,
  formatShortDate,
  MIN_LOGS_FOR_PATTERNS,
} from '../lib/radar';

interface WeeklySummaryCardProps {
  stats: DashboardStats;
  weekKey: string;
  isDemo: boolean;
  summary: WeeklySummaryRecord | null;
  loading: boolean;
  error: string | null;
  onGenerate: () => void;
}

function buildDemoThreeSentences(stats: DashboardStats): [string, string, string] {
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
    <section className="rounded-2xl border border-[#26303d] bg-[#161b22] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-[#e6edf3]">
            Weekly AI Summary
          </h2>
          <span className="font-mono text-[10px] text-[#8b949e]">
            {weekKey}
          </span>
        </div>

        {isDemo ? (
          <span className="rounded-full border border-[#303b4a] bg-[#0d1117] px-2.5 py-0.5 font-mono text-[10px] text-[#8b949e]">
            Demo preview
          </span>
        ) : (
          <button
            type="button"
            onClick={onGenerate}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#303b4a] bg-[#0d1117] px-3 py-1.5 text-[11px] font-medium text-[#e6edf3] transition hover:border-amber-400/60 hover:text-amber-200 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3 w-3 animate-spin text-amber-400" />
            ) : (
              <RefreshCw className="h-3 w-3" />
            )}
            {loading
              ? 'Generating...'
              : sentences
                ? 'Refresh'
                : 'Generate summary'}
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>{error}</span>
        </div>
      )}

      {sentences ? (
        <div className="mt-3 space-y-2 text-xs leading-relaxed text-[#c9d1d9]">
          <p>
            <span className="font-mono text-[11px] text-[#8b949e]">
              What happened:{' '}
            </span>
            {sentences[0]}
          </p>
          <p>
            <span className="font-mono text-[11px] text-[#8b949e]">
              Main blocker:{' '}
            </span>
            {sentences[1]}
          </p>
          <p>
            <span className="font-mono text-[11px] text-emerald-400">
              Next action:{' '}
            </span>
            {sentences[2]}
          </p>
          {!isDemo && summary && (
            <p className="pt-1 font-mono text-[10px] text-[#6e7681]">
              Generated{' '}
              {formatShortDate(formatLocalDayKey(summary.generatedAtMs))} ·{' '}
              {summary.model}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-[#2b3645] bg-[#0d1117]/70 px-3.5 py-3 text-xs text-[#8b949e]">
          {loading ? (
            <span className="flex items-center gap-2 text-[#c9d1d9]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
              Writing your 3-sentence check-in with Gemini...
            </span>
          ) : (
            <span>
              No AI summary saved for {weekKey} yet. Click{' '}
              <strong className="text-[#e6edf3]">Generate summary</strong> for an
              honest 3-sentence breakdown: what happened, main blocker, and one
              next action.
            </span>
          )}
        </div>
      )}
    </section>
  );
}
