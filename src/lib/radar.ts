import type {
  BlockerCountSummary,
  DashboardStats,
  HourBucket,
  ProjectStatus,
  ProjectTimelineAnalysis,
  RadarLog,
  ReasonMeta,
  RepoActivity,
  StallReason,
  TimelineBurst,
  TimelineDay,
  TimelineGap,
} from '../types/radar';

export const WINDOW_DAYS = 60;
export const DEFAULT_THRESHOLD_DAYS = 4;
export const MIN_THRESHOLD_DAYS = 2;
export const MAX_THRESHOLD_DAYS = 14;
export const MIN_LOGS_FOR_PATTERNS = 5;
export const MIN_COMMITS_FOR_HOUR_PATTERN = 5;

const DAY_MS = 86_400_000;

export const STALL_REASONS: ReasonMeta[] = [
  { id: 'bug', label: 'Bug', shortLabel: 'Bug', tone: 'rose' },
  { id: 'bored', label: 'Bored', shortLabel: 'Bored', tone: 'violet' },
  {
    id: 'unclear_next_step',
    label: 'Unclear next step',
    shortLabel: 'Unclear next',
    tone: 'amber',
  },
  { id: 'waiting', label: 'Waiting', shortLabel: 'Waiting', tone: 'sky' },
  { id: 'no_time', label: 'No time', shortLabel: 'No time', tone: 'slate' },
  { id: 'done', label: 'Done', shortLabel: 'Done', tone: 'emerald' },
];

export const REASON_MAP: Record<StallReason, ReasonMeta> = Object.fromEntries(
  STALL_REASONS.map((item) => [item.id, item])
) as Record<StallReason, ReasonMeta>;

