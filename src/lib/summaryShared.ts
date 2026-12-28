import type { DashboardStats, RadarLog, RepoActivity } from '../types/radar';
import { MIN_LOGS_FOR_PATTERNS, REASON_MAP } from './radar';

export interface WeeklySummaryInputPayload {
  weekKey: string;
  thresholdDays: number;
  totalCommitsIn60d: number;
  peakHoursRange: string | null;
  totalProblemLogs: number;
  totalWins: number;
  repos: Array<{
    name: string;
    status: 'active' | 'stalled' | 'done';
    daysSinceLastCommit: number | null;
    commits60d: number;
    latestReason: string | null;
  }>;
  blockerCounts: Array<{
    reason: string;
    count: number;
    examples: string[];
  }>;
  recentNotes: Array<{
    kind: string;
    repoName: string | null;
    reason: string | null;
    note: string;
  }>;
}

export interface WeeklySummaryResult {
  sentences: [string, string, string];
  model: string;
}

export function getLocalWeekKey(nowMs: number = Date.now()): string {
  const date = new Date(nowMs);
  const utc = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function buildWeeklySummaryPayload(options: {
  weekKey: string;
  thresholdDays: number;
  stats: DashboardStats;
  logs: RadarLog[];
  repos: RepoActivity[];
}): WeeklySummaryInputPayload {
  const { weekKey, thresholdDays, stats, logs } = options;

  const allAnalyses = [
    ...stats.stalledRepos,
    ...stats.activeRepos,
    ...stats.doneRepos,
  ].slice(0, 20);

  return {
    weekKey,
    thresholdDays,
    totalCommitsIn60d: stats.totalCommitsAnalyzed,
    peakHoursRange: stats.peakHoursRange,
    totalProblemLogs: stats.totalProblemLogs,
    totalWins: stats.totalWins,
    repos: allAnalyses.map((item) => ({
      name: item.repo.name.slice(0, 80),
      status: item.status,
      daysSinceLastCommit: item.daysSinceLastCommit,
      commits60d: item.totalCommitsInWindow,
      latestReason: item.trailingGap?.log?.reason
        ? REASON_MAP[item.trailingGap.log.reason].label
        : null,
    })),
    blockerCounts: stats.topBlockers.slice(0, 6).map((b) => ({
      reason: b.label,
      count: b.count,
      examples: b.examples
        .map((ex) =>
          `${ex.repoName ?? 'General'}${ex.note ? `: ${ex.note.slice(0, 100)}` : ''}`
        )
        .slice(0, 3),
    })),
    recentNotes: logs
      .filter((l) => l.note.trim().length > 0)
      .slice(0, 12)
      .map((l) => ({
        kind: l.kind,
        repoName: l.repoName ? l.repoName.slice(0, 80) : null,
        reason: l.reason ? REASON_MAP[l.reason].label : null,
        note: l.note.slice(0, 200),
      })),
  };
}

export function validateWeeklySummaryInput(
  raw: unknown
): WeeklySummaryInputPayload | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = raw as Partial<WeeklySummaryInputPayload>;

  if (
    typeof data.weekKey !== 'string' ||
    !/^\d{4}-W\d{2}$/.test(data.weekKey) ||
    typeof data.thresholdDays !== 'number' ||
    typeof data.totalCommitsIn60d !== 'number' ||
    typeof data.totalProblemLogs !== 'number' ||
    typeof data.totalWins !== 'number' ||
    !Array.isArray(data.repos) ||
    !Array.isArray(data.blockerCounts) ||
    !Array.isArray(data.recentNotes)
  ) {
    return null;
  }

  return {
    weekKey: data.weekKey,
    thresholdDays: Math.max(2, Math.min(14, Math.round(data.thresholdDays))),
    totalCommitsIn60d: Math.max(0, Math.round(data.totalCommitsIn60d)),
    peakHoursRange:
      typeof data.peakHoursRange === 'string'
        ? data.peakHoursRange.slice(0, 40)
        : null,
    totalProblemLogs: Math.max(0, Math.round(data.totalProblemLogs)),
    totalWins: Math.max(0, Math.round(data.totalWins)),
    repos: data.repos.slice(0, 25).map((r) => ({
      name: String(r?.name ?? '').slice(0, 80),
      status:
        r?.status === 'stalled' || r?.status === 'done' ? r.status : 'active',
      daysSinceLastCommit:
        typeof r?.daysSinceLastCommit === 'number'
          ? Math.max(0, Math.round(r.daysSinceLastCommit))
          : null,
      commits60d:
        typeof r?.commits60d === 'number'
          ? Math.max(0, Math.round(r.commits60d))
          : 0,
      latestReason:
        typeof r?.latestReason === 'string'
          ? r.latestReason.slice(0, 40)
          : null,
    })),
    blockerCounts: data.blockerCounts.slice(0, 6).map((b) => ({
      reason: String(b?.reason ?? '').slice(0, 40),
      count: typeof b?.count === 'number' ? Math.max(0, Math.round(b.count)) : 0,
      examples: Array.isArray(b?.examples)
        ? b.examples.slice(0, 3).map((e) => String(e).slice(0, 140))
        : [],
    })),
    recentNotes: data.recentNotes.slice(0, 12).map((n) => ({
      kind: String(n?.kind ?? 'blocker').slice(0, 16),
      repoName:
        typeof n?.repoName === 'string' ? n.repoName.slice(0, 80) : null,
      reason: typeof n?.reason === 'string' ? n.reason.slice(0, 40) : null,
      note: String(n?.note ?? '').slice(0, 200),
    })),
  };
}

export function buildSummaryPrompt(payload: WeeklySummaryInputPayload): string {
  const hasPatternThreshold = payload.totalProblemLogs >= MIN_LOGS_FOR_PATTERNS;

  return [
    `Analyze this developer's last 60 days for week ${payload.weekKey}.`,
    `Stall threshold: ${payload.thresholdDays}+ days without commits.`,
    `Has enough logs for blocker patterns: ${
      hasPatternThreshold
        ? 'YES'
        : `NO (only ${payload.totalProblemLogs} of ${MIN_LOGS_FOR_PATTERNS} problem logs — DO NOT claim a main blocker pattern; state the exact count and note that more logs are needed).`
    }`,
    '',
    'DATA SNAPSHOT (JSON):',
    JSON.stringify(payload),
    '',
    'Return JSON with exactly 3 concise sentences:',
    '1. whatHappened: 1 factual sentence summarizing commits, active vs quiet repos, and wins.',
    '2. mainBlocker: 1 factual sentence naming the main blocker with exact count + repo/note example (or stating there are fewer than 5 logs so no pattern is claimed yet).',
    '3. oneNextAction: 1 realistic, concrete, non-insulting next step for one quiet or active project.',
  ].join('\n');
}

export function sanitizeSentence(text: string): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  return compact.slice(0, 380);
}

export function parseThreeSentenceResponse(
  rawJsonText: string
): [string, string, string] | null {
  try {
    const parsed = JSON.parse(rawJsonText) as {
      whatHappened?: unknown;
      mainBlocker?: unknown;
      oneNextAction?: unknown;
    };
    if (
      typeof parsed.whatHappened !== 'string' ||
      typeof parsed.mainBlocker !== 'string' ||
      typeof parsed.oneNextAction !== 'string'
    ) {
      return null;
    }

    const s1 = sanitizeSentence(parsed.whatHappened);
    const s2 = sanitizeSentence(parsed.mainBlocker);
    const s3 = sanitizeSentence(parsed.oneNextAction);

    if (!s1 || !s2 || !s3) return null;
    return [s1, s2, s3];
  } catch {
    return null;
  }
}