export function formatLocalDayKey(epochMs: number): string {
  const d = new Date(epochMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalDayStartMs(epochMs: number): number {
  const d = new Date(epochMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function addLocalDays(dayStartMs: number, offsetDays: number): number {
  const d = new Date(dayStartMs);
  d.setDate(d.getDate() + offsetDays);
  return d.getTime();
}

export function formatShortDate(dayKey: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const d = new Date(year, (month ?? 1) - 1, day ?? 1);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatRelativeDays(days: number | null): string {
  if (days === null) return 'No recent commits';
  if (days <= 0) return 'Today';
  if (days === 1) return '1d ago';
  return `${days}d ago`;
}

export function buildStallLogId(repoId: string, gapStartDay: string): string {
  return `stall_${repoId}_${gapStartDay}`;
}

export function clampThresholdDays(days: number): number {
  if (!Number.isFinite(days)) return DEFAULT_THRESHOLD_DAYS;
  return Math.max(MIN_THRESHOLD_DAYS, Math.min(MAX_THRESHOLD_DAYS, Math.round(days)));
}

function findGapLog(
  logs: RadarLog[],
  repoId: string,
  startDayKey: string,
  isOngoing: boolean,
  lastCommitAtMs: number | null
): RadarLog | null {
  const exact = logs.find(
    (log) =>
      log.kind === 'stall' &&
      log.repoId === repoId &&
      log.gapStartDay === startDayKey
  );
  if (exact) return exact;

  if (isOngoing && lastCommitAtMs !== null) {
    return (
      logs.find(
        (log) =>
          log.kind === 'stall' &&
          log.repoId === repoId &&
          log.gapEndDay === null &&
          log.createdAtMs >= lastCommitAtMs
      ) ?? null
    );
  }

  return null;
}

export function analyzeRepoTimeline(
  repo: RepoActivity,
  logs: RadarLog[],
  thresholdDays: number = DEFAULT_THRESHOLD_DAYS,
  nowMs: number = Date.now()
): ProjectTimelineAnalysis {
  const threshold = clampThresholdDays(thresholdDays);
  const todayStartMs = getLocalDayStartMs(nowMs);
  const windowStartMs = addLocalDays(todayStartMs, -(WINDOW_DAYS - 1));

  const dayCommitCounts = new Map<string, number>();
  let totalCommitsInWindow = 0;
  let latestCommitMs: number | null = repo.lastCommitAtMs;

  for (const commitMs of repo.commitEpochsMs) {
    if (commitMs >= windowStartMs && commitMs <= todayStartMs + DAY_MS - 1) {
      totalCommitsInWindow += 1;
      const key = formatLocalDayKey(commitMs);
      dayCommitCounts.set(key, (dayCommitCounts.get(key) ?? 0) + 1);
      if (latestCommitMs === null || commitMs > latestCommitMs) {
        latestCommitMs = commitMs;
      }
    }
  }

  const days: TimelineDay[] = [];
  let firstCommitIndex = -1;
  let lastCommitIndex = -1;

  for (let i = 0; i < WINDOW_DAYS; i += 1) {
    const dayMs = addLocalDays(windowStartMs, i);
    const dayKey = formatLocalDayKey(dayMs);
    const commitCount = dayCommitCounts.get(dayKey) ?? 0;
    if (commitCount > 0) {
      if (firstCommitIndex === -1) firstCommitIndex = i;
      lastCommitIndex = i;
    }
    days.push({
      dayKey,
      label: formatShortDate(dayKey),
      commitCount,
      inBurst: false,
      inGap: false,
    });
  }

  const gaps: TimelineGap[] = [];
  const bursts: TimelineBurst[] = [];

  if (firstCommitIndex !== -1) {
    let idx = firstCommitIndex;
    let activeBurst: TimelineBurst | null = null;

    while (idx < WINDOW_DAYS) {
      const day = days[idx];
      if (day.commitCount > 0) {
        if (!activeBurst) {
          activeBurst = {
            startDayKey: day.dayKey,
            endDayKey: day.dayKey,
            startIndex: idx,
            endIndex: idx,
            commitCount: day.commitCount,
            activeDays: 1,
          };
        } else {
          activeBurst.endDayKey = day.dayKey;
          activeBurst.endIndex = idx;
          activeBurst.commitCount += day.commitCount;
          activeBurst.activeDays += 1;
        }
        idx += 1;
        continue;
      }

      // Count consecutive empty days starting at idx
      let emptyEnd = idx;
      while (emptyEnd + 1 < WINDOW_DAYS && days[emptyEnd + 1].commitCount === 0) {
        emptyEnd += 1;
      }
      const emptyCount = emptyEnd - idx + 1;

      if (emptyCount >= threshold) {
        if (activeBurst) {
          for (let b = activeBurst.startIndex; b <= activeBurst.endIndex; b += 1) {
            days[b].inBurst = true;
          }
          bursts.push(activeBurst);
          activeBurst = null;
        }

        const startDayKey = days[idx].dayKey;
        const endDayKey = days[emptyEnd].dayKey;
        const isOngoing = emptyEnd === WINDOW_DAYS - 1;
        const log = findGapLog(
          logs,
          repo.repoId,
          startDayKey,
          isOngoing,
          latestCommitMs
        );

        for (let g = idx; g <= emptyEnd; g += 1) {
          days[g].inGap = true;
        }

        gaps.push({
          id: `${repo.repoId}:${startDayKey}`,
          startDayKey,
          endDayKey,
          startIndex: idx,
          endIndex: emptyEnd,
          days: emptyCount,
          isOngoing,
          log,
        });
      } else if (activeBurst) {
        // Short rest within the same work burst
        activeBurst.endDayKey = days[emptyEnd].dayKey;
        activeBurst.endIndex = emptyEnd;
      }

      idx = emptyEnd + 1;
    }

    if (activeBurst) {
      for (let b = activeBurst.startIndex; b <= activeBurst.endIndex; b += 1) {
        days[b].inBurst = true;
      }
      bursts.push(activeBurst);
    }
  }

  const trailingGap =
    gaps.length > 0 && gaps[gaps.length - 1].isOngoing
      ? gaps[gaps.length - 1]
      : null;

  const daysSinceLastCommit =
    lastCommitIndex !== -1 ? WINDOW_DAYS - 1 - lastCommitIndex : null;

  let status: ProjectStatus = 'active';
  if (trailingGap) {
    status = trailingGap.log?.reason === 'done' ? 'done' : 'stalled';
  }

  const needsCheckIn = Boolean(trailingGap && !trailingGap.log);

  return {
    repo,
    days,
    bursts,
    gaps,
    trailingGap,
    daysSinceLastCommit,
    totalCommitsInWindow,
    status,
    needsCheckIn,
  };
}

export function isProblemLog(log: RadarLog): boolean {
  if (log.kind === 'blocker') return true;
  if (log.kind === 'stall') return log.reason !== 'done';
  return false;
}

export function computeDashboardStats(
  repos: RepoActivity[],
  logs: RadarLog[],
  thresholdDays: number = DEFAULT_THRESHOLD_DAYS,
  nowMs: number = Date.now()
): DashboardStats {
  const analyses = repos.map((repo) =>
    analyzeRepoTimeline(repo, logs, thresholdDays, nowMs)
  );

  const stalledRepos = analyses
    .filter((a) => a.status === 'stalled')
    .sort(
      (a, b) =>
        (a.daysSinceLastCommit ?? 999) - (b.daysSinceLastCommit ?? 999)
    );
  const activeRepos = analyses.filter((a) => a.status === 'active');
  const doneRepos = analyses.filter((a) => a.status === 'done');

  const problemLogs = logs
    .filter(isProblemLog)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
  const totalWins = logs.filter((l) => l.kind === 'win').length;
  const totalProblemLogs = problemLogs.length;
  const hasEnoughForPatterns = totalProblemLogs >= MIN_LOGS_FOR_PATTERNS;
  const logsNeededForPatterns = Math.max(
    0,
    MIN_LOGS_FOR_PATTERNS - totalProblemLogs
  );

  const reasonBuckets = new Map<StallReason, BlockerCountSummary>();
  for (const log of problemLogs) {
    if (!log.reason || log.reason === 'done') continue;
    const meta = REASON_MAP[log.reason];
    let entry = reasonBuckets.get(log.reason);
    if (!entry) {
      entry = {
        reason: log.reason,
        label: meta.label,
        count: 0,
        examples: [],
      };
      reasonBuckets.set(log.reason, entry);
    }
    entry.count += 1;
    if (entry.examples.length < 3) {
      entry.examples.push({
        logId: log.id,
        repoName: log.repoName,
        note: log.note,
        createdAtMs: log.createdAtMs,
      });
    }
  }

  const topBlockers = Array.from(reasonBuckets.values()).sort(
    (a, b) => b.count - a.count
  );

  const hourCounts = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: formatHourLabel(hour),
    count: 0,
  }));

  const windowStartMs = addLocalDays(
    getLocalDayStartMs(nowMs),
    -(WINDOW_DAYS - 1)
  );
  let totalCommitsAnalyzed = 0;

  for (const repo of repos) {
    for (const commitMs of repo.commitEpochsMs) {
      if (commitMs >= windowStartMs && commitMs <= nowMs) {
        const hour = new Date(commitMs).getHours();
        hourCounts[hour].count += 1;
        totalCommitsAnalyzed += 1;
      }
    }
  }

  const hasEnoughCommitsForHours =
    totalCommitsAnalyzed >= MIN_COMMITS_FOR_HOUR_PATTERN;

  let peakHoursRange: string | null = null;
  if (hasEnoughCommitsForHours) {
    peakHoursRange = findPeakHourWindow(hourCounts);
  }

  return {
    totalProblemLogs,
    totalWins,
    hasEnoughForPatterns,
    logsNeededForPatterns,
    topBlockers,
    stalledRepos,
    activeRepos,
    doneRepos,
    commitHours: hourCounts,
    totalCommitsAnalyzed,
    hasEnoughCommitsForHours,
    peakHoursRange,
  };
}

function formatHourLabel(hour: number): string {
  const suffix = hour >= 12 ? 'p' : 'a';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}${suffix}`;
}

function findPeakHourWindow(buckets: HourBucket[]): string | null {
  let bestStart = 0;
  let bestSum = -1;
  for (let start = 0; start < 24; start += 1) {
    const sum =
      buckets[start].count +
      buckets[(start + 1) % 24].count +
      buckets[(start + 2) % 24].count;
    if (sum > bestSum) {
      bestSum = sum;
      bestStart = start;
    }
  }
  if (bestSum <= 0) return null;
  const endHour = (bestStart + 3) % 24;
  return `${formatClockHour(bestStart)}–${formatClockHour(endHour)}`;
}

function formatClockHour(hour: number): string {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}`;
}
